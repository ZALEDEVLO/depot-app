param([Parameter(Mandatory=$true)][string]$Sauvegarde)
$ErrorActionPreference='Stop'
$projet=Split-Path -Parent $PSScriptRoot
$base=(Resolve-Path $Sauvegarde).Path
$manifest=Get-Content (Join-Path $base 'manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
Write-Host 'Cette restauration remplace les fichiers du lot par leur sauvegarde. Les donnees metier ne sont pas touchees.'
$confirmation=Read-Host 'Tapez RESTAURER pour confirmer'
if ($confirmation -ne 'RESTAURER') { throw 'Restauration annulee.' }
foreach ($e in $manifest.fichiers) {
    $cible=[IO.Path]::GetFullPath((Join-Path $projet $e.chemin))
    if (-not $cible.StartsWith($projet+[IO.Path]::DirectorySeparatorChar,[StringComparison]::OrdinalIgnoreCase)) { throw 'Chemin hors projet refuse.' }
    if ($e.existait) { Copy-Item (Join-Path $base $e.chemin) $cible -Force } elseif (Test-Path $cible) { Remove-Item $cible }
}
Write-Host 'Fichiers restaures. Les sorties de compilation ne sont pas restaurees : reconstruisez le frontend avant un nouveau cap copy.'
