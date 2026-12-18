import re

from django.core.management.base import BaseCommand

from catalogue.models import ImageProduit
from catalogue.services.miniatures import assurer_miniature, nom_miniature

ANCIENNE_MINIATURE = re.compile(r"_600\.webp$")


class Command(BaseCommand):
    help = "Cree les miniatures des photos de produits (--forcer pour les recreer)."

    def add_arguments(self, parser):
        parser.add_argument("--forcer", action="store_true", help="Recreer meme si elles existent.")

    def handle(self, *args, **options):
        pretes = echecs = 0
        stockage = None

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
            if assurer_miniature(champ):
                pretes += 1
            else:
                echecs += 1

        anciennes = 0
        if stockage is not None:
            try:
                _, fichiers = stockage.listdir("produits/miniatures")
            except OSError:
                fichiers = []
            for nom in fichiers:
                if ANCIENNE_MINIATURE.search(nom):
                    stockage.delete("produits/miniatures/" + nom)
                    anciennes += 1

        self.stdout.write(
            "Miniatures pretes : %d, echecs : %d, anciennes supprimees : %d" % (pretes, echecs, anciennes)
        )
