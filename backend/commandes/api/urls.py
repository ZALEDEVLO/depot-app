from django.urls import path

from .views import (
    AnnulerMaCommandeAPIView,
    MaCommandeDetailAPIView,
    MesCommandesAPIView,
)


app_name = "commandes_api"


urlpatterns = [
    path(
        "",
        MesCommandesAPIView.as_view(),
        name="mes-commandes",
    ),
    path(
        "<uuid:pk>/",
        MaCommandeDetailAPIView.as_view(),
        name="detail",
    ),
    path(
        "<uuid:pk>/annuler/",
        AnnulerMaCommandeAPIView.as_view(),
        name="annuler",
    ),
]