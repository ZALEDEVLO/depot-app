from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from comptes.models import Utilisateur


class AuthentificationAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.utilisateur = Utilisateur.objects.create_user(
            email="client-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
            role=Utilisateur.Role.CLIENT,
        )

    def setUp(self):
        from uuid import uuid4
        from unittest.mock import patch
        from django.core.cache.backends.locmem import LocMemCache
        from comptes.api.throttles import (
            ConnexionAdresseThrottle,
            ConnexionAdresseEmailThrottle,
        )

        cache_limitation = LocMemCache(
            f"tests-connexion-{uuid4().hex}",
            {},
        )

        for classe_limitation in (
            ConnexionAdresseThrottle,
            ConnexionAdresseEmailThrottle,
        ):
            remplacement_cache = patch.object(
                classe_limitation,
                "cache",
                cache_limitation,
            )
            remplacement_cache.start()
            self.addCleanup(remplacement_cache.stop)

        self.addCleanup(cache_limitation.clear)

        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.url_csrf = reverse(
            "comptes_api:csrf",
        )
        self.url_connexion = reverse(
            "comptes_api:connexion",
        )
        self.url_moi = reverse(
            "comptes_api:moi",
        )
        self.url_deconnexion = reverse(
            "comptes_api:deconnexion",
        )

    def obtenir_csrf(self):
        reponse = self.client.get(
            self.url_csrf,
        )

        self.assertEqual(reponse.status_code, 200)

        return reponse.data["csrfToken"]

    def connecter(self, **modifications):
        donnees = {
            "email": self.utilisateur.email,
            "mot_de_passe": self.mot_de_passe,
        }

        donnees.update(modifications)

        token = self.obtenir_csrf()

        return self.client.post(
            self.url_connexion,
            donnees,
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

    def test_obtenir_jeton_csrf(self):
        reponse = self.client.get(
            self.url_csrf,
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.data["csrfToken"])
        self.assertIn("csrftoken", self.client.cookies)

    def test_connexion_valide_ouvre_session(self):
        reponse = self.connecter()

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            reponse.data["utilisateur"]["email"],
            self.utilisateur.email,
        )
        self.assertEqual(
            self.client.session.get("_auth_user_id"),
            str(self.utilisateur.pk),
        )
        self.assertTrue(reponse.data["csrfToken"])

    def test_connexion_sans_csrf_refusee(self):
        reponse = self.client.post(
            self.url_connexion,
            {
                "email": self.utilisateur.email,
                "mot_de_passe": self.mot_de_passe,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 403)
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_mauvais_mot_de_passe_et_email_inconnu_meme_message(self):
        mauvais_mot_de_passe = self.connecter(
            mot_de_passe="Mauvais-Mot-De-Passe",
        )

        email_inconnu = self.connecter(
            email="inconnu@example.com",
        )

        self.assertEqual(
            mauvais_mot_de_passe.status_code,
            400,
        )
        self.assertEqual(
            email_inconnu.status_code,
            400,
        )
        self.assertEqual(
            mauvais_mot_de_passe.data,
            email_inconnu.data,
        )
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_utilisateur_inactif_ne_peut_pas_se_connecter(self):
        self.utilisateur.is_active = False
        self.utilisateur.save(
            update_fields=["is_active"],
        )

        reponse = self.connecter()

        self.assertEqual(reponse.status_code, 400)
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_champs_obligatoires(self):
        token = self.obtenir_csrf()

        reponse = self.client.post(
            self.url_connexion,
            {},
            format="json",
            HTTP_X_CSRFTOKEN=token,
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("email", reponse.data)
        self.assertIn("mot_de_passe", reponse.data)

    def test_moi_refuse_acces_anonyme(self):
        reponse = self.client.get(
            self.url_moi,
        )

        self.assertEqual(reponse.status_code, 403)

    def test_moi_retourne_uniquement_informations_autorisees(self):
        connexion = self.connecter()

        self.assertEqual(connexion.status_code, 200)

        reponse = self.client.get(
            self.url_moi,
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            set(reponse.data.keys()),
            {"id", "nom", "email", "role"},
        )
        self.assertEqual(
            str(reponse.data["id"]),
            str(self.utilisateur.pk),
        )
        self.assertEqual(
            reponse.data["role"],
            Utilisateur.Role.CLIENT,
        )

    def test_deconnexion_ferme_session(self):
        connexion = self.connecter()

        self.assertEqual(connexion.status_code, 200)

        reponse = self.client.post(
            self.url_deconnexion,
            {},
            format="json",
            HTTP_X_CSRFTOKEN=connexion.data["csrfToken"],
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertNotIn("_auth_user_id", self.client.session)

        reponse_moi = self.client.get(
            self.url_moi,
        )

        self.assertEqual(reponse_moi.status_code, 403)

    def test_deconnexion_sans_csrf_refusee(self):
        connexion = self.connecter()

        self.assertEqual(connexion.status_code, 200)

        reponse = self.client.post(
            self.url_deconnexion,
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 403)

        reponse_moi = self.client.get(
            self.url_moi,
        )

        self.assertEqual(reponse_moi.status_code, 200)