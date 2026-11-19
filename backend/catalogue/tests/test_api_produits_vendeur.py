from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, ImageProduit, Produit
from comptes.models import Utilisateur, Vendeur


class ProduitVendeurAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-produits-api@example.com",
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
            email="client-produits-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
            role=Utilisateur.Role.CLIENT,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.categorie_inactive = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Inactive",
            active=False,
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="PRODUIT-VENDEUR-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10"),
        )

        cls.archive = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="PRODUIT-VENDEUR-ARCHIVE",
            nom="Ancien produit",
            prix=Decimal("1000"),
            archive=True,
            publie=False,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.connecter(self.compte_vendeur)

        self.url_liste = reverse(
            "catalogue_vendeur_api:produits",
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

    def url_produit(self, action="produit-detail", produit=None):
        produit = produit or self.produit

        return reverse(
            f"catalogue_vendeur_api:{action}",
            kwargs={"pk": produit.pk},
        )

    def creer(self, **modifications):
        donnees = {
            "categorie_id": str(self.categorie.pk),
            "reference": "NOUVEAU-PRODUIT-001",
            "nom": "  Huile  ",
            "prix": "1000.00",
            "stock_initial": "5.500",
            "unite_vente": "litre",
        }

        donnees.update(modifications)

        return self.client.post(
            self.url_liste,
            donnees,
            format="json",
        )

    def ajouter_image_test(self):
        return ImageProduit.objects.create(
            produit=self.produit,
            image="tests/produit-api.jpg",
            est_principale=True,
        )

    def test_liste_filtres_recherche_et_archives(self):
        liste = self.client.get(self.url_liste)

        self.assertEqual(liste.status_code, 200)
        self.assertEqual(liste.data["count"], 1)

        avec_archives = self.client.get(
            self.url_liste,
            {
                "inclure_archives": "true",
                "page_size": 1,
            },
        )

        self.assertEqual(avec_archives.status_code, 200)
        self.assertEqual(avec_archives.data["count"], 2)
        self.assertIsNotNone(avec_archives.data["next"])

        filtre = self.client.get(
            self.url_liste,
            {
                "categorie": str(self.categorie.pk),
                "search": "PRODUIT-VENDEUR-001",
            },
        )

        self.assertEqual(filtre.status_code, 200)
        self.assertEqual(filtre.data["count"], 1)
        self.assertEqual(
            filtre.data["results"][0]["reference"],
            self.produit.reference,
        )

    def test_creation_non_publiee_avec_stock_initial(self):
        reponse = self.creer()

        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(reponse.data["nom"], "Huile")
        self.assertEqual(reponse.data["stock"], "5.500")
        self.assertFalse(reponse.data["publie"])
        self.assertFalse(reponse.data["archive"])

        produit = Produit.objects.get(pk=reponse.data["id"])

        self.assertEqual(produit.vendeur_id, self.vendeur.pk)

    def test_modification_partielle_et_detail(self):
        modification = self.client.patch(
            self.url_produit(),
            {"nom": "Riz parfumé", "prix": "16000.00"},
            format="json",
        )

        self.assertEqual(modification.status_code, 200)
        self.assertEqual(modification.data["nom"], "Riz parfumé")
        self.assertEqual(modification.data["prix"], "16000.00")
        self.assertEqual(modification.data["stock"], "10.000")

        detail = self.client.get(self.url_produit())

        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["nom"], "Riz parfumé")

    def test_champs_stock_publication_archive_non_modifiables_directement(self):
        reponse = self.client.patch(
            self.url_produit(),
            {
                "description": "Nouvelle description",
                "stock": "999",
                "stock_initial": "888",
                "publie": True,
                "archive": True,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertFalse(self.produit.publie)
        self.assertFalse(self.produit.archive)
        self.assertEqual(
            self.produit.description,
            "Nouvelle description",
        )

    def test_publication_exige_image(self):
        sans_image = self.client.post(
            self.url_produit("produit-publier"),
            {},
            format="json",
        )

        self.assertEqual(sans_image.status_code, 400)
        self.assertIn("images", sans_image.data)

        self.ajouter_image_test()

        publication = self.client.post(
            self.url_produit("produit-publier"),
            {},
            format="json",
        )

        self.assertEqual(publication.status_code, 200)
        self.assertTrue(publication.data["publie"])

    def test_categorie_inactive_refusee_creation_et_publication(self):
        creation = self.creer(
            categorie_id=str(self.categorie_inactive.pk),
        )

        self.assertEqual(creation.status_code, 400)
        self.assertIn("categorie", creation.data)

        self.ajouter_image_test()

        self.categorie.active = False
        self.categorie.save(update_fields=["active"])

        publication = self.client.post(
            self.url_produit("produit-publier"),
            {},
            format="json",
        )

        self.assertEqual(publication.status_code, 400)
        self.assertIn("categorie", publication.data)

    def test_masquage(self):
        self.produit.publie = True
        self.produit.save(update_fields=["publie"])

        reponse = self.client.post(
            self.url_produit("produit-masquer"),
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertFalse(reponse.data["publie"])

    def test_archivage_bloque_modification_et_stock(self):
        self.produit.publie = True
        self.produit.save(update_fields=["publie"])

        archivage = self.client.post(
            self.url_produit("produit-archiver"),
            {},
            format="json",
        )

        self.assertEqual(archivage.status_code, 200)
        self.assertTrue(archivage.data["archive"])
        self.assertFalse(archivage.data["publie"])

        modification = self.client.patch(
            self.url_produit(),
            {"nom": "Interdit"},
            format="json",
        )

        stock = self.client.post(
            self.url_produit("produit-stock"),
            {"variation": "1"},
            format="json",
        )

        self.assertEqual(modification.status_code, 400)
        self.assertEqual(stock.status_code, 400)

        detail = self.client.get(self.url_produit())

        self.assertEqual(detail.status_code, 200)

    def test_ajustement_stock_et_variations_invalides(self):
        ajout = self.client.post(
            self.url_produit("produit-stock"),
            {"variation": "2.500"},
            format="json",
        )

        self.assertEqual(ajout.status_code, 200)
        self.assertEqual(ajout.data["stock"], "12.500")

        retrait = self.client.post(
            self.url_produit("produit-stock"),
            {"variation": "-1.500"},
            format="json",
        )

        self.assertEqual(retrait.status_code, 200)
        self.assertEqual(retrait.data["stock"], "11.000")

        for variation in ("0", "-12", "abc"):
            with self.subTest(variation=variation):
                reponse = self.client.post(
                    self.url_produit("produit-stock"),
                    {"variation": variation},
                    format="json",
                )

                self.assertEqual(reponse.status_code, 400)

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("11"))

    def test_donnees_invalides_et_reference_dupliquee(self):
        cas = (
            {"prix": "-1"},
            {"stock_initial": "-1"},
            {"pas_quantite": "0"},
            {"quantite_minimale": "0"},
            {"nom": "   "},
            {"reference": self.produit.reference},
        )

        for donnees in cas:
            with self.subTest(donnees=donnees):
                reponse = self.creer(**donnees)

                self.assertEqual(reponse.status_code, 400)

        self.assertEqual(Produit.objects.count(), 2)

        suppression = self.client.delete(self.url_produit())

        self.assertEqual(suppression.status_code, 405)

    def test_anonyme_client_et_vendeur_suspendu_refuses(self):
        self.client.logout()
        self.client.credentials()

        anonyme = self.client.get(self.url_liste)

        self.assertEqual(anonyme.status_code, 403)

        self.connecter(self.compte_client)

        client = self.client.get(self.url_liste)

        self.assertEqual(client.status_code, 403)

        self.connecter(self.compte_vendeur)

        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        suspendu = self.client.get(self.url_liste)

        self.assertEqual(suspendu.status_code, 403)

    def test_ecritures_sans_csrf_refusees(self):
        self.client.credentials()

        creation = self.creer()

        modification = self.client.patch(
            self.url_produit(),
            {"nom": "Interdit"},
            format="json",
        )

        self.assertEqual(creation.status_code, 403)
        self.assertEqual(modification.status_code, 403)

        for action in (
                "produit-publier",
                "produit-masquer",
                "produit-archiver",
                "produit-stock",
        ):
            with self.subTest(action=action):
                reponse = self.client.post(
                    self.url_produit(action),
                    {"variation": "1"},
                    format="json",
                )

                self.assertEqual(reponse.status_code, 403)

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertFalse(self.produit.publie)
        self.assertFalse(self.produit.archive)
        self.assertEqual(Produit.objects.count(), 2)
