<#
.SYNOPSIS
    Bundles a portable, self-contained Proxmark3 Iceman runtime into .\pm3-runtime\
    from an existing local ProxSpace installation.

.EXAMPLE
    .\scripts\bundle-runtime.ps1 -ProxSpacePath "C:\ProxSpace\ProxSpace"
#>
param(
    [string]$ProxSpacePath = "C:\ProxSpace\ProxSpace"
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$dest = Join-Path $repoRoot "pm3-runtime"
$srcPm3 = Join-Path $ProxSpacePath "pm3\proxmark3"
$srcClient = Join-Path $srcPm3 "client"
$srcBin = Join-Path $ProxSpacePath "msys2\mingw64\bin"
$srcQtPlatforms = Join-Path $ProxSpacePath "msys2\mingw64\share\qt5\plugins\platforms"

if (-not (Test-Path (Join-Path $srcClient "proxmark3.exe"))) {
    throw "Could not find compiled proxmark3.exe at '$srcClient'. Build Proxmark3 inside ProxSpace first or pass -ProxSpacePath."
}

New-Item -ItemType Directory -Force -Path $dest, (Join-Path $dest "firmware"), (Join-Path $dest "platforms") | Out-Null

Write-Host "[1/5] Copying proxmark3.exe..." -ForegroundColor Cyan
Copy-Item -Force (Join-Path $srcClient "proxmark3.exe") $dest

Write-Host "[2/5] Copying MinGW64 runtime DLLs..." -ForegroundColor Cyan
$dlls = @(
    'libjansson-4.dll','liblz4.dll','libbz2-1.dll','libgcc_s_seh-1.dll','libwinpthread-1.dll',
    'libpython3.11.dll','libreadline8.dll','Qt5Core.dll','libtermcap-0.dll','Qt5Gui.dll',
    'Qt5Widgets.dll','libstdc++-6.dll','libpcre2-16-0.dll','libdouble-conversion.dll','zlib1.dll',
    'libicuuc73.dll','libmd4c.dll','libzstd.dll','libharfbuzz-0.dll','libpng16-16.dll',
    'libicuin73.dll','libfreetype-6.dll','libgraphite2.dll','libintl-8.dll','libglib-2.0-0.dll',
    'libbrotlidec.dll','libiconv-2.dll','libpcre2-8-0.dll','libbrotlicommon.dll','libicudt73.dll'
)
foreach ($d in $dlls) {
    $dllPath = Join-Path $srcBin $d
    if (Test-Path $dllPath) {
        Copy-Item -Force $dllPath $dest
    } else {
        Write-Warning "Optional/versioned DLL not found (your ProxSpace may use a newer DLL version): $d"
    }
}

Write-Host "[3/5] Copying Qt5 platform plugins (offscreen/windows)..." -ForegroundColor Cyan
if (Test-Path $srcQtPlatforms) {
    Copy-Item -Force (Join-Path $srcQtPlatforms "*.dll") (Join-Path $dest "platforms")
}

Write-Host "[4/5] Copying dictionaries, Lua/Python scripts, and resources..." -ForegroundColor Cyan
foreach ($dir in @('dictionaries','lualibs','luascripts','pyscripts','cmdscripts','resources')) {
    $full = Join-Path $srcClient $dir
    if (Test-Path $full) {
        Copy-Item -Recurse -Force $full (Join-Path $dest $dir)
    }
}

Write-Host "[5/5] Copying compiled firmware images (if present)..." -ForegroundColor Cyan
$bootrom = Join-Path $srcPm3 "bootrom\obj\bootrom.elf"
$fullimage = Join-Path $srcPm3 "armsrc\obj\fullimage.elf"
if (Test-Path $bootrom) { Copy-Item -Force $bootrom (Join-Path $dest "firmware\bootrom.elf") }
if (Test-Path $fullimage) { Copy-Item -Force $fullimage (Join-Path $dest "firmware\fullimage.elf") }

$sizeMb = [math]::Round(((Get-ChildItem $dest -Recurse | Measure-Object -Property Length -Sum).Sum / 1MB), 2)
Write-Host "Done! Portable Iceman runtime bundled into '$dest' ($sizeMb MB)." -ForegroundColor Green
