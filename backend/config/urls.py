"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/5.2/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path

from django.contrib import admin
from django.urls import include, path


urlpatterns = [
    path(
        "api/vendeur/tableau-de-bord/",
        include("comptes.api.urls_tableau_bord"),
    ),
    path("admin/",
         admin.site.urls),

    path(
        "api/comptes/",
        include("comptes.api.urls"),
    ),
    path(
        "api/catalogue/",
        include("catalogue.api.urls"),
    ),
    path(
        "api/panier/",
        include("paniers.api.urls"),
    ),
    path(
        "api/commandes/",
        include("commandes.api.urls"),
    ),
    path(
        "api/vendeur/commandes/",
        include("commandes.api.urls_vendeur"),
    ),
    path(
        "api/vendeur/catalogue/",
        include("catalogue.api.urls_vendeur"),
    ),
    path(
        "api/administration/",
        include("administration.api.urls"),
    ),
    path(
        "api/vendeur/clients/",
        include("comptes.api.urls_vendeur"),
    ),
    path(
        "api/paiements/",
        include("paiements.urls"),
    ),
    path(
        "paiement/",
        include("paiements.urls_pages"),
    ),
    path(
        "api/agent/", include("agents.urls")
    ),
]

# Medias televerses : serveur Django local uniquement (DEBUG=True).
from django.conf import settings as _media_settings
from django.conf.urls.static import static as _media_static

if _media_settings.DEBUG:
    urlpatterns += _media_static(
        _media_settings.MEDIA_URL,
        document_root=_media_settings.MEDIA_ROOT,
    )
