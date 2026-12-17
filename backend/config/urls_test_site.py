from pathlib import Path

from django.http import FileResponse, Http404
from django.urls import re_path
from django.views.decorators.http import require_safe

from .urls import urlpatterns as backend_patterns

BUILD = Path(__file__).resolve().parents[2] / "frontend-web" / "browser"


@require_safe
def angular_file(request, filename="index.html"):
    try:
        stream = (BUILD / filename).open("rb")
    except FileNotFoundError as exc:
        raise Http404 from exc

    response = FileResponse(stream)
    if filename == "index.html":
        response["Cache-Control"] = "no-cache"
    return response


urlpatterns = [
    *backend_patterns,
    re_path(r"^(?P<filename>(?:(?:main|chunk)-[A-Za-z0-9_-]+\.js|styles-[A-Za-z0-9_-]+\.css|favicon\.ico))$", angular_file),
    re_path(r"^(?:|(?:connexion|creer-un-compte|mot-de-passe-oublie|reinitialiser-mot-de-passe|catalogue|panier|commandes|vendeur)(?:/[^./]+)*/?)$", angular_file),
]
