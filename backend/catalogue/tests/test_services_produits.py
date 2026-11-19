import uuid
from decimal import Decimal

from django.core.exceptions import (
    ObjectDoesNotExist,
    PermissionDenied,
    ValidationError,
)
from django.test import TestCase

from catalogue.models import Categorie, ImageProduit, Produit
from catalogue.services.produit_services import (
    ajuster_stock,
    archiver_produit,
    creer_produit,
    lister_mes_produits,
    masquer_produit,
    modifier_produit,
    publier_produit,
)
from comptes.models import Utilisateur, Vendeur


class ProduitServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-produits@example.com",
            password="MotDePasseTest-2026!",
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.administrateur = Utilisateur.objects.create_user(
            email="admin-produits@example.com",
            password="MotDePasseTest-2026!",
            nom="Administrateur Test",
            role=Utilisateur.Role.ADMINISTRATEUR,
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-produits@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.autre_categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Boissons",
        )

    def creer(self, **modifications):
        donnees = {
            "acteur": self.compte_vendeur,
            "categorie_id": self.categorie.pk,
            "reference": "PROD-001",
            "nom": "Sac de riz",
            "prix": Decimal("15000.00"),
            "unite_vente": "sac",
            "stock_initial": Decimal("10"),
        }

        donnees.update(modifications)

        return creer_produit(**donnees)

    def ajouter_image(self, produit):
        return ImageProduit.objects.create(
            produit=produit,
            image="tests/photo.jpg",
            est_principale=True,
        )

    def test_creation_produit(self):
        produit = self.creer(nom="  Sac de riz  ")
        produit.refresh_from_db()

        self.assertEqual(produit.nom, "Sac de riz")
        self.assertEqual(produit.vendeur_id, self.vendeur.pk)
        self.assertEqual(produit.categorie_id, self.categorie.pk)
        self.assertEqual(produit.stock, Decimal("10"))
        self.assertFalse(produit.publie)
        self.assertFalse(produit.archive)

    def test_administrateur_et_client_non_autorises(self):
        produit = self.creer()

        for acteur in (self.administrateur, self.compte_client):
            with self.subTest(role=acteur.role):
                with self.assertRaises(PermissionDenied):
                    self.creer(acteur=acteur, reference="PROD-INTERDIT")

                with self.assertRaises(PermissionDenied):
                    modifier_produit(
                        acteur=acteur,
                        produit_id=produit.pk,
                        nom="Modification interdite",
                    )

                with self.assertRaises(PermissionDenied):
                    publier_produit(
                        acteur=acteur,
                        produit_id=produit.pk,
                    )

                with self.assertRaises(PermissionDenied):
                    ajuster_stock(
                        acteur=acteur,
                        produit_id=produit.pk,
                        variation=Decimal("1"),
                    )

                with self.assertRaises(PermissionDenied):
                    lister_mes_produits(acteur=acteur)

        produit.refresh_from_db()

        self.assertEqual(produit.nom, "Sac de riz")
        self.assertEqual(produit.stock, Decimal("10"))
        self.assertEqual(Produit.objects.count(), 1)

    def test_categorie_inconnue_ou_inactive_refusee(self):
        with self.assertRaises(ValidationError) as contexte:
            self.creer(categorie_id=uuid.uuid4())

        self.assertIn("categorie", contexte.exception.message_dict)

        self.autre_categorie.active = False
        self.autre_categorie.save(update_fields=["active"])

        with self.assertRaises(ValidationError) as contexte:
            self.creer(categorie_id=self.autre_categorie.pk)

        self.assertIn("categorie", contexte.exception.message_dict)
        self.assertEqual(Produit.objects.count(), 0)

    def test_reference_dupliquee_refusee(self):
        self.creer()

        with self.assertRaises(ValidationError) as contexte:
            self.creer(nom="Autre produit")

        self.assertIn("reference", contexte.exception.message_dict)
        self.assertEqual(Produit.objects.count(), 1)

    def test_prix_negatif_refuse(self):
        with self.assertRaises(ValidationError) as contexte:
            self.creer(prix=Decimal("-1"))

        self.assertIn("prix", contexte.exception.message_dict)
        self.assertEqual(Produit.objects.count(), 0)

    def test_modification_produit(self):
        produit = self.creer()

        modifier_produit(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
            categorie_id=self.autre_categorie.pk,
            nom="Bouteille d'eau",
            prix=Decimal("500.00"),
            unite_vente="bouteille",
        )

        produit.refresh_from_db()

        self.assertEqual(produit.nom, "Bouteille d'eau")
        self.assertEqual(produit.prix, Decimal("500.00"))
        self.assertEqual(produit.unite_vente, "bouteille")
        self.assertEqual(produit.categorie_id, self.autre_categorie.pk)
        self.assertEqual(produit.vendeur_id, self.vendeur.pk)
        self.assertEqual(produit.stock, Decimal("10"))

    def test_publication_exige_image(self):
        produit = self.creer()

        with self.assertRaises(ValidationError) as contexte:
            publier_produit(
                acteur=self.compte_vendeur,
                produit_id=produit.pk,
            )

        self.assertIn("images", contexte.exception.message_dict)

        produit.refresh_from_db()
        self.assertFalse(produit.publie)

        self.ajouter_image(produit)

        publier_produit(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
        )

        produit.refresh_from_db()
        self.assertTrue(produit.publie)

    def test_publication_refusee_si_categorie_inactive(self):
        produit = self.creer()
        self.ajouter_image(produit)

        self.categorie.active = False
        self.categorie.save(update_fields=["active"])

        with self.assertRaises(ValidationError) as contexte:
            publier_produit(
                acteur=self.compte_vendeur,
                produit_id=produit.pk,
            )

        self.assertIn("categorie", contexte.exception.message_dict)

        produit.refresh_from_db()
        self.assertFalse(produit.publie)

    def test_masquer_produit(self):
        produit = self.creer()
        self.ajouter_image(produit)

        publier_produit(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
        )

        masquer_produit(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
        )

        produit.refresh_from_db()
        self.assertFalse(produit.publie)

    def test_archivage_depublie_et_bloque_modification(self):
        produit = self.creer()
        self.ajouter_image(produit)

        publier_produit(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
        )

        archiver_produit(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
        )

        produit.refresh_from_db()

        self.assertTrue(produit.archive)
        self.assertFalse(produit.publie)

        with self.assertRaises(ValidationError):
            modifier_produit(
                acteur=self.compte_vendeur,
                produit_id=produit.pk,
                nom="Nouveau nom",
            )

        with self.assertRaises(ValidationError):
            publier_produit(
                acteur=self.compte_vendeur,
                produit_id=produit.pk,
            )

        with self.assertRaises(ValidationError):
            ajuster_stock(
                acteur=self.compte_vendeur,
                produit_id=produit.pk,
                variation=Decimal("1"),
            )

        produit.refresh_from_db()
        self.assertEqual(produit.nom, "Sac de riz")

    def test_ajustement_stock(self):
        produit = self.creer()

        ajuster_stock(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
            variation=Decimal("5"),
        )

        produit.refresh_from_db()
        self.assertEqual(produit.stock, Decimal("15"))

        ajuster_stock(
            acteur=self.compte_vendeur,
            produit_id=produit.pk,
            variation=Decimal("-3.500"),
        )

        produit.refresh_from_db()
        self.assertEqual(produit.stock, Decimal("11.5"))

    def test_stock_negatif_ou_variation_nulle_refuse(self):
        produit = self.creer()

        for variation in (Decimal("-11"), Decimal("0")):
            with self.subTest(variation=variation):
                with self.assertRaises(ValidationError) as contexte:
                    ajuster_stock(
                        acteur=self.compte_vendeur,
                        produit_id=produit.pk,
                        variation=variation,
                    )

                self.assertIn(
                    "variation",
                    contexte.exception.message_dict,
                )

        produit.refresh_from_db()
        self.assertEqual(produit.stock, Decimal("10"))

    def test_produit_inconnu_refuse(self):
        with self.assertRaises(ObjectDoesNotExist):
            masquer_produit(
                acteur=self.compte_vendeur,
                produit_id=uuid.uuid4(),
            )

    def test_liste_exclut_archives_par_defaut(self):
        premier = self.creer(reference="PROD-001")
        second = self.creer(
            reference="PROD-002",
            categorie_id=self.autre_categorie.pk,
        )

        archiver_produit(
            acteur=self.compte_vendeur,
            produit_id=second.pk,
        )

        liste = lister_mes_produits(acteur=self.compte_vendeur)

        self.assertEqual(
            list(liste.values_list("pk", flat=True)),
            [premier.pk],
        )

        avec_archives = lister_mes_produits(
            acteur=self.compte_vendeur,
            inclure_archives=True,
        )

        self.assertEqual(avec_archives.count(), 2)

        filtre = lister_mes_produits(
            acteur=self.compte_vendeur,
            categorie_id=self.autre_categorie.pk,
            inclure_archives=True,
        )

        self.assertEqual(
            list(filtre.values_list("pk", flat=True)),
            [second.pk],
        )