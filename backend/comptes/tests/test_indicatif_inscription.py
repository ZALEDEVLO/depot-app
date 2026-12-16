from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.urls import reverse

from rest_framework.test import APIClient

from comptes.models import Client, Utilisateur, Vendeur
from comptes.services.client_services import inscrire_client
from comptes.services.invitations_client import creer_invitation
from comptes.telephone import normaliser_telephone

MOT_DE_PASSE = "Motdepasse-Solide-2026"


@override_settings(INDICATIF_PAYS_DEFAUT="224")
class IndicatifExpliciteTests(TestCase):

    def test_formats_avec_indicatif_choisi(self):
        for saisie in ["612345678", "0612345678", "+33612345678", "0033612345678"]:
            self.assertEqual(normaliser_telephone(saisie, "33"), "+33612345678", saisie)

    def test_indicatif_avec_plus_accepte(self):
        self.assertEqual(normaliser_telephone("622123456", "+223"), "+223622123456")

    def test_numero_international_different_de_lindicatif_refuse(self):
        with self.assertRaises(ValidationError):
            normaliser_telephone("+224622123456", "33")

    def test_indicatif_invalide_refuse(self):
        for indicatif in ["0", "abc", "12345", "+"]:
            with self.assertRaises(ValidationError):
                normaliser_telephone("622123456", indicatif)


@override_settings(INDICATIF_PAYS_DEFAUT="224")
class InscriptionAvecIndicatifTests(TestCase):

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

    def creer_client(self, email, telephone, indicatif=None):
        return inscrire_client(
            nom="Client",
            email=email,
            mot_de_passe=MOT_DE_PASSE,
            telephone=telephone,
            indicatif=indicatif,
            vendeur=self.vendeur,
        )

    def connecter(self, identifiant):
        return self.api.post(
            reverse("comptes_api:mobile_connexion"),
            {"email": identifiant, "mot_de_passe": MOT_DE_PASSE},
            format="json",
        )

    def test_indicatif_choisi_enregistre(self):
        client = self.creer_client("a@example.com", "622123456", "223")
        self.assertEqual(client.telephone, "+223622123456")

    def test_meme_numero_national_dans_deux_pays_autorise(self):
        self.creer_client("a@example.com", "622123456", "223")
        self.creer_client("b@example.com", "622123456", "224")
        self.assertEqual(Client.objects.count(), 2)

    def test_connexion_numero_complet_choisit_le_bon_compte(self):
        self.creer_client("a@example.com", "622123456", "223")
        self.creer_client("b@example.com", "622123456", "224")
        reponse = self.connecter("+223622123456")
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["utilisateur"]["email"], "a@example.com")

    def test_connexion_sans_indicatif_ambigue_refusee(self):
        self.creer_client("a@example.com", "622123456", "223")
        self.creer_client("b@example.com", "622123456", "224")
        self.assertEqual(self.connecter("622123456").status_code, 401)

    def test_connexion_sans_indicatif_unique_acceptee(self):
        self.creer_client("a@example.com", "612345678", "33")
        reponse = self.connecter("612345678")
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["utilisateur"]["email"], "a@example.com")

    def donnees_inscription(self, jeton, **extra):
        donnees = {
            "nom": "Client Api",
            "invitation": jeton,
            "mot_de_passe": MOT_DE_PASSE,
            "confirmation_mot_de_passe": MOT_DE_PASSE,
            "telephone": "622123456",
            "indicatif": "223",
        }
        donnees.update(extra)
        return donnees

    def test_api_inscription_avec_indicatif(self):
        jeton = creer_invitation(self.vendeur, "api@example.com")
        reponse = self.api.post(reverse("comptes_api:inscription"), self.donnees_inscription(jeton), format="json")
        self.assertEqual(reponse.status_code, 201, reponse.data)
        self.assertEqual(reponse.data["client"]["telephone"], "+223622123456")

    def test_api_inscription_indicatif_invalide(self):
        jeton = creer_invitation(self.vendeur, "api@example.com")
        reponse = self.api.post(reverse("comptes_api:inscription"), self.donnees_inscription(jeton, indicatif="abc"), format="json")
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("indicatif", reponse.data)
