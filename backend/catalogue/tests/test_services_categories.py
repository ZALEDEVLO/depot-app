from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase

from comptes.models import Utilisateur, Vendeur
from catalogue.models import Categorie
from catalogue.services.categorie_services import (
    activer_categorie,
    creer_categorie,
    desactiver_categorie,
    lister_mes_categories,
    modifier_categorie,
)


class CategorieServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-categories@example.com",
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

        cls.administrateur = Utilisateur.objects.create_user(
            email="admin-categories@example.com",
            password="MotDePasseTest-2026!",
            nom="Administrateur Test",
            role=Utilisateur.Role.ADMINISTRATEUR,
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-categories@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

    def creer_categorie_test(self, **modifications):
        donnees = {
            "acteur": self.compte_vendeur,
            "nom": "Alimentation",
            "description": "Produits alimentaires",
            "ordre_affichage": 1,
        }

        donnees.update(modifications)

        return creer_categorie(**donnees)

    def test_vendeur_peut_creer_categorie(self):
        categorie = self.creer_categorie_test(
            nom="  Alimentation  ",
        )

        categorie.refresh_from_db()

        self.assertEqual(categorie.nom, "Alimentation")
        self.assertEqual(categorie.vendeur_id, self.vendeur.pk)
        self.assertTrue(categorie.active)

    def test_administrateur_et_client_non_autorises(self):
        categorie = self.creer_categorie_test()

        for acteur in (
                self.administrateur,
                self.compte_client,
        ):
            with self.subTest(role=acteur.role):
                with self.assertRaises(PermissionDenied):
                    creer_categorie(
                        acteur=acteur,
                        nom="Catégorie interdite",
                    )

                with self.assertRaises(PermissionDenied):
                    modifier_categorie(
                        acteur=acteur,
                        categorie_id=categorie.pk,
                        nom="Modification interdite",
                    )

                with self.assertRaises(PermissionDenied):
                    desactiver_categorie(
                        acteur=acteur,
                        categorie_id=categorie.pk,
                    )

                with self.assertRaises(PermissionDenied):
                    activer_categorie(
                        acteur=acteur,
                        categorie_id=categorie.pk,
                    )

                with self.assertRaises(PermissionDenied):
                    lister_mes_categories(
                        acteur=acteur,
                    )

        categorie.refresh_from_db()

        self.assertEqual(categorie.nom, "Alimentation")
        self.assertTrue(categorie.active)
        self.assertEqual(Categorie.objects.count(), 1)

    def test_vendeur_suspendu_ne_peut_pas_creer(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        with self.assertRaises(PermissionDenied):
            self.creer_categorie_test()

        self.assertEqual(Categorie.objects.count(), 0)

    def test_nom_categorie_duplique_refuse(self):
        self.creer_categorie_test()

        with self.assertRaises(ValidationError):
            self.creer_categorie_test()

        self.assertEqual(Categorie.objects.count(), 1)

    def test_modification_categorie(self):
        categorie = self.creer_categorie_test()

        modifier_categorie(
            acteur=self.compte_vendeur,
            categorie_id=categorie.pk,
            nom="Boissons",
            description="Eau et jus",
            ordre_affichage=3,
        )

        categorie.refresh_from_db()

        self.assertEqual(categorie.nom, "Boissons")
        self.assertEqual(categorie.description, "Eau et jus")
        self.assertEqual(categorie.ordre_affichage, 3)
        self.assertEqual(categorie.vendeur_id, self.vendeur.pk)

    def test_desactivation_et_reactivation(self):
        categorie = self.creer_categorie_test()

        desactiver_categorie(
            acteur=self.compte_vendeur,
            categorie_id=categorie.pk,
        )

        categorie.refresh_from_db()
        self.assertFalse(categorie.active)

        activer_categorie(
            acteur=self.compte_vendeur,
            categorie_id=categorie.pk,
        )

        categorie.refresh_from_db()
        self.assertTrue(categorie.active)

    def test_liste_inclut_categories_inactives_et_respecte_ordre(self):
        categorie_seconde = self.creer_categorie_test(
            nom="Boissons",
            ordre_affichage=2,
        )

        categorie_premiere = self.creer_categorie_test(
            nom="Alimentation",
            ordre_affichage=1,
        )

        desactiver_categorie(
            acteur=self.compte_vendeur,
            categorie_id=categorie_premiere.pk,
        )

        categories = lister_mes_categories(
            acteur=self.compte_vendeur,
        )

        self.assertEqual(
            list(categories.values_list("pk", flat=True)),
            [
                categorie_premiere.pk,
                categorie_seconde.pk,
            ],
        )