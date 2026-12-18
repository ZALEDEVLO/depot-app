@echo off
setlocal
cd /d "%~dp0"
set RACINE=%CD%

set PYREL=python
if exist "%RACINE%\backend\.venv\Scripts\python.exe" set PYREL=.venv\Scripts\python.exe

rem Cles FICTIVES pour le faux serveur : ne jamais mettre les vraies cles ici.
set PAYDUNYA_MODE=test
set PAYDUNYA_MASTER_KEY=master-local
set PAYDUNYA_PRIVATE_KEY=private-local
set PAYDUNYA_TOKEN=token-local
set PAYDUNYA_FAUX_SERVEUR=http://127.0.0.1:9000
set PAYDUNYA_URL_SITE=http://127.0.0.1:8000
set PAYDUNYA_PAIEMENT_ACTIF=oui

echo Demarrage des trois serveurs dans trois fenetres...
start "Faux PayDunya (9000)" /D "%RACINE%\backend" cmd /k %PYREL% manage.py paydunya_faux_serveur
start "Django (8000)" /D "%RACINE%\backend" cmd /k "%PYREL% manage.py migrate && %PYREL% manage.py runserver 127.0.0.1:8000"
start "Angular (4200)" /D "%RACINE%\frontend" cmd /k npx ng serve

echo.
echo Quand Angular affiche "Local: http://localhost:4200/", ouvrez cette adresse.
echo Pour tout arreter : fermez les trois fenetres (ou Ctrl+C dedans).
endlocal
