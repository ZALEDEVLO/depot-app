from decimal import Decimal

from django.core.exceptions import ValidationError


MESSAGE_QUANTITE_CLIENT = (
    "Quantités autorisées : 0,5 ou un nombre entier "
    "à partir de 1 (1, 2, 3…)."
)


def valider_quantite_client(quantite):
    if (
            not isinstance(quantite, Decimal)
            or not quantite.is_finite()
    ):
        raise ValidationError({
            "quantite": MESSAGE_QUANTITE_CLIENT,
        })

    if quantite == Decimal("0.5"):
        return

    if (
            quantite >= Decimal("1")
            and quantite == quantite.to_integral_value()
    ):
        return

    raise ValidationError({
        "quantite": MESSAGE_QUANTITE_CLIENT,
    })