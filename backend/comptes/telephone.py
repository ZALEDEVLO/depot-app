import re

from django.conf import settings
from django.core.exceptions import ValidationError

MESSAGE_INVALIDE = "Saisissez un numéro de téléphone valide."


def valider_indicatif(valeur):
    texte = re.sub(r"^(\+|00)", "", str(valeur or "").strip())

    if not re.fullmatch(r"[1-9]\d{0,3}", texte):
        raise ValidationError("Indicatif pays invalide.")

    return texte


def normaliser_telephone(valeur, indicatif=None):
    explicite = indicatif is not None and str(indicatif).strip() != ""
    code = valider_indicatif(
        indicatif
        if explicite
        else getattr(settings, "INDICATIF_PAYS_DEFAUT", "224")
    )
    brut = (valeur or "").strip()

    if not brut:
        raise ValidationError("Le numéro de téléphone est obligatoire.")

    if "+" in brut[1:] or re.search(r"[^\d\s().+\-]", brut):
        raise ValidationError(
            "Saisissez un numéro de téléphone valide (chiffres uniquement)."
        )

    chiffres = re.sub(r"\D", "", brut)

    if brut.startswith("00"):
        chiffres = chiffres[2:]
        international = True
    elif brut.startswith("+"):
        international = True
    else:
        international = (
            chiffres.startswith(code)
            and len(chiffres) >= len(code) + 8
        )

    if international:
        if explicite and not chiffres.startswith(code):
            raise ValidationError(
                "Le numéro ne correspond pas à l'indicatif choisi."
            )
    else:
        if explicite and chiffres.startswith("0") and len(chiffres) > 8:
            chiffres = chiffres[1:]

        chiffres = code + chiffres

    if not 8 <= len(chiffres) <= 15:
        raise ValidationError(MESSAGE_INVALIDE)

    return "+" + chiffres
