from django.core.exceptions import (
    ObjectDoesNotExist,
    ValidationError as DjangoValidationError,
)

from rest_framework import generics, status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import (
    NotFound,
    ValidationError as APIValidationError,
)
from rest_framework.response import Response

from rest_framework_simplejwt.authentication import JWTAuthentication

from catalogue.models import Categorie
from catalogue.services.categorie_services import (
    activer_categorie,
    creer_categorie,
    desactiver_categorie,
    modifier_categorie,
)
from commandes.api.permissions import EstVendeurDuDepotActif

from .images_categories_vendeur import avec_image_representative
from .pagination import CataloguePagination
from .serializers_vendeur import (
    CategorieVendeurSerializer,
    EcritureCategorieSerializer,
)


class CatalogueVendeurMixin:
    authentication_classes = [
        SessionAuthentication,
        JWTAuthentication,
    ]

    permission_classes = [
        EstVendeurDuDepotActif,
    ]

    def handle_exception(self, exc):
        if isinstance(exc, DjangoValidationError):
            if hasattr(exc, "message_dict"):
                detail = exc.message_dict
            else:
                detail = {
                    "non_field_errors": exc.messages,
                }

            exc = APIValidationError(
                detail=detail,
            )

        elif isinstance(exc, ObjectDoesNotExist):
            exc = NotFound(
                detail=str(exc),
            )

        return super().handle_exception(exc)


class CategorieVendeurMixin(CatalogueVendeurMixin):
    serializer_class = CategorieVendeurSerializer

    def get_queryset(self):
        return avec_image_representative(
            Categorie.objects
            .filter(
                vendeur_id=self.request.vendeur_depot.pk,
            )
            .order_by(
                "ordre_affichage",
                "nom",
                "id",
            )
        )

    def reponse_categorie(
            self,
            categorie,
            *,
            code=status.HTTP_200_OK,
    ):
        serializer = CategorieVendeurSerializer(
            categorie,
            context=self.get_serializer_context(),
        )

        return Response(
            serializer.data,
            status=code,
        )


class CategoriesVendeurAPIView(
    CategorieVendeurMixin,
    generics.ListCreateAPIView,
):
    pagination_class = CataloguePagination

    def create(self, request, *args, **kwargs):
        serializer = EcritureCategorieSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        categorie = creer_categorie(
            acteur=request.user,
            **serializer.validated_data,
        )

        return self.reponse_categorie(
            categorie,
            code=status.HTTP_201_CREATED,
        )


class CategorieVendeurDetailAPIView(
    CategorieVendeurMixin,
    generics.GenericAPIView,
):
    def get(self, request, *args, **kwargs):
        categorie = self.get_object()

        return self.reponse_categorie(categorie)

    def patch(self, request, *args, **kwargs):
        categorie = self.get_object()

        serializer = EcritureCategorieSerializer(
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)

        categorie = modifier_categorie(
            acteur=request.user,
            categorie_id=categorie.pk,
            **serializer.validated_data,
        )

        return self.reponse_categorie(categorie)

class ActionCategorieVendeurAPIView(
    CategorieVendeurMixin,
    generics.GenericAPIView,
):
    activation = True

    def post(self, request, *args, **kwargs):
        categorie = self.get_object()

        if self.activation:
            service = activer_categorie
        else:
            service = desactiver_categorie

        categorie = service(
            acteur=request.user,
            categorie_id=categorie.pk,
        )

        return self.reponse_categorie(categorie)
