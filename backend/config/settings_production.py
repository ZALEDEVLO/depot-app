from pathlib import Path

from django.core.exceptions import ImproperlyConfigured

from .settings import *

PROJECT_DIR = Path(__file__).resolve().parents[2]

SECRET_KEY = (PROJECT_DIR / ".django-secret-key").read_text(encoding="utf-8").strip()
if not SECRET_KEY:
    raise ImproperlyConfigured("La cle Django privee est vide.")

DEBUG = False
ALLOWED_HOSTS = ["depot-mamadou.pythonanywhere.com"]
CSRF_TRUSTED_ORIGINS = ["https://depot-mamadou.pythonanywhere.com"]
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

_DATABASE_PATH = PROJECT_DIR / "db-depot.sqlite3"
if not _DATABASE_PATH.is_file():
    raise ImproperlyConfigured(
        "Base de production absente : basculer la base existante avant activation."
    )

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": _DATABASE_PATH,
    },
}

STATIC_ROOT = PROJECT_DIR / "staticfiles"
ROOT_URLCONF = "config.urls_production"
ANDROID_RELEASE_DIR = PROJECT_DIR / "backend" / "distribution" / "android"

INSTALLED_APPS = list(INSTALLED_APPS)
if "corsheaders" not in INSTALLED_APPS:
    INSTALLED_APPS.append("corsheaders")

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    *[item for item in MIDDLEWARE if item != "corsheaders.middleware.CorsMiddleware"],
]

CORS_ALLOWED_ORIGINS = ["https://localhost"]
CORS_URLS_REGEX = r"^/api/.*$"
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOW_CREDENTIALS = True


# ==================================================
# CLIENT SSO CREDITPRO (ETEINT PAR DEFAUT)
# ==================================================

import os as _os

SESSION_ENGINE = "django.contrib.sessions.backends.db"

NAFORE_CREDITPRO_SSO_ENABLED = _os.environ.get(
    "NAFORE_CREDITPRO_SSO_ENABLED", ""
).strip().lower() in {"1", "true", "yes", "on"}
NAFORE_CREDITPRO_SSO = None

if NAFORE_CREDITPRO_SSO_ENABLED:

    def _env_sso(nom):
        valeur = _os.environ.get(nom, "")
        if not valeur.strip() or valeur != valeur.strip():
            raise ImproperlyConfigured(
                "La variable SSO " + nom + " est absente, vide ou contient des espaces."
            )
        return valeur

    NAFORE_CREDITPRO_SSO = {
        "issuer": "https://www.creditprogestion.com/liaison/nafore/oidc",
        "client_id": _env_sso("NAFORE_CREDITPRO_SSO_CLIENT_ID"),
        "client_secret": _env_sso("NAFORE_CREDITPRO_SSO_CLIENT_SECRET"),
        "redirect_uri": "https://depot-mamadou.pythonanywhere.com/liaison/creditpro/retour/",
        "subject": _env_sso("NAFORE_CREDITPRO_SSO_SUBJECT"),
        "vendeur_id": _env_sso("NAFORE_CREDITPRO_SSO_VENDEUR_ID"),
        "utilisateur_id": _env_sso("NAFORE_CREDITPRO_SSO_UTILISATEUR_ID"),
    }
    CACHES = {
        "default": {
            "BACKEND": "django.core.cache.backends.db.DatabaseCache",
            "LOCATION": "nafore_cache",
        },
    }
