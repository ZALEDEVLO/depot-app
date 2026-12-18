"""Faux serveur PayDunya pour les essais locaux et les tests automatiques.

Il imite l'API (creation et confirmation de facture), la page de paiement et
la notification IPN. Il n'est jamais utilise en production.
"""
import hashlib
import json
import secrets
import threading
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer


class FauxPaydunya:

    def __init__(self, *, cle_maitre, cle_privee, jeton, port=0, hote="127.0.0.1"):
        self.cle_maitre = cle_maitre
        self.cles = {
            "PAYDUNYA-MASTER-KEY": cle_maitre,
            "PAYDUNYA-PRIVATE-KEY": cle_privee,
            "PAYDUNYA-TOKEN": jeton,
        }
        self.factures = {}
        self.verrou = threading.Lock()
        self.hash_force = None
        self.exiger_user_agent = True
        self.dernieres_ipn = []
        self.serveur = ThreadingHTTPServer((hote, port), self._gestionnaire())
        self.url = "http://%s:%s" % (hote, self.serveur.server_address[1])
        self._fil = None

    def demarrer(self):
        self._fil = threading.Thread(target=self.serveur.serve_forever, daemon=True)
        self._fil.start()

    def arreter(self):
        self.serveur.shutdown()
        self.serveur.server_close()

    def hash_reponse(self):
        return self.hash_force or hashlib.sha512(self.cle_maitre.encode("utf-8")).hexdigest()

    def reponse_confirmation(self, token):
        with self.verrou:
            facture = self.factures.get(token)

            if facture is None:
                return {"response_code": "1002", "response_text": "Facture introuvable."}

            return {
                "response_code": "00",
                "response_text": "Transaction Found",
                "hash": self.hash_reponse(),
                "invoice": {
                    "token": token,
                    "total_amount": facture["montant"],
                    "description": facture["description"],
                },
                "custom_data": facture["custom_data"],
                "actions": facture["actions"],
                "mode": "test",
                "status": facture["statut"],
                "fail_reason": "",
            }

    def payer(self, token, envoyer_ipn=True):
        with self.verrou:
            facture = self.factures[token]
            facture["statut"] = "completed"
            adresse = facture["actions"].get("callback_url")

        if envoyer_ipn and adresse:
            self._envoyer_ipn(token, adresse)

    def annuler(self, token):
        with self.verrou:
            self.factures[token]["statut"] = "cancelled"

    def _envoyer_ipn(self, token, adresse):
        formulaire = {
            "data[invoice][token]": token,
            "data[status]": "completed",
            "data[hash]": self.hash_reponse(),
        }
        requete = urllib.request.Request(
            adresse,
            data=urllib.parse.urlencode(formulaire).encode("utf-8"),
            headers={"User-Agent": "FauxPaydunya/1.0"},
            method="POST",
        )

        try:
            with urllib.request.urlopen(requete, timeout=10) as reponse:
                code = reponse.status
        except urllib.error.HTTPError as erreur:
            code = erreur.code
        except OSError:
            code = None

        self.dernieres_ipn.append((token, code))

    def page_paiement(self, token):
        facture = self.factures[token]
        montant = ("%d" % facture["montant"])
        groupes = []
        while montant:
            groupes.insert(0, montant[-3:])
            montant = montant[:-3]
        affiche = " ".join(groupes)

        return (
            "<!doctype html><html lang=\"fr\"><head><meta charset=\"utf-8\">"
            "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">"
            "<title>Faux PayDunya</title></head>"
            "<body style=\"font-family:system-ui;max-width:420px;margin:40px auto;padding:0 16px\">"
            "<h1>Faux PayDunya (essai local)</h1>"
            "<p>%s</p><p><strong>Montant : %s FCFA</strong></p>"
            "<form method=\"post\" action=\"/pay/%s/payer\">"
            "<button style=\"width:100%%;padding:14px;font-size:1rem\">Payer (simuler un paiement réussi)</button></form>"
            "<form method=\"post\" action=\"/pay/%s/annuler\" style=\"margin-top:12px\">"
            "<button style=\"width:100%%;padding:14px;font-size:1rem\">Annuler</button></form>"
            "</body></html>"
        ) % (facture["description"], affiche, token, token)

    def _gestionnaire(self):
        faux = self

        class Gestionnaire(BaseHTTPRequestHandler):

            def log_message(self, *arguments):
                return

            def _envoyer(self, statut, contenu, type_contenu, extra=None):
                donnees = contenu.encode("utf-8")
                self.send_response(statut)
                self.send_header("Content-Type", type_contenu)
                self.send_header("Content-Length", str(len(donnees)))
                for nom, valeur in (extra or {}).items():
                    self.send_header(nom, valeur)
                self.end_headers()
                self.wfile.write(donnees)

            def _json(self, corps, statut=200):
                self._envoyer(statut, json.dumps(corps), "application/json")

            def _texte(self, contenu, statut):
                self._envoyer(statut, contenu, "text/plain; charset=UTF-8")

            def _authentifie(self):
                agent = self.headers.get("User-Agent", "")

                if faux.exiger_user_agent and agent.startswith("Python-urllib"):
                    self._texte("error code: 1010", 403)
                    return False

                for nom, valeur in faux.cles.items():
                    if self.headers.get(nom) != valeur:
                        self._json(
                            {"response_code": "1001", "response_text": "Cles d'API invalides."},
                            403,
                        )
                        return False

                return True

            def _corps(self):
                longueur = int(self.headers.get("Content-Length") or 0)
                return self.rfile.read(longueur) if longueur else b""

            def do_POST(self):
                chemin = urllib.parse.urlparse(self.path).path

                if chemin == "/sandbox-api/v1/checkout-invoice/create":
                    if not self._authentifie():
                        return

                    try:
                        donnees = json.loads(self._corps().decode("utf-8"))
                    except ValueError:
                        self._json({"response_code": "1003", "response_text": "JSON invalide."}, 400)
                        return

                    facture = donnees.get("invoice") or {}
                    montant = facture.get("total_amount")

                    if not isinstance(montant, int) or montant <= 0:
                        self._json({"response_code": "1004", "response_text": "Montant invalide."}, 400)
                        return

                    token = "test_" + secrets.token_hex(5)

                    with faux.verrou:
                        faux.factures[token] = {
                            "montant": montant,
                            "description": str(facture.get("description", "")),
                            "actions": donnees.get("actions") or {},
                            "custom_data": donnees.get("custom_data") or {},
                            "statut": "pending",
                        }

                    self._json({
                        "response_code": "00",
                        "response_text": "%s/pay/%s" % (faux.url, token),
                        "description": "Invoice Created Successfully",
                        "token": token,
                    })
                    return

                morceaux = chemin.strip("/").split("/")

                if len(morceaux) == 3 and morceaux[0] == "pay" and morceaux[2] in ("payer", "annuler"):
                    token = morceaux[1]

                    if token not in faux.factures:
                        self._texte("Facture inconnue", 404)
                        return

                    if morceaux[2] == "payer":
                        faux.payer(token)
                        cle = "return_url"
                    else:
                        faux.annuler(token)
                        cle = "cancel_url"

                    adresse = faux.factures[token]["actions"].get(cle) or "/"
                    self._envoyer(302, "", "text/plain", {"Location": "%s?token=%s" % (adresse, token)})
                    return

                self._texte("Introuvable", 404)

            def do_GET(self):
                chemin = urllib.parse.urlparse(self.path).path

                if chemin.startswith("/sandbox-api/v1/checkout-invoice/confirm/"):
                    if not self._authentifie():
                        return

                    token = urllib.parse.unquote(chemin.rsplit("/", 1)[1])
                    self._json(faux.reponse_confirmation(token))
                    return

                morceaux = chemin.strip("/").split("/")

                if len(morceaux) == 2 and morceaux[0] == "pay" and morceaux[1] in faux.factures:
                    self._envoyer(200, faux.page_paiement(morceaux[1]), "text/html; charset=utf-8")
                    return

                self._texte("Introuvable", 404)

        return Gestionnaire
