from django.contrib.auth import login, logout
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect

from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken

from .serializers import UtilisateurConnecteSerializer
from .serializers_mobile import ConnexionMobileSerializer
from .throttles import (
    ConnexionAdresseEmailThrottle,
    ConnexionAdresseThrottle,
)


DUREE_SESSION_WEB = 7 * 24 * 60 * 60


def donnees_session(request, utilisateur):
    return {
        "access": str(AccessToken.for_user(utilisateur)),
        "utilisateur": UtilisateurConnecteSerializer(utilisateur).data,
        "csrf": get_token(request),
    }


@method_decorator(never_cache, name="dispatch")
@method_decorator(csrf_protect, name="dispatch")
class BaseSessionWebAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]


class SessionWebAPIView(BaseSessionWebAPIView):
    throttle_classes = [
        ConnexionAdresseThrottle,
        ConnexionAdresseEmailThrottle,
    ]

    def get(self, request):
        return Response({"csrf": get_token(request)})

    def post(self, request):
        serializer = ConnexionMobileSerializer(
            data=request.data,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        utilisateur = serializer.validated_data["utilisateur"]

        login(request, utilisateur)
        request.session.set_expiry(DUREE_SESSION_WEB)

        return Response(donnees_session(request, utilisateur))


class RestaurerSessionWebAPIView(BaseSessionWebAPIView):
    authentication_classes = [SessionAuthentication]

    def post(self, request):
        utilisateur = request.user

        if not utilisateur.is_authenticated:
            return Response(
                {"code": "session_absente_ou_invalide"},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        return Response(donnees_session(request, utilisateur))


class FermerSessionWebAPIView(BaseSessionWebAPIView):
    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)