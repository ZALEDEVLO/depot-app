from django.urls import path

from .views import (
    ConnexionAPIView,
    CsrfAPIView,
    DeconnexionAPIView,
    MoiAPIView,
)
from .views_inscription import InscriptionClientAPIView
from .views_invitations_client import CreerInvitationClientAPIView, VerifierInvitationClientAPIView
from .views_mobile import (
    ConnexionMobileAPIView,
    DeconnexionMobileAPIView,
    MoiMobileAPIView,
    RenouvellementMobileAPIView,
)
from .views_session_web import (
    FermerSessionWebAPIView,
    RestaurerSessionWebAPIView,
    SessionWebAPIView,
)


app_name = "comptes_api"


urlpatterns = [
    # Authentification web par session

    path(
        "csrf/",
        CsrfAPIView.as_view(),
        name="csrf",
    ),
    path(
        "connexion/",
        ConnexionAPIView.as_view(),
        name="connexion",
    ),
    path(
        "moi/",
        MoiAPIView.as_view(),
        name="moi",
    ),
    path(
        "deconnexion/",
        DeconnexionAPIView.as_view(),
        name="deconnexion",
    ),

    # Inscription
    path("invitations-client/", CreerInvitationClientAPIView.as_view(), name="creer-invitation-client"),
    path("invitations-client/verifier/", VerifierInvitationClientAPIView.as_view(), name="verifier-invitation-client"),

    path(
        "inscription/",
        InscriptionClientAPIView.as_view(),
        name="inscription",
    ),

    # Authentification mobile par jetons

    path(
        "mobile/connexion/",
        ConnexionMobileAPIView.as_view(),
        name="mobile_connexion",
    ),
    path(
        "mobile/renouvellement/",
        RenouvellementMobileAPIView.as_view(),
        name="mobile_renouvellement",
    ),
    path(
        "mobile/moi/",
        MoiMobileAPIView.as_view(),
        name="mobile_moi",
    ),
    path(
        "mobile/deconnexion/",
        DeconnexionMobileAPIView.as_view(),
        name="mobile_deconnexion",
    ),
    path("session-web/", SessionWebAPIView.as_view(), name="session-web"),
    path(
        "session-web/restaurer/",
        RestaurerSessionWebAPIView.as_view(),
        name="session-web-restaurer",
    ),
    path(
        "session-web/deconnexion/",
        FermerSessionWebAPIView.as_view(),
        name="session-web-deconnexion",
    ),
]