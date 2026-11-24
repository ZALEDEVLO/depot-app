from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, Produit
from comptes.models import Client, Utilisateur, Vendeur
from paniers.models import LignePanier
from paniers.services.panier_services import ajouter_produit


class PanierAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-panier-api@example.com",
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
            email="client-panier-api@example.com",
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
            email="autre-client-panier-api@example.com",
            password=cls.mot_de_passe,
            nom="Autre Client API",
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
            reference="PANIER-API-001",
            nom="Produit par lot",
            prix=Decimal("1000.00"),
            stock=Decimal("20"),
            quantite_minimale=Decimal("3"),
            pas_quantite=Decimal("2"),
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

        self.url_panier = reverse(
            "paniers_api:mon-panier",
        )
        self.url_ajout = reverse(
            "paniers_api:ajouter-ligne",
        )

        self.activer_csrf()

    def activer_csrf(self):
        reponse = self.client.get(
            reverse("comptes_api:csrf"),
        )
        self.assertEqual(reponse.status_code, 200)

        self.client.credentials(
            HTTP_X_CSRFTOKEN=reponse.data["csrfToken"],
        )

    def url_ligne(self, ligne_id):
        return reverse(
            "paniers_api:ligne",
            kwargs={"ligne_id": ligne_id},
        )

    def ajouter(self, quantite="3", **modifications):
        donnees = {
            "produit_id": str(self.produit.pk),
            "quantite": quantite,
        }
        donnees.update(modifications)

        return self.client.post(
            self.url_ajout,
            donnees,
            format="json",
        )

    def test_consulter_panier_vide(self):
        reponse = self.client.get(self.url_panier)

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["nombre_lignes"], 0)
        self.assertEqual(reponse.data["articles"], [])
        self.assertEqual(reponse.data["total"], "0.00")
        self.assertFalse(reponse.data["peut_commander"])

    def test_ajouter_produit_retourne_panier_sans_diminuer_stock(self):
        reponse = self.ajouter()

        self.produit.refresh_from_db()

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["nombre_lignes"], 1)
        self.assertEqual(
            reponse.data["articles"][0]["quantite"],
            "3.000",
        )
        self.assertEqual(reponse.data["total"], "3000.00")
        self.assertTrue(reponse.data["peut_commander"])
        self.assertEqual(self.produit.stock, Decimal("20"))

    def test_ajout_existant_augmente_quantite(self):
        premiere = self.ajouter()
        self.assertEqual(premiere.status_code, 200)

        seconde = self.ajouter(quantite="2")

        self.assertEqual(seconde.status_code, 200)
        self.assertEqual(seconde.data["nombre_lignes"], 1)
        self.assertEqual(
            seconde.data["articles"][0]["quantite"],
            "5.000",
        )
        self.assertEqual(LignePanier.objects.count(), 1)

    def test_modifier_quantite(self):
        ajout = self.ajouter()
        self.assertEqual(ajout.status_code, 200)

        ligne_id = ajout.data["articles"][0]["ligne_id"]

        reponse = self.client.patch(
            self.url_ligne(ligne_id),
            {"quantite": "7"},
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            reponse.data["articles"][0]["quantite"],
            "7.000",
        )
        self.assertEqual(reponse.data["total"], "7000.00")

    def test_retirer_ligne(self):
        ajout = self.ajouter()
        self.assertEqual(ajout.status_code, 200)

        ligne_id = ajout.data["articles"][0]["ligne_id"]

        reponse = self.client.delete(
            self.url_ligne(ligne_id),
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["nombre_lignes"], 0)
        self.assertEqual(LignePanier.objects.count(), 0)

    def test_vider_panier(self):
        ajout = self.ajouter()
        self.assertEqual(ajout.status_code, 200)

        reponse = self.client.delete(
            self.url_panier,
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["articles"], [])
        self.assertEqual(reponse.data["total"], "0.00")

    def test_quantites_invalides_retournent_400(self):
        for quantite in ("0", "-1", "abc", "3.0001", "0.25", "0.75", "1.5", "2.5"):
            with self.subTest(quantite=quantite):
                reponse = self.ajouter(
                    quantite=quantite,
                )

                self.assertEqual(reponse.status_code, 400)
                self.assertIn("quantite", reponse.data)

        self.assertEqual(LignePanier.objects.count(), 0)

    def test_stock_insuffisant_retourne_400(self):
        reponse = self.ajouter(
            quantite="21",
        )

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("quantite", reponse.data)
        self.assertEqual(LignePanier.objects.count(), 0)

    def test_produit_masque_retourne_400(self):
        self.produit.publie = False
        self.produit.save(update_fields=["publie"])

        reponse = self.ajouter()

        self.assertEqual(reponse.status_code, 400)
        self.assertIn("produit", reponse.data)
        self.assertEqual(LignePanier.objects.count(), 0)

    def test_isolation_entre_clients(self):
        ligne = ajouter_produit(
            acteur=self.autre_compte,
            produit_id=self.produit.pk,
            quantite="3",
        )

        consultation = self.client.get(
            self.url_panier,
        )

        self.assertEqual(consultation.status_code, 200)
        self.assertEqual(consultation.data["nombre_lignes"], 0)

        modification = self.client.patch(
            self.url_ligne(ligne.pk),
            {"quantite": "5"},
            format="json",
        )

        suppression = self.client.delete(
            self.url_ligne(ligne.pk),
        )

        vidage = self.client.delete(
            self.url_panier,
        )

        self.assertEqual(modification.status_code, 404)
        self.assertEqual(suppression.status_code, 404)
        self.assertEqual(vidage.status_code, 200)

        ligne.refresh_from_db()

        self.assertEqual(ligne.quantite, Decimal("3"))

    def test_acces_anonyme_et_vendeur_refuses(self):
        self.client.logout()

        anonyme = self.client.get(
            self.url_panier,
        )
        self.assertEqual(anonyme.status_code, 403)

        self.client.login(
            email=self.compte_vendeur.email,
            password=self.mot_de_passe,
        )

        vendeur = self.client.get(
            self.url_panier,
        )
        self.assertEqual(vendeur.status_code, 403)

    def test_ecritures_sans_csrf_refusees(self):
        ligne = ajouter_produit(
            acteur=self.compte_client,
            produit_id=self.produit.pk,
            quantite="3",
        )

        self.client.credentials()

        ajout = self.ajouter(quantite="2")

        modification = self.client.patch(
            self.url_ligne(ligne.pk),
            {"quantite": "5"},
            format="json",
        )

        suppression = self.client.delete(
            self.url_ligne(ligne.pk),
        )

        vidage = self.client.delete(
            self.url_panier,
        )

        for reponse in (
                ajout,
                modification,
                suppression,
                vidage,
        ):
            self.assertEqual(reponse.status_code, 403)

        ligne.refresh_from_db()

        self.assertEqual(ligne.quantite, Decimal("3"))