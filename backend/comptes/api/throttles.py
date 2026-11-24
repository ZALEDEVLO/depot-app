from collections.abc import Mapping

from django.utils.crypto import salted_hmac

from rest_framework.throttling import SimpleRateThrottle


def _empreinte_identifiant(*elements):
    return salted_hmac(
        key_salt="comptes.limitation_connexion.v1",
        value="\x00".join(elements),
        algorithm="sha256",
    ).hexdigest()


def _adresse_reseau(request):
    return str(
        request.META.get("REMOTE_ADDR") or "adresse-absente"
    ).strip()


class ConnexionAdresseThrottle(SimpleRateThrottle):
    scope = "connexion_adresse"
    rate = "30/min"

    def get_cache_key(self, request, view):
        if request.method != "POST":
            return None

        identifiant = _empreinte_identifiant(
            _adresse_reseau(request),
        )

        return self.cache_format % {
            "scope": self.scope,
            "ident": identifiant,
        }


class ConnexionAdresseEmailThrottle(SimpleRateThrottle):
    scope = "connexion_adresse_email"
    rate = "5/min"

    def get_cache_key(self, request, view):
        if request.method != "POST":
            return None

        donnees = request.data

        if not isinstance(donnees, Mapping):
            return None

        email = donnees.get("email")

        if not isinstance(email, str):
            return None

        email = email.strip().casefold()

        if not email:
            return None

        identifiant = _empreinte_identifiant(
            _adresse_reseau(request),
            email,
        )

        return self.cache_format % {
            "scope": self.scope,
            "ident": identifiant,
        }