from decimal import Decimal

from rest_framework import serializers

from catalogue.models import Produit

from .serializers import ImageProduitClientSerializer


class ProduitVendeurSerializer(serializers.ModelSerializer):
    categorie_id = serializers.UUIDField(
        read_only=True,
    )

    categorie_nom = serializers.CharField(
        source="categorie.nom",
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
            "categorie_id",
            "categorie_nom",
            "reference",
            "nom",
            "description",
            "prix",
            "stock",
            "unite_vente",
            "quantite_minimale",
            "pas_quantite",
            "seuil_alerte_stock",
            "publie",
            "archive",
            "images",
            "cree_le",
            "modifie_le",
        )

        read_only_fields = fields


class EcritureProduitSerializer(serializers.Serializer):
    categorie_id = serializers.UUIDField()

    reference = serializers.CharField(
        max_length=50,
    )

    nom = serializers.CharField(
        max_length=150,
    )

    prix = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal("0"),
    )

    description = serializers.CharField(
        required=False,
        allow_blank=True,
    )

    unite_vente = serializers.CharField(
        max_length=30,
        required=False,
    )

    quantite_minimale = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.001"),
        required=False,
    )

    pas_quantite = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.001"),
        required=False,
    )

    seuil_alerte_stock = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0"),
        required=False,
    )


class CreerProduitSerializer(EcritureProduitSerializer):
    stock_initial = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0"),
        required=False,
    )


class AjusterStockSerializer(serializers.Serializer):
    variation = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
    )


class FiltreProduitsVendeurSerializer(serializers.Serializer):
    categorie = serializers.UUIDField(
        required=False,
    )

    inclure_archives = serializers.BooleanField(
        required=False,
        default=False,
    )