from rest_framework.permissions import BasePermission

from comptes.models import Client, Utilisateur, Vendeur


class EstClientDuDepotActif(BasePermission):
    message = (
        "Cette consultation nécessite un compte client "
        "et un dépôt actifs."
    )

    def has_permission(self, request, view):
        utilisateur = request.user

        if (
                not utilisateur.is_authenticated
                or not utilisateur.is_active
                or utilisateur.role != Utilisateur.Role.CLIENT
        ):
            return False

        client = (
            Client.objects
            .select_related("vendeur__utilisateur")
            .filter(
                utilisateur_id=utilisateur.pk,
                vendeur__statut_compte=Vendeur.StatutCompte.ACTIF,
                vendeur__utilisateur__is_active=True,
                vendeur__utilisateur__role=Utilisateur.Role.VENDEUR,
            )
            .first()
        )

        if client is None:
            return False

        request.client_depot = client

        return True