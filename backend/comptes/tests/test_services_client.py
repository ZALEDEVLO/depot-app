from django.core.exceptions import ValidationError
from django.test import TestCase

from comptes.models import Client, Utilisateur, Vendeur
from comptes.services.client_services import inscrire_client


class InscriptionClientServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-inscription@example.com",
            password="MotDePasseTest-2026!",
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

    def donnees_client(self, **modifications):
        donnees = {
            "nom": "Client Inscription",
            "email": "client-inscription@example.com",
            "mot_de_passe": "Client!9-Mangue#72-Kilo",
            "telephone": "770000002",
            "adresse": "Adresse du client",
        }

        donnees.update(modifications)

        return donnees

    def verifier_absence_client(self, nombre_utilisateurs):
        self.assertEqual(Client.objects.count(), 0)

        self.assertEqual(
            Utilisateur.objects.count(),
            nombre_utilisateurs,
        )

    def test_inscription_cree_compte_et_profil_client(self):
        client = inscrire_client(
            **self.donnees_client()
        )

        client.refresh_from_db()
        utilisateur = client.utilisateur

        self.assertEqual(Client.objects.count(), 1)
        self.assertEqual(client.vendeur_id, self.vendeur.pk)
        self.assertEqual(client.telephone, "+224770000002")

        self.assertEqual(
            utilisateur.email,
            "client-inscription@example.com",
        )

        self.assertEqual(
            utilisateur.role,
            Utilisateur.Role.CLIENT,
        )

        self.assertTrue(utilisateur.is_active)
        self.assertFalse(utilisateur.is_staff)
        self.assertFalse(utilisateur.is_superuser)

        self.assertTrue(
            utilisateur.check_password(
                "Client!9-Mangue#72-Kilo"
            )
        )

    def test_email_deja_utilise_refuse_sans_distinction_de_casse(self):
        inscrire_client(
            **self.donnees_client()
        )

        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            inscrire_client(
                **self.donnees_client(
                    email="CLIENT-INSCRIPTION@EXAMPLE.COM",
                )
            )

        self.assertIn(
            "email",
            contexte.exception.message_dict,
        )

        self.assertEqual(Client.objects.count(), 1)

        self.assertEqual(
            Utilisateur.objects.count(),
            nombre_initial,
        )

    def test_mot_de_passe_vide_refuse(self):
        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            inscrire_client(
                **self.donnees_client(
                    mot_de_passe="",
                )
            )

        self.assertIn(
            "mot_de_passe",
            contexte.exception.message_dict,
        )

        self.verifier_absence_client(nombre_initial)

    def test_telephone_vide_annule_creation_compte(self):
        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            inscrire_client(
                **self.donnees_client(
                    telephone="   ",
                )
            )

        self.assertIn(
            "telephone",
            contexte.exception.message_dict,
        )

        self.verifier_absence_client(nombre_initial)

        self.assertFalse(
            Utilisateur.objects.filter(
                email="client-inscription@example.com",
            ).exists()
        )

    def test_inscription_sans_depot_refusee(self):
        self.vendeur.delete()

        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            inscrire_client(
                **self.donnees_client()
            )

        self.assertIn(
            "depot",
            contexte.exception.message_dict,
        )

        self.verifier_absence_client(nombre_initial)

    def test_inscription_avec_vendeur_suspendu_refusee(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            inscrire_client(
                **self.donnees_client()
            )

        self.assertIn(
            "depot",
            contexte.exception.message_dict,
        )

        self.verifier_absence_client(nombre_initial)

    def test_inscription_avec_compte_vendeur_inactif_refusee(self):
        self.compte_vendeur.is_active = False
        self.compte_vendeur.save(update_fields=["is_active"])

        nombre_initial = Utilisateur.objects.count()

        with self.assertRaises(ValidationError) as contexte:
            inscrire_client(
                **self.donnees_client()
            )

        self.assertIn(
            "depot",
            contexte.exception.message_dict,
        )

        self.verifier_absence_client(nombre_initial)