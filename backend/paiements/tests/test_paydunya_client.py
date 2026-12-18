import hashlib
import json
import urllib.error
from decimal import Decimal
from unittest.mock import MagicMock, patch

from django.test import SimpleTestCase, override_settings

from paiements.services import paydunya
from paiements.services.montants import MontantInvalide

REGLAGES = {
    "PAYDUNYA_MASTER_KEY": "master-test",
    "PAYDUNYA_PRIVATE_KEY": "private-test",
    "PAYDUNYA_TOKEN": "token-test",
    "PAYDUNYA_API_BASE_URL": "https://sandbox.example/api/v1",
    "PAYDUNYA_TIMEOUT_SECONDES": 5,
}

HASH_VALIDE = hashlib.sha512(b"master-test").hexdigest()


def reponse_confirmation(**changements):
    base = {
        "response_code": "00",
        "response_text": "Transaction Found",
        "hash": HASH_VALIDE,
        "invoice": {"token": "test_abc", "total_amount": 15000},
        "custom_data": {"paiement_id": "p-1"},
        "mode": "test",
        "status": "completed",
        "fail_reason": "",
    }
    base.update(changements)
    return base


@override_settings(**REGLAGES)
class CreerFactureTests(SimpleTestCase):

    def creer(self, montant=Decimal("15000.00")):
        return paydunya.creer_facture(
            montant=montant,
            description="Commande CMD-012",
            url_retour="https://site.example/retour",
            url_annulation="https://site.example/annule",
            url_ipn="https://site.example/ipn",
            donnees_commande={"paiement_id": 7},
        )

    def test_envoie_le_bon_corps_et_retourne_token_et_url(self):
        reponse = {
            "response_code": "00",
            "response_text": "https://app.paydunya.com/sandbox-checkout/invoice/test_abc",
            "token": "test_abc",
        }

        with patch.object(paydunya, "_appeler", return_value=reponse) as appel:
            facture = self.creer()

        methode, chemin, corps = appel.call_args.args
        self.assertEqual((methode, chemin), ("POST", "checkout-invoice/create"))
        self.assertEqual(corps["invoice"]["total_amount"], 15000)
        self.assertEqual(corps["actions"]["callback_url"], "https://site.example/ipn")
        self.assertEqual(corps["actions"]["return_url"], "https://site.example/retour")
        self.assertEqual(corps["custom_data"], {"paiement_id": "7"})
        self.assertEqual(facture.token, "test_abc")
        self.assertTrue(facture.url_paiement.startswith("https://"))

    def test_refuse_un_code_different_de_00(self):
        reponse = {"response_code": "1001", "response_text": "Erreur"}

        with patch.object(paydunya, "_appeler", return_value=reponse):
            with self.assertRaises(paydunya.PaydunyaErreur):
                self.creer()

    def test_refuse_une_adresse_de_paiement_non_https(self):
        reponse = {
            "response_code": "00",
            "response_text": "http://exemple.test/x",
            "token": "test_abc",
        }

        with patch.object(paydunya, "_appeler", return_value=reponse):
            with self.assertRaises(paydunya.PaydunyaErreur):
                self.creer()

    def test_refuse_un_montant_avec_centimes_sans_appeler_paydunya(self):
        with patch.object(paydunya, "_appeler") as appel:
            with self.assertRaises(MontantInvalide):
                self.creer(montant=Decimal("15000.50"))

        appel.assert_not_called()


