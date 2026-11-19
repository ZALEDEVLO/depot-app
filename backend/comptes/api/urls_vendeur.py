from django.urls import path

from .views_clients_vendeur import (
    ClientVendeurDetailAPIView,
    ClientsVendeurListAPIView,
)


app_name = "clients_vendeur_api"


urlpatterns = [
    path(
        "",
        ClientsVendeurListAPIView.as_view(),
        name="liste",
    ),
    path(
        "<uuid:pk>/",
        ClientVendeurDetailAPIView.as_view(),
        name="detail",
    ),
]