import type { GraphicsBackend, SupportStatus } from '../types';

export interface GraphicsMapping {
  id: string;
  category:
    | 'Resource Management'
    | 'Texture Formats'
    | 'Render Targets'
    | 'Depth Buffers'
    | 'Synchronization'
    | 'Command Queues'
    | 'Descriptors'
    | 'Compute Shaders'
    | 'Pipeline States';
  xboxApi: string;
  generation: 'NV2A (D3D8L)' | 'Xenos (D3D9E)' | 'Durango (D3D11.X/12.X)' | 'Scarlett (DX12U-X)';
  d3d12: string;
  d3d11: string;
  vulkan: string;
  status: SupportStatus;
  notes: string;
}

export const GRAPHICS_MAPPINGS: GraphicsMapping[] = [
  {
    id: 'res-committed',
    category: 'Resource Management',
    xboxApi: 'CreatePlacedResourceX / ReserveTiledMemory',
    generation: 'Durango (D3D11.X/12.X)',
    d3d12: 'ID3D12Device::CreateCommittedResource / CreatePlacedResource',
    d3d11: 'ID3D11Device::CreateBuffer / CreateTexture2D (CPU map fallback)',
    vulkan: 'vkCreateBuffer / vkCreateImage + VMA sub-allocation',
    status: 'Partial',
    notes: 'Xbox unified physical memory allows direct CPU/GPU aliasing; PC requires staging heaps or ReBAR.',
  },
  {
    id: 'res-edram',
    category: 'Resource Management',
    xboxApi: 'EDRAM_RESOLVE_COLOR / EDRAM_ALLOC',
    generation: 'Xenos (D3D9E)',
    d3d12: 'ResolveSubresource / RenderPass EndingAccess Resolve',
    d3d11: 'ID3D11DeviceContext::ResolveSubresource',
    vulkan: 'vkCmdResolveImage / VkAttachmentDescription2',
    status: 'Experimental',
    notes: '10 MB embedded DRAM tile residency must be emulated with explicit render-target copies on discrete GPUs.',
  },
  {
    id: 'tex-bc7',
    category: 'Texture Formats',
    xboxApi: 'XG_FORMAT_BC7_UNORM / XG_SWIZZLE_MACRO',
    generation: 'Durango (D3D11.X/12.X)',
    d3d12: 'DXGI_FORMAT_BC7_UNORM (CPU/Compute detile pass)',
    d3d11: 'DXGI_FORMAT_BC7_UNORM (staging detile)',
    vulkan: 'VK_FORMAT_BC7_UNORM_BLOCK',
    status: 'Implemented',
    notes: 'Compression block matches PC BC7; only tiled memory address layout needs detiling.',
  },
  {
    id: 'tex-nv2a-swizzle',
    category: 'Texture Formats',
    xboxApi: 'D3DFMT_A8R8G8B8 (Morton Swizzled)',
    generation: 'NV2A (D3D8L)',
    d3d12: 'DXGI_FORMAT_B8G8R8A8_UNORM (detiled via Z-curve)',
    d3d11: 'DXGI_FORMAT_B8G8R8A8_UNORM (detiled via Z-curve)',
    vulkan: 'VK_FORMAT_B8G8R8A8_UNORM',
    status: 'Implemented',
    notes: 'NV2A 2D/3D power-of-two textures use Morton Z-curve interleaving; detiled cleanly via bit-spread math.',
  },
  {
    id: 'tex-xenos-dxt',
    category: 'Texture Formats',
    xboxApi: 'GPUFORMAT_DXT4_5 (Big-Endian 16-bit swaps)',
    generation: 'Xenos (D3D9E)',
    d3d12: 'DXGI_FORMAT_BC3_UNORM (after endian swap)',
    d3d11: 'DXGI_FORMAT_BC3_UNORM (after endian swap)',
    vulkan: 'VK_FORMAT_BC3_UNORM_BLOCK',
    status: 'Implemented',
    notes: 'Requires 16-bit endian byte swap before uploading blocks to little-endian PC GPUs.',
  },
  {
    id: 'tex-r11g11b10',
    category: 'Texture Formats',
    xboxApi: 'XG_FORMAT_R11G11B10_FLOAT',
    generation: 'Scarlett (DX12U-X)',
    d3d12: 'DXGI_FORMAT_R11G11B10_FLOAT',
    d3d11: 'DXGI_FORMAT_R11G11B10_FLOAT',
    vulkan: 'VK_FORMAT_B10G11R11_UFLOAT_PACK32',
    status: 'Implemented',
    notes: 'Direct hardware format match across modern DX12, DX11, and Vulkan GPUs.',
  },
  {
    id: 'rt-mrt',
    category: 'Render Targets',
    xboxApi: 'OMSetRenderTargets (8 MRT + Fast Clear)',
    generation: 'Durango (D3D11.X/12.X)',
    d3d12: 'ID3D12GraphicsCommandList::OMSetRenderTargets',
    d3d11: 'ID3D11DeviceContext::OMSetRenderTargets',
    vulkan: 'vkCmdBeginRendering (VK_KHR_dynamic_rendering)',
    status: 'Implemented',
    notes: 'Console CMASK fast-clear metadata is materialized to explicit ClearRenderTargetView calls.',
  },
  {
    id: 'depth-d24s8',
    category: 'Depth Buffers',
    xboxApi: 'D3DFMT_D24S8 / Reverse-Z Depth Clip',
    generation: 'Xenos (D3D9E)',
    d3d12: 'DXGI_FORMAT_D24_UNORM_S8_UINT (or D32_FLOAT_S8X24)',
    d3d11: 'DXGI_FORMAT_D24_UNORM_S8_UINT',
    vulkan: 'VK_FORMAT_D24_UNORM_S8_UINT (or D32_SFLOAT_S8_UINT fallback)',
    status: 'Partial',
    notes: 'Some AMD/Intel Vulkan drivers lack native D24S8 and require promoting to D32_SFLOAT_S8_UINT.',
  },
  {
    id: 'sync-fence',
    category: 'Synchronization',
    xboxApi: 'InsertFence / BlockUntilIdleX',
    generation: 'Durango (D3D11.X/12.X)',
    d3d12: 'ID3D12CommandQueue::Signal + ID3D12Fence',
    d3d11: 'ID3D11Query (D3D11_QUERY_EVENT polling)',
    vulkan: 'VkSemaphore (Timeline VK_SEMAPHORE_TYPE_TIMELINE)',
    status: 'Implemented',
    notes: 'Timeline semaphores and DX12 fences map cleanly; DX11 requires polling or deferred context sync.',
  },
  {
    id: 'sync-barrier',
    category: 'Synchronization',
    xboxApi: 'ResourceBarrierX / FlushCacheMask',
    generation: 'Scarlett (DX12U-X)',
    d3d12: 'ID3D12GraphicsCommandList7::Barrier (Enhanced Barriers)',
    d3d11: 'Implicit driver hazard tracking',
    vulkan: 'vkCmdPipelineBarrier2 (sync2)',
    status: 'Partial',
    notes: 'Console manual L2/TCC cache invalidation hints must be mapped to strict PC UAV/render-target barriers.',
  },
  {
    id: 'queue-async',
    category: 'Command Queues',
    xboxApi: 'D3D12X_QUEUE_TYPE_COMPUTE_ASYNC',
    generation: 'Scarlett (DX12U-X)',
    d3d12: 'D3D12_COMMAND_LIST_TYPE_COMPUTE',
    d3d11: 'Serialized on Immediate Context (no async compute)',
    vulkan: 'VkQueue (VK_QUEUE_COMPUTE_BIT dedicated family)',
    status: 'Partial',
    notes: 'Direct3D 11 lacks native async compute queues; translated compute dispatches execute synchronously.',
  },
  {
    id: 'desc-bindless',
    category: 'Descriptors',
    xboxApi: 'Xbox Descriptor Table / Root Constants Fast Path',
    generation: 'Scarlett (DX12U-X)',
    d3d12: 'SM 6.6 ResourceDescriptorHeap[] + Root Signature 1.1',
    d3d11: 'Remapped static t#/s#/b# slot bindings (128 SRV cap)',
    vulkan: 'VK_EXT_descriptor_indexing (UPDATE_AFTER_BIND)',
    status: 'Experimental',
    notes: 'Console GPU direct memory pointers require descriptor heap virtualization on DX12/Vulkan.',
  },
  {
    id: 'comp-dispatch',
    category: 'Compute Shaders',
    xboxApi: 'DispatchIndirectX / Wave64 Compute',
    generation: 'Durango (D3D11.X/12.X)',
    d3d12: 'ID3D12GraphicsCommandList::ExecuteIndirect',
    d3d11: 'ID3D11DeviceContext::DispatchIndirect',
    vulkan: 'vkCmdDispatchIndirect (subgroup size control)',
    status: 'Partial',
    notes: 'Fixed Wave64 assumptions on GCN/RDNA consoles may require subgroup pinning on NVIDIA Wave32 GPUs.',
  },
  {
    id: 'pso-state',
    category: 'Pipeline States',
    xboxApi: 'CreateGraphicsPipelineStateX',
    generation: 'Durango (D3D11.X/12.X)',
    d3d12: 'ID3D12Device::CreateGraphicsPipelineState (hashed cache)',
    d3d11: 'Split Rasterizer/Blend/DepthStencil state objects',
    vulkan: 'vkCreateGraphicsPipelines (+ pipeline cache)',
    status: 'Implemented',
    notes: 'Pre-hashed PSO caching prevents first-draw shader stutter across translated scenes.',
  },
  {
    id: 'nv2a-combiner',
    category: 'Pipeline States',
    xboxApi: 'SetRenderState(D3DRS_PSCOMBINERCOUNT)',
    generation: 'NV2A (D3D8L)',
    d3d12: 'Synthesized HLSL SM6 pixel shader + PSO',
    d3d11: 'Synthesized HLSL SM5 pixel shader',
    vulkan: 'Synthesized GLSL/SPIR-V fragment shader',
    status: 'Experimental',
    notes: 'NV2A fixed-function register combiners have up to 8 stages and must be JIT-compiled to programmable shaders.',
  },
  {
    id: 'xenos-vfetch',
    category: 'Pipeline States',
    xboxApi: 'Xenos Vertex Fetch Constant (vfetch)',
    generation: 'Xenos (D3D9E)',
    d3d12: 'InputLayout + ByteAddressBuffer manual fetch fallback',
    d3d11: 'ID3D11InputLayout + SRV fallback',
    vulkan: 'VkPipelineVertexInputStateCreateInfo / BDA',
    status: 'Research',
    notes: 'Custom vertex fetch expressions inside Xenos shaders sometimes bypass fixed IA descriptors.',
  },
];

