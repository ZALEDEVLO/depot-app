import uuid

from django.db import models
from django.utils import timezone


class PaiementPaydunya(models.Model):

    class Statut(models.TextChoices):
        CREE = "CREE", "Créé"
        EN_ATTENTE = "EN_ATTENTE", "En attente de paiement"
        PAYE = "PAYE", "Payé"
        ECHEC = "ECHEC", "Échoué"
        ANNULE = "ANNULE", "Annulé"

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    commande = models.ForeignKey(
        "commandes.Commande",
        on_delete=models.PROTECT,
        related_name="paiements",
    )

    montant = models.PositiveIntegerField(
        help_text="Montant en FCFA, entier.",
    )

    devise = models.CharField(
        max_length=3,
        default="XOF",
        editable=False,
    )

    statut = models.CharField(
        max_length=20,
        choices=Statut.choices,
        default=Statut.CREE,
    )

    mode = models.CharField(
        max_length=10,
        help_text="test ou live, pour ne jamais mélanger les paiements.",
    )

    token_facture = models.CharField(
        max_length=100,
        unique=True,
        null=True,
        blank=True,
    )

    url_paiement = models.URLField(
        max_length=500,
        blank=True,
    )

    reponse_creation = models.JSONField(default=dict, blank=True)
    reponse_confirmation = models.JSONField(default=dict, blank=True)

    cree_le = models.DateTimeField(default=timezone.now, editable=False)
    modifie_le = models.DateTimeField(auto_now=True)
    paye_le = models.DateTimeField(null=True, blank=True)

    class Meta:
        verbose_name = "Paiement PayDunya"
        verbose_name_plural = "Paiements PayDunya"
        ordering = ["-cree_le", "id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(montant__gt=0),
                name="paiements_montant_positif",
            ),
            models.UniqueConstraint(
                fields=["commande"],
                condition=models.Q(statut="PAYE"),
                name="paiements_un_seul_paiement_paye",
            ),
        ]

    def __str__(self):
        return f"{self.commande.numero_commande} - {self.statut}"