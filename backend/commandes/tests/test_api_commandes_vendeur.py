from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, Produit
from commandes.models import Commande
from commandes.services.commande_services import (
    confirmer_commande,
    creer_commande_depuis_panier,
)
from comptes.models import Client, Utilisateur, Vendeur
from paniers.services.panier_services import ajouter_produit


class CommandeVendeurAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-actions-api@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur API",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt API",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-actions-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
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
            reference="VENDEUR-API-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10"),
            publie=True,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.connecter(
            self.compte_vendeur,
        )

        self.url_liste = reverse(
            "commandes_vendeur_api:liste",
        )

    def connecter(self, utilisateur):
        self.client.logout()
        self.client.credentials()

        connexion = self.client.login(
            email=utilisateur.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion)

        csrf = self.client.get(
            reverse("comptes_api:csrf"),
        )
        self.assertEqual(csrf.status_code, 200)

        self.client.credentials(
            HTTP_X_CSRFTOKEN=csrf.data["csrfToken"],
        )

    def creer_commande(self):
        ajouter_produit(
            acteur=self.compte_client,
            produit_id=self.produit.pk,
            quantite="2",
        )

        return creer_commande_depuis_panier(
            acteur=self.compte_client,
            nom_destinataire="Client API",
            telephone_contact="770000002",
        )

    def url_action(self, commande, action):
        return reverse(
            f"commandes_vendeur_api:{action}",
            kwargs={"pk": commande.pk},
        )

    def agir(self, commande, action, donnees=None):
        return self.client.post(
            self.url_action(commande, action),
            donnees if donnees is not None else {},
            format="json",
        )

    def test_liste_pagination_et_filtre_statut(self):
        attente = self.creer_commande()
        confirmee = self.creer_commande()

        confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=confirmee.pk,
        )

        liste = self.client.get(
            self.url_liste,
            {"page_size": 1},
        )

        self.assertEqual(liste.status_code, 200)
        self.assertEqual(liste.data["count"], 2)
        self.assertEqual(len(liste.data["results"]), 1)
        self.assertIsNotNone(liste.data["next"])

        filtre = self.client.get(
            self.url_liste,
            {"statut": "EN_ATTENTE"},
        )

        self.assertEqual(filtre.status_code, 200)
        self.assertEqual(filtre.data["count"], 1)
        self.assertEqual(
            str(filtre.data["results"][0]["id"]),
            str(attente.pk),
        )

        invalide = self.client.get(
            self.url_liste,
            {"statut": "STATUT_INCONNU"},
        )

        self.assertEqual(invalide.status_code, 400)

    def test_detail_avec_client_et_articles(self):
        commande = self.creer_commande()

        reponse = self.client.get(
            self.url_action(commande, "detail"),
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            reponse.data["client"]["email"],
            self.compte_client.email,
        )
        self.assertEqual(
            str(reponse.data["client"]["id"]),
            str(self.client_depot.pk),
        )
        self.assertEqual(
            reponse.data["client"]["telephone"],
            "770000002",
        )
        self.assertEqual(len(reponse.data["articles"]), 1)
        self.assertEqual(reponse.data["total"], "30000.00")
        self.assertNotIn("password", reponse.data["client"])

    def test_anonyme_et_client_non_autorises(self):
        commande = self.creer_commande()

        self.client.logout()
        self.client.credentials()

        anonyme = self.client.get(self.url_liste)

        self.assertEqual(anonyme.status_code, 403)

        self.connecter(self.compte_client)

        liste = self.client.get(self.url_liste)
        detail = self.client.get(
            self.url_action(commande, "detail"),
        )

        self.assertEqual(liste.status_code, 403)
        self.assertEqual(detail.status_code, 403)

        for action in (
                "confirmer",
                "refuser",
                "annuler",
                "preparer",
                "prete",
                "terminer",
        ):
            with self.subTest(action=action):
                reponse = self.agir(
                    commande,
                    action,
                    {"motif": "Action interdite."},
                )

                self.assertEqual(reponse.status_code, 403)

    def test_vendeur_suspendu_refuse(self):
        commande = self.creer_commande()

        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])

        liste = self.client.get(self.url_liste)
        confirmation = self.agir(commande, "confirmer")

        self.assertEqual(liste.status_code, 403)
        self.assertEqual(confirmation.status_code, 403)

    def test_actions_sans_csrf_refusees(self):
        commande = self.creer_commande()

        self.client.credentials()

        for action in (
                "confirmer",
                "refuser",
                "annuler",
                "preparer",
                "prete",
                "terminer",
        ):
            with self.subTest(action=action):
                reponse = self.agir(
                    commande,
                    action,
                    {"motif": "Motif de test."},
                )

                self.assertEqual(reponse.status_code, 403)

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_confirmation_diminue_stock(self):
        commande = self.creer_commande()

        reponse = self.agir(
            commande,
            "confirmer",
        )

        self.produit.refresh_from_db()

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["statut"], "CONFIRMEE")
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_double_confirmation_refusee(self):
        commande = self.creer_commande()

        premiere = self.agir(commande, "confirmer")
        seconde = self.agir(commande, "confirmer")

        self.assertEqual(premiere.status_code, 200)
        self.assertEqual(seconde.status_code, 400)

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_refus_exige_motif_et_ne_touche_pas_stock(self):
        commande = self.creer_commande()

        sans_motif = self.agir(
            commande,
            "refuser",
        )

        self.assertEqual(sans_motif.status_code, 400)
        self.assertIn("motif", sans_motif.data)

        refus = self.agir(
            commande,
            "refuser",
            {"motif": "  Indisponibilité temporaire.  "},
        )

        self.assertEqual(refus.status_code, 200)
        self.assertEqual(refus.data["statut"], "REFUSEE")
        self.assertEqual(
            refus.data["motif_refus_annulation"],
            "Indisponibilité temporaire.",
        )

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_annulation_confirmee_restitue_stock_une_seule_fois(self):
        commande = self.creer_commande()

        confirmation = self.agir(commande, "confirmer")
        self.assertEqual(confirmation.status_code, 200)

        sans_motif = self.agir(commande, "annuler")
        self.assertEqual(sans_motif.status_code, 400)

        annulation = self.agir(
            commande,
            "annuler",
            {"motif": "Demande du client."},
        )

        self.assertEqual(annulation.status_code, 200)
        self.assertEqual(annulation.data["statut"], "ANNULEE")

        seconde = self.agir(
            commande,
            "annuler",
            {"motif": "Deuxième demande."},
        )

        self.assertEqual(seconde.status_code, 400)

        self.produit.refresh_from_db()

        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_parcours_complet_retrait_sans_rediminuer_stock(self):
        commande = self.creer_commande()

        etapes = (
            ("confirmer", "CONFIRMEE"),
            ("preparer", "EN_PREPARATION"),
            ("prete", "PRETE"),
            ("terminer", "TERMINEE"),
        )

        for action, statut in etapes:
            with self.subTest(action=action):
                reponse = self.agir(
                    commande,
                    action,
                )

                self.assertEqual(reponse.status_code, 200)
                self.assertEqual(reponse.data["statut"], statut)

                self.produit.refresh_from_db()

                self.assertEqual(
                    self.produit.stock,
                    Decimal("8"),
                )

    def test_impossible_de_sauter_etapes(self):
        commande = self.creer_commande()

        for action in ("preparer", "prete", "terminer"):
            with self.subTest(action=action):
                reponse = self.agir(
                    commande,
                    action,
                )

                self.assertEqual(reponse.status_code, 400)

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_modification_et_suppression_directes_refusees(self):
        commande = self.creer_commande()
        url = self.url_action(commande, "detail")

        modification = self.client.patch(
            url,
            {"statut": "TERMINEE", "total": "1.00"},
            format="json",
        )

        suppression = self.client.delete(url)

        self.assertEqual(modification.status_code, 405)
        self.assertEqual(suppression.status_code, 405)

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(
            commande.total,
            Decimal("30000.00"),
        )