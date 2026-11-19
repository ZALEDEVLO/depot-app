from django.core.exceptions import ObjectDoesNotExist
from django.db import transaction

from catalogue.models import Categorie

from .acces import obtenir_vendeur_actif


def obtenir_categorie_pour_modification(*, vendeur, categorie_id):
    try:
        return (
            Categorie.objects
            .select_for_update()
            .get(
                pk=categorie_id,
                vendeur=vendeur,
            )
        )
    except Categorie.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Cette catégorie est introuvable dans votre dépôt."
        ) from erreur


@transaction.atomic
def creer_categorie(
        *,
        acteur,
        nom,
        description="",
        ordre_affichage=0,
):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    categorie = Categorie(
        vendeur=vendeur,
        nom=nom.strip(),
        description=description.strip(),
        ordre_affichage=ordre_affichage,
        active=True,
    )

    categorie.full_clean()
    categorie.save()

    return categorie


@transaction.atomic
def modifier_categorie(
        *,
        acteur,
        categorie_id,
        nom=None,
        description=None,
        ordre_affichage=None,
):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    categorie = obtenir_categorie_pour_modification(
        vendeur=vendeur,
        categorie_id=categorie_id,
    )

    if nom is not None:
        categorie.nom = nom.strip()

    if description is not None:
        categorie.description = description.strip()

    if ordre_affichage is not None:
        categorie.ordre_affichage = ordre_affichage

    categorie.full_clean()
    categorie.save()

    return categorie


@transaction.atomic
def activer_categorie(*, acteur, categorie_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    categorie = obtenir_categorie_pour_modification(
        vendeur=vendeur,
        categorie_id=categorie_id,
    )

    categorie.active = True
    categorie.full_clean()
    categorie.save(
        update_fields=["active", "modifie_le"]
    )

    return categorie


@transaction.atomic
def desactiver_categorie(*, acteur, categorie_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    categorie = obtenir_categorie_pour_modification(
        vendeur=vendeur,
        categorie_id=categorie_id,
    )

    categorie.active = False
    categorie.full_clean()
    categorie.save(
        update_fields=["active", "modifie_le"]
    )

    return categorie


def lister_mes_categories(*, acteur):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    return Categorie.objects.filter(
        vendeur=vendeur,
    ).order_by(
        "ordre_affichage",
        "nom",
        "id",
    )