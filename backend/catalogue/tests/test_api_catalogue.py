import uuid
from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APITestCase

from catalogue.models import Categorie, ImageProduit, Produit
from comptes.models import Client, Utilisateur, Vendeur


class CatalogueClientAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-catalogue-api@example.com",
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
            email="client-catalogue-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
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
        )

        cls.riz = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="API-RIZ-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10"),
            publie=True,
        )

        cls.huile = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="API-HUILE-001",
            nom="Huile",
            prix=Decimal("1000.00"),
            stock=Decimal("0"),
            publie=True,
        )

        cls.produit_masque = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="API-MASQUE-001",
            nom="Produit masqué",
            prix=Decimal("500"),
            publie=False,
        )

        cls.produit_archive = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="API-ARCHIVE-001",
            nom="Produit archivé",
            prix=Decimal("500"),
            publie=False,
            archive=True,
        )

        cls.produit_categorie_inactive = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie_inactive,
            reference="API-INACTIF-001",
            nom="Produit catégorie inactive",
            prix=Decimal("500"),
            publie=True,
        )

        ImageProduit.objects.create(
            produit=cls.riz,
            image="tests/riz.jpg",
            texte_alternatif="Sac de riz",
            est_principale=True,
        )

    def setUp(self):
        connexion_reussie = self.client.login(
            email=self.compte_client.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion_reussie)

        self.url_categories = reverse(
            "catalogue_api:categories",
        )
        self.url_produits = reverse(
            "catalogue_api:produits",
        )

    def url_detail(self, produit):
        return reverse(
            "catalogue_api:produit-detail",
            kwargs={"pk": produit.pk},
        )

    def test_acces_anonyme_refuse(self):
        self.client.logout()

        for url in (
                self.url_categories,
                self.url_produits,
                self.url_detail(self.riz),
        ):
            with self.subTest(url=url):
                reponse = self.client.get(url)

                self.assertEqual(reponse.status_code, 403)

    def test_vendeur_non_autorise_sur_catalogue_client(self):
        self.client.logout()
        self.client.login(
            email=self.compte_vendeur.email,
            password=self.mot_de_passe,
        )

        reponse = self.client.get(self.url_produits)

        self.assertEqual(reponse.status_code, 403)

    def test_client_sans_profil_refuse(self):
        compte = Utilisateur.objects.create_user(
            email="sans-profil-catalogue@example.com",
            password=self.mot_de_passe,
            nom="Sans profil",
            role=Utilisateur.Role.CLIENT,
        )

        self.client.logout()
        self.client.login(
            email=compte.email,
            password=self.mot_de_passe,
        )

        reponse = self.client.get(self.url_produits)

        self.assertEqual(reponse.status_code, 403)

    def test_depot_suspendu_refuse(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        reponse = self.client.get(self.url_produits)

        self.assertEqual(reponse.status_code, 403)

    def test_liste_categories_actives_uniquement(self):
        reponse = self.client.get(self.url_categories)

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["count"], 1)
        self.assertEqual(
            reponse.data["results"][0]["nom"],
            "Alimentation",
        )

    def test_categorie_expose_image_du_produit_publie(self):
        reponse = self.client.get(self.url_categories)

        self.assertEqual(reponse.status_code, 200)
        categorie = reponse.data["results"][0]
        self.assertTrue(categorie["image"])
        self.assertIn("tests/riz.jpg", categorie["image"])

    def test_categorie_ignore_images_produits_non_publies(self):
        categorie = Categorie.objects.create(
            vendeur=self.vendeur,
            nom="Boissons",
            ordre_affichage=2,
        )
        masque = Produit.objects.create(
            vendeur=self.vendeur,
            categorie=categorie,
            reference="API-IMG-MASQUE-001",
            nom="Boisson masquee",
            prix=Decimal("500"),
            publie=False,
        )
        archive = Produit.objects.create(
            vendeur=self.vendeur,
            categorie=categorie,
            reference="API-IMG-ARCHIVE-001",
            nom="Boisson archivee",
            prix=Decimal("500"),
            publie=False,
            archive=True,
        )
        for produit in (masque, archive):
            ImageProduit.objects.create(
                produit=produit,
                image=f"tests/{produit.reference}.jpg",
                texte_alternatif=produit.nom,
                est_principale=True,
            )

        reponse = self.client.get(self.url_categories)

        self.assertEqual(reponse.status_code, 200)
        par_nom = {c["nom"]: c for c in reponse.data["results"]}
        self.assertFalse(par_nom["Boissons"]["image"])
        self.assertTrue(par_nom["Alimentation"]["image"])
    def test_liste_produits_visibles_et_stock_nul(self):
        reponse = self.client.get(self.url_produits)

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["count"], 2)

        references = {
            produit["reference"]
            for produit in reponse.data["results"]
        }

        self.assertEqual(
            references,
            {"API-RIZ-001", "API-HUILE-001"},
        )

    def test_detail_produit_et_images(self):
        reponse = self.client.get(
            self.url_detail(self.riz),
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["reference"], "API-RIZ-001")
        self.assertEqual(reponse.data["prix"], "15000.00")
        self.assertEqual(len(reponse.data["images"]), 1)
        self.assertTrue(
            reponse.data["images"][0]["est_principale"],
        )
        self.assertNotIn("vendeur", reponse.data)
        self.assertNotIn("seuil_alerte_stock", reponse.data)

    def test_detail_produits_non_visibles_introuvable(self):
        for produit in (
                self.produit_masque,
                self.produit_archive,
                self.produit_categorie_inactive,
        ):
            with self.subTest(reference=produit.reference):
                reponse = self.client.get(
                    self.url_detail(produit),
                )

                self.assertEqual(reponse.status_code, 404)

    def test_recherche_nom_et_reference(self):
        for recherche in ("riz", "API-RIZ-001"):
            with self.subTest(recherche=recherche):
                reponse = self.client.get(
                    self.url_produits,
                    {"search": recherche},
                )

                self.assertEqual(reponse.status_code, 200)
                self.assertEqual(reponse.data["count"], 1)
                self.assertEqual(
                    reponse.data["results"][0]["reference"],
                    "API-RIZ-001",
                )

    def test_filtre_categorie(self):
        reponse = self.client.get(
            self.url_produits,
            {"categorie": str(self.categorie.pk)},
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["count"], 2)

        inconnue = self.client.get(
            self.url_produits,
            {"categorie": str(uuid.uuid4())},
        )

        self.assertEqual(inconnue.status_code, 200)
        self.assertEqual(inconnue.data["count"], 0)

        invalide = self.client.get(
            self.url_produits,
            {"categorie": "pas-un-uuid"},
        )

        self.assertEqual(invalide.status_code, 400)
        self.assertIn("categorie", invalide.data)

    def test_pagination(self):
        premiere = self.client.get(
            self.url_produits,
            {"page_size": 1},
        )

        self.assertEqual(premiere.status_code, 200)
        self.assertEqual(premiere.data["count"], 2)
        self.assertEqual(len(premiere.data["results"]), 1)
        self.assertIsNotNone(premiere.data["next"])

        seconde = self.client.get(
            self.url_produits,
            {"page_size": 1, "page": 2},
        )

        self.assertEqual(seconde.status_code, 200)
        self.assertEqual(len(seconde.data["results"]), 1)
        self.assertNotEqual(
            premiere.data["results"][0]["id"],
            seconde.data["results"][0]["id"],
        )

    def test_routes_en_lecture_seule(self):
        for url in (
                self.url_categories,
                self.url_produits,
                self.url_detail(self.riz),
        ):
            with self.subTest(url=url):
                reponse = self.client.post(
                    url,
                    {},
                    format="json",
                )

                self.assertEqual(reponse.status_code, 405)