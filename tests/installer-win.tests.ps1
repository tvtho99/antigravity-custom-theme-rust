$ErrorActionPreference = 'Stop'
$root = Join-Path ([IO.Path]::GetTempPath()) ('agy-installer-fixture-' + [Guid]::NewGuid().ToString('N'))
$script:fixtureStartup = Join-Path $root 'startup'
$null = New-Item -ItemType Directory -Path $root, $script:fixtureStartup
$source = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../src/install-windows.ps1') -Raw
$installer = [scriptblock]::Create($source.Replace("[Environment]::GetFolderPath('Startup')", '$script:fixtureStartup'))

$env:AGY_INSTALL_TASK = 'FakeThemeTask'
$env:AGY_INSTALL_ROOT = $root
$env:AGY_INSTALL_DAEMON = Join-Path $root 'agy-theme-daemon.exe'
$env:AGY_INSTALL_ARGS = "--root ""$root"""
$env:AGY_INSTALL_MANIFEST = Join-Path $root 'agy-installation.json'
$env:AGY_INSTALL_WAS_RUNNING = '0'
$script:link = Join-Path $script:fixtureStartup 'AntigravityCustomTheme.lnk'
$script:fakeDaemonRecord = Join-Path $root 'daemon.pid'
@{ root = $root; pid = 34 } | ConvertTo-Json | Set-Content -LiteralPath $script:fakeDaemonRecord

function New-ScheduledTaskAction {
    param($Execute, $Argument, $WorkingDirectory)
    [pscustomobject]@{ Execute = $Execute; Arguments = $Argument; WorkingDirectory = $WorkingDirectory }
}
function Get-ScheduledTask {
    if ($script:failDiscovery) { throw 'Simulated Task Scheduler access denied' }
    if ($script:nativeTask) { $script:nativeTask }
}
function Export-ScheduledTask {
    if (!$script:nativeTask) { throw 'Fixture has no Task XML' }
    ConvertTo-Json $script:nativeTask -Depth 4 -Compress
}
function New-ScheduledTaskTrigger { 'fixture-trigger' }
function New-ScheduledTaskSettingsSet {
    param([int]$Priority = 7)
    $script:taskPriority = $Priority
    [pscustomobject]@{ Priority = $Priority }
}
function Register-ScheduledTask {
    param($Xml, $Action, $Description)
    if ($Xml) {
        $script:nativeTask = $Xml | ConvertFrom-Json
        $script:restored = $true
    } else {
        $script:nativeTask = [pscustomobject]@{
            TaskName = $env:AGY_INSTALL_TASK; Description = $Description; Actions = $Action; State = 'Ready'
        }
        $script:registered = $true
    }
}
function Start-ScheduledTask {
    if ($script:failStarts -gt 0) { $script:failStarts--; throw 'Simulated service start failure' }
    $script:started = $true
}
function Stop-ScheduledTask { $script:stopped = $true }
function Unregister-ScheduledTask { $script:removed = $true; $script:nativeTask = $null }
function Get-Process { [pscustomobject]@{ Path = $env:AGY_INSTALL_DAEMON } }
function Start-Process { [pscustomobject]@{ Id = 34; HasExited = $true } }
function Start-Sleep {}
function New-Object {
    $shortcut = [pscustomobject]@{
        TargetPath = ''; Arguments = ''; WorkingDirectory = ''; Description = ''
    }
    $shortcut | Add-Member ScriptMethod Save {
        [IO.File]::WriteAllText($script:link, ($this | Select-Object TargetPath, Arguments, WorkingDirectory, Description | ConvertTo-Json -Compress))
        $script:fallback = $true
    }
    $shell = [pscustomobject]@{ Shortcut = $shortcut }
    $shell | Add-Member ScriptMethod CreateShortcut {
        if ([IO.File]::Exists($script:link)) {
            $stored = [IO.File]::ReadAllText($script:link) | ConvertFrom-Json
            foreach ($key in @('TargetPath', 'Arguments', 'WorkingDirectory', 'Description')) {
                $this.Shortcut.$key = $stored.$key
            }
        }
        return $this.Shortcut
    }
    return $shell
}

