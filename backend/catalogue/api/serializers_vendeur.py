from rest_framework import serializers

from catalogue.models import Categorie


class CategorieVendeurSerializer(serializers.ModelSerializer):
    class Meta:
        model = Categorie

        fields = (
            "id",
            "nom",
            "description",
            "image",
            "active",
            "ordre_affichage",
            "cree_le",
            "modifie_le",
        )

        read_only_fields = fields


class EcritureCategorieSerializer(serializers.Serializer):
    nom = serializers.CharField(
        max_length=100,
    )

    description = serializers.CharField(
        required=False,
        allow_blank=True,
    )

    ordre_affichage = serializers.IntegerField(
        required=False,
        min_value=0,
    )