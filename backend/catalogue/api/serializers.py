from rest_framework import serializers

from catalogue.models import Categorie, ImageProduit, Produit
from catalogue.services.miniatures import assurer_miniature
from .images_categories_vendeur import image_representative


class CategorieClientSerializer(serializers.ModelSerializer):
    image = serializers.SerializerMethodField()

    def get_image(self, categorie):
        return image_representative(
            categorie, self.context.get("request"), publies_seulement=True,
            miniature=True,
        )

    class Meta:
        model = Categorie

        fields = (
            "id",
            "nom",
            "description",
            "image",
            "ordre_affichage",
        )

        read_only_fields = fields


class CategorieProduitClientSerializer(serializers.ModelSerializer):
    class Meta:
        model = Categorie

        fields = (
            "id",
            "nom",
            "description",
            "image",
            "ordre_affichage",
        )

        read_only_fields = fields


class ImageProduitClientSerializer(serializers.ModelSerializer):
    miniature = serializers.SerializerMethodField()

    def get_miniature(self, image_produit):
        nom = assurer_miniature(image_produit.image)
        if not nom:
            return None
        url = image_produit.image.storage.url(nom)
        requete = self.context.get("request")
        return requete.build_absolute_uri(url) if requete else url

    class Meta:
        model = ImageProduit

        fields = (
            "id",
            "image",
            "miniature",
            "texte_alternatif",
            "ordre_affichage",
            "est_principale",
        )

        read_only_fields = fields


class ProduitClientSerializer(serializers.ModelSerializer):
    categorie = CategorieProduitClientSerializer(
        read_only=True,
    )

    images = ImageProduitClientSerializer(
        many=True,
        read_only=True,
    )

    promo_active = serializers.SerializerMethodField()
    prix_promo = serializers.SerializerMethodField()
    promo_pourcentage = serializers.SerializerMethodField()
    promo_fin = serializers.SerializerMethodField()

    def get_promo_active(self, produit):
        return produit.promo_est_active()

    def get_prix_promo(self, produit):
        return produit.prix_effectif if produit.promo_est_active() else None

    def get_promo_pourcentage(self, produit):
        return str(produit.promo_pourcentage) if produit.promo_est_active() else None

    def get_promo_fin(self, produit):
        return produit.promo_fin.isoformat() if produit.promo_est_active() else None

    class Meta:
        model = Produit

        fields = (
            "id",
            "reference",
            "nom",
            "description",
            "prix",
            "stock",
            "unite_vente",
            "quantite_minimale",
            "pas_quantite",
            "categorie",
            "images",
            "promo_active",
            "prix_promo",
            "promo_pourcentage",
            "promo_fin",
        )

        read_only_fields = fields