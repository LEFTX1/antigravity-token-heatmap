$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$RepoUrl = "https://github.com/LEFTX1/antigravity-token-heatmap.git"
$PluginRoot = Join-Path $HOME ".gemini\config\plugins"
$TargetDir = Join-Path $PluginRoot "token-heatmap"

Write-Host ">>> Installing Antigravity Token Heatmap Cockpit..." -ForegroundColor Cyan

New-Item -ItemType Directory -Force -Path $PluginRoot | Out-Null

$hasAgy = $null -ne (Get-Command agy -ErrorAction SilentlyContinue)
$hasGit = $null -ne (Get-Command git -ErrorAction SilentlyContinue)

function Install-ZipArchive($DestDir) {
    $zipPath = Join-Path $env:TEMP ("antigravity-token-heatmap-" + [Guid]::NewGuid().ToString("N") + ".zip")
    $extractPath = Join-Path $env:TEMP ("antigravity-token-heatmap-extract-" + [Guid]::NewGuid().ToString("N"))
    try {
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -Uri "https://github.com/LEFTX1/antigravity-token-heatmap/archive/refs/heads/main.zip" -OutFile $zipPath -UseBasicParsing
        Expand-Archive -Path $zipPath -DestinationPath $extractPath -Force
        $inner = Get-ChildItem $extractPath -Directory | Select-Object -First 1
        if (-not $inner) { throw "Downloaded archive is empty." }
        Move-Item -Path $inner.FullName -Destination $DestDir
    } finally {
        Remove-Item -Force $zipPath -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force $extractPath -ErrorAction SilentlyContinue
    }
}

if (Test-Path (Join-Path $TargetDir ".git")) {
    Write-Host ">>> Updating existing git installation in $TargetDir" -ForegroundColor Gray
    if ($hasGit) {
        $dirty = git -C $TargetDir status --porcelain --untracked-files=no
        if ($LASTEXITCODE -eq 0 -and $dirty) {
            throw "Local git repo has uncommitted changes in $TargetDir. Please commit or stash them first."
        }
        git -C $TargetDir pull --ff-only
    } else {
        Write-Warning "git not found in PATH; skipping git pull."
    }
} elseif (Test-Path $TargetDir) {
    Write-Host ">>> Backing up existing non-git plugin folder..." -ForegroundColor Yellow
    $bak = "$TargetDir.bak.$(Get-Date -Format 'yyyyMMddHHmmss')"
    Move-Item -Path $TargetDir -Destination $bak
    if ($hasGit) {
        git clone --depth 1 $RepoUrl $TargetDir
    } else {
        Install-ZipArchive $TargetDir
    }
    $oldData = Join-Path $bak "data"
    if (Test-Path $oldData) {
        Copy-Item -Recurse -Force $oldData (Join-Path $TargetDir "data")
    }
} elseif ($hasAgy) {
    Write-Host ">>> Installing via Antigravity CLI (agy)..." -ForegroundColor Gray
    agy plugin install https://github.com/LEFTX1/antigravity-token-heatmap
} elseif ($hasGit) {
    Write-Host ">>> Cloning plugin into $TargetDir ..." -ForegroundColor Gray
    git clone --depth 1 $RepoUrl $TargetDir
} else {
    Write-Host ">>> Downloading zip archive..." -ForegroundColor Gray
    Install-ZipArchive $TargetDir
}

$Refreshed = $false
try {
    $LsAddr = $env:ANTIGRAVITY_LS_ADDRESS
    $LsCsrf = $env:ANTIGRAVITY_CSRF_TOKEN
    if (-not $LsAddr -or -not $LsCsrf) {
        foreach ($sub in @("antigravity", "antigravity-ide")) {
            $dDir = Join-Path $env:USERPROFILE ".gemini\$sub\daemon"
            if (Test-Path $dDir) {
                $latest = Get-ChildItem $dDir -Filter "*.json" -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
                if ($latest) {
                    $dInfo = Get-Content $latest.FullName -Raw | ConvertFrom-Json
                    if ($dInfo.httpPort -and $dInfo.csrfToken -and (Get-Process -Id ([int]$dInfo.pid) -ErrorAction SilentlyContinue)) {
                        $LsAddr = "127.0.0.1:$($dInfo.httpPort)"
                        $LsCsrf = "$($dInfo.csrfToken)"
                        break
                    }
                }
            }
        }
    }
    if ($LsAddr -and $LsCsrf) {
        $LsAddr = $LsAddr -replace '^localhost:', '127.0.0.1:'
        Invoke-RestMethod -Uri "http://$LsAddr/exa.language_server_pb.LanguageServerService/RefreshMcpServers" -Method Post -Headers @{ "Content-Type" = "application/json"; "x-codeium-csrf-token" = $LsCsrf } -Body '{"serverName":"token-heatmap_heatmap"}' -TimeoutSec 3 | Out-Null
        $Refreshed = $true
        Write-Host ">>> Triggered Antigravity MCP hot-reload (token-heatmap_heatmap)." -ForegroundColor Green
    }
} catch {}

$pyCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $pyCmd) { $pyCmd = Get-Command py -ErrorAction SilentlyContinue }
if ($pyCmd) {
    Write-Host ">>> Checking Python MCP SDK dependency..." -ForegroundColor Gray
    & $pyCmd.Source -c "import mcp" 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host ">>> Installing mcp>=1.2.0 via pip..." -ForegroundColor Yellow
        & $pyCmd.Source -m pip install --upgrade "mcp>=1.2.0"
    } else {
        Write-Host ">>> Python mcp package already installed." -ForegroundColor Green
    }
} else {
    Write-Warning "Python 3.10+ not found on PATH. Please install Python 3.10+ and run: pip install mcp>=1.2.0"
}

Write-Host ""
Write-Host "Installation complete!" -ForegroundColor Green
Write-Host "Installed at: $TargetDir" -ForegroundColor Cyan
if ($Refreshed) {
    Write-Host "Next step: MCP server reloaded automatically; reopen 'Token 热力图' panel if open." -ForegroundColor White
} else {
    Write-Host "Next step: Reload plugins in Antigravity or ask Antigravity: '打开我的 Token 热力图'" -ForegroundColor White
}
