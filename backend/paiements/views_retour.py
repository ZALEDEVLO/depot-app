from django.http import HttpResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_GET

MODELE = """<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>NAFORE DIAMA</title>
<style>
body{{font-family:system-ui,sans-serif;background:#f4f7f5;margin:0;display:flex;min-height:100vh;align-items:center;justify-content:center}}
main{{background:#fff;border-radius:16px;padding:32px 24px;max-width:420px;margin:16px;text-align:center;box-shadow:0 2px 12px rgba(0,0,0,.08)}}
h1{{color:#145e48;font-size:1.3rem;margin:0 0 12px}}
p{{color:#333;line-height:1.5;margin:0}}
</style>
</head>
<body><main><h1>{titre}</h1><p>{message}</p></main></body>
</html>"""


def _page(titre, message):
    reponse = HttpResponse(MODELE.format(titre=titre, message=message))
    reponse["X-Content-Type-Options"] = "nosniff"
    return reponse


@require_GET
@never_cache
def retour_paiement(request):
    return _page(
        "Merci",
        "Retournez dans l'application NAFORE DIAMA : "
        "le statut de votre paiement s'y met à jour.",
    )


@require_GET
@never_cache
def annule_paiement(request):
    return _page(
        "Paiement non finalisé",
        "Le paiement n'a pas été finalisé. "
        "Vous pouvez fermer cette page et revenir à l'application NAFORE DIAMA.",
    )