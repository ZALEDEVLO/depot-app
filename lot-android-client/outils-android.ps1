Set-StrictMode -Version Latest
function Trouver-OutilsAndroid {
    param([string]$Projet)
    $sdk = $env:ANDROID_SDK_ROOT
    if (-not $sdk) { $sdk = $env:ANDROID_HOME }
    $local = Join-Path $Projet 'frontend\android\local.properties'
    if (-not $sdk -and (Test-Path $local)) {
        $ligne = Get-Content $local | Where-Object { $_ -match '^sdk.dir=' } | Select-Object -First 1
        if ($ligne) { $sdk = ($ligne -replace '^sdk.dir=', '').Replace('\:', ':').Replace('\\', '\') }
    }
    if (-not $sdk) { $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
    $dossiers = @(Get-ChildItem (Join-Path $sdk 'build-tools') -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '^\d+\.\d+\.\d+$' } | Sort-Object { [version]$_.Name } -Descending)
    foreach ($d in $dossiers) {
        $signer = Join-Path $d.FullName 'apksigner.bat'
        $aapt = Join-Path $d.FullName 'aapt.exe'
        $align = Join-Path $d.FullName 'zipalign.exe'
        if ((Test-Path $signer) -and (Test-Path $aapt) -and (Test-Path $align)) { return @{ Signer=$signer; Aapt=$aapt; Align=$align } }
    }
    throw 'Android SDK Build Tools introuvables. Configurez le SDK dans Android Studio ou ANDROID_HOME.'
}
function Executer-Commande {
    param([string]$Programme, [string[]]$Arguments)
    & $Programme @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Echec ($LASTEXITCODE) : $Programme $($Arguments -join ' ')" }
}
