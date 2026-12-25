import test from 'node:test';
import assert from 'node:assert/strict';
import {
  inspectShaderBinary,
  parseShaderSource,
  translateShader,
} from './shaderEngine';
import { calculateSwizzleOffset, morton2D } from './graphicsTranslator';
import {
  createInitialCpuState,
  MICRO_PROGRAMS,
  parseExecutableBinary,
  stepCpuState,
  synthesizeSampleBinary,
} from './cpuAnalyzer';
import { classifyFileBytes, computeShannonEntropy } from './fileAnalyzer';
import { recommendGraphicsSettings } from './hardwareDetect';

test('shader parser detects stage, unsupported Xenos opcodes, and balanced control flow', () => {
  const src = `ps_xenos
dcl_resource Texture2D t0
dcl_input v0, TEXCOORD0
dcl_output o0, SV_TARGET0
sample r0, v0, t0, s0
memexport r0, cb0[0]
kill_gt r0.w, l(0.5)
ret`;
  const parsed = parseShaderSource(src);
  assert.equal(parsed.stage, 'pixel');
  assert.equal(parsed.sourceDialect, 'Xbox 360 Xenos IR');
  assert.ok(parsed.diagnostics.some((d) => d.code === 'UNSUP_MEMEXPORT'));
  assert.ok(parsed.diagnostics.some((d) => d.code === 'UNSUP_KILL_GT'));
  assert.ok(parsed.diagnostics.some((d) => d.code === 'BIND_NO_SAMPLER'));
});

test('shader translator emits valid DX12 HLSL and fuses mul+add under O1', () => {
  const src = `vs_5_0
dcl_constantbuffer cb0[4]
dcl_input v0, POSITION
dcl_output o0, SV_POSITION
mul r1, v0, cb0[0]
add r1, r1, cb0[1]
mov o0, r1
ret`;
  const res = translateShader(src, 'Direct3D 12', 'O1');
  assert.equal(res.validationPassed, true);
  assert.match(res.translatedCode, /mad\(/);
  assert.match(res.translatedCode, /vs_6_6/);
  assert.ok(res.stats.optimizationsApplied.some((s) => s.includes('Fused 1')));
});

test('shader translator emits Vulkan GLSL 4.60 with valid SPIR-V magic header', () => {
  const src = `cs_6_0
dcl_thread_group 64, 1, 1
dcl_uav u0
ld_structured r0, u0, v0.x
wave_sum r1, r0
ret`;
  const res = translateShader(src, 'Vulkan 1.3', 'O2');
  assert.match(res.translatedCode, /#version 460/);
  assert.match(res.translatedCode, /subgroupAdd/);
  assert.ok(res.spirvBytes && res.spirvBytes.length >= 20);
  // Check little-endian magic 0x07230203
  assert.deepEqual(res.spirvBytes.slice(0, 4), [0x03, 0x02, 0x23, 0x07]);
});

test('inspectShaderBinary identifies DXBC and SPIR-V containers', () => {
  const dxbc = new Uint8Array(40);
  dxbc[0] = 0x44; dxbc[1] = 0x58; dxbc[2] = 0x42; dxbc[3] = 0x43; // 'DXBC'
  assert.equal(inspectShaderBinary(dxbc).format, 'DXBC');

  const spv = new Uint8Array([0x03, 0x02, 0x23, 0x07, 0x00, 0x03, 0x01, 0x00]);
  const info = inspectShaderBinary(spv);
  assert.equal(info.format, 'SPIR-V');
  assert.equal(info.version, '1.3');
});

test('Morton Z-curve swizzle calculator returns exact interleaved indices', () => {
  assert.equal(morton2D(0, 0), 0);
  assert.equal(morton2D(1, 0), 1);
  assert.equal(morton2D(0, 1), 2);
  assert.equal(morton2D(1, 1), 3);
  assert.equal(morton2D(2, 1), 6);
  const sw = calculateSwizzleOffset(2, 1, 64, 4);
  assert.equal(sw.linearOffset, 66 * 4);
  assert.equal(sw.mortonOffset, 6 * 4);
});

test('CPU binary parser decodes XBE, XEX2, PE64, and ELF headers', () => {
  assert.equal(parseExecutableBinary(synthesizeSampleBinary('XBE')).format, 'XBE');
  assert.equal(parseExecutableBinary(synthesizeSampleBinary('XEX2')).format, 'XEX2');
  const pe = parseExecutableBinary(synthesizeSampleBinary('PE64'));
  assert.equal(pe.format, 'PE/COFF');
  assert.equal(pe.architecture, 'x86-64 (AMD64)');
  assert.equal(parseExecutableBinary(synthesizeSampleBinary('ELF')).format, 'ELF');
});

test('micro-emulator executes arithmetic and traps divide-by-zero exception', () => {
  const vecProg = MICRO_PROGRAMS[0];
  let st = createInitialCpuState(vecProg);
  for (let i = 0; i < 8; i++) st = stepCpuState(st, vecProg);
  assert.equal(st.halted, true);
  assert.equal(st.exception, null);
  assert.equal(st.regs.RCX, 96);
  assert.equal(st.flags.Z, true);

  const divProg = MICRO_PROGRAMS[2];
  let dst = createInitialCpuState(divProg);
  for (let i = 0; i < 4; i++) dst = stepCpuState(dst, divProg);
  assert.ok(dst.exception && dst.exception.includes('DIVIDE_BY_ZERO'));
});

test('file analyzer detects entropy and classifies Xbox/PC assets read-only', () => {
  const lowEntropy = new Uint8Array(512).fill(0x41);
  assert.equal(computeShannonEntropy(lowEntropy), 0);

  const highEntropy = new Uint8Array(512);
  for (let i = 0; i < 512; i++) highEntropy[i] = i % 256;
  assert.equal(computeShannonEntropy(highEntropy), 8);

  const encrypted = classifyFileBytes('secret.bin', 'game/secret.bin', 512, highEntropy);
  assert.equal(encrypted.likelyEncrypted, true);
  assert.equal(encrypted.status, 'Unsupported');

  const dds = classifyFileBytes('tex.dds', 'game/tex.dds', 1024, new Uint8Array([0x44, 0x44, 0x53, 0x20]));
  assert.equal(dds.category, 'Texture');
  assert.equal(dds.status, 'Implemented');
});

test('hardware recommendation chooses Direct3D 12 and 4K on high-end Windows profile', () => {
  const rec = recommendGraphicsSettings({
    cpuModel: 'AMD Ryzen 9',
    cpuCores: 16,
    gpuModel: 'RTX 4080',
    gpuVendor: 'NVIDIA',
    ramGb: 32,
    vramGb: 16,
    directXVersion: 'DirectX 12 Ultimate',
    vulkanSupport: 'Vulkan 1.3',
    gpuDriver: '566.14',
    windowsVersion: 'Windows 11 24H2',
    maxTextureSize: 16384,
    screenResolution: '3840 × 2160',
    detectionSource: 'Manual Override',
    isSandboxedFields: [],
  });
  assert.equal(rec.backend, 'Direct3D 12');
  assert.equal(rec.resolutionScale, '3x (4K)');
  assert.equal(rec.targetFps, 120);
});
