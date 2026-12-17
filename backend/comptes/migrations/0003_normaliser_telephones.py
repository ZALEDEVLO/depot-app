from django.core.exceptions import ValidationError
from django.db import migrations

from comptes.telephone import normaliser_telephone


def normaliser(apps, schema_editor):
    Client = apps.get_model("comptes", "Client")
    numeros = {}

    for client in Client.objects.all().order_by("cree_le", "pk"):
        try:
            numero = normaliser_telephone(client.telephone)
        except ValidationError as erreur:
            raise RuntimeError(
                f"Client {client.pk} : numéro de téléphone invalide. "
                "Corrigez-le avant de relancer la migration."
            ) from erreur

        if numero in numeros:
            raise RuntimeError(
                f"Doublon de téléphone entre les clients {numeros[numero]} "
                f"et {client.pk}. Corrigez-les avant de relancer la migration."
            )

        numeros[numero] = client.pk

    for client in Client.objects.all():
        Client.objects.filter(pk=client.pk).update(
            telephone=normaliser_telephone(client.telephone),
        )


class Migration(migrations.Migration):

    dependencies = [
        ("comptes", "0002_invitation_client"),
    ]

    operations = [
        migrations.RunPython(normaliser, migrations.RunPython.noop),
    ]
