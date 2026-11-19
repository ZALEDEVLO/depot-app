from django.core.exceptions import (
    ValidationError as DjangoValidationError,
)
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect

from rest_framework import status
from rest_framework.exceptions import (
    ValidationError as APIValidationError,
)
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from comptes.services.invitations_client import inscrire_sur_invitation

from .serializers import UtilisateurConnecteSerializer
from .serializers_inscription import InscriptionClientSerializer


@method_decorator(never_cache, name="dispatch")
@method_decorator(csrf_protect, name="dispatch")
class InscriptionClientAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = InscriptionClientSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        donnees = dict(serializer.validated_data)
        donnees.pop("confirmation_mot_de_passe")

        try:
            client = inscrire_sur_invitation(
                **donnees,
            )
        except DjangoValidationError as erreur:
            detail = (
                erreur.message_dict
                if hasattr(erreur, "message_dict")
                else {"non_field_errors": erreur.messages}
            )

            raise APIValidationError(
                detail=detail,
            ) from erreur

        return Response(
            {
                "detail": (
                    "Inscription réussie. "
                    "Vous pouvez maintenant vous connecter."
                ),
                "utilisateur": UtilisateurConnecteSerializer(
                    client.utilisateur,
                ).data,
                "client": {
                    "id": str(client.pk),
                    "telephone": client.telephone,
                    "adresse": client.adresse,
                },
            },
            status=status.HTTP_201_CREATED,
        )