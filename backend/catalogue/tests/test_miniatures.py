import tempfile
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.test import SimpleTestCase
from PIL import Image

from catalogue.services.miniatures import LARGEUR_MINIATURE, assurer_miniature, nom_miniature


class ChampFactice:
    def __init__(self, stockage, name):
        self.storage = stockage
        self.name = name

    def __bool__(self):
        return bool(self.name)


class MiniaturesTests(SimpleTestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.addCleanup(self.dossier.cleanup)
        self.stockage = FileSystemStorage(location=self.dossier.name, base_url="/media/")

    def _enregistrer(self, taille=(1200, 1200), nom="produits/images/a.png"):
        tampon = BytesIO()
        Image.new("RGB", taille, (200, 30, 30)).save(tampon, "PNG")
        return self.stockage.save(nom, ContentFile(tampon.getvalue()))

    def _taille(self, nom):
        with self.stockage.open(nom, "rb") as fichier, Image.open(fichier) as image:
            return image.format, image.size

    def test_nom_de_miniature_dans_le_dossier_voisin(self):
        self.assertEqual(
            nom_miniature("produits/images/a.png"),
            "produits/miniatures/a_%d.webp" % LARGEUR_MINIATURE,
        )

    def test_cree_une_miniature_webp_reduite(self):
        nom = self._enregistrer()
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(resultat, nom_miniature(nom))
        self.assertEqual(self._taille(resultat), ("WEBP", (LARGEUR_MINIATURE, LARGEUR_MINIATURE)))

    def test_conserve_les_proportions(self):
        nom = self._enregistrer(taille=(1200, 600))
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(self._taille(resultat)[1], (600, 300))

    def test_n_agrandit_pas_une_petite_image(self):
        nom = self._enregistrer(taille=(200, 100))
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(self._taille(resultat)[1], (200, 100))

    def test_ne_recree_pas_une_miniature_existante(self):
        nom = self._enregistrer()
        champ = ChampFactice(self.stockage, nom)
        premier = assurer_miniature(champ)
        second = assurer_miniature(champ)
        self.assertEqual(premier, second)
        _, fichiers = self.stockage.listdir("produits/miniatures")
        self.assertEqual(len(fichiers), 1)

    def test_fichier_absent_retourne_none(self):
        champ = ChampFactice(self.stockage, "produits/images/absent.png")
        self.assertIsNone(assurer_miniature(champ))

    def test_champ_vide_retourne_none(self):
        self.assertIsNone(assurer_miniature(ChampFactice(self.stockage, "")))
