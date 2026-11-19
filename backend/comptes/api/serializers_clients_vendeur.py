from rest_framework import serializers

from comptes.models import Client


class ClientVendeurSerializer(serializers.ModelSerializer):
    nom = serializers.CharField(
        source="utilisateur.nom",
        read_only=True,
    )

    email = serializers.EmailField(
        source="utilisateur.email",
        read_only=True,
    )

    compte_actif = serializers.BooleanField(
        source="utilisateur.is_active",
        read_only=True,
    )

    class Meta:
        model = Client

        fields = (
            "id",
            "nom",
            "email",
            "telephone",
            "adresse",
            "compte_actif",
            "cree_le",
            "modifie_le",
        )

        read_only_fields = fields