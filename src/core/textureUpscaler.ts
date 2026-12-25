export type TextureMapType = 'diffuse' | 'normal' | 'roughness' | 'metallic' | 'ao' | 'ui';

export interface UpscaleOptions {
  scale: 2 | 4;
  mapType: TextureMapType;
  sharpen: number; // 0..100
  denoise: number; // 0..100
  detailBoost: number; // 0..100
  preserveNormalUnitLength: boolean;
}

export interface MaterialValidationReport {
  mapType: TextureMapType;
  width: number;
  height: number;
  warnings: string[];
  normalUnitDeviationMax: number | null;
  passed: boolean;
  recommendedCompression: string;
}

export function getRecommendedCompression(mapType: TextureMapType): string {
  switch (mapType) {
    case 'diffuse': return 'BC7_UNORM_SRGB (4:1, perceptual)';
    case 'normal': return 'BC5_UNORM (two-channel tangent XY)';
    case 'roughness':
    case 'metallic':
    case 'ao': return 'BC4_UNORM (single-channel linear)';
    case 'ui': return 'RGBA8_UNORM_SRGB (lossless UI clarity)';
  }
}

export function isLinearDataMap(mapType: TextureMapType): boolean {
  return mapType === 'normal' || mapType === 'roughness' || mapType === 'metallic' || mapType === 'ao';
}

export function normalizeNormalVector(rByte: number, gByte: number, bByte: number): [number, number, number] {
  const x = (rByte / 255) * 2 - 1;
  const y = (gByte / 255) * 2 - 1;
  let z = (bByte / 255) * 2 - 1;
  if (z < 0.01) z = 0.01; // keep tangent-space front-facing
  const len = Math.sqrt(x * x + y * y + z * z) || 1;
  return [
    Math.max(0, Math.min(255, Math.round(((x / len) * 0.5 + 0.5) * 255))),
    Math.max(0, Math.min(255, Math.round(((y / len) * 0.5 + 0.5) * 255))),
    Math.max(0, Math.min(255, Math.round(((z / len) * 0.5 + 0.5) * 255))),
  ];
}

function cubicWeight(t: number): number {
  const a = -0.5;
  const x = Math.abs(t);
  if (x <= 1) return (a + 2) * x * x * x - (a + 3) * x * x + 1;
  if (x < 2) return a * x * x * x - 5 * a * x * x + 8 * a * x - 4 * a;
  return 0;
}

function sampleClamped(data: Uint8ClampedArray, w: number, h: number, x: number, y: number, c: number): number {
  const cx = Math.max(0, Math.min(w - 1, x));
  const cy = Math.max(0, Math.min(h - 1, y));
  return data[(cy * w + cx) * 4 + c];
}

/**
 * Pure RGBA buffer upscaling engine with Catmull-Rom bicubic interpolation,
 * optional noise reduction, detail reconstruction / unsharp masking, and
 * material-safe normal map unit-length renormalization.
 */
export function upscaleRgbaBuffer(
  src: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  options: UpscaleOptions,
): { data: Uint8ClampedArray; width: number; height: number; report: MaterialValidationReport } {
  const dstW = srcW * options.scale;
  const dstH = srcH * options.scale;
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const warnings: string[] = [];
  const linearData = isLinearDataMap(options.mapType);

  if (options.mapType === 'normal' && options.sharpen > 35 && !options.preserveNormalUnitLength) {
    warnings.push('Aggressive sharpening on normal maps without unit-vector renormalization distorts PBR specular highlights.');
  }
  if (linearData && options.detailBoost > 50) {
    warnings.push(`High detail reconstruction on ${options.mapType} map may introduce non-physical micro-roughness/slope energy.`);
  }

  // Step 1: Catmull-Rom bicubic resampling
  for (let y = 0; y < dstH; y++) {
    const gy = (y + 0.5) / options.scale - 0.5;
    const iy = Math.floor(gy);
    const fy = gy - iy;
    for (let x = 0; x < dstW; x++) {
      const gx = (x + 0.5) / options.scale - 0.5;
      const ix = Math.floor(gx);
      const fx = gx - ix;
      const dstIdx = (y * dstW + x) * 4;

      for (let c = 0; c < 4; c++) {
        let sum = 0;
        let wSum = 0;
        for (let m = -1; m <= 2; m++) {
          const wy = cubicWeight(m - fy);
          for (let n = -1; n <= 2; n++) {
            const wx = cubicWeight(n - fx);
            const wt = wx * wy;
            sum += sampleClamped(src, srcW, srcH, ix + n, iy + m, c) * wt;
            wSum += wt;
          }
        }
        out[dstIdx + c] = Math.max(0, Math.min(255, Math.round(sum / (wSum || 1))));
      }
    }
  }

  // Step 2: Optional light 3x3 edge-preserving denoise (conservative for material data)
  const effectiveDenoise = linearData ? Math.min(0.25, options.denoise / 250) : options.denoise / 180;
  if (effectiveDenoise > 0.02) {
    const copy = new Uint8ClampedArray(out);
    for (let y = 1; y < dstH - 1; y++) {
      for (let x = 1; x < dstW - 1; x++) {
        const idx = (y * dstW + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          let acc = center * 2;
          let wt = 2;
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nVal = copy[((y + dy) * dstW + (x + dx)) * 4 + c];
              const diff = Math.abs(nVal - center);
              const w = Math.exp(-(diff * diff) / 512);
              acc += nVal * w;
              wt += w;
            }
          }
          const blurred = acc / wt;
          out[idx + c] = Math.max(0, Math.min(255, Math.round(center * (1 - effectiveDenoise) + blurred * effectiveDenoise)));
        }
      }
    }
  }

  // Step 3: Unsharp mask sharpening + detail boost (damped for PBR data maps)
  const sharpenAmt = linearData
    ? ((options.sharpen + options.detailBoost * 0.4) / 100) * 0.35
    : ((options.sharpen + options.detailBoost * 0.5) / 100) * 1.15;

  if (sharpenAmt > 0.02) {
    const copy = new Uint8ClampedArray(out);
    for (let y = 1; y < dstH - 1; y++) {
      for (let x = 1; x < dstW - 1; x++) {
        const idx = (y * dstW + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const avg =
            (copy[((y - 1) * dstW + x) * 4 + c] +
              copy[((y + 1) * dstW + x) * 4 + c] +
              copy[(y * dstW + (x - 1)) * 4 + c] +
              copy[(y * dstW + (x + 1)) * 4 + c]) *
            0.25;
          const val = center + (center - avg) * sharpenAmt;
          out[idx + c] = Math.max(0, Math.min(255, Math.round(val)));
        }
      }
    }
  }

  // Step 4: Tangent-space normal map renormalization & deviation validation
  let maxDeviation: number | null = null;
  if (options.mapType === 'normal') {
    maxDeviation = 0;
    for (let i = 0; i < out.length; i += 4) {
      if (options.preserveNormalUnitLength) {
        const [nr, ng, nb] = normalizeNormalVector(out[i], out[i + 1], out[i + 2]);
        out[i] = nr;
        out[i + 1] = ng;
        out[i + 2] = nb;
      }
      const vx = (out[i] / 255) * 2 - 1;
      const vy = (out[i + 1] / 255) * 2 - 1;
      const vz = (out[i + 2] / 255) * 2 - 1;
      const dev = Math.abs(Math.sqrt(vx * vx + vy * vy + vz * vz) - 1);
      if (dev > maxDeviation) maxDeviation = dev;
    }
    maxDeviation = Number(maxDeviation.toFixed(4));
    if (maxDeviation > 0.08) {
      warnings.push(`Normal vector length deviation (${maxDeviation}) exceeds 0.08 threshold; enable renormalization.`);
    }
  }

  return {
    data: out,
    width: dstW,
    height: dstH,
    report: {
      mapType: options.mapType,
      width: dstW,
      height: dstH,
      warnings,
      normalUnitDeviationMax: maxDeviation,
      passed: warnings.length === 0 || (options.mapType === 'normal' && options.preserveNormalUnitLength),
      recommendedCompression: getRecommendedCompression(options.mapType),
    },
  };
}

