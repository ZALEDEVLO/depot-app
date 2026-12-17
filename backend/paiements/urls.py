from django.urls import path

from .views import (
    IpnPaydunyaAPIView,
    PayerMaCommandeAPIView,
    StatutPaiementAPIView,
)

app_name = "paiements_api"

urlpatterns = [
    path(
        "commandes/<uuid:pk>/payer/",
        PayerMaCommandeAPIView.as_view(),
        name="payer",
    ),
    path(
        "commandes/<uuid:pk>/statut/",
        StatutPaiementAPIView.as_view(),
        name="statut",
    ),
    path(
        "paydunya/ipn/",
        IpnPaydunyaAPIView.as_view(),
        name="ipn",
    ),
]