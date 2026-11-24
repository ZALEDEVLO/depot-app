from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken
from comptes.models import Client, Utilisateur, Vendeur


class IdentiteDepotClientAPITests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.vendeur_user = Utilisateur.objects.create_user(email="identite-vendeur@example.com", password="Depot!9-Identite72", nom="Nom personnel vendeur", role=Utilisateur.Role.VENDEUR)
        cls.vendeur = Vendeur.objects.create(utilisateur=cls.vendeur_user, nom_depot="NAFORE DIAMA BUSINESS", telephone="770000001", adresse="Marché Castors")
        cls.client_user = Utilisateur.objects.create_user(email="identite-client@example.com", password="Depot!9-Identite72", nom="Nom personnel client", role=Utilisateur.Role.CLIENT)
        cls.profil_client = Client.objects.create(utilisateur=cls.client_user, vendeur=cls.vendeur, telephone="779999999", adresse="Adresse du client")

    def setUp(self):
        self.url = reverse("comptes_api:identite-depot-client")
        self.client.force_authenticate(self.client_user)

    def test_coordonnees_du_depot_et_non_du_client(self):
        reponse = self.client.get(self.url)
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data, {"id": str(self.client_user.pk), "role": "CLIENT", "depot": {"nom_depot": "NAFORE DIAMA BUSINESS", "telephone": "770000001", "adresse": "Marché Castors"}})

    def test_ne_divulgue_aucune_identite_personnelle_du_vendeur(self):
        donnees = self.client.get(self.url).data
        self.assertEqual(set(donnees["depot"]), {"nom_depot", "telephone", "adresse"})
        self.assertNotIn(self.vendeur_user.email, str(donnees))
        self.assertNotIn(self.vendeur_user.nom, str(donnees))

    def test_anonyme_refuse(self):
        self.client.force_authenticate(user=None)
        self.assertIn(self.client.get(self.url).status_code, (401, 403))

    def test_vendeur_refuse_sur_endpoint_client(self):
        self.client.force_authenticate(self.vendeur_user)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_client_sans_profil_refuse(self):
        autre = Utilisateur.objects.create_user(email="sans-profil@example.com", password="Depot!9-Identite72", nom="Sans profil", role=Utilisateur.Role.CLIENT)
        self.client.force_authenticate(autre)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_client_inactif_refuse(self):
        self.client_user.is_active = False
        self.client_user.save(update_fields=["is_active"])
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_depot_suspendu_refuse(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(update_fields=["statut_compte"])
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_compte_vendeur_desactive_refuse(self):
        self.vendeur_user.is_active = False
        self.vendeur_user.save(update_fields=["is_active"])
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_renommage_et_coordonnees_actualises_a_la_lecture_suivante(self):
        self.vendeur.nom_depot = "Nouveau dépôt"
        self.vendeur.telephone = "770000002"
        self.vendeur.adresse = "Nouvelle adresse"
        self.vendeur.save(update_fields=["nom_depot", "telephone", "adresse"])
        depot = self.client.get(self.url).data["depot"]
        self.assertEqual(depot, {"nom_depot": "Nouveau dépôt", "telephone": "770000002", "adresse": "Nouvelle adresse"})

    def test_reponse_non_stockable_en_cache(self):
        reponse = self.client.get(self.url)
        self.assertIn("no-store", reponse.get("Cache-Control", ""))

    def test_endpoint_en_lecture_seule(self):
        for methode in (self.client.post, self.client.patch, self.client.put, self.client.delete):
            self.assertEqual(methode(self.url, {}, format="json").status_code, 405)
        self.vendeur.refresh_from_db()
        self.assertEqual(self.vendeur.nom_depot, "NAFORE DIAMA BUSINESS")

    def test_authentification_jwt(self):
        jeton = str(RefreshToken.for_user(self.client_user).access_token)
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {jeton}")
        self.assertEqual(self.client.get(self.url).status_code, 200)
