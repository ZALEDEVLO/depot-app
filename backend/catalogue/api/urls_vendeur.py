from django.urls import path

from .views_produits_vendeur import (
    ActionProduitVendeurAPIView,
    AjusterStockProduitAPIView,
    ProduitVendeurDetailAPIView,
    ProduitsVendeurAPIView,
)
from .views_vendeur import (
    ActionCategorieVendeurAPIView,
    CategorieVendeurDetailAPIView,
    CategoriesVendeurAPIView,
)

from .views_images_vendeur import (
    AjouterImageProduitAPIView,
    ImagePrincipaleProduitAPIView,
    SupprimerImageProduitAPIView,
)


from .views_produits_vendeur import PromotionProduitAPIView

app_name = "catalogue_vendeur_api"


urlpatterns = [
    path(
        "categories/",
        CategoriesVendeurAPIView.as_view(),
        name="categories",
    ),
    path(
        "categories/<uuid:pk>/",
        CategorieVendeurDetailAPIView.as_view(),
        name="categorie-detail",
    ),
    path(
        "categories/<uuid:pk>/activer/",
        ActionCategorieVendeurAPIView.as_view(
            activation=True,
        ),
        name="categorie-activer",
    ),
    path(
        "categories/<uuid:pk>/desactiver/",
        ActionCategorieVendeurAPIView.as_view(
            activation=False,
        ),
        name="categorie-desactiver",
    ),
    path(
        "produits/",
        ProduitsVendeurAPIView.as_view(),
        name="produits",
    ),
    path(
        "produits/<uuid:pk>/",
        ProduitVendeurDetailAPIView.as_view(),
        name="produit-detail",
    ),
    path(
        "produits/<uuid:pk>/publier/",
        ActionProduitVendeurAPIView.as_view(
            action="publier",
        ),
        name="produit-publier",
    ),
    path(
        "produits/<uuid:pk>/masquer/",
        ActionProduitVendeurAPIView.as_view(
            action="masquer",
        ),
        name="produit-masquer",
    ),
    path(
        "produits/<uuid:pk>/archiver/",
        ActionProduitVendeurAPIView.as_view(
            action="archiver",
        ),
        name="produit-archiver",
    ),
    path("produits/<uuid:pk>/promotion/", PromotionProduitAPIView.as_view(), name="produit-promotion"),
    path(
        "produits/<uuid:pk>/stock/",
        AjusterStockProduitAPIView.as_view(),
        name="produit-stock",
    ),
    path(
        "produits/<uuid:pk>/images/",
        AjouterImageProduitAPIView.as_view(),
        name="produit-images",
    ),
    path(
        "produits/<uuid:pk>/images/<uuid:image_id>/principale/",
        ImagePrincipaleProduitAPIView.as_view(),
        name="produit-image-principale",
    ),
    path(
        "produits/<uuid:pk>/images/<uuid:image_id>/",
        SupprimerImageProduitAPIView.as_view(),
        name="produit-image-detail",
    ),
]