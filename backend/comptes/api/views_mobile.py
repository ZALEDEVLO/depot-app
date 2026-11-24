from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache

from rest_framework import status
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenRefreshView

from .serializers import UtilisateurConnecteSerializer
from .serializers_mobile import (
    ConnexionMobileSerializer,
    DeconnexionMobileSerializer,
    RenouvellementMobileSerializer,
)
from .throttles import (
    ConnexionAdresseEmailThrottle,
    ConnexionAdresseThrottle,
)


@method_decorator(never_cache, name="dispatch")
class ConnexionMobileAPIView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [AllowAny]
    throttle_classes = [
        ConnexionAdresseThrottle,
        ConnexionAdresseEmailThrottle,
    ]

    def post(self, request):
        serializer = ConnexionMobileSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)

        utilisateur = serializer.validated_data["utilisateur"]

        refresh = RefreshToken.for_user(
            utilisateur,
        )

        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "utilisateur": UtilisateurConnecteSerializer(
                    utilisateur,
                ).data,
            },
            status=status.HTTP_200_OK,
        )


@method_decorator(never_cache, name="dispatch")
class RenouvellementMobileAPIView(TokenRefreshView):
    authentication_classes = []
    permission_classes = [AllowAny]
    serializer_class = RenouvellementMobileSerializer


@method_decorator(never_cache, name="dispatch")
class MoiMobileAPIView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            UtilisateurConnecteSerializer(
                request.user,
            ).data,
        )


@method_decorator(never_cache, name="dispatch")
class DeconnexionMobileAPIView(APIView):
    authentication_classes = [JWTAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = DeconnexionMobileSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        try:
            refresh = RefreshToken(
                serializer.validated_data["refresh"],
            )
        except TokenError as erreur:
            raise InvalidToken(
                "Jeton de renouvellement invalide ou expiré."
            ) from erreur

        proprietaire_id = refresh.get(
            api_settings.USER_ID_CLAIM,
        )
        utilisateur_id = getattr(
            request.user,
            api_settings.USER_ID_FIELD,
        )

        if str(proprietaire_id) != str(utilisateur_id):
            raise PermissionDenied(
                "Ce jeton n’appartient pas à votre compte."
            )

        refresh.blacklist()

        return Response(
            {
                "detail": "Déconnexion mobile réussie.",
            },
            status=status.HTTP_200_OK,
        )