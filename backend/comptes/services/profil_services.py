from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, transaction

from comptes.models import Client, Utilisateur, Vendeur
from comptes.telephone import normaliser_telephone


def _compte_verrouille(acteur):
    if not getattr(acteur, "is_authenticated", False):
        raise PermissionDenied("Connectez-vous pour accéder à votre compte.")
    try:
        utilisateur = Utilisateur.objects.select_for_update().get(pk=acteur.pk)
    except Utilisateur.DoesNotExist as erreur:
        raise PermissionDenied("Compte indisponible.") from erreur
    if not utilisateur.is_active or utilisateur.role not in (
        Utilisateur.Role.CLIENT, Utilisateur.Role.VENDEUR,
    ):
        raise PermissionDenied("Ce compte ne peut pas utiliser cet espace.")
    modele = Client if utilisateur.role == Utilisateur.Role.CLIENT else Vendeur
    try:
        profil = modele.objects.select_for_update().get(utilisateur=utilisateur)
    except modele.DoesNotExist as erreur:
        raise PermissionDenied("Le profil associé à votre compte est indisponible.") from erreur
    return utilisateur, profil


def donnees_profil(utilisateur, profil):
    depot = profil.vendeur if isinstance(profil, Client) else profil
    return {
        "id": str(utilisateur.pk),
        "nom": utilisateur.nom,
        "email": utilisateur.email,
        "role": utilisateur.role,
        "telephone": profil.telephone,
        "adresse": profil.adresse,
        "depot": {"nom_depot": depot.nom_depot},
    }


@transaction.atomic
def consulter_profil(*, acteur):
    utilisateur, profil = _compte_verrouille(acteur)
    return donnees_profil(utilisateur, profil)


def _appliquer_telephone(utilisateur, profil, donnees):
    saisi = donnees["telephone"].strip()
    if not isinstance(profil, Client) or saisi == profil.telephone:
        profil.telephone = saisi
        return
    try:
        numero = normaliser_telephone(saisi, donnees.get("indicatif"))
    except ValidationError as erreur:
        raise ValidationError({"telephone": erreur.messages}) from erreur
    if numero == profil.telephone:
        return
    if not utilisateur.check_password(donnees.get("mot_de_passe_actuel", "")):
        raise ValidationError({"mot_de_passe_actuel": "Confirmez votre mot de passe actuel pour modifier votre numéro de téléphone."})
    if Client.objects.filter(telephone=numero).exclude(pk=profil.pk).exists():
        raise ValidationError({"telephone": "Ce numéro de téléphone est déjà utilisé."})
    profil.telephone = numero


@transaction.atomic
def modifier_profil(*, acteur, donnees):
    utilisateur, profil = _compte_verrouille(acteur)
    if "email" in donnees:
        email = Utilisateur.objects.normalize_email(donnees["email"].strip())
        if email != utilisateur.email:
            if not utilisateur.check_password(donnees.get("mot_de_passe_actuel", "")):
                raise ValidationError({"mot_de_passe_actuel": "Confirmez votre mot de passe actuel pour modifier l’adresse e-mail."})
            if Utilisateur.objects.filter(email__iexact=email).exclude(pk=utilisateur.pk).exists():
                raise ValidationError({"email": "Un compte utilise déjà cette adresse e-mail."})
        utilisateur.email = email
    if "nom" in donnees:
        utilisateur.nom = donnees["nom"].strip()
    if "telephone" in donnees:
        _appliquer_telephone(utilisateur, profil, donnees)
    if "adresse" in donnees:
        profil.adresse = donnees["adresse"].strip()
    utilisateur.full_clean(exclude=["password"])
    profil.full_clean()
    try:
        with transaction.atomic():
            utilisateur.save(update_fields=["nom", "email", "modifie_le"])
            profil.save(update_fields=["telephone", "adresse", "modifie_le"])
    except IntegrityError as erreur:
        raise ValidationError({"email": "L’enregistrement a échoué. Vérifiez l’adresse e-mail et rechargez votre compte."}) from erreur
    return donnees_profil(utilisateur, profil)


@transaction.atomic
def modifier_nom_depot(*, acteur, nom_depot):
    utilisateur, profil = _compte_verrouille(acteur)
    if not isinstance(profil, Vendeur) or profil.statut_compte != Vendeur.StatutCompte.ACTIF:
        raise PermissionDenied("Seul le vendeur actif peut modifier le nom du dépôt.")
    profil.nom_depot = nom_depot.strip()
    profil.full_clean()
    profil.save(update_fields=["nom_depot", "modifie_le"])
    return donnees_profil(utilisateur, profil)


@transaction.atomic
def changer_mot_de_passe(*, acteur, mot_de_passe_actuel, nouveau_mot_de_passe, confirmation_mot_de_passe):
    utilisateur, _ = _compte_verrouille(acteur)
    if not utilisateur.check_password(mot_de_passe_actuel):
        raise ValidationError({"mot_de_passe_actuel": "Le mot de passe actuel est incorrect."})
    if nouveau_mot_de_passe != confirmation_mot_de_passe:
        raise ValidationError({"confirmation_mot_de_passe": "Les mots de passe ne correspondent pas."})
    if not nouveau_mot_de_passe.strip():
        raise ValidationError({"nouveau_mot_de_passe": "Le nouveau mot de passe est obligatoire."})
    if utilisateur.check_password(nouveau_mot_de_passe):
        raise ValidationError({"nouveau_mot_de_passe": "Choisissez un mot de passe différent du mot de passe actuel."})
    try:
        validate_password(nouveau_mot_de_passe, user=utilisateur)
    except ValidationError as erreur:
        raise ValidationError({"nouveau_mot_de_passe": erreur.messages}) from erreur
    utilisateur.set_password(nouveau_mot_de_passe)
    utilisateur.save(update_fields=["password", "modifie_le"])
