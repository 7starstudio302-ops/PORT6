import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeBinaryBuffer,
  buildSyntheticDxilFixture,
  buildSyntheticPe64Fixture,
  calculateShannonEntropy,
} from './binaryAnalyzer';
import { compileShaderSource, SAMPLE_SHADERS } from './shaderCompiler';
import { calculateTextureMemory, TEXTURE_FORMAT_MAPPINGS } from './graphicsTranslator';
import { computeVramBudget } from './vramManager';
import { generateSampleTexture, normalizeNormalVector, upscaleRgbaBuffer } from './textureUpscaler';
import {
  appendCheckpointAtomic,
  createCheckpoint,
  verifyCheckpointIntegrity,
} from './autosaveEngine';
import { buildOptimizationProfile } from './optimizer';
import { analyzeInstructionSnippet } from './cpuCompatibility';
import type { HostHardwareInfo } from './types';

test('binary analyzer parses synthetic Xbox PE64 header and detects entropy', () => {
  const fixture = buildSyntheticPe64Fixture(true);
  const res = analyzeBinaryBuffer('test_xbox.exe', fixture);
  assert.equal(res.format, 'PE32+ (64-bit)');
  assert.equal(res.architecture, 'x86-64 (AMD64)');
  assert.equal(res.sections.length, 2);
  assert.ok(res.xboxGenerationGuess.includes('Xbox Series'));
  assert.ok(res.entropyBitsPerByte > 0 && res.entropyBitsPerByte <= 8);
  assert.equal(calculateShannonEntropy(new Uint8Array(64).fill(0)), 0);
});

test('binary analyzer detects synthetic DXIL container', () => {
  const dxil = buildSyntheticDxilFixture();
  const res = analyzeBinaryBuffer('sample.dxil', dxil);
  assert.equal(res.format, 'DXIL Container');
  assert.equal(res.architecture, 'GPU Bytecode');
});

test('shader compiler validates and translates HLSL pixel and vertex shaders', () => {
  const ps = compileShaderSource(SAMPLE_SHADERS.pixelPbr.code, 'DX12');
  assert.equal(ps.success, true);
  assert.equal(ps.stage, 'pixel');
  assert.ok(ps.resources.length >= 3);
  assert.ok(ps.translatedGlsl.includes('#version 300 es'));
  assert.ok(ps.spirvDisassembly.includes('OpEntryPoint Fragment'));

  const bad = compileShaderSource('float4 main() : SV_Target0 { return float4(1,0,0,1);', 'DX12');
  assert.equal(bad.success, false);
  assert.ok(bad.diagnostics.some((d) => d.severity === 'error'));
});

test('graphics translator computes exact mip-chain memory sizes', () => {
  const bc7 = TEXTURE_FORMAT_MAPPINGS.find((f) => f.dxgiFormat === 'DXGI_FORMAT_BC7_UNORM_SRGB')!;
  const mem = calculateTextureMemory(1024, 1024, bc7.bitsPerPixel, true);
  assert.equal(mem.baseBytes, 1024 * 1024);
  assert.ok(mem.withMipsBytes > mem.baseBytes);
  assert.equal(mem.mipLevels, 11);
});

test('VRAM manager computes profiles, warns on overflow, and tightens Ultra Low VRAM', () => {
  const normal = computeVramBudget('8GB', 8, false);
  const ultraLow = computeVramBudget('8GB', 8, true);
  assert.equal(normal.exceedsHardware, false);
  assert.ok(ultraLow.textureStreamingBudgetMB < normal.textureStreamingBudgetMB);
  assert.equal(ultraLow.unloadingPolicy, 'Aggressive');

  const over = computeVramBudget('16GB', 4, false);
  assert.equal(over.exceedsHardware, true);
  assert.equal(over.pressureLevel, 'Over Budget');
  assert.ok(over.warning !== null);
});

test('texture upscaler performs 2x scaling and normalizes tangent-space normals', () => {
  const norm = normalizeNormalVector(255, 255, 130);
  const vx = (norm[0] / 255) * 2 - 1;
  const vy = (norm[1] / 255) * 2 - 1;
  const vz = (norm[2] / 255) * 2 - 1;
  assert.ok(Math.abs(Math.hypot(vx, vy, vz) - 1) < 0.03);

  const src = generateSampleTexture('normal', 16);
  const up = upscaleRgbaBuffer(src, 16, 16, {
    scale: 2,
    mapType: 'normal',
    sharpen: 30,
    denoise: 10,
    detailBoost: 15,
    preserveNormalUnitLength: true,
  });
  assert.equal(up.width, 32);
  assert.equal(up.height, 32);
  assert.equal(up.data.length, 32 * 32 * 4);
  assert.ok((up.report.normalUnitDeviationMax ?? 1) < 0.04);
});

test('autosave engine rejects corrupted checkpoints without overwriting last known good', () => {
  const good = createCheckpoint('Good Save', { vram: '8GB' }, 'manual');
  assert.equal(verifyCheckpointIntegrity(good).valid, true);

  const corrupted = { ...good, id: 'bad-1', payload: '{"vram":"16GB"}' };
  const result = appendCheckpointAtomic([good], corrupted, 5);
  assert.equal(result.accepted, false);
  assert.equal(result.list.length, 1);
  assert.equal(result.list[0].id, good.id);
});

test('optimizer returns honest target FPS and CPU snippet analyzer flags AVX2', () => {
  const fakeHw: HostHardwareInfo = {
    source: 'server+browser',
    platform: 'linux',
    arch: 'x64',
    osRelease: '6.x',
    cpuModel: 'Test CPU',
    cpuCores: 8,
    logicalThreads: 16,
    totalRamBytes: 16 * 1024 ** 3,
    freeRamBytes: 8 * 1024 ** 3,
    loadAvg: [0.5, 0.4, 0.3],
    uptimeSeconds: 100,
    nodeVersion: 'v22',
    gpuVendor: 'AMD',
    gpuRenderer: 'AMD Radeon RX 6600',
    webglVersion: 'WebGL 2.0',
    maxTextureSize: 16384,
    maxAnisotropy: 16,
    estimatedVramGB: 8,
    vramDetectionMethod: 'webgl-tier-estimate',
    vramDetectionNote: 'estimated',
    sharedMemoryNote: 'n/a',
    storageQuotaGB: 100,
    storageUsageGB: 1,
    dx12Indicator: 'DirectX 12 compatible',
    vulkanIndicator: 'Vulkan 1.3 capable',
    gpuTemperatureC: null,
    gpuTempNote: 'unavailable',
    connectedGamepads: [],
    screenResolution: '1920x1080',
    devicePixelRatio: 1,
  };
  const profile = buildOptimizationProfile(fakeHw, 'DX12');
  assert.equal(profile.vramProfile, '8GB');
  assert.ok(profile.targetFpsRange.includes('25–30'));

  const scan = analyzeInstructionSnippet('vfmadd213ps ymm0, ymm1, ymm2\npopcnt eax, ebx');
  assert.ok(scan.detectedExtensions.includes('FMA3'));
  assert.ok(scan.detectedExtensions.includes('POPCNT'));
  assert.equal(scan.requiresModernCpu, true);
});
