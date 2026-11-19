from decimal import Decimal

from django.core.exceptions import (
    ObjectDoesNotExist,
    PermissionDenied,
    ValidationError,
)
from django.test import TestCase

from catalogue.models import Categorie, Produit
from commandes.models import Commande
from commandes.services.commande_services import (
    annuler_commande,
    commencer_preparation,
    confirmer_commande,
    creer_commande_depuis_panier,
    marquer_commande_prete,
    refuser_commande,
    terminer_retrait,
)
from comptes.models import Client, Utilisateur, Vendeur
from paniers.models import LignePanier
from paniers.services.panier_services import ajouter_produit


class CommandeServiceTests(TestCase):

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-commandes-services@example.com",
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
            email="client-commandes-services@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="COMMANDE-SERVICE-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10.000"),
            publie=True,
        )

    # Helpers de préparation des tests.

    def ajouter_au_panier(self, produit=None, quantite="2"):
        return ajouter_produit(
            acteur=self.compte_client,
            produit_id=(produit or self.produit).pk,
            quantite=quantite,
        )

    def creer(self, **modifications):
        donnees = {
            "acteur": self.compte_client,
            "nom_destinataire": "Client Test",
            "telephone_contact": "770000002",
        }
        donnees.update(modifications)

        return creer_commande_depuis_panier(**donnees)

    def commande_depuis_panier(self):
        self.ajouter_au_panier()

        return self.creer()

    def commande_confirmee(self):
        commande = self.commande_depuis_panier()

        return confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

    # Création et confirmation.

    def test_creation_en_attente_sans_diminuer_stock(self):
        commande = self.commande_depuis_panier()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertEqual(commande.total, Decimal("30000.00"))
        self.assertEqual(commande.frais_livraison, Decimal("0"))
        self.assertEqual(
            commande.mode_reception,
            Commande.ModeReception.RETRAIT_DEPOT,
        )

    def test_creation_copie_informations_et_vide_panier(self):
        commande = self.commande_depuis_panier()
        article = commande.articles.get()

        self.assertEqual(
            article.reference_produit,
            self.produit.reference,
        )
        self.assertEqual(article.nom_produit, "Sac de riz")
        self.assertEqual(article.quantite, Decimal("2"))
        self.assertEqual(
            article.prix_unitaire,
            Decimal("15000.00"),
        )
        self.assertEqual(
            article.total_ligne,
            Decimal("30000.00"),
        )
        self.assertEqual(LignePanier.objects.count(), 0)
        self.assertIsNotNone(self.client_depot.panier.pk)

    def test_panier_vide_refuse(self):
        with self.assertRaises(ValidationError):
            self.creer()

        self.assertEqual(Commande.objects.count(), 0)

    def test_stock_devenu_insuffisant_conserve_panier(self):
        self.ajouter_au_panier()

        self.produit.stock = Decimal("1")
        self.produit.save(update_fields=["stock"])

        with self.assertRaises(ValidationError):
            self.creer()

        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(LignePanier.objects.count(), 1)

    def test_produit_masque_refuse_creation(self):
        self.ajouter_au_panier()

        self.produit.publie = False
        self.produit.save(update_fields=["publie"])

        with self.assertRaises(ValidationError):
            self.creer()

        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(LignePanier.objects.count(), 1)

    def test_coordonnees_invalides_conservent_panier(self):
        self.ajouter_au_panier()

        with self.assertRaises(ValidationError):
            self.creer(telephone_contact="   ")

        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(LignePanier.objects.count(), 1)

    def test_confirmation_diminue_stock(self):
        commande = self.commande_depuis_panier()

        confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_double_confirmation_refusee(self):
        commande = self.commande_confirmee()

        with self.assertRaises(ValidationError):
            confirmer_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_client_ne_peut_pas_confirmer(self):
        commande = self.commande_depuis_panier()

        with self.assertRaises(PermissionDenied):
            confirmer_commande(
                acteur=self.compte_client,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_stock_insuffisant_bloque_toute_confirmation(self):
        autre_produit = Produit.objects.create(
            vendeur=self.vendeur,
            categorie=self.categorie,
            reference="COMMANDE-SERVICE-002",
            nom="Huile",
            prix=Decimal("1000.00"),
            stock=Decimal("10"),
            publie=True,
        )

        self.ajouter_au_panier()
        self.ajouter_au_panier(produit=autre_produit)

        commande = self.creer()

        autre_produit.stock = Decimal("1")
        autre_produit.save(update_fields=["stock"])

        with self.assertRaises(ValidationError):
            confirmer_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()
        autre_produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertEqual(autre_produit.stock, Decimal("1"))

    def test_confirmation_conserve_prix_commande(self):
        commande = self.commande_depuis_panier()

        self.produit.prix = Decimal("18000.00")
        self.produit.save(update_fields=["prix"])

        confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        commande.refresh_from_db()
        article = commande.articles.get()

        self.assertEqual(
            article.prix_unitaire,
            Decimal("15000.00"),
        )
        self.assertEqual(
            commande.total,
            Decimal("30000.00"),
        )

    def test_commande_vide_non_confirmable(self):
        commande = self.commande_depuis_panier()
        commande.articles.all().delete()

        with self.assertRaises(ValidationError):
            confirmer_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_montants_incoherents_bloquent_confirmation(self):
        commande = self.commande_depuis_panier()

        commande.total = Decimal("1")
        commande.save(update_fields=["total"])

        with self.assertRaises(ValidationError):
            confirmer_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_deuxieme_creation_sur_panier_vide_refusee(self):
        self.commande_depuis_panier()

        with self.assertRaises(ValidationError):
            self.creer()

        self.assertEqual(Commande.objects.count(), 1)

    # Refus et annulation.

    def test_vendeur_refuse_commande_en_attente_sans_toucher_stock(self):
        commande = self.commande_depuis_panier()

        refuser_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
            motif="  Produit indisponible temporairement.  ",
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.REFUSEE,
        )
        self.assertEqual(
            commande.motif_refus_annulation,
            "Produit indisponible temporairement.",
        )
        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertEqual(commande.articles.count(), 1)

    def test_refus_sans_motif_refuse(self):
        commande = self.commande_depuis_panier()

        with self.assertRaises(ValidationError):
            refuser_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
                motif="   ",
            )

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )

    def test_client_ne_peut_pas_refuser_commande(self):
        commande = self.commande_depuis_panier()

        with self.assertRaises(PermissionDenied):
            refuser_commande(
                acteur=self.compte_client,
                commande_id=commande.pk,
                motif="Refus interdit.",
            )

    def test_commande_confirmee_ne_peut_pas_etre_refusee(self):
        commande = self.commande_confirmee()

        with self.assertRaises(ValidationError):
            refuser_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
                motif="Refus après confirmation.",
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_client_annule_sa_commande_en_attente(self):
        commande = self.commande_depuis_panier()

        annuler_commande(
            acteur=self.compte_client,
            commande_id=commande.pk,
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.ANNULEE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertEqual(commande.articles.count(), 1)

    def test_autre_client_ne_peut_pas_annuler_commande(self):
        commande = self.commande_depuis_panier()

        autre_compte = Utilisateur.objects.create_user(
            email="autre-client-annulation@example.com",
            password="Test!9-Mangue#72-Kilo",
            nom="Autre Client",
            role=Utilisateur.Role.CLIENT,
        )

        Client.objects.create(
            utilisateur=autre_compte,
            vendeur=self.vendeur,
            telephone="770000003",
        )

        with self.assertRaises(ObjectDoesNotExist):
            annuler_commande(
                acteur=autre_compte,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )

    def test_client_ne_peut_pas_annuler_commande_confirmee(self):
        commande = self.commande_confirmee()

        with self.assertRaises(ValidationError):
            annuler_commande(
                acteur=self.compte_client,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_vendeur_annule_attente_sans_restituer_stock(self):
        commande = self.commande_depuis_panier()

        annuler_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
            motif="Commande en double.",
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.ANNULEE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_vendeur_annule_confirmee_et_restitue_une_seule_fois(self):
        commande = self.commande_confirmee()

        annuler_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
            motif="Annulation demandée par le client.",
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.ANNULEE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertEqual(
            commande.motif_refus_annulation,
            "Annulation demandée par le client.",
        )

        with self.assertRaises(ValidationError):
            annuler_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
                motif="Deuxième annulation interdite.",
            )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_annulation_vendeur_sans_motif_refusee(self):
        commande = self.commande_confirmee()

        with self.assertRaises(ValidationError):
            annuler_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
                motif="   ",
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_annulation_apres_debut_preparation_refusee(self):
        commande = self.commande_confirmee()

        commande.statut = Commande.Statut.EN_PREPARATION
        commande.save(update_fields=["statut"])

        with self.assertRaises(ValidationError):
            annuler_commande(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
                motif="Annulation trop tardive.",
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_PREPARATION,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_annulation_restitue_stock_produit_archive(self):
        commande = self.commande_confirmee()

        self.produit.publie = False
        self.produit.archive = True
        self.produit.save(
            update_fields=["publie", "archive"],
        )

        annuler_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
            motif="Commande annulée.",
        )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertTrue(self.produit.archive)
        self.assertFalse(self.produit.publie)

    # Préparation et retrait au dépôt.

    def test_commencer_preparation(self):
        commande = self.commande_confirmee()

        resultat = commencer_preparation(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(resultat.pk, commande.pk)
        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_PREPARATION,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_marquer_commande_prete(self):
        commande = self.commande_confirmee()

        commencer_preparation(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        marquer_commande_prete(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.PRETE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_terminer_retrait_conserve_montants_articles_et_stock(self):
        commande = self.commande_confirmee()

        commencer_preparation(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        marquer_commande_prete(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        terminer_retrait(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.TERMINEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))
        self.assertEqual(commande.total, Decimal("30000.00"))
        self.assertEqual(commande.articles.count(), 1)

    def test_transitions_refusees_depuis_commande_en_attente(self):
        commande = self.commande_depuis_panier()

        for service in (
                commencer_preparation,
                marquer_commande_prete,
                terminer_retrait,
        ):
            with self.subTest(service=service.__name__):
                with self.assertRaises(ValidationError):
                    service(
                        acteur=self.compte_vendeur,
                        commande_id=commande.pk,
                    )

                commande.refresh_from_db()

                self.assertEqual(
                    commande.statut,
                    Commande.Statut.EN_ATTENTE,
                )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_impossible_de_sauter_une_etape(self):
        commande = self.commande_confirmee()

        with self.assertRaises(ValidationError):
            marquer_commande_prete(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        with self.assertRaises(ValidationError):
            terminer_retrait(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        commencer_preparation(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        with self.assertRaises(ValidationError):
            terminer_retrait(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_PREPARATION,
        )

    def test_client_ne_peut_effectuer_aucune_transition(self):
        commande = self.commande_confirmee()

        etapes = (
            (
                commencer_preparation,
                Commande.Statut.CONFIRMEE,
                Commande.Statut.EN_PREPARATION,
            ),
            (
                marquer_commande_prete,
                Commande.Statut.EN_PREPARATION,
                Commande.Statut.PRETE,
            ),
            (
                terminer_retrait,
                Commande.Statut.PRETE,
                Commande.Statut.TERMINEE,
            ),
        )

        for service, statut_attendu, nouveau_statut in etapes:
            with self.subTest(service=service.__name__):
                with self.assertRaises(PermissionDenied):
                    service(
                        acteur=self.compte_client,
                        commande_id=commande.pk,
                    )

                commande.refresh_from_db()

                self.assertEqual(
                    commande.statut,
                    statut_attendu,
                )

                service(
                    acteur=self.compte_vendeur,
                    commande_id=commande.pk,
                )

                commande.refresh_from_db()

                self.assertEqual(
                    commande.statut,
                    nouveau_statut,
                )

    def test_repeter_chaque_transition_est_refuse(self):
        commande = self.commande_confirmee()

        etapes = (
            (
                commencer_preparation,
                Commande.Statut.EN_PREPARATION,
            ),
            (
                marquer_commande_prete,
                Commande.Statut.PRETE,
            ),
            (
                terminer_retrait,
                Commande.Statut.TERMINEE,
            ),
        )

        for service, statut_attendu in etapes:
            with self.subTest(service=service.__name__):
                service(
                    acteur=self.compte_vendeur,
                    commande_id=commande.pk,
                )

                with self.assertRaises(ValidationError):
                    service(
                        acteur=self.compte_vendeur,
                        commande_id=commande.pk,
                    )

                commande.refresh_from_db()

                self.assertEqual(
                    commande.statut,
                    statut_attendu,
                )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_commande_annulee_ne_peut_pas_entrer_en_preparation(self):
        commande = self.commande_confirmee()

        annuler_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
            motif="Annulation avant préparation.",
        )

        with self.assertRaises(ValidationError):
            commencer_preparation(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.ANNULEE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_vendeur_suspendu_ne_peut_pas_commencer_preparation(self):
        commande = self.commande_confirmee()

        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        with self.assertRaises(PermissionDenied):
            commencer_preparation(
                acteur=self.compte_vendeur,
                commande_id=commande.pk,
            )

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )

    def test_parcours_retrait_refuse_une_commande_livraison(self):
        commande = self.commande_confirmee()

        commande.mode_reception = Commande.ModeReception.LIVRAISON
        commande.adresse_livraison = "Adresse de livraison"
        commande.full_clean()
        commande.save(
            update_fields=[
                "mode_reception",
                "adresse_livraison",
            ],
        )

        etapes = (
            (
                commencer_preparation,
                Commande.Statut.CONFIRMEE,
            ),
            (
                marquer_commande_prete,
                Commande.Statut.EN_PREPARATION,
            ),
            (
                terminer_retrait,
                Commande.Statut.PRETE,
            ),
        )

        for service, statut in etapes:
            with self.subTest(service=service.__name__):
                commande.statut = statut
                commande.save(update_fields=["statut"])

                with self.assertRaises(ValidationError):
                    service(
                        acteur=self.compte_vendeur,
                        commande_id=commande.pk,
                    )

                commande.refresh_from_db()

                self.assertEqual(
                    commande.statut,
                    statut,
                )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("8"))