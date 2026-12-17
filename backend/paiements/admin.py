from django.contrib import admin

from .models import PaiementPaydunya


@admin.register(PaiementPaydunya)
class PaiementPaydunyaAdmin(admin.ModelAdmin):
    list_display = ("commande", "montant", "statut", "mode", "cree_le", "paye_le")
    list_filter = ("statut", "mode")
    search_fields = ("commande__numero_commande", "token_facture")
    readonly_fields = [champ.name for champ in PaiementPaydunya._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False