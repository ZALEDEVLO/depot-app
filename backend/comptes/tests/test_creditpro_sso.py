import base64
import hashlib
import json
import time
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
from uuid import uuid4

import jwt
import requests
from cryptography.hazmat.primitives.asymmetric import rsa
from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings

from comptes.models import Vendeur, Utilisateur
from comptes.creditpro_sso.configuration import ATTENTE, PREFIXE

ISSUER = "https://creditpro.example/liaison/nafore/oidc"
CLIENT_ID = "nafore-validation-locale"
SECRET = "secret-client-fictif-validation-nafore-1234567890"
CALLBACK = "https://nafore.example/liaison/creditpro/retour/"


class ClientCreditProTests(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.privee = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.autre_cle = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(cls.privee.public_key()))
        cls.jwk.update({"kid": "cle-validation-1", "use": "sig", "alg": "RS256"})
        super().setUpClass()

    @classmethod
    def setUpTestData(cls):
        cls.user = get_user_model().objects.create_user(
            email="vendeur-fictif@example.com", nom="Vendeur fictif",
            role=Utilisateur.Role.VENDEUR, password="Validation-locale-SSO-2026!",
        )
        cls.vendeur = Vendeur.objects.create(
            utilisateur=cls.user, nom_depot="Depot fictif", telephone="770000000",
            adresse="Adresse de test",
        )
        cls.autre = get_user_model().objects.create_user(
            email="autre-fictif@example.com", nom="Autre compte fictif",
            role=Utilisateur.Role.CLIENT, password="Autre-validation-locale-2026!",
        )

    def setUp(self):
        cache.clear()
        self.conf = {
            "issuer": ISSUER, "client_id": CLIENT_ID, "client_secret": SECRET,
            "redirect_uri": CALLBACK, "subject": "12",
            "vendeur_id": str(self.vendeur.pk), "utilisateur_id": str(self.user.pk),
        }
        reglage = override_settings(
            NAFORE_CREDITPRO_SSO_ENABLED=True, NAFORE_CREDITPRO_SSO_VALIDATION=True,
            NAFORE_CREDITPRO_SSO=self.conf,
            ALLOWED_HOSTS=["nafore.example", "testserver"],
            ROOT_URLCONF="config.urls_creditpro_sso_validation",
        )
        reglage.enable()
        self.addCleanup(reglage.disable)
        self.modifications = {}
        self.absents = set()
        self.headers_jwt = {"kid": "cle-validation-1"}
        self.algorithme = "RS256"
        self.mauvaise_signature = False
        self.token_statut = 200
        self.jwks_statut = 200
        self.info_statut = 200
        self.info_sub = "12"
        self.jetons_supplement = {}
        self.appels = []
        self.acces = "acces-fictif-uniquement-tests"
        self.patch_transport = patch("requests.sessions.Session.send", autospec=True, side_effect=self.transport)
        self.patch_transport.start()
        self.addCleanup(self.patch_transport.stop)

    def get(self, chemin, donnees=None):
        return self.client.get(chemin, donnees or {}, secure=True, HTTP_HOST="nafore.example")

    def depart(self):
        reponse = self.get(PREFIXE + "connexion/")
        self.assertEqual(reponse.status_code, 302, reponse.content)
        self.assertTrue(reponse["Location"].startswith(ISSUER + "/authorize/?"))
        self.query = parse_qs(urlsplit(reponse["Location"]).query)
        self.state = self.query["state"][0]
        self.nonce = self.query["nonce"][0]
        self.verifier = self.client.session[ATTENTE]["verifier"]
        return reponse

    def callback(self, modifications=None):
        params = {"state": self.state, "code": "code-fictif-test", "iss": ISSUER}
        params.update(modifications or {})
        return self.get(PREFIXE + "retour/", params)

    def reussir(self):
        self.depart()
        reponse = self.callback()
        self.assertEqual(reponse.status_code, 302, reponse.content)
        self.assertEqual(reponse["Location"], "/")
        return reponse

    def transport(self, session, requete, **kwargs):
        self.assertFalse(session.trust_env)
        self.assertIs(kwargs.get("allow_redirects"), False)
        self.assertIs(kwargs.get("verify"), True)
        self.assertEqual(kwargs.get("timeout"), (3, 10))
        self.appels.append((requete.method, requete.url))
        statut = 200
        if requete.url == ISSUER + "/token/":
            self.assertEqual(requete.method, "POST")
            body = requete.body.decode() if isinstance(requete.body, bytes) else requete.body
            donnees = parse_qs(body)
            self.assertEqual(donnees["code_verifier"], [self.verifier])
            self.assertEqual(donnees["redirect_uri"], [CALLBACK])
            self.assertEqual(donnees["code"], ["code-fictif-test"])
            self.assertEqual(donnees["grant_type"], ["authorization_code"])
            basic = base64.b64encode((CLIENT_ID + ":" + SECRET).encode()).decode()
            self.assertTrue(requete.headers.get("Authorization") == "Basic " + basic)
            maintenant = int(time.time())
            claims = {"iss": ISSUER, "aud": CLIENT_ID, "sub": "12", "nonce": self.nonce,
                      "iat": maintenant, "exp": maintenant + 120,
                      "at_hash": base64.urlsafe_b64encode(hashlib.sha256(self.acces.encode()).digest()[:16]).decode().rstrip("=")}
            claims.update(self.modifications)
            for nom in self.absents:
                claims.pop(nom, None)
            cle = self.autre_cle if self.mauvaise_signature else self.privee
            if self.algorithme == "HS256":
                cle = "cle-hmac-fictive-de-test-assez-longue-1234567890"
            elif self.algorithme == "none":
                cle = None
            contenu = {
                "token_type": "Bearer", "access_token": self.acces,
                "id_token": jwt.encode(claims, cle, algorithm=self.algorithme, headers=self.headers_jwt),
                "scope": "openid", "expires_in": 120,
            }
            contenu.update(self.jetons_supplement)
            statut = self.token_statut
        elif requete.url == ISSUER + "/.well-known/jwks.json":
            contenu = {"keys": [self.jwk]}
            statut = self.jwks_statut
        elif requete.url == ISSUER + "/userinfo/":
            self.assertTrue(requete.headers.get("Authorization") == "Bearer " + self.acces)
            contenu = {"sub": self.info_sub}
            statut = self.info_statut
        else:
            raise AssertionError("Requete hors des endpoints fictifs autorises")
        reponse = requests.Response()
        reponse.status_code = statut
        reponse._content = json.dumps(contenu).encode()
        reponse._content_consumed = True
        reponse.headers["Content-Type"] = "application/json"
        if statut in (301, 302, 303, 307, 308):
            reponse.headers["Location"] = "https://interdit.example/"
        reponse.url = requete.url
        reponse.request = requete
        return reponse

    def test_01_desactive_par_defaut(self):
        with override_settings(NAFORE_CREDITPRO_SSO_ENABLED=False):
            self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 404)
        self.assertFalse(self.appels)

    def test_02_association_absente(self):
        with override_settings(NAFORE_CREDITPRO_SSO=None):
            self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 404)

    def test_03_depart_exige_https(self):
        reponse = self.client.get(PREFIXE + "connexion/", HTTP_HOST="nafore.example")
        self.assertEqual(reponse.status_code, 403)

    def test_04_depart_pkce_et_state_nonce(self):
        reponse = self.depart()
        self.assertEqual(self.query["scope"], ["openid"])
        self.assertEqual(self.query["code_challenge_method"], ["S256"])
        challenge = base64.urlsafe_b64encode(hashlib.sha256(self.verifier.encode()).digest()).decode().rstrip("=")
        self.assertEqual(self.query["code_challenge"], [challenge])
        self.assertGreaterEqual(len(self.state), 32)
        self.assertNotIn(SECRET, reponse["Location"])
        self.assertFalse(self.appels)

    def test_05_retour_sans_transaction(self):
        self.assertEqual(self.get(PREFIXE + "retour/", {"code": "x", "state": "x", "iss": ISSUER}).status_code, 403)
        self.assertFalse(self.appels)

    def test_06_state_incorrect(self):
        self.depart()
        self.assertEqual(self.callback({"state": "incorrect"}).status_code, 403)
        self.assertFalse(self.appels)

    def test_07_autre_navigateur_refuse(self):
        self.depart()
        from django.test import Client
        autre = Client()
        reponse = autre.get(PREFIXE + "retour/", {"state": self.state, "code": "x", "iss": ISSUER}, secure=True, HTTP_HOST="nafore.example")
        self.assertEqual(reponse.status_code, 403)
        self.assertFalse(self.appels)

    def test_08_transaction_expiree(self):
        self.depart()
        session = self.client.session
        attente = session[ATTENTE]
        attente["cree"] = time.time() - 301
        session[ATTENTE] = attente
        session.save()
        self.assertEqual(self.callback().status_code, 403)
        self.assertFalse(self.appels)

    def test_09_issuer_retour_incorrect(self):
        self.depart()
        self.assertEqual(self.callback({"iss": "https://autre.example"}).status_code, 403)
        self.assertFalse(self.appels)

    def test_10_nonce_incorrect(self):
        self.modifications["nonce"] = "incorrect"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_11_signature_incorrecte(self):
        self.mauvaise_signature = True
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_12_audience_incorrecte(self):
        self.modifications["aud"] = "autre-client"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_13_issuer_jeton_incorrect(self):
        self.modifications["iss"] = "https://autre.example"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_14_jeton_expire(self):
        self.modifications.update({"iat": int(time.time()) - 300, "exp": int(time.time()) - 180})
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_15_sub_inconnu_meme_email_refuse(self):
        avant = get_user_model().objects.count()
        self.modifications.update({"sub": "autre-sub", "email": self.user.email})
        self.depart()
        self.assertEqual(self.callback().status_code, 403)
        self.assertEqual(get_user_model().objects.count(), avant)

    def test_16_algorithme_hmac_refuse(self):
        self.algorithme = "HS256"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_17_algorithme_none_refuse(self):
        self.algorithme = "none"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_18_at_hash_incorrect(self):
        self.modifications["at_hash"] = "incorrect"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_19_userinfo_autre_sub(self):
        self.info_sub = "autre-sub"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_20_parcours_valide_session_existante_uniquement(self):
        avant = get_user_model().objects.count()
        self.depart()
        ancienne_session = self.client.session.session_key
        reponse = self.callback()
        self.assertEqual(reponse.status_code, 302, reponse.content)
        self.assertEqual(self.client.session["_auth_user_id"], str(self.user.pk))
        self.assertNotEqual(self.client.session.session_key, ancienne_session)
        self.assertEqual(get_user_model().objects.count(), avant)
        self.assertEqual(Vendeur.objects.count(), 1)
        self.assertNotIn(ATTENTE, self.client.session)
        texte = json.dumps(dict(self.client.session))
        self.assertNotIn(self.acces, texte)
        self.assertNotIn(SECRET, texte)
        self.assertNotIn("id_token", texte)
        self.assertEqual(reponse["Location"], "/")

    def test_21_retour_rejoue_refuse(self):
        self.reussir()
        nombre = len(self.appels)
        self.assertEqual(self.callback().status_code, 403)
        self.assertEqual(len(self.appels), nombre)

    def test_22_vendeur_suspendu_avant_depart(self):
        Vendeur.objects.filter(pk=self.vendeur.pk).update(statut_compte="SUSPENDU")
        self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 403)
        self.assertFalse(self.appels)

    def test_23_vendeur_suspendu_avant_retour(self):
        self.depart()
        Vendeur.objects.filter(pk=self.vendeur.pk).update(statut_compte="SUSPENDU")
        self.assertEqual(self.callback().status_code, 403)
        self.assertFalse(self.appels)

    def test_24_compte_desactive_avant_retour(self):
        self.depart()
        get_user_model().objects.filter(pk=self.user.pk).update(is_active=False)
        self.assertEqual(self.callback().status_code, 403)
        self.assertFalse(self.appels)

    def test_25_role_client_refuse(self):
        get_user_model().objects.filter(pk=self.user.pk).update(role=Utilisateur.Role.CLIENT)
        self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 403)

    def test_26_session_autre_compte_non_remplacee(self):
        self.client.force_login(self.autre)
        self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 403)
        self.assertEqual(self.client.session["_auth_user_id"], str(self.autre.pk))

    def test_27_mot_de_passe_modifie_pendant_parcours(self):
        self.depart()
        user = get_user_model().objects.get(pk=self.user.pk)
        user.set_password("Changement-local-de-test-123456!")
        user.save(update_fields=["password"])
        self.assertEqual(self.callback().status_code, 403)
        self.assertFalse(self.appels)

    def test_28_configuration_modifiee_pendant_parcours(self):
        self.depart()
        nouvelle = dict(self.conf, subject="13")
        with override_settings(NAFORE_CREDITPRO_SSO=nouvelle):
            self.assertEqual(self.callback().status_code, 403)
        self.assertFalse(self.appels)

    def test_29_redirection_http_token_refusee(self):
        self.token_statut = 302
        self.depart()
        self.assertEqual(self.callback().status_code, 403)
        self.assertEqual(self.appels, [("POST", ISSUER + "/token/")])

    def test_30_jwks_indisponibles_refuse(self):
        self.jwks_statut = 503
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_31_cle_distante_dans_entete_refusee(self):
        self.headers_jwt["jku"] = "https://interdit.example/jwks"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)
        self.assertEqual(len(self.appels), 1)

    def test_32_claim_nonce_absent_refuse(self):
        self.absents.add("nonce")
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_33_refresh_token_non_accepte(self):
        self.jetons_supplement["refresh_token"] = "refresh-fictif"
        self.depart()
        self.assertEqual(self.callback().status_code, 403)

    def test_34_mauvais_vendeur_configure(self):
        conf = dict(self.conf, vendeur_id=str(uuid4()))
        with override_settings(NAFORE_CREDITPRO_SSO=conf):
            self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 403)

    def test_35_session_donne_acces_api_tableau_bord(self):
        self.reussir()
        self.assertEqual(self.get("/api/vendeur/tableau-de-bord/").status_code, 200)

    def test_36_session_donne_acces_api_clients(self):
        self.reussir()
        self.assertEqual(self.get("/api/vendeur/clients/").status_code, 200)

    def test_37_api_refuse_vendeur_suspendu_apres_sso(self):
        self.reussir()
        Vendeur.objects.filter(pk=self.vendeur.pk).update(statut_compte="SUSPENDU")
        self.assertEqual(self.get("/api/vendeur/tableau-de-bord/").status_code, 403)

    def test_38_post_retour_refuse(self):
        reponse = self.client.post(PREFIXE + "retour/", {}, secure=True, HTTP_HOST="nafore.example")
        self.assertEqual(reponse.status_code, 405)

    def test_39_cache_local_interdit_hors_validation(self):
        with override_settings(NAFORE_CREDITPRO_SSO_VALIDATION=False):
            self.assertEqual(self.get(PREFIXE + "connexion/").status_code, 404)

    def test_40_jwks_redirection_refusee(self):
        self.jwks_statut = 302
        self.depart()
        self.assertEqual(self.callback().status_code, 403)
        self.assertEqual(len(self.appels), 2)
