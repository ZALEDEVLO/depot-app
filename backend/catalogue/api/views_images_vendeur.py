from rest_framework import generics, status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response

from catalogue.services.image_services import (
    ajouter_image_produit,
    definir_image_principale,
    supprimer_image_produit,
)

from .serializers import ImageProduitClientSerializer
from .serializers_images_vendeur import AjouterImageProduitSerializer
from .views_produits_vendeur import ProduitVendeurMixin


class AjouterImageProduitAPIView(
    ProduitVendeurMixin,
    generics.GenericAPIView,
):
    serializer_class = AjouterImageProduitSerializer
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, *args, **kwargs):
        produit = self.get_object()

        serializer = self.get_serializer(
            data=request.data,
        )
        serializer.is_valid(raise_exception=True)

        image = ajouter_image_produit(
            acteur=request.user,
            produit_id=produit.pk,
            **serializer.validated_data,
        )

        reponse = ImageProduitClientSerializer(
            image,
            context=self.get_serializer_context(),
        )

        return Response(
            reponse.data,
            status=status.HTTP_201_CREATED,
        )


class ImagePrincipaleProduitAPIView(
    ProduitVendeurMixin,
    generics.GenericAPIView,
):
    serializer_class = ImageProduitClientSerializer

    def post(self, request, *args, **kwargs):
        produit = self.get_object()

        image = definir_image_principale(
            acteur=request.user,
            produit_id=produit.pk,
            image_id=kwargs["image_id"],
        )

        reponse = self.get_serializer(
            image,
        )

        return Response(
            reponse.data,
            status=status.HTTP_200_OK,
        )

class SupprimerImageProduitAPIView(
    ProduitVendeurMixin,
    generics.GenericAPIView,
):
    def delete(self, request, *args, **kwargs):
        produit = self.get_object()

        supprimer_image_produit(
            acteur=request.user,
            produit_id=produit.pk,
            image_id=kwargs["image_id"],
        )

        return Response(
            status=status.HTTP_204_NO_CONTENT,
        )