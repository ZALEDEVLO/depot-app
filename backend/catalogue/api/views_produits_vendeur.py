from rest_framework import filters, generics, status
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response

from catalogue.models import Produit
from catalogue.services.produit_services import definir_promotion, retirer_promotion
from .serializers_produits_vendeur import PromotionProduitSerializer
from catalogue.services.produit_services import (
    ajuster_stock,
    archiver_produit,
    creer_produit,
    masquer_produit,
    modifier_produit,
    publier_produit,
)

from .pagination import CataloguePagination
from .serializers_produits_vendeur import (
    AjusterStockSerializer,
    CreerProduitSerializer,
    EcritureProduitSerializer,
    FiltreProduitsVendeurSerializer,
    ProduitVendeurSerializer,
)
from .views_vendeur import CatalogueVendeurMixin


SERVICES_ACTIONS_PRODUIT = {
    "publier": publier_produit,
    "masquer": masquer_produit,
    "archiver": archiver_produit,
}


class ProduitVendeurMixin(CatalogueVendeurMixin):
    serializer_class = ProduitVendeurSerializer

    def get_queryset(self):
        return (
            Produit.objects
            .filter(
                vendeur_id=self.request.vendeur_depot.pk,
            )
            .select_related("categorie")
            .prefetch_related("images")
            .order_by("-cree_le", "id")
        )

    def reponse_produit(
            self,
            produit,
            *,
            code=status.HTTP_200_OK,
    ):
        produit = (
            Produit.objects
            .select_related("categorie")
            .prefetch_related("images")
            .get(
                pk=produit.pk,
                vendeur_id=self.request.vendeur_depot.pk,
            )
        )

        serializer = ProduitVendeurSerializer(
            produit,
            context=self.get_serializer_context(),
        )

        return Response(
            serializer.data,
            status=code,
        )


class ProduitsVendeurAPIView(
    ProduitVendeurMixin,
    generics.ListCreateAPIView,
):
    pagination_class = CataloguePagination
    filter_backends = [filters.SearchFilter]
    search_fields = ["nom", "reference"]

    def get_queryset(self):
        queryset = super().get_queryset()

        serializer = FiltreProduitsVendeurSerializer(
            data=self.request.query_params,
        )
        serializer.is_valid(raise_exception=True)

        filtres = serializer.validated_data

        if not filtres["inclure_archives"]:
            queryset = queryset.filter(
                archive=False,
            )

        if "categorie" in filtres:
            queryset = queryset.filter(
                categorie_id=filtres["categorie"],
            )

        return queryset

    def create(self, request, *args, **kwargs):
        serializer = CreerProduitSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        produit = creer_produit(
            acteur=request.user,
            **serializer.validated_data,
        )

        return self.reponse_produit(
            produit,
            code=status.HTTP_201_CREATED,
        )


class ProduitVendeurDetailAPIView(
    ProduitVendeurMixin,
    generics.GenericAPIView,
):
    def get(self, request, *args, **kwargs):
        produit = self.get_object()

        return self.reponse_produit(produit)

    def patch(self, request, *args, **kwargs):
        produit = self.get_object()

        serializer = EcritureProduitSerializer(
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)

        produit = modifier_produit(
            acteur=request.user,
            produit_id=produit.pk,
            **serializer.validated_data,
        )

        return self.reponse_produit(produit)


class ActionProduitVendeurAPIView(
    ProduitVendeurMixin,
    generics.GenericAPIView,
):
    action = None

    def post(self, request, *args, **kwargs):
        service = SERVICES_ACTIONS_PRODUIT.get(self.action)

        if service is None:
            raise MethodNotAllowed(request.method)

        produit = self.get_object()

        produit = service(
            acteur=request.user,
            produit_id=produit.pk,
        )

        return self.reponse_produit(produit)


class AjusterStockProduitAPIView(
    ProduitVendeurMixin,
    generics.GenericAPIView,
):
    def post(self, request, *args, **kwargs):
        produit = self.get_object()

        serializer = AjusterStockSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        produit = ajuster_stock(
            acteur=request.user,
            produit_id=produit.pk,
            **serializer.validated_data,
        )

        return self.reponse_produit(produit)


class PromotionProduitAPIView(ProduitVendeurMixin, generics.GenericAPIView):
    def post(self, request, *args, **kwargs):
        produit = self.get_object()
        serializer = PromotionProduitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        donnees = serializer.validated_data
        produit = definir_promotion(
            acteur=request.user,
            produit_id=produit.pk,
            pourcentage=donnees["pourcentage"],
            debut=donnees["debut"],
            fin=donnees["fin"],
        )
        return self.reponse_produit(produit)

    def delete(self, request, *args, **kwargs):
        produit = self.get_object()
        produit = retirer_promotion(acteur=request.user, produit_id=produit.pk)
        return self.reponse_produit(produit)
