import uuid
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models


class Categorie(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    vendeur = models.ForeignKey(
        "comptes.Vendeur",
        on_delete=models.PROTECT,
        related_name="categories",
    )

    nom = models.CharField(
        max_length=100,
    )

    description = models.TextField(
        blank=True,
    )

    image = models.ImageField(
        upload_to="categories/",
        blank=True,
    )

    active = models.BooleanField(
        default=True,
    )

    ordre_affichage = models.PositiveIntegerField(
        default=0,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Catégorie"
        verbose_name_plural = "Catégories"

        ordering = ["ordre_affichage", "nom", "id"]

        constraints = [
            models.UniqueConstraint(
                fields=["vendeur", "nom"],
                name="catalogue_categorie_nom_unique",
            ),
        ]

    def __str__(self):
        return self.nom


class Produit(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    vendeur = models.ForeignKey(
        "comptes.Vendeur",
        on_delete=models.PROTECT,
        related_name="produits",
    )

    categorie = models.ForeignKey(
        Categorie,
        on_delete=models.PROTECT,
        related_name="produits",
    )

    reference = models.CharField(
        max_length=50,
        unique=True,
    )

    nom = models.CharField(
        max_length=150,
    )

    description = models.TextField(
        blank=True,
    )

    prix = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0"))],
    )

    stock = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    unite_vente = models.CharField(
        max_length=30,
        default="piece",
    )

    quantite_minimale = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        default=Decimal("1"),
        validators=[MinValueValidator(Decimal("0.001"))],
    )

    pas_quantite = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        default=Decimal("1"),
        validators=[MinValueValidator(Decimal("0.001"))],
    )

    seuil_alerte_stock = models.DecimalField(
        max_digits=12,
        decimal_places=3,
        default=Decimal("0"),
        validators=[MinValueValidator(Decimal("0"))],
    )

    publie = models.BooleanField(
        default=False,
    )

    archive = models.BooleanField(
        default=False,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Produit"
        verbose_name_plural = "Produits"

        ordering = ["-cree_le", "id"]

        constraints = [
            models.CheckConstraint(
                condition=models.Q(prix__gte=0),
                name="catalogue_produit_prix_positif",
            ),
            models.CheckConstraint(
                condition=models.Q(stock__gte=0),
                name="catalogue_produit_stock_positif",
            ),
            models.CheckConstraint(
                condition=models.Q(quantite_minimale__gt=0),
                name="catalogue_produit_minimum_positif",
            ),
            models.CheckConstraint(
                condition=models.Q(pas_quantite__gt=0),
                name="catalogue_produit_pas_positif",
            ),
            models.CheckConstraint(
                condition=models.Q(seuil_alerte_stock__gte=0),
                name="catalogue_produit_seuil_positif",
            ),
            models.CheckConstraint(
                condition=~models.Q(archive=True, publie=True),
                name="catalogue_produit_archive_non_publie",
            ),
        ]

    def __str__(self):
        return f"{self.reference} - {self.nom}"

    def clean(self):
        super().clean()

        if self.categorie_id and self.vendeur_id:
            if self.categorie.vendeur_id != self.vendeur_id:
                raise ValidationError({
                    "categorie": (
                        "La catégorie doit appartenir "
                        "au même vendeur que le produit."
                    ),
                })


class ImageProduit(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    produit = models.ForeignKey(
        Produit,
        on_delete=models.CASCADE,
        related_name="images",
    )

    image = models.ImageField(
        upload_to="produits/images/",
    )

    texte_alternatif = models.CharField(
        max_length=150,
        blank=True,
    )

    ordre_affichage = models.PositiveIntegerField(
        default=0,
    )

    est_principale = models.BooleanField(
        default=False,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    class Meta:
        verbose_name = "Image de produit"
        verbose_name_plural = "Images des produits"

        ordering = ["ordre_affichage", "cree_le", "id"]

        constraints = [
            models.UniqueConstraint(
                fields=["produit"],
                condition=models.Q(est_principale=True),
                name="catalogue_image_principale_unique",
            ),
        ]

    def __str__(self):
        return f"Image du produit {self.produit.nom}"