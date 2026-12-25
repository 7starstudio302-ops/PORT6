import type { GraphicsBackend, SupportStatus } from './types';

export interface TextureFormatMapping {
  dxgiFormat: string;
  blockCompressed: boolean;
  bitsPerPixel: number;
  dx12Support: SupportStatus;
  dx11Support: SupportStatus;
  vulkanFormat: string;
  vulkanSupport: SupportStatus;
  usage: string;
  notes: string;
}

export const TEXTURE_FORMAT_MAPPINGS: TextureFormatMapping[] = [
  {
    dxgiFormat: 'DXGI_FORMAT_BC7_UNORM_SRGB',
    blockCompressed: true,
    bitsPerPixel: 8,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_BC7_SRGB_BLOCK',
    vulkanSupport: 'Supported',
    usage: 'High-quality albedo / diffuse textures',
    notes: 'Primary console streaming format; 4:1 compression vs RGBA8.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_BC5_UNORM',
    blockCompressed: true,
    bitsPerPixel: 8,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_BC5_UNORM_BLOCK',
    vulkanSupport: 'Supported',
    usage: 'Two-channel tangent-space normal maps',
    notes: 'Z channel reconstructed in shader: z = sqrt(saturate(1 - dot(xy, xy))).',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_BC4_UNORM',
    blockCompressed: true,
    bitsPerPixel: 4,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_BC4_UNORM_BLOCK',
    vulkanSupport: 'Supported',
    usage: 'Roughness, metallic, and ambient occlusion',
    notes: 'Single-channel linear data; ideal for Ultra Low VRAM mode.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_BC6H_UF16',
    blockCompressed: true,
    bitsPerPixel: 8,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_BC6H_UFLOAT_BLOCK',
    vulkanSupport: 'Supported',
    usage: 'HDR environment probes and skyboxes',
    notes: 'Unsigned half-float block compression; preserves high dynamic range.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_BC1_UNORM',
    blockCompressed: true,
    bitsPerPixel: 4,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_BC1_RGB_UNORM_BLOCK',
    vulkanSupport: 'Supported',
    usage: 'Fallback compressed opaque diffuse maps',
    notes: 'Highest compression (8:1); may introduce banding on gradients.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_R16G16B16A16_FLOAT',
    blockCompressed: false,
    bitsPerPixel: 64,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_R16G16B16A16_SFLOAT',
    vulkanSupport: 'Supported',
    usage: 'HDR render targets & lighting buffers',
    notes: 'Uncompressed; heavy bandwidth and VRAM footprint at 4K.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_R11G11B10_FLOAT',
    blockCompressed: false,
    bitsPerPixel: 32,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_B10G11R11_UFLOAT_PACK32',
    vulkanSupport: 'Supported',
    usage: 'Compact HDR scene buffer & bloom pass',
    notes: '50% memory savings vs RGBA16F; no alpha channel.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_R10G10B10A2_UNORM',
    blockCompressed: false,
    bitsPerPixel: 32,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_A2B10G10R10_UNORM_PACK32',
    vulkanSupport: 'Supported',
    usage: 'HDR10 swapchain & G-buffer normals',
    notes: 'Requires channel swizzle verification when translating to Vulkan.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_D32_FLOAT_S8X24_UINT',
    blockCompressed: false,
    bitsPerPixel: 64,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_D32_SFLOAT_S8_UINT',
    vulkanSupport: 'Supported',
    usage: 'Main scene reversed-Z depth + stencil',
    notes: 'Preferred precision for large open-world view distances.',
  },
  {
    dxgiFormat: 'DXGI_FORMAT_R8G8B8A8_UNORM_SRGB',
    blockCompressed: false,
    bitsPerPixel: 32,
    dx12Support: 'Supported',
    dx11Support: 'Supported',
    vulkanFormat: 'VK_FORMAT_R8G8B8A8_SRGB',
    vulkanSupport: 'Supported',
    usage: 'UI elements, decals, uncompressed staging',
    notes: 'Zero block artifacts for typography and crisp HUD icons.',
  },
];

export interface ApiLayerStatus {
  subsystem: string;
  dx12: SupportStatus;
  dx11: SupportStatus;
  vulkan: SupportStatus;
  translationNotes: string;
}

export const GRAPHICS_API_LAYERS: ApiLayerStatus[] = [
  { subsystem: 'Render Targets & Swapchain', dx12: 'Supported', dx11: 'Supported', vulkan: 'Supported', translationNotes: 'Flip-discard swapchain with triple buffering.' },
  { subsystem: 'Depth / Stencil Buffers', dx12: 'Supported', dx11: 'Supported', vulkan: 'Supported', translationNotes: 'Reversed-Z floating depth mapping validated.' },
  { subsystem: 'Descriptor Heaps / Bindless', dx12: 'Supported', dx11: 'Unsupported', vulkan: 'Experimental', translationNotes: 'DX11 lacks true bindless SM6.6 descriptor indexing; Vulkan maps via VK_EXT_descriptor_indexing.' },
  { subsystem: 'Command Queues (Direct/Compute/Copy)', dx12: 'Supported', dx11: 'Experimental', vulkan: 'Supported', translationNotes: 'DX11 serializes async compute onto the immediate context.' },
  { subsystem: 'GPU Fence Synchronization', dx12: 'Supported', dx11: 'Experimental', vulkan: 'Supported', translationNotes: 'Timeline semaphores map directly to ID3D12Fence.' },
  { subsystem: 'Pipeline State Objects (PSO)', dx12: 'Supported', dx11: 'Experimental', vulkan: 'Supported', translationNotes: 'Cached disk PSO libraries reduce shader hitching.' },
  { subsystem: 'DirectStorage / Fast Tile Layout', dx12: 'Experimental', dx11: 'Unsupported', vulkan: 'Missing Dependency', translationNotes: 'Xbox DMA hardware decompression falls back to GPU compute or CPU pool on PC.' },
];

export interface ResourceSizeResult {
  baseBytes: number;
  withMipsBytes: number;
  mipLevels: number;
  formattedBase: string;
  formattedTotal: string;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${Math.round(bytes)} B`;
}

export function calculateTextureMemory(
  width: number,
  height: number,
  bitsPerPixel: number,
  includeMipChain: boolean,
  arrayLayers = 1,
): ResourceSizeResult {
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  const safeLayers = Math.max(1, Math.floor(arrayLayers));
  const baseBytes = Math.ceil((safeW * safeH * bitsPerPixel) / 8) * safeLayers;
  if (!includeMipChain) {
    return {
      baseBytes,
      withMipsBytes: baseBytes,
      mipLevels: 1,
      formattedBase: formatBytes(baseBytes),
      formattedTotal: formatBytes(baseBytes),
    };
  }
  let w = safeW;
  let h = safeH;
  let total = 0;
  let mips = 0;
  while (true) {
    const levelBytes = Math.max(16, Math.ceil((w * h * bitsPerPixel) / 8)) * safeLayers;
    total += levelBytes;
    mips++;
    if (w === 1 && h === 1) break;
    w = Math.max(1, Math.floor(w / 2));
    h = Math.max(1, Math.floor(h / 2));
  }
  return {
    baseBytes,
    withMipsBytes: total,
    mipLevels: mips,
    formattedBase: formatBytes(baseBytes),
    formattedTotal: formatBytes(total),
  };
}

export function getBackendSupportForFormat(format: TextureFormatMapping, backend: GraphicsBackend): SupportStatus {
  if (backend === 'DX12') return format.dx12Support;
  if (backend === 'DX11') return format.dx11Support;
  return format.vulkanSupport;
}
