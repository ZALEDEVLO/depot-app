from pathlib import Path
from .settings import *

PROJECT_DIR = Path(__file__).resolve().parents[2]

SECRET_KEY = (PROJECT_DIR / ".django-secret-key").read_text(encoding="utf-8").strip()
DEBUG = False
ALLOWED_HOSTS = ["depot-mamadou.pythonanywhere.com"]
CSRF_TRUSTED_ORIGINS = ["https://depot-mamadou.pythonanywhere.com"]

SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": PROJECT_DIR / "db-depot-test.sqlite3",
    },
}

STATIC_ROOT = PROJECT_DIR / "staticfiles"

ROOT_URLCONF = "config.urls_test_site"