@override_settings(**REGLAGES)
class VerifierFactureTests(SimpleTestCase):

    def test_accepte_une_facture_payee_au_hash_valide(self):
        with patch.object(paydunya, "_appeler", return_value=reponse_confirmation()):
            facture = paydunya.verifier_facture("test_abc")

        self.assertTrue(facture.payee)
        self.assertEqual(facture.montant, 15000)
        self.assertEqual(facture.mode, "test")
        self.assertEqual(facture.custom_data, {"paiement_id": "p-1"})

    def test_refuse_un_hash_invalide(self):
        reponse = reponse_confirmation(hash="0" * 128)

        with patch.object(paydunya, "_appeler", return_value=reponse):
            with self.assertRaises(paydunya.PaydunyaErreur):
                paydunya.verifier_facture("test_abc")

    def test_refuse_un_token_different(self):
        reponse = reponse_confirmation(
            invoice={"token": "test_autre", "total_amount": 15000}
        )

        with patch.object(paydunya, "_appeler", return_value=reponse):
            with self.assertRaises(paydunya.PaydunyaErreur):
                paydunya.verifier_facture("test_abc")

    def test_statuts_non_payes(self):
        for statut in ("pending", "cancelled", "failed"):
            reponse = reponse_confirmation(status=statut)

            with patch.object(paydunya, "_appeler", return_value=reponse):
                facture = paydunya.verifier_facture("test_abc")

            self.assertFalse(facture.payee)
            self.assertEqual(facture.statut, statut)

    def test_refuse_un_token_vide_ou_dangereux(self):
        with patch.object(paydunya, "_appeler") as appel:
            for token in ("", None, "../x", "a/b", "a b"):
                with self.assertRaises(paydunya.PaydunyaErreur):
                    paydunya.verifier_facture(token)

        appel.assert_not_called()

    def test_refuse_un_code_different_de_00(self):
        reponse = reponse_confirmation(response_code="1002")

        with patch.object(paydunya, "_appeler", return_value=reponse):
            with self.assertRaises(paydunya.PaydunyaErreur):
                paydunya.verifier_facture("test_abc")

    def test_hash_valide(self):
        self.assertTrue(paydunya.hash_valide(HASH_VALIDE))
        self.assertFalse(paydunya.hash_valide("abc"))
        self.assertFalse(paydunya.hash_valide(None))


@override_settings(**REGLAGES)
class AppelHttpTests(SimpleTestCase):

    def test_requete_porte_url_methode_et_en_tetes(self):
        reponse = MagicMock()
        reponse.read.return_value = b'{"response_code": "00"}'

        with patch("urllib.request.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value = reponse
            resultat = paydunya._appeler("POST", "checkout-invoice/create", {"a": 1})

        requete = urlopen.call_args.args[0]
        self.assertEqual(
            requete.full_url,
            "https://sandbox.example/api/v1/checkout-invoice/create",
        )
        self.assertEqual(requete.get_method(), "POST")
        self.assertEqual(requete.get_header("Paydunya-master-key"), "master-test")
        self.assertEqual(requete.get_header("Paydunya-private-key"), "private-test")
        self.assertEqual(requete.get_header("Paydunya-token"), "token-test")
        self.assertEqual(json.loads(requete.data), {"a": 1})
        self.assertEqual(urlopen.call_args.kwargs["timeout"], 5)
        self.assertEqual(resultat, {"response_code": "00"})

    def test_cles_absentes(self):
        with self.settings(PAYDUNYA_MASTER_KEY=""):
            with self.assertRaises(paydunya.PaydunyaNonConfigure):
                paydunya._appeler("GET", "x")

    def test_erreur_reseau(self):
        with patch("urllib.request.urlopen", side_effect=urllib.error.URLError("boum")):
            with self.assertRaises(paydunya.PaydunyaErreur):
                paydunya._appeler("GET", "x")

    def test_erreur_http(self):
        erreur = urllib.error.HTTPError("https://x", 500, "Erreur", {}, None)

        with patch("urllib.request.urlopen", side_effect=erreur):
            with self.assertRaises(paydunya.PaydunyaErreur):
                paydunya._appeler("GET", "x")

    def test_reponse_non_json(self):
        reponse = MagicMock()
        reponse.read.return_value = b"pas du json"

        with patch("urllib.request.urlopen") as urlopen:
            urlopen.return_value.__enter__.return_value = reponse

            with self.assertRaises(paydunya.PaydunyaErreur):
                paydunya._appeler("GET", "x")


@override_settings(**REGLAGES)
class AdressePaiementLocaleTests(SimpleTestCase):

    def reponse(self):
        return {
            "response_code": "00",
            "response_text": "http://127.0.0.1:9000/pay/test_abc",
            "token": "test_abc",
        }

    def creer(self):
        return paydunya.creer_facture(
            montant=Decimal("1000"),
            description="x",
            url_retour="http://127.0.0.1:8000/r",
            url_annulation="http://127.0.0.1:8000/a",
            url_ipn="http://127.0.0.1:8000/i",
        )

    def test_http_local_refuse_avec_un_serveur_distant(self):
        with patch.object(paydunya, "_appeler", return_value=self.reponse()):
            with self.assertRaises(paydunya.PaydunyaErreur):
                self.creer()

    def test_http_local_accepte_avec_le_faux_serveur(self):
        with self.settings(PAYDUNYA_API_BASE_URL="http://127.0.0.1:9000/sandbox-api/v1"):
            with patch.object(paydunya, "_appeler", return_value=self.reponse()):
                facture = self.creer()

        self.assertEqual(facture.token, "test_abc")
