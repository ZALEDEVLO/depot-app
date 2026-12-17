from django.urls import reverse
from rest_framework.test import APIClient

from paiements.models import PaiementPaydunya
from paiements.services.resume import resume_paiement
from paiements.tests.test_paiement_services import BaseTests

Statut = PaiementPaydunya.Statut


class ResumePaiementTests(BaseTests):

    def test_aucun_paiement(self):
        self.assertIsNone(resume_paiement(self.commande))

    def test_le_paiement_paye_est_prioritaire(self):
        self.creer_paiement(statut=Statut.PAYE, token="test_paye")
        self.creer_paiement(statut=Statut.ANNULE, token="test_annule")

        resume = resume_paiement(self.commande)

        self.assertEqual(resume["statut"], "PAYE")
        self.assertEqual(resume["montant"], 15000)
        self.assertEqual(resume["origine"], "PAYDUNYA")

    def test_sinon_le_plus_recent(self):
        self.creer_paiement(statut=Statut.ECHEC, token="test_ancien")
        self.creer_paiement(statut=Statut.EN_ATTENTE, token="test_recent")

        self.assertEqual(resume_paiement(self.commande)["statut"], "EN_ATTENTE")

    def test_origine_especes(self):
        self.creer_paiement(statut=Statut.PAYE, token=None, mode="especes")

        self.assertEqual(resume_paiement(self.commande)["origine"], "ESPECES")

    def test_le_detail_client_contient_le_resume(self):
        api = APIClient()
        api.force_authenticate(self.client_user)
        url = reverse("commandes_api:detail", args=[self.commande.pk])

        self.assertIsNone(api.get(url).data["paiement"])

        self.creer_paiement(statut=Statut.PAYE, token="test_paye")

        self.assertEqual(api.get(url).data["paiement"]["statut"], "PAYE")

    def test_le_detail_vendeur_contient_le_resume(self):
        self.creer_paiement(statut=Statut.PAYE, token="test_paye")
        api = APIClient()
        api.force_authenticate(self.vendeur_user)

        reponse = api.get(
            reverse("commandes_vendeur_api:detail", args=[self.commande.pk])
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["paiement"]["statut"], "PAYE")
