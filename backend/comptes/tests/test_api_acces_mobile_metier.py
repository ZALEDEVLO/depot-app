from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from rest_framework_simplejwt.tokens import RefreshToken

from comptes.models import Client, Utilisateur, Vendeur


class AccesMobileMetierAPITests(APITestCase):
    mot_de_passe = "Metier!9-Mangue#72-Kilo"

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-mobile-metier@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur Mobile Métier",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Mobile Métier",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-mobile-metier@example.com",
            password=cls.mot_de_passe,
            nom="Client Mobile Métier",
            role=Utilisateur.Role.CLIENT,
        )

        cls.profil_client = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
            adresse="Adresse du client",
        )

        cls.compte_sans_profil = Utilisateur.objects.create_user(
            email="sans-profil-mobile@example.com",
            password=cls.mot_de_passe,
            nom="Client Sans Profil",
            role=Utilisateur.Role.CLIENT,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.urls_lecture = {
            "categories": reverse("catalogue_api:categories"),
            "produits": reverse("catalogue_api:produits"),
            "panier": reverse("paniers_api:mon-panier"),
            "commandes": reverse("commandes_api:mes-commandes"),
        }

    def authentifier_par_jeton(self, utilisateur=None):
        if utilisateur is None:
            utilisateur = self.compte_client

        refresh = RefreshToken.for_user(utilisateur)

        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {refresh.access_token}",
        )

        return refresh

    def verifier_lectures(self, statut_attendu):
        for nom, url in self.urls_lecture.items():
            with self.subTest(api=nom):
                reponse = self.client.get(url)

                self.assertEqual(
                    reponse.status_code,
                    statut_attendu,
                    msg=f"{nom}: {reponse.data}",
                )

    def test_client_avec_jwt_accede_aux_api(self):
        self.authentifier_par_jeton()

        self.verifier_lectures(200)

    def test_anonyme_refuse(self):
        self.verifier_lectures(403)

    def test_vendeur_avec_jwt_refuse(self):
        self.authentifier_par_jeton(
            self.compte_vendeur,
        )

        self.verifier_lectures(403)

    def test_client_sans_profil_refuse(self):
        self.authentifier_par_jeton(
            self.compte_sans_profil,
        )

        self.verifier_lectures(403)

    def test_depot_suspendu_bloque_jeton_deja_delivre(self):
        self.authentifier_par_jeton()

        self.vendeur.statut_compte = (
            Vendeur.StatutCompte.SUSPENDU
        )
        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        self.verifier_lectures(403)

    def test_vendeur_inactif_bloque_acces_client(self):
        self.authentifier_par_jeton()

        self.compte_vendeur.is_active = False
        self.compte_vendeur.save(
            update_fields=["is_active"],
        )

        self.verifier_lectures(403)

    def test_client_desactive_bloque_jeton_deja_delivre(self):
        self.authentifier_par_jeton()

        self.compte_client.is_active = False
        self.compte_client.save(
            update_fields=["is_active"],
        )

        self.verifier_lectures(403)

    def test_session_web_conserve_lecture_et_protection_csrf(self):
        self.client.force_login(
            self.compte_client,
        )

        self.verifier_lectures(200)

        reponse = self.client.delete(
            self.urls_lecture["panier"],
        )

        self.assertEqual(
            reponse.status_code,
            403,
        )
        self.assertIn(
            "CSRF",
            str(reponse.data),
        )

    def test_jwt_seul_permet_vider_panier_sans_csrf(self):
        self.authentifier_par_jeton()

        lecture = self.client.get(
            self.urls_lecture["panier"],
        )
        self.assertEqual(
            lecture.status_code,
            200,
        )

        reponse = self.client.delete(
            self.urls_lecture["panier"],
        )

        self.assertEqual(
            reponse.status_code,
            200,
        )
        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )

    def test_refresh_et_jeton_invalide_refuses(self):
        refresh = RefreshToken.for_user(
            self.compte_client,
        )

        for jeton in (
                str(refresh),
                "jeton-invalide",
        ):
            with self.subTest(jeton=jeton):
                self.client.credentials(
                    HTTP_AUTHORIZATION=f"Bearer {jeton}",
                )

                self.verifier_lectures(403)