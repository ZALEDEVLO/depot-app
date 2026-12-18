import hashlib
import json
import tempfile
import time
from pathlib import Path
from unittest import mock

from django.core import signing
from django.test import override_settings
from django.urls import NoReverseMatch, get_resolver, reverse
from rest_framework.test import APITestCase

SEL = 'application-android-telechargement'
CONTENU = b'apk-de-test-lien-signe'


def noms_espaces(resolveur, prefixe=''):
    for nom, (_, sous) in resolveur.namespace_dict.items():
        complet = prefixe + nom + ':'
        yield complet
        yield from noms_espaces(sous, complet)


def adresse(nom, **kwargs):
    for prefixe in [''] + list(noms_espaces(get_resolver())):
        try:
            return reverse(prefixe + nom, **kwargs)
        except NoReverseMatch:
            continue
    raise NoReverseMatch(nom)


class LienSigneApplicationAndroidTests(APITestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dossier = Path(self.tmp.name)
        self.sha = hashlib.sha256(CONTENU).hexdigest()
        (self.dossier / 'application.apk').write_bytes(CONTENU)
        meta = {
            'signature_verifiee': True,
            'package': 'com.zaledev.depot.test',
            'version': '9.9.9',
            'sha256': self.sha,
            'taille_octets': len(CONTENU),
        }
        (self.dossier / 'release.json').write_text(json.dumps(meta), encoding='utf-8')
        reglage = override_settings(ANDROID_RELEASE_DIR=self.dossier)
        reglage.enable()
        self.addCleanup(reglage.disable)

    def jeton(self, sha=None):
        return signing.dumps({'sha256': sha or self.sha}, salt=SEL)

    def telecharger(self, jeton):
        return self.client.get(adresse('application-android-telecharger-signe', args=[jeton]))

    def test_lien_refuse_sans_connexion(self):
        reponse = self.client.get(adresse('application-android-lien'))
        self.assertIn(reponse.status_code, (401, 403))

    def test_jeton_valide_envoie_l_apk(self):
        reponse = self.telecharger(self.jeton())
        self.assertEqual(reponse.status_code, 200)
        self.assertEqual(reponse['Content-Type'], 'application/vnd.android.package-archive')
        self.assertEqual(b''.join(reponse.streaming_content), CONTENU)

    def test_jeton_altere_est_refuse(self):
        jeton = self.jeton()
        self.assertEqual(self.telecharger(jeton[:-2] + 'xx').status_code, 404)

    def test_jeton_expire_est_refuse(self):
        jeton = self.jeton()
        avec_retard = time.time() + 301
        with mock.patch('django.core.signing.time.time', return_value=avec_retard):
            reponse = self.telecharger(jeton)
        self.assertEqual(reponse.status_code, 404)

    def test_jeton_d_une_ancienne_version_est_refuse(self):
        self.assertEqual(self.telecharger(self.jeton('a' * 64)).status_code, 404)

    def test_sans_apk_publie_le_jeton_est_refuse(self):
        (self.dossier / 'application.apk').unlink()
        self.assertEqual(self.telecharger(self.jeton()).status_code, 404)

    def test_jeton_d_un_autre_usage_est_refuse(self):
        autre = signing.dumps({'sha256': self.sha}, salt='autre-usage')
        self.assertEqual(self.telecharger(autre).status_code, 404)
