from rest_framework import serializers

from commandes.models import Commande


class CommandeATraiterSerializer(serializers.ModelSerializer):
    nom_client = serializers.CharField(source="client.utilisateur.nom", read_only=True)

    class Meta:
        model = Commande
        fields = ["id", "numero_commande", "nom_client", "date_commande", "total"]
        read_only_fields = fields


class TableauBordVendeurSerializer(serializers.Serializer):
    nombre_clients = serializers.IntegerField(read_only=True)
    nombre_categories = serializers.IntegerField(read_only=True)
    nombre_produits = serializers.IntegerField(read_only=True)
    nombre_commandes_en_attente = serializers.IntegerField(read_only=True)
    nombre_commandes_traitees = serializers.IntegerField(read_only=True)
    commandes_a_traiter = CommandeATraiterSerializer(many=True, read_only=True)
