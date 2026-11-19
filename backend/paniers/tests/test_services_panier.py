from decimal import Decimal

from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import (
    ObjectDoesNotExist,
    PermissionDenied,
    ValidationError,
)
from django.test import TestCase

from catalogue.models import Categorie, Produit
from comptes.models import Client, Utilisateur, Vendeur
from paniers.models import LignePanier, Panier
from paniers.services.panier_services import (
    ajouter_produit,
    consulter_panier,
    modifier_quantite,
    obtenir_mon_panier,
    retirer_ligne,
    vider_panier,
)


class PanierServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-services-panier@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-services-panier@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
        )

        cls.autre_compte = Utilisateur.objects.create_user(
            email="autre-client-panier@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Autre Client",
            role=Utilisateur.Role.CLIENT,
        )

        cls.autre_client = Client.objects.create(
            utilisateur=cls.autre_compte,
            vendeur=cls.vendeur,
            telephone="770000003",
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="SERVICE-PANIER-001",
            nom="Produit par lot",
            prix=Decimal("1000.00"),
            stock=Decimal("20.000"),
            quantite_minimale=Decimal("3.000"),
            pas_quantite=Decimal("2.000"),
            publie=True,
        )

    def ajouter(self, **modifications):
        donnees = {
            "acteur": self.compte_client,
            "produit_id": self.produit.pk,
            "quantite": Decimal("3"),
        }

        donnees.update(modifications)

        return ajouter_produit(**donnees)

    def test_obtenir_panier_cree_une_seule_fois(self):
        premier = obtenir_mon_panier(
            acteur=self.compte_client,
        )

        second = obtenir_mon_panier(
            acteur=self.compte_client,
        )

        self.assertEqual(premier.pk, second.pk)
        self.assertEqual(Panier.objects.count(), 1)

    def test_ajout_produit_sans_diminuer_stock(self):
        ligne = self.ajouter()

        self.produit.refresh_from_db()

        self.assertEqual(
            ligne.quantite,
            Decimal("3"),
        )

        self.assertEqual(
            self.produit.stock,
            Decimal("20"),
        )

    def test_ajout_existant_cumule_sur_une_seule_ligne(self):
        premiere = self.ajouter()

        seconde = self.ajouter(
            quantite="2",
        )

        premiere.refresh_from_db()

        self.assertEqual(premiere.pk, seconde.pk)

        self.assertEqual(
            premiere.quantite,
            Decimal("5"),
        )

        self.assertEqual(
            LignePanier.objects.count(),
            1,
        )

    def test_cumul_invalide_ne_modifie_pas_ligne(self):
        ligne = self.ajouter()

        with self.assertRaises(ValidationError):
            self.ajouter(
                quantite="1",
            )

        ligne.refresh_from_db()

        self.assertEqual(
            ligne.quantite,
            Decimal("3"),
        )

    def test_minimum_et_pas_invalides_refuses(self):
        for quantite in ("2", "4"):
            with self.subTest(quantite=quantite):
                with self.assertRaises(ValidationError):
                    self.ajouter(
                        quantite=quantite,
                    )

        self.assertEqual(
            LignePanier.objects.count(),
            0,
        )

    def test_quantites_invalides_refusees(self):
        quantites_invalides = (
            "0",
            "-1",
            "abc",
            "NaN",
            "Infinity",
            None,
            True,
            3.0,
            "3.0001",
        )

        for quantite in quantites_invalides:
            with self.subTest(quantite=quantite):
                with self.assertRaises(ValidationError):
                    self.ajouter(
                        quantite=quantite,
                    )

        self.assertEqual(
            LignePanier.objects.count(),
            0,
        )

    def test_stock_insuffisant_refuse(self):
        with self.assertRaises(ValidationError):
            self.ajouter(
                quantite="21",
            )

        self.assertEqual(
            LignePanier.objects.count(),
            0,
        )

    def test_produits_masques_ou_archives_refuses(self):
        cas = (
            {
                "nom": "produit_masque",
                "publie": False,
                "archive": False,
            },
            {
                "nom": "produit_archive",
                "publie": False,
                "archive": True,
            },
        )

        for configuration in cas:
            with self.subTest(cas=configuration["nom"]):
                self.produit.publie = configuration["publie"]
                self.produit.archive = configuration["archive"]

                self.produit.save(
                    update_fields=["publie", "archive"],
                )

                with self.assertRaises(ValidationError):
                    self.ajouter()

                self.assertEqual(
                    LignePanier.objects.count(),
                    0,
                )

    def test_categorie_inactive_refusee(self):
        self.categorie.active = False

        self.categorie.save(
            update_fields=["active"],
        )

        with self.assertRaises(ValidationError):
            self.ajouter()

    def test_vendeur_et_anonyme_refuses(self):
        for acteur in (
                self.compte_vendeur,
                AnonymousUser(),
        ):
            with self.subTest(acteur=str(acteur)):
                with self.assertRaises(PermissionDenied):
                    obtenir_mon_panier(
                        acteur=acteur,
                    )

    def test_client_inactif_refuse(self):
        self.compte_client.is_active = False

        self.compte_client.save(
            update_fields=["is_active"],
        )

        with self.assertRaises(PermissionDenied):
            self.ajouter()

    def test_depot_suspendu_refuse(self):
        self.vendeur.statut_compte = (
            Vendeur.StatutCompte.SUSPENDU
        )

        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        with self.assertRaises(PermissionDenied):
            self.ajouter()

    def test_modifier_quantite_remplace_valeur(self):
        ligne = self.ajouter()

        modifier_quantite(
            acteur=self.compte_client,
            ligne_id=ligne.pk,
            quantite="7",
        )

        ligne.refresh_from_db()

        self.assertEqual(
            ligne.quantite,
            Decimal("7"),
        )

    def test_autre_client_ne_peut_modifier_ni_retirer_ligne(self):
        ligne = self.ajouter()

        with self.assertRaises(ObjectDoesNotExist):
            modifier_quantite(
                acteur=self.autre_compte,
                ligne_id=ligne.pk,
                quantite="5",
            )

        with self.assertRaises(ObjectDoesNotExist):
            retirer_ligne(
                acteur=self.autre_compte,
                ligne_id=ligne.pk,
            )

        ligne.refresh_from_db()

        self.assertEqual(
            ligne.quantite,
            Decimal("3"),
        )

    def test_retirer_ligne_produit_archive(self):
        ligne = self.ajouter()

        self.produit.publie = False
        self.produit.archive = True

        self.produit.save(
            update_fields=["publie", "archive"],
        )

        retirer_ligne(
            acteur=self.compte_client,
            ligne_id=ligne.pk,
        )

        self.assertFalse(
            LignePanier.objects.filter(
                pk=ligne.pk,
            ).exists()
        )

    def test_vider_panier_conserve_panier(self):
        ligne = self.ajouter()
        panier_id = ligne.panier_id

        vider_panier(
            acteur=self.compte_client,
        )

        self.assertTrue(
            Panier.objects.filter(
                pk=panier_id,
            ).exists()
        )

        self.assertEqual(
            LignePanier.objects.count(),
            0,
        )

    def test_consultation_total_et_prix_actuel(self):
        self.ajouter()

        self.produit.prix = Decimal("1200.00")

        self.produit.save(
            update_fields=["prix"],
        )

        resultat = consulter_panier(
            acteur=self.compte_client,
        )

        self.assertEqual(
            resultat["nombre_lignes"],
            1,
        )

        self.assertEqual(
            resultat["total"],
            Decimal("3600.00"),
        )

        self.assertTrue(
            resultat["peut_commander"],
        )

    def test_consultation_signale_stock_devenu_insuffisant(self):
        self.ajouter()

        self.produit.stock = Decimal("1")

        self.produit.save(
            update_fields=["stock"],
        )

        resultat = consulter_panier(
            acteur=self.compte_client,
        )

        self.assertFalse(
            resultat["peut_commander"],
        )

        self.assertFalse(
            resultat["articles"][0]["disponible"],
        )

        self.assertEqual(
            LignePanier.objects.count(),
            1,
        )

    def test_panier_vide_non_commandable(self):
        resultat = consulter_panier(
            acteur=self.compte_client,
        )

        self.assertEqual(
            resultat["total"],
            Decimal("0.00"),
        )

        self.assertEqual(
            resultat["articles"],
            [],
        )

        self.assertFalse(
            resultat["peut_commander"],
        )

    def test_quantite_fractionnaire(self):
        self.produit.quantite_minimale = Decimal("0.500")
        self.produit.pas_quantite = Decimal("0.250")
        self.produit.prix = Decimal("1.01")

        self.produit.save(
            update_fields=[
                "quantite_minimale",
                "pas_quantite",
                "prix",
            ],
        )

        ligne = self.ajouter(
            quantite="0.750",
        )

        resultat = consulter_panier(
            acteur=self.compte_client,
        )

        self.assertEqual(
            ligne.quantite,
            Decimal("0.750"),
        )

        self.assertEqual(
            resultat["total"],
            Decimal("0.76"),
        )