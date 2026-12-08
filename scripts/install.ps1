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
if (-not (Test-Path $BinPath)) {
    if (Get-Command cargo -ErrorAction SilentlyContinue) {
        Write-Host '[token-heatmap] Building native Rust binary...' -ForegroundColor Cyan
        Push-Location $PluginDir
        try {
            cargo build --release --manifest-path rust/Cargo.toml
            New-Item -ItemType Directory -Force -Path (Join-Path $PluginDir 'bin') | Out-Null
            Copy-Item -Force (Join-Path $PluginDir 'rust\target\release\token-heatmap.exe') $BinPath
        } finally {
            Pop-Location
        }
    } else {
        throw "Missing $BinPath and cargo is not installed. Please install Rust (https://rustup.rs) or download a release containing bin/token-heatmap.exe."
    }
}

# Hot-reload running Antigravity Language Server if present
$DaemonDir = Join-Path $env:USERPROFILE '.gemini\antigravity\daemon'
if (Test-Path $DaemonDir) {
    $Files = Get-ChildItem -Path $DaemonDir -Filter '*.json' | Sort-Object LastWriteTime -Descending
    foreach ($f in $Files) {
        try {
            $info = Get-Content $f.FullName -Raw | ConvertFrom-Json
            if ($info.httpPort -and $info.csrfToken) {
                $body = @{ serverName = $ServerName } | ConvertTo-Json -Compress
                Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$($info.httpPort)/exa.language_server_pb.LanguageServerService/RefreshMcpServers" `
                    -Headers @{ 'x-codeium-csrf-token' = $info.csrfToken; 'Content-Type' = 'application/json' } `
                    -Body $body -TimeoutSec 3 | Out-Null
                Write-Host "[token-heatmap] Reloaded MCP server $ServerName via Language Server." -ForegroundColor Green
                break
            }
        } catch {}
    }
}

Write-Host '[token-heatmap] Done! Pure Rust binary ready (zero Python required).' -ForegroundColor Green
