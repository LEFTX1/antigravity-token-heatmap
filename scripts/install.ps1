$ErrorActionPreference = 'Stop'

$RepoUrl = 'https://github.com/LEFTX1/antigravity-token-heatmap'
$PluginName = 'token-heatmap'
$ServerName = 'token-heatmap_heatmap'
$PluginDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\$PluginName"

Write-Host "[token-heatmap] Installing / updating into $PluginDir ..." -ForegroundColor Cyan

$BackupData = $null
if (Test-Path (Join-Path $PluginDir 'data')) {
    $BackupData = Join-Path $env:TEMP "token-heatmap-data-backup-$(Get-Random)"
    Copy-Item -Recurse -Force (Join-Path $PluginDir 'data') $BackupData
}

$ParentDir = Split-Path -Parent $PluginDir
New-Item -ItemType Directory -Force -Path $ParentDir | Out-Null

if ((Test-Path (Join-Path $PluginDir '.git')) -and (Get-Command git -ErrorAction SilentlyContinue)) {
    git -C $PluginDir pull --ff-only origin main
} else {
    $TmpZip = Join-Path $env:TEMP "token-heatmap-$(Get-Random).zip"
    $TmpExt = Join-Path $env:TEMP "token-heatmap-ext-$(Get-Random)"
    try {
        Invoke-WebRequest -Uri "$RepoUrl/archive/refs/heads/main.zip" -OutFile $TmpZip -UseBasicParsing
        Expand-Archive -Path $TmpZip -DestinationPath $TmpExt -Force
        $SrcRoot = Get-ChildItem -Directory $TmpExt | Select-Object -First 1 -ExpandProperty FullName
        if (-not (Test-Path $PluginDir)) {
            New-Item -ItemType Directory -Force -Path $PluginDir | Out-Null
        }
        Get-ChildItem -Force $SrcRoot | Where-Object { $_.Name -notin @('data', '.git', 'target') } | ForEach-Object {
            Copy-Item -Recurse -Force $_.FullName (Join-Path $PluginDir $_.Name)
        }
    } finally {
        Remove-Item -Force -ErrorAction SilentlyContinue $TmpZip
        Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $TmpExt
    }
}

if ($BackupData -and (Test-Path $BackupData)) {
    New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir 'data') | Out-Null
    Copy-Item -Recurse -Force "$BackupData\*" (Join-Path $PluginDir 'data')
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $BackupData
}

$BinPath = Join-Path $PluginDir 'bin\token-heatmap.exe'
if (Get-Command cargo -ErrorAction SilentlyContinue) {
    Write-Host '[token-heatmap] Building native Rust binary...' -ForegroundColor Cyan
    Push-Location $PluginDir
    try {
        cargo build --release --manifest-path rust/Cargo.toml
        if ($LASTEXITCODE -ne 0) {
            throw "cargo build failed with exit code $LASTEXITCODE"
        }
        New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir 'bin') | Out-Null
        if (Test-Path $BinPath) {
            $OldBin = "$BinPath.old"
            Remove-Item -Force -ErrorAction SilentlyContinue $OldBin
            try { Move-Item -Force $BinPath $OldBin } catch {}
        }
        Copy-Item -Force (Join-Path $PluginDir 'rust\target\release\token-heatmap.exe') $BinPath
    } finally {
        Pop-Location
    }
} elseif (-not (Test-Path $BinPath)) {
    throw "Missing $BinPath and cargo is not installed. Please install Rust (https://rustup.rs) or download a release containing bin/token-heatmap.exe."
}

Write-Host '[token-heatmap] Done! Pure Rust binary ready (zero Python required). Please reload plugins or restart Antigravity.' -ForegroundColor Green
