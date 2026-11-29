import base64
import hashlib
import json
import time

import jwt
import requests
from authlib.integrations.requests_client import OAuth2Session
from django.utils.crypto import constant_time_compare


class RefusSSO(ValueError):
    pass


def client_oauth(config):
    client = OAuth2Session(
        config.client_id, config.client_secret, scope="openid",
        redirect_uri=config.redirect_uri, token_endpoint_auth_method="client_secret_basic",
        code_challenge_method="S256",
    )
    client.trust_env = False
    return client


def url_autorisation(config, state, nonce, verifier):
    with client_oauth(config) as client:
        uri, etat = client.create_authorization_url(
            config.issuer + "/authorize/", state=state,
            nonce=nonce, code_verifier=verifier,
        )
    if etat != state:
        raise RefusSSO
    return uri


def echanger_code(config, code, verifier):
    with client_oauth(config) as client:
        def verifier_reponse(reponse):
            if reponse.status_code != 200 or len(reponse.content) > 32768:
                raise RefusSSO
            return reponse
        client.register_compliance_hook("access_token_response", verifier_reponse)
        jetons = client.fetch_token(
            config.issuer + "/token/", grant_type="authorization_code",
            code=code, code_verifier=verifier,
            timeout=(3, 10), allow_redirects=False, verify=True,
        )
    if not isinstance(jetons, dict) or jetons.get("token_type", "").lower() != "bearer":
        raise RefusSSO
    if "refresh_token" in jetons or jetons.get("scope", "openid") != "openid":
        raise RefusSSO
    for nom, limite in (("access_token", 8192), ("id_token", 16384)):
        valeur = jetons.get(nom)
        if not isinstance(valeur, str) or not 0 < len(valeur) <= limite:
            raise RefusSSO
    return jetons


def lire_json(url, bearer=None):
    entetes = {"Accept": "application/json"}
    if bearer is not None:
        entetes["Authorization"] = "Bearer " + bearer
    with requests.Session() as session:
        session.trust_env = False
        with session.get(url, headers=entetes, timeout=(3, 10), allow_redirects=False,
                         verify=True, stream=True) as reponse:
            if reponse.status_code != 200:
                raise RefusSSO
            morceaux = []
            taille = 0
            for morceau in reponse.iter_content(chunk_size=4096):
                taille += len(morceau)
                if taille > 65536:
                    raise RefusSSO
                morceaux.append(morceau)
            contenu = json.loads(b"".join(morceaux))
    if not isinstance(contenu, dict):
        raise RefusSSO
    return contenu


def verifier_identite(config, jetons, nonce):
    entete = jwt.get_unverified_header(jetons["id_token"])
    if entete.get("alg") != "RS256" or entete.get("typ") not in (None, "JWT"):
        raise RefusSSO
    if set(entete) & {"jku", "x5u", "jwk", "crit"}:
        raise RefusSSO
    kid = entete.get("kid")
    if not isinstance(kid, str) or not 0 < len(kid) <= 256:
        raise RefusSSO
    jwks = lire_json(config.issuer + "/.well-known/jwks.json")
    cles = jwks.get("keys")
    if not isinstance(cles, list) or len(cles) > 20:
        raise RefusSSO
    candidates = [c for c in cles if isinstance(c, dict) and c.get("kid") == kid]
    if len(candidates) != 1:
        raise RefusSSO
    cle = candidates[0]
    if cle.get("kty") != "RSA" or cle.get("use", "sig") != "sig" or cle.get("alg", "RS256") != "RS256":
        raise RefusSSO
    if set(cle) & {"d", "p", "q", "dp", "dq", "qi"}:
        raise RefusSSO
    publique = jwt.algorithms.RSAAlgorithm.from_jwk(json.dumps(cle))
    if publique.key_size < 2048:
        raise RefusSSO
    claims = jwt.decode(
        jetons["id_token"], publique, algorithms=["RS256"],
        issuer=config.issuer, audience=config.client_id, leeway=15,
        options={"require": ["iss", "aud", "sub", "iat", "exp", "nonce"]},
    )
    if claims.get("sub") != config.subject or not isinstance(claims.get("nonce"), str) or not constant_time_compare(claims["nonce"], nonce):
        raise RefusSSO
    if claims.get("aud") not in (config.client_id, [config.client_id]):
        raise RefusSSO
    if "azp" in claims and claims["azp"] != config.client_id:
        raise RefusSSO
    if any(type(claims[nom]) not in (int, float) for nom in ("iat", "exp")):
        raise RefusSSO
    if not 0 < claims["exp"] - claims["iat"] <= 180 or claims["iat"] > time.time() + 15:
        raise RefusSSO
    if "at_hash" in claims:
        empreinte = base64.urlsafe_b64encode(hashlib.sha256(jetons["access_token"].encode()).digest()[:16]).decode().rstrip("=")
        if not isinstance(claims["at_hash"], str) or not constant_time_compare(claims["at_hash"], empreinte):
            raise RefusSSO
    identite = lire_json(config.issuer + "/userinfo/", jetons["access_token"])
    if identite.get("sub") != claims["sub"]:
        raise RefusSSO
    return claims["sub"]
