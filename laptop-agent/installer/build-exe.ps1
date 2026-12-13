# Optional: build a single deskos-agent.exe with PyInstaller so the laptop needs no Python.
#   powershell -ExecutionPolicy Bypass -File installer\build-exe.ps1
# Output: dist\deskos-agent.exe  (then: deskos-agent.exe pair --server ... --token ... ; deskos-agent.exe run)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
& .\.venv\Scripts\python.exe -m pip install --quiet pyinstaller
& .\.venv\Scripts\pyinstaller.exe --onefile --noconsole --name deskos-agent --paths . `
  --hidden-import win32timezone agent\__main__.py
Pop-Location
Write-Host "Built $root\dist\deskos-agent.exe"
