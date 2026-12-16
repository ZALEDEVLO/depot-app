from collections.abc import Mapping
from rest_framework import serializers


class ChampsStrictsSerializer(serializers.Serializer):
    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            inconnus = set(data) - set(self.fields)
            if inconnus:
                raise serializers.ValidationError({
                    champ: "Ce champ ne peut pas être modifié ici."
                    for champ in sorted(inconnus)
                })
        return super().to_internal_value(data)


class ModificationProfilSerializer(ChampsStrictsSerializer):
    nom = serializers.CharField(max_length=150, required=False)
    email = serializers.EmailField(max_length=254, required=False)
    telephone = serializers.CharField(max_length=30, required=False)
    indicatif = serializers.CharField(max_length=6, required=False)
    adresse = serializers.CharField(allow_blank=True, required=False)
    mot_de_passe_actuel = serializers.CharField(
        write_only=True, trim_whitespace=False, max_length=1024, required=False,
    )

    def validate(self, attrs):
        if not any(champ in attrs for champ in ("nom", "email", "telephone", "adresse")):
            raise serializers.ValidationError("Aucune information à modifier.")
        return attrs


class ModificationDepotSerializer(ChampsStrictsSerializer):
    nom_depot = serializers.CharField(max_length=150)


class ChangementMotDePasseSerializer(ChampsStrictsSerializer):
    mot_de_passe_actuel = serializers.CharField(write_only=True, trim_whitespace=False, max_length=1024)
    nouveau_mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=1024)
    confirmation_mot_de_passe = serializers.CharField(write_only=True, trim_whitespace=False, max_length=1024)
