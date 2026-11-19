from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction

from comptes.models import Utilisateur, Vendeur


@transaction.atomic
def creer_vendeur(
        *,
        acteur,
        nom,
        email,
        mot_de_passe,
        nom_depot,
        telephone,
        adresse,
        description="",
):
    if (
            not acteur.is_authenticated
            or not acteur.is_active
            or acteur.role != Utilisateur.Role.ADMINISTRATEUR
    ):
        raise PermissionDenied(
            "Seul un administrateur actif peut créer le compte vendeur."
        )

    if Vendeur.objects.exists():
        raise ValidationError({
            "vendeur": "Le dépôt possède déjà un compte vendeur.",
        })

    email = Utilisateur.objects.normalize_email(email.strip())

    if Utilisateur.objects.filter(email__iexact=email).exists():
        raise ValidationError({
            "email": "Un compte utilise déjà cette adresse e-mail.",
        })

    utilisateur = Utilisateur(
        nom=nom.strip(),
        email=email,
        role=Utilisateur.Role.VENDEUR,
        is_active=True,
        is_staff=False,
        is_superuser=False,
    )

    if not mot_de_passe or not mot_de_passe.strip():
        raise ValidationError({
            "mot_de_passe": "Le mot de passe est obligatoire.",
        })

    try:
        validate_password(
            mot_de_passe,
            user=utilisateur,
        )
    except ValidationError as erreur:
        raise ValidationError({
            "mot_de_passe": erreur.messages,
        }) from erreur

    utilisateur.set_password(mot_de_passe)
    utilisateur.full_clean()
    utilisateur.save()

    vendeur = Vendeur(
        utilisateur=utilisateur,
        nom_depot=nom_depot.strip(),
        telephone=telephone.strip(),
        adresse=adresse.strip(),
        description=description.strip(),
    )

    vendeur.full_clean()
    vendeur.save()

    return vendeur