import uuid

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models

from .managers import UtilisateurManager


class Utilisateur(AbstractUser):

    class Role(models.TextChoices):
        ADMINISTRATEUR = "ADMINISTRATEUR", "Administrateur"
        VENDEUR = "VENDEUR", "Vendeur"
        CLIENT = "CLIENT", "Client"

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    username = None
    first_name = None
    last_name = None

    nom = models.CharField(
        max_length=150,
        verbose_name="Nom complet",
    )

    email = models.EmailField(
        unique=True,
        verbose_name="Adresse e-mail",
    )

    role = models.CharField(
        max_length=20,
        choices=Role.choices,
        default=Role.CLIENT,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    objects = UtilisateurManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["nom"]

    class Meta:
        verbose_name = "Utilisateur"
        verbose_name_plural = "Utilisateurs"

    def __str__(self):
        return f"{self.nom} ({self.email})"

    def get_full_name(self):
        return self.nom

    def get_short_name(self):
        return self.nom


class Vendeur(models.Model):

    class StatutCompte(models.TextChoices):
        ACTIF = "ACTIF", "Actif"
        SUSPENDU = "SUSPENDU", "Suspendu"

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    utilisateur = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="profil_vendeur",
    )

    nom_depot = models.CharField(
        max_length=150,
    )

    telephone = models.CharField(
        max_length=30,
    )

    adresse = models.TextField()

    description = models.TextField(
        blank=True,
    )

    logo = models.ImageField(
        upload_to="vendeur/logos/",
        blank=True,
    )

    statut_compte = models.CharField(
        max_length=20,
        choices=StatutCompte.choices,
        default=StatutCompte.ACTIF,
    )

    cle_unique = models.PositiveSmallIntegerField(
        default=1,
        unique=True,
        editable=False,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Vendeur"
        verbose_name_plural = "Vendeurs"

        constraints = [
            models.CheckConstraint(
                condition=models.Q(cle_unique=1),
                name="comptes_vendeur_cle_unique_egale_1",
            ),
        ]

    def __str__(self):
        return self.nom_depot

    def clean(self):
        super().clean()

        if (
                self.utilisateur_id
                and self.utilisateur.role != Utilisateur.Role.VENDEUR
        ):
            raise ValidationError({
                "utilisateur": (
                    "Le compte associé doit avoir le rôle VENDEUR."
                ),
            })


class Client(models.Model):

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    utilisateur = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="profil_client",
    )

    vendeur = models.ForeignKey(
        Vendeur,
        on_delete=models.PROTECT,
        related_name="clients",
    )

    telephone = models.CharField(
        max_length=30,
        unique=True,
    )

    adresse = models.TextField(
        blank=True,
    )

    cree_le = models.DateTimeField(
        auto_now_add=True,
    )

    modifie_le = models.DateTimeField(
        auto_now=True,
    )

    class Meta:
        verbose_name = "Client"
        verbose_name_plural = "Clients"

    def __str__(self):
        return self.utilisateur.nom

    def clean(self):
        super().clean()

        if (
                self.utilisateur_id
                and self.utilisateur.role != Utilisateur.Role.CLIENT
        ):
            raise ValidationError({
                "utilisateur": (
                    "Le compte associé doit avoir le rôle CLIENT."
                ),
            })


class InvitationClient(models.Model):
    vendeur = models.ForeignKey(Vendeur, on_delete=models.CASCADE)
    email = models.EmailField(blank=True, default="")
    telephone = models.CharField(max_length=30, blank=True, default="")
    empreinte = models.CharField(max_length=64, unique=True)
    expire_le = models.DateTimeField()
    utilisee_le = models.DateTimeField(null=True, blank=True)
