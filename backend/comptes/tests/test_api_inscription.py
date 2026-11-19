from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from comptes.models import Client, InvitationClient, Utilisateur, Vendeur
from comptes.services.invitations_client import creer_invitation


class InscriptionClientAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-inscription-api@example.com",
            password="Depot!7-Kilo#42-Mangue",
            nom="Vendeur API",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

    def setUp(self):
        self.jeton = creer_invitation(self.vendeur, "awa-inscription-api@example.com")
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.url_inscription = reverse(
            "comptes_api:inscription",
        )

        csrf = self.client.get(
            reverse("comptes_api:csrf"),
        )
        self.assertEqual(csrf.status_code, 200)

        self.client.credentials(
            HTTP_X_CSRFTOKEN=csrf.data["csrfToken"],
        )

    def donnees(self, **modifications):
        donnees = {
            "nom": "  Awa Diop  ",
            "invitation": self.jeton,
            "mot_de_passe": "Client!9-Mangue#72-Kilo",
            "confirmation_mot_de_passe": "Client!9-Mangue#72-Kilo",
            "telephone": "770000002",
            "adresse": "Rufisque",
        }

        donnees.update(modifications)

        return donnees

    def inscrire(self, **modifications):
        return self.client.post(
            self.url_inscription,
            self.donnees(**modifications),
            format="json",
        )

    def verifier_aucun_client_cree(self):
        self.assertEqual(Client.objects.count(), 0)
        self.assertEqual(Utilisateur.objects.count(), 1)

    def test_inscription_cree_compte_et_profil_sans_connecter(self):
        reponse = self.inscrire()

        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(
            reponse.data["utilisateur"]["nom"],
            "Awa Diop",
        )
        self.assertEqual(
            reponse.data["utilisateur"]["role"],
            "CLIENT",
        )

        client = Client.objects.select_related(
            "utilisateur",
        ).get()

        self.assertEqual(client.vendeur_id, self.vendeur.pk)
        self.assertEqual(client.telephone, "770000002")
        self.assertEqual(client.adresse, "Rufisque")

        self.assertTrue(
            client.utilisateur.check_password(
                "Client!9-Mangue#72-Kilo",
            )
        )
        self.assertTrue(client.utilisateur.is_active)
        self.assertFalse(client.utilisateur.is_staff)
        self.assertFalse(client.utilisateur.is_superuser)

        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )
        self.assertNotIn(
            "mot_de_passe",
            reponse.data,
        )
        self.assertNotIn(
            "password",
            reponse.data["utilisateur"],
        )

    def test_invitation_deja_utilisee_refusee(self):
        premiere = self.inscrire()
        self.assertEqual(premiere.status_code, 201)

        seconde = self.inscrire()

        self.assertEqual(seconde.status_code, 400)
        self.assertIn("invitation", seconde.data)
        self.assertEqual(Client.objects.count(), 1)
        self.assertEqual(Utilisateur.objects.count(), 2)

    def test_mot_de_passe_faible_refuse(self):
        reponse = self.inscrire(
            mot_de_passe="123",
            confirmation_mot_de_passe="123",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("mot_de_passe", reponse.data)

        self.verifier_aucun_client_cree()

    def test_confirmation_differente_refusee(self):
        reponse = self.inscrire(
            confirmation_mot_de_passe="Autre!9-MotDePasse",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn(
            "confirmation_mot_de_passe",
            reponse.data,
        )

        self.verifier_aucun_client_cree()

    def test_telephone_vide_refuse(self):
        reponse = self.inscrire(
            telephone="   ",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("telephone", reponse.data)

        self.verifier_aucun_client_cree()

    def test_inscription_sans_depot_refusee(self):
        self.vendeur.delete()

        reponse = self.inscrire()

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("invitation", reponse.data)

        self.verifier_aucun_client_cree()

    def test_depot_suspendu_refuse_inscription(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        reponse = self.inscrire()

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("depot", reponse.data)

        self.verifier_aucun_client_cree()

    def test_compte_vendeur_inactif_refuse_inscription(self):
        self.compte_vendeur.is_active = False
        self.compte_vendeur.save(
            update_fields=["is_active"],
        )

        reponse = self.inscrire()

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("depot", reponse.data)

        self.verifier_aucun_client_cree()

    def test_champs_sensibles_ne_modifient_pas_droits(self):
        reponse = self.inscrire(
            email="autre@example.com",
            role="ADMINISTRATEUR",
            is_staff=True,
            is_superuser=True,
            is_active=False,
            vendeur_id="00000000-0000-0000-0000-000000000000",
        )

        self.assertEqual(reponse.status_code, 201)

        client = Client.objects.select_related(
            "utilisateur",
        ).get()

        self.assertEqual(
            client.utilisateur.role,
            Utilisateur.Role.CLIENT,
        )
        self.assertFalse(client.utilisateur.is_staff)
        self.assertFalse(client.utilisateur.is_superuser)
        self.assertTrue(client.utilisateur.is_active)
        self.assertEqual(client.utilisateur.email, "awa-inscription-api@example.com")
        self.assertEqual(
            client.vendeur_id,
            self.vendeur.pk,
        )

    def test_inscription_sans_csrf_refusee(self):
        self.client.credentials()

        reponse = self.inscrire()

        self.assertEqual(reponse.status_code, 403)

        self.verifier_aucun_client_cree()

    def test_champs_obligatoires(self):
        reponse = self.client.post(
            self.url_inscription,
            {},
            format="json",
        )

        self.assertEqual(reponse.status_code, 400)

        for champ in (
                "nom",
                "invitation",
                "mot_de_passe",
                "confirmation_mot_de_passe",
                "telephone",
        ):
            self.assertIn(champ, reponse.data)

        self.verifier_aucun_client_cree()

    def test_nom_vide_et_invitation_invalide_refuses(self):
        for modifications in (
                {"nom": "   "},
                {"invitation": "jeton-invalide"},
        ):
            with self.subTest(modifications=modifications):
                reponse = self.inscrire(
                    **modifications,
                )

                self.assertEqual(reponse.status_code, 400)

        self.verifier_aucun_client_cree()
    def test_mot_de_passe_invalide_ne_consomme_pas_invitation(self):
        self.assertEqual(self.inscrire(mot_de_passe="123", confirmation_mot_de_passe="123").status_code, 400)
        self.assertIsNone(InvitationClient.objects.get().utilisee_le)
        self.assertEqual(self.inscrire().status_code, 201)
        self.assertIsNotNone(InvitationClient.objects.get().utilisee_le)

    def test_invitation_expiree_refusee(self):
        from django.utils import timezone
        InvitationClient.objects.update(expire_le=timezone.now())
        self.assertIn("invitation", self.inscrire().data)
        self.verifier_aucun_client_cree()

    def test_creation_invitation_requiert_vendeur_actif(self):
        url = reverse("comptes_api:creer-invitation-client")
        adresse = {"email": "invite@example.com"}
        self.assertIn(self.client.post(url, adresse, format="json").status_code, (401, 403))
        vendeur = APIClient()
        vendeur.force_authenticate(self.compte_vendeur)
        reponse = vendeur.post(url, adresse, format="json")
        self.assertEqual(reponse.status_code, 201)
        jeton = reponse.data["chemin"].split("#invitation=", 1)[1]
        verification = self.client.post(reverse("comptes_api:verifier-invitation-client"),
                                        {"invitation": jeton}, format="json")
        self.assertEqual(verification.status_code, 200)
        self.assertEqual(verification.data["email"], adresse["email"])
        self.assertEqual(InvitationClient.objects.filter(email=adresse["email"], utilisee_le__isnull=True).count(), 1)
        self.compte_vendeur.role = Utilisateur.Role.CLIENT
        self.assertEqual(vendeur.post(url, adresse, format="json").status_code, 403)
