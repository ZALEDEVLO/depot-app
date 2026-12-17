from rest_framework import serializers

from .models import PaiementPaydunya


class ActionPaiementSerializer(serializers.Serializer):
    pass


class PaiementClientSerializer(serializers.ModelSerializer):
    url_paiement = serializers.SerializerMethodField()

    class Meta:
        model = PaiementPaydunya
        fields = (
            "id",
            "statut",
            "montant",
            "devise",
            "url_paiement",
            "cree_le",
            "paye_le",
        )
        read_only_fields = fields

    def get_url_paiement(self, paiement):
        if paiement.statut == PaiementPaydunya.Statut.EN_ATTENTE:
            return paiement.url_paiement

        return ""