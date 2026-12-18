from decimal import Decimal
from unittest.mock import patch

from django.core import mail
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient

from commandes.models import Commande
from commandes.services.commande_services import annuler_commande
from comptes.models import Client, Utilisateur, Vendeur
from paiements.models import PaiementPaydunya
from paiements.services import paiement_services, paydunya

Statut = PaiementPaydunya.Statut

REGLAGES = {
    "PAYDUNYA_MODE": "test",
    "PAYDUNYA_MASTER_KEY": "master-test",
    "PAYDUNYA_PRIVATE_KEY": "private-test",
    "PAYDUNYA_TOKEN": "token-test",
    "PAYDUNYA_URL_SITE": "https://site.example",
    "PAYDUNYA_PAIEMENT_ACTIF": True,
}

URLS = {
    "url_retour": "https://site.example/paiement/retour/",
    "url_annulation": "https://site.example/paiement/annule/",
    "url_ipn": "https://site.example/api/paiements/paydunya/ipn/",
}


def facture_creee(token="test_abc"):
    return paydunya.FactureCreee(
        token=token,
        url_paiement=f"https://app.paydunya.com/sandbox-checkout/invoice/{token}",
        reponse={"response_code": "00"},
    )


def facture_verifiee(token="test_abc", statut="completed", montant=15000, mode="test"):
    return paydunya.FactureVerifiee(
        token=token,
        statut=statut,
        montant=montant,
        mode=mode,
        custom_data={},
        raison_echec="",
        reponse={"status": statut},
    )


@override_settings(**REGLAGES)
class BaseTests(TestCase):

    def setUp(self):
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
        self.autre_user = Utilisateur.objects.create_user(
            email="autre@example.com", password="Motdepasse-12345",
            nom="Autre Client", role=Utilisateur.Role.CLIENT,
        )
        self.autre_client = Client.objects.create(
            utilisateur=self.autre_user, vendeur=self.vendeur, telephone="772222222",
        )
        self.commande = self.creer_commande()

    def creer_commande(self, statut=Commande.Statut.CONFIRMEE, total=Decimal("15000.00")):
        return Commande.objects.create(
            client=self.client_depot, vendeur=self.vendeur, statut=statut,
            nom_destinataire="Awa", telephone_contact="771111111",
            sous_total=total, total=total,
        )

    def creer_paiement(self, statut=Statut.EN_ATTENTE, token="test_abc", montant=15000, mode="test"):
        return PaiementPaydunya.objects.create(
            commande=self.commande, montant=montant, mode=mode,
            statut=statut, token_facture=token,
            url_paiement=f"https://app.paydunya.com/sandbox-checkout/invoice/{token}",
        )


