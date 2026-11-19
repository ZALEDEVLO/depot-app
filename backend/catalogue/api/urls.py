from django.urls import path

from .views import (
    CategorieClientListAPIView,
    ProduitClientDetailAPIView,
    ProduitClientListAPIView,
)


app_name = "catalogue_api"


urlpatterns = [
    path(
        "categories/",
        CategorieClientListAPIView.as_view(),
        name="categories",
    ),
    path(
        "produits/",
        ProduitClientListAPIView.as_view(),
        name="produits",
    ),
    path(
        "produits/<uuid:pk>/",
        ProduitClientDetailAPIView.as_view(),
        name="produit-detail",
    ),
]