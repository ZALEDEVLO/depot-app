from django.core.exceptions import (
    ObjectDoesNotExist,
    ValidationError as DjangoValidationError,
)

from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import (
    NotFound,
    ValidationError as APIValidationError,
)
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework_simplejwt.authentication import JWTAuthentication

from catalogue.api.permissions import EstClientDuDepotActif
from paniers.services.panier_services import (
    ajouter_produit,
    consulter_panier,
    modifier_quantite,
    retirer_ligne,
    vider_panier,
)

from .serializers import (
    AjouterProduitSerializer,
    ModifierQuantiteSerializer,
    PanierSerializer,
)


class PanierClientAPIView(APIView):
    authentication_classes = [
        SessionAuthentication,
        JWTAuthentication,
    ]
    permission_classes = [EstClientDuDepotActif]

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

    def reponse_panier(self, request, *, code=status.HTTP_200_OK):
        panier = consulter_panier(
            acteur=request.user,
        )

        serializer = PanierSerializer(
            instance=panier,
        )

        return Response(
            serializer.data,
            status=code,
        )


class MonPanierAPIView(PanierClientAPIView):

    def get(self, request):
        return self.reponse_panier(request)

    def delete(self, request):
        vider_panier(
            acteur=request.user,
        )

        return self.reponse_panier(request)


class AjouterLignePanierAPIView(PanierClientAPIView):

    def post(self, request):
        serializer = AjouterProduitSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        ajouter_produit(
            acteur=request.user,
            **serializer.validated_data,
        )

        return self.reponse_panier(
            request,
            code=status.HTTP_200_OK,
        )


class LignePanierAPIView(PanierClientAPIView):

    def patch(self, request, ligne_id):
        serializer = ModifierQuantiteSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        modifier_quantite(
            acteur=request.user,
            ligne_id=ligne_id,
            **serializer.validated_data,
        )

        return self.reponse_panier(request)

    def delete(self, request, ligne_id):
        retirer_ligne(
            acteur=request.user,
            ligne_id=ligne_id,
        )

        return self.reponse_panier(request)