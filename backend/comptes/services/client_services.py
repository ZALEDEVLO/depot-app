from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.db import transaction

from comptes.models import Client, Utilisateur, Vendeur
from comptes.telephone import normaliser_telephone


@transaction.atomic
def inscrire_client(
        *,
        nom,
        email,
        mot_de_passe,
        telephone,
        adresse="",
        vendeur=None,
        indicatif=None,
):
    if vendeur is None:
        vendeur = Vendeur.objects.select_related("utilisateur").first()

    if vendeur is None:
        raise ValidationError({
            "depot": "Le dépôt n'est pas encore configuré.",
        })

    if (
            vendeur.statut_compte != Vendeur.StatutCompte.ACTIF
            or not vendeur.utilisateur.is_active
            or vendeur.utilisateur.role != Utilisateur.Role.VENDEUR
    ):
        raise ValidationError({
            "depot": "Les inscriptions sont actuellement indisponibles.",
        })

    email = Utilisateur.objects.normalize_email(email.strip())

    if Utilisateur.objects.filter(email__iexact=email).exists():
        raise ValidationError({
            "email": "Un compte utilise déjà cette adresse e-mail.",
        })

    try:
        telephone = normaliser_telephone(telephone, indicatif)
    except ValidationError as erreur:
        raise ValidationError({"telephone": erreur.messages}) from erreur

    if Client.objects.filter(telephone=telephone).exists():
        raise ValidationError({
            "telephone": "Ce numéro de téléphone est déjà utilisé.",
        })

    utilisateur = Utilisateur(
        nom=nom.strip(),
        email=email,
        role=Utilisateur.Role.CLIENT,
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

    client = Client(
        utilisateur=utilisateur,
        vendeur=vendeur,
        telephone=telephone,
        adresse=adresse.strip(),
    )

    client.full_clean()
    client.save()

    return client