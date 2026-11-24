from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from comptes.models import Utilisateur


class SessionWebAuditTests(APITestCase):
    mot_de_passe = "Audit!9-Mangue#72-Web"

    @classmethod
    def setUpTestData(cls):
        cls.utilisateur = Utilisateur.objects.create_user(
            email="audit-session@example.com",
            password=cls.mot_de_passe,
            nom="Client Audit Session",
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

        self.url = reverse(
            "comptes_api:session-web",
        )
        self.url_restaurer = reverse(
            "comptes_api:session-web-restaurer",
        )
        self.url_fermer = reverse(
            "comptes_api:session-web-deconnexion",
        )

    def csrf(self):
        reponse = self.client.get(self.url)

        self.assertEqual(reponse.status_code, 200)

        return reponse.data["csrf"]

    def connecter(self, **modifications):
        donnees = {
            "email": self.utilisateur.email,
            "mot_de_passe": self.mot_de_passe,
        }
        donnees.update(modifications)

        return self.client.post(
            self.url,
            donnees,
            format="json",
            HTTP_X_CSRFTOKEN=self.csrf(),
        )

    def connexion_valide(self):
        reponse = self.connecter()

        self.assertEqual(reponse.status_code, 200)

        return reponse

    def restaurer(self):
        return self.client.post(
            self.url_restaurer,
            {},
            format="json",
            HTTP_X_CSRFTOKEN=self.csrf(),
        )

    def test_01_obtenir_csrf(self):
        self.assertTrue(self.csrf())
        self.assertIn("csrftoken", self.client.cookies)

    def test_02_connexion_et_donnees_autorisees(self):
        reponse = self.connexion_valide()

        self.assertEqual(
            set(reponse.data),
            {"access", "utilisateur", "csrf"},
        )
        self.assertTrue(reponse.data["access"])
        self.assertTrue(reponse.data["csrf"])

        self.assertEqual(
            set(reponse.data["utilisateur"]),
            {"id", "nom", "email", "role"},
        )
        self.assertEqual(
            self.client.session.get("_auth_user_id"),
            str(self.utilisateur.pk),
        )
        self.assertEqual(
            self.client.session.get_expiry_age(),
            7 * 24 * 60 * 60,
            )

    def test_03_connexion_sans_csrf_refusee(self):
        reponse = self.client.post(
            self.url,
            {
                "email": self.utilisateur.email,
                "mot_de_passe": self.mot_de_passe,
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 403)
        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )

    def test_04_mauvais_identifiants_et_compte_inactif(self):
        mauvais = self.connecter(
            mot_de_passe="Incorrect!123",
        )
        inconnu = self.connecter(
            email="inconnu@example.com",
        )

        self.utilisateur.is_active = False
        self.utilisateur.save(
            update_fields=["is_active"],
        )

        inactif = self.connecter()

        for reponse in (mauvais, inconnu, inactif):
            self.assertIn(
                reponse.status_code,
                (400, 401, 403),
            )
            self.assertNotIn("access", reponse.data)

        self.assertEqual(
            mauvais.status_code,
            inconnu.status_code,
        )
        self.assertEqual(mauvais.data, inconnu.data)
        self.assertEqual(mauvais.data, inactif.data)
        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )

    def test_05_restauration_anonyme_refusee(self):
        reponse = self.restaurer()

        self.assertEqual(reponse.status_code, 401)
        self.assertNotIn("access", reponse.data)

    def test_06_restauration_session_valide(self):
        self.connexion_valide()

        reponse = self.restaurer()

        self.assertEqual(reponse.status_code, 200)
        self.assertTrue(reponse.data["access"])
        self.assertEqual(
            str(reponse.data["utilisateur"]["id"]),
            str(self.utilisateur.pk),
        )

    def test_07_restauration_et_deconnexion_exigent_csrf(self):
        self.connexion_valide()

        for url in (
                self.url_restaurer,
                self.url_fermer,
        ):
            with self.subTest(url=url):
                reponse = self.client.post(
                    url,
                    {},
                    format="json",
                )

                self.assertEqual(
                    reponse.status_code,
                    403,
                )
                self.assertIn(
                    "_auth_user_id",
                    self.client.session,
                )

    def test_08_deconnexion_empeche_restauration(self):
        self.connexion_valide()

        reponse = self.client.post(
            self.url_fermer,
            {},
            format="json",
            HTTP_X_CSRFTOKEN=self.csrf(),
        )

        self.assertEqual(reponse.status_code, 204)
        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )
        self.assertEqual(
            self.restaurer().status_code,
            401,
        )

    def test_09_desactivation_empeche_restauration(self):
        self.connexion_valide()

        self.utilisateur.is_active = False
        self.utilisateur.save(
            update_fields=["is_active"],
        )

        reponse = self.restaurer()

        self.assertEqual(reponse.status_code, 401)
        self.assertNotIn("access", reponse.data)

    def test_10_changement_mot_de_passe_empeche_restauration(self):
        self.connexion_valide()

        self.utilisateur.set_password(
            "Nouveau!8-Baobab#31-Web",
        )
        self.utilisateur.save(
            update_fields=["password"],
        )

        reponse = self.restaurer()

        self.assertEqual(reponse.status_code, 401)
        self.assertNotIn("access", reponse.data)