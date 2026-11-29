import secrets
import logging
from django.conf import settings
import time

from django.contrib.auth import login
from django.core.cache import cache
from django.db import transaction
from django.http import HttpResponse, JsonResponse
from django.shortcuts import redirect
from django.utils.crypto import constant_time_compare, salted_hmac
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

from comptes.models import Vendeur, Utilisateur
from .configuration import ATTENTE, configuration
from .protocole import url_autorisation, echanger_code, verifier_identite


def refus(statut=403):
    return JsonResponse({"error": "connexion_sso_refusee"}, status=statut)


def vendeur_cible(config, verrou=False):
    qs = Vendeur.objects.select_related("utilisateur")
    if verrou:
        qs = qs.select_for_update()
    try:
        vendeur = qs.get(pk=config.vendeur_id, utilisateur_id=config.utilisateur_id)
    except Vendeur.DoesNotExist:
        return None
    user = vendeur.utilisateur
    if vendeur.statut_compte != Vendeur.StatutCompte.ACTIF or not user.is_active or user.role != Utilisateur.Role.VENDEUR or user.is_staff or user.is_superuser:
        return None
    return vendeur


def contexte_valide(request, config):
    return request.is_secure() and request.build_absolute_uri("/liaison/creditpro/retour/") == config.redirect_uri


@never_cache
@require_GET
def depart(request):
    config = configuration()
    if config is None:
        return refus(404)
    if not contexte_valide(request, config):
        return refus()
    vendeur = vendeur_cible(config)
    if vendeur is None:
        return refus()
    if request.user.is_authenticated:
        if request.user.pk != vendeur.utilisateur_id:
            return refus()
        return redirect("/")
    state, nonce, verifier = (secrets.token_urlsafe(48) for _ in range(3))
    request.session.cycle_key()
    request.session[ATTENTE] = {
        "state": state, "nonce": nonce, "verifier": verifier,
        "cree": time.time(), "configuration": config.empreinte(),
        "auth_hash": vendeur.utilisateur.get_session_auth_hash(),
    }
    return redirect(url_autorisation(config, state, nonce, verifier))


@never_cache
@require_GET
def retour(request):
    config = configuration()
    if config is None:
        return refus(404)
    if not contexte_valide(request, config):
        return refus()
    permis = {"code", "state", "iss", "error", "error_description", "error_uri", "session_state"}
    if any(k not in permis or len(request.GET.getlist(k)) != 1 for k in request.GET):
        return refus()
    attente = request.session.pop(ATTENTE, None)
    request.session.save()
    if not isinstance(attente, dict):
        return refus()
    state = request.GET.get("state", "")
    if not isinstance(attente.get("state"), str) or not constant_time_compare(state, attente["state"]):
        return refus()
    if not constant_time_compare(attente.get("configuration", ""), config.empreinte()):
        return refus()
    cree = attente.get("cree")
    if type(cree) not in (float, int) or not 0 <= time.time() - cree <= 300:
        return refus()
    cle_rejeu = "creditpro-sso-rejeu:" + salted_hmac("creditpro-sso-state", state).hexdigest()
    if not cache.add(cle_rejeu, True, timeout=360):
        return refus()
    if request.GET.get("iss") != config.issuer or "error" in request.GET:
        return refus()
    code = request.GET.get("code", "")
    if not 0 < len(code) <= 1024:
        return refus()
    vendeur = vendeur_cible(config)
    if vendeur is None or (request.user.is_authenticated and request.user.pk != vendeur.utilisateur_id):
        return refus()
    if not constant_time_compare(attente.get("auth_hash", ""), vendeur.utilisateur.get_session_auth_hash()):
        return refus()
    try:
        jetons = echanger_code(config, code, attente["verifier"])
        verifier_identite(config, jetons, attente["nonce"])
    except Exception as erreur:
        # Seulement le nom de classe, jamais le contenu potentiellement sensible.
        if getattr(settings, "NAFORE_CREDITPRO_SSO_VALIDATION", False) is True:
            logging.getLogger(__name__).warning("Validation SSO refusee (%s)", type(erreur).__name__)
        return refus()
    with transaction.atomic():
        vendeur = vendeur_cible(config, verrou=True)
        if vendeur is None or not constant_time_compare(attente["auth_hash"], vendeur.utilisateur.get_session_auth_hash()):
            return refus()
        login(request, vendeur.utilisateur, backend="django.contrib.auth.backends.ModelBackend")
        request.session.set_expiry(3600)
    reponse = redirect("/")
    reponse["Referrer-Policy"] = "no-referrer"
    return reponse
