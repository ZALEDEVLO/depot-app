from decimal import Decimal, ROUND_HALF_UP

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from catalogue.models import Produit
from catalogue.services.acces import obtenir_vendeur_actif
from commandes.models import ArticleCommande, Commande
from paniers.models import LignePanier, Panier
from paniers.services.panier_services import _obtenir_client_actif
from comptes.models import Utilisateur


def _arrondir_montant(montant):
    return montant.quantize(
        Decimal("0.01"),
        rounding=ROUND_HALF_UP,
    )


def _verifier_produit_commandable(*, produit, vendeur_id):
    if (
            produit.vendeur_id != vendeur_id
            or not produit.publie
            or produit.archive
            or not produit.categorie.active
    ):
        raise ValidationError({
            "produit": (
                f"Le produit {produit.reference} "
                "n'est plus disponible à la commande."
            ),
        })


@transaction.atomic
def creer_commande_depuis_panier(
        *,
        acteur,
        nom_destinataire,
        telephone_contact,
        commentaire_client="",
):
    client = _obtenir_client_actif(
        acteur=acteur,
    )

    try:
        panier = (
            Panier.objects
            .select_for_update()
            .get(client=client)
        )
    except Panier.DoesNotExist as erreur:
        raise ValidationError({
            "panier": "Votre panier est vide.",
        }) from erreur

    lignes = list(
        LignePanier.objects
        .select_for_update()
        .filter(panier=panier)
        .order_by("produit_id")
    )

    if not lignes:
        raise ValidationError({
            "panier": "Votre panier est vide.",
        })

    produits = {
        produit.pk: produit
        for produit in (
            Produit.objects
            .select_for_update()
            .select_related("categorie")
            .filter(
                pk__in=[ligne.produit_id for ligne in lignes],
            )
            .order_by("pk")
        )
    }

    sous_total = Decimal("0.00")
    donnees_articles = []

    for ligne in lignes:
        produit = produits.get(ligne.produit_id)

        if produit is None:
            raise ValidationError({
                "produit": "Un produit du panier est introuvable.",
            })

        _verifier_produit_commandable(
            produit=produit,
            vendeur_id=client.vendeur_id,
        )

        ligne.panier = panier
        ligne.produit = produit
        ligne.full_clean()

        if ligne.quantite > produit.stock:
            raise ValidationError({
                "stock": (
                    f"Stock insuffisant pour {produit.reference}."
                ),
            })

        total_ligne = _arrondir_montant(
            produit.prix_effectif * ligne.quantite,
            )

        donnees_articles.append({
            "produit": produit,
            "reference_produit": produit.reference,
            "nom_produit": produit.nom,
            "unite_vente": produit.unite_vente,
            "quantite": ligne.quantite,
            "prix_unitaire": produit.prix_effectif,
            "total_ligne": total_ligne,
        })

        sous_total += total_ligne

    commande = Commande(
        client=client,
        vendeur_id=client.vendeur_id,
        statut=Commande.Statut.EN_ATTENTE,
        mode_reception=Commande.ModeReception.RETRAIT_DEPOT,
        nom_destinataire=nom_destinataire.strip(),
        telephone_contact=telephone_contact.strip(),
        commentaire_client=commentaire_client.strip(),
        sous_total=sous_total,
        frais_livraison=Decimal("0.00"),
        total=sous_total,
    )

    commande.full_clean()
    commande.save()

    for donnees in donnees_articles:
        article = ArticleCommande(
            commande=commande,
            **donnees,
        )

        article.full_clean()
        article.save()

    panier.lignes.all().delete()

    Panier.objects.filter(pk=panier.pk).update(
        modifie_le=timezone.now(),
    )

    return commande


