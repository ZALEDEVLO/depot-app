"""Distribution Windows privee. La signature est attestee lors de la publication."""
import hashlib
import json
import os
from pathlib import Path
import re
import stat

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

from comptes.models import Utilisateur, Vendeur


def repertoire_desktop():
    return Path(getattr(settings, 'DESKTOP_RELEASE_DIR',
        Path(__file__).resolve().parents[2] / 'distribution' / 'desktop-windows'))


def ouvrir_regulier(chemin):
    descripteur = os.open(chemin, os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0) | getattr(os, 'O_BINARY', 0) | getattr(os, 'O_NONBLOCK', 0))
    try:
        if not stat.S_ISREG(os.fstat(descripteur).st_mode):
            raise OSError('Fichier non regulier.')
        return os.fdopen(descripteur, 'rb')
    except BaseException:
        os.close(descripteur)
        raise


def ouvrir_version_validee():
    """Renvoie le flux verifie et ses metadonnees publiques, sinon None.

    signature_verifiee est une attestation administrative, pas une verification
    Authenticode executee sous Linux. Seul le processus de publication autorise
    doit pouvoir ecrire le manifeste et le binaire. Aucun parametre HTTP ne
    choisit un chemin de fichier.
    """
    flux = None
    try:
        dossier = repertoire_desktop()
        executable, manifeste = dossier / 'application.exe', dossier / 'release.json'
        if dossier.is_symlink() or executable.is_symlink() or manifeste.is_symlink():
            return None
        with ouvrir_regulier(manifeste) as meta_flux:
            contenu = meta_flux.read(65537)
        if len(contenu) > 65536:
            return None
        donnees = json.loads(contenu.decode('utf-8-sig'))
        if not isinstance(donnees, dict):
            return None
        version, taille = donnees.get('version'), donnees.get('taille_octets')
        if (donnees.get('application') != 'NAFORE DIAMA'
                or donnees.get('plateforme') != 'windows'
                or donnees.get('architecture') != 'x64'
                or donnees.get('publiee') is not True
                or donnees.get('signature_verifiee') is not True
                or not isinstance(version, str) or len(version) > 64
                or re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?', version) is None
                or type(taille) is not int or taille < 2
                or not isinstance(donnees.get('sha256'), str)
                or re.fullmatch(r'[a-fA-F0-9]{64}', donnees['sha256']) is None):
            return None
        flux = ouvrir_regulier(executable)
        avant = os.fstat(flux.fileno())
        if avant.st_size != taille or flux.read(2) != b'MZ':
            flux.close()
            return None
        flux.seek(0)
        hachage = hashlib.sha256()
        for bloc in iter(lambda: flux.read(1048576), b''):
            hachage.update(bloc)
        apres = os.fstat(flux.fileno())
        digest = hachage.hexdigest()
        if (digest != donnees['sha256'].lower() or apres.st_size != avant.st_size
                or apres.st_mtime_ns != avant.st_mtime_ns):
            flux.close()
            return None
        flux.seek(0)
        return flux, {
            'disponible': True, 'version': version, 'taille_octets': taille,
            'sha256': digest, 'plateforme': 'windows', 'architecture': 'x64',
            'signature_verifiee': True,
        }
    except (OSError, ValueError, TypeError):
        if flux is not None and not flux.closed:
            flux.close()
        return None


class BaseApplicationDesktopAPIView(APIView):
    authentication_classes = [JWTAuthentication, SessionAuthentication]
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'head', 'options']

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        if not request.user.is_active or request.user.role != Utilisateur.Role.VENDEUR:
            raise PermissionDenied('Cet espace est réservé aux vendeurs connectés.')
        vendeur = Vendeur.objects.filter(utilisateur_id=request.user.pk).first()
        if vendeur is None or vendeur.statut_compte != Vendeur.StatutCompte.ACTIF:
            raise PermissionDenied('Le compte vendeur est indisponible.')


@method_decorator(never_cache, name='dispatch')
class VersionApplicationDesktopAPIView(BaseApplicationDesktopAPIView):
    def get(self, request):
        resultat = ouvrir_version_validee()
        if resultat is None:
            return Response({'disponible': False})
        flux, meta = resultat
        flux.close()
        return Response(meta)


@method_decorator(never_cache, name='dispatch')
class TelechargerApplicationDesktopAPIView(BaseApplicationDesktopAPIView):
    def get(self, request):
        resultat = ouvrir_version_validee()
        if resultat is None:
            raise NotFound('Aucune version Windows de diffusion disponible.')
        flux, meta = resultat
        try:
            reponse = FileResponse(flux, as_attachment=True,
                filename=f"NAFORE-DIAMA-{meta['version']}-x64-Setup.exe",
                content_type='application/octet-stream')
        except BaseException:
            flux.close()
            raise
        reponse['X-Content-Type-Options'] = 'nosniff'
        return reponse
