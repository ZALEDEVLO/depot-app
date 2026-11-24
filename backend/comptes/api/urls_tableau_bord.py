from django.urls import path

from .views_tableau_bord import TableauBordVendeurAPIView

app_name = "tableau_bord_vendeur_api"

urlpatterns = [
    path("", TableauBordVendeurAPIView.as_view(), name="resume"),
]
