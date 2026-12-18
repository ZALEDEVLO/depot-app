import time

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from paiements.faux_paydunya import FauxPaydunya


class Command(BaseCommand):
    help = "Lance un faux serveur PayDunya local pour tester le paiement sans le vrai sandbox."

    def add_arguments(self, parser):
        parser.add_argument("--port", type=int, default=9000)

    def handle(self, *args, **options):
        if settings.PAYDUNYA_MODE != "test":
            raise CommandError("Reserve au mode test.")

        if not (
                settings.PAYDUNYA_MASTER_KEY
                and settings.PAYDUNYA_PRIVATE_KEY
                and settings.PAYDUNYA_TOKEN
        ):
            raise CommandError(
                "Definissez PAYDUNYA_MASTER_KEY, PAYDUNYA_PRIVATE_KEY et "
                "PAYDUNYA_TOKEN avec des valeurs fictives."
            )

        port = options["port"]

        if not settings.PAYDUNYA_API_BASE_URL.startswith("http://127.0.0.1:%s/" % port):
            raise CommandError(
                "Definissez PAYDUNYA_FAUX_SERVEUR=http://127.0.0.1:%s avant de lancer "
                "les deux serveurs." % port
            )

        try:
            faux = FauxPaydunya(
                cle_maitre=settings.PAYDUNYA_MASTER_KEY,
                cle_privee=settings.PAYDUNYA_PRIVATE_KEY,
                jeton=settings.PAYDUNYA_TOKEN,
                port=port,
            )
        except OSError as erreur:
            raise CommandError("Port %s indisponible : %s" % (port, erreur)) from erreur

        faux.demarrer()
        self.stdout.write("Faux PayDunya en ecoute sur %s (Ctrl+C pour arreter)." % faux.url)

        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            faux.arreter()
            self.stdout.write("Arrete.")
