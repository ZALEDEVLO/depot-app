import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class Panier(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    client = models.OneToOneField(
        "comptes.Client",
        on_delete=models.CASCADE,
        related_name="panier",
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Panier"
        verbose_name_plural = "Paniers"

    def __str__(self):
        return f"Panier de {self.client.utilisateur.nom}"


class LignePanier(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    panier = models.ForeignKey(
        Panier,
        on_delete=models.CASCADE,
        related_name="lignes",
    )

    produit = models.ForeignKey(
        "catalogue.Produit",
        on_delete=models.CASCADE,
        related_name="lignes_panier",
    )

    quantite = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        validators=[MinValueValidator(Decimal("0.001"))],
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Ligne de panier"
        verbose_name_plural = "Lignes de panier"

        ordering = ["cree_le", "id"]

        constraints = [
            models.UniqueConstraint(
                fields=["panier", "produit"],
                name="paniers_ligne_produit_unique",
            ),
            models.CheckConstraint(
                condition=models.Q(quantite__gt=0),
                name="paniers_ligne_quantite_positive",
            ),
        ]

    def __str__(self):
        return f"{self.produit.nom} - quantité : {self.quantite}"

    def clean(self):
        super().clean()

        erreurs = {}

        if self.panier_id and self.produit_id:
            if (
                    self.panier.client.vendeur_id
                    != self.produit.vendeur_id
            ):
                erreurs["produit"] = (
                    "Le produit doit appartenir au dépôt du client."
                )

        if self.produit_id and self.quantite is not None:
            minimum = self.produit.quantite_minimale
            pas = self.produit.pas_quantite

            if self.quantite < minimum:
                erreurs["quantite"] = (
                    f"La quantité minimale est de {minimum}."
                )
            elif pas > 0:
                difference = self.quantite - minimum

                if difference % pas != 0:
                    erreurs["quantite"] = (
                        f"La quantité doit partir de {minimum} "
                        f"et augmenter par pas de {pas}."
                    )

        if erreurs:
            raise ValidationError(erreurs)