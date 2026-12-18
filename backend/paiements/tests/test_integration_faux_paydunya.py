import urllib.request
from decimal import Decimal

from django.core import mail
from django.test import LiveServerTestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from commandes.models import Commande
from comptes.models import Client, Utilisateur, Vendeur
from paiements.faux_paydunya import FauxPaydunya
from paiements.models import PaiementPaydunya

Statut = PaiementPaydunya.Statut

CLES = {
    "cle_maitre": "master-faux",
    "cle_privee": "private-faux",
    "jeton": "token-faux",
}


def ouvrir(adresse, post=False):
    requete = urllib.request.Request(
        adresse,
        data=b"" if post else None,
        headers={"User-Agent": "Navigateur-essai/1.0"},
        method="POST" if post else "GET",
    )

    with urllib.request.urlopen(requete, timeout=10) as reponse:
        return reponse.read().decode("utf-8")


class ParcoursFauxPaydunyaTests(LiveServerTestCase):

    def setUp(self):
        self.faux = FauxPaydunya(**CLES)
        self.faux.demarrer()
        self.addCleanup(self.faux.arreter)

        reglages = override_settings(
            PAYDUNYA_MODE="test",
            PAYDUNYA_MASTER_KEY="master-faux",
            PAYDUNYA_PRIVATE_KEY="private-faux",
            PAYDUNYA_TOKEN="token-faux",
            PAYDUNYA_API_BASE_URL=self.faux.url + "/sandbox-api/v1",
            PAYDUNYA_URL_SITE=self.live_server_url,
            PAYDUNYA_TIMEOUT_SECONDES=5,
            PAYDUNYA_PAIEMENT_ACTIF=True,
        )
        reglages.enable()
        self.addCleanup(reglages.disable)

        self.vendeur_user = Utilisateur.objects.create_user(
            email="vendeur@example.com", password="Motdepasse-12345",
            nom="Vendeur", role=Utilisateur.Role.VENDEUR,
        )
        self.vendeur = Vendeur.objects.create(
            utilisateur=self.vendeur_user, nom_depot="Depot",
            telephone="770000000", adresse="Dakar",
        )
        self.client_user = Utilisateur.objects.create_user(
            email="client@example.com", password="Motdepasse-12345",
            nom="Awa Client", role=Utilisateur.Role.CLIENT,
        )
        self.client_depot = Client.objects.create(
            utilisateur=self.client_user, vendeur=self.vendeur, telephone="771111111",
        )
        self.commande = Commande.objects.create(
            client=self.client_depot, vendeur=self.vendeur,
            statut=Commande.Statut.CONFIRMEE, nom_destinataire="Awa",
            telephone_contact="771111111",
            sous_total=Decimal("15000.00"), total=Decimal("15000.00"),
        )

        self.api = APIClient()
        self.api.force_authenticate(self.client_user)

    def payer_en_ligne(self):
        reponse = self.api.post(
            reverse("paiements_api:payer", args=[self.commande.pk])
        )
        self.assertEqual(reponse.status_code, 200, getattr(reponse, "data", None))
        return reponse.data

    def paiement_courant(self):
        return self.commande.paiements.order_by("-cree_le").first()

    def statut_api(self):
        reponse = self.api.get(
            reverse("paiements_api:statut", args=[self.commande.pk])
        )
        self.assertEqual(reponse.status_code, 200)
        return reponse.data["paiement"]["statut"]

    def test_parcours_complet_comme_dans_un_navigateur(self):
        donnees = self.payer_en_ligne()
        adresse = donnees["url_paiement"]

        self.assertTrue(adresse.startswith(self.faux.url + "/pay/"))
        self.assertIn("Faux PayDunya", ouvrir(adresse))
        self.assertEqual(self.paiement_courant().statut, Statut.EN_ATTENTE)

        page_retour = ouvrir(adresse + "/payer", post=True)

        self.assertIn("Merci", page_retour)
        self.assertEqual(self.paiement_courant().statut, Statut.PAYE)
        self.assertEqual(self.faux.dernieres_ipn[-1][1], 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.statut_api(), "PAYE")

    def test_notification_perdue_rattrapee_par_le_statut(self):
        self.payer_en_ligne()
        token = self.paiement_courant().token_facture

        self.faux.payer(token, envoyer_ipn=False)

        self.assertEqual(self.paiement_courant().statut, Statut.EN_ATTENTE)
        self.assertEqual(self.statut_api(), "PAYE")
        self.assertEqual(len(mail.outbox), 1)

    def test_annulation_puis_nouveau_paiement(self):
        self.payer_en_ligne()
        premier = self.paiement_courant().token_facture

        ouvrir(self.faux.url + "/pay/" + premier + "/annuler", post=True)

        self.assertEqual(self.statut_api(), "ANNULE")

        self.payer_en_ligne()

        self.assertNotEqual(self.paiement_courant().token_facture, premier)
        self.assertEqual(self.paiement_courant().statut, Statut.EN_ATTENTE)
        self.assertEqual(self.commande.paiements.count(), 2)

    def test_montant_falsifie_refuse(self):
        self.payer_en_ligne()
        token = self.paiement_courant().token_facture
        self.faux.factures[token]["montant"] = 1

        self.faux.payer(token)

        self.assertEqual(self.faux.dernieres_ipn[-1][1], 503)
        self.assertEqual(self.paiement_courant().statut, Statut.EN_ATTENTE)
        self.assertEqual(len(mail.outbox), 0)

    def test_hash_invalide_refuse(self):
        self.payer_en_ligne()
        token = self.paiement_courant().token_facture
        self.faux.hash_force = "0" * 128

        self.faux.payer(token)

        self.assertEqual(self.faux.dernieres_ipn[-1][1], 503)
        self.assertEqual(self.paiement_courant().statut, Statut.EN_ATTENTE)
        self.assertEqual(self.statut_api(), "EN_ATTENTE")
        self.assertEqual(len(mail.outbox), 0)

    def test_cles_incorrectes(self):
        with override_settings(PAYDUNYA_MASTER_KEY="autre-cle"):
            reponse = self.api.post(
                reverse("paiements_api:payer", args=[self.commande.pk])
            )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("paiement", reponse.data)
        self.assertEqual(self.paiement_courant().statut, Statut.ECHEC)

    def test_encaissement_especes_puis_paiement_tardif_en_ligne(self):
        self.payer_en_ligne()
        token = self.paiement_courant().token_facture

        vendeur = APIClient()
        vendeur.force_authenticate(self.vendeur_user)
        reponse = vendeur.post(
            reverse("paiements_api:encaisser", args=[self.commande.pk])
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["paiement"]["origine"], "ESPECES")

        self.faux.payer(token)

        self.assertEqual(self.faux.dernieres_ipn[-1][1], 503)
        self.assertEqual(
            self.commande.paiements.filter(statut=Statut.PAYE).count(), 1
        )
