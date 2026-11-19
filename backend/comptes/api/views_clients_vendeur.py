from rest_framework import filters, generics
from rest_framework.authentication import SessionAuthentication

from rest_framework_simplejwt.authentication import JWTAuthentication

from comptes.models import Client, Utilisateur

from .pagination import ClientsVendeurPagination
from .permissions import EstVendeurDuDepotActif
from .serializers_clients_vendeur import ClientVendeurSerializer


class ClientsVendeurMixin:
    authentication_classes = [
        SessionAuthentication,
        JWTAuthentication,
    ]

    permission_classes = [
        EstVendeurDuDepotActif,
    ]

    serializer_class = ClientVendeurSerializer

    def get_queryset(self):
        return (
            Client.objects
            .filter(
                vendeur_id=self.request.vendeur_depot.pk,
                utilisateur__role=Utilisateur.Role.CLIENT,
            )
            .select_related(
                "utilisateur",
            )
            .order_by(
                "utilisateur__nom",
                "id",
            )
        )


class ClientsVendeurListAPIView(
    ClientsVendeurMixin,
    generics.ListAPIView,
):
    pagination_class = ClientsVendeurPagination

    filter_backends = [
        filters.SearchFilter,
    ]

    search_fields = [
        "utilisateur__nom",
        "utilisateur__email",
        "telephone",
    ]


class ClientVendeurDetailAPIView(
    ClientsVendeurMixin,
    generics.RetrieveAPIView,
):
    pass