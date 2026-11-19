from rest_framework.permissions import BasePermission

from administration.services.vendeur_services import (
    verifier_administrateur_actif,
)


class EstAdministrateurActif(BasePermission):
    def has_permission(self, request, view):
        verifier_administrateur_actif(
            acteur=request.user,
        )

        return True