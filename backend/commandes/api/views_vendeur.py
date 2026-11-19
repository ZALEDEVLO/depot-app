from rest_framework import generics, status
from rest_framework.exceptions import MethodNotAllowed
from rest_framework.response import Response

from commandes.models import Commande
from commandes.services.commande_services import (
    annuler_commande,
    commencer_preparation,
    confirmer_commande,
    marquer_commande_prete,
    refuser_commande,
    terminer_retrait,
)

from .pagination import CommandePagination
from .permissions import EstVendeurDuDepotActif
from .serializers_vendeur import (
    ActionSansParametreSerializer,
    CommandeVendeurSerializer,
    FiltreCommandesVendeurSerializer,
    MotifVendeurSerializer,
)
from .views import CommandeClientMixin


SERVICES_ACTIONS_VENDEUR = {
    "confirmer": confirmer_commande,
    "refuser": refuser_commande,
    "annuler": annuler_commande,
    "preparer": commencer_preparation,
    "prete": marquer_commande_prete,
    "terminer": terminer_retrait,
}


class CommandeVendeurMixin(CommandeClientMixin):
    permission_classes = [EstVendeurDuDepotActif]

    def get_queryset(self):
        return (
            Commande.objects
            .filter(
                vendeur_id=self.request.vendeur_depot.pk,
            )
            .select_related(
                "client__utilisateur",
            )
            .prefetch_related(
                "articles",
            )
            .order_by(
                "-date_commande",
                "id",
            )
        )


class CommandesVendeurListAPIView(
    CommandeVendeurMixin,
    generics.ListAPIView,
):
    serializer_class = CommandeVendeurSerializer
    pagination_class = CommandePagination

    def get_queryset(self):
        queryset = super().get_queryset()

        serializer = FiltreCommandesVendeurSerializer(
            data=self.request.query_params,
        )
        serializer.is_valid(raise_exception=True)

        statut = serializer.validated_data.get("statut")

        if statut is not None:
            queryset = queryset.filter(
                statut=statut,
            )

        return queryset


class CommandeVendeurDetailAPIView(
    CommandeVendeurMixin,
    generics.RetrieveAPIView,
):
    serializer_class = CommandeVendeurSerializer


class ActionCommandeVendeurAPIView(
    CommandeVendeurMixin,
    generics.GenericAPIView,
):
    action = None

    def get_serializer_class(self):
        if self.action in ("refuser", "annuler"):
            return MotifVendeurSerializer

        return ActionSansParametreSerializer

    def post(self, request, *args, **kwargs):
        service = SERVICES_ACTIONS_VENDEUR.get(self.action)

        if service is None:
            raise MethodNotAllowed(request.method)

        commande = self.get_object()

        serializer = self.get_serializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        commande = service(
            acteur=request.user,
            commande_id=commande.pk,
            **serializer.validated_data,
        )

        # Recharge les relations utiles pour la réponse.
        commande = self.get_queryset().get(
            pk=commande.pk,
        )

        reponse = CommandeVendeurSerializer(
            commande,
            context=self.get_serializer_context(),
        )

        return Response(
            reponse.data,
            status=status.HTTP_200_OK,
        )