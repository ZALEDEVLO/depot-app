from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from comptes.telephone import valider_indicatif


class InscriptionClientSerializer(serializers.Serializer):
    nom = serializers.CharField(
        max_length=150,
    )

    invitation = serializers.CharField(max_length=128)

    mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=1024,
    )

    confirmation_mot_de_passe = serializers.CharField(
        write_only=True,
        trim_whitespace=False,
        max_length=1024,
    )

    email = serializers.EmailField(required=False)

    telephone = serializers.CharField(
        max_length=30,
        required=False,
    )

    indicatif = serializers.CharField(
        max_length=5,
        required=False,
    )

    adresse = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
    )

    def validate_indicatif(self, valeur):
        try:
            return valider_indicatif(valeur)
        except DjangoValidationError as erreur:
            raise serializers.ValidationError(erreur.messages) from erreur

    def validate(self, donnees):
        if (
                donnees["mot_de_passe"]
                != donnees["confirmation_mot_de_passe"]
        ):
            raise serializers.ValidationError({
                "confirmation_mot_de_passe": (
                    "Les mots de passe ne correspondent pas."
                ),
            })

        return donnees