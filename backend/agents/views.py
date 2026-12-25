from datetime import date

from django.db.models import Count, F, Q, Sum
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from catalogue.models import Produit
from commandes.models import Commande
from comptes.models import Client, Vendeur

from .permissions import JetonAgentValide

# À vérifier avec : python manage.py shell -c "from commandes.models import Commande as C; print([s.value for s in C.Statut])"
STATUT_EN_ATTENTE = "EN_ATTENTE"
STATUTS_EXCLUS_VENTES = ("REFUSEE", "ANNULEE")


class BaseAgentView(APIView):
    authentication_classes = []
    permission_classes = [JetonAgentValide]


def _depot():
    return Vendeur.objects.filter(statut_compte="ACTIF").first()


def _date(valeur, defaut):
    try:
        return date.fromisoformat(valeur) if valeur else defaut
    except ValueError:
        return defaut


class VentesView(BaseAgentView):
    def get(self, request):
        aujourdhui = timezone.localdate()
        du = _date(request.query_params.get("du"), aujourdhui)
        au = _date(request.query_params.get("au"), du)
        qs = Commande.objects.filter(
            vendeur=_depot(),
            date_commande__date__gte=du,
            date_commande__date__lte=au,
        )
        valides = qs.exclude(statut__in=STATUTS_EXCLUS_VENTES)
        total = valides.aggregate(nb=Count("id"), montant=Sum("total"))
        par_statut = [
            {"statut": l["statut"], "nombre": l["nb"], "montant": str(l["montant"] or 0)}
            for l in qs.values("statut").annotate(nb=Count("id"), montant=Sum("total")).order_by("statut")
        ]
        return Response({
            "du": du.isoformat(), "au": au.isoformat(), "devise": "FCFA",
            "commandes_valides": total["nb"],
            "montant_valide": str(total["montant"] or 0),
            "par_statut": par_statut,
        })


class StockBasView(BaseAgentView):
    def get(self, request):
        produits = (
            Produit.objects.filter(vendeur=_depot(), archive=False, stock__lte=F("seuil_alerte_stock"))
            .order_by("stock")[:50]
        )
        return Response({"produits": [
            {"reference": p.reference, "nom": p.nom, "stock": str(p.stock),
             "seuil": str(p.seuil_alerte_stock), "unite": p.unite_vente}
            for p in produits
        ]})


class ProduitsView(BaseAgentView):
    def get(self, request):
        q = request.query_params.get("q", "").strip()[:80]
        qs = Produit.objects.filter(vendeur=_depot(), archive=False)
        if q:
            qs = qs.filter(Q(nom__icontains=q) | Q(reference__icontains=q))
        return Response({"produits": [
            {"reference": p.reference, "nom": p.nom, "prix": str(p.prix),
             "stock": str(p.stock), "unite": p.unite_vente, "publie": p.publie}
            for p in qs.order_by("nom")[:20]
        ]})


class CommandesEnAttenteView(BaseAgentView):
    def get(self, request):
        qs = (
            Commande.objects.filter(vendeur=_depot(), statut=STATUT_EN_ATTENTE)
            .select_related("client__utilisateur")
            .annotate(nb_articles=Count("articles"))
            .order_by("-date_commande")[:30]
        )
        return Response({"commandes": [
            {"numero": c.numero_commande, "client": c.client.utilisateur.nom,
             "total": str(c.total), "date": c.date_commande.isoformat(),
             "articles": c.nb_articles}
            for c in qs
        ]})


class ClientsView(BaseAgentView):
    def get(self, request):
        q = request.query_params.get("q", "").strip()[:80]
        qs = Client.objects.filter(vendeur=_depot()).select_related("utilisateur")
        if q:
            qs = qs.filter(Q(utilisateur__nom__icontains=q) | Q(telephone__icontains=q))
        return Response({"clients": [
            {"nom": c.utilisateur.nom, "telephone": c.telephone}
            for c in qs.order_by("utilisateur__nom")[:20]
        ]})