from django.urls import path

from .views import (
    ReactiverVendeurAPIView,
    SuspendreVendeurAPIView,
    VendeurAdministrationAPIView,
)


app_name = "administration_api"


urlpatterns = [
    path(
        "vendeur/",
        VendeurAdministrationAPIView.as_view(),
        name="vendeur",
    ),
    path(
        "vendeur/suspendre/",
        SuspendreVendeurAPIView.as_view(),
        name="vendeur-suspendre",
    ),
    path(
        "vendeur/reactiver/",
        ReactiverVendeurAPIView.as_view(),
        name="vendeur-reactiver",
    ),
]