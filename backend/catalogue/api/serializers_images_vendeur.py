from rest_framework import serializers


class AjouterImageProduitSerializer(serializers.Serializer):
    image = serializers.FileField(
        source="fichier",
        allow_empty_file=False,
        write_only=True,
    )

    texte_alternatif = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=150,
        default="",
    )

    ordre_affichage = serializers.IntegerField(
        required=False,
        min_value=0,
        default=0,
    )

    est_principale = serializers.BooleanField(
        required=False,
        default=False,
    )