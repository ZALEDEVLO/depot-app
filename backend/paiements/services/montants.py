from decimal import Decimal, InvalidOperation


class MontantInvalide(ValueError):
    pass


def montant_en_fcfa(total) -> int:
    try:
        valeur = Decimal(str(total))
    except (InvalidOperation, ValueError, TypeError) as erreur:
        raise MontantInvalide("Montant illisible.") from erreur

    if not valeur.is_finite() or valeur <= 0:
        raise MontantInvalide("Le montant doit être supérieur à zéro.")

    if valeur != valeur.to_integral_value():
        raise MontantInvalide("Le montant doit être un nombre entier de FCFA.")

    return int(valeur)