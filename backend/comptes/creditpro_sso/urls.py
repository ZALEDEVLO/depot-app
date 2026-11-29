from django.urls import path
from .views import depart, retour

app_name = "creditpro_sso"
urlpatterns = [path("connexion/", depart, name="depart"), path("retour/", retour, name="retour")]
