from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from comptes.models import Client, Utilisateur, Vendeur


@method_decorator(never_cache, name="dispatch")
class IdentiteDepotClientAPIView(APIView):
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "head", "options"]

    def get(self, request):
        if request.user.role != Utilisateur.Role.CLIENT or not request.user.is_active:
            raise PermissionDenied("Cet espace est réservé aux clients connectés.")
        try:
            client = Client.objects.select_related("vendeur__utilisateur").get(utilisateur_id=request.user.pk)
        except Client.DoesNotExist as erreur:
            raise PermissionDenied("Le profil client est indisponible.") from erreur
        depot = client.vendeur
        if (depot.statut_compte != Vendeur.StatutCompte.ACTIF
                or not depot.utilisateur.is_active
                or depot.utilisateur.role != Utilisateur.Role.VENDEUR):
            raise PermissionDenied("Le dépôt est indisponible.")
        return Response({
            "id": str(request.user.pk), "role": Utilisateur.Role.CLIENT,
            "depot": {"nom_depot": depot.nom_depot, "telephone": depot.telephone, "adresse": depot.adresse},
        })
