<#
.SYNOPSIS
  Installs the DESKOS laptop agent for the current Windows user and starts it at logon.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File installer\install.ps1 -Server https://deskos.example.com -Token da_xxx

  Requires Python 3.11+ (https://www.python.org/downloads/, tick "Add to PATH").
  Installs to %LOCALAPPDATA%\DESKOS\agent. No admin rights needed. Nothing listens on the network.
#>
param(
  [Parameter(Mandatory = $true)][string]$Server,
  [Parameter(Mandatory = $true)][string]$Token,
  [switch]$NoAutostart
)
$ErrorActionPreference = 'Stop'
$src = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $env:LOCALAPPDATA 'DESKOS\agent'

Write-Host "Installing DESKOS agent to $dest"
New-Item -ItemType Directory -Force $dest | Out-Null
foreach ($d in 'agent', 'collectors', 'communication', 'config') {
  Copy-Item -Recurse -Force (Join-Path $src $d) $dest
}
Copy-Item -Force (Join-Path $src 'requirements.txt') $dest

$py = (Get-Command py -ErrorAction SilentlyContinue)
if ($py) { & py -3 -m venv (Join-Path $dest '.venv') } else { & python -m venv (Join-Path $dest '.venv') }
$vpy = Join-Path $dest '.venv\Scripts\python.exe'
& $vpy -m pip install --quiet --upgrade pip
& $vpy -m pip install --quiet -r (Join-Path $dest 'requirements.txt')

Push-Location $dest
& $vpy -m agent pair --server $Server --token $Token
Pop-Location

if (-not $NoAutostart) {
  # pythonw = no console window. Runs as you, only while you're logged in.
  $pyw = Join-Path $dest '.venv\Scripts\pythonw.exe'
  $action = New-ScheduledTaskAction -Execute $pyw -Argument '-m agent run' -WorkingDirectory $dest
  $trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
  Register-ScheduledTask -TaskName 'DESKOS Agent' -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
  Start-ScheduledTask -TaskName 'DESKOS Agent'
  Write-Host "Started. It will run automatically when you sign in to Windows."
}
Write-Host "Logs: $env:APPDATA\DESKOS\agent.log"
