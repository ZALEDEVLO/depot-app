from unittest.mock import patch

from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import include, path

from rest_framework.test import APIClient
from rest_framework.throttling import SimpleRateThrottle


urlpatterns = [
    path("_audit/", include("comptes.api.urls")),
]


@override_settings(
    ROOT_URLCONF=__name__,
    CACHES={
        "default": {
            "BACKEND": (
                    "django.core.cache.backends.locmem.LocMemCache"
            ),
            "LOCATION": "tests-limitation-connexion",
        },
    },
    PASSWORD_HASHERS=[
        "django.contrib.auth.hashers.MD5PasswordHasher",
    ],
)
class LimitationConnexionAPITests(TestCase):
    URL_WEB = "/_audit/connexion/"
    URL_SESSION = "/_audit/session-web/"
    URL_MOBILE = "/_audit/mobile/connexion/"
    URL_CSRF = "/_audit/csrf/"

    ADRESSE = "192.0.2.10"
    EMAIL = "audit.inconnu@example.com"

    def setUp(self):
        super().setUp()

        cache.clear()
        self.addCleanup(cache.clear)

        self.client = APIClient()
        self.instant = 1000.0

        minuterie = patch.object(
            SimpleRateThrottle,
            "timer",
            new=staticmethod(lambda: self.instant),
        )
        minuterie.start()
        self.addCleanup(minuterie.stop)

    def envoyer_connexion(
            self,
            url,
            email=None,
            adresse=None,
            **entetes,
    ):
        return self.client.post(
            url,
            {
                "email": self.EMAIL if email is None else email,
                "mot_de_passe": "MotDePasseAudit-Incorrect-472!",
            },
            format="json",
            REMOTE_ADDR=(
                self.ADRESSE if adresse is None else adresse
            ),
            **entetes,
        )

    def verifier_identifiants_refuses(self, reponse):
        if reponse.status_code == 403:
            self.assertEqual(
                reponse.wsgi_request.path,
                self.URL_SESSION,
                msg=(
                    "Un refus 403 des identifiants n'est attendu "
                    "ici que sur la connexion session-web."
                ),
            )

            detail = reponse.data.get("detail")

            self.assertEqual(
                getattr(detail, "code", None),
                "authentication_failed",
                msg=(
                    "Le refus doit provenir des identifiants, "
                    "et non du CSRF ou d'une autre permission."
                ),
            )

            self.assertEqual(
                str(detail),
                "Adresse e-mail ou mot de passe incorrect.",
            )

            return

        self.assertIn(
            reponse.status_code,
            (400, 401),
            msg=(
                "La requête doit atteindre la validation "
                "des identifiants sans être limitée. "
                f"Réponse : {reponse.status_code} "
                f"{getattr(reponse, 'data', None)}"
            ),
        )

    def verifier_limitation(self, reponse):
        self.assertEqual(reponse.status_code, 429)
        self.assertIn("Retry-After", reponse)
        self.assertGreater(int(reponse["Retry-After"]), 0)

    def verifier_sixieme_demande_limitee(self, url):
        for numero in range(5):
            with self.subTest(demande=numero + 1):
                self.verifier_identifiants_refuses(
                    self.envoyer_connexion(url)
                )

        self.verifier_limitation(
            self.envoyer_connexion(url)
        )

    def test_01_connexion_web_limitee(self):
        self.verifier_sixieme_demande_limitee(
            self.URL_WEB
        )

    def test_02_connexion_session_web_limitee(self):
        self.verifier_sixieme_demande_limitee(
            self.URL_SESSION
        )

    def test_03_connexion_mobile_limitee(self):
        self.verifier_sixieme_demande_limitee(
            self.URL_MOBILE
        )

    def test_04_compteur_partage_entre_les_trois_routes(self):
        parcours = [
            self.URL_WEB,
            self.URL_SESSION,
            self.URL_MOBILE,
            self.URL_WEB,
            self.URL_SESSION,
        ]

        for url in parcours:
            self.verifier_identifiants_refuses(
                self.envoyer_connexion(url)
            )

        self.verifier_limitation(
            self.envoyer_connexion(self.URL_MOBILE)
        )

    def test_05_adresse_limitee_meme_si_email_change(self):
        routes = [
            self.URL_WEB,
            self.URL_SESSION,
            self.URL_MOBILE,
        ]

        for numero in range(30):
            with self.subTest(demande=numero + 1):
                self.verifier_identifiants_refuses(
                    self.envoyer_connexion(
                        routes[numero % len(routes)],
                        email=f"inconnu{numero}@example.com",
                    )
                )

        self.verifier_limitation(
            self.envoyer_connexion(
                self.URL_MOBILE,
                email="encore.un.autre@example.com",
            )
        )

    def test_06_autre_adresse_non_bloquee(self):
        self.verifier_sixieme_demande_limitee(
            self.URL_MOBILE
        )

        self.verifier_identifiants_refuses(
            self.envoyer_connexion(
                self.URL_MOBILE,
                adresse="192.0.2.11",
            )
        )

    def test_07_autre_email_non_bloque_sous_limite_adresse(self):
        self.verifier_sixieme_demande_limitee(
            self.URL_MOBILE
        )

        self.verifier_identifiants_refuses(
            self.envoyer_connexion(
                self.URL_MOBILE,
                email="autre.inconnu@example.com",
            )
        )

    def test_08_casse_et_espaces_ne_contournent_pas_limite(self):
        variantes = [
            "audit.inconnu@example.com",
            "AUDIT.INCONNU@EXAMPLE.COM",
            " audit.inconnu@example.com ",
            "Audit.Inconnu@Example.Com",
            "audit.inconnu@example.com",
        ]

        for email in variantes:
            self.verifier_identifiants_refuses(
                self.envoyer_connexion(
                    self.URL_MOBILE,
                    email=email,
                )
            )

        self.verifier_limitation(
            self.envoyer_connexion(self.URL_MOBILE)
        )

    def test_09_connexion_possible_apres_expiration_fenetre(self):
        self.verifier_sixieme_demande_limitee(
            self.URL_MOBILE
        )

        self.instant += 61.0

        self.verifier_identifiants_refuses(
            self.envoyer_connexion(self.URL_MOBILE)
        )

    def test_10_get_csrf_ne_consomme_pas_les_compteurs(self):
        for numero in range(40):
            with self.subTest(get=numero + 1):
                reponse = self.client.get(
                    self.URL_SESSION,
                    REMOTE_ADDR=self.ADRESSE,
                )
                self.assertEqual(
                    reponse.status_code,
                    200,
                )

                reponse = self.client.get(
                    self.URL_CSRF,
                    REMOTE_ADDR=self.ADRESSE,
                )
                self.assertEqual(
                    reponse.status_code,
                    200,
                )

        self.verifier_sixieme_demande_limitee(
            self.URL_SESSION
        )

        reponse = self.client.get(
            self.URL_SESSION,
            REMOTE_ADDR=self.ADRESSE,
        )
        self.assertEqual(
            reponse.status_code,
            200,
        )

    def test_11_connexions_web_exigent_toujours_csrf(self):
        client_csrf = APIClient(
            enforce_csrf_checks=True
        )

        for url in (
                self.URL_WEB,
                self.URL_SESSION,
        ):
            with self.subTest(url=url):
                reponse = client_csrf.post(
                    url,
                    {
                        "email": self.EMAIL,
                        "mot_de_passe": (
                            "MotDePasseAudit-Incorrect-472!"
                        ),
                    },
                    format="json",
                    REMOTE_ADDR=self.ADRESSE,
                )
                self.assertEqual(
                    reponse.status_code,
                    403,
                )

    def test_12_entete_forwarded_ne_contourne_pas_limite(self):
        for numero in range(5):
            self.verifier_identifiants_refuses(
                self.envoyer_connexion(
                    self.URL_MOBILE,
                    HTTP_X_FORWARDED_FOR=(
                        f"198.51.100.{numero + 1}"
                    ),
                )
            )

        self.verifier_limitation(
            self.envoyer_connexion(
                self.URL_MOBILE,
                HTTP_X_FORWARDED_FOR="198.51.100.200",
            )
        )