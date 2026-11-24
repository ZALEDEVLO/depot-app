from decimal import Decimal

from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from catalogue.models import Categorie, Produit
from commandes.models import Commande
from commandes.services.commande_services import confirmer_commande
from comptes.models import Client, Utilisateur, Vendeur
from paniers.models import LignePanier


class ParcoursAchatMobileAPITests(APITestCase):
    mot_de_passe = "Achat!9-Mangue#72-Kilo"

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-parcours-mobile@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur Parcours Mobile",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Parcours Mobile",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-parcours-mobile@example.com",
            password=cls.mot_de_passe,
            nom="Client Parcours Mobile",
            role=Utilisateur.Role.CLIENT,
        )

        cls.profil_client = Client.objects.create(
            utilisateur=cls.compte_client,
            vendeur=cls.vendeur,
            telephone="770000002",
        )

        cls.autre_compte = Utilisateur.objects.create_user(
            email="autre-parcours-mobile@example.com",
            password=cls.mot_de_passe,
            nom="Autre Client Mobile",
            role=Utilisateur.Role.CLIENT,
        )

        cls.autre_profil = Client.objects.create(
            utilisateur=cls.autre_compte,
            vendeur=cls.vendeur,
            telephone="770000003",
        )

        cls.categorie = Categorie.objects.create(
            vendeur=cls.vendeur,
            nom="Alimentation mobile",
        )

        cls.produit = Produit.objects.create(
            vendeur=cls.vendeur,
            categorie=cls.categorie,
            reference="PARCOURS-MOBILE-001",
            nom="Sac de riz",
            prix=Decimal("15000.00"),
            stock=Decimal("10"),
            quantite_minimale=Decimal("1"),
            pas_quantite=Decimal("1"),
            publie=True,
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

        self.url_panier = reverse(
            "paniers_api:mon-panier",
        )
        self.url_ajout = reverse(
            "paniers_api:ajouter-ligne",
        )
        self.url_commandes = reverse(
            "commandes_api:mes-commandes",
        )

        self.client = self.connecter_mobile(
            self.compte_client,
        )

    def connecter_mobile(self, utilisateur):
        client_api = APIClient(
            enforce_csrf_checks=True,
        )

        reponse = client_api.post(
            reverse("comptes_api:mobile_connexion"),
            {
                "email": utilisateur.email,
                "mot_de_passe": self.mot_de_passe,
            },
            format="json",
        )

        self.assertEqual(
            reponse.status_code,
            200,
            msg=str(reponse.data),
        )

        client_api.credentials(
            HTTP_AUTHORIZATION=(
                f"Bearer {reponse.data['access']}"
            ),
        )

        self.assertNotIn(
            "_auth_user_id",
            client_api.session,
        )

        return client_api

    def url_ligne(self, ligne_id):
        return reverse(
            "paniers_api:ligne",
            kwargs={"ligne_id": ligne_id},
        )

    def url_detail(self, commande_id):
        return reverse(
            "commandes_api:detail",
            kwargs={"pk": commande_id},
        )

    def url_annuler(self, commande_id):
        return reverse(
            "commandes_api:annuler",
            kwargs={"pk": commande_id},
        )

    def ajouter(self, quantite="2", client_api=None):
        if client_api is None:
            client_api = self.client

        return client_api.post(
            self.url_ajout,
            {
                "produit_id": str(self.produit.pk),
                "quantite": quantite,
            },
            format="json",
        )

    def ajouter_valide(self, quantite="2", client_api=None):
        reponse = self.ajouter(
            quantite=quantite,
            client_api=client_api,
        )

        self.assertEqual(
            reponse.status_code,
            200,
            msg=str(reponse.data),
        )

        return reponse

    def commander(self, client_api=None, **modifications):
        if client_api is None:
            client_api = self.client

        donnees = {
            "nom_destinataire": "Client Parcours Mobile",
            "telephone_contact": "770000002",
            "commentaire_client": "Retrait au dépôt.",
        }
        donnees.update(modifications)

        return client_api.post(
            self.url_commandes,
            donnees,
            format="json",
        )

    def commander_valide(self, client_api=None, **modifications):
        reponse = self.commander(
            client_api=client_api,
            **modifications,
        )

        self.assertEqual(
            reponse.status_code,
            201,
            msg=str(reponse.data),
        )

        return reponse

    def test_parcours_complet_jusqua_annulation(self):
        consultation = self.client.get(
            reverse(
                "catalogue_api:produit-detail",
                kwargs={"pk": self.produit.pk},
            ),
        )
        self.assertEqual(consultation.status_code, 200)
        self.assertEqual(
            str(consultation.data["id"]),
            str(self.produit.pk),
        )

        ajout = self.ajouter_valide()
        ligne_id = ajout.data["articles"][0]["ligne_id"]

        modification = self.client.patch(
            self.url_ligne(ligne_id),
            {"quantite": "3"},
            format="json",
        )
        self.assertEqual(modification.status_code, 200)
        self.assertEqual(
            modification.data["articles"][0]["quantite"],
            "3.000",
        )
        self.assertEqual(
            modification.data["total"],
            "45000.00",
        )

        self.produit.refresh_from_db()
        self.assertEqual(self.produit.stock, Decimal("10"))

        creation = self.commander_valide()
        commande_id = creation.data["id"]

        self.assertEqual(creation.data["statut"], "EN_ATTENTE")
        self.assertEqual(
            creation.data["mode_reception"],
            "RETRAIT_DEPOT",
        )
        self.assertEqual(creation.data["total"], "45000.00")
        self.assertEqual(
            creation.data["articles"][0]["quantite"],
            "3.000",
        )
        self.assertEqual(LignePanier.objects.count(), 0)

        commande = Commande.objects.get(pk=commande_id)
        self.assertEqual(
            commande.client_id,
            self.profil_client.pk,
        )

        panier = self.client.get(self.url_panier)
        self.assertEqual(panier.status_code, 200)
        self.assertEqual(panier.data["articles"], [])
        self.assertEqual(panier.data["total"], "0.00")

        liste = self.client.get(self.url_commandes)
        self.assertEqual(liste.status_code, 200)
        self.assertEqual(liste.data["count"], 1)
        self.assertEqual(
            str(liste.data["results"][0]["id"]),
            str(commande_id),
        )

        detail = self.client.get(
            self.url_detail(commande_id),
        )
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data["total"], "45000.00")

        annulation = self.client.post(
            self.url_annuler(commande_id),
            {"motif": "  Changement de programme.  "},
            format="json",
        )
        self.assertEqual(annulation.status_code, 200)
        self.assertEqual(
            annulation.data["statut"],
            "ANNULEE",
        )

        commande.refresh_from_db()
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.ANNULEE,
        )
        self.assertEqual(
            commande.motif_refus_annulation,
            "Changement de programme.",
        )
        self.assertEqual(self.produit.stock, Decimal("10"))
        self.assertNotIn(
            "_auth_user_id",
            self.client.session,
        )

    def test_retirer_ligne_puis_commander_panier_vide_refuse(self):
        ajout = self.ajouter_valide()
        ligne_id = ajout.data["articles"][0]["ligne_id"]

        suppression = self.client.delete(
            self.url_ligne(ligne_id),
        )
        self.assertEqual(suppression.status_code, 200)
        self.assertEqual(
            suppression.data["nombre_lignes"],
            0,
        )

        creation = self.commander()

        self.assertEqual(creation.status_code, 400)
        self.assertIn("panier", creation.data)
        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(LignePanier.objects.count(), 0)

    def test_quantites_invalides_ne_modifient_pas_panier(self):
        ajout = self.ajouter_valide()
        ligne_id = ajout.data["articles"][0]["ligne_id"]

        for quantite in ("0", "-1", "abc", "1.0001", "1.5"):
            with self.subTest(quantite=quantite):
                reponse = self.client.patch(
                    self.url_ligne(ligne_id),
                    {"quantite": quantite},
                    format="json",
                )

                self.assertEqual(reponse.status_code, 400)
                self.assertIn("quantite", reponse.data)

                ligne = LignePanier.objects.get(
                    pk=ligne_id,
                )
                self.assertEqual(
                    ligne.quantite,
                    Decimal("2"),
                )

        self.assertEqual(Commande.objects.count(), 0)

    def test_stock_devenu_insuffisant_empeche_commande(self):
        self.ajouter_valide(quantite="3")

        self.produit.stock = Decimal("1")
        self.produit.save(update_fields=["stock"])

        creation = self.commander()

        self.assertEqual(creation.status_code, 400)
        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(LignePanier.objects.count(), 1)
        self.assertEqual(
            LignePanier.objects.get().quantite,
            Decimal("3"),
        )

        self.produit.refresh_from_db()
        self.assertEqual(self.produit.stock, Decimal("1"))

    def test_isolation_paniers_et_commandes_entre_mobiles(self):
        autre_mobile = self.connecter_mobile(
            self.autre_compte,
        )

        ajout = self.ajouter_valide(
            client_api=autre_mobile,
        )
        ligne_id = ajout.data["articles"][0]["ligne_id"]

        panier = self.client.get(self.url_panier)
        self.assertEqual(panier.status_code, 200)
        self.assertEqual(panier.data["nombre_lignes"], 0)

        modification = self.client.patch(
            self.url_ligne(ligne_id),
            {"quantite": "3"},
            format="json",
        )
        suppression = self.client.delete(
            self.url_ligne(ligne_id),
        )

        self.assertEqual(modification.status_code, 404)
        self.assertEqual(suppression.status_code, 404)
        self.assertEqual(
            LignePanier.objects.get(pk=ligne_id).quantite,
            Decimal("2"),
        )

        creation = self.commander_valide(
            client_api=autre_mobile,
        )
        commande_id = creation.data["id"]

        liste = self.client.get(self.url_commandes)
        self.assertEqual(liste.status_code, 200)
        self.assertEqual(liste.data["count"], 0)

        detail = self.client.get(
            self.url_detail(commande_id),
        )
        annulation = self.client.post(
            self.url_annuler(commande_id),
            {},
            format="json",
        )

        self.assertEqual(detail.status_code, 404)
        self.assertEqual(annulation.status_code, 404)

        commande = Commande.objects.get(pk=commande_id)
        self.assertEqual(
            commande.client_id,
            self.autre_profil.pk,
        )
        self.assertEqual(
            commande.statut,
            Commande.Statut.EN_ATTENTE,
        )

    def test_commande_conserve_prix_et_nom_historiques(self):
        self.ajouter_valide()
        creation = self.commander_valide()

        self.produit.prix = Decimal("18000.00")
        self.produit.nom = "Nouveau nom du produit"
        self.produit.save(
            update_fields=["prix", "nom"],
        )

        detail = self.client.get(
            self.url_detail(creation.data["id"]),
        )

        self.assertEqual(detail.status_code, 200)
        self.assertEqual(
            detail.data["articles"][0]["nom_produit"],
            "Sac de riz",
        )
        self.assertEqual(
            detail.data["articles"][0]["prix_unitaire"],
            "15000.00",
        )
        self.assertEqual(detail.data["total"], "30000.00")

    def test_client_ne_peut_annuler_commande_confirmee(self):
        self.ajouter_valide()
        creation = self.commander_valide()

        commande_id = creation.data["id"]

        confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=commande_id,
        )

        reponse = self.client.post(
            self.url_annuler(commande_id),
            {"motif": "Demande depuis le mobile."},
            format="json",
        )

        self.assertEqual(reponse.status_code, 400)

        commande = Commande.objects.get(pk=commande_id)
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(self.produit.stock, Decimal("8"))

    def test_champs_sensibles_envoyes_ne_modifient_pas_commande(self):
        self.ajouter_valide()

        creation = self.commander_valide(
            client_id=str(self.autre_profil.pk),
            vendeur_id="00000000-0000-0000-0000-000000000000",
            statut="CONFIRMEE",
            total="1.00",
            sous_total="1.00",
            frais_livraison="999.00",
            mode_reception="LIVRAISON",
        )

        commande = Commande.objects.get(
            pk=creation.data["id"],
        )
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.client_id,
            self.profil_client.pk,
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
            commande.sous_total,
            Decimal("30000.00"),
        )
        self.assertEqual(
            commande.total,
            Decimal("30000.00"),
        )
        self.assertEqual(
            commande.frais_livraison,
            Decimal("0"),
        )
        self.assertEqual(self.produit.stock, Decimal("10"))

    def test_commande_demi_unite_et_decompte_stock(self):
        ajout = self.ajouter_valide(quantite="0.5")

        self.assertEqual(
            ajout.data["articles"][0]["quantite"],
            "0.500",
        )
        self.assertEqual(
            ajout.data["total"],
            "7500.00",
        )
        self.assertTrue(ajout.data["peut_commander"])

        self.produit.refresh_from_db()
        self.assertEqual(
            self.produit.stock,
            Decimal("10"),
        )

        creation = self.commander_valide()
        commande_id = creation.data["id"]

        self.assertEqual(
            creation.data["articles"][0]["quantite"],
            "0.500",
        )
        self.assertEqual(
            creation.data["total"],
            "7500.00",
        )
        self.assertEqual(
            creation.data["statut"],
            "EN_ATTENTE",
        )
        self.assertEqual(
            LignePanier.objects.count(),
            0,
        )

        self.produit.refresh_from_db()
        self.assertEqual(
            self.produit.stock,
            Decimal("10"),
        )

        confirmer_commande(
            acteur=self.compte_vendeur,
            commande_id=commande_id,
        )

        commande = Commande.objects.get(
            pk=commande_id,
        )
        self.produit.refresh_from_db()

        self.assertEqual(
            commande.statut,
            Commande.Statut.CONFIRMEE,
        )
        self.assertEqual(
            self.produit.stock,
            Decimal("9.500"),
        )
        self.assertEqual(
            commande.total,
            Decimal("7500.00"),
        )
        self.assertEqual(
            commande.articles.get().quantite,
            Decimal("0.500"),
        )