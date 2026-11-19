import uuid
from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, Produit
from comptes.models import Utilisateur, Vendeur


class CategorieVendeurAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-categories-api@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur API",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt API",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-categories-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
            role=Utilisateur.Role.CLIENT,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
            ordre_affichage=1,
        )

        cls.categorie_inactive = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Ancienne catégorie",
            active=False,
            ordre_affichage=2,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.connecter(self.compte_vendeur)

        self.url_liste = reverse(
            "catalogue_vendeur_api:categories",
        )

    def connecter(self, utilisateur):
        self.client.logout()
        self.client.credentials()

        connexion = self.client.login(
            email=utilisateur.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion)

        csrf = self.client.get(
            reverse("comptes_api:csrf"),
        )
        self.assertEqual(csrf.status_code, 200)

        self.client.credentials(
            HTTP_X_CSRFTOKEN=csrf.data["csrfToken"],
        )

    def url_categorie(self, action="categorie-detail", categorie=None):
        categorie = categorie or self.categorie

        return reverse(
            f"catalogue_vendeur_api:{action}",
            kwargs={"pk": categorie.pk},
        )

    def test_liste_inclut_categories_inactives_et_pagination(self):
        reponse = self.client.get(
            self.url_liste,
            {"page_size": 1},
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["count"], 2)
        self.assertEqual(len(reponse.data["results"]), 1)
        self.assertEqual(
            reponse.data["results"][0]["nom"],
            "Alimentation",
        )
        self.assertIsNotNone(reponse.data["next"])

        seconde = self.client.get(
            self.url_liste,
            {"page_size": 1, "page": 2},
        )

        self.assertEqual(seconde.status_code, 200)
        self.assertFalse(
            seconde.data["results"][0]["active"],
        )

    def test_creation_categorie(self):
        reponse = self.client.post(
            self.url_liste,
            {
                "nom": "  Boissons  ",
                "description": "Eau et jus",
                "ordre_affichage": 3,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(reponse.data["nom"], "Boissons")
        self.assertTrue(reponse.data["active"])

        categorie = Categorie.objects.get(
            pk=reponse.data["id"],
        )

        self.assertEqual(
            categorie.vendeur_id,
            self.vendeur.pk,
        )

    def test_nom_duplique_retourne_400(self):
        reponse = self.client.post(
            self.url_liste,
            {"nom": "Alimentation"},
            format="json",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(Categorie.objects.count(), 2)

    def test_modifier_partiellement_categorie(self):
        reponse = self.client.patch(
            self.url_categorie(),
            {"description": "Description modifiée"},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["nom"], "Alimentation")
        self.assertEqual(
            reponse.data["description"],
            "Description modifiée",
        )

    def test_desactiver_cache_produits_du_catalogue_client(self):
        produit = Produit.objects.create(
            vendeur=self.vendeur,
            categorie=self.categorie,
            reference="CAT-VENDEUR-API-001",
            nom="Riz",
            prix=Decimal("1000"),
            publie=True,
        )

        reponse = self.client.post(
            self.url_categorie("categorie-desactiver"),
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertFalse(reponse.data["active"])

        from comptes.models import Client

        Client.objects.create(
            utilisateur=self.compte_client,
            vendeur=self.vendeur,
            telephone="770000002",
        )

        self.connecter(self.compte_client)

        catalogue = self.client.get(
            reverse("catalogue_api:produits"),
        )

        self.assertEqual(catalogue.status_code, 200)
        self.assertEqual(catalogue.data["count"], 0)

        produit.refresh_from_db()

        self.assertTrue(produit.publie)

    def test_activer_categorie(self):
        reponse = self.client.post(
            self.url_categorie(
                "categorie-activer",
                categorie=self.categorie_inactive,
            ),
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.data["active"])

    def test_anonyme_et_client_refuses(self):
        self.client.logout()
        self.client.credentials()

        anonyme = self.client.get(self.url_liste)
        self.assertEqual(anonyme.status_code, 403)

        self.connecter(self.compte_client)

        liste = self.client.get(self.url_liste)
        creation = self.client.post(
            self.url_liste,
            {"nom": "Interdite"},
            format="json",
        )

        self.assertEqual(liste.status_code, 403)
        self.assertEqual(creation.status_code, 403)

    def test_vendeur_suspendu_refuse(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        liste = self.client.get(self.url_liste)
        modification = self.client.patch(
            self.url_categorie(),
            {"nom": "Modification interdite"},
            format="json",
        )

        self.assertEqual(liste.status_code, 403)
        self.assertEqual(modification.status_code, 403)

    def test_ecritures_sans_csrf_refusees(self):
        self.client.credentials()

        creation = self.client.post(
            self.url_liste,
            {"nom": "Boissons"},
            format="json",
        )

        modification = self.client.patch(
            self.url_categorie(),
            {"nom": "Modification"},
            format="json",
        )

        activation = self.client.post(
            self.url_categorie(
                "categorie-activer",
                categorie=self.categorie_inactive,
            ),
            {},
            format="json",
        )

        desactivation = self.client.post(
            self.url_categorie("categorie-desactiver"),
            {},
            format="json",
        )

        for reponse in (
                creation,
                modification,
                activation,
                desactivation,
        ):
            self.assertEqual(reponse.status_code, 403)

        self.categorie.refresh_from_db()
        self.categorie_inactive.refresh_from_db()

        self.assertTrue(self.categorie.active)
        self.assertFalse(self.categorie_inactive.active)
        self.assertEqual(Categorie.objects.count(), 2)

    def test_champ_active_non_modifiable_directement(self):
        reponse = self.client.patch(
            self.url_categorie(),
            {
                "description": "Nouvelle description",
                "active": False,
                "vendeur_id": str(uuid.uuid4()),
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)

        self.categorie.refresh_from_db()

        self.assertTrue(self.categorie.active)
        self.assertEqual(
            self.categorie.vendeur_id,
            self.vendeur.pk,
        )
        self.assertEqual(
            self.categorie.description,
            "Nouvelle description",
        )

    def test_suppression_directe_refusee(self):
        reponse = self.client.delete(
            self.url_categorie(),
        )

        self.assertEqual(reponse.status_code, 405)
        self.assertTrue(
            Categorie.objects.filter(
                pk=self.categorie.pk,
            ).exists()
        )

    def test_categorie_inconnue_et_donnees_invalides(self):
        inconnue = reverse(
            "catalogue_vendeur_api:categorie-detail",
            kwargs={"pk": uuid.uuid4()},
        )

        detail = self.client.get(inconnue)
        self.assertEqual(detail.status_code, 404)

        for donnees in (
                {"nom": "   "},
                {"nom": "Boissons", "ordre_affichage": -1},
        ):
            with self.subTest(donnees=donnees):
                reponse = self.client.post(
                    self.url_liste,
                    donnees,
                    format="json",
                )

                self.assertEqual(reponse.status_code, 400)

        self.assertEqual(Categorie.objects.count(), 2)