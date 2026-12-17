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

from catalogue.api.permissions import EstClientDuDepotActif
from commandes.models import Commande
from commandes.services.commande_services import (
    annuler_commande,
    creer_commande_depuis_panier,
)

from .pagination import CommandePagination
from .serializers import (
    AnnulerCommandeSerializer,
    CommandeClientSerializer,
    CreerCommandeSerializer,
)


class CommandeClientMixin:
    authentication_classes = [
        SessionAuthentication,
        JWTAuthentication,
    ]
    permission_classes = [EstClientDuDepotActif]

    def get_queryset(self):
        client = self.request.client_depot

        return (
            Commande.objects
            .filter(
                client_id=client.pk,
                vendeur_id=client.vendeur_id,
            )
            .prefetch_related("articles", "paiements")
            .order_by("-date_commande", "id")
        )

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


class MesCommandesAPIView(
    CommandeClientMixin,
    generics.ListCreateAPIView,
):
    serializer_class = CommandeClientSerializer
    pagination_class = CommandePagination

    def create(self, request, *args, **kwargs):
        serializer = CreerCommandeSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        commande = creer_commande_depuis_panier(
            acteur=request.user,
            **serializer.validated_data,
        )

        reponse = CommandeClientSerializer(
            commande,
            context=self.get_serializer_context(),
        )

        return Response(
            reponse.data,
            status=status.HTTP_201_CREATED,
        )


class MaCommandeDetailAPIView(
    CommandeClientMixin,
    generics.RetrieveAPIView,
):
    serializer_class = CommandeClientSerializer


class AnnulerMaCommandeAPIView(
    CommandeClientMixin,
    generics.GenericAPIView,
):
    serializer_class = AnnulerCommandeSerializer

    def post(self, request, *args, **kwargs):
        commande = self.get_object()

        serializer = self.get_serializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        commande = annuler_commande(
            acteur=request.user,
            commande_id=commande.pk,
            **serializer.validated_data,
        )

        reponse = CommandeClientSerializer(
            commande,
            context=self.get_serializer_context(),
        )

        return Response(
            reponse.data,
            status=status.HTTP_200_OK,
        )