from rest_framework import serializers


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

    telephone = serializers.CharField(
        max_length=30,
    )

    adresse = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
    )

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