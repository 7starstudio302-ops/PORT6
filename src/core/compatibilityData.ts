import type { SupportStatus } from './types';

export interface CompatibilitySubsystem {
  id: string;
  name: string;
  category: 'Core' | 'Graphics' | 'System' | 'Execution';
  status: SupportStatus;
  xboxTarget: string;
  windowsTarget: string;
  notes: string;
  limitation: string;
}

export const COMPATIBILITY_SUBSYSTEMS: CompatibilitySubsystem[] = [
  {
    id: 'pkg-analysis',
    name: 'Xbox Game Package Analysis',
    category: 'Core',
    status: 'Supported',
    xboxTarget: 'Unencrypted headers & manifests',
    windowsTarget: 'Host filesystem analyzer',
    notes: 'Identifies container magic, Shannon entropy, and metadata safely in browser or native tool.',
    limitation: 'Encrypted XVC / DRM-protected retail containers are intentionally unsupported.',
  },
  {
    id: 'exe-arch',
    name: 'Executable Architecture Detection',
    category: 'Core',
    status: 'Supported',
    xboxTarget: 'AMD64 (Zen 2 / Jaguar)',
    windowsTarget: 'PE32+ x86-64',
    notes: 'Parses COFF machine type, optional header magic, entry point RVA, and subsystem ID.',
    limitation: 'Header detection does not validate runtime loader compatibility.',
  },
  {
    id: 'bin-format',
    name: 'Binary Format Analysis',
    category: 'Core',
    status: 'Supported',
    xboxTarget: 'PE32+, DXBC/DXIL, SPIR-V',
    windowsTarget: 'Cross-platform parser',
    notes: 'Decodes PE sections, characteristics flags, and printable ASCII import strings.',
    limitation: 'Obfuscated or packed binaries require authorized unpacked test inputs.',
  },
  {
    id: 'mem-mgmt',
    name: 'Memory Management & VRAM Budgets',
    category: 'System',
    status: 'Supported',
    xboxTarget: 'Unified GDDR6 pool (16 GB Series X)',
    windowsTarget: 'Split System RAM + Dedicated VRAM',
    notes: 'Models texture/geometry streaming pools, OS reserve headroom, and Ultra Low VRAM eviction.',
    limitation: 'Console zero-copy GPU memory cannot be replicated identically over PCIe on PC.',
  },
  {
    id: 'fs-iface',
    name: 'Filesystem Interfaces',
    category: 'System',
    status: 'Experimental',
    xboxTarget: 'Package VFS / DirectStorage DMA',
    windowsTarget: 'Win32 Async I/O / DirectStorage',
    notes: 'Abstracts relative save directories and streaming cache locations with atomic writes.',
    limitation: 'Hardware NVMe decompression block formats require native Windows DirectStorage SDK.',
  },
  {
    id: 'gfx-iface',
    name: 'Graphics Interfaces (D3D12 / Vulkan)',
    category: 'Graphics',
    status: 'Experimental',
    xboxTarget: 'D3D12_XS / RDNA 2 extensions',
    windowsTarget: 'DirectX 12 / DX11 / Vulkan',
    notes: 'Format mapping matrix and resource byte calculators are validated; native runtime hooks live in C++ repo.',
    limitation: 'Xbox wave/XG tiling extensions need native GPU driver translation on Windows.',
  },
  {
    id: 'audio-iface',
    name: 'Audio Interfaces',
    category: 'System',
    status: 'Experimental',
    xboxTarget: 'XAudio2 / Spatial Acoustics',
    windowsTarget: 'WASAPI / XAudio2_9',
    notes: 'Native Windows XAudio2_9 redistributable aligns closely with console voice APIs.',
    limitation: 'Dedicated hardware audio offload DSP requires CPU fallback on most PCs.',
  },
  {
    id: 'input-iface',
    name: 'Controller Input',
    category: 'System',
    status: 'Supported',
    xboxTarget: 'Windows.Gaming.Input / XInput',
    windowsTarget: 'Gamepad API / XInput',
    notes: 'Detects connected controllers live via browser Gamepad API and maps to XInput in Windows build.',
    limitation: 'Impulse trigger haptics depend on Bluetooth vs USB Xbox Wireless driver support.',
  },
  {
    id: 'timing-sync',
    name: 'Timing & Synchronization',
    category: 'Execution',
    status: 'Experimental',
    xboxTarget: 'Fixed 100 Hz / hardware QPC',
    windowsTarget: 'QueryPerformanceCounter / timeline fences',
    notes: 'Verifies monotonic clock resolution and frame-time pacing targets in diagnostics.',
    limitation: 'Variable PC scheduler latency can introduce pacing jitter absent on fixed console OS.',
  },
  {
    id: 'cpu-trans',
    name: 'CPU Instruction Translation',
    category: 'Execution',
    status: 'Experimental',
    xboxTarget: 'AMD Zen 2 (AVX2/FMA/BMI2)',
    windowsTarget: 'x86-64 Windows Host',
    notes: 'Analyzes instruction sequences for AVX2/FMA/POPCNT/LZCNT requirements vs older PC CPUs.',
    limitation: 'Dynamic binary translation is only needed when running on older non-AVX2 CPUs.',
  },
  {
    id: 'gfx-res-trans',
    name: 'Graphics Resource Translation',
    category: 'Graphics',
    status: 'Missing Dependency',
    xboxTarget: 'XG Texture Tiling (RDNA 2 DCC)',
    windowsTarget: 'Linear / Standard BCn subresources',
    notes: 'BC1–BC7 and HDR format equivalents are fully documented in Graphics Translator.',
    limitation: 'Proprietary untiling requires Windows native SDK tools and authorized test assets.',
  },
];
