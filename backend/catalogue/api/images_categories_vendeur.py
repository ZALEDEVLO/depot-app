from django.db.models import OuterRef, Subquery

from catalogue.models import ImageProduit


def images_de_categorie(*, categorie_id, vendeur_id):
    return (
        ImageProduit.objects.filter(
            produit__categorie_id=categorie_id,
            produit__vendeur_id=vendeur_id,
            produit__archive=False,
        )
        .exclude(image="")
        .order_by(
            "-est_principale", "produit__cree_le", "produit__id",
            "ordre_affichage", "cree_le", "id",
        )
    )


def avec_image_representative(queryset):
    images = images_de_categorie(
        categorie_id=OuterRef("pk"), vendeur_id=OuterRef("vendeur_id"),
    )
    return queryset.annotate(_image_produit_categorie=Subquery(images.values("image")[:1]))


def image_representative(categorie, request=None):
    if hasattr(categorie, "_image_produit_categorie"):
        chemin = categorie._image_produit_categorie
    else:
        chemin = images_de_categorie(
            categorie_id=categorie.pk, vendeur_id=categorie.vendeur_id,
        ).values_list("image", flat=True).first()
    if chemin:
        storage = ImageProduit._meta.get_field("image").storage
        url = storage.url(chemin)
    elif categorie.image:
        url = categorie.image.url
    else:
        return None
    return request.build_absolute_uri(url) if request is not None else url
