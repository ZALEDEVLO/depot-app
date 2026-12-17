from datetime import timedelta
from hashlib import sha256
from secrets import token_urlsafe

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from comptes.models import Client, InvitationClient, Utilisateur, Vendeur
from comptes.services.client_services import inscrire_client
from comptes.telephone import normaliser_telephone


def creer_invitation(vendeur, email):
    email = Utilisateur.objects.normalize_email(email.strip())
    if Utilisateur.objects.filter(email__iexact=email).exists():
        raise ValidationError({'email': 'Un compte utilise déjà cette adresse e-mail.'})
    jeton = token_urlsafe(32)
    InvitationClient.objects.create(
        vendeur=vendeur, email=email, empreinte=empreinte(jeton),
        expire_le=timezone.now() + timedelta(hours=48),
    )
    return jeton


def empreinte(jeton):
    return sha256(jeton.encode('utf-8')).hexdigest()


def invitation_invalide():
    return ValidationError({'invitation': 'Ce lien est invalide, expiré ou déjà utilisé.'})


def lire_invitation(jeton):
    invitation = InvitationClient.objects.select_related('vendeur__utilisateur').filter(
        empreinte=empreinte(jeton), utilisee_le__isnull=True, expire_le__gt=timezone.now(),
    ).first()
    if invitation is None:
        raise invitation_invalide()
    return invitation


def inscrire_sur_invitation(*, invitation, **donnees):
    try:
        with transaction.atomic():
            maintenant = timezone.now()
            a_jour = InvitationClient.objects.filter(
                empreinte=empreinte(invitation), utilisee_le__isnull=True, expire_le__gt=maintenant,
            ).update(utilisee_le=maintenant)
            if a_jour != 1:
                raise invitation_invalide()
            lien = InvitationClient.objects.select_related('vendeur__utilisateur').get(
                empreinte=empreinte(invitation),
            )
            if lien.telephone:
                email = (donnees.pop('email', '') or '').strip()
                donnees.pop('telephone', None)
                donnees.pop('indicatif', None)
                if not email:
                    raise ValidationError({'email': "L'adresse e-mail est obligatoire."})
                return inscrire_client(email=email, telephone=lien.telephone, vendeur=lien.vendeur, **donnees)
            donnees.pop('email', None)
            if not donnees.get('telephone'):
                raise ValidationError({'telephone': 'Le numéro de téléphone est obligatoire.'})
            return inscrire_client(email=lien.email, vendeur=lien.vendeur, **donnees)
    except IntegrityError as erreur:
        raise ValidationError({'non_field_errors': 'La création du compte a échoué. Vérifiez les informations avant de réessayer.'}) from erreur


def creer_invitation_telephone(vendeur, telephone, indicatif=None):
    try:
        numero = normaliser_telephone(telephone, indicatif)
    except ValidationError as erreur:
        raise ValidationError({'telephone': erreur.messages}) from erreur
    if Client.objects.filter(telephone=numero).exists():
        raise ValidationError({'telephone': 'Un compte utilise déjà ce numéro de téléphone.'})
    jeton = token_urlsafe(32)
    InvitationClient.objects.create(
        vendeur=vendeur, telephone=numero, empreinte=empreinte(jeton),
        expire_le=timezone.now() + timedelta(hours=48),
    )
    return jeton
