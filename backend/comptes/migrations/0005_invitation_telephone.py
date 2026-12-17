from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("comptes", "0004_telephone_client_unique"),
    ]

    operations = [
        migrations.AddField(
            model_name="invitationclient",
            name="telephone",
            field=models.CharField(blank=True, default="", max_length=30),
        ),
        migrations.AlterField(
            model_name="invitationclient",
            name="email",
            field=models.EmailField(blank=True, default="", max_length=254),
        ),
    ]
