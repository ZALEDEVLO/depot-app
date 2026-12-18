from __future__ import annotations

import logging
from io import BytesIO
from pathlib import PurePosixPath

from django.core.files.base import ContentFile
from PIL import Image, ImageOps, UnidentifiedImageError

LARGEUR_MINIATURE = 600
QUALITE_MINIATURE = 85

journal = logging.getLogger(__name__)


def nom_miniature(nom_source):
    chemin = PurePosixPath(str(nom_source).replace("\\", "/"))
    return str(chemin.parent.parent / "miniatures" / f"{chemin.stem}_{LARGEUR_MINIATURE}.webp")


def assurer_miniature(champ_image):
    """Retourne le nom de la miniature (creee si besoin), ou None si impossible."""
    if not champ_image or not getattr(champ_image, "name", ""):
        return None

    stockage = champ_image.storage
    nom = nom_miniature(champ_image.name)

    try:
        if stockage.exists(nom):
            return nom

        with stockage.open(champ_image.name, "rb") as source:
            with Image.open(source) as original:
                image = ImageOps.exif_transpose(original)
                if image.mode in ("P", "LA", "PA") or "transparency" in image.info:
                    image = image.convert("RGBA")
                elif image.mode != "RGBA":
                    image = image.convert("RGB")
                image.thumbnail((LARGEUR_MINIATURE, LARGEUR_MINIATURE), Image.LANCZOS)
                tampon = BytesIO()
                image.save(tampon, "WEBP", quality=QUALITE_MINIATURE, method=4)

        return stockage.save(nom, ContentFile(tampon.getvalue()))
    except (OSError, ValueError, KeyError, UnidentifiedImageError) as erreur:
        journal.warning("Miniature impossible pour %s : %s", champ_image.name, erreur)
        return None
