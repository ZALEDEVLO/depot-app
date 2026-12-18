import tempfile
from io import BytesIO

from django.core.files.base import ContentFile
from django.core.files.storage import FileSystemStorage
from django.test import SimpleTestCase
from PIL import Image, ImageDraw

from catalogue.services.miniatures import (
    LARGEUR_MINIATURE,
    VERSION_MINIATURE,
    assurer_miniature,
    nom_miniature,
)


class ChampFactice:
    def __init__(self, stockage, name):
        self.storage = stockage
        self.name = name

    def __bool__(self):
        return bool(self.name)


def image_sur_fond_degrade(taille=1200):
    image = Image.new("RGB", (taille, taille), (200, 200, 200))
    dessin = ImageDraw.Draw(image)
    for x in range(taille):
        gris = 190 + int(40 * x / taille)
        dessin.line([(x, 0), (x, taille)], fill=(gris, gris, gris))
    quart = taille // 4
    dessin.rectangle((quart, quart, 3 * quart, 3 * quart), fill=(200, 30, 30))
    return image


class MiniaturesTests(SimpleTestCase):
    def setUp(self):
        self.dossier = tempfile.TemporaryDirectory()
        self.addCleanup(self.dossier.cleanup)
        self.stockage = FileSystemStorage(location=self.dossier.name, base_url="/media/")

    def _enregistrer(self, image=None, taille=(1200, 1200), nom="produits/images/a.png"):
        if image is None:
            image = Image.new("RGB", taille, (200, 30, 30))
        tampon = BytesIO()
        image.save(tampon, "PNG")
        return self.stockage.save(nom, ContentFile(tampon.getvalue()))

    def _ouvrir(self, nom):
        with self.stockage.open(nom, "rb") as fichier, Image.open(fichier) as image:
            return image.format, image.convert("RGB").copy()

    def test_nom_de_miniature_dans_le_dossier_voisin(self):
        self.assertEqual(
            nom_miniature("produits/images/a.png"),
            "produits/miniatures/a_%d%s.webp" % (LARGEUR_MINIATURE, VERSION_MINIATURE),
        )

    def test_cree_une_miniature_webp_reduite(self):
        nom = self._enregistrer()
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(resultat, nom_miniature(nom))
        format_image, image = self._ouvrir(resultat)
        self.assertEqual(format_image, "WEBP")
        self.assertEqual(image.size, (LARGEUR_MINIATURE, LARGEUR_MINIATURE))

    def test_conserve_les_proportions(self):
        nom = self._enregistrer(taille=(1200, 600))
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(self._ouvrir(resultat)[1].size, (600, 300))

    def test_n_agrandit_pas_une_petite_image(self):
        nom = self._enregistrer(taille=(200, 100))
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(self._ouvrir(resultat)[1].size, (200, 100))

    def test_remplace_un_fond_gris_degrade_par_du_blanc(self):
        nom = self._enregistrer(image_sur_fond_degrade())
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        _, image = self._ouvrir(resultat)
        largeur = image.size[0]
        for coin in ((2, 2), (largeur - 3, 2), (2, largeur - 3), (largeur - 3, largeur - 3)):
            self.assertGreaterEqual(min(image.getpixel(coin)), 250)
        rouge, vert, bleu = image.getpixel((largeur // 2, largeur // 2))
        self.assertGreater(rouge, 170)
        self.assertLess(vert, 80)
        self.assertLess(bleu, 80)

    def test_une_image_deja_sur_fond_blanc_reste_intacte(self):
        image = Image.new("RGB", (800, 800), (255, 255, 255))
        ImageDraw.Draw(image).rectangle((200, 200, 600, 600), fill=(20, 60, 160))
        nom = self._enregistrer(image)
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        _, miniature = self._ouvrir(resultat)
        self.assertGreaterEqual(min(miniature.getpixel((3, 3))), 250)
        rouge, vert, bleu = miniature.getpixel((miniature.size[0] // 2, miniature.size[1] // 2))
        self.assertLess(rouge, 70)
        self.assertGreater(bleu, 120)

    def test_aplatit_la_transparence_sur_blanc(self):
        image = Image.new("RGBA", (800, 800), (0, 0, 0, 0))
        ImageDraw.Draw(image).rectangle((200, 200, 600, 600), fill=(200, 30, 30, 255))
        nom = self._enregistrer(image)
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        _, miniature = self._ouvrir(resultat)
        self.assertGreaterEqual(min(miniature.getpixel((3, 3))), 250)

    def test_recadre_un_petit_produit_dans_un_grand_fond_etroit(self):
        image = Image.new("RGB", (500, 1400), (208, 208, 208))
        ImageDraw.Draw(image).rectangle((220, 640, 290, 730), fill=(230, 200, 60))
        nom = self._enregistrer(image)
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        _, miniature = self._ouvrir(resultat)
        largeur, hauteur = miniature.size
        self.assertGreater(largeur / hauteur, 0.6)
        self.assertLess(largeur / hauteur, 1.6)
        self.assertGreaterEqual(min(miniature.getpixel((2, 2))), 250)
        rouge, vert, bleu = miniature.getpixel((largeur // 2, hauteur // 2))
        self.assertGreater(rouge, 200)
        self.assertLess(bleu, 100)

    def test_ne_recadre_pas_un_produit_qui_remplit_l_image(self):
        image = Image.new("RGB", (1000, 1000), (255, 255, 255))
        ImageDraw.Draw(image).rectangle((60, 60, 940, 940), fill=(20, 60, 160))
        nom = self._enregistrer(image)
        resultat = assurer_miniature(ChampFactice(self.stockage, nom))
        self.assertEqual(self._ouvrir(resultat)[1].size, (LARGEUR_MINIATURE, LARGEUR_MINIATURE))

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