@transaction.atomic
def confirmer_commande(*, acteur, commande_id):
    vendeur = obtenir_vendeur_actif(
        acteur=acteur,
    )

    try:
        commande = (
            Commande.objects
            .select_for_update()
            .get(
                pk=commande_id,
                vendeur=vendeur,
            )
        )
    except Commande.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Cette commande est introuvable dans votre dépôt."
        ) from erreur

    if commande.statut != Commande.Statut.EN_ATTENTE:
        raise ValidationError({
            "statut": (
                "Seule une commande en attente peut être confirmée."
            ),
        })

    if (
            not commande.client.utilisateur.is_active
            or commande.client.utilisateur.role
            != commande.client.utilisateur.Role.CLIENT
    ):
        raise ValidationError({
            "client": "Le compte client n'est plus actif ou valide.",
        })

    articles = list(
        commande.articles
        .select_for_update()
        .order_by("produit_id")
    )

    if not articles:
        raise ValidationError({
            "articles": "Une commande vide ne peut pas être confirmée.",
        })

    produits = {
        produit.pk: produit
        for produit in (
            Produit.objects
            .select_for_update()
            .select_related("categorie")
            .filter(
                pk__in=[article.produit_id for article in articles],
            )
            .order_by("pk")
        )
    }

    sous_total = Decimal("0.00")

    for article in articles:
        produit = produits.get(article.produit_id)

        if produit is None:
            raise ValidationError({
                "produit": "Un produit de la commande est introuvable.",
            })

        _verifier_produit_commandable(
            produit=produit,
            vendeur_id=vendeur.pk,
        )

        article.commande = commande
        article.produit = produit
        article.full_clean()

        if article.quantite > produit.stock:
            raise ValidationError({
                "stock": (
                    f"Stock insuffisant pour {article.reference_produit}."
                ),
            })

        total_attendu = _arrondir_montant(
            article.prix_unitaire * article.quantite,
            )

        if article.total_ligne != total_attendu:
            raise ValidationError({
                "total": "Le montant d'un article est incohérent.",
            })

        sous_total += article.total_ligne

    if (
            commande.sous_total != sous_total
            or commande.total != sous_total + commande.frais_livraison
    ):
        raise ValidationError({
            "total": "Les montants de la commande sont incohérents.",
        })

    maintenant = timezone.now()

    for article in articles:
        nombre_modifie = (
            Produit.objects
            .filter(
                pk=article.produit_id,
                stock__gte=article.quantite,
            )
            .update(
                stock=F("stock") - article.quantite,
                modifie_le=maintenant,
            )
        )

        if nombre_modifie != 1:
            raise ValidationError({
                "stock": (
                    "Le stock a changé. "
                    "Veuillez vérifier la commande et réessayer."
                ),
            })

    commande.statut = Commande.Statut.CONFIRMEE
    commande.full_clean()
    commande.save(
        update_fields=["statut", "modifie_le"],
    )

    return commande

def _nettoyer_motif(*, motif, obligatoire):
    if not isinstance(motif, str):
        raise ValidationError({
            "motif": "Le motif doit être un texte.",
        })

    motif = motif.strip()

    if obligatoire and not motif:
        raise ValidationError({
            "motif": "Un motif est obligatoire.",
        })

    return motif


def _commande_du_vendeur_verrouillee(*, vendeur, commande_id):
    try:
        return (
            Commande.objects
            .select_for_update()
            .get(
                pk=commande_id,
                vendeur=vendeur,
            )
        )
    except Commande.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Cette commande est introuvable dans votre dépôt."
        ) from erreur


@transaction.atomic
def refuser_commande(*, acteur, commande_id, motif):
    vendeur = obtenir_vendeur_actif(
        acteur=acteur,
    )

    motif = _nettoyer_motif(
        motif=motif,
        obligatoire=True,
    )

    commande = _commande_du_vendeur_verrouillee(
        vendeur=vendeur,
        commande_id=commande_id,
    )

    if commande.statut != Commande.Statut.EN_ATTENTE:
        raise ValidationError({
            "statut": (
                "Seule une commande en attente peut être refusée."
            ),
        })

    commande.statut = Commande.Statut.REFUSEE
    commande.motif_refus_annulation = motif

    commande.full_clean()
    commande.save(
        update_fields=[
            "statut",
            "motif_refus_annulation",
            "modifie_le",
        ],
    )

    return commande


