# NAFORE DIAMA — Reference de la version Android de test

## Projet

- Projet : depot-app.
- Projet distinct de CreditProGestion.
- Dossier local : C:\Users\zale\Documents\PROJECT\depot-app
- Frontend : frontend
- Backend : backend
- Serveur de test : https://depot-mamadou.pythonanywhere.com

## Etat fonctionnel rapporte

L'APK Android de test a ete installe sur un telephone.
La connexion fonctionne apres la correction CORS du serveur.
Les fonctionnalites ont ete essayees et declarees fonctionnelles
par le porteur du projet.

Cela ne remplace pas un audit de securite, des tests automatises
ou une validation de la future version de production.

## Configuration Android de test

- Capacitor installe : 8.6.2.
- Identifiant actuel : com.zaledev.depot.test.
- Nom affiche : NAFORE DIAMA.
- Dossier Web Capacitor : dist/depot-frontend/browser.
- API native : https://depot-mamadou.pythonanywhere.com/api.
- API navigateur : /api.

L'identifiant et l'adresse definitive seront revus avant production.

## Java et compilation

Une compilation Gradle a reussi avec JBR Java 21.0.11.
Java 27 n'etait pas compatible avec la configuration Gradle utilisee.

Chemin Java utilise sur le PC :

C:\Users\zale\.jdks\jbr-21.0.11

La selection JAVA_HOME dans PowerShell concerne la session courante.
Verifier separement le JDK Gradle selectionne dans Android Studio.

Sequence de reconstruction a revalider lors de la prochaine compilation :

```powershell
Set-Location "C:\Users\zale\Documents\PROJECT\depot-app\frontend"

$env:JAVA_HOME = "C:\Users\zale\.jdks\jbr-21.0.11"
$env:Path = "$env:JAVA_HOME\bin;$env:Path"

java -version
npm ci
npx ng build
npx cap sync android

Set-Location android
.\gradlew.bat assembleDebug
```

Executer les commandes successivement et s'arreter si une etape echoue.

APK de test :

frontend\android\app\build\outputs\apk\debug\app-debug.apk

Cet APK est une version debug, pas la future version de distribution.

## Correction CORS du site de test

Fichier : backend/config/settings_test_site.py

Dependance ajoutee :

django-cors-headers==4.9.0

Configuration :

- corsheaders ajoute a INSTALLED_APPS.
- CorsMiddleware place en tete de MIDDLEWARE.
- Origine autorisee : https://localhost.
- Chemins concernes : ^/api/.*$
- CORS_ALLOW_ALL_ORIGINS : False.
- CORS_ALLOW_CREDENTIALS : False.

Le controle Django du serveur a reussi avant son rechargement.
La connexion Android a ensuite ete validee.

Sur le PC, la syntaxe du fichier a ete verifiee.
Le controle Django avec ces reglages n'a pas ete lance :
le fichier local .django-secret-key est absent.

Ne jamais enregistrer la cle secrete dans Git.

## Sauvegardes du 20 novembre 2026

Sauvegarde locale du projet :

C:\Users\zale\Documents\SAUVEGARDES-DEPOT-APP\depot-app_2026-11-20_22-40-35

Sauvegarde serveur :

/home/Mamadou/sauvegardes-depot-app/depot-app_2026-11-20_22-47-48

Copie de la sauvegarde serveur sur le PC :

C:\Users\zale\Documents\SAUVEGARDES-DEPOT-APP\serveur_2026-11-20_22-47-48

Les empreintes de la base et de la liste de dependances correspondent.
L'archive telechargee correspond au contenu TAR decompresse du serveur.
Elle a ete renommee projet-serveur.tar sur le PC.

Le controle d'integrite de la sauvegarde SQLite a retourne ok.
Une restauration complete reste a tester.

Ces sauvegardes sont privees et ne doivent pas etre ajoutees a Git.

## Avant production

- Realiser les chantiers fonctionnels et de securite convenus.
- Definir l'environnement et l'adresse de production.
- Preparer une version Android release signee.
- Tester cette version finale avant distribution.
- Ne pas modifier CreditProGestion.