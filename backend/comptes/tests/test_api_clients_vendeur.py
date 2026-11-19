import uuid

from django.urls import reverse

from rest_framework.test import APITestCase

from comptes.models import Client, Utilisateur, Vendeur


class ClientsVendeurAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Test!9-Mangue#72-Kilo"

        cls.compte_vendeur = Utilisateur.objects.create_user(
            email="vendeur-liste-clients@example.com",
            password=cls.mot_de_passe,
            nom="Vendeur Test",
            role=Utilisateur.Role.VENDEUR,
        )

        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.compte_vendeur,
            nom_depot="Dépôt Test",
            telephone="770000001",
            adresse="Adresse du dépôt",
        )

        cls.compte_awa = Utilisateur.objects.create_user(
            email="awa-clients-api@example.com",
            password=cls.mot_de_passe,
            nom="Awa Diop",
            role=Utilisateur.Role.CLIENT,
        )

        cls.awa = Client.objects.create(
            utilisateur=cls.compte_awa,
            vendeur=cls.vendeur,
            telephone="771111111",
            adresse="Rufisque",
        )

        cls.compte_mamadou = Utilisateur.objects.create_user(
            email="mamadou-clients-api@example.com",
            password=cls.mot_de_passe,
            nom="Mamadou Sow",
            role=Utilisateur.Role.CLIENT,
        )

        cls.mamadou = Client.objects.create(
            utilisateur=cls.compte_mamadou,
            vendeur=cls.vendeur,
            telephone="772222222",
            adresse="Dakar",
        )

        cls.administrateur = Utilisateur.objects.create_user(
            email="admin-liste-clients@example.com",
            password=cls.mot_de_passe,
            nom="Administrateur Test",
            role=Utilisateur.Role.ADMINISTRATEUR,
        )

    def setUp(self):
        connexion = self.client.login(
            email=self.compte_vendeur.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion)

        self.url_liste = reverse(
            "clients_vendeur_api:liste",
        )

    def url_detail(self, client):
        return reverse(
            "clients_vendeur_api:detail",
            kwargs={"pk": client.pk},
        )

    def test_liste_paginee_et_ordre(self):
        premiere = self.client.get(
            self.url_liste,
            {"page_size": 1},
        )

        self.assertEqual(premiere.status_code, 200)
        self.assertEqual(premiere.data["count"], 2)
        self.assertEqual(len(premiere.data["results"]), 1)
        self.assertEqual(
            premiere.data["results"][0]["nom"],
            "Awa Diop",
        )
        self.assertIsNotNone(premiere.data["next"])

        seconde = self.client.get(
            self.url_liste,
            {"page_size": 1, "page": 2},
        )

        self.assertEqual(seconde.status_code, 200)
        self.assertEqual(
            seconde.data["results"][0]["nom"],
            "Mamadou Sow",
        )

    def test_recherche_nom_email_et_telephone(self):
        cas = (
            ("awa", self.awa.pk),
            ("mamadou-clients-api@example.com", self.mamadou.pk),
            ("771111111", self.awa.pk),
        )

        for recherche, client_id in cas:
            with self.subTest(recherche=recherche):
                reponse = self.client.get(
                    self.url_liste,
                    {"search": recherche},
                )

                self.assertEqual(reponse.status_code, 200)
                self.assertEqual(reponse.data["count"], 1)
                self.assertEqual(
                    str(reponse.data["results"][0]["id"]),
                    str(client_id),
                )

        aucun = self.client.get(
            self.url_liste,
            {"search": "client-introuvable-xyz"},
        )

        self.assertEqual(aucun.status_code, 200)
        self.assertEqual(aucun.data["count"], 0)

    def test_detail_contient_uniquement_champs_autorises(self):
        reponse = self.client.get(
            self.url_detail(self.awa),
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            str(reponse.data["id"]),
            str(self.awa.pk),
        )
        self.assertEqual(reponse.data["nom"], "Awa Diop")
        self.assertEqual(
            reponse.data["email"],
            "awa-clients-api@example.com",
        )
        self.assertEqual(reponse.data["telephone"], "771111111")
        self.assertEqual(reponse.data["adresse"], "Rufisque")
        self.assertTrue(reponse.data["compte_actif"])

        self.assertEqual(
            set(reponse.data.keys()),
            {
                "id",
                "nom",
                "email",
                "telephone",
                "adresse",
                "compte_actif",
                "cree_le",
                "modifie_le",
            },
        )

    def test_client_inconnu_retourne_404(self):
        url = reverse(
            "clients_vendeur_api:detail",
            kwargs={"pk": uuid.uuid4()},
        )

        reponse = self.client.get(url)

        self.assertEqual(reponse.status_code, 404)

    def test_routes_en_lecture_seule(self):
        creation = self.client.post(
            self.url_liste,
            {
                "nom": "Nouveau client",
                "email": "nouveau@example.com",
            },
            format="json",
        )

        modification = self.client.patch(
            self.url_detail(self.awa),
            {"nom": "Nom modifié"},
            format="json",
        )

        suppression = self.client.delete(
            self.url_detail(self.awa),
        )

        self.assertEqual(creation.status_code, 405)
        self.assertEqual(modification.status_code, 405)
        self.assertEqual(suppression.status_code, 405)

        self.compte_awa.refresh_from_db()

        self.assertEqual(self.compte_awa.nom, "Awa Diop")
        self.assertTrue(
            Client.objects.filter(pk=self.awa.pk).exists()
        )

    def test_anonyme_et_client_refuses(self):
        self.client.logout()

        anonyme = self.client.get(self.url_liste)

        self.assertEqual(anonyme.status_code, 403)

        connexion = self.client.login(
            email=self.compte_awa.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion)

        liste = self.client.get(self.url_liste)

        detail = self.client.get(
            self.url_detail(self.mamadou),
        )

        self.assertEqual(liste.status_code, 403)
        self.assertEqual(detail.status_code, 403)

    def test_administrateur_refuse_sur_routes_vendeur(self):
        self.client.logout()

        connexion = self.client.login(
            email=self.administrateur.email,
            password=self.mot_de_passe,
        )
        self.assertTrue(connexion)

        reponse = self.client.get(self.url_liste)

        self.assertEqual(reponse.status_code, 403)

    def test_vendeur_suspendu_refuse(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save(
            update_fields=["statut_compte"],
        )

        liste = self.client.get(self.url_liste)

        detail = self.client.get(
            self.url_detail(self.awa),
        )

        self.assertEqual(liste.status_code, 403)
        self.assertEqual(detail.status_code, 403)

    def test_compte_vendeur_inactif_refuse(self):
        self.compte_vendeur.is_active = False
        self.compte_vendeur.save(
            update_fields=["is_active"],
        )

        reponse = self.client.get(self.url_liste)

        self.assertEqual(reponse.status_code, 403)

    def test_client_inactif_reste_visible_avec_son_etat(self):
        self.compte_awa.is_active = False
        self.compte_awa.save(
            update_fields=["is_active"],
        )

        liste = self.client.get(self.url_liste)

        self.assertEqual(liste.status_code, 200)
        self.assertEqual(liste.data["count"], 2)

        detail = self.client.get(
            self.url_detail(self.awa),
        )

        self.assertEqual(detail.status_code, 200)
        self.assertFalse(detail.data["compte_actif"])