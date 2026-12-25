# GTA6-PC — Native Windows 10 / 11 (x64) Build Guide

This repository provides a **native Windows 10/11 x64** desktop application composed of:

- **Native Engine DLL (`gta6pc_engine.dll`)** — C++20 with DXGI (`IDXGIAdapter1`/`IDXGIFactory4`), DirectX 12 (`D3D12CreateDevice`), CPUID (Zen 2 AVX2/FMA3/BMI2/POPCNT/LZCNT), Win32 `GlobalMemoryStatusEx`, PE32+/DXBC/DXIL/SPIR-V analyzer, HLSL validator/hasher, VRAM budget calculator, normal-map unit renormalizer, and atomic `MoveFileExA` verified saves.
- **Desktop Launcher (`GTA6-PC.exe`)** — C# / .NET 8 WPF self-contained `win-x64` desktop application calling `gta6pc_engine.dll` via P/Invoke.
- **Automated Tests** — Native C++20 tests (`windows-native/tests/engine_tests.cpp`) plus executable startup smoke test (`GTA6-PC.exe --self-test`).
- **Windows Installer (`GTA6-PC-Setup.exe`)** — Inno Setup 6 (`installer/GTA6-PC.iss`).

## Option A — Build on Windows 10/11 x64

Requirements:
- Visual Studio 2022 Build Tools (Desktop development with C++)
- .NET 8 SDK
- CMake 3.24+
- Inno Setup 6 (`choco install innosetup`)

Run from PowerShell or Command Prompt:

```powershell
.\build-windows.ps1 -Configuration Release
```

or double-click `build-windows.bat`.

Output artifacts appear in `dist-windows/release/`:
1. `GTA6-PC-Setup.exe`
2. `GTA6-PC-Portable.zip`
3. `GTA6-PC-Source.zip`
4. `SHA256SUMS.txt`

## Option B — Build via GitHub Actions (`windows-latest`)

Push this repository to GitHub and push a release tag (e.g. `v1.0.0`) or manually dispatch **GTA6-PC Windows x64 Build & Release** (`.github/workflows/windows-build.yml`). All four verified Windows release files are built, tested, checksummed, and attached to the GitHub Release automatically.
