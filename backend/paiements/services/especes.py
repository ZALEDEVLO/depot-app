import logging

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import transaction
from django.utils import timezone

from catalogue.services.acces import obtenir_vendeur_actif
from commandes.models import Commande
from paiements.models import PaiementPaydunya

from . import paydunya
from .montants import MontantInvalide, montant_en_fcfa
from .paiement_services import STATUTS_COMMANDE_PAYABLES, synchroniser_paiement

journal = logging.getLogger(__name__)

Statut = PaiementPaydunya.Statut

MODE_ESPECES = "especes"

STATUTS_ENCAISSABLES = STATUTS_COMMANDE_PAYABLES + (Commande.Statut.TERMINEE,)


def enregistrer_encaissement_especes(*, acteur, commande_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    en_cours = list(
        PaiementPaydunya.objects
        .filter(
            commande_id=commande_id,
            commande__vendeur=vendeur,
            statut=Statut.EN_ATTENTE,
            token_facture__isnull=False,
        )
        .values_list("pk", flat=True)
    )

    for paiement_id in en_cours:
        try:
            synchroniser_paiement(paiement_id=paiement_id)
        except paydunya.PaydunyaErreur as erreur:
            journal.warning("Verification du paiement en ligne impossible avant encaissement.")
            raise ValidationError({
                "paiement": (
                    "Impossible de vérifier le paiement en ligne en cours. "
                    "Réessayez dans un instant."
                ),
            }) from erreur

    with transaction.atomic():
        try:
            commande = (
                Commande.objects
                .select_for_update()
                .get(pk=commande_id, vendeur=vendeur)
            )
        except Commande.DoesNotExist as erreur:
            raise ObjectDoesNotExist(
                "Cette commande est introuvable dans votre dépôt."
            ) from erreur

        if commande.statut not in STATUTS_ENCAISSABLES:
            raise ValidationError({
                "statut": (
                    "Cette commande ne peut pas être encaissée "
                    "dans son état actuel."
                ),
            })

        try:
            montant = montant_en_fcfa(commande.total)
        except MontantInvalide as erreur:
            raise ValidationError({
                "montant": (
                    "Le montant de cette commande n'est pas un nombre "
                    "entier de FCFA."
                ),
            }) from erreur

        if commande.paiements.filter(statut=Statut.PAYE).exists():
            raise ValidationError({
                "paiement": "Cette commande est déjà payée.",
            })

        commande.paiements.filter(
            statut__in=[Statut.CREE, Statut.EN_ATTENTE],
        ).update(
            statut=Statut.ANNULE,
            modifie_le=timezone.now(),
        )

        return PaiementPaydunya.objects.create(
            commande=commande,
            montant=montant,
            mode=MODE_ESPECES,
            statut=Statut.PAYE,
            paye_le=timezone.now(),
            reponse_confirmation={
                "origine": "especes",
                "enregistre_par": str(acteur.pk),
            },
        )
