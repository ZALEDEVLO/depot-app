from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.urls import reverse
from rest_framework.test import APIClient

from paiements.models import PaiementPaydunya
from paiements.services import paiement_services, paydunya
from paiements.services.especes import enregistrer_encaissement_especes
from paiements.tests.test_paiement_services import (
    URLS,
    BaseTests,
    facture_verifiee,
)

Statut = PaiementPaydunya.Statut


class InterrupteurPaiementTests(BaseTests):

    def test_demarrer_est_refuse_quand_le_paiement_en_ligne_est_coupe(self):
        with self.settings(PAYDUNYA_PAIEMENT_ACTIF=False):
            with patch.object(paydunya, "creer_facture") as creer:
                with self.assertRaises(ValidationError):
                    paiement_services.demarrer_paiement(
                        acteur=self.client_user,
                        commande_id=self.commande.pk,
                        **URLS,
                    )

        creer.assert_not_called()
        self.assertEqual(self.commande.paiements.count(), 0)

    def test_l_api_renvoie_un_message_clair(self):
        api = APIClient()
        api.force_authenticate(self.client_user)

        with self.settings(PAYDUNYA_PAIEMENT_ACTIF=False):
            reponse = api.post(
                reverse("paiements_api:payer", args=[self.commande.pk])
            )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("paiement", reponse.data)

    def test_la_commande_expose_l_etat_de_l_interrupteur(self):
        api = APIClient()
        api.force_authenticate(self.client_user)
        url = reverse("commandes_api:detail", args=[self.commande.pk])

        with self.settings(PAYDUNYA_PAIEMENT_ACTIF=True):
            self.assertTrue(api.get(url).data["paiement_en_ligne"])

        with self.settings(PAYDUNYA_PAIEMENT_ACTIF=False):
            self.assertFalse(api.get(url).data["paiement_en_ligne"])

    def test_l_encaissement_en_especes_reste_possible(self):
        with self.settings(PAYDUNYA_PAIEMENT_ACTIF=False):
            paiement = enregistrer_encaissement_especes(
                acteur=self.vendeur_user,
                commande_id=self.commande.pk,
            )

        self.assertEqual(paiement.statut, Statut.PAYE)

    def test_un_paiement_deja_ouvert_est_toujours_traite(self):
        en_ligne = self.creer_paiement()

        with self.settings(PAYDUNYA_PAIEMENT_ACTIF=False):
            with patch.object(
                    paydunya, "verifier_facture",
                    return_value=facture_verifiee(),
            ):
                with self.captureOnCommitCallbacks(execute=True):
                    resultat = paiement_services.synchroniser_paiement(
                        paiement_id=en_ligne.pk
                    )

        self.assertEqual(resultat.statut, Statut.PAYE)
