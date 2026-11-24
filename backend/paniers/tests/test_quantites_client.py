from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase

from paniers.quantites import valider_quantite_client


class QuantitesClientTests(SimpleTestCase):
    def test_accepte_la_demi_unite(self):
        for texte in ("0.5", "0.50", "0.500"):
            with self.subTest(quantite=texte):
                valider_quantite_client(Decimal(texte))

    def test_accepte_les_entiers_positifs(self):
        for texte in (
                "1",
                "1.000",
                "2",
                "3",
                "100",
                "999999999",
        ):
            with self.subTest(quantite=texte):
                valider_quantite_client(Decimal(texte))

    def test_refuse_les_autres_fractions(self):
        for texte in (
                "0.001",
                "0.25",
                "0.75",
                "1.5",
                "2.5",
                "10.125",
        ):
            with self.subTest(quantite=texte):
                with self.assertRaises(ValidationError):
                    valider_quantite_client(Decimal(texte))

    def test_refuse_zero_et_les_negatifs(self):
        for texte in ("0", "-0.5", "-1"):
            with self.subTest(quantite=texte):
                with self.assertRaises(ValidationError):
                    valider_quantite_client(Decimal(texte))

    def test_refuse_les_valeurs_non_finies(self):
        for texte in ("NaN", "sNaN", "Infinity", "-Infinity"):
            with self.subTest(quantite=texte):
                with self.assertRaises(ValidationError):
                    valider_quantite_client(Decimal(texte))

    def test_refuse_les_types_non_decimaux(self):
        for valeur in (None, True, 0.5, "0.5", 1):
            with self.subTest(quantite=valeur):
                with self.assertRaises(ValidationError):
                    valider_quantite_client(valeur)

    def test_verifie_le_resultat_du_cumul(self):
        valider_quantite_client(
            Decimal("0.5") + Decimal("0.5")
        )

        with self.assertRaises(ValidationError):
            valider_quantite_client(
                Decimal("0.5") + Decimal("1")
            )