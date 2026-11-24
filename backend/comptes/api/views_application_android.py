import hashlib
import json
from pathlib import Path
import re

from django.conf import settings
from django.http import FileResponse
from django.utils.decorators import method_decorator
from django.views.decorators.cache import never_cache
from rest_framework.authentication import SessionAuthentication
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.authentication import JWTAuthentication
from comptes.models import Client, Utilisateur, Vendeur


def repertoire_android():
    return Path(getattr(settings, 'ANDROID_RELEASE_DIR', Path(__file__).resolve().parents[2] / 'distribution' / 'android'))


def version_disponible():
    dossier = repertoire_android()
    apk = dossier / 'application.apk'
    meta = dossier / 'release.json'
    if not apk.is_file() or not meta.is_file() or apk.is_symlink() or meta.is_symlink():
        return None
    try:
        donnees = json.loads(meta.read_text(encoding='utf-8-sig'))
        if (not isinstance(donnees, dict) or donnees.get('signature_verifiee') is not True
                or donnees.get('package') != 'com.zaledev.depot.test'
                or not isinstance(donnees.get('version'), str) or not donnees['version'].strip()
                or not re.fullmatch(r'[a-fA-F0-9]{64}', str(donnees.get('sha256', '')))
                or apk.stat().st_size != donnees.get('taille_octets')):
            return None
        hachage = hashlib.sha256()
        with apk.open('rb') as flux:
            for bloc in iter(lambda: flux.read(1048576), b''):
                hachage.update(bloc)
        digest = hachage.hexdigest()
        if digest != donnees['sha256'].lower():
            return None
        return {'disponible': True, 'version': donnees['version'], 'taille_octets': apk.stat().st_size, 'sha256': digest}
    except (OSError, ValueError, TypeError):
        return None


class BaseApplicationAndroidAPIView(APIView):
    authentication_classes = [SessionAuthentication, JWTAuthentication]
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'head', 'options']

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if request.user.role != Utilisateur.Role.CLIENT or not request.user.is_active:
            raise PermissionDenied('Cet espace est réservé aux clients connectés.')
        client = Client.objects.select_related('vendeur__utilisateur').filter(utilisateur_id=request.user.pk).first()
        if (client is None or client.vendeur.statut_compte != Vendeur.StatutCompte.ACTIF
                or not client.vendeur.utilisateur.is_active or client.vendeur.utilisateur.role != Utilisateur.Role.VENDEUR):
            raise PermissionDenied('Le dépôt est indisponible.')


@method_decorator(never_cache, name='dispatch')
class VersionApplicationAndroidAPIView(BaseApplicationAndroidAPIView):
    def get(self, request):
        return Response(version_disponible() or {'disponible': False})


@method_decorator(never_cache, name='dispatch')
class TelechargerApplicationAndroidAPIView(BaseApplicationAndroidAPIView):
    def get(self, request):
        if not version_disponible():
            raise NotFound('Aucun APK de diffusion disponible.')
        try:
            flux = (repertoire_android() / 'application.apk').open('rb')
        except OSError as erreur:
            raise NotFound('Le fichier est indisponible.') from erreur
        reponse = FileResponse(flux, as_attachment=True, filename='nafore-diama-android.apk', content_type='application/vnd.android.package-archive')
        reponse['X-Content-Type-Options'] = 'nosniff'
        return reponse
