import logging
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone

from commandes.models import Commande
from paiements.models import PaiementPaydunya
from paniers.services.panier_services import _obtenir_client_actif

from . import paydunya
from .montants import MontantInvalide, montant_en_fcfa

journal = logging.getLogger(__name__)

Statut = PaiementPaydunya.Statut

STATUTS_COMMANDE_PAYABLES = (
    Commande.Statut.CONFIRMEE,
    Commande.Statut.EN_PREPARATION,
    Commande.Statut.PRETE,
    Commande.Statut.EXPEDIEE,
)

DELAI_PREPARATION = timedelta(minutes=2)

CORRESPONDANCE_STATUTS = {
    paydunya.STATUT_PAYE: Statut.PAYE,
    paydunya.STATUT_EN_ATTENTE: Statut.EN_ATTENTE,
    paydunya.STATUT_ANNULE: Statut.ANNULE,
    paydunya.STATUT_ECHEC: Statut.ECHEC,
}


def adresses_paydunya():
    site = getattr(
        settings,
        "PAYDUNYA_URL_SITE",
        "https://depot-mamadou.pythonanywhere.com",
    ).rstrip("/")

    return {
        "url_retour": f"{site}/paiement/retour/",
        "url_annulation": f"{site}/paiement/annule/",
        "url_ipn": f"{site}/api/paiements/paydunya/ipn/",
    }


def paiement_courant(commande):
    return (
        commande.paiements.filter(statut=Statut.PAYE).first()
        or commande.paiements.order_by("-cree_le", "id").first()
    )


def _envoyer_recu(paiement_id):
    try:
        paiement = (
            PaiementPaydunya.objects
            .select_related("commande__client__utilisateur")
            .get(pk=paiement_id)
        )
        utilisateur = paiement.commande.client.utilisateur

        if not utilisateur.email:
            return

        montant = f"{paiement.montant:,}".replace(",", " ")
        date = timezone.localtime(paiement.paye_le).strftime("%d/%m/%Y à %H:%M")
        numero = paiement.commande.numero_commande

        message = (
            f"Bonjour {utilisateur.nom},\n\n"
            f"Nous avons bien reçu votre paiement.\n\n"
            f"Commande : {numero}\n"
            f"Montant : {montant} FCFA\n"
            f"Date : {date}\n\n"
            f"Merci pour votre confiance.\n"
            f"NAFORE DIAMA"
        )

        send_mail(
            subject=f"Paiement reçu - commande {numero}",
            message=message,
            from_email=None,
            recipient_list=[utilisateur.email],
            fail_silently=False,
        )
    except Exception:
        journal.exception("Envoi du reçu impossible pour le paiement %s.", paiement_id)


def _appliquer_facture(*, paiement_id, facture):
    with transaction.atomic():
        paiement = (
            PaiementPaydunya.objects
            .select_for_update()
            .get(pk=paiement_id)
        )

        if paiement.statut == Statut.PAYE:
            return paiement

        if facture.mode in ("test", "live") and facture.mode != paiement.mode:
            journal.error("Mode de facture incohérent pour le paiement %s.", paiement.pk)
            raise paydunya.PaydunyaErreur("Mode de la facture incohérent.")

        if facture.montant != paiement.montant:
            journal.error("Montant de facture incohérent pour le paiement %s.", paiement.pk)
            raise paydunya.PaydunyaErreur("Montant de la facture incohérent.")

        nouveau = CORRESPONDANCE_STATUTS.get(facture.statut)

        if nouveau is None:
            journal.warning("Statut PayDunya inconnu pour le paiement %s.", paiement.pk)
            return paiement

        if nouveau == Statut.PAYE:
            paiement.statut = Statut.PAYE
            paiement.paye_le = timezone.now()
        elif paiement.statut in (Statut.CREE, Statut.EN_ATTENTE):
            paiement.statut = nouveau
        else:
            return paiement

        paiement.reponse_confirmation = facture.reponse

        try:
            with transaction.atomic():
                paiement.save(
                    update_fields=[
                        "statut",
                        "paye_le",
                        "reponse_confirmation",
                        "modifie_le",
                    ],
                )
        except IntegrityError as erreur:
            journal.error("Double paiement détecté pour la commande %s.", paiement.commande_id)
            raise paydunya.PaydunyaErreur(
                "Un paiement existe déjà pour cette commande."
            ) from erreur

        if paiement.statut == Statut.PAYE:
            transaction.on_commit(lambda: _envoyer_recu(paiement.pk))

        return paiement


def synchroniser_paiement(*, paiement_id):
    paiement = PaiementPaydunya.objects.get(pk=paiement_id)

    if paiement.statut == Statut.PAYE or not paiement.token_facture:
        return paiement

    facture = paydunya.verifier_facture(paiement.token_facture)

    return _appliquer_facture(paiement_id=paiement_id, facture=facture)


