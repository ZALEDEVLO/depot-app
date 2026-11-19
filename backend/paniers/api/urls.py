from django.urls import path

from .views import (
    AjouterLignePanierAPIView,
    LignePanierAPIView,
    MonPanierAPIView,
)


app_name = "paniers_api"


urlpatterns = [
    path(
        "",
        MonPanierAPIView.as_view(),
        name="mon-panier",
    ),
    path(
        "lignes/",
        AjouterLignePanierAPIView.as_view(),
        name="ajouter-ligne",
    ),
    path(
        "lignes/<uuid:ligne_id>/",
        LignePanierAPIView.as_view(),
        name="ligne",
    ),
]