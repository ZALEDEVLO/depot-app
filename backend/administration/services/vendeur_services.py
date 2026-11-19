from django.core.exceptions import (
    ObjectDoesNotExist,
    PermissionDenied,
)
from django.db import transaction

from comptes.models import Utilisateur, Vendeur


def verifier_administrateur_actif(*, acteur):
    if not getattr(acteur, "is_authenticated", False):
        raise PermissionDenied(
            "Cette opération est réservée à un administrateur actif."
        )

    autorise = Utilisateur.objects.filter(
        pk=acteur.pk,
        is_active=True,
        role=Utilisateur.Role.ADMINISTRATEUR,
    ).exists()

    if not autorise:
        raise PermissionDenied(
            "Cette opération est réservée à un administrateur actif."
        )


def _obtenir_vendeur_verrouille():
    vendeur = (
        Vendeur.objects
        .select_for_update()
        .first()
    )

    if vendeur is None:
        raise ObjectDoesNotExist(
            "Le dépôt ne possède pas encore de vendeur."
        )

    return vendeur


@transaction.atomic
def modifier_vendeur(
        *,
        acteur,
        nom=None,
        nom_depot=None,
        telephone=None,
        adresse=None,
        description=None,
):
    verifier_administrateur_actif(
        acteur=acteur,
    )

    vendeur = _obtenir_vendeur_verrouille()

    if nom is not None:
        utilisateur = (
            Utilisateur.objects
            .select_for_update()
            .get(pk=vendeur.utilisateur_id)
        )

        utilisateur.nom = nom.strip()
        utilisateur.full_clean()
        utilisateur.save(
            update_fields=["nom", "modifie_le"],
        )

    modifications = {
        "nom_depot": nom_depot,
        "telephone": telephone,
        "adresse": adresse,
        "description": description,
    }

    for champ, valeur in modifications.items():
        if valeur is not None:
            setattr(
                vendeur,
                champ,
                valeur.strip(),
            )

    vendeur.full_clean()
    vendeur.save()

    return vendeur


@transaction.atomic
def suspendre_vendeur(*, acteur):
    verifier_administrateur_actif(
        acteur=acteur,
    )

    vendeur = _obtenir_vendeur_verrouille()

    vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
    vendeur.full_clean()
    vendeur.save(
        update_fields=["statut_compte", "modifie_le"],
    )

    return vendeur


@transaction.atomic
def reactiver_vendeur(*, acteur):
    verifier_administrateur_actif(
        acteur=acteur,
    )

    vendeur = _obtenir_vendeur_verrouille()

    vendeur.statut_compte = Vendeur.StatutCompte.ACTIF
    vendeur.full_clean()
    vendeur.save(
        update_fields=["statut_compte", "modifie_le"],
    )

    return vendeur