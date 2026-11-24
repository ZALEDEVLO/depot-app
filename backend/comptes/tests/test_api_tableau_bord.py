from datetime import timedelta
from decimal import Decimal
from uuid import UUID, uuid4

from django.conf import settings
from django.contrib.auth.models import AnonymousUser
from django.core.exceptions import PermissionDenied
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APITestCase, APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from catalogue.models import Categorie, Produit
from commandes.models import Commande
from comptes.models import Client, Utilisateur, Vendeur
from comptes.services.tableau_bord_services import consulter_tableau_bord


class TableauBordVendeurAPITests(APITestCase):
    mot_de_passe = "Tableau!9-Mangue72-Depot"

    @classmethod
    def setUpTestData(cls):
        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-tableau@example.com", password=cls.mot_de_passe,
            nom="Nom personnel du vendeur", role=Utilisateur.Role.VENDEUR,
        )
        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur, nom_depot="Depot du tableau",
            telephone="770000001", adresse="Dakar",
        )
        cls.compte_client = Utilisateur.objects.create_user(
            email="client-tableau@example.com", password=cls.mot_de_passe,
            nom="Client du tableau", role=Utilisateur.Role.CLIENT,
        )
        cls.profil_client = Client.objects.create(
            utilisateur=cls.compte_client, vendeur=cls.vendeur, telephone="770000002",
        )
        cls.administrateur = Utilisateur.objects.create_user(
            email="admin-tableau@example.com", password=cls.mot_de_passe,
            nom="Administrateur", role=Utilisateur.Role.ADMINISTRATEUR,
        )

    def setUp(self):
        self.url = reverse("tableau_bord_vendeur_api:resume")
        self.client.force_authenticate(self.compte_vendeur)

    def creer_commande(self, statut=Commande.Statut.EN_ATTENTE, **valeurs):
        donnees = {
            "vendeur": self.vendeur, "client": self.profil_client, "statut": statut,
            "nom_destinataire": "Destinataire different", "telephone_contact": "770000003",
            "sous_total": Decimal("1234.50"), "total": Decimal("1234.50"),
        }
        donnees.update(valeurs)
        return Commande.objects.create(**donnees)

    def resume(self, **parametres):
        reponse = self.client.get(self.url, parametres)
        self.assertEqual(reponse.status_code, 200, str(reponse.data))
        return reponse.data

    def creer_categorie(self, **valeurs):
        donnees = {"vendeur": self.vendeur, "nom": f"Categorie-{uuid4().hex}"}
        donnees.update(valeurs)
        return Categorie.objects.create(**donnees)

    def creer_produit(self, categorie, **valeurs):
        donnees = {
            "vendeur": self.vendeur, "categorie": categorie, "nom": "Produit test",
            "reference": uuid4().hex, "prix": Decimal("500"), "stock": Decimal("10"),
        }
        donnees.update(valeurs)
        return Produit.objects.create(**donnees)

    def test_url_publique_attendue(self):
        self.assertEqual(self.url, "/api/vendeur/tableau-de-bord/")

    def test_anonyme_refuse(self):
        self.client.force_authenticate(user=None)
        self.assertIn(self.client.get(self.url).status_code, [401, 403])

    def test_client_refuse(self):
        self.client.force_authenticate(self.compte_client)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_administrateur_refuse(self):
        self.client.force_authenticate(self.administrateur)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_vendeur_suspendu_refuse(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_vendeur_inactif_refuse_meme_si_authentification_forcee(self):
        self.compte_vendeur.is_active = False
        self.compte_vendeur.save(update_fields=["is_active"])
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_vendeur_sans_profil_refuse(self):
        compte = Utilisateur.objects.create_user(
            email="sans-profil-tableau@example.com", password=self.mot_de_passe,
            nom="Sans profil", role=Utilisateur.Role.VENDEUR,
        )
        self.client.force_authenticate(compte)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_service_verifie_lui_meme_les_droits(self):
        for acteur in [AnonymousUser(), self.compte_client, self.administrateur]:
            with self.subTest(acteur=str(acteur)):
                with self.assertRaises(PermissionDenied):
                    consulter_tableau_bord(acteur=acteur)

    def test_authentification_mobile_par_jeton_sans_session(self):
        api = APIClient(enforce_csrf_checks=True)
        jeton = RefreshToken.for_user(self.compte_vendeur)
        api.credentials(HTTP_AUTHORIZATION=f"Bearer {jeton.access_token}")
        reponse = api.get(self.url)
        self.assertEqual(reponse.status_code, 200, str(reponse.data))
        self.assertNotIn(settings.SESSION_COOKIE_NAME, api.cookies)

    def test_authentification_web_par_session(self):
        api = APIClient(enforce_csrf_checks=True)
        api.force_login(self.compte_vendeur)
        reponse = api.get(self.url)
        self.assertEqual(reponse.status_code, 200, str(reponse.data))
        self.assertEqual(reponse.data["nombre_clients"], 1)

    def test_jeton_invalide_refuse(self):
        api = APIClient()
        api.credentials(HTTP_AUTHORIZATION="Bearer jeton-invalide")
        self.assertIn(api.get(self.url).status_code, [401, 403])

    def test_structure_et_compteurs_a_zero_sans_donnees(self):
        self.profil_client.delete()
        self.assertEqual(dict(self.resume()), {
            "nombre_clients": 0, "nombre_categories": 0, "nombre_produits": 0,
            "nombre_commandes_en_attente": 0, "nombre_commandes_traitees": 0,
            "commandes_a_traiter": [],
        })

    def test_clients_inactifs_enregistres_restent_comptes(self):
        self.compte_client.is_active = False
        self.compte_client.save(update_fields=["is_active"])
        self.assertEqual(self.resume()["nombre_clients"], 1)

    def test_categories_actives_et_inactives_comptees(self):
        self.creer_categorie(active=True)
        self.creer_categorie(active=False)
        self.assertEqual(self.resume()["nombre_categories"], 2)

    def test_produits_publies_et_masques_comptes_archives_exclus(self):
        categorie = self.creer_categorie()
        self.creer_produit(categorie, publie=True)
        self.creer_produit(categorie, publie=False)
        self.creer_produit(categorie, publie=False, archive=True)
        self.assertEqual(self.resume()["nombre_produits"], 2)

    def test_compteurs_commandes_exacts_sans_autres_statuts(self):
        for statut in Commande.Statut.values:
            self.creer_commande(statut=statut)
        self.creer_commande(statut=Commande.Statut.EN_ATTENTE)
        self.creer_commande(statut=Commande.Statut.CONFIRMEE)
        donnees = self.resume()
        self.assertEqual(donnees["nombre_commandes_en_attente"], 2)
        self.assertEqual(donnees["nombre_commandes_traitees"], 2)
        self.assertEqual(len(donnees["commandes_a_traiter"]), 2)

    def test_traitees_ne_compte_ni_preparation_ni_terminees_ni_refusees_ni_annulees(self):
        for statut in [Commande.Statut.EN_PREPARATION, Commande.Statut.PRETE,
                       Commande.Statut.EXPEDIEE, Commande.Statut.TERMINEE,
                       Commande.Statut.REFUSEE, Commande.Statut.ANNULEE]:
            self.creer_commande(statut=statut)
        self.assertEqual(self.resume()["nombre_commandes_traitees"], 0)

    def test_cinq_plus_anciennes_commandes_en_attente_uniquement(self):
        origine = timezone.now() - timedelta(days=3)
        commandes = [self.creer_commande(date_commande=origine + timedelta(hours=i)) for i in range(8)]
        self.creer_commande(statut=Commande.Statut.CONFIRMEE, date_commande=origine - timedelta(days=1))
        donnees = self.resume()
        self.assertEqual(donnees["nombre_commandes_en_attente"], 8)
        self.assertEqual([ligne["id"] for ligne in donnees["commandes_a_traiter"]], [str(c.pk) for c in commandes[:5]])

    def test_ordre_stable_quand_les_dates_sont_identiques(self):
        instant = timezone.now()
        for i in [7, 2, 6, 1, 5, 3, 4]:
            self.creer_commande(id=UUID(int=i), date_commande=instant)
        lignes = self.resume()["commandes_a_traiter"]
        self.assertEqual([ligne["id"] for ligne in lignes], [str(UUID(int=i)) for i in range(1, 6)])

    def test_lignes_limitees_aux_champs_utiles_et_nom_du_client(self):
        commande = self.creer_commande()
        ligne = self.resume()["commandes_a_traiter"][0]
        self.assertEqual(set(ligne), {"id", "numero_commande", "nom_client", "date_commande", "total"})
        self.assertEqual(ligne["id"], str(commande.pk))
        self.assertEqual(ligne["nom_client"], self.compte_client.nom)
        self.assertEqual(ligne["total"], "1234.50")

    def test_compteurs_globaux_non_limites_par_pagination_ou_recherche(self):
        categorie = self.creer_categorie()
        for _ in range(26):
            self.creer_produit(categorie)
            self.creer_commande()
        donnees = self.resume(page=2, page_size=1, search="introuvable", statut="CONFIRMEE", vendeur_id=str(uuid4()))
        self.assertEqual(donnees["nombre_produits"], 26)
        self.assertEqual(donnees["nombre_commandes_en_attente"], 26)
        self.assertEqual(len(donnees["commandes_a_traiter"]), 5)

    def test_nouvelles_donnees_visibles_sans_cache_applicatif(self):
        self.assertEqual(self.resume()["nombre_commandes_en_attente"], 0)
        self.creer_commande()
        self.assertEqual(self.resume()["nombre_commandes_en_attente"], 1)

    def test_reponse_privee_non_stockable(self):
        reponse = self.client.get(self.url)
        self.assertIn("no-store", reponse.headers.get("Cache-Control", ""))
        self.assertIn("private", reponse.headers.get("Cache-Control", ""))

    def test_methodes_ecriture_refusees_sans_modification(self):
        for methode in ["post", "patch", "put", "delete"]:
            with self.subTest(methode=methode):
                reponse = getattr(self.client, methode)(self.url, {}, format="json")
                self.assertEqual(reponse.status_code, 405)
        self.assertEqual(Commande.objects.count(), 0)
        self.assertEqual(Client.objects.count(), 1)

    def test_consultation_ne_modifie_ni_stock_ni_statut(self):
        categorie = self.creer_categorie()
        produit = self.creer_produit(categorie)
        commande = self.creer_commande()
        self.resume()
        produit.refresh_from_db()
        commande.refresh_from_db()
        self.assertEqual(produit.stock, Decimal("10"))
        self.assertEqual(commande.statut, Commande.Statut.EN_ATTENTE)

    def test_nombre_requetes_borne_sans_chargement_des_articles(self):
        for _ in range(8):
            self.creer_commande()
        with self.assertNumQueries(6):
            reponse = self.client.get(self.url)
            self.assertEqual(reponse.status_code, 200)
            self.assertEqual(len(reponse.data["commandes_a_traiter"]), 5)
