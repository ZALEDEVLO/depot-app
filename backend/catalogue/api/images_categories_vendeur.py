from types import SimpleNamespace

from django.db.models import OuterRef, Subquery

from catalogue.models import ImageProduit
from catalogue.services.miniatures import assurer_miniature


def images_de_categorie(*, categorie_id, vendeur_id, publies_seulement=False):
    images = ImageProduit.objects.filter(
        produit__categorie_id=categorie_id,
        produit__vendeur_id=vendeur_id,
        produit__archive=False,
    )
    if publies_seulement:
        images = images.filter(produit__publie=True)
    return images.exclude(image="").order_by(
        "-est_principale", "produit__cree_le", "produit__id",
        "ordre_affichage", "cree_le", "id",
    )


def avec_image_representative(queryset, publies_seulement=False):
    images = images_de_categorie(
        categorie_id=OuterRef("pk"), vendeur_id=OuterRef("vendeur_id"),
        publies_seulement=publies_seulement,
    )
    return queryset.annotate(_image_produit_categorie=Subquery(images.values("image")[:1]))


def image_representative(categorie, request=None, publies_seulement=False, miniature=False):
    if hasattr(categorie, "_image_produit_categorie"):
        chemin = categorie._image_produit_categorie
    else:
        chemin = images_de_categorie(
            categorie_id=categorie.pk, vendeur_id=categorie.vendeur_id,
            publies_seulement=publies_seulement,
        ).values_list("image", flat=True).first()
    if chemin:
        storage = ImageProduit._meta.get_field("image").storage
        nom = chemin
        if miniature:
            nom = assurer_miniature(SimpleNamespace(name=chemin, storage=storage)) or chemin
        url = storage.url(nom)
    elif categorie.image:
        url = categorie.image.url
    else:
        return None
    return request.build_absolute_uri(url) if request is not None else url