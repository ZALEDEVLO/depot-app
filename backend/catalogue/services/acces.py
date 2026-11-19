from django.core.exceptions import PermissionDenied

from comptes.models import Utilisateur, Vendeur


def obtenir_vendeur_actif(*, acteur):
    if not getattr(acteur, "is_authenticated", False):
        raise PermissionDenied(
            "Vous devez être connecté avec un compte vendeur."
        )

    vendeur = (
        Vendeur.objects
        .select_related("utilisateur")
        .filter(
            utilisateur_id=acteur.pk,
            utilisateur__is_active=True,
            utilisateur__role=Utilisateur.Role.VENDEUR,
            statut_compte=Vendeur.StatutCompte.ACTIF,
        )
        .first()
    )

    if vendeur is None:
        raise PermissionDenied(
            "Cette opération est réservée au vendeur actif du dépôt."
        )

    return vendeur