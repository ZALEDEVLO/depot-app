from django.db.models import Count, Q

from catalogue.models import Categorie, Produit
from catalogue.services.acces import obtenir_vendeur_actif
from commandes.models import Commande
from comptes.models import Client, Utilisateur


def consulter_tableau_bord(*, acteur):
    vendeur = obtenir_vendeur_actif(acteur=acteur)
    commandes = Commande.objects.filter(vendeur_id=vendeur.pk)
    compteurs_commandes = commandes.aggregate(
        en_attente=Count("id", filter=Q(statut=Commande.Statut.EN_ATTENTE)),
        traitees=Count("id", filter=Q(statut=Commande.Statut.CONFIRMEE)),
    )
    commandes_a_traiter = (
        commandes.filter(statut=Commande.Statut.EN_ATTENTE)
        .select_related("client__utilisateur")
        .order_by("date_commande", "id")[:5]
    )
    return {
        "nombre_clients": Client.objects.filter(
            vendeur_id=vendeur.pk,
            utilisateur__role=Utilisateur.Role.CLIENT,
        ).count(),
        "nombre_categories": Categorie.objects.filter(vendeur_id=vendeur.pk).count(),
        "nombre_produits": Produit.objects.filter(vendeur_id=vendeur.pk, archive=False).count(),
        "nombre_commandes_en_attente": compteurs_commandes["en_attente"],
        "nombre_commandes_traitees": compteurs_commandes["traitees"],
        "commandes_a_traiter": commandes_a_traiter,
    }
