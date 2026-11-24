param([Parameter(Mandatory=$true)][string]$Keystore,[Parameter(Mandatory=$true)][string]$AliasCle)
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'outils-android.ps1')
$projet=Split-Path -Parent $PSScriptRoot
$cle=(Resolve-Path $Keystore).Path
$outils=Trouver-OutilsAndroid $projet
Push-Location (Join-Path $projet 'frontend')
try { Executer-Commande '.\node_modules\.bin\ng.cmd' @('build'); Executer-Commande '.\node_modules\.bin\cap.cmd' @('copy','android') } finally { Pop-Location }
Push-Location (Join-Path $projet 'frontend\android')
try { Executer-Commande '.\gradlew.bat' @('assembleRelease') } finally { Pop-Location }
$dossier=Join-Path $projet 'frontend\android\app\build\outputs\apk\release'
$source=Join-Path $dossier 'app-release-unsigned.apk'
if (-not (Test-Path $source)) { $source=Join-Path $dossier 'app-release.apk' }
if (-not (Test-Path $source)) { throw 'APK release non trouve apres compilation.' }
$aligne=Join-Path $dossier 'nafore-diama-aligne.apk'
$signe=Join-Path $dossier 'nafore-diama-release.apk'
Executer-Commande $outils.Align @('-f','4',$source,$aligne)
Write-Host 'Saisissez les mots de passe uniquement dans les invites locales apksigner.'
Executer-Commande $outils.Signer @('sign','--ks',$cle,'--ks-key-alias',$AliasCle,'--out',$signe,$aligne)
Executer-Commande $outils.Signer @('verify','--verbose',$signe)
& (Join-Path $PSScriptRoot 'publier-apk.ps1') -Apk $signe
