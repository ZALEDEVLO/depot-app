param([Parameter(Mandatory=$true)][string]$Apk)
$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'outils-android.ps1')
$projet=Split-Path -Parent $PSScriptRoot
if (-not (Test-Path $Apk -PathType Leaf)) { throw 'APK introuvable.' }
$apkSource=(Resolve-Path $Apk).Path
$outils=Trouver-OutilsAndroid $projet
$precedent=$ErrorActionPreference; $ErrorActionPreference='Continue'
try { $verification=@(& $outils.Signer verify --verbose --print-certs $apkSource 2>&1); $code=$LASTEXITCODE } finally { $ErrorActionPreference=$precedent }
if ($code -ne 0) { throw 'Signature APK non valide. Publication refusee.' }
$verificationTexte=$verification -join "`n"
if ($verificationTexte -match 'Android Debug') { throw 'Certificat de debug refuse pour les clients.' }
$cert=[regex]::Match($verificationTexte,'(?im)^Signer #1 certificate SHA-256 digest:\s*([a-f0-9:]+)')
if (-not $cert.Success) { throw 'Empreinte de signature introuvable.' }
$certificat=$cert.Groups[1].Value.Replace(':','').ToLowerInvariant()
$precedent=$ErrorActionPreference; $ErrorActionPreference='Continue'
try { $badging=@(& $outils.Aapt dump badging $apkSource 2>&1); $code=$LASTEXITCODE } finally { $ErrorActionPreference=$precedent }
if ($code -ne 0) { throw 'Impossible de lire le paquet APK.' }
$texte=$badging -join "`n"
if ($texte -match '(?m)^application-debuggable') { throw 'APK debuggable refuse.' }
$info=[regex]::Match($texte,"(?m)^package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'")
if (-not $info.Success -or $info.Groups[1].Value -ne 'com.zaledev.depot.test') { throw 'Identifiant de paquet different du projet. Publication refusee.' }
$versionCode=[long]$info.Groups[2].Value
$version=$info.Groups[3].Value
$dossier=Join-Path $projet 'backend\distribution\android'
$meta=Join-Path $dossier 'release.json'
if (Test-Path $meta) {
    $ancienne=Get-Content $meta -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($ancienne.certificat_sha256 -ne $certificat) { throw 'La signature differe de la version publiee. Conservez la cle existante.' }
    if ($versionCode -le [long]$ancienne.version_code) { throw 'Augmentez versionCode dans le projet Android avant une nouvelle publication.' }
}
New-Item $dossier -ItemType Directory -Force | Out-Null
$destination=Join-Path $dossier 'application.apk'
$nouveau=Join-Path $dossier 'application.apk.nouveau'
Copy-Item $apkSource $nouveau -Force
$hash=(Get-FileHash $nouveau -Algorithm SHA256).Hash.ToLowerInvariant()
$donnees=@{package='com.zaledev.depot.test';signature_verifiee=$true;version=$version;version_code=$versionCode;certificat_sha256=$certificat;taille_octets=(Get-Item $nouveau).Length;sha256=$hash;publication=(Get-Date).ToUniversalTime().ToString('o')}
Move-Item $nouveau $destination -Force
$donnees | ConvertTo-Json -Depth 6 | Set-Content ($meta+'.nouveau') -Encoding UTF8
Move-Item ($meta+'.nouveau') $meta -Force
Write-Host "APK release verifie et publie LOCALement : $destination"
Write-Host 'Pour le site heberge, deployez aussi le backend modifie et les deux fichiers application.apk et release.json dans son dossier prive distribution/android.'
Write-Host 'Ne placez jamais le keystore ou ses mots de passe dans ce dossier ou dans le frontend.'
