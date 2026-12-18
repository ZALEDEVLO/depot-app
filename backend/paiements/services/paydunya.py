import hashlib
import hmac
import json
import logging
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field

from django.conf import settings

from .montants import MontantInvalide, montant_en_fcfa

journal = logging.getLogger(__name__)

STATUT_PAYE = "completed"
STATUT_EN_ATTENTE = "pending"
STATUT_ANNULE = "cancelled"
STATUT_ECHEC = "failed"


class PaydunyaErreur(Exception):
    pass


class PaydunyaNonConfigure(PaydunyaErreur):
    pass


@dataclass(frozen=True)
class FactureCreee:
    token: str
    url_paiement: str
    reponse: dict = field(repr=False)


@dataclass(frozen=True)
class FactureVerifiee:
    token: str
    statut: str
    montant: int
    mode: str
    custom_data: dict
    raison_echec: str
    reponse: dict = field(repr=False)

    @property
    def payee(self):
        return self.statut == STATUT_PAYE


def _en_tetes():
    cles = {
        "PAYDUNYA-MASTER-KEY": settings.PAYDUNYA_MASTER_KEY,
        "PAYDUNYA-PRIVATE-KEY": settings.PAYDUNYA_PRIVATE_KEY,
        "PAYDUNYA-TOKEN": settings.PAYDUNYA_TOKEN,
    }
    if not all(cles.values()):
        raise PaydunyaNonConfigure("Les clés PayDunya ne sont pas configurées.")
    return {
        **cles,
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "NAFORE-DIAMA/1.0",
    }


def _appeler(methode, chemin, corps=None):
    url = f"{settings.PAYDUNYA_API_BASE_URL}/{chemin}"
    donnees = json.dumps(corps).encode("utf-8") if corps is not None else None
    requete = urllib.request.Request(
        url, data=donnees, headers=_en_tetes(), method=methode
    )

    try:
        with urllib.request.urlopen(
            requete, timeout=settings.PAYDUNYA_TIMEOUT_SECONDES
        ) as reponse:
            contenu = reponse.read().decode("utf-8")
    except urllib.error.HTTPError as erreur:
        journal.warning("PayDunya a répondu HTTP %s.", erreur.code)
        raise PaydunyaErreur("PayDunya a refusé la requête.") from erreur
    except (urllib.error.URLError, TimeoutError, OSError) as erreur:
        journal.warning("PayDunya est injoignable : %s", type(erreur).__name__)
        raise PaydunyaErreur("PayDunya est injoignable.") from erreur

    try:
        resultat = json.loads(contenu)
    except ValueError as erreur:
        raise PaydunyaErreur("Réponse PayDunya illisible.") from erreur

    if not isinstance(resultat, dict):
        raise PaydunyaErreur("Réponse PayDunya inattendue.")

    return resultat


def _adresse_paiement_valide(url):
    if url.startswith("https://"):
        return True

    base = str(getattr(settings, "PAYDUNYA_API_BASE_URL", ""))
    locales = ("http://127.0.0.1", "http://localhost")

    return base.startswith(locales) and url.startswith(locales)


def hash_valide(hash_recu) -> bool:
    cle = settings.PAYDUNYA_MASTER_KEY
    if not cle or not isinstance(hash_recu, str):
        return False
    attendu = hashlib.sha512(cle.encode("utf-8")).hexdigest()
    return hmac.compare_digest(hash_recu.strip().lower(), attendu)


def creer_facture(
        *,
        montant,
        description,
        url_retour,
        url_annulation,
        url_ipn,
        donnees_commande=None,
):
    montant_fcfa = montant_en_fcfa(montant)

    corps = {
        "invoice": {
            "total_amount": montant_fcfa,
            "description": str(description)[:255],
        },
        "store": {
            "name": getattr(settings, "PAYDUNYA_NOM_BOUTIQUE", "NAFORE DIAMA"),
        },
        "custom_data": {
            str(cle): str(valeur)
            for cle, valeur in (donnees_commande or {}).items()
        },
        "actions": {
            "return_url": url_retour,
            "cancel_url": url_annulation,
            "callback_url": url_ipn,
        },
    }

    reponse = _appeler("POST", "checkout-invoice/create", corps)

    token = str(reponse.get("token") or "").strip()
    url_paiement = str(reponse.get("response_text") or "").strip()

    if (
            reponse.get("response_code") != "00"
            or not token
            or not _adresse_paiement_valide(url_paiement)
    ):
        journal.warning(
            "Création de facture PayDunya refusée (code %s).",
            reponse.get("response_code"),
        )
        raise PaydunyaErreur("PayDunya n'a pas créé la facture.")

    return FactureCreee(token=token, url_paiement=url_paiement, reponse=reponse)


def verifier_facture(token):
    token = str(token or "").strip()

    if (
            not token
            or len(token) > 100
            or not all(c.isalnum() or c in "-_" for c in token)
    ):
        raise PaydunyaErreur("Token de facture invalide.")

    reponse = _appeler(
        "GET",
        "checkout-invoice/confirm/" + urllib.parse.quote(token, safe=""),
    )

    if reponse.get("response_code") != "00":
        journal.warning(
            "Vérification PayDunya refusée (code %s).",
            reponse.get("response_code"),
        )
        raise PaydunyaErreur("PayDunya n'a pas retrouvé la facture.")

    if not hash_valide(reponse.get("hash")):
        journal.error("Hash de réponse PayDunya invalide.")
        raise PaydunyaErreur("La réponse PayDunya n'est pas authentique.")

    facture = reponse.get("invoice")

    if not isinstance(facture, dict) or str(facture.get("token") or "") != token:
        raise PaydunyaErreur(
            "La facture renvoyée ne correspond pas au token demandé."
        )

    try:
        montant = montant_en_fcfa(facture.get("total_amount"))
    except MontantInvalide as erreur:
        raise PaydunyaErreur("Montant de facture illisible.") from erreur

    custom = reponse.get("custom_data")

    return FactureVerifiee(
        token=token,
        statut=str(reponse.get("status") or "").strip().lower(),
        montant=montant,
        mode=str(reponse.get("mode") or "").strip().lower(),
        custom_data=custom if isinstance(custom, dict) else {},
        raison_echec=str(reponse.get("fail_reason") or ""),
        reponse=reponse,
    )