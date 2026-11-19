from decimal import Decimal

from rest_framework import serializers


class AjouterProduitSerializer(serializers.Serializer):
    produit_id = serializers.UUIDField()

    quantite = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.001"),
    )


class ModifierQuantiteSerializer(serializers.Serializer):
    quantite = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        min_value=Decimal("0.001"),
    )


class ArticlePanierSerializer(serializers.Serializer):
    ligne_id = serializers.UUIDField()
    produit_id = serializers.UUIDField()

    reference = serializers.CharField()
    nom = serializers.CharField()
    unite_vente = serializers.CharField()

    quantite = serializers.DecimalField(
        max_digits=12,
        decimal_places=3,
        coerce_to_string=True,
    )

    prix_unitaire = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        coerce_to_string=True,
    )

    total_ligne = serializers.DecimalField(
        max_digits=30,
        decimal_places=2,
        coerce_to_string=True,
    )

    disponible = serializers.BooleanField()


class PanierSerializer(serializers.Serializer):
    panier_id = serializers.UUIDField()
    nombre_lignes = serializers.IntegerField()

    articles = ArticlePanierSerializer(
        many=True,
    )

    total = serializers.DecimalField(
        max_digits=30,
        decimal_places=2,
        coerce_to_string=True,
    )

    peut_commander = serializers.BooleanField()