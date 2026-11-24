from django.contrib.auth import logout
from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from comptes.services.profil_services import (
    changer_mot_de_passe, consulter_profil, modifier_nom_depot, modifier_profil,
)
from .serializers_profil import (
    ChangementMotDePasseSerializer, ModificationDepotSerializer, ModificationProfilSerializer,
)


def executer(service, **arguments):
    try:
        return service(**arguments)
    except DjangoPermissionDenied as erreur:
        raise PermissionDenied(str(erreur)) from erreur
    except DjangoValidationError as erreur:
        detail = erreur.message_dict if hasattr(erreur, "message_dict") else {"non_field_errors": erreur.messages}
        raise ValidationError(detail) from erreur


@method_decorator(never_cache, name="dispatch")
class BaseProfilAPIView(APIView):
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    permission_classes = [IsAuthenticated]


class MonProfilAPIView(BaseProfilAPIView):
    def get(self, request):
        return Response(executer(consulter_profil, acteur=request.user))

    def patch(self, request):
        serializer = ModificationProfilSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(executer(modifier_profil, acteur=request.user, donnees=serializer.validated_data))


class MonDepotAPIView(BaseProfilAPIView):
    def patch(self, request):
        serializer = ModificationDepotSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(executer(modifier_nom_depot, acteur=request.user, **serializer.validated_data))


class ChangerMotDePasseAPIView(BaseProfilAPIView):
    def post(self, request):
        serializer = ChangementMotDePasseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        executer(changer_mot_de_passe, acteur=request.user, **serializer.validated_data)
        logout(request)
        return Response({
            "detail": "Votre mot de passe a été modifié. Reconnectez-vous avec votre nouveau mot de passe.",
            "reconnexion_requise": True,
        })
