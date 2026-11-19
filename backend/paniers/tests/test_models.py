from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from catalogue.models import Categorie, Produit
from comptes.models import Client, Utilisateur, Vendeur

from paniers.models import LignePanier, Panier


class PanierTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-panier@example.com",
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

        compte_client = Utilisateur.objects.create_user(
            email="client-panier@example.com",
            password="MotDePasseTest-2026!",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
            adresse="Adresse du client",
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Produits du dépôt",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="PANIER-PROD-001",
            nom="Produit par lot",
            prix=Decimal("1000.00"),
            stock=Decimal("20.000"),
            quantite_minimale=Decimal("3.000"),
            pas_quantite=Decimal("2.000"),
            publie=True,
        )

        cls.panier = Panier.objects.create(
            client=cls.client_depot,
        )

    def test_panier_rattache_au_client(self):
        self.assertEqual(
            self.panier.client_id,
            self.client_depot.pk,
        )

        self.assertEqual(
            self.client_depot.panier.pk,
            self.panier.pk,
        )

        self.assertEqual(
            self.panier.lignes.count(),
            0,
        )

    def test_deuxieme_panier_du_meme_client_refuse(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Panier.objects.create(
                    client=self.client_depot,
                )

        self.assertEqual(
            Panier.objects.filter(
                client=self.client_depot,
            ).count(),
            1,
        )

    def test_creation_ligne_panier(self):
        ligne = LignePanier(
            panier=self.panier,
            produit=self.produit,
            quantite=Decimal("5.000"),
        )

        ligne.full_clean()
        ligne.save()
        ligne.refresh_from_db()

        self.assertEqual(ligne.panier_id, self.panier.pk)
        self.assertEqual(ligne.produit_id, self.produit.pk)
        self.assertEqual(ligne.quantite, Decimal("5.000"))
        self.assertEqual(self.panier.lignes.count(), 1)

    def test_produit_duplique_dans_le_panier_refuse(self):
        LignePanier.objects.create(
            panier=self.panier,
            produit=self.produit,
            quantite=Decimal("3.000"),
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                LignePanier.objects.create(
                    panier=self.panier,
                    produit=self.produit,
                    quantite=Decimal("5.000"),
                )

        self.assertEqual(
            self.panier.lignes.filter(
                produit=self.produit,
            ).count(),
            1,
        )

    def test_quantites_nulles_et_negatives_refusees_par_la_base(self):
        for quantite in (Decimal("0"), Decimal("-1")):
            with self.subTest(quantite=quantite):
                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        LignePanier.objects.create(
                            panier=self.panier,
                            produit=self.produit,
                            quantite=quantite,
                        )

    def test_quantite_inferieure_au_minimum_refusee(self):
        ligne = LignePanier(
            panier=self.panier,
            produit=self.produit,
            quantite=Decimal("2.000"),
        )

        with self.assertRaises(ValidationError) as contexte:
            ligne.full_clean()

        self.assertIn(
            "quantite",
            contexte.exception.message_dict,
        )

    def test_quantite_ne_respectant_pas_le_pas_refusee(self):
        ligne = LignePanier(
            panier=self.panier,
            produit=self.produit,
            quantite=Decimal("4.000"),
        )

        with self.assertRaises(ValidationError) as contexte:
            ligne.full_clean()

        self.assertIn(
            "quantite",
            contexte.exception.message_dict,
        )

    def test_quantites_minimum_plus_multiples_du_pas_acceptees(self):
        for quantite in (
                Decimal("3.000"),
                Decimal("5.000"),
                Decimal("7.000"),
        ):
            with self.subTest(quantite=quantite):
                ligne = LignePanier(
                    panier=self.panier,
                    produit=self.produit,
                    quantite=quantite,
                )

                ligne.full_clean()

    def test_quantite_fractionnaire_autorisee(self):
        self.produit.quantite_minimale = Decimal("0.500")
        self.produit.pas_quantite = Decimal("0.250")
        self.produit.unite_vente = "kg"
        self.produit.save(
            update_fields=[
                "quantite_minimale",
                "pas_quantite",
                "unite_vente",
            ]
        )

        ligne = LignePanier(
            panier=self.panier,
            produit=self.produit,
            quantite=Decimal("0.750"),
        )

        ligne.full_clean()
        ligne.save()
        ligne.refresh_from_db()

        self.assertEqual(
            ligne.quantite,
            Decimal("0.750"),
        )

    def test_creation_ligne_ne_diminue_pas_le_stock(self):
        stock_initial = self.produit.stock

        ligne = LignePanier(
            panier=self.panier,
            produit=self.produit,
            quantite=Decimal("5.000"),
        )

        ligne.full_clean()
        ligne.save()

        self.produit.refresh_from_db()

        self.assertEqual(
            self.produit.stock,
            stock_initial,
        )