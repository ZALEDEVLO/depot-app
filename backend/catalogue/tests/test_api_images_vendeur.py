import tempfile
import uuid
from decimal import Decimal
from io import BytesIO

from PIL import Image

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings
from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, ImageProduit, Produit
from comptes.models import Utilisateur, Vendeur


class ImageProduitVendeurAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-images-api@example.com",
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
            email="client-images-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
            role=Utilisateur.Role.CLIENT,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="IMAGE-API-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10"),
        )

        cls.autre_produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="IMAGE-API-002",
            nom="Huile",
            prix=Decimal("1000.00"),
            stock=Decimal("5"),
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
            color="blue",
        ).save(
            contenu,
            format="PNG",
        )

        return SimpleUploadedFile(
            "photo.png",
            contenu.getvalue(),
            content_type="image/png",
        )

    def url_ajout(self, produit=None):
        produit = produit or self.produit

        return reverse(
            "catalogue_vendeur_api:produit-images",
            kwargs={"pk": produit.pk},
        )

    def url_principale(self, image_id, produit=None):
        produit = produit or self.produit

        return reverse(
            "catalogue_vendeur_api:produit-image-principale",
            kwargs={
                "pk": produit.pk,
                "image_id": image_id,
            },
        )

    def ajouter(self, produit=None, **modifications):
        donnees = {
            "image": self.fichier_image(),
        }

        donnees.update(modifications)

        return self.client.post(
            self.url_ajout(produit=produit),
            donnees,
            format="multipart",
        )

    def test_ajout_premiere_image_principale(self):
        reponse = self.ajouter(
            texte_alternatif="  Sac de riz  ",
            ordre_affichage=2,
        )

        self.assertEqual(reponse.status_code, 201)
        self.assertTrue(reponse.data["est_principale"])
        self.assertEqual(
            reponse.data["texte_alternatif"],
            "Sac de riz",
        )
        self.assertEqual(reponse.data["ordre_affichage"], 2)
        self.assertTrue(reponse.data["image"])

        image = ImageProduit.objects.get(
            pk=reponse.data["id"],
        )

        self.assertTrue(
            image.image.storage.exists(image.image.name),
        )
        self.assertTrue(image.image.name.endswith(".png"))

    def test_seconde_image_secondaire_et_nouvelle_principale(self):
        premiere = self.ajouter()
        self.assertEqual(premiere.status_code, 201)

        seconde = self.ajouter()
        self.assertEqual(seconde.status_code, 201)
        self.assertFalse(seconde.data["est_principale"])

        troisieme = self.ajouter(
            est_principale="true",
        )

        self.assertEqual(troisieme.status_code, 201)
        self.assertTrue(troisieme.data["est_principale"])

        self.assertEqual(
            self.produit.images.filter(
                est_principale=True,
            ).count(),
            1,
        )

        ancienne = ImageProduit.objects.get(
            pk=premiere.data["id"],
        )

        self.assertFalse(ancienne.est_principale)

    def test_choisir_image_principale(self):
        premiere = self.ajouter()
        seconde = self.ajouter()

        self.assertEqual(premiere.status_code, 201)
        self.assertEqual(seconde.status_code, 201)

        reponse = self.client.post(
            self.url_principale(seconde.data["id"]),
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.data["est_principale"])
        self.assertEqual(
            self.produit.images.filter(
                est_principale=True,
            ).count(),
            1,
        )

        ancienne = ImageProduit.objects.get(
            pk=premiere.data["id"],
        )

        self.assertFalse(ancienne.est_principale)

    def test_faux_fichier_image_refuse(self):
        faux_fichier = SimpleUploadedFile(
            "fausse.png",
            b"ceci n'est pas une image",
            content_type="image/png",
        )

        reponse = self.ajouter(
            image=faux_fichier,
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("image", reponse.data)
        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_fichier_trop_volumineux_refuse(self):
        fichier = SimpleUploadedFile(
            "grande.png",
            b"x" * (5 * 1024 * 1024 + 1),
            content_type="image/png",
            )

        reponse = self.ajouter(
            image=fichier,
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("image", reponse.data)
        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_metadonnees_invalides_et_image_absente(self):
        for modifications in (
                {"ordre_affichage": -1},
                {"texte_alternatif": "x" * 151},
        ):
            with self.subTest(modifications=modifications):
                reponse = self.ajouter(
                    **modifications,
                )

                self.assertEqual(reponse.status_code, 400)

        sans_image = self.client.post(
            self.url_ajout(),
            {},
            format="multipart",
        )

        self.assertEqual(sans_image.status_code, 400)
        self.assertIn("image", sans_image.data)
        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_image_autre_produit_refusee(self):
        ajout = self.ajouter(
            produit=self.autre_produit,
        )
        self.assertEqual(ajout.status_code, 201)

        reponse = self.client.post(
            self.url_principale(ajout.data["id"]),
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 404)

        image = ImageProduit.objects.get(
            pk=ajout.data["id"],
        )

        self.assertTrue(image.est_principale)
        self.assertEqual(
            image.produit_id,
            self.autre_produit.pk,
        )

    def test_image_inconnue_refusee(self):
        reponse = self.client.post(
            self.url_principale(uuid.uuid4()),
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 404)

    def test_produit_archive_refuse_ajout_et_changement_principale(self):
        ajout = self.ajouter()
        self.assertEqual(ajout.status_code, 201)

        self.produit.archive = True
        self.produit.publie = False
        self.produit.save(
            update_fields=["archive", "publie"],
        )

        nouvel_ajout = self.ajouter()

        principale = self.client.post(
            self.url_principale(ajout.data["id"]),
            {},
            format="json",
        )

        self.assertEqual(nouvel_ajout.status_code, 400)
        self.assertEqual(principale.status_code, 400)
        self.assertEqual(ImageProduit.objects.count(), 1)

    def test_anonyme_client_et_vendeur_suspendu_refuses(self):
        self.client.logout()
        self.client.credentials()

        anonyme = self.ajouter()
        self.assertEqual(anonyme.status_code, 403)

        self.connecter(self.compte_client)

        client = self.ajouter()
        self.assertEqual(client.status_code, 403)

        self.connecter(self.compte_vendeur)

        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        suspendu = self.ajouter()

        self.assertEqual(suspendu.status_code, 403)
        self.assertEqual(ImageProduit.objects.count(), 0)

    def test_ecritures_sans_csrf_refusees(self):
        ajout = self.ajouter()
        self.assertEqual(ajout.status_code, 201)

        self.client.credentials()

        nouvel_ajout = self.ajouter()

        principale = self.client.post(
            self.url_principale(ajout.data["id"]),
            {},
            format="json",
        )

        self.assertEqual(nouvel_ajout.status_code, 403)
        self.assertEqual(principale.status_code, 403)
        self.assertEqual(ImageProduit.objects.count(), 1)

    def test_ajout_image_permet_publication_et_detail_produit(self):
        ajout = self.ajouter()
        self.assertEqual(ajout.status_code, 201)

        publication = self.client.post(
            reverse(
                "catalogue_vendeur_api:produit-publier",
                kwargs={"pk": self.produit.pk},
            ),
            {},
            format="json",
        )

        self.assertEqual(publication.status_code, 200)
        self.assertTrue(publication.data["publie"])

        detail = self.client.get(
            reverse(
                "catalogue_vendeur_api:produit-detail",
                kwargs={"pk": self.produit.pk},
            ),
        )

        self.assertEqual(detail.status_code, 200)
        self.assertEqual(len(detail.data["images"]), 1)
        self.assertTrue(
            detail.data["images"][0]["est_principale"],
        )