from django.contrib.auth import authenticate

from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import ConnexionSerializer


class ConnexionMobileSerializer(ConnexionSerializer):

    def validate(self, donnees):
        utilisateur = authenticate(
            request=self.context.get("request"),
            email=donnees["email"],
            password=donnees["mot_de_passe"],
        )

        if utilisateur is None or not utilisateur.is_active:
            raise AuthenticationFailed(
                "Adresse e-mail ou mot de passe incorrect."
            )

        return {
            "utilisateur": utilisateur,
        }


class RenouvellementMobileSerializer(TokenRefreshSerializer):

    def validate(self, donnees):
        jeton = RefreshToken(
            donnees["refresh"],
        )

        JWTAuthentication().get_user(jeton)

        return super().validate(donnees)


class DeconnexionMobileSerializer(serializers.Serializer):
    refresh = serializers.CharField(
        trim_whitespace=False,
        max_length=4096,
    )