from django.db import migrations


def renumeroter(apps, schema_editor):
    Commande = apps.get_model("commandes", "Commande")
    commandes = list(Commande.objects.order_by("date_commande", "id"))
    for commande in commandes:
        Commande.objects.filter(pk=commande.pk).update(numero_commande="TMP-" + commande.pk.hex)
    for rang, commande in enumerate(commandes, start=1):
        Commande.objects.filter(pk=commande.pk).update(numero_commande="CMD-%03d" % rang)


class Migration(migrations.Migration):
    dependencies = [("commandes", "0001_initial")]
    operations = [migrations.RunPython(renumeroter, migrations.RunPython.noop)]
