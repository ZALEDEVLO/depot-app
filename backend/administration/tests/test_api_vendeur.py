from django.urls import reverse

from rest_framework.test import APIClient, APITestCase

from comptes.models import Utilisateur, Vendeur
from comptes.services.vendeur_services import creer_vendeur


class AdministrationVendeurAPITests(APITestCase):

    @classmethod
    def setUpTestData(cls):
        cls.mot_de_passe = "Depot!7-Kilo#42-Mangue"

        cls.administrateur = Utilisateur.objects.create_user(
            email="administrateur-api@example.com",
            password=cls.mot_de_passe,
            nom="Administrateur API",
            role=Utilisateur.Role.ADMINISTRATEUR,
        )

        cls.compte_client = Utilisateur.objects.create_user(
            email="client-admin-api@example.com",
            password=cls.mot_de_passe,
            nom="Client Test",
            role=Utilisateur.Role.CLIENT,
        )

    def setUp(self):
        self.client = APIClient(
            enforce_csrf_checks=True,
        )

        self.connecter(self.administrateur)

        self.url_vendeur = reverse(
            "administration_api:vendeur",
        )
        self.url_suspendre = reverse(
            "administration_api:vendeur-suspendre",
        )
        self.url_reactiver = reverse(
            "administration_api:vendeur-reactiver",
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

    def donnees_vendeur(self, **modifications):
        donnees = {
            "nom": "Responsable du dépôt",
            "email": "vendeur-admin-api@example.com",
            "mot_de_passe": self.mot_de_passe,
            "nom_depot": "Dépôt Test",
            "telephone": "770000001",
            "adresse": "Adresse du dépôt",
            "description": "Produits alimentaires",
        }
        donnees.update(modifications)

        return donnees

    def creer_par_service(self):
        return creer_vendeur(
            acteur=self.administrateur,
            **self.donnees_vendeur(),
        )

    def creer_par_api(self, **modifications):
        return self.client.post(
            self.url_vendeur,
            self.donnees_vendeur(**modifications),
            format="json",
        )

    def test_consultation_sans_vendeur_retourne_404(self):
        reponse = self.client.get(self.url_vendeur)

        self.assertEqual(reponse.status_code, 404)

    def test_creation_et_consultation_vendeur(self):
        creation = self.creer_par_api()

        self.assertEqual(creation.status_code, 201)
        self.assertEqual(creation.data["nom_depot"], "Dépôt Test")
        self.assertEqual(creation.data["statut_compte"], "ACTIF")
        self.assertEqual(
            creation.data["utilisateur"]["role"],
            "VENDEUR",
        )
        self.assertNotIn("mot_de_passe", creation.data)
        self.assertNotIn("password", creation.data["utilisateur"])

        vendeur = Vendeur.objects.get()

        self.assertTrue(
            vendeur.utilisateur.check_password(
                self.mot_de_passe,
            )
        )

        consultation = self.client.get(self.url_vendeur)

        self.assertEqual(consultation.status_code, 200)
        self.assertEqual(
            str(consultation.data["id"]),
            str(vendeur.pk),
        )

    def test_deuxieme_creation_refusee(self):
        premiere = self.creer_par_api()
        self.assertEqual(premiere.status_code, 201)

        seconde = self.creer_par_api(
            email="deuxieme-vendeur@example.com",
        )

        self.assertEqual(seconde.status_code, 400)
        self.assertEqual(Vendeur.objects.count(), 1)
        self.assertFalse(
            Utilisateur.objects.filter(
                email="deuxieme-vendeur@example.com",
            ).exists()
        )

    def test_modifier_nom_et_informations_depot(self):
        vendeur = self.creer_par_service()

        reponse = self.client.patch(
            self.url_vendeur,
            {
                "nom": "Nouveau responsable",
                "nom_depot": "Nouveau dépôt",
                "telephone": "770000009",
                "adresse": "Nouvelle adresse",
                "description": "",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(
            reponse.data["utilisateur"]["nom"],
            "Nouveau responsable",
        )

        vendeur.refresh_from_db()
        utilisateur = Utilisateur.objects.get(
            pk=vendeur.utilisateur_id,
        )

        self.assertEqual(utilisateur.nom, "Nouveau responsable")
        self.assertEqual(vendeur.nom_depot, "Nouveau dépôt")
        self.assertEqual(vendeur.telephone, "770000009")
        self.assertEqual(vendeur.description, "")

    def test_suspension_bloque_operations_vendeur(self):
        vendeur = self.creer_par_service()

        suspension = self.client.post(
            self.url_suspendre,
            {},
            format="json",
        )

        self.assertEqual(suspension.status_code, 200)
        self.assertEqual(
            suspension.data["statut_compte"],
            "SUSPENDU",
        )

        vendeur.refresh_from_db()

        self.assertTrue(vendeur.utilisateur.is_active)

        self.connecter(vendeur.utilisateur)

        catalogue = self.client.get(
            reverse("catalogue_vendeur_api:produits"),
        )
        commandes = self.client.get(
            reverse("commandes_vendeur_api:liste"),
        )

        self.assertEqual(catalogue.status_code, 403)
        self.assertEqual(commandes.status_code, 403)

    def test_reactivation_retablit_operations_vendeur(self):
        vendeur = self.creer_par_service()

        vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        vendeur.save(update_fields=["statut_compte"])

        reactivation = self.client.post(
            self.url_reactiver,
            {},
            format="json",
        )

        self.assertEqual(reactivation.status_code, 200)
        self.assertEqual(
            reactivation.data["statut_compte"],
            "ACTIF",
        )

        self.connecter(vendeur.utilisateur)

        catalogue = self.client.get(
            reverse("catalogue_vendeur_api:produits"),
        )

        self.assertEqual(catalogue.status_code, 200)

    def test_anonyme_client_et_vendeur_non_autorises(self):
        vendeur = self.creer_par_service()

        self.client.logout()
        self.client.credentials()

        anonyme = self.client.get(self.url_vendeur)
        self.assertEqual(anonyme.status_code, 403)

        for utilisateur in (
                self.compte_client,
                vendeur.utilisateur,
        ):
            with self.subTest(role=utilisateur.role):
                self.connecter(utilisateur)

                consultation = self.client.get(self.url_vendeur)

                modification = self.client.patch(
                    self.url_vendeur,
                    {"nom_depot": "Interdit"},
                    format="json",
                )

                suspension = self.client.post(
                    self.url_suspendre,
                    {},
                    format="json",
                )

                self.assertEqual(consultation.status_code, 403)
                self.assertEqual(modification.status_code, 403)
                self.assertEqual(suspension.status_code, 403)

    def test_administrateur_inactif_refuse(self):
        self.administrateur.is_active = False
        self.administrateur.save(update_fields=["is_active"])

        reponse = self.client.get(self.url_vendeur)

        self.assertEqual(reponse.status_code, 403)

    def test_ecritures_sans_csrf_refusees(self):
        self.creer_par_service()
        self.client.credentials()

        creation = self.creer_par_api()

        modification = self.client.patch(
            self.url_vendeur,
            {"nom_depot": "Interdit"},
            format="json",
        )

        suspension = self.client.post(
            self.url_suspendre,
            {},
            format="json",
        )

        reactivation = self.client.post(
            self.url_reactiver,
            {},
            format="json",
        )

        for reponse in (
                creation,
                modification,
                suspension,
                reactivation,
        ):
            self.assertEqual(reponse.status_code, 403)

        vendeur = Vendeur.objects.get()

        self.assertEqual(vendeur.nom_depot, "Dépôt Test")
        self.assertEqual(
            vendeur.statut_compte,
            Vendeur.StatutCompte.ACTIF,
        )

    def test_creation_invalide_ne_cree_pas_utilisateur(self):
        nombre_initial = Utilisateur.objects.count()

        for modifications in (
                {"nom_depot": "   "},
                {"mot_de_passe": "123"},
                {"telephone": ""},
        ):
            with self.subTest(modifications=modifications):
                reponse = self.creer_par_api(
                    **modifications,
                )

                self.assertEqual(reponse.status_code, 400)

        self.assertEqual(Vendeur.objects.count(), 0)
        self.assertEqual(
            Utilisateur.objects.count(),
            nombre_initial,
        )

    def test_champs_sensibles_non_modifiables_directement(self):
        vendeur = self.creer_par_service()

        reponse = self.client.patch(
            self.url_vendeur,
            {
                "description": "Description autorisée",
                "statut_compte": "SUSPENDU",
                "is_active": False,
                "role": "ADMINISTRATEUR",
                "is_superuser": True,
                "email": "remplacement@example.com",
                "mot_de_passe": "MotDePasseRemplace!",
            },
            format="json",
        )

        self.assertEqual(reponse.status_code, 200)

        vendeur.refresh_from_db()
        utilisateur = Utilisateur.objects.get(
            pk=vendeur.utilisateur_id,
        )

        self.assertEqual(
            vendeur.statut_compte,
            Vendeur.StatutCompte.ACTIF,
        )
        self.assertEqual(
            vendeur.description,
            "Description autorisée",
        )
        self.assertTrue(utilisateur.is_active)
        self.assertEqual(
            utilisateur.role,
            Utilisateur.Role.VENDEUR,
        )
        self.assertFalse(utilisateur.is_superuser)
        self.assertEqual(
            utilisateur.email,
            "vendeur-admin-api@example.com",
        )
        self.assertTrue(
            utilisateur.check_password(self.mot_de_passe)
        )

    def test_suppression_vendeur_refusee(self):
        vendeur = self.creer_par_service()

        reponse = self.client.delete(self.url_vendeur)

        self.assertEqual(reponse.status_code, 405)
        self.assertTrue(
            Vendeur.objects.filter(pk=vendeur.pk).exists()
        )