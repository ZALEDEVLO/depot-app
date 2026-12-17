from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.test import TestCase, override_settings
from django.urls import reverse

from rest_framework.test import APIClient

from comptes.models import Client, InvitationClient, Utilisateur, Vendeur
from comptes.services.client_services import inscrire_client
from comptes.services.invitations_client import creer_invitation_telephone

MOT_DE_PASSE = "Motdepasse-Solide-2026"


@override_settings(INDICATIF_PAYS_DEFAUT="224")
class InvitationParTelephoneTests(TestCase):

    def setUp(self):
        cache.clear()
        self.proprietaire = Utilisateur.objects.create_user(
            email="vendeur@example.com",
            password=MOT_DE_PASSE,
            nom="Vendeur",
            role=Utilisateur.Role.VENDEUR,
        )
        self.vendeur = Vendeur.objects.create(
            utilisateur=self.proprietaire,
            nom_depot="Depot",
            telephone="+224600000000",
            adresse="Conakry",
        )
        self.api = APIClient()

    def inviter(self, **donnees):
        self.api.force_authenticate(user=self.proprietaire)
        reponse = self.api.post(reverse("comptes_api:creer-invitation-client"), donnees, format="json")
        self.api.force_authenticate(user=None)
        return reponse

    def jeton(self, reponse):
        return reponse.data["chemin"].split("invitation=")[1]

    def inscrire(self, jeton, **extra):
        donnees = {
            "nom": "Nouveau Client",
            "invitation": jeton,
            "email": "nouveau@example.com",
            "mot_de_passe": MOT_DE_PASSE,
            "confirmation_mot_de_passe": MOT_DE_PASSE,
        }
        donnees.update(extra)
        return self.api.post(reverse("comptes_api:inscription"), donnees, format="json")

    def test_invitation_enregistre_le_numero_normalise(self):
        reponse = self.inviter(indicatif="223", telephone="622 12 34 56")
        self.assertEqual(reponse.status_code, 201, reponse.data)
        invitation = InvitationClient.objects.get()
        self.assertEqual(invitation.telephone, "+223622123456")
        self.assertEqual(invitation.email, "")

    def test_numero_deja_utilise_refuse(self):
        inscrire_client(
            nom="Client", email="c@example.com", mot_de_passe=MOT_DE_PASSE,
            telephone="622123456", indicatif="223", vendeur=self.vendeur,
        )
        reponse = self.inviter(indicatif="223", telephone="622123456")
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("telephone", reponse.data)

    def test_numero_invalide_refuse(self):
        reponse = self.inviter(indicatif="223", telephone="abc")
        self.assertEqual(reponse.status_code, 400)

    def test_verification_renvoie_le_numero(self):
        jeton = self.jeton(self.inviter(indicatif="223", telephone="622123456"))
        reponse = self.api.post(reverse("comptes_api:verifier-invitation-client"), {"invitation": jeton}, format="json")
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse.data["telephone"], "+223622123456")
        self.assertEqual(reponse.data["email"], "")

    def test_inscription_utilise_le_numero_de_linvitation(self):
        jeton = self.jeton(self.inviter(indicatif="223", telephone="622123456"))
        reponse = self.inscrire(jeton, telephone="699999999", indicatif="33")
        self.assertEqual(reponse.status_code, 201, reponse.data)
        client = Client.objects.get(utilisateur__email="nouveau@example.com")
        self.assertEqual(client.telephone, "+223622123456")

    def test_inscription_sans_email_refusee(self):
        jeton = self.jeton(self.inviter(indicatif="223", telephone="622123456"))
        reponse = self.inscrire(jeton, email="")
        self.assertEqual(reponse.status_code, 400)
        self.assertIn("email", reponse.data)

    def test_email_deja_utilise_laisse_linvitation_valide(self):
        Utilisateur.objects.create_user(email="pris@example.com", password=MOT_DE_PASSE, nom="Pris")
        jeton = self.jeton(self.inviter(indicatif="223", telephone="622123456"))
        refus = self.inscrire(jeton, email="pris@example.com")
        self.assertEqual(refus.status_code, 400)
        self.assertIn("email", refus.data)
        succes = self.inscrire(jeton, email="libre@example.com")
        self.assertEqual(succes.status_code, 201, succes.data)

    def test_lien_utilisable_une_seule_fois(self):
        jeton = self.jeton(self.inviter(indicatif="223", telephone="622123456"))
        self.assertEqual(self.inscrire(jeton).status_code, 201)
        second = self.inscrire(jeton, email="autre@example.com")
        self.assertEqual(second.status_code, 400)

    def test_service_refuse_numero_deja_utilise(self):
        creer_invitation_telephone(self.vendeur, "622123456", "223")
        inscrire_client(
            nom="Client", email="c@example.com", mot_de_passe=MOT_DE_PASSE,
            telephone="622123456", indicatif="223", vendeur=self.vendeur,
        )
        with self.assertRaises(ValidationError):
            creer_invitation_telephone(self.vendeur, "+223 622 12 34 56")
