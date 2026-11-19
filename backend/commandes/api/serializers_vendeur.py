from rest_framework import serializers

from commandes.models import Commande

from .serializers import CommandeClientSerializer


class ClientCommandeVendeurSerializer(serializers.Serializer):
    id = serializers.UUIDField(
        read_only=True,
    )

    nom = serializers.CharField(
        source="utilisateur.nom",
        read_only=True,
    )

    email = serializers.EmailField(
        source="utilisateur.email",
        read_only=True,
    )

    telephone = serializers.CharField(
        read_only=True,
    )


class CommandeVendeurSerializer(CommandeClientSerializer):
    client = ClientCommandeVendeurSerializer(
        read_only=True,
    )

    class Meta(CommandeClientSerializer.Meta):
        fields = (
            *CommandeClientSerializer.Meta.fields,
            "client",
        )

        read_only_fields = fields


class FiltreCommandesVendeurSerializer(serializers.Serializer):
    statut = serializers.ChoiceField(
        choices=Commande.Statut.choices,
        required=False,
    )


class MotifVendeurSerializer(serializers.Serializer):
    motif = serializers.CharField(
        max_length=2000,
        allow_blank=False,
    )


class ActionSansParametreSerializer(serializers.Serializer):
    pass