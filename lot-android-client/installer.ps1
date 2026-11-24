param([switch]$CompilerAndroid, [switch]$SansTests)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
. (Join-Path $PSScriptRoot 'outils-android.ps1')
$projet = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
function Hachage-Texte([string]$Texte) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { return ([BitConverter]::ToString($sha.ComputeHash($utf8.GetBytes($Texte.Replace("`r`n","`n").Trim())))).Replace('-','').ToLowerInvariant() } finally { $sha.Dispose() }
}
function Chemin-Projet([string]$Relatif) {
    $p = [IO.Path]::GetFullPath((Join-Path $projet $Relatif))
    if (-not $p.StartsWith($projet + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Chemin hors projet refuse.' }
    return $p
}
try {
    if (-not (Test-Path (Join-Path $projet 'backend\manage.py')) -or -not (Test-Path (Join-Path $projet 'frontend\angular.json'))) { throw 'Extrayez le dossier lot-android-client directement a la racine de depot-app.' }
    $manifest = Get-Content (Join-Path $PSScriptRoot 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
    $operations = @()
    foreach ($e in $manifest.fichiers) {
        $cible = Chemin-Projet $e.chemin
        $source = Join-Path $PSScriptRoot ('fichiers/' + $e.chemin)
        if ((Get-FileHash $source -Algorithm SHA256).Hash.ToLowerInvariant() -ne $e.sha_apres) { throw "Archive incomplete ou alteree : $($e.chemin)" }
        if ($e.sha_avant) {
            if (-not (Test-Path $cible) -or (Hachage-Texte ([IO.File]::ReadAllText($cible))) -ne $e.sha_avant) { throw "Fichier different de la version validee : $($e.chemin). Aucun fichier modifie." }
        } elseif ($e.taille_avant -ge 0) {
            if (-not (Test-Path $cible) -or (Get-Item $cible).Length -ne $e.taille_avant) { throw "Ressource Android differente : $($e.chemin). Aucun fichier modifie." }
        } elseif (Test-Path $cible) { throw "Fichier nouveau deja present : $($e.chemin). Aucun fichier modifie." }
        $operations += @{ chemin=$e.chemin; contenu=[IO.File]::ReadAllBytes($source) }
    }
    foreach ($e in $manifest.patches) {
        $cible = Chemin-Projet $e.chemin
        $texte = [IO.File]::ReadAllText($cible).Replace("`r`n","`n")
        foreach ($r in $e.remplacements) {
            $nombre = [regex]::Matches($texte, [regex]::Escape([string]$r[0])).Count
            if ($nombre -ne 1) { throw "Ancre de test absente ou dupliquee : $($e.chemin). Aucun fichier modifie." }
            $texte = $texte.Replace([string]$r[0], [string]$r[1])
        }
        $operations += @{ chemin=$e.chemin; contenu=$utf8.GetBytes($texte) }
    }
    $sauvegarde = Join-Path $projet ('sauvegarde-android-client-' + (Get-Date -Format 'yyyyMMdd-HHmmss-ffffff'))
    New-Item $sauvegarde -ItemType Directory | Out-Null
    $retour = @()
    foreach ($o in $operations) {
        $cible = Chemin-Projet $o.chemin
        $existait = Test-Path $cible
        if ($existait) { $copie = Join-Path $sauvegarde $o.chemin; New-Item (Split-Path $copie) -ItemType Directory -Force | Out-Null; Copy-Item $cible $copie }
        $retour += @{ chemin=$o.chemin; existait=$existait }
    }
    @{ fichiers=$retour } | ConvertTo-Json -Depth 8 | Set-Content (Join-Path $sauvegarde 'manifest.json') -Encoding UTF8
    try {
        foreach ($o in $operations) { $cible=Chemin-Projet $o.chemin; New-Item (Split-Path $cible) -ItemType Directory -Force | Out-Null; [IO.File]::WriteAllBytes($cible,$o.contenu); Write-Host "Installe : $($o.chemin)" }
    } catch {
        foreach ($r in $retour) { $cible=Chemin-Projet $r.chemin; if ($r.existait) { Copy-Item (Join-Path $sauvegarde $r.chemin) $cible -Force } elseif (Test-Path $cible) { Remove-Item $cible } }
        throw
    }
    Write-Host "Sauvegarde : $sauvegarde"
    $journal = Join-Path $projet ('validation-android-client-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.txt')
    Start-Transcript -Path $journal | Out-Null
    try {
        Push-Location (Join-Path $projet 'backend')
        try {
            if (-not $SansTests) {
                Executer-Commande (Join-Path $projet '.venv\Scripts\python.exe') @('manage.py','test','comptes.tests.test_api_application_android','--verbosity','2')
                Executer-Commande (Join-Path $projet '.venv\Scripts\python.exe') @('manage.py','test','comptes','catalogue','paniers','commandes','--verbosity','1')
            }
        } finally { Pop-Location }
        Push-Location (Join-Path $projet 'frontend')
        try {
            Executer-Commande '.\node_modules\.bin\ng.cmd' @('build')
            if (-not $SansTests) { Executer-Commande '.\node_modules\.bin\ng.cmd' @('test','--watch=false') }
            Executer-Commande '.\node_modules\.bin\cap.cmd' @('copy','android')
        } finally { Pop-Location }
        if ($CompilerAndroid) {
            Push-Location (Join-Path $projet 'frontend\android')
            try { Executer-Commande '.\gradlew.bat' @('assembleDebug') } finally { Pop-Location }
            Write-Host 'APK DEBUG de controle seulement : ne pas distribuer aux clients.'
        }
        Write-Host 'Installation et verifications terminees. Aucun APK client publie automatiquement.'
        Write-Host 'La carte reste desactivee tant qu un APK release signe n est pas publie.'
    } finally { Stop-Transcript | Out-Null }
    Write-Host "Journal : $journal"
} catch { Write-Error $_; exit 1 }
