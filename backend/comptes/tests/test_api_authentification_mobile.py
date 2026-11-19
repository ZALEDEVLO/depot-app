from datetime import timedelta

from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from rest_framework_simplejwt.tokens import RefreshToken

from comptes.models import Utilisateur


class AuthentificationMobileAPITests(APITestCase):
    mot_de_passe = "Mobile!9-Mangue#72-Kilo"

    @classmethod
    def setUpTestData(cls):
        cls.utilisateur = Utilisateur.objects.create_user(
            email="client-mobile@example.com",
            password=cls.mot_de_passe,
            nom="Client Mobile",
            role=Utilisateur.Role.CLIENT,
        )

        cls.autre_utilisateur = Utilisateur.objects.create_user(
            email="autre-mobile@example.com",
            password=cls.mot_de_passe,
            nom="Autre Client",
            role=Utilisateur.Role.CLIENT,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.url_connexion = reverse(
            "comptes_api:mobile_connexion",
        )
        self.url_renouvellement = reverse(
            "comptes_api:mobile_renouvellement",
        )
        self.url_moi = reverse(
            "comptes_api:mobile_moi",
        )
        self.url_deconnexion = reverse(
            "comptes_api:mobile_deconnexion",
        )

    def connexion(self, **modifications):
        donnees = {
            "email": self.utilisateur.email,
            "mot_de_passe": self.mot_de_passe,
        }
        donnees.update(modifications)

        return self.client.post(
            self.url_connexion,
            donnees,
            format="json",
        )

    def creer_jetons(self, utilisateur=None):
        if utilisateur is None:
            utilisateur = self.utilisateur

        refresh = RefreshToken.for_user(utilisateur)

        return {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        }

    def authentifier(self, access):
        self.client.credentials(
            HTTP_AUTHORIZATION=f"Bearer {access}",
        )

    def renouveler(self, refresh):
        return self.client.post(
            self.url_renouvellement,
            {"refresh": refresh},
            format="json",
        )

    def test_connexion_delivre_jetons_sans_session_ni_csrf(self):
        reponse = self.connexion()

        self.assertEqual(reponse.status_code, 200)
        self.assertIn("access", reponse.data)
        self.assertIn("refresh", reponse.data)
        self.assertEqual(
            reponse.data["utilisateur"]["email"],
            self.utilisateur.email,
        )
        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )
        self.assertNotIn(
            "password",
            reponse.data["utilisateur"],
        )
        self.assertNotIn(
            "mot_de_passe",
            reponse.data,
        )

    def test_identifiants_incorrects_refuses(self):
        for modifications in (
                {"mot_de_passe": "MotDePasseIncorrect!"},
                {"email": "inconnu@example.com"},
        ):
            with self.subTest(modifications=modifications):
                reponse = self.connexion(**modifications)

                self.assertEqual(reponse.status_code, 401)
                self.assertNotIn("access", reponse.data)
                self.assertNotIn("refresh", reponse.data)

    def test_connexion_compte_inactif_refusee(self):
        self.utilisateur.is_active = False
        self.utilisateur.save(update_fields=["is_active"])

        reponse = self.connexion()

        self.assertEqual(reponse.status_code, 401)

    def test_connexion_champs_obligatoires(self):
        reponse = self.client.post(
            self.url_connexion,
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("email", reponse.data)
        self.assertIn("mot_de_passe", reponse.data)

    def test_moi_accepte_jeton_acces(self):
        jetons = self.creer_jetons()
        self.authentifier(jetons["access"])

        reponse = self.client.get(self.url_moi)

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            str(reponse.data["id"]),
            str(self.utilisateur.pk),
        )
        self.assertEqual(reponse.data["role"], "CLIENT")

    def test_moi_refuse_anonyme_et_refresh(self):
        reponse = self.client.get(self.url_moi)
        self.assertEqual(reponse.status_code, 401)

        jetons = self.creer_jetons()
        self.authentifier(jetons["refresh"])

        reponse = self.client.get(self.url_moi)
        self.assertEqual(reponse.status_code, 401)

    def test_session_web_seule_ne_suffit_pas(self):
        self.client.force_login(self.utilisateur)

        reponse = self.client.get(self.url_moi)

        self.assertEqual(reponse.status_code, 401)

    def test_renouvellement_remplace_et_invalide_ancien_refresh(self):
        jetons = self.creer_jetons()

        reponse = self.renouveler(jetons["refresh"])

        self.assertEqual(reponse.status_code, 200)
        self.assertIn("access", reponse.data)
        self.assertIn("refresh", reponse.data)
        self.assertNotEqual(
            reponse.data["refresh"],
            jetons["refresh"],
        )

        ancien = self.renouveler(jetons["refresh"])
        self.assertEqual(ancien.status_code, 401)

        nouveau = self.renouveler(reponse.data["refresh"])
        self.assertEqual(nouveau.status_code, 200)

    def test_renouvellement_refuse_jetons_invalides(self):
        jetons = self.creer_jetons()

        for refresh in (
                "jeton-invalide",
                jetons["access"],
        ):
            with self.subTest(refresh=refresh):
                reponse = self.renouveler(refresh)
                self.assertEqual(reponse.status_code, 401)

    def test_desactivation_bloque_acces_et_renouvellement(self):
        jetons = self.creer_jetons()

        self.utilisateur.is_active = False
        self.utilisateur.save(update_fields=["is_active"])

        self.authentifier(jetons["access"])
        reponse = self.client.get(self.url_moi)
        self.assertEqual(reponse.status_code, 401)

        self.client.credentials()
        reponse = self.renouveler(jetons["refresh"])
        self.assertEqual(reponse.status_code, 401)

    def test_changement_mot_de_passe_bloque_anciens_jetons(self):
        jetons = self.creer_jetons()

        self.utilisateur.set_password(
            "Nouveau!8-Baobab#31-Mobile",
        )
        self.utilisateur.save(update_fields=["password"])

        self.authentifier(jetons["access"])
        reponse = self.client.get(self.url_moi)
        self.assertEqual(reponse.status_code, 401)

        self.client.credentials()
        reponse = self.renouveler(jetons["refresh"])
        self.assertEqual(reponse.status_code, 401)

    def test_deconnexion_invalide_refresh_pas_acces_immediatement(self):
        jetons = self.creer_jetons()
        self.authentifier(jetons["access"])

        reponse = self.client.post(
            self.url_deconnexion,
            {"refresh": jetons["refresh"]},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)

        reponse_moi = self.client.get(self.url_moi)
        self.assertEqual(reponse_moi.status_code, 200)

        self.client.credentials()
        reponse_refresh = self.renouveler(jetons["refresh"])
        self.assertEqual(reponse_refresh.status_code, 401)

    def test_deconnexion_refuse_refresh_autre_utilisateur(self):
        jetons = self.creer_jetons()
        autres_jetons = self.creer_jetons(
            self.autre_utilisateur,
        )
        self.authentifier(jetons["access"])

        reponse = self.client.post(
            self.url_deconnexion,
            {"refresh": autres_jetons["refresh"]},
            format="json",
        )

        self.assertEqual(reponse.status_code, 403)

        self.client.credentials()
        reponse_refresh = self.renouveler(
            autres_jetons["refresh"],
        )
        self.assertEqual(reponse_refresh.status_code, 200)

    def test_jetons_expires_refuses(self):
        refresh = RefreshToken.for_user(self.utilisateur)
        access = refresh.access_token

        access.set_exp(
            lifetime=timedelta(seconds=-1),
        )
        refresh.set_exp(
            lifetime=timedelta(seconds=-1),
        )

        self.authentifier(str(access))
        reponse = self.client.get(self.url_moi)
        self.assertEqual(reponse.status_code, 401)

        self.client.credentials()
        reponse = self.renouveler(str(refresh))
        self.assertEqual(reponse.status_code, 401)