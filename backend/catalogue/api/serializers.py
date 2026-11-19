from rest_framework import serializers

from catalogue.models import Categorie, ImageProduit, Produit


class CategorieClientSerializer(serializers.ModelSerializer):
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
    class Meta:
        model = ImageProduit

        fields = (
            "id",
            "image",
            "texte_alternatif",
            "ordre_affichage",
            "est_principale",
        )

        read_only_fields = fields


class ProduitClientSerializer(serializers.ModelSerializer):
    categorie = CategorieClientSerializer(
        read_only=True,
    )

    images = ImageProduitClientSerializer(
        many=True,
        read_only=True,
    )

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
        )

        read_only_fields = fields