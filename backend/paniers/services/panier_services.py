from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from django.core.exceptions import (
    ObjectDoesNotExist,
    PermissionDenied,
    ValidationError,
)
from django.db import transaction
from django.utils import timezone

from catalogue.models import Produit
from comptes.models import Client, Utilisateur, Vendeur
from paniers.models import LignePanier, Panier
from paniers.quantites import valider_quantite_client


def _obtenir_client_actif(*, acteur):
    if not getattr(acteur, "is_authenticated", False):
        raise PermissionDenied(
            "Vous devez être connecté avec un compte client."
        )

    client = (
        Client.objects
        .select_for_update()
        .select_related("utilisateur", "vendeur__utilisateur")
        .filter(
            utilisateur_id=acteur.pk,
            utilisateur__is_active=True,
            utilisateur__role=Utilisateur.Role.CLIENT,
            vendeur__statut_compte=Vendeur.StatutCompte.ACTIF,
            vendeur__utilisateur__is_active=True,
            vendeur__utilisateur__role=Utilisateur.Role.VENDEUR,
        )
        .first()
    )

    if client is None:
        raise PermissionDenied(
            "Cette opération nécessite un compte client et un dépôt actifs."
        )

    return client


def _obtenir_panier(*, client):
    panier, _ = Panier.objects.get_or_create(client=client)

    return Panier.objects.select_for_update().get(pk=panier.pk)


def _quantite_decimal(valeur):
    if isinstance(valeur, (bool, float)):
        raise ValidationError({
            "quantite": "Utilisez un nombre décimal sous forme de texte ou Decimal.",
        })

    try:
        quantite = Decimal(str(valeur))
    except (InvalidOperation, ValueError, TypeError) as erreur:
        raise ValidationError({
            "quantite": "La quantité est invalide.",
        }) from erreur

    if not quantite.is_finite() or quantite <= 0:
        raise ValidationError({
            "quantite": "La quantité doit être un nombre fini strictement positif.",
        })

    valider_quantite_client(quantite)

    return quantite


def _obtenir_produit_disponible(*, client, produit_id):
    try:
        produit = (
            Produit.objects
            .select_for_update()
            .select_related("categorie")
            .get(
                pk=produit_id,
                vendeur_id=client.vendeur_id,
            )
        )
    except Produit.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Ce produit est introuvable dans votre dépôt."
        ) from erreur

    if (
            not produit.publie
            or produit.archive
            or not produit.categorie.active
    ):
        raise ValidationError({
            "produit": "Ce produit n'est pas disponible à la commande.",
        })

    return produit


def _obtenir_ligne(*, panier, ligne_id):
    try:
        return (
            LignePanier.objects
            .select_for_update()
            .get(pk=ligne_id, panier=panier)
        )
    except LignePanier.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Cette ligne est introuvable dans votre panier."
        ) from erreur


def _valider_ligne(ligne):
    ligne.full_clean()

    if ligne.quantite > ligne.produit.stock:
        raise ValidationError({
            "quantite": "La quantité demandée dépasse le stock disponible.",
        })


def _actualiser_panier(panier):
    Panier.objects.filter(pk=panier.pk).update(
        modifie_le=timezone.now(),
    )


@transaction.atomic
def obtenir_mon_panier(*, acteur):
    client = _obtenir_client_actif(acteur=acteur)
    return _obtenir_panier(client=client)


@transaction.atomic
def ajouter_produit(*, acteur, produit_id, quantite):
    client = _obtenir_client_actif(acteur=acteur)
    panier = _obtenir_panier(client=client)
    quantite = _quantite_decimal(quantite)

    produit = _obtenir_produit_disponible(
        client=client,
        produit_id=produit_id,
    )

    ligne = LignePanier.objects.filter(
        panier=panier,
        produit=produit,
    ).first()

    if ligne is None:
        ligne = LignePanier(
            panier=panier,
            produit=produit,
            quantite=quantite,
        )
    else:
        ligne.produit = produit
        ligne.quantite += quantite

    _valider_ligne(ligne)
    ligne.save()
    _actualiser_panier(panier)

    return ligne


@transaction.atomic
def modifier_quantite(*, acteur, ligne_id, quantite):
    client = _obtenir_client_actif(acteur=acteur)
    panier = _obtenir_panier(client=client)

    ligne = _obtenir_ligne(
        panier=panier,
        ligne_id=ligne_id,
    )

    ligne.produit = _obtenir_produit_disponible(
        client=client,
        produit_id=ligne.produit_id,
    )
    ligne.quantite = _quantite_decimal(quantite)

    _valider_ligne(ligne)
    ligne.save(update_fields=["quantite", "modifie_le"])
    _actualiser_panier(panier)

    return ligne


@transaction.atomic
def retirer_ligne(*, acteur, ligne_id):
    client = _obtenir_client_actif(acteur=acteur)
    panier = _obtenir_panier(client=client)

    ligne = _obtenir_ligne(
        panier=panier,
        ligne_id=ligne_id,
    )

    ligne.delete()
    _actualiser_panier(panier)


@transaction.atomic
def vider_panier(*, acteur):
    client = _obtenir_client_actif(acteur=acteur)
    panier = _obtenir_panier(client=client)

    panier.lignes.all().delete()
    _actualiser_panier(panier)

    return panier


@transaction.atomic
def consulter_panier(*, acteur):
    client = _obtenir_client_actif(acteur=acteur)
    panier = _obtenir_panier(client=client)

    lignes = list(
        panier.lignes
        .select_related("produit__categorie")
        .order_by("cree_le", "id")
    )

    articles = []
    total = Decimal("0.00")

    for ligne in lignes:
        produit = ligne.produit

        total_ligne = (
                produit.prix_effectif * ligne.quantite
        ).quantize(
            Decimal("0.01"),
            rounding=ROUND_HALF_UP,
        )

        disponible = (
                produit.vendeur_id == client.vendeur_id
                and produit.publie
                and not produit.archive
                and produit.categorie.active
                and ligne.quantite <= produit.stock
        )

        try:
            ligne.full_clean()
        except ValidationError:
            disponible = False

        articles.append({
            "ligne_id": ligne.pk,
            "produit_id": produit.pk,
            "reference": produit.reference,
            "nom": produit.nom,
            "unite_vente": produit.unite_vente,
            "quantite": ligne.quantite,
            "prix_unitaire": produit.prix_effectif,
            "total_ligne": total_ligne,
            "disponible": disponible,
        })

        total += total_ligne

    return {
        "panier_id": panier.pk,
        "nombre_lignes": len(articles),
        "articles": articles,
        "total": total,
        "peut_commander": bool(articles) and all(
            article["disponible"] for article in articles
        ),
    }