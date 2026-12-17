import re

from django.core import mail
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.urls import reverse

from rest_framework.test import APIClient

from comptes.models import Utilisateur, Vendeur
from comptes.services.client_services import inscrire_client
from comptes.telephone import normaliser_telephone

MOT_DE_PASSE = "Motdepasse-Solide-2026"
NOUVEAU_MOT_DE_PASSE = "Nouveau-Solide-2027"


@override_settings(INDICATIF_PAYS_DEFAUT="224")
class NormalisationTelephoneTests(TestCase):

    def test_formats_acceptes(self):
        for saisie in [
            "622 12 34 56",
            "+224 622-12-34-56",
            "224622123456",
            "00224622123456",
        ]:
            self.assertEqual(normaliser_telephone(saisie), "+224622123456")

    def test_formats_refuses(self):
        for saisie in ["", "abc", "12", "6+22123456"]:
            with self.assertRaises(ValidationError):
                normaliser_telephone(saisie)


@override_settings(INDICATIF_PAYS_DEFAUT="224")
class BaseComptesTests(TestCase):

    def setUp(self):
        cache.clear()
        proprietaire = Utilisateur.objects.create_user(
            email="vendeur@example.com",
            password=MOT_DE_PASSE,
            nom="Vendeur",
            role=Utilisateur.Role.VENDEUR,
        )
        self.vendeur = Vendeur.objects.create(
            utilisateur=proprietaire,
            nom_depot="Depot",
            telephone="+224600000000",
            adresse="Conakry",
        )
        self.api = APIClient()

    def creer_client(self, email="client@example.com", telephone="622 12 34 56"):
        return inscrire_client(
            nom="Client",
            email=email,
            mot_de_passe=MOT_DE_PASSE,
            telephone=telephone,
            vendeur=self.vendeur,
        )

    def connecter(self, identifiant, mot_de_passe=MOT_DE_PASSE):
        return self.api.post(
            reverse("comptes_api:mobile_connexion"),
            {"email": identifiant, "mot_de_passe": mot_de_passe},
            format="json",
        )


class TelephoneUniqueTests(BaseComptesTests):

    def test_numero_enregistre_normalise(self):
        client = self.creer_client()
        self.assertEqual(client.telephone, "+224622123456")

    def test_numero_deja_utilise_refuse(self):
        self.creer_client()
        with self.assertRaises(ValidationError) as contexte:
            self.creer_client(email="autre@example.com", telephone="+224 622 12 34 56")
        self.assertIn("telephone", contexte.exception.message_dict)


class ConnexionParTelephoneTests(BaseComptesTests):

    def setUp(self):
        super().setUp()
        self.creer_client()

    def test_connexion_par_email(self):
        reponse = self.connecter("client@example.com")
        self.assertEqual(reponse.status_code, 200)

    def test_connexion_par_telephone_sous_plusieurs_formats(self):
        for saisie in ["622 12 34 56", "+224622123456", "224622123456"]:
            cache.clear()
            reponse = self.connecter(saisie)
            self.assertEqual(reponse.status_code, 200, saisie)
            self.assertEqual(reponse.data["utilisateur"]["email"], "client@example.com")

    def test_mauvais_mot_de_passe(self):
        self.assertEqual(self.connecter("622123456", "Mauvais-mot-de-passe-1").status_code, 401)

    def test_telephone_inconnu_meme_statut(self):
        self.assertEqual(self.connecter("699999999").status_code, 401)

    def test_identifiant_invalide(self):
        self.assertEqual(self.connecter("abc").status_code, 400)


class ReinitialisationMotDePasseTests(BaseComptesTests):

    def setUp(self):
        super().setUp()
        self.creer_client()

    def demander(self, identifiant):
        return self.api.post(
            reverse("comptes_api:mot-de-passe-oublie"),
            {"identifiant": identifiant},
            format="json",
        )

    def confirmer(self, uid, token, mot_de_passe=NOUVEAU_MOT_DE_PASSE, confirmation=None):
        return self.api.post(
            reverse("comptes_api:mot-de-passe-reinitialiser"),
            {
                "uid": uid,
                "token": token,
                "nouveau_mot_de_passe": mot_de_passe,
                "confirmation_mot_de_passe": confirmation or mot_de_passe,
            },
            format="json",
        )

    def lire_lien(self):
        resultat = re.search(r"uid=([^&\s]+)&token=([^\s]+)", mail.outbox[-1].body)
        self.assertIsNotNone(resultat)
        return resultat.group(1), resultat.group(2)

    def test_demande_par_email(self):
        reponse = self.demander("client@example.com")
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["client@example.com"])

    def test_demande_par_telephone(self):
        reponse = self.demander("622 12 34 56")
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["client@example.com"])

    def test_compte_inconnu_meme_reponse_sans_courriel(self):
        connu = self.demander("client@example.com")
        inconnu = self.demander("inconnu@example.com")
        self.assertEqual(inconnu.status_code, 200)
        self.assertEqual(inconnu.data, connu.data)
        self.assertEqual(len(mail.outbox), 1)

    def test_parcours_complet(self):
        refresh = self.connecter("client@example.com").data["refresh"]
        cache.clear()
        self.demander("client@example.com")
        uid, token = self.lire_lien()

        self.assertEqual(self.confirmer(uid, token).status_code, 200)

        cache.clear()
        self.assertEqual(self.connecter("client@example.com", NOUVEAU_MOT_DE_PASSE).status_code, 200)
        self.assertEqual(self.connecter("client@example.com", MOT_DE_PASSE).status_code, 401)

        reutilisation = self.confirmer(uid, token, "Autre-Solide-2028")
        self.assertEqual(reutilisation.status_code, 400)
        self.assertIn("lien", reutilisation.data)

        renouvellement = self.api.post(
            reverse("comptes_api:mobile_renouvellement"),
            {"refresh": refresh},
            format="json",
        )
        self.assertEqual(renouvellement.status_code, 401)

    def test_confirmation_differente_refusee(self):
        self.demander("client@example.com")
        uid, token = self.lire_lien()
        reponse = self.confirmer(uid, token, NOUVEAU_MOT_DE_PASSE, "Different-Solide-2029")
        self.assertEqual(reponse.status_code, 400)
