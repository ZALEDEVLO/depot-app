from django.conf import settings


def paiement_en_ligne_actif():
    return bool(getattr(settings, "PAYDUNYA_PAIEMENT_ACTIF", False))


def resume_paiement(commande):
    paiements = list(commande.paiements.all())

    if not paiements:
        return None

    paye = next((p for p in paiements if p.statut == "PAYE"), None)
    courant = paye or max(paiements, key=lambda p: (p.cree_le, str(p.pk)))

    return {
        "statut": courant.statut,
        "montant": courant.montant,
        "paye_le": courant.paye_le.isoformat() if courant.paye_le else None,
        "origine": "ESPECES" if courant.mode == "especes" else "PAYDUNYA",
    }
