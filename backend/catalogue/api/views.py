from rest_framework import filters, generics, serializers
from rest_framework.authentication import SessionAuthentication

from rest_framework_simplejwt.authentication import JWTAuthentication

from catalogue.models import Categorie, Produit

from .pagination import CataloguePagination
from .permissions import EstClientDuDepotActif
from .serializers import (
    CategorieClientSerializer,
    ProduitClientSerializer,
)


class FiltreProduitsSerializer(serializers.Serializer):
    categorie = serializers.UUIDField(
        required=False,
    )


class CatalogueClientMixin:
    authentication_classes = [
        SessionAuthentication,
        JWTAuthentication,
    ]
    permission_classes = [EstClientDuDepotActif]
    pagination_class = CataloguePagination


class CategorieClientListAPIView(
    CatalogueClientMixin,
    generics.ListAPIView,
):
    serializer_class = CategorieClientSerializer

    def get_queryset(self):
        return (
            Categorie.objects
            .filter(
                vendeur_id=self.request.client_depot.vendeur_id,
                active=True,
            )
            .order_by(
                "ordre_affichage",
                "nom",
                "id",
            )
        )


class ProduitClientQuerysetMixin:

    def get_queryset(self):
        return (
            Produit.objects
            .filter(
                vendeur_id=self.request.client_depot.vendeur_id,
                categorie__vendeur_id=(
                    self.request.client_depot.vendeur_id
                ),
                categorie__active=True,
                publie=True,
                archive=False,
            )
            .select_related("categorie")
            .prefetch_related("images")
            .order_by("nom", "id")
        )


class ProduitClientListAPIView(
    CatalogueClientMixin,
    ProduitClientQuerysetMixin,
    generics.ListAPIView,
):
    serializer_class = ProduitClientSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ["nom", "reference"]

    def get_queryset(self):
        queryset = super().get_queryset()

        filtres = FiltreProduitsSerializer(
            data=self.request.query_params,
        )
        filtres.is_valid(raise_exception=True)

        categorie_id = filtres.validated_data.get("categorie")

        if categorie_id is not None:
            queryset = queryset.filter(
                categorie_id=categorie_id,
            )

        return queryset


class ProduitClientDetailAPIView(
    CatalogueClientMixin,
    ProduitClientQuerysetMixin,
    generics.RetrieveAPIView,
):
    serializer_class = ProduitClientSerializer