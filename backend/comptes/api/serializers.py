from rest_framework import serializers

from comptes.models import Utilisateur


class ConnexionSerializer(serializers.Serializer):
    email = serializers.EmailField()

    mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=1024,
    )


class UtilisateurConnecteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Utilisateur

        fields = (
            "id",
            "nom",
            "email",
            "role",
        )

        read_only_fields = fields