export function generateTranslatedSnippet(mapping: GraphicsMapping, backend: GraphicsBackend): string {
  if (backend === 'Direct3D 12') {
    return [
      `// XBOX2PC Graphics Translator -> Direct3D 12`,
      `// Source: ${mapping.generation} :: ${mapping.xboxApi}`,
      `// Target: ${mapping.d3d12}`,
      `// Status: ${mapping.status}`,
      '',
      mapping.category === 'Synchronization'
        ? `ID3D12Fence* fence = nullptr;\nqueue->Signal(fence, nextFenceValue);\nif (fence->GetCompletedValue() < nextFenceValue) {\n  fence->SetEventOnCompletion(nextFenceValue, hEvent);\n  WaitForSingleObject(hEvent, INFINITE);\n}`
        : mapping.category === 'Texture Formats'
        ? `D3D12_RESOURCE_DESC desc = {};\ndesc.Dimension = D3D12_RESOURCE_DIMENSION_TEXTURE2D;\ndesc.Format = ${mapping.d3d12.split(' ')[0]};\ndesc.Layout = D3D12_TEXTURE_LAYOUT_UNKNOWN;\n// Execute detile compute pass from Xbox staging buffer before SRV transition.`
        : `// Emit translated DX12 command:\n// ${mapping.d3d12}\n// Note: ${mapping.notes}`,
    ].join('\n');
  }
  if (backend === 'Direct3D 11') {
    return [
      `// XBOX2PC Graphics Translator -> Direct3D 11`,
      `// Source: ${mapping.generation} :: ${mapping.xboxApi}`,
      `// Target: ${mapping.d3d11}`,
      `// Status: ${mapping.status}`,
      '',
      `// Emit DX11 compatibility fallback:\n// ${mapping.d3d11}\n// Constraint note: ${mapping.notes}`,
    ].join('\n');
  }
  return [
    `// XBOX2PC Graphics Translator -> Vulkan 1.3`,
    `// Source: ${mapping.generation} :: ${mapping.xboxApi}`,
    `// Target: ${mapping.vulkan}`,
    `// Status: ${mapping.status}`,
    '',
    mapping.category === 'Synchronization'
      ? `VkSemaphoreSignalInfo sig{ VK_STRUCTURE_TYPE_SEMAPHORE_SIGNAL_INFO };\nsig.semaphore = timelineSemaphore;\nsig.value = nextValue;\nvkSignalSemaphore(device, &sig);`
      : `// Emit Vulkan command translation:\n// ${mapping.vulkan}\n// Architecture note: ${mapping.notes}`,
  ].join('\n');
}

