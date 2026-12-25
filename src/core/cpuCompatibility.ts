export interface CpuFeatureSpec {
  isa: string;
  xboxSeriesX: boolean;
  xboxOne: boolean;
  typicalPcSupport: string;
  impact: 'Critical' | 'High' | 'Moderate' | 'Low';
  notes: string;
}

export const CPU_ISA_MATRIX: CpuFeatureSpec[] = [
  { isa: 'SSE4.2', xboxSeriesX: true, xboxOne: true, typicalPcSupport: 'Universal (2008+)', impact: 'Critical', notes: 'Baseline string, CRC32, and SIMD math.' },
  { isa: 'AVX', xboxSeriesX: true, xboxOne: true, typicalPcSupport: 'Broad (2011+)', impact: 'Critical', notes: '256-bit floating-point vectors for physics & culling.' },
  { isa: 'AVX2', xboxSeriesX: true, xboxOne: false, typicalPcSupport: 'Common (2013+)', impact: 'High', notes: '256-bit integer SIMD; Zen 2 native target.' },
  { isa: 'FMA3', xboxSeriesX: true, xboxOne: false, typicalPcSupport: 'Common (2013+)', impact: 'High', notes: 'Fused multiply-add for skinning & transform pipelines.' },
  { isa: 'BMI1 / BMI2', xboxSeriesX: true, xboxOne: true, typicalPcSupport: 'Common (2013+)', impact: 'Moderate', notes: 'Bit manipulation used in compression & hash lookups.' },
  { isa: 'POPCNT / LZCNT', xboxSeriesX: true, xboxOne: true, typicalPcSupport: 'Broad (2008+)', impact: 'Moderate', notes: 'Fast bitset traversal and visibility masks.' },
  { isa: 'F16C', xboxSeriesX: true, xboxOne: true, typicalPcSupport: 'Broad (2012+)', impact: 'Moderate', notes: 'Half-precision float conversion for vertex & shader packing.' },
  { isa: 'SHA Extensions', xboxSeriesX: true, xboxOne: false, typicalPcSupport: 'AMD Zen+ / Intel 10th+ (2019+)', impact: 'Low', notes: 'Optional acceleration for asset integrity checksums.' },
  { isa: 'RDTSCP', xboxSeriesX: true, xboxOne: true, typicalPcSupport: 'Universal (2007+)', impact: 'Moderate', notes: 'Synchronized timestamp counter for profiling.' },
];

export interface InstructionScanResult {
  totalLines: number;
  detectedExtensions: string[];
  zen2Compatible: boolean;
  requiresModernCpu: boolean;
  warnings: string[];
}

export function analyzeInstructionSnippet(asmText: string): InstructionScanResult {
  const lines = asmText
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith(';') && !l.startsWith('//'));
  const upper = asmText.toUpperCase();
  const detected: string[] = [];

  if (/\bVADDPS\b|\bVMULPS\b|\bVPADDD\b|\bVPSHUFB\b|\bYMM\d/.test(upper)) detected.push('AVX2');
  if (/\bVFMADD|\bVFMSUB/.test(upper)) detected.push('FMA3');
  if (/\bPDEP\b|\bPEXT\b|\bBZHI\b|\bBLSR\b/.test(upper)) detected.push('BMI2');
  if (/\bPOPCNT\b/.test(upper)) detected.push('POPCNT');
  if (/\bLZCNT\b/.test(upper)) detected.push('LZCNT');
  if (/\bVCVTPH2PS\b|\bVCVTPS2PH\b/.test(upper)) detected.push('F16C');
  if (/\bSHA1|\bSHA256/.test(upper)) detected.push('SHA');
  if (/\bRDTSCP\b/.test(upper)) detected.push('RDTSCP');
  if (/\bMOVAPS\b|\bADDPS\b|\bXMM\d/.test(upper)) detected.push('SSE');

  const warnings: string[] = [];
  if (detected.includes('AVX2') || detected.includes('FMA3')) {
    warnings.push('Sequence uses AVX2/FMA3 instructions (AMD Zen 2 baseline). Pre-2013 CPUs require emulation fallback.');
  }
  if (detected.includes('SHA')) {
    warnings.push('Hardware SHA instructions detected; verify CPUID leaf 7 bit 29 or route to software SHA-256.');
  }

  return {
    totalLines: lines.length,
    detectedExtensions: detected,
    zen2Compatible: true,
    requiresModernCpu: detected.includes('AVX2') || detected.includes('FMA3') || detected.includes('SHA'),
    warnings,
  };
}
