import re

from django.core.exceptions import ValidationError

from comptes.models import Client
from comptes.telephone import normaliser_telephone


def _email_exact(numero):
    return (
        Client.objects
        .filter(telephone=numero)
        .values_list("utilisateur__email", flat=True)
        .first()
    )


def resoudre_email(identifiant):
    texte = (identifiant or "").strip()

    if "@" in texte:
        return texte

    chiffres = re.sub(r"\D", "", texte)

    if len(chiffres) < 8 or re.search(r"[^\d\s().+\-]", texte):
        return texte

    if texte.startswith("+") or texte.startswith("00"):
        try:
            numero = normaliser_telephone(texte)
        except ValidationError:
            return texte

        return _email_exact(numero) or texte

    suffixes = {chiffres}
    sans_zero = chiffres.lstrip("0")

    if len(sans_zero) >= 8:
        suffixes.add(sans_zero)

    emails = set()

    for suffixe in suffixes:
        exact = _email_exact("+" + suffixe)

        if exact:
            emails.add(exact)

        candidats = (
            Client.objects
            .filter(telephone__endswith=suffixe)
            .values_list("telephone", "utilisateur__email")
        )

        for numero, email in candidats:
            if 1 <= len(numero) - 1 - len(suffixe) <= 4:
                emails.add(email)

    return emails.pop() if len(emails) == 1 else texte
