from rest_framework import serializers

from comptes.models import Utilisateur, Vendeur


class CompteVendeurAdministrationSerializer(
    serializers.ModelSerializer,
):
    class Meta:
        model = Utilisateur

        fields = (
            "id",
            "nom",
            "email",
            "role",
            "is_active",
        )

        read_only_fields = fields


class VendeurAdministrationSerializer(
    serializers.ModelSerializer,
):
    utilisateur = CompteVendeurAdministrationSerializer(
        read_only=True,
    )

    class Meta:
        model = Vendeur

        fields = (
            "id",
            "utilisateur",
            "nom_depot",
            "telephone",
            "adresse",
            "description",
            "logo",
            "statut_compte",
            "cree_le",
            "modifie_le",
        )

        read_only_fields = fields


class CreerVendeurAdministrationSerializer(
    serializers.Serializer,
):
    nom = serializers.CharField(
        max_length=150,
    )

    email = serializers.EmailField()

    mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=1024,
    )

    nom_depot = serializers.CharField(
        max_length=150,
    )

    telephone = serializers.CharField(
        max_length=30,
    )

    adresse = serializers.CharField()

    description = serializers.CharField(
        required=False,
        allow_blank=True,
    )


class ModifierVendeurAdministrationSerializer(
    serializers.Serializer,
):
    nom = serializers.CharField(
        max_length=150,
        required=False,
    )

    nom_depot = serializers.CharField(
        max_length=150,
        required=False,
    )

    telephone = serializers.CharField(
        max_length=30,
        required=False,
    )

    adresse = serializers.CharField(
        required=False,
    )

    description = serializers.CharField(
        required=False,
        allow_blank=True,
    )