from django.urls import include, path
from config.urls import urlpatterns as routes_habituelles

urlpatterns = [
    path("liaison/creditpro/", include("comptes.creditpro_sso.urls", namespace="creditpro_sso")),
    *routes_habituelles,
]
