from rest_framework.permissions import BasePermission

from catalogue.services.acces import obtenir_vendeur_actif


class EstVendeurDuDepotActif(BasePermission):
    def has_permission(self, request, view):
        request.vendeur_depot = obtenir_vendeur_actif(
            acteur=request.user,
        )

        return True