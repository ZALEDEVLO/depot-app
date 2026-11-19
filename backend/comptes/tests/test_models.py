from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from comptes.models import Client, Utilisateur, Vendeur


class UtilisateurTests(TestCase):

    def test_creation_utilisateur_avec_mot_de_passe_hache(self):
        utilisateur = Utilisateur.objects.create_user(
            email="client@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
        )

        utilisateur.refresh_from_db()

        self.assertEqual(utilisateur.email, "client@example.com")
        self.assertEqual(utilisateur.nom, "Client Test")
        self.assertEqual(utilisateur.role, Utilisateur.Role.CLIENT)

        self.assertTrue(utilisateur.is_active)
        self.assertFalse(utilisateur.is_staff)
        self.assertFalse(utilisateur.is_superuser)

        self.assertNotEqual(
            utilisateur.password,
            "MotDePasseTest-2026!",
        )

        self.assertTrue(
            utilisateur.check_password("MotDePasseTest-2026!")
        )

        self.assertFalse(
            utilisateur.check_password("MauvaisMotDePasse")
        )

    def test_creation_utilisateur_sans_email_refusee(self):
        with self.assertRaises(ValueError):
            Utilisateur.objects.create_user(
                email="",
                password="MotDePasseTest-2026!",
                nom="Client Test",
            )

    def test_creation_superutilisateur_technique(self):
        utilisateur = Utilisateur.objects.create_superuser(
            email="maintenance@example.com",
            password="MotDePasseTest-2026!",
            nom="Maintenance Test",
        )

        self.assertTrue(utilisateur.is_active)
        self.assertTrue(utilisateur.is_staff)
        self.assertTrue(utilisateur.is_superuser)

        self.assertEqual(
            utilisateur.role,
            Utilisateur.Role.ADMINISTRATEUR,
        )


class VendeurTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur@example.com",
            password="MotDePasseTest-2026!",
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

    def test_creation_profil_vendeur(self):
        vendeur = Vendeur(
            utilisateur=self.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        vendeur.full_clean()
        vendeur.save()

        self.assertEqual(Vendeur.objects.count(), 1)
        self.assertEqual(
            vendeur.utilisateur_id,
            self.compte_vendeur.pk,
        )
        self.assertEqual(
            vendeur.statut_compte,
            Vendeur.StatutCompte.ACTIF,
        )
        self.assertEqual(vendeur.cle_unique, 1)

    def test_profil_vendeur_avec_role_client_refuse(self):
        compte_client = Utilisateur.objects.create_user(
            email="client-role@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        vendeur = Vendeur(
            utilisateur=compte_client,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        with self.assertRaises(ValidationError) as contexte:
            vendeur.full_clean()

        self.assertIn(
            "utilisateur",
            contexte.exception.message_dict,
        )

    def test_deuxieme_vendeur_refuse_par_la_base(self):
        Vendeur.objects.create(
            utilisateur=self.compte_vendeur,
            nom_depot="Premier dépôt",
            telephone="770000001",
            adresse="Adresse du premier dépôt",
        )

        deuxieme_compte = Utilisateur.objects.create_user(
            email="vendeur2@example.com",
            password="MotDePasseTest-2026!",
            nom="Deuxième vendeur",
            role=Utilisateur.Role.VENDEUR,
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Vendeur.objects.create(
                    utilisateur=deuxieme_compte,
                    nom_depot="Deuxième dépôt",
                    telephone="770000002",
                    adresse="Adresse du deuxième dépôt",
                )

        self.assertEqual(Vendeur.objects.count(), 1)


class ClientTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur@example.com",
            password="MotDePasseTest-2026!",
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

    def test_creation_client_rattache_au_depot(self):
        compte_client = Utilisateur.objects.create_user(
            email="client@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        client = Client(
            utilisateur=compte_client,
            vendeur=self.vendeur,
            telephone="770000003",
            adresse="Adresse du client",
        )

        client.full_clean()
        client.save()

        self.assertEqual(Client.objects.count(), 1)
        self.assertEqual(client.vendeur_id, self.vendeur.pk)
        self.assertEqual(
            compte_client.profil_client.pk,
            client.pk,
        )

    def test_profil_client_avec_role_administrateur_refuse(self):
        compte_admin = Utilisateur.objects.create_user(
            email="admin@example.com",
            password="MotDePasseTest-2026!",
            nom="Administrateur Test",
            role=Utilisateur.Role.ADMINISTRATEUR,
        )

        client = Client(
            utilisateur=compte_admin,
            vendeur=self.vendeur,
            telephone="770000004",
        )

        with self.assertRaises(ValidationError) as contexte:
            client.full_clean()

        self.assertIn(
            "utilisateur",
            contexte.exception.message_dict,
        )