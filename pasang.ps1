# Copies Lumiherd (layout + mods) into the Herdr app's home on Windows, as pasang.sh
# does on macOS and Linux (no rsync here). Herdr reloads them live.
#   powershell -ExecutionPolicy Bypass -File pasang.ps1
$ErrorActionPreference = "Stop"
$src = Join-Path $PSScriptRoot "lumiherd"
$home_ = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $env:USERPROFILE ".config\herdr-app" }
$hc = Join-Path $env:LOCALAPPDATA "Programs\herdr-core\hc.exe"
$app = Join-Path $env:LOCALAPPDATA "Programs\herdr-app\herdr-app.exe"
if (-not (Test-Path $hc)) { $hc = (Get-Command hc -ErrorAction SilentlyContinue).Source }
if (-not (Test-Path $app)) { $app = (Get-Command herdr-app -ErrorAction SilentlyContinue).Source }

# The small shell under the right panel shows the terminal named lumi-shell. Herdr drops
# a terminal block whose terminal is gone, so start it first. It loops: `exit` gives a
# fresh PowerShell.
if ($hc) {
  & $hc get lumi-shell *> $null
  if ($LASTEXITCODE -ne 0) {
    & $hc run --bg --no-notify --no-parent --keep --name lumi-shell --cwd "$env:USERPROFILE" -- powershell -NoLogo -Command "while (`$true) { powershell -NoLogo }" | Out-Null
  }
}

foreach ($d in @("mods", "layouts", "imul", "brand")) { New-Item -ItemType Directory -Force (Join-Path $home_ $d) | Out-Null }
Copy-Item (Join-Path $src "mods\*") (Join-Path $home_ "mods") -Recurse -Force
Copy-Item (Join-Path $src "layouts\*") (Join-Path $home_ "layouts") -Recurse -Force
# Imul, Lumi's little robot, as the agents' icon (a helmet colour per agent). Its
# programs.json goes in when there is none; into one already there only the programs
# it lacks are added: an entry of your own is never replaced.
Copy-Item (Join-Path $src "imul\*.png") (Join-Path $home_ "imul") -Force
$progs = Join-Path $home_ "programs.json"
if (-not (Test-Path $progs)) { Copy-Item (Join-Path $src "imul\programs.json") $progs }
else {
  try {
    $mine = Get-Content -Raw $progs | ConvertFrom-Json
    $ours = Get-Content -Raw (Join-Path $src "imul\programs.json") | ConvertFrom-Json
    if (-not $mine.programs) { $mine | Add-Member -NotePropertyName programs -NotePropertyValue ([pscustomobject]@{}) }
    $added = $false
    foreach ($p in $ours.programs.PSObject.Properties) {
      if (-not $mine.programs.PSObject.Properties[$p.Name]) { $mine.programs | Add-Member -NotePropertyName $p.Name -NotePropertyValue $p.Value; $added = $true }
    }
    # WriteAllText without a BOM: PowerShell 5's Set-Content writes one, which Herdr can't read.
    if ($added) { [IO.File]::WriteAllText($progs, ($mine | ConvertTo-Json -Depth 6), (New-Object Text.UTF8Encoding $false)) }
  } catch {}
}
# The brand row's picture (Lumi), when you haven't put one of your own.
if (-not (Test-Path (Join-Path $home_ "brand\lumiherd.png"))) { Copy-Item (Join-Path $src "brand\lumiherd.png") (Join-Path $home_ "brand\lumiherd.png") }

# Check each mod (needs the desktop: skipped over ssh, where Herdr can't open a window).
if ($app -and [Environment]::UserInteractive -and -not $env:SSH_CONNECTION) {
  Get-ChildItem (Join-Path $src "mods") -Directory | ForEach-Object {
    & $app check (Join-Path $home_ "mods\$($_.Name)") *> $null
    if ($LASTEXITCODE -ne 0) { "check failed: $($_.Name)" }
  }
}
# Panels from other repos (Herdr-Roundup, munza/herdr-mods): not in this one.
foreach ($m in @("roundup-files", "roundup-preview", "better-changes")) {
  if (-not (Test-Path (Join-Path $home_ "mods\$m"))) { "missing ${m}: the Files/Changes panels need Herdr-Roundup's mods/$m (roundup-*) or munza/herdr-mods' (better-changes) in $home_\mods" }
}
# Claude Code's own mods (tool-fold: tool calls that open and close), for every session.
# python first: python3 on Windows is often the Store's stub.
$py = (Get-Command python -ErrorAction SilentlyContinue).Source
if (-not $py) { $py = (Get-Command python3 -ErrorAction SilentlyContinue).Source }
if ($py) { & $py (Join-Path $PSScriptRoot "claude-code\install.py"); if ($LASTEXITCODE -ne 0) { "claude-code mods not installed" } } else { "claude-code mods not installed: no python" }
"Lumiherd installed in $home_ (switch: herdr-app do layout.switch '{`"name`":`"lumiherd`"}')"
