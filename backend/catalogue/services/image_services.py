import uuid
import warnings
from io import BytesIO

from PIL import Image, UnidentifiedImageError

from django.core.exceptions import ObjectDoesNotExist, ValidationError
from django.db import transaction

from catalogue.models import ImageProduit, Produit

from .acces import obtenir_vendeur_actif
from .miniatures import assurer_miniature, nom_miniature


TAILLE_MAX_IMAGE = 5 * 1024 * 1024

EXTENSIONS_PAR_FORMAT = {
    "JPEG": ".jpg",
    "PNG": ".png",
    "WEBP": ".webp",
}


def _valider_fichier_image(fichier):
    if not fichier or not hasattr(fichier, "read"):
        raise ValidationError({
            "image": "Veuillez fournir un fichier image.",
        })

    try:
        fichier.seek(0)
        contenu = fichier.read(TAILLE_MAX_IMAGE + 1)
        fichier.seek(0)
    except (OSError, ValueError, AttributeError) as erreur:
        raise ValidationError({
            "image": "Le fichier image ne peut pas être lu.",
        }) from erreur

    if not contenu:
        raise ValidationError({
            "image": "Le fichier image est vide.",
        })

    if len(contenu) > TAILLE_MAX_IMAGE:
        raise ValidationError({
            "image": "L'image ne doit pas dépasser 5 Mio.",
        })

    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)

            with Image.open(BytesIO(contenu)) as image:
                format_image = image.format
                image.verify()

            with Image.open(BytesIO(contenu)) as image:
                image.load()

    except (
            UnidentifiedImageError,
            OSError,
            ValueError,
            SyntaxError,
            Image.DecompressionBombError,
            Image.DecompressionBombWarning,
    ) as erreur:
        raise ValidationError({
            "image": "Le fichier n'est pas une image valide.",
        }) from erreur

    if format_image not in EXTENSIONS_PAR_FORMAT:
        raise ValidationError({
            "image": "Formats autorisés : JPEG, PNG et WebP.",
        })

    return EXTENSIONS_PAR_FORMAT[format_image]


def _obtenir_produit_modifiable(*, acteur, produit_id):
    vendeur = obtenir_vendeur_actif(acteur=acteur)

    try:
        produit = (
            Produit.objects
            .select_for_update()
            .get(pk=produit_id, vendeur=vendeur)
        )
    except Produit.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Ce produit est introuvable dans votre dépôt."
        ) from erreur

    if produit.archive:
        raise ValidationError({
            "produit": "Les images d'un produit archivé ne peuvent pas être modifiées.",
        })

    return produit


@transaction.atomic
def ajouter_image_produit(
        *,
        acteur,
        produit_id,
        fichier,
        texte_alternatif="",
        ordre_affichage=0,
        est_principale=False,
):
    produit = _obtenir_produit_modifiable(
        acteur=acteur,
        produit_id=produit_id,
    )

    extension = _valider_fichier_image(fichier)

    principale = (
            est_principale
            or not produit.images.filter(est_principale=True).exists()
    )

    image = ImageProduit(
        produit=produit,
        image=fichier,
        texte_alternatif=texte_alternatif.strip(),
        ordre_affichage=ordre_affichage,
        est_principale=principale,
    )

    if principale:
        produit.images.filter(est_principale=True).update(
            est_principale=False,
        )

    image.full_clean()

    nom_fichier = f"{uuid.uuid4().hex}{extension}"

    try:
        fichier.seek(0)
        image.image.save(nom_fichier, fichier, save=False)
        image.save()
    except Exception:
        # Le stockage des fichiers ne suit pas le rollback SQL.
        if image.image and image.image._committed:
            image.image.storage.delete(image.image.name)
        raise

    assurer_miniature(image.image)

    return image


@transaction.atomic
def definir_image_principale(*, acteur, produit_id, image_id):
    produit = _obtenir_produit_modifiable(
        acteur=acteur,
        produit_id=produit_id,
    )

    try:
        image = ImageProduit.objects.get(
            pk=image_id,
            produit=produit,
        )
    except ImageProduit.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Cette image est introuvable pour ce produit."
        ) from erreur

    produit.images.filter(est_principale=True).exclude(
        pk=image.pk,
    ).update(
        est_principale=False,
    )

    image.est_principale = True
    image.full_clean()
    image.save(update_fields=["est_principale"])

    return image

@transaction.atomic
def supprimer_image_produit(*, acteur, produit_id, image_id):
    produit = _obtenir_produit_modifiable(
        acteur=acteur,
        produit_id=produit_id,
    )

    try:
        image = (
            ImageProduit.objects
            .select_for_update()
            .get(
                pk=image_id,
                produit=produit,
            )
        )
    except ImageProduit.DoesNotExist as erreur:
        raise ObjectDoesNotExist(
            "Cette image est introuvable pour ce produit."
        ) from erreur

    autres_images = produit.images.exclude(
        pk=image.pk,
    )

    if produit.publie and not autres_images.exists():
        raise ValidationError({
            "image": (
                "Impossible de supprimer la dernière image "
                "d'un produit publié. Masquez d'abord le produit."
            ),
        })

    etait_principale = image.est_principale

    nom_fichier = image.image.name
    stockage = image.image.storage

    image.delete()

    if etait_principale:
        remplacante = (
            produit.images
            .select_for_update()
            .order_by(
                "ordre_affichage",
                "cree_le",
                "id",
            )
            .first()
        )

        if remplacante is not None:
            produit.images.filter(
                est_principale=True,
            ).exclude(
                pk=remplacante.pk,
            ).update(
                est_principale=False,
            )

            remplacante.est_principale = True
            remplacante.full_clean()
            remplacante.save(
                update_fields=["est_principale"],
            )

    if nom_fichier:
        def supprimer_fichier_apres_commit():
            if not ImageProduit.objects.filter(
                    image=nom_fichier,
            ).exists():
                stockage.delete(nom_fichier)
                stockage.delete(nom_miniature(nom_fichier))

        transaction.on_commit(
            supprimer_fichier_apres_commit,
            robust=True,
        )