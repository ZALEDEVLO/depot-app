from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APITestCase

from catalogue.models import Categorie, Produit
from comptes.models import Client, Utilisateur, Vendeur


class CatalogueVendeurJWTAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-catalogue-jwt@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur catalogue JWT",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Depot catalogue JWT",
            telephone="770000021",
            adresse="Adresse depot",
            statut_compte=Vendeur.StatutCompte.ACTIF,
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation JWT",
            active=True,
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="JWT-RIZ-001",
            nom="Riz JWT",
            prix=Decimal("15000.00"),
            stock=Decimal("10.000"),
            unite_vente="sac",
            publie=False,
            archive=False,
        )

        cls.produit_archive = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="JWT-ARCHIVE-001",
            nom="Produit archive JWT",
            prix=Decimal("500.00"),
            stock=Decimal("0.000"),
            publie=False,
            archive=True,
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-catalogue-jwt@example.com",
            password=cls.mot_de_passe,
            nom="Client catalogue JWT",
            role=Utilisateur.Role.CLIENT,
        )

        cls.client_depot = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="771111121",
            adresse="Rufisque",
        )

    def setUp(self):
        from uuid import uuid4
        from unittest.mock import patch
        from django.core.cache.backends.locmem import LocMemCache
        from comptes.api.throttles import (
            ConnexionAdresseThrottle,
            ConnexionAdresseEmailThrottle,
        )

        cache_limitation = LocMemCache(
            f"tests-connexion-{uuid4().hex}",
            {},
        )

        for classe_limitation in (
            ConnexionAdresseThrottle,
            ConnexionAdresseEmailThrottle,
        ):
            remplacement_cache = patch.object(
                classe_limitation,
                "cache",
                cache_limitation,
            )
            remplacement_cache.start()
            self.addCleanup(remplacement_cache.stop)

        self.addCleanup(cache_limitation.clear)

        self.url_produits = reverse(
            "catalogue_vendeur_api:produits",
        )

        self.url_produit = reverse(
            "catalogue_vendeur_api:produit-detail",
            kwargs={"pk": self.produit.pk},
        )

        self.url_categories = reverse(
            "catalogue_vendeur_api:categories",
        )

        self.url_categorie = reverse(
            "catalogue_vendeur_api:categorie-detail",
            kwargs={"pk": self.categorie.pk},
        )

    def connecter_avec_jeton(self, utilisateur):
        reponse = self.client.post(
            "/api/comptes/mobile/connexion/",
            {
                "email": utilisateur.email,
                "mot_de_passe": self.mot_de_passe,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            200,
            reponse.data,
        )

        self.assertIn(
            "access",
            reponse.data,
        )

        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )

        self.client.credentials(
            HTTP_AUTHORIZATION=(
                f"Bearer {reponse.data['access']}"
            ),
        )

    def verifier_acces_refuse(self):
        for url in (
                self.url_produits,
                self.url_produit,
                self.url_categories,
                self.url_categorie,
        ):
            with self.subTest(url=url):
                reponse = self.client.get(url)

                self.assertEqual(
                    reponse.status_code,
                    403,
                    reponse.data,
                )

    def test_liste_et_detail_produit_avec_jwt(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        liste = self.client.get(
            self.url_produits,
            {
                "search": "JWT-RIZ-001",
                "categorie": str(self.categorie.pk),
                "page": 1,
                "page_size": 10,
            },
        )

        self.assertEqual(
            liste.status_code,
            200,
            liste.data,
        )

        self.assertEqual(
            liste.data["count"],
            1,
        )

        self.assertEqual(
            str(liste.data["results"][0]["id"]),
            str(self.produit.pk),
        )

        detail = self.client.get(
            self.url_produit,
        )

        self.assertEqual(
            detail.status_code,
            200,
            detail.data,
        )

        self.assertEqual(
            detail.data["reference"],
            "JWT-RIZ-001",
        )

        self.assertEqual(
            detail.data["categorie_nom"],
            "Alimentation JWT",
        )

        self.assertEqual(
            Decimal(str(detail.data["prix"])),
            Decimal("15000.00"),
        )

        self.assertEqual(
            Decimal(str(detail.data["stock"])),
            Decimal("10.000"),
        )

        self.assertFalse(
            detail.data["publie"],
        )

    def test_liste_et_detail_categorie_avec_jwt(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        liste = self.client.get(
            self.url_categories,
        )

        self.assertEqual(
            liste.status_code,
            200,
            liste.data,
        )

        self.assertEqual(
            liste.data["count"],
            1,
        )

        detail = self.client.get(
            self.url_categorie,
        )

        self.assertEqual(
            detail.status_code,
            200,
            detail.data,
        )

        self.assertEqual(
            detail.data["nom"],
            "Alimentation JWT",
        )

        self.assertTrue(
            detail.data["active"],
        )

    def test_archives_exclus_par_defaut_et_inclus_sur_demande(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        sans_archives = self.client.get(
            self.url_produits,
        )

        self.assertEqual(
            sans_archives.status_code,
            200,
            sans_archives.data,
        )

        self.assertEqual(
            sans_archives.data["count"],
            1,
        )

        avec_archives = self.client.get(
            self.url_produits,
            {"inclure_archives": "true"},
        )

        self.assertEqual(
            avec_archives.status_code,
            200,
            avec_archives.data,
        )

        self.assertEqual(
            avec_archives.data["count"],
            2,
        )

        identifiants = {
            str(produit["id"])
            for produit in avec_archives.data["results"]
        }

        self.assertIn(
            str(self.produit_archive.pk),
            identifiants,
        )

        url_archive = reverse(
            "catalogue_vendeur_api:produit-detail",
            kwargs={"pk": self.produit_archive.pk},
        )

        detail = self.client.get(url_archive)

        self.assertEqual(
            detail.status_code,
            200,
            detail.data,
        )

        self.assertTrue(
            detail.data["archive"],
        )

    def test_jeton_invalide_refuse(self):
        self.client.credentials(
            HTTP_AUTHORIZATION="Bearer jeton-invalide",
        )

        self.verifier_acces_refuse()

    def test_compte_client_refuse_sur_catalogue_vendeur(self):
        self.connecter_avec_jeton(
            self.compte_client,
        )

        self.verifier_acces_refuse()

    def test_vendeur_suspendu_apres_connexion_refuse(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        self.vendeur.statut_compte = (
            Vendeur.StatutCompte.SUSPENDU
        )

        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        self.verifier_acces_refuse()

    def test_vendeur_inactif_apres_connexion_refuse(self):
        self.connecter_avec_jeton(
            self.compte_vendeur,
        )

        self.compte_vendeur.is_active = False

        self.compte_vendeur.save(
            update_fields=["is_active"],
        )

        self.verifier_acces_refuse()