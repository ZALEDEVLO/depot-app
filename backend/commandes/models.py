import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


def generer_numero_commande() -> str:
    # NUMEROS_SEQUENTIELS : CMD-001, CMD-002, ...
    from django.apps import apps

    commande = apps.get_model("commandes", "Commande")
    dernier = 0
    numeros = commande.objects.filter(numero_commande__regex=r"^CMD-[0-9]+$").values_list("numero_commande", flat=True)
    for numero in numeros:
        dernier = max(dernier, int(numero[4:]))
    return f"CMD-{dernier + 1:03d}"


class Commande(models.Model):

    class Statut(models.TextChoices):
        EN_ATTENTE = "EN_ATTENTE", "En attente"
        CONFIRMEE = "CONFIRMEE", "Confirmée"
        EN_PREPARATION = "EN_PREPARATION", "En préparation"
        PRETE = "PRETE", "Prête"
        EXPEDIEE = "EXPEDIEE", "Expédiée"
        TERMINEE = "TERMINEE", "Terminée"
        REFUSEE = "REFUSEE", "Refusée"
        ANNULEE = "ANNULEE", "Annulée"

    class ModeReception(models.TextChoices):
        RETRAIT_DEPOT = "RETRAIT_DEPOT", "Retrait au dépôt"
        LIVRAISON = "LIVRAISON", "Livraison"

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    numero_commande = models.CharField(
        max_length=50,
        unique=True,
        default=generer_numero_commande,
        editable=False,
    )

    client = models.ForeignKey(
        "comptes.Client",
        on_delete=models.PROTECT,
        related_name="commandes",
    )

    vendeur = models.ForeignKey(
        "comptes.Vendeur",
        on_delete=models.PROTECT,
        related_name="commandes",
    )

    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.EN_ATTENTE,
    )

    mode_reception = models.CharField(
        max_length=20,
        choices=ModeReception.choices,
        default=ModeReception.RETRAIT_DEPOT,
    )

    nom_destinataire = models.CharField(
        max_length=150,
    )

    telephone_contact = models.CharField(
        max_length=30,
    )

    adresse_livraison = models.TextField(
        blank=True,
    )

    commentaire_client = models.TextField(
        blank=True,
    )

    motif_refus_annulation = models.TextField(
        blank=True,
    )

    sous_total = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    frais_livraison = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    total = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    date_commande = models.DateTimeField(
        default=timezone.now,
        editable=False,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Commande"
        verbose_name_plural = "Commandes"

        ordering = ["-date_commande", "id"]

        constraints = [
            models.CheckConstraint(
                condition=models.Q(sous_total__gte=0),
                name="commandes_sous_total_positif",
            ),
            models.CheckConstraint(
                condition=models.Q(frais_livraison__gte=0),
                name="commandes_frais_positifs",
            ),
            models.CheckConstraint(
                condition=models.Q(total__gte=0),
                name="commandes_total_positif",
            ),
            models.CheckConstraint(
                condition=(
                        ~models.Q(mode_reception="RETRAIT_DEPOT")
                        | models.Q(frais_livraison=0)
                ),
                name="commandes_retrait_sans_frais",
            ),
        ]

    def __str__(self):
        return self.numero_commande

    def clean(self):
        super().clean()

        erreurs = {}

        if self.client_id and self.vendeur_id:
            if self.client.vendeur_id != self.vendeur_id:
                erreurs["client"] = (
                    "Le client doit être rattaché au dépôt "
                    "qui reçoit la commande."
                )

        if self.mode_reception == self.ModeReception.LIVRAISON:
            if not self.adresse_livraison.strip():
                erreurs["adresse_livraison"] = (
                    "L'adresse est obligatoire pour une livraison."
                )

        if self.mode_reception == self.ModeReception.RETRAIT_DEPOT:
            if self.frais_livraison not in (None, Decimal("0")):
                erreurs["frais_livraison"] = (
                    "Les frais doivent être nuls pour un retrait au dépôt."
                )

        if erreurs:
            raise ValidationError(erreurs)


class ArticleCommande(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    commande = models.ForeignKey(
        Commande,
        on_delete=models.PROTECT,
        related_name="articles",
    )

    produit = models.ForeignKey(
        "catalogue.Produit",
        on_delete=models.PROTECT,
        related_name="articles_commandes",
    )

    reference_produit = models.CharField(
        max_length=50,
    )

    nom_produit = models.CharField(
        max_length=150,
    )

    unite_vente = models.CharField(
        max_length=30,
    )

    quantite = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        validators=[MinValueValidator(Decimal("0.001"))],
    )

    prix_unitaire = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    total_ligne = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    class Meta:
        verbose_name = "Article de commande"
        verbose_name_plural = "Articles de commande"

        ordering = ["nom_produit", "id"]

        constraints = [
            models.UniqueConstraint(
                fields=["commande", "produit"],
                name="commandes_article_produit_unique",
            ),
            models.CheckConstraint(
                condition=models.Q(quantite__gt=0),
                name="commandes_article_quantite_positive",
            ),
            models.CheckConstraint(
                condition=models.Q(prix_unitaire__gte=0),
                name="commandes_article_prix_positif",
            ),
            models.CheckConstraint(
                condition=models.Q(total_ligne__gte=0),
                name="commandes_article_total_positif",
            ),
        ]

    def __str__(self):
        return (
            f"{self.commande.numero_commande} - "
            f"{self.nom_produit}"
        )

    def clean(self):
        super().clean()

        if self.commande_id and self.produit_id:
            if self.commande.vendeur_id != self.produit.vendeur_id:
                raise ValidationError({
                    "produit": (
                        "Le produit doit appartenir au dépôt "
                        "qui reçoit la commande."
                    ),
                })