def traiter_notification_ipn(*, token):
    token = str(token or "").strip()

    if not token or len(token) > 100:
        return None

    paiement = PaiementPaydunya.objects.filter(token_facture=token).first()

    if paiement is None:
        journal.warning("Notification PayDunya pour un token inconnu.")
        return None

    return synchroniser_paiement(paiement_id=paiement.pk)


def consulter_paiement(*, commande):
    paiement = paiement_courant(commande)

    if (
            paiement is not None
            and paiement.statut == Statut.EN_ATTENTE
            and paiement.token_facture
    ):
        try:
            synchroniser_paiement(paiement_id=paiement.pk)
        except paydunya.PaydunyaErreur:
            pass

        paiement = paiement_courant(commande)

    return paiement


def demarrer_paiement(
        *,
        acteur,
        commande_id,
        url_retour,
        url_annulation,
        url_ipn,
        _essai=0,
):
    if not getattr(settings, "PAYDUNYA_PAIEMENT_ACTIF", False):
        raise ValidationError({
            "paiement": (
                "Le paiement en ligne n'est pas encore disponible. "
                "Vous pouvez payer au retrait."
            ),
        })

    client = _obtenir_client_actif(acteur=acteur)
    mode = settings.PAYDUNYA_MODE
    a_reutiliser = None
    paiement = None

    with transaction.atomic():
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

        if commande.statut not in STATUTS_COMMANDE_PAYABLES:
            raise ValidationError({
                "statut": (
                    "Cette commande ne peut pas être payée en ligne "
                    "dans son état actuel."
                ),
            })

        try:
            montant = montant_en_fcfa(commande.total)
        except MontantInvalide as erreur:
            raise ValidationError({
                "montant": (
                    "Le montant de cette commande ne peut pas être payé "
                    "en ligne. Contactez le dépôt."
                ),
            }) from erreur

        paiements = commande.paiements.select_for_update()

        if paiements.filter(statut=Statut.PAYE).exists():
            raise ValidationError({
                "paiement": "Cette commande est déjà payée.",
            })

        actif = (
            paiements
            .filter(statut__in=[Statut.CREE, Statut.EN_ATTENTE])
            .order_by("-cree_le", "id")
            .first()
        )

        if actif is not None:
            if actif.mode != mode or actif.montant != montant:
                actif.statut = Statut.ANNULE
                actif.save(update_fields=["statut", "modifie_le"])
                actif = None
            elif actif.statut == Statut.CREE:
                if timezone.now() - actif.cree_le < DELAI_PREPARATION:
                    raise ValidationError({
                        "paiement": (
                            "Un paiement est en cours de préparation. "
                            "Réessayez dans un instant."
                        ),
                    })

                actif.statut = Statut.ECHEC
                actif.save(update_fields=["statut", "modifie_le"])
                actif = None
            else:
                a_reutiliser = actif.pk

        if a_reutiliser is None:
            paiement = PaiementPaydunya.objects.create(
                commande=commande,
                montant=montant,
                mode=mode,
                statut=Statut.CREE,
            )
            numero = commande.numero_commande

    if a_reutiliser is not None:
        try:
            paiement = synchroniser_paiement(paiement_id=a_reutiliser)
        except paydunya.PaydunyaErreur:
            paiement = PaiementPaydunya.objects.get(pk=a_reutiliser)

        if paiement.statut == Statut.PAYE:
            raise ValidationError({
                "paiement": "Cette commande est déjà payée.",
            })

        if paiement.statut == Statut.EN_ATTENTE and paiement.url_paiement:
            return paiement

        if _essai >= 1:
            raise ValidationError({
                "paiement": (
                    "Impossible de relancer le paiement pour le moment."
                ),
            })

        return demarrer_paiement(
            acteur=acteur,
            commande_id=commande_id,
            url_retour=url_retour,
            url_annulation=url_annulation,
            url_ipn=url_ipn,
            _essai=_essai + 1,
        )

    try:
        facture = paydunya.creer_facture(
            montant=montant,
            description=f"Commande {numero}",
            url_retour=url_retour,
            url_annulation=url_annulation,
            url_ipn=url_ipn,
            donnees_commande={
                "paiement_id": paiement.pk,
                "commande": numero,
            },
        )
    except paydunya.PaydunyaErreur as erreur:
        PaiementPaydunya.objects.filter(pk=paiement.pk).update(
            statut=Statut.ECHEC,
            modifie_le=timezone.now(),
        )
        raise ValidationError({
            "paiement": (
                "Le service de paiement est momentanément indisponible. "
                "Réessayez plus tard."
            ),
        }) from erreur

    with transaction.atomic():
        paiement = (
            PaiementPaydunya.objects
            .select_for_update()
            .get(pk=paiement.pk)
        )
        paiement.token_facture = facture.token
        paiement.url_paiement = facture.url_paiement
        paiement.reponse_creation = facture.reponse
        paiement.statut = Statut.EN_ATTENTE
        paiement.save(
            update_fields=[
                "token_facture",
                "url_paiement",
                "reponse_creation",
                "statut",
                "modifie_le",
            ],
        )

    return paiement