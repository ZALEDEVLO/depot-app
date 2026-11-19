from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from rest_framework import serializers, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from comptes.models import Utilisateur, Vendeur
from comptes.services.invitations_client import creer_invitation, lire_invitation


class EmailInvitationSerializer(serializers.Serializer):
    email = serializers.EmailField()


class JetonInvitationSerializer(serializers.Serializer):
    invitation = serializers.CharField(max_length=128)


@method_decorator(never_cache, name='dispatch')
class CreerInvitationClientAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if request.user.role != Utilisateur.Role.VENDEUR or not request.user.is_active:
            raise PermissionDenied()
        vendeur = Vendeur.objects.filter(
            utilisateur=request.user, statut_compte=Vendeur.StatutCompte.ACTIF,
        ).first()
        if vendeur is None:
            raise PermissionDenied()
        donnees = EmailInvitationSerializer(data=request.data)
        donnees.is_valid(raise_exception=True)
        try:
            jeton = creer_invitation(vendeur, donnees.validated_data['email'])
        except DjangoValidationError as erreur:
            raise ValidationError(erreur.message_dict) from erreur
        return Response({'chemin': f'/creer-un-compte#invitation={jeton}', 'expire_dans_heures': 48},
                        status=status.HTTP_201_CREATED)


@method_decorator(never_cache, name='dispatch')
@method_decorator(csrf_protect, name='dispatch')
class VerifierInvitationClientAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        donnees = JetonInvitationSerializer(data=request.data)
        donnees.is_valid(raise_exception=True)
        try:
            lien = lire_invitation(donnees.validated_data['invitation'])
        except DjangoValidationError as erreur:
            raise ValidationError(erreur.message_dict) from erreur
        if (lien.vendeur.statut_compte != Vendeur.StatutCompte.ACTIF
                or not lien.vendeur.utilisateur.is_active
                or lien.vendeur.utilisateur.role != Utilisateur.Role.VENDEUR):
            raise ValidationError({'depot': 'Les inscriptions sont actuellement indisponibles.'})
        return Response({'email': lien.email, 'nom_depot': lien.vendeur.nom_depot})
