from django.urls import path

from .views_vendeur import (
    ActionCommandeVendeurAPIView,
    CommandeVendeurDetailAPIView,
    CommandesVendeurListAPIView,
)


app_name = "commandes_vendeur_api"


urlpatterns = [
    path(
        "",
        CommandesVendeurListAPIView.as_view(),
        name="liste",
    ),
    path(
        "<uuid:pk>/",
        CommandeVendeurDetailAPIView.as_view(),
        name="detail",
    ),
    path(
        "<uuid:pk>/confirmer/",
        ActionCommandeVendeurAPIView.as_view(
            action="confirmer",
        ),
        name="confirmer",
    ),
    path(
        "<uuid:pk>/refuser/",
        ActionCommandeVendeurAPIView.as_view(
            action="refuser",
        ),
        name="refuser",
    ),
    path(
        "<uuid:pk>/annuler/",
        ActionCommandeVendeurAPIView.as_view(
            action="annuler",
        ),
        name="annuler",
    ),
    path(
        "<uuid:pk>/preparer/",
        ActionCommandeVendeurAPIView.as_view(
            action="preparer",
        ),
        name="preparer",
    ),
    path(
        "<uuid:pk>/prete/",
        ActionCommandeVendeurAPIView.as_view(
            action="prete",
        ),
        name="prete",
    ),
    path(
        "<uuid:pk>/terminer/",
        ActionCommandeVendeurAPIView.as_view(
            action="terminer",
        ),
        name="terminer",
    ),
]