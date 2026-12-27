# O que o atalho "Eslen Books" da área de trabalho roda: sobe a biblioteca
# (se ainda não estiver no ar) e abre no navegador.
#
# A porta é 3333, fixa: a 3000 e a 3001 já são de outros programas
# desta máquina. Fixa porque tema e preferências do leitor ficam no
# localStorage, que é por endereço — mudar a porta é perder as preferências.
# Ela mora no package.json (scripts dev e start); este $porta só confere.

$ErrorActionPreference = 'Stop'
$pasta = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$porta = 3333
$endereco = "http://localhost:$porta"

function Avisar($texto) {
  Add-Type -AssemblyName System.Windows.Forms
  [System.Windows.Forms.MessageBox]::Show($texto, 'Eslen Books') | Out-Null
}

# O atalho roda este script escondido: erro que não vira aviso some sem rastro.
trap { Avisar "Não consegui abrir a biblioteca: $_"; exit 1 }

function DonoDaPorta {
  $c = Get-NetTCPConnection -LocalPort $porta -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($c) { Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue }
}

# Dois cliques seguidos no atalho não podem subir dois servidores: o segundo
# espera o primeiro terminar e só abre outra aba.
$trava = New-Object System.Threading.Mutex($false, 'EslenBooksAbrir')
[void]$trava.WaitOne()
try {
  $dono = DonoDaPorta
  if ($dono -and $dono.Name -ne 'node') {
    Avisar "A porta $porta está ocupada por outro programa ($($dono.Name)). Feche-o e abra de novo."
    exit 1
  }

  if (-not $dono) {
    # Janela minimizada, e não escondida: fica na barra de tarefas, e fechar
    # ela desliga a biblioteca (o next dev cresce em memória com as horas;
    # fechar e abrir de novo resolve). Se o servidor cair, o "pause" segura
    # a janela aberta com o erro à vista.
    $comando = "title Eslen Books - servidor (feche para desligar) && npm run dev || pause"
    $janela = Start-Process cmd.exe -ArgumentList '/c', $comando -WorkingDirectory $pasta -WindowStyle Minimized -PassThru
    $inicio = Get-Date

    while (-not (DonoDaPorta)) {
      if ($janela.HasExited) { exit 0 }  # fecharam a janela antes de subir
      $passou = ((Get-Date) - $inicio).TotalSeconds
      # O npm é filho direto do cmd; sem ele, o servidor morreu e a janela
      # está parada no "pause", mostrando o porquê.
      $npm = Get-CimInstance Win32_Process -Filter "ParentProcessId=$($janela.Id) AND Name='node.exe'"
      if (($passou -gt 5 -and -not $npm) -or $passou -gt 180) {
        Avisar "A biblioteca não subiu. O erro está na janela `"Eslen Books - servidor`", na barra de tarefas."
        exit 1
      }
      Start-Sleep -Milliseconds 700
    }
  }

  # Abre no Chrome, a pedido dele (antes era o Zen), mesmo que o padrão do
  # Windows mude; o padrão só entra se o Chrome sumir.
  $chrome = Get-ChildItem 'HKLM:\SOFTWARE\Clients\StartMenuInternet', 'HKCU:\SOFTWARE\Clients\StartMenuInternet' -ErrorAction SilentlyContinue |
    ForEach-Object { (Get-ItemProperty (Join-Path $_.PSPath 'shell\open\command') -ErrorAction SilentlyContinue).'(default)' } |
    Where-Object { $_ -match 'Google\\Chrome\\Application\\chrome\.exe' } | Select-Object -First 1
  if ($chrome) {
    Start-Process ($chrome.Trim('"')) -ArgumentList $endereco
  } else {
    Start-Process $endereco
  }
} finally {
  $trava.ReleaseMutex()
}
