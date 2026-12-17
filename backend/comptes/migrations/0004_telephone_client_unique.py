from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("comptes", "0003_normaliser_telephones"),
    ]

    operations = [
        migrations.AlterField(
            model_name="client",
            name="telephone",
            field=models.CharField(max_length=30, unique=True),
        ),
    ]
