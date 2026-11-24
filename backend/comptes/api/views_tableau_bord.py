from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication

from comptes.services.tableau_bord_services import consulter_tableau_bord
from .serializers_tableau_bord import TableauBordVendeurSerializer


@method_decorator(never_cache, name="dispatch")
class TableauBordVendeurAPIView(APIView):
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    permission_classes = [IsAuthenticated]
    http_method_names = ["get", "head", "options"]

    def get(self, request):
        try:
            donnees = consulter_tableau_bord(acteur=request.user)
        except DjangoPermissionDenied as erreur:
            raise PermissionDenied(str(erreur)) from erreur
        return Response(TableauBordVendeurSerializer(donnees).data)
