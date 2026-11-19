import tempfile
import uuid
from decimal import Decimal
from io import BytesIO

from PIL import Image

from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import (
    ObjectDoesNotExist,
    PermissionDenied,
    ValidationError,
)
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings

from catalogue.models import Categorie, ImageProduit, Produit
from catalogue.services.image_services import (
    ajouter_image_produit,
    definir_image_principale,
)
from catalogue.services.produit_services import publier_produit
from comptes.models import Utilisateur, Vendeur


class ImageProduitServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-images@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Vendeur Images",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Images",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-images@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Client Images",
            role=Utilisateur.Role.CLIENT,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="IMAGE-PROD-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
        )

    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)

        configuration = override_settings(MEDIA_ROOT=dossier.name)
        configuration.enable()
        self.addCleanup(configuration.disable)

    def fichier_image(self):
        contenu = BytesIO()

        Image.new(
            "RGB",
            (20, 20),
            color="blue",
        ).save(contenu, format="PNG")

        return SimpleUploadedFile(
            "photo.png",
            contenu.getvalue(),
            content_type="image/png",
        )

    def ajouter(self, **modifications):
        donnees = {
            "acteur": self.compte_vendeur,
            "produit_id": self.produit.pk,
            "fichier": self.fichier_image(),
        }
        donnees.update(modifications)
        return ajouter_image_produit(**donnees)

    def test_premiere_image_principale_et_fichier_enregistre(self):
        image = self.ajouter(texte_alternatif="  Sac de riz  ")
        image.refresh_from_db()

        self.assertTrue(image.est_principale)
        self.assertEqual(image.texte_alternatif, "Sac de riz")
        self.assertTrue(image.image.storage.exists(image.image.name))
        self.assertTrue(image.image.name.endswith(".png"))

    def test_deuxieme_image_secondaire_par_defaut(self):
        premiere = self.ajouter()
        seconde = self.ajouter()

        premiere.refresh_from_db()

        self.assertTrue(premiere.est_principale)
        self.assertFalse(seconde.est_principale)

    def test_ajout_nouvelle_principale_remplace_ancienne(self):
        premiere = self.ajouter()
        seconde = self.ajouter(est_principale=True)

        premiere.refresh_from_db()
        seconde.refresh_from_db()

        self.assertFalse(premiere.est_principale)
        self.assertTrue(seconde.est_principale)
        self.assertEqual(
            self.produit.images.filter(est_principale=True).count(),
            1,
        )

    def test_changement_image_principale(self):
        premiere = self.ajouter()
        seconde = self.ajouter()

        definir_image_principale(
            acteur=self.compte_vendeur,
            produit_id=self.produit.pk,
            image_id=seconde.pk,
        )

        premiere.refresh_from_db()
        seconde.refresh_from_db()

        self.assertFalse(premiere.est_principale)
        self.assertTrue(seconde.est_principale)

    def test_client_et_anonyme_refuses(self):
        for acteur in (self.compte_client, AnonymousUser()):
            with self.subTest(acteur=str(acteur)):
                with self.assertRaises(PermissionDenied):
                    self.ajouter(acteur=acteur)

        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_vendeur_suspendu_refuse(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        with self.assertRaises(PermissionDenied):
            self.ajouter()

    def test_produit_archive_refuse(self):
        self.produit.archive = True
        self.produit.save(update_fields=["archive"])

        with self.assertRaises(ValidationError):
            self.ajouter()

    def test_faux_fichier_image_refuse(self):
        fichier = SimpleUploadedFile(
            "fausse.png",
            b"ceci ne contient pas une image",
            content_type="image/png",
        )

        with self.assertRaises(ValidationError):
            self.ajouter(fichier=fichier)

        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_fichier_trop_volumineux_refuse(self):
        fichier = SimpleUploadedFile(
            "grande.png",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="image/png",
            )

        with self.assertRaises(ValidationError):
            self.ajouter(fichier=fichier)

        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_image_inconnue_refusee(self):
        with self.assertRaises(ObjectDoesNotExist):
            definir_image_principale(
                acteur=self.compte_vendeur,
                produit_id=self.produit.pk,
                image_id=uuid.uuid4(),
            )

    def test_image_autre_produit_refusee(self):
        image = self.ajouter()

        autre_produit = Produit.objects.create(
            vendeur=self.vendeur,
            categorie=self.categorie,
            reference="IMAGE-PROD-002",
            nom="Huile",
            prix=Decimal("1000.00"),
        )

        with self.assertRaises(ObjectDoesNotExist):
            definir_image_principale(
                acteur=self.compte_vendeur,
                produit_id=autre_produit.pk,
                image_id=image.pk,
            )

        image.refresh_from_db()
        self.assertTrue(image.est_principale)

    def test_donnees_invalides_conservent_ancienne_principale(self):
        premiere = self.ajouter()

        with self.assertRaises(ValidationError):
            self.ajouter(
                est_principale=True,
                ordre_affichage=-1,
            )

        premiere.refresh_from_db()

        self.assertTrue(premiere.est_principale)
        self.assertEqual(self.produit.images.count(), 1)

    def test_image_ajoutee_permet_publication(self):
        self.ajouter()

        publier_produit(
            acteur=self.compte_vendeur,
            produit_id=self.produit.pk,
        )

        self.produit.refresh_from_db()
        self.assertTrue(self.produit.publie)