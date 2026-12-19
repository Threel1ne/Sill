<#
.SYNOPSIS
  Builds Sill's Microsoft Store package (Sill-<version>.msix).

.DESCRIPTION
  1. Builds the release exe (unless -SkipBuild).
  2. Copies it, the icons and the filled-in AppxManifest.xml to a staging folder.
  3. Packs them with makeappx from the Windows 10/11 SDK.

  For the Store, pass the three values from Partner Center
  (your app > Product management > Product identity) and upload the
  unsigned .msix: the Store signs it.

  To try the package on your own PC first, add -TestSign. That makes a
  self-signed certificate for the -Publisher name, signs the package with
  it, and prints how to trust it and install. Never upload a test-signed
  package to the Store.

.EXAMPLE
  .\build-msix.ps1 -IdentityName "Threelines.SillTouchpad" -Publisher "CN=AA2DF930-22D2-4F55-A36B-1319E4AF8496" -PublisherDisplayName "Threelines"

.EXAMPLE
  .\build-msix.ps1 -TestSign
#>
param(
  [string]$IdentityName = "S3DLABINNOVATION.Sill",
  [string]$Publisher = "CN=S3DLAB INNOVATION",
  [string]$PublisherDisplayName = "S3DLAB INNOVATION",
  # Must be the name reserved in Partner Center ("Sill" was taken, so the Store name is "Sill Touchpad").
  [string]$DisplayName = "Sill Touchpad",
  [string]$OutDir = "",
  [switch]$SkipBuild,
  [switch]$TestSign
)
$ErrorActionPreference = "Stop"

$here = $PSScriptRoot
$root = Resolve-Path (Join-Path $here "..\..")
$tauri = Join-Path $root "src-tauri"
if (-not $OutDir) { $OutDir = Join-Path $root "dist" }

# Version: 0.2.1 in tauri.conf.json becomes 0.2.1.0 (the Store needs four parts, the last one 0).
$conf = Get-Content (Join-Path $tauri "tauri.conf.json") -Raw | ConvertFrom-Json
$version = "$($conf.version).0"

# Windows SDK tools.
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" -ErrorAction SilentlyContinue |
  Sort-Object FullName | Select-Object -Last 1
if (-not $sdk) { throw "makeappx.exe not found. Install the Windows 10/11 SDK (Visual Studio Installer > Individual components)." }
$makeappx = $sdk.FullName
$signtool = Join-Path $sdk.DirectoryName "signtool.exe"

# 1. Build.
$target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $tauri "target" }
if (-not $SkipBuild) {
  Push-Location $tauri
  # cargo prints progress on stderr; Windows PowerShell would treat that as an error under "Stop".
  $ErrorActionPreference = "Continue"
  try { cargo build --release; if ($LASTEXITCODE -ne 0) { throw "cargo build failed" } }
  finally { Pop-Location; $ErrorActionPreference = "Stop" }
}
$exe = Join-Path $target "release\sill.exe"
if (-not (Test-Path $exe)) { throw "Not found: $exe" }

# 2. Stage.
$stage = Join-Path ([IO.Path]::GetTempPath()) "sill-msix-stage"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path (Join-Path $stage "Assets") | Out-Null
Copy-Item $exe (Join-Path $stage "Sill.exe")
Copy-Item (Join-Path $here "Assets\*") (Join-Path $stage "Assets")
Copy-Item (Join-Path $root "LICENSE") (Join-Path $stage "LICENSE.txt")

$esc = { param($s) [Security.SecurityElement]::Escape($s) }
$manifest = (Get-Content (Join-Path $here "AppxManifest.xml") -Raw).
  Replace("{{IDENTITY_NAME}}", (& $esc $IdentityName)).
  Replace("{{PUBLISHER}}", (& $esc $Publisher)).
  Replace("{{PUBLISHER_DISPLAY_NAME}}", (& $esc $PublisherDisplayName)).
  Replace("{{DISPLAY_NAME}}", (& $esc $DisplayName)).
  Replace("{{VERSION}}", $version)
[IO.File]::WriteAllText((Join-Path $stage "AppxManifest.xml"), $manifest, (New-Object Text.UTF8Encoding $false))

# Resource index, so Windows can pick the right icon size (scale-200, targetsize-24 ...).
$makepri = Join-Path $sdk.DirectoryName "makepri.exe"
$priconfig = Join-Path ([IO.Path]::GetTempPath()) "sill-priconfig.xml"
& $makepri createconfig /cf $priconfig /dq en-US /pv 10.0.0 /o | Out-Null
if ($LASTEXITCODE -ne 0) { throw "makepri createconfig failed" }
# One package, not a bundle: keep every icon size in the main index instead of split resource packs.
[xml]$pc = Get-Content $priconfig
$pc.resources.packaging | ForEach-Object { [void]$_.ParentNode.RemoveChild($_) }
$pc.Save($priconfig)
& $makepri new /pr $stage /cf $priconfig /mn (Join-Path $stage "AppxManifest.xml") /of (Join-Path $stage "resources.pri") /o | Out-Null
if ($LASTEXITCODE -ne 0) { throw "makepri new failed" }

# 3. Pack.
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$msix = Join-Path $OutDir "Sill-$($conf.version).msix"
& $makeappx pack /o /d $stage /p $msix
if ($LASTEXITCODE -ne 0) { throw "makeappx failed" }

if ($TestSign) {
  $cert = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.Subject -eq $Publisher -and $_.HasPrivateKey } | Select-Object -First 1
  if (-not $cert) {
    $cert = New-SelfSignedCertificate -Type Custom -Subject $Publisher -KeyUsage DigitalSignature `
      -FriendlyName "Sill test signing" -CertStoreLocation Cert:\CurrentUser\My `
      -TextExtension @("2.5.29.37={text}1.3.6.1.5.5.7.3.3", "2.5.29.19={text}")
  }
  & $signtool sign /fd SHA256 /sha1 $cert.Thumbprint $msix
  if ($LASTEXITCODE -ne 0) { throw "signtool failed" }
  $cer = Join-Path $OutDir "Sill-test-cert.cer"
  Export-Certificate -Cert $cert -FilePath $cer | Out-Null
  Write-Host ""
  Write-Host "Test-signed. To install on this PC, in an admin PowerShell run once:"
  Write-Host "  Import-Certificate -FilePath `"$cer`" -CertStoreLocation Cert:\LocalMachine\TrustedPeople"
  Write-Host "then double-click $msix"
}

Write-Host ""
Write-Host "Package: $msix"
