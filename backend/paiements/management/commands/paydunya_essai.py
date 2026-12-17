from django.conf import settings
from django.core.management.base import BaseCommand, CommandError

from paiements.services import paydunya


class Command(BaseCommand):
    help = "Crée une facture de test PayDunya de 100 FCFA pour vérifier les clés et la connexion."

    def handle(self, *args, **options):
        if settings.PAYDUNYA_MODE != "test":
            raise CommandError("Cette commande est réservée au mode test.")

        site = "https://depot-mamadou.pythonanywhere.com"

        try:
            facture = paydunya.creer_facture(
                montant=100,
                description="Essai de connexion NAFORE DIAMA",
                url_retour=site + "/",
                url_annulation=site + "/",
                url_ipn=site + "/api/paiements/paydunya/ipn/",
            )
        except paydunya.PaydunyaErreur as erreur:
            raise CommandError(str(erreur)) from erreur

        self.stdout.write(f"Facture de test créée : {facture.token}")
        self.stdout.write(f"Page de paiement : {facture.url_paiement}")