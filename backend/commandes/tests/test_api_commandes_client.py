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
from paniers.models import LignePanier
from paniers.services.panier_services import ajouter_produit


class CommandeClientAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-commandes-api@example.com",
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
            email="client-commandes-api@example.com",
            password=cls.mot_de_passe,
            nom="Client API",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
        )

        cls.autre_compte = Utilisateur.objects.create_user(
            email="autre-commandes-api@example.com",
            password=cls.mot_de_passe,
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
            reference="COMMANDE-API-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10"),
            publie=True,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        connexion = self.client.login(
            email=self.compte_client.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion)

        self.url_commandes = reverse(
            "commandes_api:mes-commandes",
        )

        csrf = self.client.get(
            reverse("comptes_api:csrf"),
        )
        self.assertEqual(csrf.status_code, 200)

        self.client.credentials(
            HTTP_X_CSRFTOKEN=csrf.data["csrfToken"],
        )

    def url_detail(self, commande):
        return reverse(
            "commandes_api:detail",
            kwargs={"pk": commande.pk},
        )

    def url_annuler(self, commande):
        return reverse(
            "commandes_api:annuler",
            kwargs={"pk": commande.pk},
        )

    def remplir_panier(self, acteur=None):
        return ajouter_produit(
            acteur=acteur or self.compte_client,
            produit_id=self.produit.pk,
            quantite="2",
        )

    def creer_par_service(self, acteur=None):
        acteur = acteur or self.compte_client

        self.remplir_panier(acteur=acteur)

        return creer_commande_depuis_panier(
            acteur=acteur,
            nom_destinataire="Destinataire Test",
            telephone_contact="770000002",
        )

    def creer_par_api(self, **modifications):
        donnees = {
            "nom_destinataire": "Client API",
            "telephone_contact": "770000002",
            "commentaire_client": "Retrait demain.",
        }

        donnees.update(modifications)

        return self.client.post(
            self.url_commandes,
            donnees,
            format="json",
        )

    def test_creer_commande_depuis_panier(self):
        self.remplir_panier()

        reponse = self.creer_par_api()

        self.produit.refresh_from_db()

        self.assertEqual(reponse.status_code, 201)
        self.assertEqual(reponse.data["statut"], "EN_ATTENTE")
        self.assertEqual(
            reponse.data["mode_reception"],
            "RETRAIT_DEPOT",
        )
        self.assertEqual(reponse.data["total"], "30000.00")
        self.assertEqual(len(reponse.data["articles"]), 1)
        self.assertEqual(
            reponse.data["articles"][0]["prix_unitaire"],
            "15000.00",
        )
        self.assertEqual(LignePanier.objects.count(), 0)
        self.assertEqual(self.produit.stock, Decimal("10"))

        commande = Commande.objects.get()

        self.assertEqual(
            commande.client_id,
            self.client_depot.pk,
        )

    def test_panier_vide_retourne_400(self):
        reponse = self.creer_par_api()

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("panier", reponse.data)
        self.assertEqual(Commande.objects.count(), 0)

    def test_coordonnees_invalides_conservent_panier(self):
        self.remplir_panier()

        reponse = self.creer_par_api(
            telephone_contact="   ",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("telephone_contact", reponse.data)
        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(LignePanier.objects.count(), 1)

    def test_liste_limitee_a_ses_commandes_et_paginee(self):
        premiere = self.creer_par_service()
        deuxieme = self.creer_par_service()
        autre = self.creer_par_service(
            acteur=self.autre_compte,
        )

        reponse = self.client.get(
            self.url_commandes,
            {"page_size": 1},
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["count"], 2)
        self.assertEqual(len(reponse.data["results"]), 1)
        self.assertIsNotNone(reponse.data["next"])

        seconde_page = self.client.get(
            self.url_commandes,
            {"page_size": 1, "page": 2},
        )

        self.assertEqual(seconde_page.status_code, 200)

        ids = {
            str(reponse.data["results"][0]["id"]),
            str(seconde_page.data["results"][0]["id"]),
        }

        self.assertEqual(
            ids,
            {str(premiere.pk), str(deuxieme.pk)},
        )
        self.assertNotIn(str(autre.pk), ids)

    def test_detail_conserve_prix_historique(self):
        commande = self.creer_par_service()

        self.produit.prix = Decimal("18000.00")
        self.produit.nom = "Nouveau nom"
        self.produit.save(update_fields=["prix", "nom"])

        reponse = self.client.get(
            self.url_detail(commande),
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            reponse.data["articles"][0]["nom_produit"],
            "Sac de riz",
        )
        self.assertEqual(
            reponse.data["articles"][0]["prix_unitaire"],
            "15000.00",
        )
        self.assertEqual(reponse.data["total"], "30000.00")

    def test_autre_client_ne_peut_consulter_ni_annuler_commande(self):
        commande = self.creer_par_service(
            acteur=self.autre_compte,
        )

        detail = self.client.get(
            self.url_detail(commande),
        )

        annulation = self.client.post(
            self.url_annuler(commande),
            {},
            format="json",
        )

        self.assertEqual(detail.status_code, 404)
        self.assertEqual(annulation.status_code, 404)

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )

    def test_annuler_sa_commande_en_attente(self):
        commande = self.creer_par_service()

        reponse = self.client.post(
            self.url_annuler(commande),
            {"motif": "  Changement de programme.  "},
            format="json",
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["statut"], "ANNULEE")
        self.assertEqual(
            commande.motif_refus_annulation,
            "Changement de programme.",
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_annuler_commande_confirmee_refuse(self):
        commande = self.creer_par_service()

        confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=commande.pk,
        )

        reponse = self.client.post(
            self.url_annuler(commande),
            {},
            format="json",
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(reponse.status_code, 400)
        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_ecritures_sans_csrf_refusees(self):
        commande = self.creer_par_service()
        self.remplir_panier()

        self.client.credentials()

        creation = self.creer_par_api()

        annulation = self.client.post(
            self.url_annuler(commande),
            {},
            format="json",
        )

        self.assertEqual(creation.status_code, 403)
        self.assertEqual(annulation.status_code, 403)
        self.assertEqual(Commande.objects.count(), 1)
        self.assertEqual(LignePanier.objects.count(), 1)

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )

    def test_acces_anonyme_et_vendeur_refuses(self):
        commande = self.creer_par_service()

        self.client.logout()

        for url in (
                self.url_commandes,
                self.url_detail(commande),
        ):
            with self.subTest(url=url, role="anonyme"):
                reponse = self.client.get(url)
                self.assertEqual(reponse.status_code, 403)

        self.client.login(
            email=self.compte_vendeur.email,
            password=self.mot_de_passe,
        )

        for url in (
                self.url_commandes,
                self.url_detail(commande),
        ):
            with self.subTest(url=url, role="vendeur"):
                reponse = self.client.get(url)
                self.assertEqual(reponse.status_code, 403)

    def test_prix_statut_et_client_envoyes_ne_sont_pas_utilises(self):
        self.remplir_panier()

        reponse = self.creer_par_api(
            statut="CONFIRMEE",
            total="1.00",
            frais_livraison="999.00",
            client_id=str(self.autre_client.pk),
            mode_reception="LIVRAISON",
        )

        self.assertEqual(reponse.status_code, 201)

        commande = Commande.objects.get()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )
        self.assertEqual(commande.total, Decimal("30000.00"))
        self.assertEqual(commande.frais_livraison, Decimal("0"))
        self.assertEqual(
            commande.client_id,
            self.client_depot.pk,
        )
        self.assertEqual(
            commande.mode_reception,
            Commande.ModeReception.RETRAIT_DEPOT,
        )

    def test_modification_et_suppression_directes_refusees(self):
        commande = self.creer_par_service()

        modification = self.client.patch(
            self.url_detail(commande),
            {"statut": "TERMINEE"},
            format="json",
        )

        suppression = self.client.delete(
            self.url_detail(commande),
        )

        self.assertEqual(modification.status_code, 405)
        self.assertEqual(suppression.status_code, 405)

        commande.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )