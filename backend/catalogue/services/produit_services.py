from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import transaction

from catalogue.models import Categorie, Produit

from .acces import obtenir_vendeur_actif


def _categorie_active(*, vendeur, categorie_id):
    try:
        categorie = Categorie.objects.get(
            pk=categorie_id,
            vendeur=vendeur,
        )
    except Categorie.DoesNotExist as erreur:
        raise ValidationError({
            "categorie": "Cette catégorie est introuvable dans votre dépôt.",
        }) from erreur

    if not categorie.active:
        raise ValidationError({
            "categorie": "Cette catégorie est désactivée.",
        })

    return categorie


def _produit_verrouille(*, vendeur, produit_id):
    try:
        return (
            Produit.objects
            .select_for_update()
            .select_related("categorie")
            .get(pk=produit_id, vendeur=vendeur)
        )
    except Produit.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Ce produit est introuvable dans votre dépôt."
        ) from erreur


def _refuser_si_archive(produit):
    if produit.archive:
        raise ValidationError({
            "produit": "Un produit archivé ne peut pas être modifié.",
        })


@transaction.atomic
def creer_produit(
        *,
        acteur,
        categorie_id,
        reference,
        nom,
        prix,
        description="",
        unite_vente="piece",
        quantite_minimale=Decimal("1"),
        pas_quantite=Decimal("1"),
        seuil_alerte_stock=Decimal("0"),
        stock_initial=Decimal("0"),
):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    categorie = _categorie_active(
        vendeur=vendeur,
        categorie_id=categorie_id,
    )

    produit = Produit(
        vendeur=vendeur,
        categorie=categorie,
        reference=reference.strip(),
        nom=nom.strip(),
        description=description.strip(),
        prix=prix,
        stock=stock_initial,
        unite_vente=unite_vente.strip(),
        quantite_minimale=quantite_minimale,
        pas_quantite=pas_quantite,
        seuil_alerte_stock=seuil_alerte_stock,
        publie=False,
        archive=False,
    )

    produit.full_clean()
    produit.save()

    return produit


@transaction.atomic
def modifier_produit(
        *,
        acteur,
        produit_id,
        categorie_id=None,
        reference=None,
        nom=None,
        description=None,
        prix=None,
        unite_vente=None,
        quantite_minimale=None,
        pas_quantite=None,
        seuil_alerte_stock=None,
):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(
        vendeur=vendeur,
        produit_id=produit_id,
    )
    _refuser_si_archive(produit)

    if categorie_id is not None:
        produit.categorie = _categorie_active(
            vendeur=vendeur,
            categorie_id=categorie_id,
        )

    if reference is not None:
        produit.reference = reference.strip()

    if nom is not None:
        produit.nom = nom.strip()

    if description is not None:
        produit.description = description.strip()

    if prix is not None:
        produit.prix = prix

    if unite_vente is not None:
        produit.unite_vente = unite_vente.strip()

    if quantite_minimale is not None:
        produit.quantite_minimale = quantite_minimale

    if pas_quantite is not None:
        produit.pas_quantite = pas_quantite

    if seuil_alerte_stock is not None:
        produit.seuil_alerte_stock = seuil_alerte_stock

    produit.full_clean()
    produit.save()

    return produit


@transaction.atomic
def publier_produit(*, acteur, produit_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(
        vendeur=vendeur,
        produit_id=produit_id,
    )
    _refuser_si_archive(produit)

    if not produit.categorie.active:
        raise ValidationError({
            "categorie": "La catégorie du produit est désactivée.",
        })

    if not produit.images.exists():
        raise ValidationError({
            "images": "Ajoutez au moins une image avant de publier.",
        })

    produit.publie = True
    produit.full_clean()
    produit.save(update_fields=["publie", "modifie_le"])

    return produit


@transaction.atomic
def masquer_produit(*, acteur, produit_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(
        vendeur=vendeur,
        produit_id=produit_id,
    )

    produit.publie = False
    produit.save(update_fields=["publie", "modifie_le"])

    return produit


@transaction.atomic
def archiver_produit(*, acteur, produit_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(
        vendeur=vendeur,
        produit_id=produit_id,
    )

    produit.publie = False
    produit.archive = True
    produit.save(update_fields=["publie", "archive", "modifie_le"])

    return produit


@transaction.atomic
def ajuster_stock(*, acteur, produit_id, variation):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(
        vendeur=vendeur,
        produit_id=produit_id,
    )
    _refuser_si_archive(produit)

    if variation == 0:
        raise ValidationError({
            "variation": "La variation de stock ne peut pas être nulle.",
        })

    nouveau_stock = produit.stock + variation

    if nouveau_stock < 0:
        raise ValidationError({
            "variation": "Le stock ne peut pas devenir négatif.",
        })

    produit.stock = nouveau_stock
    produit.full_clean()
    produit.save(update_fields=["stock", "modifie_le"])

    return produit


def lister_mes_produits(
        *,
        acteur,
        categorie_id=None,
        inclure_archives=False,
):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    produits = (
        Produit.objects
        .filter(vendeur=vendeur)
        .select_related("categorie")
        .prefetch_related("images")
    )

    if categorie_id is not None:
        produits = produits.filter(categorie_id=categorie_id)

    if not inclure_archives:
        produits = produits.filter(archive=False)

    return produits.order_by("-cree_le", "id")


@transaction.atomic
def definir_promotion(*, acteur, produit_id, pourcentage, debut, fin):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(vendeur=vendeur, produit_id=produit_id)
    _refuser_si_archive(produit)
    produit.promo_pourcentage = pourcentage
    produit.promo_debut = debut
    produit.promo_fin = fin
    produit.full_clean()
    produit.save(update_fields=["promo_pourcentage", "promo_debut", "promo_fin", "modifie_le"])
    return produit


@transaction.atomic
def retirer_promotion(*, acteur, produit_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    produit = _produit_verrouille(vendeur=vendeur, produit_id=produit_id)
    _refuser_si_archive(produit)
    produit.promo_pourcentage = None
    produit.promo_debut = None
    produit.promo_fin = None
    produit.save(update_fields=["promo_pourcentage", "promo_debut", "promo_fin", "modifie_le"])
    return produit
