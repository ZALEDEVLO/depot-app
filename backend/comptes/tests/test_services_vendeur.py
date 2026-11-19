from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase

from comptes.models import Utilisateur, Vendeur
from comptes.services.vendeur_services import creer_vendeur


class CreationVendeurServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.administrateur = Utilisateur.objects.create_user(
            email="admin-services@example.com",
            password="MotDePasseTest-2026!",
            nom="Administrateur Test",
            role=Utilisateur.Role.ADMINISTRATEUR,
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-services@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

    def donnees_vendeur(self, **modifications):
        donnees = {
            "acteur": self.administrateur,
            "nom": "Responsable du dépôt",
            "email": "vendeur-services@example.com",
            "mot_de_passe": "Depot!7-Kilo#42-Mangue",
            "nom_depot": "Dépôt Test",
            "telephone": "770000001",
            "adresse": "Adresse du dépôt",
        }

        donnees.update(modifications)

        return donnees

    def test_creation_compte_et_profil_vendeur(self):
        vendeur = creer_vendeur(
            **self.donnees_vendeur()
        )

        vendeur.refresh_from_db()
        utilisateur = vendeur.utilisateur

        self.assertEqual(Vendeur.objects.count(), 1)

        self.assertEqual(
            utilisateur.role,
            Utilisateur.Role.VENDEUR,
        )

        self.assertTrue(
            utilisateur.check_password(
                "Depot!7-Kilo#42-Mangue"
            )
        )

        self.assertFalse(utilisateur.is_staff)
        self.assertFalse(utilisateur.is_superuser)

        self.assertEqual(
            vendeur.nom_depot,
            "Dépôt Test",
        )

    def test_client_non_autorise_a_creer_vendeur(self):
        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(PermissionDenied):
            creer_vendeur(
                **self.donnees_vendeur(
                    acteur=self.compte_client,
                )
            )

        self.assertEqual(Vendeur.objects.count(), 0)
        self.assertEqual(
            Utilisateur.objects.count(),
            nombre_initial,
        )

    def test_profil_invalide_annule_creation_utilisateur(self):
        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError):
            creer_vendeur(
                **self.donnees_vendeur(
                    nom_depot="   ",
                )
            )

        self.assertEqual(Vendeur.objects.count(), 0)

        self.assertEqual(
            Utilisateur.objects.count(),
            nombre_initial,
        )

        self.assertFalse(
            Utilisateur.objects.filter(
                email="vendeur-services@example.com",
            ).exists()
        )

    def test_deuxieme_creation_vendeur_refusee(self):
        creer_vendeur(
            **self.donnees_vendeur()
        )

        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            creer_vendeur(
                **self.donnees_vendeur(
                    email="autre-vendeur@example.com",
                )
            )

        self.assertIn(
            "vendeur",
            contexte.exception.message_dict,
        )

        self.assertEqual(Vendeur.objects.count(), 1)

        self.assertEqual(
            Utilisateur.objects.count(),
            nombre_initial,
        )