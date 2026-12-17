from django.core.cache import cache
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from comptes.models import Client, Utilisateur, Vendeur
from comptes.services.client_services import inscrire_client

MOT_DE_PASSE = "Motdepasse-Solide-2026"
URL = "/api/comptes/profil/"


@override_settings(INDICATIF_PAYS_DEFAUT="224")
class ProfilTelephoneTests(TestCase):

    def setUp(self):
        cache.clear()
        self.proprietaire = Utilisateur.objects.create_user(
            email="vendeur@example.com", password=MOT_DE_PASSE,
            nom="Vendeur", role=Utilisateur.Role.VENDEUR,
        )
        self.vendeur = Vendeur.objects.create(
            utilisateur=self.proprietaire, nom_depot="Depot",
            telephone="+224600000000", adresse="Conakry",
        )
        for email, numero in (("client@example.com", "622123456"), ("autre@example.com", "655000111")):
            inscrire_client(
                nom="Client", email=email, mot_de_passe=MOT_DE_PASSE,
                telephone=numero, indicatif="224", vendeur=self.vendeur,
            )
        self.utilisateur = Utilisateur.objects.get(email="client@example.com")
        self.api = APIClient()
        self.api.force_authenticate(user=self.utilisateur)

    def modifier(self, **donnees):
        return self.api.patch(URL, donnees, format="json")

    def numero(self):
        return Client.objects.get(utilisateur=self.utilisateur).telephone

    def test_changement_avec_mot_de_passe_enregistre_le_numero_normalise(self):
        reponse = self.modifier(
            telephone="677 11 22 33", indicatif="223", mot_de_passe_actuel=MOT_DE_PASSE,
        )
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data["telephone"], "+223677112233")
        self.assertEqual(self.numero(), "+223677112233")

    def test_changement_sans_mot_de_passe_refuse(self):
        reponse = self.modifier(telephone="677112233", indicatif="224")
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("mot_de_passe_actuel", reponse.data)
        self.assertEqual(self.numero(), "+224622123456")

    def test_mauvais_mot_de_passe_refuse(self):
        reponse = self.modifier(
            telephone="677112233", indicatif="224", mot_de_passe_actuel="Mauvais-mot-de-passe-1",
        )
        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(self.numero(), "+224622123456")

    def test_numero_deja_utilise_refuse(self):
        reponse = self.modifier(
            telephone="655000111", indicatif="224", mot_de_passe_actuel=MOT_DE_PASSE,
        )
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("telephone", reponse.data)
        self.assertEqual(self.numero(), "+224622123456")

    def test_numero_equivalent_a_l_actuel_sans_mot_de_passe(self):
        for saisie in ({"telephone": "+224622123456"}, {"telephone": "622123456", "indicatif": "224"}):
            reponse = self.modifier(nom="Client", **saisie)
            self.assertEqual(reponse.status_code, 200, reponse.data)
            self.assertEqual(self.numero(), "+224622123456")

    def test_numero_ou_indicatif_invalide_refuse(self):
        for saisie in (
            {"telephone": "abc", "indicatif": "224"},
            {"telephone": "677112233", "indicatif": "0"},
            {"telephone": "12", "indicatif": "224"},
        ):
            reponse = self.modifier(mot_de_passe_actuel=MOT_DE_PASSE, **saisie)
            self.assertEqual(reponse.status_code, 400, saisie)
            self.assertEqual(self.numero(), "+224622123456")

    def test_vendeur_garde_la_modification_libre_de_son_telephone(self):
        self.api.force_authenticate(user=self.proprietaire)
        reponse = self.modifier(telephone="779999999")
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.vendeur.refresh_from_db()
        self.assertEqual(self.vendeur.telephone, "779999999")
