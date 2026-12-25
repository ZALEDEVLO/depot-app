"""
Configuration Django du projet config.

Configuration locale de développement.
Ne pas utiliser telle quelle en production.
"""

import os
from datetime import timedelta
from pathlib import Path

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv


BASE_DIR = Path(__file__).resolve().parent.parent


# Configuration locale et secrets
#
# Les variables d'environnement existantes restent prioritaires.
# Le fichier backend/.env ne doit jamais être enregistré dans Git.

load_dotenv(
    BASE_DIR / ".env",
    override=False,
    encoding="utf-8-sig",
)

SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY")

if not SECRET_KEY or not SECRET_KEY.strip():
    raise ImproperlyConfigured(
        "DJANGO_SECRET_KEY manquante : definir la variable "
        "d'environnement ou renseigner backend/.env."
    )


# Développement uniquement

DEBUG = True

ALLOWED_HOSTS = []

# Origine du frontend Angular sur le réseau local, en développement.
CSRF_TRUSTED_ORIGINS = [
    "http://localhost:4200",      # PC
    "http://192.168.1.160:4200",  # téléphone sur le Wi-Fi
]


# Applications

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",

    "rest_framework",
    "rest_framework_simplejwt.token_blacklist",

    "comptes.apps.ComptesConfig",
    "catalogue.apps.CatalogueConfig",
    "paniers.apps.PaniersConfig",
    "commandes.apps.CommandesConfig",
    "paiements.apps.PaiementsConfig",
    "administration.apps.AdministrationConfig",
]


# Middlewares

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]


ROOT_URLCONF = "config.urls"


TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]


WSGI_APPLICATION = "config.wsgi.application"


# Base de données

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    },
}


# Modèle utilisateur

AUTH_USER_MODEL = "comptes.Utilisateur"


# Validation des mots de passe

AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "UserAttributeSimilarityValidator"
        ),
    },
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "MinimumLengthValidator"
        ),
    },
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "CommonPasswordValidator"
        ),
    },
    {
        "NAME": (
            "django.contrib.auth.password_validation."
            "NumericPasswordValidator"
        ),
    },
]


# API
#
# Session en premier afin de préserver le comportement web existant.
# Les vues mobiles utilisent explicitement JWTAuthentication
# lorsque cela est prévu dans leur configuration.

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
}


# Jetons mobiles
#
# Ces durées sont les valeurs retenues pour le projet.

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=5),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),

    "ROTATE_REFRESH_TOKENS": True,
    "BLACKLIST_AFTER_ROTATION": True,

    "UPDATE_LAST_LOGIN": False,

    "AUTH_HEADER_TYPES": ("Bearer",),

    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",

    "AUTH_TOKEN_CLASSES": (
        "rest_framework_simplejwt.tokens.AccessToken",
    ),

    "CHECK_REVOKE_TOKEN": True,
}


# Langue et fuseau horaire

LANGUAGE_CODE = "en-us"

TIME_ZONE = "UTC"

USE_I18N = True

USE_TZ = True


# Fichiers statiques et médias

STATIC_URL = "static/"

MEDIA_URL = "/media/"

MEDIA_ROOT = BASE_DIR / "media"


# Clés primaires par défaut

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"


# E-mails : développement uniquement.
# Les messages apparaissent dans le terminal.

EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"

DEFAULT_FROM_EMAIL = "Depot <no-reply@example.com>"


# Réinitialisation du mot de passe

FRONTEND_PASSWORD_RESET_URL = (
    "http://localhost:4200/reinitialiser-mot-de-passe"
)

PASSWORD_RESET_TIMEOUT = 30 * 60

# --- E-mail (Brevo SMTP) et connexion par telephone (lot authentification) ---
_cle_smtp = os.environ.get("BREVO_SMTP_CLE", "").strip()
if _cle_smtp:
    EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
    EMAIL_HOST = os.environ.get("BREVO_SMTP_HOTE", "smtp-relay.brevo.com")
    EMAIL_PORT = int(os.environ.get("BREVO_SMTP_PORT", "587"))
    EMAIL_USE_TLS = True
    EMAIL_HOST_USER = os.environ.get("BREVO_SMTP_LOGIN", "")
    EMAIL_HOST_PASSWORD = _cle_smtp
    EMAIL_TIMEOUT = 15

_expediteur = os.environ.get("BREVO_EXPEDITEUR", "").strip()
if _expediteur:
    DEFAULT_FROM_EMAIL = _expediteur

FRONTEND_PASSWORD_RESET_URL = os.environ.get(
    "FRONTEND_PASSWORD_RESET_URL",
    FRONTEND_PASSWORD_RESET_URL,
)
INDICATIF_PAYS_DEFAUT = os.environ.get("INDICATIF_PAYS_DEFAUT", "224")

# --- PayDunya (paiement en ligne) ---
PAYDUNYA_MODE = os.environ.get("PAYDUNYA_MODE", "test").strip().lower()
if PAYDUNYA_MODE not in {"test", "live"}:
    PAYDUNYA_MODE = "test"

PAYDUNYA_MASTER_KEY = os.environ.get("PAYDUNYA_MASTER_KEY", "").strip()
PAYDUNYA_PRIVATE_KEY = os.environ.get("PAYDUNYA_PRIVATE_KEY", "").strip()
PAYDUNYA_TOKEN = os.environ.get("PAYDUNYA_TOKEN", "").strip()

PAYDUNYA_API_BASE_URL = (
    "https://app.paydunya.com/api/v1"
    if PAYDUNYA_MODE == "live"
    else "https://app.paydunya.com/sandbox-api/v1"
)
PAYDUNYA_TIMEOUT_SECONDES = 15


# --- PayDunya : essais locaux avec le faux serveur (jamais en production) ---
PAYDUNYA_URL_SITE = os.environ.get(
    "PAYDUNYA_URL_SITE",
    "https://depot-mamadou.pythonanywhere.com",
).strip()

if PAYDUNYA_MODE == "test" and os.environ.get("PAYDUNYA_FAUX_SERVEUR", "").strip():
    PAYDUNYA_API_BASE_URL = (
        os.environ["PAYDUNYA_FAUX_SERVEUR"].strip().rstrip("/")
        + "/sandbox-api/v1"
    )


# --- Interrupteur du paiement en ligne (desactive par defaut) ---
# Pour l'activer : PAYDUNYA_PAIEMENT_ACTIF=oui dans l'environnement du serveur.
PAYDUNYA_PAIEMENT_ACTIF = os.environ.get(
    "PAYDUNYA_PAIEMENT_ACTIF", ""
).strip().lower() in ("1", "true", "oui", "yes")


NGROK_HOST = "shading-untamed-curtsy.ngrok-free.dev"

if DEBUG:
    for hote in ("127.0.0.1", "localhost", NGROK_HOST):
        if hote not in ALLOWED_HOSTS:
            ALLOWED_HOSTS.append(hote)
    origine_ngrok = f"https://{NGROK_HOST}"
    if origine_ngrok not in CSRF_TRUSTED_ORIGINS:
        CSRF_TRUSTED_ORIGINS.append(origine_ngrok)

# Jeton API agent (lecture seule)
import os as _os
AGENT_API_TOKEN = _os.environ.get('AGENT_API_TOKEN', '')
