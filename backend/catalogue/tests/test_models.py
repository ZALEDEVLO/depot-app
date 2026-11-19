from decimal import Decimal

from django.db import IntegrityError, transaction
from django.test import TestCase

from comptes.models import Utilisateur, Vendeur

from catalogue.models import Categorie, ImageProduit, Produit


class CatalogueTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-catalogue@example.com",
            password="MotDePasseTest-2026!",
            nom="Vendeur Catalogue",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="PROD-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10.000"),
            unite_vente="sac",
        )

    def donnees_produit(self, **modifications):
        donnees = {
            "vendeur": self.vendeur,
            "categorie": self.categorie,
            "reference": "PROD-TEST",
            "nom": "Produit Test",
            "prix": Decimal("1000.00"),
            "stock": Decimal("5.000"),
        }

        donnees.update(modifications)

        return donnees

    def test_creation_categorie(self):
        categorie = Categorie(
            vendeur=self.vendeur,
            nom="Boissons",
        )

        categorie.full_clean()
        categorie.save()
        categorie.refresh_from_db()

        self.assertEqual(categorie.nom, "Boissons")
        self.assertEqual(categorie.vendeur_id, self.vendeur.pk)
        self.assertTrue(categorie.active)
        self.assertEqual(categorie.ordre_affichage, 0)

    def test_nom_categorie_duplique_refuse(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Categorie.objects.create(
                    vendeur=self.vendeur,
                    nom="Alimentation",
                )

        self.assertEqual(
            Categorie.objects.filter(
                vendeur=self.vendeur,
                nom="Alimentation",
            ).count(),
            1,
        )

    def test_creation_produit_et_valeurs_par_defaut(self):
        produit = Produit(
            **self.donnees_produit()
        )

        produit.full_clean()
        produit.save()
        produit.refresh_from_db()

        self.assertEqual(produit.vendeur_id, self.vendeur.pk)
        self.assertEqual(produit.categorie_id, self.categorie.pk)

        self.assertEqual(
            produit.prix,
            Decimal("1000.00"),
        )

        self.assertEqual(
            produit.stock,
            Decimal("5.000"),
        )

        self.assertEqual(produit.unite_vente, "piece")

        self.assertEqual(
            produit.quantite_minimale,
            Decimal("1.000"),
        )

        self.assertEqual(
            produit.pas_quantite,
            Decimal("1.000"),
        )

        self.assertEqual(
            produit.seuil_alerte_stock,
            Decimal("0.000"),
        )

        self.assertFalse(produit.publie)
        self.assertFalse(produit.archive)

    def test_reference_produit_dupliquee_refusee(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Produit.objects.create(
                    **self.donnees_produit(
                        reference=self.produit.reference,
                    )
                )

        self.assertEqual(
            Produit.objects.filter(
                reference=self.produit.reference,
            ).count(),
            1,
        )

    def test_valeurs_negatives_refusees_par_la_base(self):
        cas = {
            "prix": Decimal("-1.00"),
            "stock": Decimal("-1.000"),
            "seuil_alerte_stock": Decimal("-1.000"),
        }

        for champ, valeur in cas.items():
            with self.subTest(champ=champ):
                donnees = self.donnees_produit(
                    **{champ: valeur}
                )

                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        Produit.objects.create(**donnees)

    def test_minimum_et_pas_nuls_refuses_par_la_base(self):
        for champ in ("quantite_minimale", "pas_quantite"):
            with self.subTest(champ=champ):
                donnees = self.donnees_produit(
                    **{champ: Decimal("0")}
                )

                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        Produit.objects.create(**donnees)

    def test_produit_archive_et_publie_refuse(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Produit.objects.create(
                    **self.donnees_produit(
                        archive=True,
                        publie=True,
                    )
                )

    def test_deux_images_principales_refusees(self):
        ImageProduit.objects.create(
            produit=self.produit,
            image="tests/principale-1.jpg",
            est_principale=True,
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ImageProduit.objects.create(
                    produit=self.produit,
                    image="tests/principale-2.jpg",
                    est_principale=True,
                )

        self.assertEqual(
            self.produit.images.filter(
                est_principale=True,
            ).count(),
            1,
        )

    def test_plusieurs_images_secondaires_autorisees(self):
        ImageProduit.objects.create(
            produit=self.produit,
            image="tests/secondaire-1.jpg",
            est_principale=False,
        )

        ImageProduit.objects.create(
            produit=self.produit,
            image="tests/secondaire-2.jpg",
            est_principale=False,
        )

        self.assertEqual(
            self.produit.images.filter(
                est_principale=False,
            ).count(),
            2,
        )