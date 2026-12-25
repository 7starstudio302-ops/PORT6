import fs from 'fs';
import path from 'path';

export interface RepoFileEntry {
  path: string;
  language: string;
  summary: string;
  content: string;
}

const TRACKED_WINDOWS_FILES: Array<{ rel: string; language: string; summary: string }> = [
  { rel: 'WINDOWS_BUILD_GUIDE.md', language: 'markdown', summary: 'Windows 10/11 x64 build & GitHub Actions instructions' },
  { rel: '.github/workflows/windows-build.yml', language: 'yaml', summary: 'GitHub Actions windows-latest build, test, installer & release workflow' },
  { rel: 'build-windows.ps1', language: 'powershell', summary: 'PowerShell script building C++20 DLL, .NET 8 WPF EXE, installer, ZIPs & SHA256' },
  { rel: 'build-windows.bat', language: 'batch', summary: 'Windows CMD wrapper invoking build-windows.ps1' },
  { rel: 'installer/GTA6-PC.iss', language: 'ini', summary: 'Inno Setup 6 script producing GTA6-PC-Setup.exe' },
  { rel: 'windows-native/CMakeLists.txt', language: 'cmake', summary: 'CMake 3.24 configuration building gta6pc_engine.dll & gta6pc_tests.exe' },
  { rel: 'windows-native/src/Core/Exports.h', language: 'cpp', summary: 'Exported C ABI contract for P/Invoke interop' },
  { rel: 'windows-native/src/Core/Engine.hpp', language: 'cpp', summary: 'Internal C++20 engine headers' },
  { rel: 'windows-native/src/Core/Engine.cpp', language: 'cpp', summary: 'DXGI/D3D12/CPUID/Win32 hardware, VRAM, binary, shader & atomic save engine' },
  { rel: 'windows-native/tests/engine_tests.cpp', language: 'cpp', summary: 'Automated native C++20 unit test executable (8/8 passed via g++)' },
  { rel: 'windows-native/app/GTA6-PC.Launcher.csproj', language: 'xml', summary: '.NET 8 WPF self-contained win-x64 project producing GTA6-PC.exe' },
  { rel: 'windows-native/app/gta6pc.default.json', language: 'json', summary: 'Default launcher configuration bundled with portable ZIP and installer' },
  { rel: 'windows-native/app/App.xaml', language: 'xml', summary: 'WPF Vice City theme resources' },
  { rel: 'windows-native/app/App.xaml.cs', language: 'csharp', summary: 'WPF entry point with --self-test CI startup verification' },
  { rel: 'windows-native/app/NativeInterop.cs', language: 'csharp', summary: 'P/Invoke bridge calling gta6pc_engine.dll' },
  { rel: 'windows-native/app/MainWindow.xaml', language: 'xml', summary: 'Native Windows desktop launcher layout' },
  { rel: 'windows-native/app/MainWindow.xaml.cs', language: 'csharp', summary: 'Launcher logic wired to native C++20 DLL' },
];

export function buildRepositoryFiles(): RepoFileEntry[] {
  const root = process.cwd();
  const entries: RepoFileEntry[] = [];

  for (const item of TRACKED_WINDOWS_FILES) {
    const abs = path.join(root, item.rel);
    if (!fs.existsSync(abs)) continue;
    entries.push({
      path: item.rel,
      language: item.language,
      summary: item.summary,
      content: fs.readFileSync(abs, 'utf8'),
    });
  }

  return entries;
}
