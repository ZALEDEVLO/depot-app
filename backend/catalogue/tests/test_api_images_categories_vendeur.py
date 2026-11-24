from decimal import Decimal
from uuid import uuid4

from django.urls import reverse
from rest_framework.test import APITestCase

from catalogue.api.images_categories_vendeur import avec_image_representative
from catalogue.api.serializers_vendeur import CategorieVendeurSerializer
from catalogue.models import Categorie, Produit, ImageProduit
from comptes.models import Utilisateur, Vendeur


class ImagesCategoriesVendeurAPITests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.compte = Utilisateur.objects.create_user(
            email="images-categories-vendeur@example.com", password="Depot!9-Mangue72-Image",
            nom="Vendeur images", role=Utilisateur.Role.VENDEUR,
        )
        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte, nom_depot="Depot images", telephone="770000001", adresse="Dakar",
        )
        cls.categorie = Categorie.objects.create(vendeur=cls.vendeur, nom="Alimentation")
        cls.autre_categorie = Categorie.objects.create(vendeur=cls.vendeur, nom="Boissons")

    def setUp(self):
        self.client.force_authenticate(self.compte)
        self.url = reverse("catalogue_vendeur_api:categories")

    def produit(self, **valeurs):
        donnees = {"vendeur": self.vendeur, "categorie": self.categorie, "nom": "Produit",
                   "reference": uuid4().hex, "prix": Decimal("500")}
        donnees.update(valeurs)
        return Produit.objects.create(**donnees)

    def image(self, produit=None, chemin="produits/images/test.jpg", **valeurs):
        return ImageProduit.objects.create(produit=produit or self.produit(), image=chemin, **valeurs)

    def detail(self, categorie=None):
        categorie = categorie or self.categorie
        reponse = self.client.get(reverse("catalogue_vendeur_api:categorie-detail", kwargs={"pk": categorie.pk}))
        self.assertEqual(reponse.status_code, 200, str(reponse.data))
        return reponse.data

    def test_aucune_photo_renvoie_null(self):
        self.assertIsNone(self.detail()["image"])

    def test_photo_principale_prioritaire(self):
        produit = self.produit()
        self.image(produit, "produits/images/secondaire.jpg", ordre_affichage=0)
        self.image(produit, "produits/images/principale.jpg", est_principale=True, ordre_affichage=9)
        self.assertTrue(self.detail()["image"].endswith("/produits/images/principale.jpg"))

    def test_premiere_photo_selon_ordre_si_aucune_principale(self):
        produit = self.produit()
        self.image(produit, "produits/images/apres.jpg", ordre_affichage=4)
        self.image(produit, "produits/images/avant.jpg", ordre_affichage=1)
        self.assertTrue(self.detail()["image"].endswith("/produits/images/avant.jpg"))

    def test_aucun_emprunt_de_photo_autre_categorie(self):
        self.image(self.produit(categorie=self.autre_categorie))
        self.assertIsNone(self.detail()["image"])
        self.assertIsNotNone(self.detail(self.autre_categorie)["image"])

    def test_produits_archives_exclus(self):
        self.image(self.produit(archive=True))
        self.assertIsNone(self.detail()["image"])

    def test_photo_produit_non_publie_visible_pour_vendeur(self):
        self.image(self.produit(publie=False))
        self.assertIsNotNone(self.detail()["image"])

    def test_categorie_inactive_garde_son_illustration_vendeur(self):
        self.categorie.active = False
        self.categorie.save(update_fields=["active"])
        self.image()
        self.assertIsNotNone(self.detail()["image"])

    def test_photo_propre_categorie_conservee_en_repli(self):
        self.categorie.image = "categories/propre.jpg"
        self.categorie.save(update_fields=["image"])
        self.assertTrue(self.detail()["image"].endswith("/categories/propre.jpg"))

    def test_photo_produit_prioritaire_sans_ecraser_image_enregistree(self):
        self.categorie.image = "categories/originale.jpg"
        self.categorie.save(update_fields=["image"])
        self.image(chemin="produits/images/representative.jpg")
        self.assertTrue(self.detail()["image"].endswith("/produits/images/representative.jpg"))
        self.categorie.refresh_from_db()
        self.assertEqual(self.categorie.image.name, "categories/originale.jpg")

    def test_liste_renvoie_url_absolue(self):
        self.image()
        reponse = self.client.get(self.url)
        self.assertEqual(reponse.status_code, 200)
        ligne = next(c for c in reponse.data["results"] if c["id"] == str(self.categorie.pk))
        self.assertTrue(ligne["image"].startswith("http://testserver/"))
        self.assertTrue(ligne["image"].endswith("/produits/images/test.jpg"))

    def test_detail_et_liste_utilisent_la_meme_selection(self):
        self.image()
        reponse = self.client.get(self.url)
        ligne = next(c for c in reponse.data["results"] if c["id"] == str(self.categorie.pk))
        self.assertEqual(ligne["image"], self.detail()["image"])

    def test_suppression_image_repercutee_a_la_lecture_suivante(self):
        photo = self.image()
        self.assertIsNotNone(self.detail()["image"])
        photo.delete()
        self.assertIsNone(self.detail()["image"])

    def test_images_vides_ignorees(self):
        self.image(chemin="", est_principale=True)
        self.image(chemin="produits/images/valide.jpg")
        self.assertTrue(self.detail()["image"].endswith("/produits/images/valide.jpg"))

    def test_serialisation_liste_une_requete_sans_n_plus_un(self):
        for i in range(8):
            categorie = Categorie.objects.create(vendeur=self.vendeur, nom=f"Categorie {i}")
            self.image(self.produit(categorie=categorie))
        queryset = avec_image_representative(Categorie.objects.filter(vendeur=self.vendeur))
        with self.assertNumQueries(1):
            donnees = CategorieVendeurSerializer(queryset, many=True).data
            self.assertEqual(len(donnees), 10)

    def test_creation_categorie_sans_photo_reste_possible(self):
        reponse = self.client.post(self.url, {"nom": "Nouvelle categorie"}, format="json")
        self.assertEqual(reponse.status_code, 201, str(reponse.data))
        self.assertIsNone(reponse.data["image"])

    def test_champ_image_non_modifiable_depuis_formulaire_categorie(self):
        self.image()
        url = reverse("catalogue_vendeur_api:categorie-detail", kwargs={"pk": self.categorie.pk})
        reponse = self.client.patch(url, {"description": "Description modifiee", "image": "https://example.com/fausse.jpg"}, format="json")
        self.assertEqual(reponse.status_code, 200, str(reponse.data))
        self.categorie.refresh_from_db()
        self.assertFalse(self.categorie.image)
        self.assertTrue(reponse.data["image"].endswith("/produits/images/test.jpg"))
