import hashlib
import json
from pathlib import Path
import tempfile
from django.test import override_settings
from django.urls import reverse
from rest_framework.test import APITestCase
from comptes.models import Client, Utilisateur, Vendeur

class ApplicationAndroidAPITests(APITestCase):
    @classmethod
    def setUpTestData(cls):
        cls.vu = Utilisateur.objects.create_user(email='apk-vendeur@example.com', password='Depot!9-Test72', nom='Vendeur', role=Utilisateur.Role.VENDEUR)
        cls.vendeur = Vendeur.objects.create(utilisateur=cls.vu, nom_depot='Depot', telephone='770000001', adresse='Dakar')
        cls.cu = Utilisateur.objects.create_user(email='apk-client@example.com', password='Depot!9-Test72', nom='Client', role=Utilisateur.Role.CLIENT)
        Client.objects.create(utilisateur=cls.cu, vendeur=cls.vendeur, telephone='770000002')
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.dossier = Path(self.temp.name)
        config = override_settings(ANDROID_RELEASE_DIR=self.dossier); config.enable(); self.addCleanup(config.disable)
        self.client.force_authenticate(self.cu)
        self.url = reverse('comptes_api:application-android')
        self.url_apk = reverse('comptes_api:application-android-telecharger')
    def publier_fixture(self):
        contenu = b'APK fixture pour tests API seulement'
        (self.dossier / 'application.apk').write_bytes(contenu)
        meta = {'package':'com.zaledev.depot.test', 'signature_verifiee':True, 'version':'1.2', 'taille_octets':len(contenu), 'sha256':hashlib.sha256(contenu).hexdigest()}
        (self.dossier / 'release.json').write_text(json.dumps(meta))
        return meta
    def test_pas_de_bouton_actif_sans_publication(self):
        self.assertEqual(self.client.get(self.url).data, {'disponible':False})
        self.assertEqual(self.client.get(self.url_apk).status_code, 404)
    def test_anonyme_refuse_sur_les_deux_routes(self):
        self.client.force_authenticate(user=None)
        for url in [self.url, self.url_apk]: self.assertIn(self.client.get(url).status_code, [401,403])
    def test_vendeur_refuse(self):
        self.client.force_authenticate(self.vu)
        self.assertEqual(self.client.get(self.url).status_code, 403)
    def test_depot_suspendu_refuse(self):
        self.vendeur.statut_compte=Vendeur.StatutCompte.SUSPENDU; self.vendeur.save()
        self.assertEqual(self.client.get(self.url).status_code,403)
    def test_metadonnees_sans_chemin_local(self):
        self.publier_fixture(); reponse=self.client.get(self.url)
        self.assertEqual(reponse.status_code,200); self.assertTrue(reponse.data['disponible'])
        self.assertEqual(set(reponse.data),{'disponible','version','taille_octets','sha256'})
    def test_apk_servi_en_piece_jointe(self):
        self.publier_fixture(); reponse=self.client.get(self.url_apk)
        self.assertEqual(reponse.status_code,200)
        self.assertIn('attachment',reponse['Content-Disposition'])
        self.assertEqual(reponse['Content-Type'],'application/vnd.android.package-archive')
        self.assertEqual(b''.join(reponse.streaming_content),b'APK fixture pour tests API seulement'); reponse.close()
    def test_fichier_altere_non_telechargeable(self):
        self.publier_fixture(); (self.dossier/'application.apk').write_bytes(b'corruption')
        self.assertFalse(self.client.get(self.url).data['disponible']); self.assertEqual(self.client.get(self.url_apk).status_code,404)
    def test_manifeste_invalide_masque(self):
        self.publier_fixture(); (self.dossier/'release.json').write_text('{')
        self.assertFalse(self.client.get(self.url).data['disponible'])
    def test_publication_non_validee_masquee(self):
        meta=self.publier_fixture(); meta['signature_verifiee']=False
        (self.dossier/'release.json').write_text(json.dumps(meta)); self.assertFalse(self.client.get(self.url).data['disponible'])
    def test_aucune_mise_en_cache(self):
        self.assertIn('no-store',self.client.get(self.url)['Cache-Control'])
    def test_lecture_seule(self):
        self.assertEqual(self.client.post(self.url,{}).status_code,405)
    def test_aucun_choix_de_chemin_par_le_client(self):
        self.publier_fixture(); reponse=self.client.get(self.url_apk,{'fichier':'../../secret'})
        self.assertEqual(b''.join(reponse.streaming_content),b'APK fixture pour tests API seulement'); reponse.close()