function Reset-Fixture {
    $script:nativeTask = $null
    $script:failStarts = 0
    $script:failDiscovery = $false
    $script:restored = $false
    $script:registered = $false
    $script:started = $false
    $script:stopped = $false
    $script:removed = $false
    $script:fallback = $false
    $script:taskPriority = $null
    foreach ($path in $env:AGY_INSTALL_MANIFEST, $script:link) {
        if ([IO.File]::Exists($path)) { Remove-Item -LiteralPath $path }
    }
}
function Invoke-Check { $env:AGY_INSTALL_MODE = 'check'; & $installer }
function Invoke-Install { $env:AGY_INSTALL_MODE = 'install'; & $installer }
function Invoke-Uninstall { $env:AGY_INSTALL_MODE = 'uninstall'; & $installer }
function Read-FixtureManifest { Get-Content -LiteralPath $env:AGY_INSTALL_MANIFEST -Raw | ConvertFrom-Json }
function Assert-Rejected {
    param([scriptblock]$Action)
    $failed = $false
    try { & $Action | Out-Null } catch { $failed = $true }
    if (!$failed) { throw 'Expected a rejection' }
}

try {
    Reset-Fixture
    $result = Invoke-Install
    $manifest = Read-FixtureManifest
    if ($result -ne 'TASK 34' -or $manifest.kind -ne 'task' -or $manifest.path -cne '\FakeThemeTask' -or
        $manifest.arguments -cne $env:AGY_INSTALL_ARGS -or $manifest.xml -cne (Export-ScheduledTask) -or
        $script:taskPriority -ne 4) {
        throw "Verified task should be recorded with exact contents, command, and normal priority (got $($script:taskPriority))"
    }
    $null = Invoke-Install
    Invoke-Uninstall
    Invoke-Uninstall
    if (!$removed -or (Test-Path $env:AGY_INSTALL_MANIFEST)) { throw 'Owned task and manifest should be removed' }

    Reset-Fixture
    $null = Invoke-Install
    $script:nativeTask.Actions.Arguments += ' --watch-themes'
    Assert-Rejected { Invoke-Install }
    Assert-Rejected { Invoke-Uninstall }
    if (!$script:nativeTask -or $removed -or !(Test-Path $env:AGY_INSTALL_MANIFEST)) { throw 'Task drift should be preserved' }

    Reset-Fixture
    $null = Invoke-Install
    $before = Get-Content -LiteralPath $env:AGY_INSTALL_MANIFEST -Raw
    $beforeTask = Export-ScheduledTask
    $script:failStarts = 1
    $env:AGY_INSTALL_WAS_RUNNING = '1'
    $env:AGY_INSTALL_ARGS += ' --watch-themes'
    $script:started = $false
    Assert-Rejected { Invoke-Install }
    if (!$restored -or !$started -or $beforeTask -cne (Export-ScheduledTask) -or
        $before -cne (Get-Content -LiteralPath $env:AGY_INSTALL_MANIFEST -Raw) -or $fallback) {
        throw 'Failed task upgrade should restore task activity and keep manifest'
    }
    $env:AGY_INSTALL_WAS_RUNNING = '0'

    Reset-Fixture
    $script:failStarts = 1
    $result = Invoke-Install
    $manifest = Read-FixtureManifest
    if ($result -ne 'STARTUP 34' -or !$fallback -or !$removed -or $manifest.kind -ne 'startup' -or
        $manifest.sha256 -cne (Get-FileHash -LiteralPath $script:link -Algorithm SHA256).Hash) {
        throw 'Fallback should record the exact shortcut after rolling back task'
    }
    [IO.File]::AppendAllText($script:link, ' ')
    Assert-Rejected { Invoke-Uninstall }
    if (!(Test-Path $script:link)) { throw 'Modified shortcut was removed' }

    Reset-Fixture
    $script:nativeTask = [pscustomobject]@{
        TaskName = $env:AGY_INSTALL_TASK; Description = 'Foreign'
        Actions = [pscustomobject]@{ Execute = $env:AGY_INSTALL_DAEMON; WorkingDirectory = $root }
        State = 'Ready'
    }
    Assert-Rejected { Invoke-Install }
    Assert-Rejected { Invoke-Uninstall }
    if ($removed -or $registered) { throw 'Foreign legacy task must remain untouched' }

    $script:nativeTask.Description = 'Antigravity Custom Theme Rust Daemon'
    Invoke-Uninstall
    if (!$removed) { throw 'Recognized pre-manifest task should remain uninstallable' }

    Reset-Fixture
    $originalManifestPath = $env:AGY_INSTALL_MANIFEST
    $env:AGY_INSTALL_MANIFEST = Join-Path $root 'absent/agy-installation.json'
    try {
        Assert-Rejected { Invoke-Install }
        if ($script:nativeTask -or (Test-Path $script:link)) {
            throw 'Failure to publish manifest must roll back new Task and Startup shortcut'
        }
    } finally {
        $env:AGY_INSTALL_MANIFEST = $originalManifestPath
    }

    Reset-Fixture
    $script:failDiscovery = $true
    $script:nativeTask = [pscustomobject]@{ TaskName = $env:AGY_INSTALL_TASK; Description = 'Inaccessible task' }
    Invoke-Check
    $result = Invoke-Install
    $manifest = Read-FixtureManifest
    if ($result -ne 'STARTUP 34' -or $manifest.kind -ne 'startup' -or $registered -or $removed -or
        $script:nativeTask.Description -ne 'Inaccessible task' -or
        $manifest.sha256 -cne (Get-FileHash -LiteralPath $script:link -Algorithm SHA256).Hash) {
        throw 'Discovery failure should fall back without changing an inaccessible task'
    }
    Invoke-Check
    $null = Invoke-Install
    Invoke-Uninstall
    if ($removed -or !$script:nativeTask -or (Test-Path $script:link) -or (Test-Path $env:AGY_INSTALL_MANIFEST)) {
        throw 'Owned Startup shortcut should remain manageable when Task Scheduler is unavailable'
    }

    Reset-Fixture
    $null = Invoke-Install
    $before = Get-Content -LiteralPath $env:AGY_INSTALL_MANIFEST -Raw
    $beforeTask = Export-ScheduledTask
    $script:failDiscovery = $true
    Assert-Rejected { Invoke-Check }
    Assert-Rejected { Invoke-Install }
    Assert-Rejected { Invoke-Uninstall }
    if ($removed -or $fallback -or $beforeTask -cne (Export-ScheduledTask) -or
        $before -cne (Get-Content -LiteralPath $env:AGY_INSTALL_MANIFEST -Raw)) {
        throw 'Recorded task and manifest must survive loss of Scheduler access'
    }

    # Verify agy-theme.bat CLI pass-through exit codes, parentheses in args, and menu [9] rebuild flow
    $repoRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
    $builtCli = Join-Path $repoRoot 'target\release\agy-theme.exe'
    if (Test-Path -LiteralPath $builtCli) {
        $batFixture = Join-Path $root 'bat-fixture'
        $batRelease = Join-Path $batFixture 'target\release'
        $fakeBin = Join-Path $batFixture 'fake-bin'
        $null = New-Item -ItemType Directory -Path $batRelease, $fakeBin -Force
        Copy-Item -LiteralPath (Join-Path $repoRoot 'agy-theme.bat') -Destination (Join-Path $batFixture 'agy-theme.bat')
        Copy-Item -LiteralPath $builtCli -Destination (Join-Path $batRelease 'agy-theme.exe')
        Copy-Item -LiteralPath $builtCli -Destination (Join-Path $batRelease 'agy-theme-daemon.exe')
        "@echo off`r`nif ""%~1""==""build"" exit /b 0`r`nexit /b 1`r`n" |
            Set-Content -LiteralPath (Join-Path $fakeBin 'cargo.cmd') -Encoding ASCII

        $prevPath = $env:PATH
        try {
            $env:PATH = "$fakeBin;$prevPath"
            $batPath = Join-Path $batFixture 'agy-theme.bat'

            # 1) Non-zero CLI exit code and parentheses in arguments must be preserved
            $null = & cmd.exe /d /s /c """$batPath"" unknown-cmd ""C:\Program Files (x86)\Antigravity"" >nul 2>&1"
            if ($LASTEXITCODE -eq 0) {
                throw "agy-theme.bat swallowed non-zero CLI exit code (got $LASTEXITCODE)"
            }

            # 2) Menu option [9] (Rebuild Rust) followed by [0] (Exit) must not crash cmd.exe parser
            $menuOut = ("9`r`n`r`n0`r`n" | & cmd.exe /d /s /c """$batPath"" 2>&1") -join "`n"
            if ($LASTEXITCODE -ne 0 -or $menuOut -notmatch '\[OK\] Bien dich thanh cong!') {
                throw "agy-theme.bat option [9] failed (exit=$LASTEXITCODE): $menuOut"
            }
        } finally {
            $env:PATH = $prevPath
        }
    }

    'Windows installer manifest fixtures passed'
} finally {
    Reset-Fixture
    Remove-Item -LiteralPath $script:fakeDaemonRecord, $script:fixtureStartup, $root -Recurse -Force -ErrorAction SilentlyContinue
}
