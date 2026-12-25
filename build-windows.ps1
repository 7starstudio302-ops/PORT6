param(
    [ValidateSet("Debug", "Release")]
    [string]$Configuration = "Release",
    [switch]$SkipInstaller
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$NativeDir = Join-Path $RepoRoot "windows-native"
$NativeBuild = Join-Path $NativeDir "build-native"
$PublishDir = Join-Path $RepoRoot "dist-windows\portable"
$ReleaseDir = Join-Path $RepoRoot "dist-windows\release"
$SelfTestLog = Join-Path $env:TEMP "gta6pc-selftest.log"

Write-Host "=== GTA6-PC Windows x64 Build ($Configuration) ===" -ForegroundColor Cyan

# 1. Verify required Windows tools
foreach ($tool in @("cmake", "dotnet")) {
    if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
        throw "Required Windows tool '$tool' not found in PATH."
    }
}

# 2. Configure and build C++20 native engine DLL + tests
cmake -S $NativeDir -B $NativeBuild -G "Visual Studio 17 2022" -A x64
if ($LASTEXITCODE -ne 0) { throw "CMake configure failed." }

cmake --build $NativeBuild --config $Configuration
if ($LASTEXITCODE -ne 0) { throw "Native C++20 build failed." }

# 3. Run C++20 automated unit tests (includes 4 compile-time P/Invoke ABI size asserts)
ctest --test-dir $NativeBuild -C $Configuration --output-on-failure
if ($LASTEXITCODE -ne 0) { throw "Native C++20 unit tests failed." }

# 4. Publish self-contained .NET 8 WPF Windows executable
if (Test-Path $PublishDir) { Remove-Item $PublishDir -Recurse -Force }
New-Item -ItemType Directory -Force -Path $PublishDir | Out-Null
New-Item -ItemType Directory -Force -Path $ReleaseDir | Out-Null

dotnet publish (Join-Path $NativeDir "app\GTA6-PC.Launcher.csproj") `
    -c $Configuration `
    -r win-x64 `
    --self-contained true `
    -o $PublishDir
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed." }

# Guarantee native DLL, default config, and portable README sit beside GTA6-PC.exe
Copy-Item (Join-Path $NativeBuild "$Configuration\gta6pc_engine.dll") -Destination $PublishDir -Force
Copy-Item (Join-Path $NativeDir "app\gta6pc.default.json") -Destination $PublishDir -Force
Copy-Item (Join-Path $RepoRoot "WINDOWS_BUILD_GUIDE.md") -Destination (Join-Path $PublishDir "README.txt") -Force

# 5. Verify required files and run WinExe startup smoke test (Start-Process -Wait required for WinExe!)
$ExePath = Join-Path $PublishDir "GTA6-PC.exe"
$DllPath = Join-Path $PublishDir "gta6pc_engine.dll"
if (-not (Test-Path $ExePath)) { throw "GTA6-PC.exe missing from publish output!" }
if (-not (Test-Path $DllPath)) { throw "gta6pc_engine.dll missing from publish output!" }
if (-not (Test-Path (Join-Path $PublishDir "gta6pc.default.json"))) { throw "gta6pc.default.json missing!" }

if (Test-Path $SelfTestLog) { Remove-Item $SelfTestLog -Force }
$proc = Start-Process -FilePath $ExePath -ArgumentList "--self-test" -Wait -PassThru -NoNewWindow
if (Test-Path $SelfTestLog) { Get-Content $SelfTestLog }
if ($proc.ExitCode -ne 0) { throw "GTA6-PC.exe --self-test failed with exit code $($proc.ExitCode)." }

# 6. Create GTA6-PC-Portable.zip
$PortableZip = Join-Path $ReleaseDir "GTA6-PC-Portable.zip"
if (Test-Path $PortableZip) { Remove-Item $PortableZip -Force }
Compress-Archive -Path "$PublishDir\*" -DestinationPath $PortableZip -CompressionLevel Optimal -Force

# 7. Create GTA6-PC-Source.zip (complete Windows source tree)
$SourceZip = Join-Path $ReleaseDir "GTA6-PC-Source.zip"
if (Test-Path $SourceZip) { Remove-Item $SourceZip -Force }
if (Test-Path (Join-Path $RepoRoot ".git")) {
    git archive --format=zip --output=$SourceZip HEAD
    if ($LASTEXITCODE -ne 0) { throw "git archive failed." }
} else {
    $srcItems = @(
        "windows-native",
        "installer",
        ".github",
        "WINDOWS_BUILD_GUIDE.md",
        "build-windows.ps1",
        "build-windows.bat"
    ) | ForEach-Object { Join-Path $RepoRoot $_ } | Where-Object { Test-Path $_ }
    Compress-Archive -Path $srcItems -DestinationPath $SourceZip -CompressionLevel Optimal -Force
}

# 8. Build GTA6-PC-Setup.exe with Inno Setup 6
if (-not $SkipInstaller) {
    $IsccCmd = Get-Command "iscc" -ErrorAction SilentlyContinue
    $IsccPath = if ($IsccCmd) { $IsccCmd.Source } else { "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe" }
    if (-not (Test-Path $IsccPath)) { throw "Inno Setup 6 (ISCC.exe) not found at: $IsccPath" }
    & $IsccPath (Join-Path $RepoRoot "installer\GTA6-PC.iss")
    if ($LASTEXITCODE -ne 0) { throw "Inno Setup compilation failed." }
    if (-not (Test-Path (Join-Path $ReleaseDir "GTA6-PC-Setup.exe"))) {
        throw "GTA6-PC-Setup.exe was not generated."
    }
}

# 9. Verify ZIP archives extract cleanly
$VerifyDir = Join-Path $env:TEMP "gta6pc_zip_verify"
if (Test-Path $VerifyDir) { Remove-Item $VerifyDir -Recurse -Force }
Expand-Archive -Path $PortableZip -DestinationPath (Join-Path $VerifyDir "portable") -Force
foreach ($req in @("GTA6-PC.exe", "gta6pc_engine.dll", "gta6pc.default.json", "README.txt")) {
    if (-not (Test-Path (Join-Path $VerifyDir "portable\$req"))) {
        throw "Extracted Portable ZIP missing required file: $req"
    }
}
Expand-Archive -Path $SourceZip -DestinationPath (Join-Path $VerifyDir "source") -Force
Remove-Item $VerifyDir -Recurse -Force

# 10. Generate SHA256SUMS.txt
$SumsPath = Join-Path $ReleaseDir "SHA256SUMS.txt"
Get-ChildItem $ReleaseDir -File | Where-Object { $_.Name -ne "SHA256SUMS.txt" } | Sort-Object Name | ForEach-Object {
    $hash = (Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower()
    "$hash  $($_.Name)"
} | Out-File -Encoding ascii $SumsPath

Write-Host "`nRelease artifacts verified in: $ReleaseDir" -ForegroundColor Green
Get-Content $SumsPath
