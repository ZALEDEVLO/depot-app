from django.contrib.auth import (
    authenticate,
    login as ouvrir_session,
    logout as fermer_session,
)
from django.middleware.csrf import get_token
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect

from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .serializers import (
    ConnexionSerializer,
    UtilisateurConnecteSerializer,
)
from .throttles import (
    ConnexionAdresseEmailThrottle,
    ConnexionAdresseThrottle,
)


@method_decorator(never_cache, name="dispatch")
class CsrfAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            "csrfToken": get_token(request),
        })


@method_decorator(never_cache, name="dispatch")
@method_decorator(csrf_protect, name="dispatch")
class ConnexionAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [
        ConnexionAdresseThrottle,
        ConnexionAdresseEmailThrottle,
    ]

    def post(self, request):
        serializer = ConnexionSerializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        utilisateur = authenticate(
            request=request,
            email=serializer.validated_data["email"],
            password=serializer.validated_data["mot_de_passe"],
        )

        if utilisateur is None:
            return Response(
                {
                    "detail": (
                        "Adresse e-mail ou mot de passe incorrect."
                    ),
                },
                status=400,
            )

        ouvrir_session(
            request,
            utilisateur,
        )

        return Response({
            "detail": "Connexion réussie.",
            "utilisateur": UtilisateurConnecteSerializer(
                utilisateur,
            ).data,
            "csrfToken": get_token(request),
        })


@method_decorator(never_cache, name="dispatch")
class MoiAPIView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            UtilisateurConnecteSerializer(
                request.user,
            ).data,
        )


@method_decorator(never_cache, name="dispatch")
class DeconnexionAPIView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        fermer_session(request)

        return Response({
            "detail": "Déconnexion réussie.",
        })