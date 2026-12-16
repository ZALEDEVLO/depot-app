from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from comptes.models import Utilisateur
from comptes.services.mot_de_passe_services import (
    demander_reinitialisation,
    reinitialiser_mot_de_passe,
)


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    FRONTEND_PASSWORD_RESET_URL=(
            "http://localhost:4200/reinitialiser-mot-de-passe"
    ),
)
class MotDePasseServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.utilisateur = Utilisateur.objects.create_user(
            email="reset@example.com",
            password="Ancien!8-Mangue#72-Kilo",
            nom="Client Test",
        )

    def donnees_confirmation(self, **modifications):
        donnees = {
            "uid": urlsafe_base64_encode(
                force_bytes(self.utilisateur.pk)
            ),
            "token": default_token_generator.make_token(
                self.utilisateur
            ),
            "nouveau_mot_de_passe": "Nouveau!9-Kilo#38-Mangue",
            "confirmation_mot_de_passe": "Nouveau!9-Kilo#38-Mangue",
        }

        donnees.update(modifications)

        return donnees

    def test_demande_envoie_email_avec_lien(self):
        demander_reinitialisation(
            email="reset@example.com"
        )

        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(
            mail.outbox[0].to,
            ["reset@example.com"],
        )

        uid = urlsafe_base64_encode(
            force_bytes(self.utilisateur.pk)
        )

        self.assertIn(
            f"?uid={uid}&token=",
            mail.outbox[0].body,
        )

    def test_email_a_sujet_court_et_version_html(self):
        demander_reinitialisation(email="reset@example.com")

        message = mail.outbox[0]

        self.assertEqual(
            message.subject,
            "Réinitialisation de votre mot de passe",
        )
        self.assertEqual(len(message.alternatives), 1)

        contenu_html, type_contenu = message.alternatives[0]

        self.assertEqual(type_contenu, "text/html")
        self.assertIn("Choisir un nouveau mot de passe", contenu_html)
        self.assertIn("&amp;token=", contenu_html)
    def test_email_inconnu_meme_message_sans_envoi(self):
        message_connu = demander_reinitialisation(
            email="reset@example.com"
        )

        message_inconnu = demander_reinitialisation(
            email="inconnu@example.com"
        )

        self.assertEqual(message_connu, message_inconnu)
        self.assertEqual(len(mail.outbox), 1)

    def test_reinitialisation_et_refus_reutilisation_lien(self):
        donnees = self.donnees_confirmation()

        reinitialiser_mot_de_passe(**donnees)

        self.utilisateur.refresh_from_db()

        self.assertTrue(
            self.utilisateur.check_password(
                "Nouveau!9-Kilo#38-Mangue"
            )
        )

        self.assertFalse(
            self.utilisateur.check_password(
                "Ancien!8-Mangue#72-Kilo"
            )
        )

        with self.assertRaises(ValidationError):
            reinitialiser_mot_de_passe(**donnees)

    def test_token_invalide_refuse(self):
        with self.assertRaises(ValidationError):
            reinitialiser_mot_de_passe(
                **self.donnees_confirmation(
                    token="token-invalide",
                )
            )

        self.utilisateur.refresh_from_db()

        self.assertTrue(
            self.utilisateur.check_password(
                "Ancien!8-Mangue#72-Kilo"
            )
        )

    def test_confirmation_differente_refusee(self):
        with self.assertRaises(ValidationError) as contexte:
            reinitialiser_mot_de_passe(
                **self.donnees_confirmation(
                    confirmation_mot_de_passe="AutreMotDePasse",
                )
            )

        self.assertIn(
            "confirmation_mot_de_passe",
            contexte.exception.message_dict,
        )