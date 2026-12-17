from rest_framework import generics
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from commandes.api.serializers_vendeur import CommandeVendeurSerializer
from commandes.api.views import CommandeClientMixin
from commandes.api.views_vendeur import CommandeVendeurMixin

from .serializers import ActionPaiementSerializer, PaiementClientSerializer
from .services import paydunya
from .services.especes import enregistrer_encaissement_especes
from .services.paiement_services import (
    adresses_paydunya,
    consulter_paiement,
    demarrer_paiement,
    traiter_notification_ipn,
)


def extraire_token(donnees):
    if not hasattr(donnees, "get"):
        return ""

    direct = donnees.get("data[invoice][token]")

    if isinstance(direct, str) and direct.strip():
        return direct.strip()

    contenu = donnees.get("data")

    if isinstance(contenu, dict):
        facture = contenu.get("invoice")

        if isinstance(facture, dict):
            token = facture.get("token")

            if isinstance(token, str) and token.strip():
                return token.strip()

    return ""


class PayerMaCommandeAPIView(CommandeClientMixin, generics.GenericAPIView):
    serializer_class = ActionPaiementSerializer

    def post(self, request, *args, **kwargs):
        commande = self.get_object()

        paiement = demarrer_paiement(
            acteur=request.user,
            commande_id=commande.pk,
            **adresses_paydunya(),
        )

        return Response(PaiementClientSerializer(paiement).data)


class StatutPaiementAPIView(CommandeClientMixin, generics.GenericAPIView):
    serializer_class = PaiementClientSerializer

    def get(self, request, *args, **kwargs):
        commande = self.get_object()
        paiement = consulter_paiement(commande=commande)

        return Response({
            "commande": commande.numero_commande,
            "paiement": (
                PaiementClientSerializer(paiement).data
                if paiement is not None
                else None
            ),
        })


class EncaisserEspecesAPIView(CommandeVendeurMixin, generics.GenericAPIView):
    serializer_class = ActionPaiementSerializer

    def post(self, request, *args, **kwargs):
        commande = self.get_object()

        enregistrer_encaissement_especes(
            acteur=request.user,
            commande_id=commande.pk,
        )

        commande = self.get_queryset().get(pk=commande.pk)

        return Response(
            CommandeVendeurSerializer(
                commande,
                context=self.get_serializer_context(),
            ).data
        )


class IpnPaydunyaAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    parser_classes = [FormParser, MultiPartParser, JSONParser]

    def post(self, request, *args, **kwargs):
        token = extraire_token(request.data)

        if not token:
            return Response({"detail": "Notification invalide."}, status=400)

        try:
            traiter_notification_ipn(token=token)
        except paydunya.PaydunyaErreur:
            return Response(
                {"detail": "Vérification momentanément impossible."},
                status=503,
            )

        return Response({"ok": True})
