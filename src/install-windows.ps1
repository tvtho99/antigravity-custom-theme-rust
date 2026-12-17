$ErrorActionPreference = 'Stop'
$name = $env:AGY_INSTALL_TASK
$root = $env:AGY_INSTALL_ROOT
$daemon = $env:AGY_INSTALL_DAEMON
$arguments = $env:AGY_INSTALL_ARGS
$manifestPath = $env:AGY_INSTALL_MANIFEST
$description = 'Antigravity Custom Theme Rust Daemon'
$startup = [Environment]::GetFolderPath('Startup')
if (!$startup) { throw 'Could not resolve the user Startup directory' }
$link = Join-Path $startup 'AntigravityCustomTheme.lnk'
$wsh = New-Object -ComObject WScript.Shell

function Read-Manifest {
    if (!(Test-Path -LiteralPath $manifestPath)) { return }
    $file = Get-Item -LiteralPath $manifestPath -Force
    if ($file.PSIsContainer -or ($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $file.Length -gt 262144) {
        throw 'Invalid installation manifest file'
    }
    $record = Get-Content -LiteralPath $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($record.version -ne 1 -or $record.root -ine $root -or $record.working_directory -ine $root -or
        $record.kind -cnotin @('task', 'startup') -or $record.executable -isnot [string] -or $record.arguments -isnot [string]) {
        throw 'Invalid installation manifest'
    }
    return $record
}

function Publish-Manifest {
    param([hashtable]$Resource)
    $Resource.version = 1
    $Resource.root = $root
    $Resource.executable = $daemon
    $Resource.arguments = $arguments
    $Resource.working_directory = $root
    $temporary = Join-Path $root ('.agy-install-' + [Guid]::NewGuid().ToString('N') + '.tmp')
    try {
        $json = ConvertTo-Json $Resource -Compress
        if ([Text.Encoding]::UTF8.GetByteCount($json) -gt 262144) { throw 'Installation manifest exceeds size limit' }
        [IO.File]::WriteAllText($temporary, $json)
        if (Test-Path -LiteralPath $manifestPath) {
            [IO.File]::Replace($temporary, $manifestPath, [NullString]::Value)
        } else {
            [IO.File]::Move($temporary, $manifestPath)
        }
    } finally {
        if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary -Force }
    }
}

function Read-ShortcutHash {
    if (!(Test-Path -LiteralPath $link)) { return }
    $item = Get-Item -LiteralPath $link -Force
    if ($item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $item.Length -gt 262144) {
        throw 'Invalid Startup shortcut file'
    }
    (Get-FileHash -LiteralPath $link -Algorithm SHA256).Hash
}

