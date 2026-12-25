from django.urls import path

from . import views

app_name = "agents_api"

urlpatterns = [
    path("ventes/", views.VentesView.as_view()),
    path("stock-bas/", views.StockBasView.as_view()),
    path("produits/", views.ProduitsView.as_view()),
    path("commandes-en-attente/", views.CommandesEnAttenteView.as_view()),
    path("clients/", views.ClientsView.as_view()),
]
