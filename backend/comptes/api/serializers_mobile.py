from django.contrib.auth import authenticate
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.validators import validate_email as valider_adresse_email

from comptes.services.identifiants import resoudre_email

from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.serializers import TokenRefreshSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from .serializers import ConnexionSerializer


class ConnexionMobileSerializer(ConnexionSerializer):
    email = serializers.CharField(max_length=254)

    def validate_email(self, valeur):
        texte = valeur.strip()
        if "@" in texte:
            try:
                valider_adresse_email(texte)
            except DjangoValidationError as erreur:
                raise serializers.ValidationError("Saisissez une adresse e-mail valide.") from erreur
        elif len(re.sub(r"\D", "", texte)) < 8:
            raise serializers.ValidationError("Saisissez une adresse e-mail ou un num\u00e9ro de t\u00e9l\u00e9phone valide.")
        return texte

    def validate(self, donnees):
        utilisateur = authenticate(
            request=self.context.get("request"),
            email=resoudre_email(donnees["email"]),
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