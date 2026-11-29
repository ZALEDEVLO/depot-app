import hashlib
import json
from pathlib import Path
import tempfile
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import AccessToken
from comptes.models import Client, Utilisateur, Vendeur


class ApplicationDesktopAPITests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.vu = Utilisateur.objects.create_user(email='desktop-vendeur@example.com',
            password='Depot!9-Test72', nom='Vendeur', role=Utilisateur.Role.VENDEUR)
        cls.vendeur = Vendeur.objects.create(utilisateur=cls.vu, nom_depot='Depot',
            telephone='770000011', adresse='Dakar')
        cls.cu = Utilisateur.objects.create_user(email='desktop-client@example.com',
            password='Depot!9-Test72', nom='Client', role=Utilisateur.Role.CLIENT)
        Client.objects.create(utilisateur=cls.cu, vendeur=cls.vendeur, telephone='770000012')

    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.dossier = Path(self.temp.name)
        config = override_settings(DESKTOP_RELEASE_DIR=self.dossier)
        config.enable()
        self.addCleanup(config.disable)
        self.client.force_authenticate(self.vu)
        self.url = reverse('comptes_api:application-desktop')
        self.url_exe = reverse('comptes_api:application-desktop-telecharger')

    def publier_fixture(self):
        # Donnees synthetiques : ni executable utilisable, ni signature reelle.
        contenu = b'MZ fixture pour tests API seulement'
        (self.dossier / 'application.exe').write_bytes(contenu)
        meta = {'application': 'NAFORE DIAMA', 'plateforme': 'windows',
            'architecture': 'x64', 'publiee': True, 'signature_verifiee': True,
            'version': '1.0.0', 'taille_octets': len(contenu),
            'sha256': hashlib.sha256(contenu).hexdigest()}
        self.ecrire_meta(meta)
        return meta

    def ecrire_meta(self, meta):
        (self.dossier / 'release.json').write_text(json.dumps(meta), encoding='utf-8')

    def indisponible(self):
        self.assertEqual(self.client.get(self.url).data, {'disponible': False})
        self.assertEqual(self.client.get(self.url_exe).status_code, 404)

    def test_aucune_publication_par_defaut(self):
        self.indisponible()

    def test_anonyme_refuse_sur_les_deux_routes(self):
        self.client.force_authenticate(user=None)
        for url in [self.url, self.url_exe]:
            self.assertIn(self.client.get(url).status_code, [401, 403])

    def test_client_refuse_sur_les_deux_routes(self):
        self.client.force_authenticate(self.cu)
        for url in [self.url, self.url_exe]:
            self.assertEqual(self.client.get(url).status_code, 403)

    def test_vendeur_suspendu_refuse_sur_les_deux_routes(self):
        self.vendeur.statut_compte = Vendeur.StatutCompte.SUSPENDU
        self.vendeur.save()
        for url in [self.url, self.url_exe]:
            self.assertEqual(self.client.get(url).status_code, 403)

    def test_utilisateur_inactif_refuse(self):
        self.vu.is_active = False
        self.vu.save()
        for url in [self.url, self.url_exe]:
            self.assertEqual(self.client.get(url).status_code, 403)

    def test_vendeur_sans_fiche_refuse(self):
        u = Utilisateur.objects.create_user(email='sans-fiche@example.com',
            password='Depot!9-Test72', nom='Sans fiche', role=Utilisateur.Role.VENDEUR)
        self.client.force_authenticate(u)
        for url in [self.url, self.url_exe]:
            self.assertEqual(self.client.get(url).status_code, 403)

    def test_metadonnees_publiques_sans_chemin(self):
        self.publier_fixture()
        r = self.client.get(self.url)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(set(r.data), {'disponible', 'version', 'taille_octets',
            'sha256', 'plateforme', 'architecture', 'signature_verifiee'})
        self.assertTrue(r.data['disponible'])
        self.assertNotIn(str(self.dossier), json.dumps(r.data))

    def test_executable_en_piece_jointe(self):
        self.publier_fixture()
        r = self.client.get(self.url_exe)
        self.assertEqual(r.status_code, 200)
        self.assertIn('attachment', r['Content-Disposition'])
        self.assertIn('NAFORE-DIAMA-1.0.0-x64-Setup.exe', r['Content-Disposition'])
        self.assertEqual(r['Content-Type'], 'application/octet-stream')
        self.assertEqual(r['X-Content-Type-Options'], 'nosniff')
        self.assertEqual(b''.join(r.streaming_content), b'MZ fixture pour tests API seulement')
        r.close()

    def test_aucun_choix_du_fichier_par_parametre(self):
        self.publier_fixture()
        r = self.client.get(self.url_exe, {'fichier': '../../secret'})
        self.assertEqual(b''.join(r.streaming_content), b'MZ fixture pour tests API seulement')
        r.close()

    def test_fichier_altere_meme_taille_refuse(self):
        self.publier_fixture()
        chemin = self.dossier / 'application.exe'
        contenu = chemin.read_bytes()
        chemin.write_bytes(contenu[:-1] + b'!')
        self.indisponible()

    def test_taille_incorrecte_refusee(self):
        meta = self.publier_fixture()
        meta['taille_octets'] += 1
        self.ecrire_meta(meta)
        self.indisponible()

    def test_manifeste_invalide_refuse(self):
        self.publier_fixture()
        (self.dossier / 'release.json').write_text('{')
        self.indisponible()

    def test_manifeste_trop_volumineux_refuse(self):
        self.publier_fixture()
        (self.dossier / 'release.json').write_bytes(b' ' * 65537)
        self.indisponible()

    def test_signature_non_validee_refusee(self):
        meta = self.publier_fixture()
        meta['signature_verifiee'] = False
        self.ecrire_meta(meta)
        self.indisponible()

    def test_version_non_publiee_refusee(self):
        meta = self.publier_fixture()
        meta['publiee'] = False
        self.ecrire_meta(meta)
        self.indisponible()

    def test_metadonnees_incorrectes_refusees(self):
        for cle, valeur in [('application', 'Autre'), ('plateforme', 'linux'),
                ('architecture', 'arm64'), ('version', '../../secret'),
                ('version', ''), ('signature_verifiee', 'true'),
                ('publiee', 1), ('taille_octets', True), ('sha256', 'invalide')]:
            with self.subTest(cle=cle, valeur=valeur):
                meta = self.publier_fixture()
                meta[cle] = valeur
                self.ecrire_meta(meta)
                self.indisponible()

    def test_entete_non_windows_refuse(self):
        contenu = b'XX fichier non Windows'
        meta = self.publier_fixture()
        (self.dossier / 'application.exe').write_bytes(contenu)
        meta.update(taille_octets=len(contenu), sha256=hashlib.sha256(contenu).hexdigest())
        self.ecrire_meta(meta)
        self.indisponible()

    def test_lien_symbolique_refuse(self):
        self.publier_fixture()
        chemin = self.dossier / 'application.exe'
        original = self.dossier / 'original.exe'
        chemin.rename(original)
        try:
            chemin.symlink_to(original)
        except (OSError, NotImplementedError):
            self.skipTest('Liens symboliques non autorises sur cet ordinateur.')
        self.indisponible()

    def test_aucune_mise_en_cache(self):
        self.assertIn('no-store', self.client.get(self.url)['Cache-Control'])
        self.publier_fixture()
        r = self.client.get(self.url_exe)
        self.assertIn('no-store', r['Cache-Control'])
        r.close()

    def test_lecture_seule(self):
        for url in [self.url, self.url_exe]:
            self.assertEqual(self.client.post(url, {}).status_code, 405)

    def test_authentification_jwt_reelle(self):
        self.client.force_authenticate(user=None)
        self.client.credentials(HTTP_AUTHORIZATION='Bearer ' + str(AccessToken.for_user(self.vu)))
        self.assertEqual(self.client.get(self.url).status_code, 200)

    def test_authentification_session_reelle(self):
        self.client.force_authenticate(user=None)
        self.client.force_login(self.vu)
        self.assertEqual(self.client.get(self.url).status_code, 200)