function Wait-ForDaemon {
    param([int]$ExpectedPid = 0)
    $recordPath = Join-Path $root 'daemon.pid'
    for ($attempt = 0; $attempt -lt 20; $attempt++) {
        if (Test-Path -LiteralPath $recordPath -PathType Leaf) {
            try {
                $record = Get-Item -LiteralPath $recordPath -Force
                if ($record.Length -le 16384 -and !($record.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                    $instance = Get-Content -LiteralPath $recordPath -Raw -Encoding UTF8 | ConvertFrom-Json
                    $process = Get-Process -Id $instance.pid -ErrorAction Stop
                    if ($instance.root -ieq $root -and $process.Path -ieq $daemon -and
                        (!$ExpectedPid -or $ExpectedPid -eq $instance.pid)) { return $instance.pid }
                }
            } catch {}
        }
        Start-Sleep -Milliseconds 150
    }
    throw 'The expected daemon did not publish its identity'
}

$mode = $env:AGY_INSTALL_MODE
$record = Read-Manifest
$existing = $null
$schedulerAvailable = $true
try {
    $existing = Get-ScheduledTask -TaskPath '\' -ErrorAction Stop | Where-Object TaskName -EQ $name
} catch {
    if ($record.kind -ceq 'task' -or ($mode -ceq 'uninstall' -and $record.kind -cne 'startup')) { throw }
    $schedulerAvailable = $false
}
$priorXml = $null
$priorHash = Read-ShortcutHash
if ($existing) {
    $priorXml = Export-ScheduledTask -TaskName $name -TaskPath '\'
    if ($record) {
        if ($record.kind -cne 'task' -or $record.path -cne "\$name" -or $record.xml -cne $priorXml -or
            $existing.Actions.Execute -ine $record.executable -or $existing.Actions.Arguments -cne $record.arguments -or
            $existing.Actions.WorkingDirectory -ine $record.working_directory) {
            throw 'Scheduled Task changed since installation and was preserved'
        }
    } elseif ($existing.Description -ne $description -or @($existing.Actions).Count -ne 1 -or
        $existing.Actions.Execute -ine $daemon -or $existing.Actions.WorkingDirectory -ine $root) {
        throw 'The Scheduled Task belongs to another installation'
    }
}
if ($priorHash) {
    if ($record) {
        if ($record.kind -cne 'startup' -or $record.path -ine $link -or $record.sha256 -cne $priorHash) {
            throw 'Startup shortcut changed since installation and was preserved'
        }
    } else {
        $shortcut = $wsh.CreateShortcut($link)
        if ($shortcut.Description -ne $description -or $shortcut.TargetPath -ine $daemon -or $shortcut.WorkingDirectory -ine $root) {
            throw 'The Startup shortcut belongs to another installation'
        }
    }
}

if ($mode -ceq 'uninstall') {
    if ($existing) {
        if ($priorXml -cne (Export-ScheduledTask -TaskName $name -TaskPath '\')) { throw 'Scheduled Task changed during uninstall' }
        if ($existing.State -eq 'Running') { Stop-ScheduledTask -TaskName $name -TaskPath '\' }
        Unregister-ScheduledTask -TaskName $name -TaskPath '\' -Confirm:$false
    }
    if ($priorHash) {
        if ($priorHash -cne (Read-ShortcutHash)) { throw 'Startup shortcut changed during uninstall' }
        Remove-Item -LiteralPath $link -Force
    }
    if ($record) { Remove-Item -LiteralPath $manifestPath -Force }
    return
}
if ($mode -ceq 'check') { return }
if ($mode -cne 'install') { throw 'Unknown installer operation' }

$priorBytes = if ($priorHash) { [IO.File]::ReadAllBytes($link) }
if ($schedulerAvailable) {
    $priorRunning = $existing -and ($existing.State -eq 'Running' -or $env:AGY_INSTALL_WAS_RUNNING -ceq '1')
    $registered = $false
    $newXml = $null
    $linkRemoved = $false
    try {
        if ($existing -and $existing.State -eq 'Running') {
            Stop-ScheduledTask -TaskName $name -TaskPath '\'
        }
        $action = New-ScheduledTaskAction -Execute $daemon -Argument $arguments -WorkingDirectory $root
        $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
        $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -Priority 4
        Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $action -Trigger $trigger -Settings $settings -Description $description -Force | Out-Null
        $registered = $true
        $newXml = Export-ScheduledTask -TaskName $name -TaskPath '\'
        Start-ScheduledTask -TaskName $name -TaskPath '\'
        $runningPid = Wait-ForDaemon
        if ($priorHash) {
            if ($priorHash -cne (Read-ShortcutHash)) { throw 'Startup shortcut changed during install' }
            Remove-Item -LiteralPath $link -Force
            $linkRemoved = $true
        }
        Publish-Manifest @{ kind = 'task'; path = "\$name"; xml = $newXml }
        Write-Output "TASK $runningPid"
        return
    } catch {
        $installFailure = $_
        if ($registered) {
            if ($newXml -cne (Export-ScheduledTask -TaskName $name -TaskPath '\')) {
                throw 'Scheduled Task changed during install and was preserved'
            }
            Stop-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
            Unregister-ScheduledTask -TaskName $name -TaskPath '\' -Confirm:$false
            if ($priorXml) {
                Register-ScheduledTask -TaskName $name -TaskPath '\' -Xml $priorXml -Force | Out-Null
            }
        }
        if ($linkRemoved -and !(Test-Path -LiteralPath $link)) {
            [IO.File]::WriteAllBytes($link, [byte[]]$priorBytes)
        }
        if ($priorRunning) {
            Start-ScheduledTask -TaskName $name -TaskPath '\'
        }
        if ($existing -or $newXml) {
            if ($existing -or $linkRemoved) { throw $installFailure }
        }
    }
}

$createdHash = $null
$child = $null
try {
    if ($priorHash -cne (Read-ShortcutHash)) { throw 'Startup shortcut changed before fallback' }
    $shortcut = $wsh.CreateShortcut($link)
    $shortcut.TargetPath = $daemon
    $shortcut.Arguments = $arguments
    $shortcut.WorkingDirectory = $root
    $shortcut.Description = $description
    $shortcut.Save()
    $createdHash = Read-ShortcutHash
    if (!$createdHash) { throw 'The Startup shortcut was not created' }
    $child = Start-Process -FilePath $daemon -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru
    $runningPid = Wait-ForDaemon -ExpectedPid $child.Id
    Publish-Manifest @{ kind = 'startup'; path = $link; sha256 = $createdHash }
    Write-Output "STARTUP $runningPid"
} catch {
    if ($child -and !$child.HasExited) { $child.Kill() }
    if ($createdHash -and $createdHash -ceq (Read-ShortcutHash)) {
        if ($priorHash) { [IO.File]::WriteAllBytes($link, [byte[]]$priorBytes) }
        else { Remove-Item -LiteralPath $link -Force }
    }
    throw
}
