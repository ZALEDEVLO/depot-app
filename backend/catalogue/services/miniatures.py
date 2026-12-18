from __future__ import annotations

import logging
from io import BytesIO
from pathlib import PurePosixPath

from django.core.files.base import ContentFile
from PIL import Image, ImageFilter, ImageOps, UnidentifiedImageError

LARGEUR_MINIATURE = 600
QUALITE_MINIATURE = 85
VERSION_MINIATURE = "c"
TAILLE_ANALYSE = 200
TOLERANCE_PAS = 14
TOLERANCE_FOND = 90
PART_FOND_MAX = 0.997
MARGE_SUJET = 0.12
PART_SUJET_MIN = 0.003
PART_RECADRAGE_MAX = 0.9
BLANC = (255, 255, 255)

journal = logging.getLogger(__name__)


def nom_miniature(nom_source):
    chemin = PurePosixPath(str(nom_source).replace("\\", "/"))
    return str(
        chemin.parent.parent / "miniatures"
        / f"{chemin.stem}_{LARGEUR_MINIATURE}{VERSION_MINIATURE}.webp"
    )


def _ecart(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])


def masque_fond(image):
    """Masque (255 = fond) des pixels relies au bord par une zone presque uniforme."""
    petite = image.copy()
    petite.thumbnail((TAILLE_ANALYSE, TAILLE_ANALYSE), Image.BILINEAR)
    largeur, hauteur = petite.size
    px = petite.load()

    bord = (
        [(x, 0) for x in range(largeur)] + [(x, hauteur - 1) for x in range(largeur)]
        + [(0, y) for y in range(hauteur)] + [(largeur - 1, y) for y in range(hauteur)]
    )
    couleurs = [px[x, y] for x, y in bord]
    fond = tuple(sorted(c[i] for c in couleurs)[len(couleurs) // 2] for i in range(3))

    vus = bytearray(largeur * hauteur)
    pile = []
    for x, y in bord:
        i = y * largeur + x
        if not vus[i] and _ecart(px[x, y], fond) <= TOLERANCE_FOND:
            vus[i] = 1
            pile.append((x, y))

    while pile:
        x, y = pile.pop()
        courant = px[x, y]
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if 0 <= nx < largeur and 0 <= ny < hauteur:
                i = ny * largeur + nx
                if vus[i]:
                    continue
                voisin = px[nx, ny]
                if _ecart(voisin, courant) <= TOLERANCE_PAS and _ecart(voisin, fond) <= TOLERANCE_FOND:
                    vus[i] = 1
                    pile.append((nx, ny))

    if sum(vus) > PART_FOND_MAX * len(vus):
        return None
    return Image.frombytes("L", (largeur, hauteur), bytes(vus)).point(lambda v: 255 * v)


def recadrer_sur_le_sujet(image):
    """Recadre autour du produit quand il est petit au milieu d'un grand fond uni."""
    masque = masque_fond(image)
    if masque is None:
        return image
    sujet = masque.point(lambda v: 0 if v else 255).filter(ImageFilter.MinFilter(3))
    boite = sujet.getbbox()
    if boite is None:
        return image
    largeur, hauteur = sujet.size
    x0, y0, x1, y1 = boite
    if (x1 - x0) * (y1 - y0) < PART_SUJET_MIN * largeur * hauteur:
        return image
    if (x1 - x0) >= PART_RECADRAGE_MAX * largeur and (y1 - y0) >= PART_RECADRAGE_MAX * hauteur:
        return image
    marge_x = max(2, (x1 - x0) * MARGE_SUJET)
    marge_y = max(2, (y1 - y0) * MARGE_SUJET)
    ex = image.size[0] / largeur
    ey = image.size[1] / hauteur
    gauche = max(0, int((x0 - marge_x) * ex))
    haut = max(0, int((y0 - marge_y) * ey))
    droite = min(image.size[0], int((x1 + marge_x) * ex))
    bas = min(image.size[1], int((y1 + marge_y) * ey))
    if droite - gauche < 8 or bas - haut < 8:
        return image
    return image.crop((gauche, haut, droite, bas))


def uniformiser_fond(image):
    """Remplace le fond d'origine (gris, degrade, ombre) par du blanc pur."""
    masque = masque_fond(image)
    if masque is None:
        return image
    masque = masque.resize(image.size, Image.BILINEAR)
    masque = masque.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1))
    return Image.composite(Image.new("RGB", image.size, BLANC), image, masque)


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
                if image.mode in ("P", "LA", "PA", "RGBA") or "transparency" in image.info:
                    image = image.convert("RGBA")
                    image = Image.alpha_composite(Image.new("RGBA", image.size, BLANC + (255,)), image)
                image = image.convert("RGB")
                image = recadrer_sur_le_sujet(image)
                image.thumbnail((LARGEUR_MINIATURE, LARGEUR_MINIATURE), Image.LANCZOS)
                image = uniformiser_fond(image)
                tampon = BytesIO()
                image.save(tampon, "WEBP", quality=QUALITE_MINIATURE, method=4)

        return stockage.save(nom, ContentFile(tampon.getvalue()))
    except (OSError, ValueError, KeyError, UnidentifiedImageError) as erreur:
        journal.warning("Miniature impossible pour %s : %s", champ_image.name, erreur)
        return None
