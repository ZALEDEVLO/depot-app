from django.conf import settings
from django.contrib.auth.forms import PasswordResetForm
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode

from comptes.models import Utilisateur


MESSAGE_DEMANDE = (
    "Si un compte actif correspond à cette adresse, "
    "un e-mail de réinitialisation vous sera envoyé."
)

MESSAGE_LIEN_INVALIDE = (
    "Le lien est invalide ou expiré. "
    "Veuillez demander un nouveau lien."
)


def demander_reinitialisation(*, email):
    formulaire = PasswordResetForm(
        data={"email": email.strip()}
    )

    if not formulaire.is_valid():
        raise ValidationError({
            "email": formulaire.errors["email"],
        })

    formulaire.save(
        domain_override="localhost",
        from_email=settings.DEFAULT_FROM_EMAIL,
        subject_template_name=(
            "comptes/emails/reset_password_subject.txt"
        ),
        email_template_name=(
            "comptes/emails/reset_password_email.txt"
        ),
        html_email_template_name="comptes/emails/reset_password_email.html",
        extra_email_context={
            "reset_base_url": (
                settings.FRONTEND_PASSWORD_RESET_URL
            ),
        },
    )

    return MESSAGE_DEMANDE


@transaction.atomic
def reinitialiser_mot_de_passe(
        *,
        uid,
        token,
        nouveau_mot_de_passe,
        confirmation_mot_de_passe,
):
    try:
        utilisateur_id = force_str(
            urlsafe_base64_decode(uid)
        )

        utilisateur = (
            Utilisateur.objects
            .select_for_update()
            .get(pk=utilisateur_id, is_active=True)
        )

    except (
            ValueError,
            TypeError,
            OverflowError,
            UnicodeDecodeError,
            ValidationError,
            Utilisateur.DoesNotExist,
    ) as erreur:
        raise ValidationError({
            "lien": MESSAGE_LIEN_INVALIDE,
        }) from erreur

    if (
            not utilisateur.has_usable_password()
            or not default_token_generator.check_token(
        utilisateur,
        token,
    )
    ):
        raise ValidationError({
            "lien": MESSAGE_LIEN_INVALIDE,
        })

    if nouveau_mot_de_passe != confirmation_mot_de_passe:
        raise ValidationError({
            "confirmation_mot_de_passe": (
                "Les mots de passe ne correspondent pas."
            ),
        })

    if (
            not nouveau_mot_de_passe
            or not nouveau_mot_de_passe.strip()
    ):
        raise ValidationError({
            "nouveau_mot_de_passe": (
                "Le nouveau mot de passe est obligatoire."
            ),
        })

    try:
        validate_password(
            nouveau_mot_de_passe,
            user=utilisateur,
        )
    except ValidationError as erreur:
        raise ValidationError({
            "nouveau_mot_de_passe": erreur.messages,
        }) from erreur

    utilisateur.set_password(nouveau_mot_de_passe)
    utilisateur.save(
        update_fields=["password", "modifie_le"]
    )

    return "Votre mot de passe a été réinitialisé."