@transaction.atomic
def annuler_commande(*, acteur, commande_id, motif=""):
    est_vendeur = (
            getattr(acteur, "role", None)
            == Utilisateur.Role.VENDEUR
    )

    if est_vendeur:
        vendeur = obtenir_vendeur_actif(
            acteur=acteur,
        )

        commande = _commande_du_vendeur_verrouillee(
            vendeur=vendeur,
            commande_id=commande_id,
        )

        statuts_autorises = (
            Commande.Statut.EN_ATTENTE,
            Commande.Statut.CONFIRMEE,
        )

    else:
        client = _obtenir_client_actif(
            acteur=acteur,
        )

        try:
            commande = (
                Commande.objects
                .select_for_update()
                .get(
                    pk=commande_id,
                    client=client,
                    vendeur_id=client.vendeur_id,
                )
            )
        except Commande.DoesNotExist as erreur:
            raise ObjectDoesNotExist(
                "Cette commande est introuvable dans votre compte."
            ) from erreur

        statuts_autorises = (
            Commande.Statut.EN_ATTENTE,
        )

    motif = _nettoyer_motif(
        motif=motif,
        obligatoire=est_vendeur,
    )

    if commande.statut not in statuts_autorises:
        raise ValidationError({
            "statut": (
                "Cette commande ne peut pas être annulée "
                "par votre compte dans son état actuel."
            ),
        })

    if commande.paiements.filter(statut="PAYE").exists():
        raise ValidationError({
            "paiement": (
                "Cette commande est déjà payée en ligne. "
                "Un remboursement est nécessaire avant l'annulation."
            ),
        })

    if commande.statut == Commande.Statut.CONFIRMEE:
        articles = list(
            commande.articles
            .select_for_update()
            .order_by("produit_id")
        )

        if not articles:
            raise ValidationError({
                "articles": (
                    "La commande confirmée ne contient aucun article. "
                    "Une vérification est nécessaire."
                ),
            })

        produits = {
            produit.pk: produit
            for produit in (
                Produit.objects
                .select_for_update()
                .filter(
                    pk__in=[
                        article.produit_id
                        for article in articles
                    ],
                )
                .order_by("pk")
            )
        }

        for article in articles:
            produit = produits.get(article.produit_id)

            if (
                    produit is None
                    or produit.vendeur_id != commande.vendeur_id
                    or article.quantite <= 0
            ):
                raise ValidationError({
                    "stock": (
                        "Les articles de la commande sont incohérents. "
                        "La restitution du stock est bloquée."
                    ),
                })

            produit.stock += article.quantite

            # Valide le nouveau stock sans bloquer sur d'autres
            # propriétés du catalogue modifiées depuis la commande.
            produit._meta.get_field("stock").clean(
                produit.stock,
                produit,
            )

        for produit in produits.values():
            produit.save(
                update_fields=["stock", "modifie_le"],
            )

    commande.statut = Commande.Statut.ANNULEE
    commande.motif_refus_annulation = motif

    commande.full_clean()
    commande.save(
        update_fields=[
            "statut",
            "motif_refus_annulation",
            "modifie_le",
        ],
    )

    return commande


def _transition_retrait_depot(
        *,
        acteur,
        commande_id,
        statut_attendu,
        nouveau_statut,
):
    vendeur = obtenir_vendeur_actif(
        acteur=acteur,
    )

    commande = _commande_du_vendeur_verrouillee(
        vendeur=vendeur,
        commande_id=commande_id,
    )

    if commande.mode_reception != Commande.ModeReception.RETRAIT_DEPOT:
        raise ValidationError({
            "mode_reception": (
                "Cette opération concerne uniquement "
                "les commandes à retirer au dépôt."
            ),
        })

    if commande.statut != statut_attendu:
        raise ValidationError({
            "statut": (
                f"La commande doit être au statut {statut_attendu} "
                "pour effectuer cette opération."
            ),
        })

    commande.statut = nouveau_statut
    commande.full_clean()
    commande.save(
        update_fields=["statut", "modifie_le"],
    )

    return commande


@transaction.atomic
def commencer_preparation(*, acteur, commande_id):
    return _transition_retrait_depot(
        acteur=acteur,
        commande_id=commande_id,
        statut_attendu=Commande.Statut.CONFIRMEE,
        nouveau_statut=Commande.Statut.EN_PREPARATION,
    )


@transaction.atomic
def marquer_commande_prete(*, acteur, commande_id):
    return _transition_retrait_depot(
        acteur=acteur,
        commande_id=commande_id,
        statut_attendu=Commande.Statut.EN_PREPARATION,
        nouveau_statut=Commande.Statut.PRETE,
    )


@transaction.atomic
def terminer_retrait(*, acteur, commande_id):
    return _transition_retrait_depot(
        acteur=acteur,
        commande_id=commande_id,
        statut_attendu=Commande.Statut.PRETE,
        nouveau_statut=Commande.Statut.TERMINEE,
    )