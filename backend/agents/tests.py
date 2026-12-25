from django.test import override_settings
from rest_framework.test import APITestCase

JETON = "x" * 40


@override_settings(AGENT_API_TOKEN=JETON)
class AccesAgentTests(APITestCase):
    def test_sans_jeton_refuse(self):
        self.assertIn(self.client.get("/api/agent/ventes/").status_code, (401, 403))

    def test_mauvais_jeton_refuse(self):
        r = self.client.get("/api/agent/ventes/", HTTP_X_AGENT_TOKEN="y" * 40)
        self.assertIn(r.status_code, (401, 403))

    def test_bon_jeton_accepte(self):
        r = self.client.get("/api/agent/ventes/", HTTP_X_AGENT_TOKEN=JETON)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["commandes_valides"], 0)

    def test_ecriture_impossible(self):
        r = self.client.post("/api/agent/ventes/", HTTP_X_AGENT_TOKEN=JETON)
        self.assertEqual(r.status_code, 405)