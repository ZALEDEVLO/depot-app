import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.views.decorators.cache import never_cache

from rest_framework.exceptions import ValidationError as APIValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from comptes.services.identifiants import resoudre_email
from comptes.services.mot_de_passe_services import (
    MESSAGE_DEMANDE,
    demander_reinitialisation,
    reinitialiser_mot_de_passe,
)

from .serializers_reinitialisation import (
    ConfirmerReinitialisationSerializer,
    DemandeReinitialisationSerializer,
)
from .throttles import (
    ReinitialisationAdresseThrottle,
    ReinitialisationIdentifiantThrottle,
)

journal = logging.getLogger(__name__)


def _revoquer_jetons(uid):
    try:
        utilisateur_id = force_str(urlsafe_base64_decode(uid))

        for jeton in OutstandingToken.objects.filter(user_id=utilisateur_id):
            BlacklistedToken.objects.get_or_create(token=jeton)
    except Exception:
        journal.exception("Révocation des jetons impossible après réinitialisation.")


@method_decorator(never_cache, name="dispatch")
class DemandeReinitialisationAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [
        ReinitialisationAdresseThrottle,
        ReinitialisationIdentifiantThrottle,
    ]

    def post(self, request):
        serializer = DemandeReinitialisationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = resoudre_email(serializer.validated_data["identifiant"])

        try:
            demander_reinitialisation(email=email)
        except DjangoValidationError:
            pass
        except Exception:
            journal.exception("Envoi de l'e-mail de réinitialisation impossible.")

        return Response({"detail": MESSAGE_DEMANDE})


@method_decorator(never_cache, name="dispatch")
class ConfirmerReinitialisationAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ReinitialisationAdresseThrottle]

    def post(self, request):
        serializer = ConfirmerReinitialisationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        donnees = serializer.validated_data

        try:
            message = reinitialiser_mot_de_passe(
                uid=donnees["uid"],
                token=donnees["token"],
                nouveau_mot_de_passe=donnees["nouveau_mot_de_passe"],
                confirmation_mot_de_passe=donnees["confirmation_mot_de_passe"],
            )
        except DjangoValidationError as erreur:
            detail = (
                erreur.message_dict
                if hasattr(erreur, "message_dict")
                else {"non_field_errors": erreur.messages}
            )
            raise APIValidationError(detail=detail) from erreur

        _revoquer_jetons(donnees["uid"])

        return Response({"detail": message})
