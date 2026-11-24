from django.contrib.auth import get_user_model
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APIClient, APITestCase
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken

from comptes.models import Client, Vendeur

Utilisateur = get_user_model()


@override_settings(PASSWORD_HASHERS=["django.contrib.auth.hashers.MD5PasswordHasher"])
class ProfilCompteAPITests(APITestCase):
    ancien = "Compte!9-Mangue#72-Kilo"
    nouveau = "Securite!8-Baobab#31-Soleil"

    @classmethod
    def setUpTestData(cls):
        cls.vendeur_user = Utilisateur.objects.create_user(
            email="vendeur-profil@example.com", password=cls.ancien,
            nom="Vendeur Profil", role=Utilisateur.Role.VENDEUR,
        )
        cls.depot = Vendeur.objects.create(
            utilisateur=cls.vendeur_user, nom_depot="Dépôt initial",
            telephone="770000001", adresse="Adresse vendeur",
        )
        cls.client_user = Utilisateur.objects.create_user(
            email="client-profil@example.com", password=cls.ancien,
            nom="Client Profil", role=Utilisateur.Role.CLIENT,
        )
        cls.profil = Client.objects.create(
            utilisateur=cls.client_user, vendeur=cls.depot,
            telephone="770000002", adresse="Adresse client",
        )
        cls.autre_user = Utilisateur.objects.create_user(
            email="autre-profil@example.com", password=cls.ancien,
            nom="Autre Client", role=Utilisateur.Role.CLIENT,
        )
        cls.autre = Client.objects.create(
            utilisateur=cls.autre_user, vendeur=cls.depot,
            telephone="770000003", adresse="Autre adresse",
        )

    def setUp(self):
        self.url = reverse("comptes_api:mon-profil")
        self.url_depot = reverse("comptes_api:mon-depot")
        self.url_password = reverse("comptes_api:changer-mot-de-passe")
        self.client.force_authenticate(self.client_user)

    def patch(self, donnees):
        return self.client.patch(self.url, donnees, format="json")

    def changer(self, client_api=None, **modifications):
        api = client_api if client_api is not None else self.client
        donnees = {
            "mot_de_passe_actuel": self.ancien,
            "nouveau_mot_de_passe": self.nouveau,
            "confirmation_mot_de_passe": self.nouveau,
        }
        donnees.update(modifications)
        return api.post(self.url_password, donnees, format="json")

    def test_lecture_client_sans_donnees_sensibles(self):
        reponse = self.client.get(self.url)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(set(reponse.data), {"id", "nom", "email", "role", "telephone", "adresse", "depot"})
        self.assertEqual(reponse.data["depot"], {"nom_depot": "Dépôt initial"})
        self.assertEqual(reponse.data["telephone"], "770000002")
        self.assertIn("no-store", reponse["Cache-Control"])

    def test_lecture_vendeur(self):
        self.client.force_authenticate(self.vendeur_user)
        reponse = self.client.get(self.url)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["role"], "VENDEUR")
        self.assertEqual(reponse.data["telephone"], "770000001")

    def test_anonyme_refuse(self):
        self.client.force_authenticate(user=None)
        self.assertIn(self.client.get(self.url).status_code, (401, 403))
        self.assertIn(self.patch({"nom": "Interdit"}).status_code, (401, 403))
        self.assertIn(self.changer().status_code, (401, 403))

    def test_client_modifie_ses_informations_uniquement(self):
        reponse = self.patch({"nom": " Nouveau nom ", "telephone": " 771234567 ", "adresse": " Nouvelle adresse "})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data["nom"], "Nouveau nom")
        self.assertEqual(reponse.data["telephone"], "771234567")
        self.autre_user.refresh_from_db()
        self.depot.refresh_from_db()
        self.assertEqual(self.autre_user.nom, "Autre Client")
        self.assertEqual(self.depot.nom_depot, "Dépôt initial")

    def test_vendeur_modifie_informations_sans_changer_nom_depot(self):
        self.client.force_authenticate(self.vendeur_user)
        reponse = self.patch({"nom": "Titulaire actualisé", "telephone": "779999999", "adresse": "Nouvelle adresse vendeur"})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.depot.refresh_from_db()
        self.assertEqual(self.depot.nom_depot, "Dépôt initial")
        self.assertEqual(self.depot.telephone, "779999999")

    def test_adresse_client_peut_etre_vide(self):
        self.assertEqual(self.patch({"adresse": ""}).status_code, 200)

    def test_adresse_vendeur_obligatoire_sans_enregistrement_partiel(self):
        self.client.force_authenticate(self.vendeur_user)
        reponse = self.patch({"nom": "Ne pas enregistrer", "adresse": ""})
        self.assertEqual(reponse.status_code, 400)
        self.vendeur_user.refresh_from_db()
        self.assertEqual(self.vendeur_user.nom, "Vendeur Profil")

    def test_champs_vides_et_longueurs_refuses(self):
        for donnees in ({"nom": "   "}, {"telephone": " "}, {"nom": "x" * 151}, {"telephone": "1" * 31}, {"email": "invalide"}):
            with self.subTest(donnees=donnees):
                self.assertEqual(self.patch(donnees).status_code, 400)

    def test_champs_sensibles_refuses_sans_modification(self):
        for champ, valeur in {
            "id": str(self.autre_user.pk), "role": "ADMINISTRATEUR",
            "is_staff": True, "is_superuser": True, "is_active": False,
            "vendeur_id": str(self.depot.pk), "nom_depot": "Interdit",
            "password": "Interdit", "utilisateur_id": str(self.autre_user.pk),
        }.items():
            with self.subTest(champ=champ):
                self.assertEqual(self.patch({"nom": "Interdit", champ: valeur}).status_code, 400)
        self.client_user.refresh_from_db()
        self.assertEqual(self.client_user.nom, "Client Profil")
        self.assertEqual(self.client_user.role, "CLIENT")

    def test_aucune_information_refusee(self):
        self.assertEqual(self.patch({}).status_code, 400)

    def test_email_change_exige_mot_de_passe_actuel(self):
        for mot_de_passe in (None, "incorrect"):
            donnees = {"email": "nouveau@example.com"}
            if mot_de_passe is not None:
                donnees["mot_de_passe_actuel"] = mot_de_passe
            self.assertEqual(self.patch(donnees).status_code, 400)
        self.client_user.refresh_from_db()
        self.assertEqual(self.client_user.email, "client-profil@example.com")

    def test_email_change_avec_confirmation(self):
        reponse = self.patch({"email": "nouveau@example.com", "mot_de_passe_actuel": self.ancien})
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertEqual(reponse.data["email"], "nouveau@example.com")
        self.assertNotIn("mot_de_passe_actuel", reponse.data)

    def test_email_duplique_insensible_a_la_casse_refuse(self):
        reponse = self.patch({"email": "AUTRE-PROFIL@example.com", "mot_de_passe_actuel": self.ancien})
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("email", reponse.data)

    def test_email_inchange_sans_confirmation(self):
        self.assertEqual(self.patch({"email": self.client_user.email}).status_code, 200)

    def test_nom_depot_modifiable_par_vendeur(self):
        self.client.force_authenticate(self.vendeur_user)
        reponse = self.client.patch(self.url_depot, {"nom_depot": " Nouveau dépôt "}, format="json")
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.depot.refresh_from_db()
        self.vendeur_user.refresh_from_db()
        self.assertEqual(self.depot.nom_depot, "Nouveau dépôt")
        self.assertEqual(self.vendeur_user.nom, "Vendeur Profil")
        self.client.force_authenticate(self.client_user)
        self.assertEqual(self.client.get(self.url).data["depot"]["nom_depot"], "Nouveau dépôt")

    def test_client_ne_peut_pas_renommer_depot(self):
        reponse = self.client.patch(self.url_depot, {"nom_depot": "Interdit"}, format="json")
        self.assertEqual(reponse.status_code, 403)

    def test_depot_nom_vide_long_ou_champ_inattendu_refuse(self):
        self.client.force_authenticate(self.vendeur_user)
        for donnees in ({"nom_depot": " "}, {"nom_depot": "x" * 151}, {"nom_depot": "Valide", "statut_compte": "ACTIF"}):
            with self.subTest(donnees=donnees):
                self.assertEqual(self.client.patch(self.url_depot, donnees, format="json").status_code, 400)

    def test_vendeur_suspendu_ne_renomme_pas_depot(self):
        self.depot.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.depot.save(update_fields=["statut_compte"])
        self.client.force_authenticate(self.vendeur_user)
        self.assertEqual(self.client.patch(self.url_depot, {"nom_depot": "Interdit"}, format="json").status_code, 403)

    def test_compte_sans_profil_refuse(self):
        sans_profil = Utilisateur.objects.create_user(email="sans-profil-chantier5@example.com", nom="Sans profil", password=self.ancien)
        self.client.force_authenticate(sans_profil)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_compte_inactif_refuse_meme_authentifie_artificiellement(self):
        self.client_user.is_active = False
        self.client_user.save(update_fields=["is_active"])
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_administrateur_refuse(self):
        admin = Utilisateur.objects.create_user(email="admin-profil@example.com", nom="Admin", role="ADMINISTRATEUR", password=self.ancien)
        self.client.force_authenticate(admin)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_mot_de_passe_change_pour_client_et_vendeur(self):
        for utilisateur in (self.client_user, self.vendeur_user):
            with self.subTest(role=utilisateur.role):
                self.client.force_authenticate(utilisateur)
                reponse = self.changer()
                self.assertEqual(reponse.status_code, 200, reponse.data)
                self.assertTrue(reponse.data["reconnexion_requise"])
                utilisateur.refresh_from_db()
                self.assertTrue(utilisateur.check_password(self.nouveau))
                self.assertFalse(utilisateur.check_password(self.ancien))
                self.assertNotIn(self.nouveau, str(reponse.data))

    def test_mauvais_mot_de_passe_actuel_refuse(self):
        self.assertEqual(self.changer(mot_de_passe_actuel="incorrect").status_code, 400)
        self.client_user.refresh_from_db()
        self.assertTrue(self.client_user.check_password(self.ancien))

    def test_confirmation_differente_refusee(self):
        self.assertEqual(self.changer(confirmation_mot_de_passe="Different!72").status_code, 400)

    def test_mot_de_passe_faible_vide_ou_identique_refuse(self):
        for valeur in ("123", "   ", self.ancien):
            with self.subTest(valeur=valeur):
                reponse = self.changer(nouveau_mot_de_passe=valeur, confirmation_mot_de_passe=valeur)
                self.assertEqual(reponse.status_code, 400)

    def test_mot_de_passe_espaces_preserves(self):
        valeur = "  Phrase!83-Citron#72-Kilo  "
        reponse = self.changer(nouveau_mot_de_passe=valeur, confirmation_mot_de_passe=valeur)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.client_user.refresh_from_db()
        self.assertTrue(self.client_user.check_password(valeur))
        self.assertFalse(self.client_user.check_password(valeur.strip()))

    def test_changement_ne_modifie_pas_les_autres_comptes(self):
        self.assertEqual(self.changer().status_code, 200)
        self.autre_user.refresh_from_db()
        self.assertTrue(self.autre_user.check_password(self.ancien))

    def test_session_web_exige_csrf_pour_les_trois_ecritures(self):
        api = APIClient(enforce_csrf_checks=True)
        api.force_login(self.vendeur_user)
        for methode, url, donnees in (
            ("patch", self.url, {"nom": "Interdit"}),
            ("patch", self.url_depot, {"nom_depot": "Interdit"}),
            ("post", self.url_password, {"mot_de_passe_actuel": self.ancien}),
        ):
            with self.subTest(url=url):
                reponse = getattr(api, methode)(url, donnees, format="json")
                self.assertEqual(reponse.status_code, 403)
                self.assertIn("CSRF", str(reponse.data))

    def test_changement_web_ferme_session_courante_et_invalide_autre_session(self):
        premiere = APIClient(enforce_csrf_checks=True)
        seconde = APIClient(enforce_csrf_checks=True)
        premiere.force_login(self.client_user)
        seconde.force_login(self.client_user)
        csrf = premiere.get(reverse("comptes_api:csrf")).data["csrfToken"]
        reponse = premiere.post(self.url_password, {
            "mot_de_passe_actuel": self.ancien,
            "nouveau_mot_de_passe": self.nouveau,
            "confirmation_mot_de_passe": self.nouveau,
        }, format="json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertNotIn("_auth_user_id", premiere.session)
        self.assertIn(seconde.get(self.url).status_code, (401, 403))

    def test_jwt_permet_modifier_profil_sans_session(self):
        api = APIClient(enforce_csrf_checks=True)
        refresh = RefreshToken.for_user(self.client_user)
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}")
        reponse = api.patch(self.url, {"nom": "Client mobile actualisé"}, format="json")
        self.assertEqual(reponse.status_code, 200, reponse.data)
        self.assertNotIn("_auth_user_id", api.session)

    def test_changement_invalide_anciens_access_et_refresh(self):
        self.assertTrue(api_settings.CHECK_REVOKE_TOKEN)
        refresh = RefreshToken.for_user(self.client_user)
        ancien_access = str(refresh.access_token)
        ancien_refresh = str(refresh)
        api = APIClient(enforce_csrf_checks=True)
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {ancien_access}")
        self.assertEqual(self.changer(client_api=api).status_code, 200)
        self.assertIn(api.get(self.url).status_code, (401, 403))
        api.credentials()
        renouvellement = api.post(reverse("comptes_api:mobile_renouvellement"), {"refresh": ancien_refresh}, format="json")
        self.assertEqual(renouvellement.status_code, 401)
