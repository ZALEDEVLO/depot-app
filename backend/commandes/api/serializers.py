from rest_framework import serializers

from commandes.models import ArticleCommande, Commande
from paiements.services.resume import paiement_en_ligne_actif, resume_paiement


class CreerCommandeSerializer(serializers.Serializer):
    nom_destinataire = serializers.CharField(
        max_length=150,
    )

    telephone_contact = serializers.CharField(
        max_length=30,
    )

    commentaire_client = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=2000,
    )


class AnnulerCommandeSerializer(serializers.Serializer):
    motif = serializers.CharField(
        required=False,
        allow_blank=True,
        default="",
        max_length=2000,
    )


class ArticleCommandeClientSerializer(serializers.ModelSerializer):
    produit_id = serializers.UUIDField(
        read_only=True,
    )

    class Meta:
        model = ArticleCommande

        fields = (
            "id",
            "produit_id",
            "reference_produit",
            "nom_produit",
            "unite_vente",
            "quantite",
            "prix_unitaire",
            "total_ligne",
        )

        read_only_fields = fields


class CommandeClientSerializer(serializers.ModelSerializer):
    def to_representation(self, instance):
        donnees = super().to_representation(instance)
        donnees["paiement"] = resume_paiement(instance)
        donnees["paiement_en_ligne"] = paiement_en_ligne_actif()
        return donnees

    articles = ArticleCommandeClientSerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = Commande

        fields = (
            "id",
            "numero_commande",
            "statut",
            "mode_reception",
            "nom_destinataire",
            "telephone_contact",
            "adresse_livraison",
            "commentaire_client",
            "motif_refus_annulation",
            "sous_total",
            "frais_livraison",
            "total",
            "date_commande",
            "modifie_le",
            "articles",
        )

        read_only_fields = fields