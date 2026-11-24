from pathlib import Path

from django.http import FileResponse, Http404
from django.urls import re_path
from django.views.decorators.http import require_safe

from .urls import urlpatterns as backend_patterns

BUILD = Path(__file__).resolve().parents[2] / "frontend-web" / "browser"


@require_safe
def angular_file(request, filename="index.html"):
    root = BUILD.resolve()
    target = (root / filename).resolve()
    if not target.is_relative_to(root) or not target.is_file():
        raise Http404
    try:
        stream = target.open("rb")
    except (FileNotFoundError, IsADirectoryError) as exc:
        raise Http404 from exc

    content_type = (
        "application/manifest+json" if filename == "manifest.webmanifest" else None
    )
    response = FileResponse(stream, content_type=content_type)
    if filename in {"index.html", "manifest.webmanifest"}:
        response["Cache-Control"] = "no-cache"
    return response


urlpatterns = [
    *backend_patterns,
    re_path(
        r"^(?P<filename>(?:(?:main|chunk|polyfills)-[A-Za-z0-9_-]+\.js|"
        r"styles-[A-Za-z0-9_-]+\.css|favicon\.ico|manifest\.webmanifest|"
        r"icons/[A-Za-z0-9_-]+\.(?:png|svg|ico|webp)))$",
        angular_file,
    ),
    re_path(
        r"^(?!(?:api|admin|media|static|staticfiles|distribution)(?:/|$))"
        r"(?:[^./]+/)*[^./]*/?$",
        angular_file,
    ),
]