class DemarrerPaiementTests(BaseTests):

    def demarrer(self, commande=None, acteur=None):
        return paiement_services.demarrer_paiement(
            acteur=acteur or self.client_user,
            commande_id=(commande or self.commande).pk,
            **URLS,
        )

    def test_cree_la_facture_et_passe_en_attente(self):
        with patch.object(paydunya, "creer_facture", return_value=facture_creee()) as creer:
            paiement = self.demarrer()

        self.assertEqual(paiement.statut, Statut.EN_ATTENTE)
        self.assertEqual(paiement.montant, 15000)
        self.assertEqual(paiement.token_facture, "test_abc")
        self.assertEqual(paiement.mode, "test")
        self.assertEqual(creer.call_args.kwargs["montant"], 15000)
        self.assertEqual(creer.call_args.kwargs["url_ipn"], URLS["url_ipn"])

    def test_refuse_une_commande_en_attente(self):
        commande = self.creer_commande(statut=Commande.Statut.EN_ATTENTE)

        with patch.object(paydunya, "creer_facture") as creer:
            with self.assertRaises(ValidationError):
                self.demarrer(commande)

        creer.assert_not_called()

    def test_refuse_la_commande_d_un_autre_client(self):
        with patch.object(paydunya, "creer_facture") as creer:
            with self.assertRaises(ObjectDoesNotExist):
                self.demarrer(acteur=self.autre_user)

        creer.assert_not_called()

    def test_refuse_un_montant_avec_centimes(self):
        commande = self.creer_commande(total=Decimal("1250.50"))

        with patch.object(paydunya, "creer_facture") as creer:
            with self.assertRaises(ValidationError):
                self.demarrer(commande)

        creer.assert_not_called()

    def test_refuse_une_commande_deja_payee(self):
        self.creer_paiement(statut=Statut.PAYE, token="test_paye")

        with patch.object(paydunya, "creer_facture") as creer:
            with self.assertRaises(ValidationError):
                self.demarrer()

        creer.assert_not_called()

    def test_reutilise_le_paiement_en_attente(self):
        with patch.object(paydunya, "creer_facture", return_value=facture_creee()) as creer:
            premier = self.demarrer()

            with patch.object(
                    paydunya, "verifier_facture",
                    return_value=facture_verifiee(statut="pending"),
            ):
                second = self.demarrer()

        self.assertEqual(premier.pk, second.pk)
        self.assertEqual(creer.call_count, 1)

    def test_echec_de_creation_marque_le_paiement_en_echec(self):
        with patch.object(
                paydunya, "creer_facture",
                side_effect=paydunya.PaydunyaErreur("hors ligne"),
        ):
            with self.assertRaises(ValidationError):
                self.demarrer()

        self.assertEqual(self.commande.paiements.get().statut, Statut.ECHEC)

    def test_nouveau_paiement_apres_annulation(self):
        factures = [facture_creee("test_a"), facture_creee("test_b")]

        with patch.object(paydunya, "creer_facture", side_effect=factures) as creer:
            self.demarrer()

            with patch.object(
                    paydunya, "verifier_facture",
                    return_value=facture_verifiee(token="test_a", statut="cancelled"),
            ):
                paiement = self.demarrer()

        self.assertEqual(paiement.token_facture, "test_b")
        self.assertEqual(creer.call_count, 2)
        self.assertEqual(self.commande.paiements.count(), 2)


class SynchroniserPaiementTests(BaseTests):

    def synchroniser(self, paiement, **kwargs):
        with patch.object(paydunya, "verifier_facture", return_value=facture_verifiee(**kwargs)):
            with self.captureOnCommitCallbacks(execute=True):
                return paiement_services.synchroniser_paiement(paiement_id=paiement.pk)

    def test_paiement_complet_envoie_le_recu(self):
        paiement = self.creer_paiement()
        resultat = self.synchroniser(paiement)

        self.assertEqual(resultat.statut, Statut.PAYE)
        self.assertIsNotNone(resultat.paye_le)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["client@example.com"])
        self.assertIn(self.commande.numero_commande, mail.outbox[0].subject)

    def test_idempotent_un_seul_recu(self):
        paiement = self.creer_paiement()
        self.synchroniser(paiement)
        self.synchroniser(paiement)

        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(self.commande.paiements.filter(statut=Statut.PAYE).count(), 1)

    def test_montant_different_refuse(self):
        paiement = self.creer_paiement()

        with self.assertRaises(paydunya.PaydunyaErreur):
            self.synchroniser(paiement, montant=1000)

        paiement.refresh_from_db()
        self.assertEqual(paiement.statut, Statut.EN_ATTENTE)

    def test_mode_different_refuse(self):
        paiement = self.creer_paiement()

        with self.assertRaises(paydunya.PaydunyaErreur):
            self.synchroniser(paiement, mode="live")

        paiement.refresh_from_db()
        self.assertEqual(paiement.statut, Statut.EN_ATTENTE)

    def test_annule(self):
        paiement = self.creer_paiement()
        resultat = self.synchroniser(paiement, statut="cancelled")

        self.assertEqual(resultat.statut, Statut.ANNULE)
        self.assertEqual(len(mail.outbox), 0)

    def test_paye_apres_annulation(self):
        paiement = self.creer_paiement(statut=Statut.ANNULE)
        resultat = self.synchroniser(paiement)

        self.assertEqual(resultat.statut, Statut.PAYE)

    def test_double_paiement_bloque(self):
        self.creer_paiement(statut=Statut.PAYE, token="test_un")
        second = self.creer_paiement(token="test_deux")

        with self.assertRaises(paydunya.PaydunyaErreur):
            self.synchroniser(second, token="test_deux")

        second.refresh_from_db()
        self.assertEqual(second.statut, Statut.EN_ATTENTE)


