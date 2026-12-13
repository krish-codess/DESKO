# Removes the DESKOS agent, its scheduled task and saved credentials for the current user.
$ErrorActionPreference = 'SilentlyContinue'
Stop-ScheduledTask -TaskName 'DESKOS Agent'
Unregister-ScheduledTask -TaskName 'DESKOS Agent' -Confirm:$false
Get-Process pythonw | Where-Object { $_.Path -like "$env:LOCALAPPDATA\DESKOS\agent\*" } | Stop-Process -Force
Remove-Item -Recurse -Force (Join-Path $env:LOCALAPPDATA 'DESKOS\agent')
Remove-Item -Force (Join-Path $env:APPDATA 'DESKOS\agent.json')
Write-Host 'DESKOS agent removed. Also disconnect the device in DESKOS Settings > Devices.'
