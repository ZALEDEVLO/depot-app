from django.urls import path

from .views_retour import annule_paiement, retour_paiement

app_name = "paiements_pages"

urlpatterns = [
    path("retour/", retour_paiement, name="retour"),
    path("annule/", annule_paiement, name="annule"),
]