class ApiPaiementTests(BaseTests):

    def setUp(self):
        super().setUp()
        self.api = APIClient()

    def test_ipn_formulaire_marque_paye(self):
        paiement = self.creer_paiement()

        with patch.object(paydunya, "verifier_facture", return_value=facture_verifiee()):
            with self.captureOnCommitCallbacks(execute=True):
                reponse = self.api.post(
                    reverse("paiements_api:ipn"),
                    {"data[invoice][token]": "test_abc", "data[status]": "completed"},
                    format="multipart",
                )

        paiement.refresh_from_db()
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(paiement.statut, Statut.PAYE)

    def test_ipn_json_marque_paye(self):
        paiement = self.creer_paiement()

        with patch.object(paydunya, "verifier_facture", return_value=facture_verifiee()):
            reponse = self.api.post(
                reverse("paiements_api:ipn"),
                {"data": {"invoice": {"token": "test_abc"}}},
                format="json",
            )

        paiement.refresh_from_db()
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(paiement.statut, Statut.PAYE)

    def test_ipn_token_inconnu_sans_appel_paydunya(self):
        with patch.object(paydunya, "verifier_facture") as verifier:
            reponse = self.api.post(
                reverse("paiements_api:ipn"),
                {"data[invoice][token]": "inconnu"},
                format="multipart",
            )

        self.assertEqual(reponse.status_code, 200)
        verifier.assert_not_called()

    def test_ipn_sans_token(self):
        reponse = self.api.post(reverse("paiements_api:ipn"), {}, format="json")
        self.assertEqual(reponse.status_code, 400)

    def test_ipn_paydunya_indisponible(self):
        self.creer_paiement()

        with patch.object(
                paydunya, "verifier_facture",
                side_effect=paydunya.PaydunyaErreur("hors ligne"),
        ):
            reponse = self.api.post(
                reverse("paiements_api:ipn"),
                {"data[invoice][token]": "test_abc"},
                format="multipart",
            )

        self.assertEqual(reponse.status_code, 503)

    def test_payer_retourne_l_adresse_sans_fuite(self):
        self.api.force_authenticate(self.client_user)

        with patch.object(paydunya, "creer_facture", return_value=facture_creee()):
            reponse = self.api.post(reverse("paiements_api:payer", args=[self.commande.pk]))

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["statut"], "EN_ATTENTE")
        self.assertTrue(reponse.data["url_paiement"].startswith("https://"))
        self.assertNotIn("token_facture", reponse.data)
        self.assertNotIn("reponse_creation", reponse.data)

    def test_payer_commande_d_un_autre_client(self):
        self.api.force_authenticate(self.autre_user)

        with patch.object(paydunya, "creer_facture") as creer:
            reponse = self.api.post(reverse("paiements_api:payer", args=[self.commande.pk]))

        self.assertEqual(reponse.status_code, 404)
        creer.assert_not_called()

    def test_payer_sans_connexion(self):
        reponse = self.api.post(reverse("paiements_api:payer", args=[self.commande.pk]))
        self.assertIn(reponse.status_code, (401, 403))

    def test_statut_sans_paiement(self):
        self.api.force_authenticate(self.client_user)
        reponse = self.api.get(reverse("paiements_api:statut", args=[self.commande.pk]))

        self.assertEqual(reponse.status_code, 200)
        self.assertIsNone(reponse.data["paiement"])

    def test_statut_synchronise_un_paiement_en_attente(self):
        self.creer_paiement()
        self.api.force_authenticate(self.client_user)

        with patch.object(paydunya, "verifier_facture", return_value=facture_verifiee()):
            with self.captureOnCommitCallbacks(execute=True):
                reponse = self.api.get(reverse("paiements_api:statut", args=[self.commande.pk]))

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["paiement"]["statut"], "PAYE")

    def test_pages_de_retour(self):
        for adresse in ("/paiement/retour/", "/paiement/annule/"):
            reponse = self.client.get(adresse)
            self.assertEqual(reponse.status_code, 200)
            self.assertIn("NAFORE DIAMA", reponse.content.decode("utf-8"))


class AnnulationCommandePayeeTests(BaseTests):

    def test_le_vendeur_ne_peut_pas_annuler_une_commande_payee(self):
        self.creer_paiement(statut=Statut.PAYE, token="test_paye")

        with self.assertRaises(ValidationError):
            annuler_commande(
                acteur=self.vendeur_user,
                commande_id=self.commande.pk,
                motif="Erreur",
            )

        self.commande.refresh_from_db()
        self.assertEqual(self.commande.statut, Commande.Statut.CONFIRMEE)