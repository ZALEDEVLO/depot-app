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

from administration.services.vendeur_services import (
    modifier_vendeur,
    reactiver_vendeur,
    suspendre_vendeur,
)
from comptes.models import Vendeur
from comptes.services.vendeur_services import creer_vendeur

from .permissions import EstAdministrateurActif
from .serializers import (
    CreerVendeurAdministrationSerializer,
    ModifierVendeurAdministrationSerializer,
    VendeurAdministrationSerializer,
)


class AdministrationVendeurMixin:
    authentication_classes = [SessionAuthentication]
    permission_classes = [EstAdministrateurActif]

    def handle_exception(self, exc):
        if isinstance(exc, DjangoValidationError):
            detail = (
                exc.message_dict
                if hasattr(exc, "message_dict")
                else {"non_field_errors": exc.messages}
            )

            exc = APIValidationError(
                detail=detail,
            )

        elif isinstance(exc, ObjectDoesNotExist):
            exc = NotFound(
                detail=str(exc),
            )

        return super().handle_exception(exc)

    def reponse_vendeur(self, *, code=status.HTTP_200_OK):
        vendeur = (
            Vendeur.objects
            .select_related("utilisateur")
            .first()
        )

        if vendeur is None:
            raise NotFound(
                "Le dépôt ne possède pas encore de vendeur."
            )

        serializer = VendeurAdministrationSerializer(
            vendeur,
            context=self.get_serializer_context(),
        )

        return Response(
            serializer.data,
            status=code,
        )


class VendeurAdministrationAPIView(
    AdministrationVendeurMixin,
    generics.GenericAPIView,
):
    serializer_class = VendeurAdministrationSerializer

    def get(self, request):
        return self.reponse_vendeur()

    def post(self, request):
        serializer = CreerVendeurAdministrationSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        creer_vendeur(
            acteur=request.user,
            **serializer.validated_data,
        )

        return self.reponse_vendeur(
            code=status.HTTP_201_CREATED,
        )

    def patch(self, request):
        serializer = ModifierVendeurAdministrationSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        modifier_vendeur(
            acteur=request.user,
            **serializer.validated_data,
        )

        return self.reponse_vendeur()


class SuspendreVendeurAPIView(
    AdministrationVendeurMixin,
    generics.GenericAPIView,
):
    serializer_class = VendeurAdministrationSerializer

    def post(self, request):
        suspendre_vendeur(
            acteur=request.user,
        )

        return self.reponse_vendeur()


class ReactiverVendeurAPIView(
    AdministrationVendeurMixin,
    generics.GenericAPIView,
):
    serializer_class = VendeurAdministrationSerializer

    def post(self, request):
        reactiver_vendeur(
            acteur=request.user,
        )

        return self.reponse_vendeur()