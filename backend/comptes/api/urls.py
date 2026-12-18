from .views_application_desktop import VersionApplicationDesktopAPIView, TelechargerApplicationDesktopAPIView
from .views_application_android import (
    LienTelechargementApplicationAndroidAPIView,
    TelechargerApplicationAndroidAPIView,
    TelechargerApplicationAndroidSigneAPIView,
    VersionApplicationAndroidAPIView,
)
from .views_identite_client import IdentiteDepotClientAPIView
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


from .views_profil import (
    ChangerMotDePasseAPIView,
    MonDepotAPIView,
    MonProfilAPIView,
)

from .views_reinitialisation import (
    ConfirmerReinitialisationAPIView,
    DemandeReinitialisationAPIView,
)

app_name = "comptes_api"


urlpatterns = [
    path("application-desktop/", VersionApplicationDesktopAPIView.as_view(), name="application-desktop"),
    path("application-desktop/telecharger/", TelechargerApplicationDesktopAPIView.as_view(), name="application-desktop-telecharger"),
    path("application-android/", VersionApplicationAndroidAPIView.as_view(), name="application-android"),
    path("application-android/telecharger/", TelechargerApplicationAndroidAPIView.as_view(), name="application-android-telecharger"),
    path("application-android/telecharger-lien/", LienTelechargementApplicationAndroidAPIView.as_view(), name="application-android-lien"),
    path("application-android/telecharger/<str:jeton>/", TelechargerApplicationAndroidSigneAPIView.as_view(), name="application-android-telecharger-signe"),
    path("identite-depot/", IdentiteDepotClientAPIView.as_view(), name="identite-depot-client"),
    path("profil/", MonProfilAPIView.as_view(), name="mon-profil"),
    path("depot/", MonDepotAPIView.as_view(), name="mon-depot"),
    path("mot-de-passe/changer/", ChangerMotDePasseAPIView.as_view(), name="changer-mot-de-passe"),
    path("mot-de-passe/oublie/", DemandeReinitialisationAPIView.as_view(), name="mot-de-passe-oublie"),
    path("mot-de-passe/reinitialiser/", ConfirmerReinitialisationAPIView.as_view(), name="mot-de-passe-reinitialiser"),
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
