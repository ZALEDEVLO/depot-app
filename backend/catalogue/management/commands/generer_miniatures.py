import re
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.management.base import BaseCommand
from PIL import Image, ImageChops

from catalogue.models import ImageProduit
from catalogue.services.miniatures import (
    LARGEUR_MINIATURE,
    VERSION_MINIATURE,
    assurer_miniature,
    nom_miniature,
)

ANCIENNE_MINIATURE = re.compile(r"_\d+[a-z]?\.webp$")
SUFFIXE_COURANT = "_%d%s.webp" % (LARGEUR_MINIATURE, VERSION_MINIATURE)

COLONNES = 8
CELLULE = (150, 112)
ECART = 6
MAX_PLANCHE = 96
FOND_CADRE = (243, 245, 244)
NOM_PLANCHE = "planche-miniatures.jpg"


def construire_planche(stockage, noms):
    """Planche-contact : chaque miniature dans un cadre, comme dans le catalogue."""
    lignes = (len(noms) + COLONNES - 1) // COLONNES
    largeur = COLONNES * (CELLULE[0] + ECART) + ECART
    hauteur = lignes * (CELLULE[1] + ECART) + ECART
    planche = Image.new("RGB", (largeur, hauteur), (255, 255, 255))
    for numero, nom in enumerate(noms):
        cadre = Image.new("RGB", CELLULE, FOND_CADRE)
        try:
            with stockage.open(nom, "rb") as fichier, Image.open(fichier) as source:
                vignette = source.convert("RGB")
        except OSError:
            continue
        vignette.thumbnail((CELLULE[0] - 8, CELLULE[1] - 8), Image.LANCZOS)
        x = (CELLULE[0] - vignette.size[0]) // 2
        y = (CELLULE[1] - vignette.size[1]) // 2
        zone = cadre.crop((x, y, x + vignette.size[0], y + vignette.size[1]))
        cadre.paste(ImageChops.multiply(zone, vignette), (x, y))
        colonne, ligne = numero % COLONNES, numero // COLONNES
        planche.paste(cadre, (ECART + colonne * (CELLULE[0] + ECART), ECART + ligne * (CELLULE[1] + ECART)))
    tampon = BytesIO()
    planche.save(tampon, "JPEG", quality=88)
    return tampon.getvalue()


class Command(BaseCommand):
    help = "Cree les miniatures des photos de produits (--forcer pour les recreer)."

    def add_arguments(self, parser):
        parser.add_argument("--forcer", action="store_true", help="Recreer meme si elles existent.")
        parser.add_argument(
            "--planche", action="store_true",
            help="Cree aussi une planche-contact (media/planche-miniatures.jpg) pour controler le rendu.",
        )

    def handle(self, *args, **options):
        pretes = echecs = 0
        stockage = None
        noms = []

        for image in ImageProduit.objects.all().iterator():
            champ = image.image
            if not champ:
                continue
            stockage = champ.storage
            if options["forcer"]:
                try:
                    stockage.delete(nom_miniature(champ.name))
                except OSError:
                    pass
            nom = assurer_miniature(champ)
            if nom:
                pretes += 1
                noms.append(nom)
            else:
                echecs += 1

        anciennes = 0
        if stockage is not None:
            try:
                _, fichiers = stockage.listdir("produits/miniatures")
            except OSError:
                fichiers = []
            for nom in fichiers:
                if ANCIENNE_MINIATURE.search(nom) and not nom.endswith(SUFFIXE_COURANT):
                    stockage.delete("produits/miniatures/" + nom)
                    anciennes += 1

        self.stdout.write(
            "Miniatures pretes : %d, echecs : %d, anciennes supprimees : %d" % (pretes, echecs, anciennes)
        )

        if options["planche"] and stockage is not None and noms:
            if stockage.exists(NOM_PLANCHE):
                stockage.delete(NOM_PLANCHE)
            enregistre = stockage.save(NOM_PLANCHE, ContentFile(construire_planche(stockage, noms[:MAX_PLANCHE])))
            self.stdout.write("Planche-contact : %s" % stockage.url(enregistre))
