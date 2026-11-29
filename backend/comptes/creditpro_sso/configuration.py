from dataclasses import dataclass, field
import hashlib
import json
import re
from urllib.parse import urlsplit
from uuid import UUID
from django.conf import settings
from django.utils.crypto import salted_hmac

PREFIXE = "/liaison/creditpro/"
ATTENTE = "creditpro_sso_attente_v1"


@dataclass(frozen=True)
class Configuration:
    issuer: str
    client_id: str
    client_secret: str = field(repr=False)
    redirect_uri: str
    subject: str
    vendeur_id: str
    utilisateur_id: str

    def empreinte(self):
        valeurs = [self.issuer, self.client_id, self.redirect_uri, self.subject,
                   self.vendeur_id, self.utilisateur_id,
                   hashlib.sha256(self.client_secret.encode()).hexdigest()]
        return salted_hmac("creditpro-configuration", json.dumps(valeurs)).hexdigest()


def configuration():
    if getattr(settings, "NAFORE_CREDITPRO_SSO_ENABLED", False) is not True:
        return None
    donnees = getattr(settings, "NAFORE_CREDITPRO_SSO", None)
    if not isinstance(donnees, dict):
        return None
    noms = ("issuer", "client_id", "client_secret", "redirect_uri", "subject", "vendeur_id", "utilisateur_id")
    if any(not isinstance(donnees.get(nom), str) or not donnees[nom] or donnees[nom] != donnees[nom].strip() for nom in noms):
        return None
    try:
        issuer = urlsplit(donnees["issuer"])
        callback = urlsplit(donnees["redirect_uri"])
        for uri in (issuer, callback):
            if uri.scheme != "https" or not uri.hostname or uri.username or uri.password or uri.query or uri.fragment:
                return None
        if issuer.path != "/liaison/nafore/oidc" or callback.path != PREFIXE + "retour/":
            return None
        UUID(donnees["vendeur_id"])
        UUID(donnees["utilisateur_id"])
        if len(donnees["subject"]) > 255:
            return None
    except ValueError:
        return None
    if "django.contrib.auth.backends.ModelBackend" not in settings.AUTHENTICATION_BACKENDS:
        return None
    if settings.SESSION_ENGINE != "django.contrib.sessions.backends.db":
        return None
    backend = settings.CACHES.get("default", {}).get("BACKEND", "")
    partages = {
        "django.core.cache.backends.redis.RedisCache", "django_redis.cache.RedisCache",
        "django.core.cache.backends.db.DatabaseCache",
        "django.core.cache.backends.memcached.PyMemcacheCache",
        "django.core.cache.backends.memcached.PyLibMCCache",
    }
    if backend not in partages and not (
        getattr(settings, "NAFORE_CREDITPRO_SSO_VALIDATION", False) is True
        and backend == "django.core.cache.backends.locmem.LocMemCache"
    ):
        return None
    return Configuration(**{nom: donnees[nom] for nom in noms})
