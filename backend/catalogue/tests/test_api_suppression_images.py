import tempfile
from decimal import Decimal
from io import BytesIO

from PIL import Image

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import transaction
from django.test import override_settings
from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, ImageProduit, Produit
from catalogue.services.image_services import (
    ajouter_image_produit,
    supprimer_image_produit,
)
from comptes.models import Utilisateur, Vendeur


class SuppressionImageProduitAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-suppression-images@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-suppression-images@example.com",
            password=cls.mot_de_passe,
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="SUPPRESSION-IMAGE-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
        )

        cls.autre_produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="SUPPRESSION-IMAGE-002",
            nom="Huile",
            prix=Decimal("1000.00"),
        )

    def setUp(self):
        dossier = tempfile.TemporaryDirectory()
        self.addCleanup(dossier.cleanup)

        configuration = override_settings(
            MEDIA_ROOT=dossier.name,
        )
        configuration.enable()
        self.addCleanup(configuration.disable)

        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.connecter(self.compte_vendeur)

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

    def fichier_image(self):
        contenu = BytesIO()

        Image.new(
            "RGB",
            (20, 20),
            color="green",
        ).save(
            contenu,
            format="PNG",
        )

        return SimpleUploadedFile(
            "photo.png",
            contenu.getvalue(),
            content_type="image/png",
        )

    def ajouter_image(self, produit=None, **modifications):
        donnees = {
            "acteur": self.compte_vendeur,
            "produit_id": (produit or self.produit).pk,
            "fichier": self.fichier_image(),
        }
        donnees.update(modifications)

        return ajouter_image_produit(**donnees)

    def url_suppression(self, image_id, produit=None):
        produit = produit or self.produit

        return reverse(
            "catalogue_vendeur_api:produit-image-detail",
            kwargs={
                "pk": produit.pk,
                "image_id": image_id,
            },
        )

    def test_derniere_image_produit_publie_refusee(self):
        image = self.ajouter_image()
        nom_fichier = image.image.name
        stockage = image.image.storage

        self.produit.publie = True
        self.produit.save(update_fields=["publie"])

        reponse = self.client.delete(
            self.url_suppression(image.pk),
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("image", reponse.data)
        self.assertTrue(
            ImageProduit.objects.filter(pk=image.pk).exists()
        )
        self.assertTrue(stockage.exists(nom_fichier))

        self.produit.refresh_from_db()

        self.assertTrue(self.produit.publie)

    def test_derniere_image_non_publiee_supprimee_avec_fichier(self):
        image = self.ajouter_image()
        nom_fichier = image.image.name
        stockage = image.image.storage

        with self.captureOnCommitCallbacks(execute=True):
            reponse = self.client.delete(
                self.url_suppression(image.pk),
            )

        self.assertEqual(reponse.status_code, 204)
        self.assertEqual(reponse.content, b"")
        self.assertFalse(
            ImageProduit.objects.filter(pk=image.pk).exists()
        )
        self.assertFalse(stockage.exists(nom_fichier))
        self.assertEqual(self.produit.images.count(), 0)

    def test_suppression_principale_choisit_premiere_image(self):
        principale = self.ajouter_image(
            ordre_affichage=0,
        )

        premiere_creee = self.ajouter_image(
            ordre_affichage=1,
        )

        seconde_creee = self.ajouter_image(
            ordre_affichage=1,
        )

        plus_lointaine = self.ajouter_image(
            ordre_affichage=5,
        )

        self.produit.publie = True
        self.produit.save(update_fields=["publie"])

        with self.captureOnCommitCallbacks(execute=True):
            reponse = self.client.delete(
                self.url_suppression(principale.pk),
            )

        self.assertEqual(reponse.status_code, 204)

        premiere_creee.refresh_from_db()
        seconde_creee.refresh_from_db()
        plus_lointaine.refresh_from_db()

        self.assertTrue(premiere_creee.est_principale)
        self.assertFalse(seconde_creee.est_principale)
        self.assertFalse(plus_lointaine.est_principale)

        self.assertEqual(
            self.produit.images.filter(
                est_principale=True,
            ).count(),
            1,
        )

        self.produit.refresh_from_db()

        self.assertTrue(self.produit.publie)

    def test_suppression_secondaire_conserve_principale(self):
        principale = self.ajouter_image()
        secondaire = self.ajouter_image()

        with self.captureOnCommitCallbacks(execute=True):
            reponse = self.client.delete(
                self.url_suppression(secondaire.pk),
            )

        self.assertEqual(reponse.status_code, 204)

        principale.refresh_from_db()

        self.assertTrue(principale.est_principale)
        self.assertEqual(self.produit.images.count(), 1)

    def test_image_autre_produit_refusee(self):
        image = self.ajouter_image(
            produit=self.autre_produit,
        )

        reponse = self.client.delete(
            self.url_suppression(image.pk),
        )

        self.assertEqual(reponse.status_code, 404)
        self.assertTrue(
            ImageProduit.objects.filter(pk=image.pk).exists()
        )

    def test_produit_archive_refuse_suppression(self):
        image = self.ajouter_image()

        self.produit.archive = True
        self.produit.save(update_fields=["archive"])

        reponse = self.client.delete(
            self.url_suppression(image.pk),
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertTrue(
            ImageProduit.objects.filter(pk=image.pk).exists()
        )

    def test_anonyme_client_et_vendeur_suspendu_refuses(self):
        image = self.ajouter_image()
        url = self.url_suppression(image.pk)

        self.client.logout()
        self.client.credentials()

        anonyme = self.client.delete(url)
        self.assertEqual(anonyme.status_code, 403)

        self.connecter(self.compte_client)

        client = self.client.delete(url)
        self.assertEqual(client.status_code, 403)

        self.connecter(self.compte_vendeur)

        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        suspendu = self.client.delete(url)

        self.assertEqual(suspendu.status_code, 403)
        self.assertTrue(
            ImageProduit.objects.filter(pk=image.pk).exists()
        )

    def test_suppression_sans_csrf_refusee(self):
        image = self.ajouter_image()

        self.client.credentials()

        reponse = self.client.delete(
            self.url_suppression(image.pk),
        )

        self.assertEqual(reponse.status_code, 403)
        self.assertTrue(
            ImageProduit.objects.filter(pk=image.pk).exists()
        )

    def test_rollback_conserve_image_et_fichier(self):
        image = self.ajouter_image()
        image_id = image.pk
        nom_fichier = image.image.name
        stockage = image.image.storage

        with self.captureOnCommitCallbacks(
                execute=True,
        ) as callbacks:
            with self.assertRaises(RuntimeError):
                with transaction.atomic():
                    supprimer_image_produit(
                        acteur=self.compte_vendeur,
                        produit_id=self.produit.pk,
                        image_id=image_id,
                    )

                    raise RuntimeError(
                        "Annulation volontaire de la transaction.",
                    )

        self.assertEqual(len(callbacks), 0)
        self.assertTrue(
            ImageProduit.objects.filter(pk=image_id).exists()
        )
        self.assertTrue(stockage.exists(nom_fichier))

    def test_deuxieme_suppression_retourne_404(self):
        image = self.ajouter_image()
        url = self.url_suppression(image.pk)

        with self.captureOnCommitCallbacks(execute=True):
            premiere = self.client.delete(url)

        seconde = self.client.delete(url)

        self.assertEqual(premiere.status_code, 204)
        self.assertEqual(seconde.status_code, 404)
        self.assertEqual(self.produit.images.count(), 0)