// Real Morton Z-curve interleaving (used by NV2A / tiled console textures)
export function morton2D(x: number, y: number): number {
  let result = 0;
  let bit = 0;
  let xi = Math.max(0, Math.floor(x));
  let yi = Math.max(0, Math.floor(y));
  while (xi > 0 || yi > 0) {
    result |= (xi & 1) << (2 * bit);
    result |= (yi & 1) << (2 * bit + 1);
    xi >>= 1;
    yi >>= 1;
    bit++;
  }
  return result >>> 0;
}

export function calculateSwizzleOffset(
  x: number,
  y: number,
  width: number,
  bytesPerPixel: number
): { linearOffset: number; mortonOffset: number; mortonIndex: number; linearIndex: number; cacheSavingsHint: string } {
  const safeW = Math.max(1, Math.floor(width));
  const safeX = Math.max(0, Math.min(safeW - 1, Math.floor(x)));
  const safeY = Math.max(0, Math.floor(y));
  const bpp = Math.max(1, Math.floor(bytesPerPixel));

  const linearIndex = safeY * safeW + safeX;
  const mortonIndex = morton2D(safeX, safeY);

  return {
    linearIndex,
    mortonIndex,
    linearOffset: linearIndex * bpp,
    mortonOffset: mortonIndex * bpp,
    cacheSavingsHint:
      Math.abs(mortonIndex - linearIndex) > safeW
        ? 'High spatial reordering — detile pass recommended on upload.'
        : 'Near-contiguous block — minimal copy reorder cost.',
  };
}
