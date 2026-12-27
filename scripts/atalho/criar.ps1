# Cria (ou refaz) o atalho "Eslen Books" na área de trabalho.
# Rodar: powershell -ExecutionPolicy Bypass -File scripts\atalho\criar.ps1

$ErrorActionPreference = 'Stop'
$pasta = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)

node (Join-Path $PSScriptRoot 'gerar-icone.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Não consegui gerar o ícone.' }

$destino = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Eslen Books.lnk'
$atalho = (New-Object -ComObject WScript.Shell).CreateShortcut($destino)
$atalho.TargetPath = "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe"
$atalho.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSScriptRoot\abrir.ps1`""
$atalho.WorkingDirectory = $pasta
$atalho.IconLocation = "$PSScriptRoot\eslen.ico,0"
$atalho.WindowStyle = 7  # minimizado: o PowerShell nem pisca na tela
$atalho.Description = 'Abre a biblioteca Eslen Books'
$atalho.Save()

Write-Host "Atalho criado em $destino"
