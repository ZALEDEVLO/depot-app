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
CORS_ALLOW_CREDENTIALS = False
