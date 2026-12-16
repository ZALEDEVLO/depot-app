from rest_framework import serializers


class DemandeReinitialisationSerializer(serializers.Serializer):
    identifiant = serializers.CharField(max_length=254)


class ConfirmerReinitialisationSerializer(serializers.Serializer):
    uid = serializers.CharField(max_length=256)
    token = serializers.CharField(max_length=256)

    nouveau_mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=1024,
    )

    confirmation_mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=1024,
    )
