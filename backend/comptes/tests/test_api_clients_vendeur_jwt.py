from django.urls import reverse

from rest_framework.test import APITestCase

from comptes.models import Client, Utilisateur, Vendeur


class ClientsVendeurJWTAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-clients-jwt@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur JWT",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Depot JWT",
            telephone="770000011",
            adresse="Adresse depot JWT",
            statut_compte=Vendeur.StatutCompte.ACTIF,
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-jwt@example.com",
            password=cls.mot_de_passe,
            nom="Client JWT",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="771111112",
            adresse="Rufisque",
        )

        # Un compte de rôle VENDEUR, mais sans profil Vendeur.
        # Aucun deuxième dépôt n'est créé.
        cls.compte_vendeur_sans_profil = (
            Utilisateur.objects.create_user(
                email="vendeur-sans-profil-jwt@example.com",
                password=cls.mot_de_passe,
                nom="Vendeur sans profil",
                role=Utilisateur.Role.VENDEUR,
            )
        )

    def setUp(self):
        self.url_liste = reverse(
            "clients_vendeur_api:liste",
        )

    def url_detail(self, client):
        return reverse(
            "clients_vendeur_api:detail",
            kwargs={"pk": client.pk},
        )

    def connecter_avec_jeton(self, utilisateur):
        reponse = self.client.post(
            "/api/comptes/mobile/connexion/",
            {
                "email": utilisateur.email,
                "mot_de_passe": self.mot_de_passe,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            200,
            reponse.data,
        )

        self.assertIn(
            "access",
            reponse.data,
        )

        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )

        self.client.credentials(
            HTTP_AUTHORIZATION=(
                f"Bearer {reponse.data['access']}"
            ),
        )

    def verifier_acces_refuse(self):
        liste = self.client.get(
            self.url_liste,
        )

        detail = self.client.get(
            self.url_detail(self.client_depot),
        )

        self.assertEqual(
            liste.status_code,
            403,
            liste.data,
        )

        self.assertEqual(
            detail.status_code,
            403,
            detail.data,
        )

    def test_vendeur_consulte_liste_et_detail_avec_jwt(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        liste = self.client.get(
            self.url_liste,
            {
                "search": "client-jwt@example.com",
                "page_size": 1,
                "page": 1,
            },
        )

        self.assertEqual(
            liste.status_code,
            200,
            liste.data,
        )

        self.assertEqual(
            liste.data["count"],
            1,
        )

        self.assertEqual(
            len(liste.data["results"]),
            1,
        )

        self.assertEqual(
            str(liste.data["results"][0]["id"]),
            str(self.client_depot.pk),
        )

        detail = self.client.get(
            self.url_detail(self.client_depot),
        )

        self.assertEqual(
            detail.status_code,
            200,
            detail.data,
        )

        self.assertEqual(
            detail.data["nom"],
            "Client JWT",
        )

        self.assertEqual(
            detail.data["email"],
            "client-jwt@example.com",
        )

        self.assertEqual(
            detail.data["telephone"],
            "771111112",
        )

        self.assertEqual(
            detail.data["adresse"],
            "Rufisque",
        )

        self.assertTrue(
            detail.data["compte_actif"],
        )

    def test_jeton_invalide_refuse(self):
        self.client.credentials(
            HTTP_AUTHORIZATION="Bearer jeton-invalide",
        )

        self.verifier_acces_refuse()

    def test_compte_client_refuse_meme_avec_jwt_valide(self):
        self.connecter_avec_jeton(
            self.compte_client,
        )

        self.verifier_acces_refuse()

    def test_compte_vendeur_sans_profil_refuse(self):
        self.assertFalse(
            Vendeur.objects.filter(
                utilisateur=self.compte_vendeur_sans_profil,
            ).exists()
        )

        self.connecter_avec_jeton(
            self.compte_vendeur_sans_profil,
        )

        self.verifier_acces_refuse()

    def test_vendeur_suspendu_apres_connexion_refuse(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        self.vendeur.statut_compte = (
            Vendeur.StatutCompte.SUSPENDU
        )

        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        self.verifier_acces_refuse()

    def test_compte_vendeur_desactive_apres_connexion_refuse(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        self.compte_vendeur.is_active = False

        self.compte_vendeur.save(
            update_fields=["is_active"],
        )

        self.verifier_acces_refuse()