from decimal import Decimal

from django.test import SimpleTestCase

from paiements.services.montants import MontantInvalide, montant_en_fcfa


class MontantEnFcfaTests(SimpleTestCase):

    def test_decimal_entier_est_converti(self):
        self.assertEqual(montant_en_fcfa(Decimal("15000.00")), 15000)

    def test_centimes_sont_refuses(self):
        with self.assertRaises(MontantInvalide):
            montant_en_fcfa(Decimal("15000.50"))

    def test_zero_et_negatif_sont_refuses(self):
        for valeur in (Decimal("0"), Decimal("-100")):
            with self.assertRaises(MontantInvalide):
                montant_en_fcfa(valeur)

    def test_valeurs_illisibles_sont_refusees(self):
        for valeur in (None, "abc", Decimal("NaN"), Decimal("Infinity")):
            with self.assertRaises(MontantInvalide):
                montant_en_fcfa(valeur)