from unittest.mock import patch

from django.core.exceptions import ValidationError
from django.urls import reverse
from rest_framework.test import APIClient

from commandes.models import Commande
from paiements.models import PaiementPaydunya
from paiements.services import paydunya
from paiements.services.especes import enregistrer_encaissement_especes
from paiements.tests.test_paiement_services import BaseTests, facture_verifiee

Statut = PaiementPaydunya.Statut


class EncaissementEspecesTests(BaseTests):

    def encaisser(self, commande=None):
        return enregistrer_encaissement_especes(
            acteur=self.vendeur_user,
            commande_id=(commande or self.commande).pk,
        )

    def test_enregistre_un_paiement_en_especes(self):
        paiement = self.encaisser()

        self.assertEqual(paiement.statut, Statut.PAYE)
        self.assertEqual(paiement.mode, "especes")
        self.assertEqual(paiement.montant, 15000)
        self.assertIsNone(paiement.token_facture)
        self.assertIsNotNone(paiement.paye_le)

    def test_refuse_une_commande_en_attente(self):
        commande = self.creer_commande(statut=Commande.Statut.EN_ATTENTE)

        with self.assertRaises(ValidationError):
            self.encaisser(commande)

        self.assertEqual(commande.paiements.count(), 0)

    def test_refuse_une_commande_deja_payee(self):
        self.encaisser()

        with self.assertRaises(ValidationError):
            self.encaisser()

        self.assertEqual(self.commande.paiements.count(), 1)

    def test_annule_le_paiement_en_ligne_non_abouti(self):
        en_ligne = self.creer_paiement()

        with patch.object(
                paydunya, "verifier_facture",
                return_value=facture_verifiee(statut="pending"),
        ):
            self.encaisser()

        en_ligne.refresh_from_db()
        self.assertEqual(en_ligne.statut, Statut.ANNULE)
        self.assertEqual(self.commande.paiements.filter(statut=Statut.PAYE).count(), 1)

    def test_refuse_si_le_paiement_en_ligne_est_deja_paye(self):
        self.creer_paiement()

        with patch.object(paydunya, "verifier_facture", return_value=facture_verifiee()):
            with self.assertRaises(ValidationError):
                self.encaisser()

        self.assertEqual(self.commande.paiements.filter(mode="especes").count(), 0)

    def test_refuse_si_la_verification_en_ligne_echoue(self):
        en_ligne = self.creer_paiement()

        with patch.object(
                paydunya, "verifier_facture",
                side_effect=paydunya.PaydunyaErreur("hors ligne"),
        ):
            with self.assertRaises(ValidationError):
                self.encaisser()

        en_ligne.refresh_from_db()
        self.assertEqual(en_ligne.statut, Statut.EN_ATTENTE)
        self.assertEqual(self.commande.paiements.count(), 1)

    def test_api_vendeur_renvoie_la_commande_avec_le_paiement(self):
        api = APIClient()
        api.force_authenticate(self.vendeur_user)

        reponse = api.post(
            reverse("paiements_api:encaisser", args=[self.commande.pk])
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["paiement"]["statut"], "PAYE")
        self.assertEqual(reponse.data["paiement"]["origine"], "ESPECES")

    def test_api_refuse_un_client(self):
        api = APIClient()
        api.force_authenticate(self.client_user)

        reponse = api.post(
            reverse("paiements_api:encaisser", args=[self.commande.pk])
        )

        self.assertIn(reponse.status_code, (401, 403))
        self.assertEqual(self.commande.paiements.count(), 0)

    def test_api_message_clair_si_deja_payee(self):
        self.encaisser()
        api = APIClient()
        api.force_authenticate(self.vendeur_user)

        reponse = api.post(
            reverse("paiements_api:encaisser", args=[self.commande.pk])
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("paiement", reponse.data)