/** Generate clean synthetic procedural sample texture RGBA data for testing. */
export function generateSampleTexture(mapType: TextureMapType, size = 64): Uint8ClampedArray {
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const u = x / size;
      const v = y / size;
      const brickRow = Math.floor(v * 6);
      const brickX = (u * 4 + (brickRow % 2) * 0.5) % 1;
      const brickY = (v * 6) % 1;
      const mortar = brickX < 0.08 || brickY < 0.1;

      if (mapType === 'diffuse') {
        const wave = Math.sin(u * Math.PI * 10) * Math.cos(v * Math.PI * 8) * 16;
        data[idx] = mortar ? 46 : Math.min(255, Math.max(0, 148 + wave + (brickRow % 2) * 18));
        data[idx + 1] = mortar ? 48 : Math.min(255, Math.max(0, 72 + (u * 42)));
        data[idx + 2] = mortar ? 58 : Math.min(255, Math.max(0, 118 + (v * 64)));
        data[idx + 3] = 255;
      } else if (mapType === 'normal') {
        let nx = 0;
        let ny = 0;
        if (brickX < 0.12) nx = -0.55;
        else if (brickX > 0.92) nx = 0.55;
        if (brickY < 0.14) ny = -0.55;
        else if (brickY > 0.9) ny = 0.55;
        const len = Math.sqrt(nx * nx + ny * ny + 1);
        data[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
        data[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
        data[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        data[idx + 3] = 255;
      } else if (mapType === 'roughness') {
        const r = mortar ? 225 : 108 + Math.round(Math.sin(x * 0.5) * 28 + Math.cos(y * 0.7) * 20);
        data[idx] = r;
        data[idx + 1] = r;
        data[idx + 2] = r;
        data[idx + 3] = 255;
      } else if (mapType === 'metallic') {
        const m = mortar ? 15 : (brickRow % 3 === 0 ? 220 : 185);
        data[idx] = m;
        data[idx + 1] = m;
        data[idx + 2] = m;
        data[idx + 3] = 255;
      } else if (mapType === 'ao') {
        const ao = mortar ? 90 : 230 - Math.round((1 - Math.min(brickX, 1 - brickX) * 4) * 28);
        const clamped = Math.max(40, Math.min(255, ao));
        data[idx] = clamped;
        data[idx + 1] = clamped;
        data[idx + 2] = clamped;
        data[idx + 3] = 255;
      } else {
        // crisp UI crosshair / panel graphic
        const dist = Math.hypot(u - 0.5, v - 0.5);
        const ring = Math.abs(dist - 0.32) < 0.05;
        const bar = Math.abs(u - 0.5) < 0.035 || Math.abs(v - 0.5) < 0.035;
        data[idx] = ring ? 255 : bar ? 34 : 18;
        data[idx + 1] = ring ? 62 : bar ? 211 : 20;
        data[idx + 2] = ring ? 138 : bar ? 238 : 29;
        data[idx + 3] = 255;
      }
    }
  }
  return data;
}
