from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase

from catalogue.models import Categorie, Produit
from comptes.models import Client, Utilisateur, Vendeur

from commandes.models import ArticleCommande, Commande


class CommandeTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-commandes@example.com",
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
            email="client-commandes@example.com",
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

        categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=categorie,
            reference="CMD-PROD-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("20.000"),
            unite_vente="sac",
        )

    def donnees_commande(self, **modifications):
        donnees = {
            "client": self.client_depot,
            "vendeur": self.vendeur,
            "nom_destinataire": "Client Test",
            "telephone_contact": "770000002",
            "sous_total": Decimal("30000.00"),
            "frais_livraison": Decimal("0.00"),
            "total": Decimal("30000.00"),
        }

        donnees.update(modifications)

        return donnees

    def creer_commande(self, **modifications):
        return Commande.objects.create(
            **self.donnees_commande(**modifications)
        )

    def donnees_article(self, commande, **modifications):
        donnees = {
            "commande": commande,
            "produit": self.produit,
            "reference_produit": self.produit.reference,
            "nom_produit": self.produit.nom,
            "unite_vente": self.produit.unite_vente,
            "quantite": Decimal("2.000"),
            "prix_unitaire": Decimal("15000.00"),
            "total_ligne": Decimal("30000.00"),
        }

        donnees.update(modifications)

        return donnees

    def test_creation_commande_et_valeurs_par_defaut(self):
        commande = Commande(
            **self.donnees_commande()
        )

        commande.full_clean()
        commande.save()
        commande.refresh_from_db()

        self.assertEqual(
            commande.client_id,
            self.client_depot.pk,
        )

        self.assertEqual(
            commande.vendeur_id,
            self.vendeur.pk,
        )

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )

        self.assertEqual(
            commande.mode_reception,
            Commande.ModeReception.RETRAIT_DEPOT,
        )

        self.assertEqual(
            commande.frais_livraison,
            Decimal("0.00"),
        )

        self.assertIsNotNone(commande.date_commande)
        self.assertTrue(
            commande.numero_commande.startswith("CMD-")
        )

    def test_numeros_generes_distincts(self):
        premiere = self.creer_commande()
        deuxieme = self.creer_commande()

        self.assertNotEqual(
            premiere.numero_commande,
            deuxieme.numero_commande,
        )

    def test_numero_commande_duplique_refuse(self):
        premiere = self.creer_commande()

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                self.creer_commande(
                    numero_commande=premiere.numero_commande,
                )

    def test_livraison_sans_adresse_refusee(self):
        for adresse in ("", "   "):
            with self.subTest(adresse=adresse):
                commande = Commande(
                    **self.donnees_commande(
                        mode_reception=(
                            Commande.ModeReception.LIVRAISON
                        ),
                        adresse_livraison=adresse,
                    )
                )

                with self.assertRaises(ValidationError) as contexte:
                    commande.full_clean()

                self.assertIn(
                    "adresse_livraison",
                    contexte.exception.message_dict,
                )

    def test_livraison_avec_adresse_acceptee(self):
        commande = Commande(
            **self.donnees_commande(
                mode_reception=Commande.ModeReception.LIVRAISON,
                adresse_livraison="Adresse de livraison",
                frais_livraison=Decimal("2000.00"),
                total=Decimal("32000.00"),
            )
        )

        commande.full_clean()
        commande.save()

        self.assertEqual(
            commande.adresse_livraison,
            "Adresse de livraison",
        )

        self.assertEqual(
            commande.total,
            Decimal("32000.00"),
        )

    def test_retrait_avec_frais_refuse_par_la_base(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                self.creer_commande(
                    frais_livraison=Decimal("1000.00"),
                    total=Decimal("31000.00"),
                )

    def test_montants_commande_negatifs_refuses(self):
        for champ in ("sous_total", "frais_livraison", "total"):
            with self.subTest(champ=champ):
                donnees = self.donnees_commande(
                    mode_reception=(
                        Commande.ModeReception.LIVRAISON
                    ),
                    adresse_livraison="Adresse de livraison",
                    **{champ: Decimal("-1.00")},
                )

                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        Commande.objects.create(**donnees)

    def test_creation_article_commande(self):
        commande = self.creer_commande()

        article = ArticleCommande(
            **self.donnees_article(commande)
        )

        article.full_clean()
        article.save()
        article.refresh_from_db()

        self.assertEqual(commande.articles.count(), 1)

        self.assertEqual(
            article.produit_id,
            self.produit.pk,
        )

        self.assertEqual(
            article.quantite,
            Decimal("2.000"),
        )

        self.assertEqual(
            article.prix_unitaire,
            Decimal("15000.00"),
        )

        self.assertEqual(
            article.total_ligne,
            Decimal("30000.00"),
        )

    def test_produit_duplique_dans_commande_refuse(self):
        commande = self.creer_commande()

        ArticleCommande.objects.create(
            **self.donnees_article(commande)
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                ArticleCommande.objects.create(
                    **self.donnees_article(commande)
                )

        self.assertEqual(commande.articles.count(), 1)

    def test_quantites_article_nulles_et_negatives_refusees(self):
        commande = self.creer_commande()

        for quantite in (Decimal("0"), Decimal("-1")):
            with self.subTest(quantite=quantite):
                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        ArticleCommande.objects.create(
                            **self.donnees_article(
                                commande,
                                quantite=quantite,
                            )
                        )

    def test_montants_article_negatifs_refuses(self):
        commande = self.creer_commande()

        for champ in ("prix_unitaire", "total_ligne"):
            with self.subTest(champ=champ):
                with self.assertRaises(IntegrityError):
                    with transaction.atomic():
                        ArticleCommande.objects.create(
                            **self.donnees_article(
                                commande,
                                **{champ: Decimal("-1.00")},
                            )
                        )

    def test_historique_article_conserve_apres_modification_produit(self):
        commande = self.creer_commande()

        article = ArticleCommande.objects.create(
            **self.donnees_article(commande)
        )

        self.produit.nom = "Nouveau nom"
        self.produit.reference = "CMD-PROD-MODIFIE"
        self.produit.prix = Decimal("18000.00")
        self.produit.unite_vente = "carton"

        self.produit.save(
            update_fields=[
                "nom",
                "reference",
                "prix",
                "unite_vente",
            ]
        )

        article.refresh_from_db()

        self.assertEqual(article.nom_produit, "Sac de riz")
        self.assertEqual(
            article.reference_produit,
            "CMD-PROD-001",
        )
        self.assertEqual(article.unite_vente, "sac")
        self.assertEqual(
            article.prix_unitaire,
            Decimal("15000.00"),
        )
        self.assertEqual(
            article.total_ligne,
            Decimal("30000.00"),
        )

    def test_suppression_produit_commande_protegee(self):
        commande = self.creer_commande()

        ArticleCommande.objects.create(
            **self.donnees_article(commande)
        )

        with self.assertRaises(ProtectedError):
            self.produit.delete()

        self.assertTrue(
            Produit.objects.filter(
                pk=self.produit.pk,
            ).exists()
        )