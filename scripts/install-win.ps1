param(
    [switch]$NoStartup,
    [switch]$WatchThemes
)

$ErrorActionPreference = 'Stop'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = Split-Path -Parent $ScriptDir
$CliExe = Join-Path $RepoRoot 'target\release\agy-theme.exe'
$DaemonExe = Join-Path $RepoRoot 'target\release\agy-theme-daemon.exe'

$BinariesMissing = (-not (Test-Path $CliExe) -or -not (Test-Path $DaemonExe))
$BinariesStale = $false

if (-not $BinariesMissing -and (Test-Path (Join-Path $RepoRoot 'Cargo.toml'))) {
    $OldestBinary = @(
        (Get-Item -LiteralPath $CliExe).LastWriteTimeUtc,
        (Get-Item -LiteralPath $DaemonExe).LastWriteTimeUtc
    ) | Sort-Object | Select-Object -First 1

    $RustInputs = @(Get-Item -LiteralPath (Join-Path $RepoRoot 'Cargo.toml'))
    $CargoLock = Join-Path $RepoRoot 'Cargo.lock'
    if (Test-Path -LiteralPath $CargoLock) {
        $RustInputs += Get-Item -LiteralPath $CargoLock
    }
    $SrcDir = Join-Path $RepoRoot 'src'
    if (Test-Path -LiteralPath $SrcDir) {
        $RustInputs += Get-ChildItem -LiteralPath $SrcDir -Recurse -File
    }
    $NewestInput = ($RustInputs | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc
    if ($NewestInput -gt $OldestBinary) {
        $BinariesStale = $true
    }
}

if ($BinariesMissing -or $BinariesStale) {
    $CargoCmd = Get-Command cargo -ErrorAction SilentlyContinue
    if (-not $CargoCmd) {
        if ($BinariesMissing) {
            Write-Error "Release binaries missing and 'cargo' not found in PATH. Install Rust or build first."
        }
        Write-Warning "[install-win] Rust sources are newer than target\release binaries, but 'cargo' was not found in PATH. Continuing with existing binaries."
    } else {
        if ($BinariesStale -and (Test-Path $CliExe)) {
            Write-Host "[install-win] Stopping running daemon before rebuilding stale Rust binaries..."
            & $CliExe --root $RepoRoot stop
            if ($LASTEXITCODE -ne 0) {
                Write-Error "Failed to stop running daemon before rebuilding Rust binaries (exit code $LASTEXITCODE)."
            }
        }
        Write-Host "[install-win] Building Rust release binaries (cargo build --release --locked)..."
        Push-Location $RepoRoot
        try {
            & $CargoCmd.Source build --release --locked
            if ($LASTEXITCODE -ne 0) {
                Write-Error "cargo build --release --locked failed with exit code $LASTEXITCODE."
            }
        } finally {
            Pop-Location
        }
    }
}

$ArgsList = @('--root', $RepoRoot, 'install')
if ($NoStartup) { $ArgsList += '--no-startup' }
if ($WatchThemes) { $ArgsList += '--watch-themes' }

& $CliExe @ArgsList
exit $LASTEXITCODE
