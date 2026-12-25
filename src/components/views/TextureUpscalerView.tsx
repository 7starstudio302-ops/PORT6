import React, { useEffect, useRef, useState } from 'react';
import { Download, Sparkles, Upload } from 'lucide-react';
import {
  generateSampleTexture,
  upscaleRgbaBuffer,
  type MaterialValidationReport,
  type TextureMapType,
} from '../../core/textureUpscaler';
import { Panel, PrimaryButton, SecondaryButton, SectionHeader } from '../ui';

const MAP_OPTIONS: Array<{ id: TextureMapType; label: string }> = [
  { id: 'diffuse', label: 'Diffuse / Albedo' },
  { id: 'normal', label: 'Normal Map' },
  { id: 'roughness', label: 'Roughness' },
  { id: 'metallic', label: 'Metallic' },
  { id: 'ao', label: 'Ambient Occlusion' },
  { id: 'ui', label: 'UI Texture' },
];

export function TextureUpscalerView({
  onLog,
}: {
  onLog: (level: 'info' | 'warn' | 'error', module: string, message: string) => void;
}) {
  const [mapType, setMapType] = useState<TextureMapType>('normal');
  const [scale, setScale] = useState<2 | 4>(2);
  const [sharpen, setSharpen] = useState(32);
  const [denoise, setDenoise] = useState(14);
  const [detailBoost, setDetailBoost] = useState(20);
  const [preserveNormals, setPreserveNormals] = useState(true);
  const [splitPos, setSplitPos] = useState(50);

  const [srcInfo, setSrcInfo] = useState<{ name: string; width: number; height: number; data: Uint8ClampedArray }>(() => ({
    name: 'sample_normal_64.png',
    width: 64,
    height: 64,
    data: generateSampleTexture('normal', 64),
  }));

  const [report, setReport] = useState<MaterialValidationReport | null>(null);
  const [durationMs, setDurationMs] = useState<number>(0);
  const [batchCount, setBatchCount] = useState<number>(0);

  const beforeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const afterCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const paintToCanvas = (canvas: HTMLCanvasElement | null, data: Uint8ClampedArray, w: number, h: number) => {
    if (!canvas) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const safeData = new Uint8ClampedArray(data);
    ctx.putImageData(new ImageData(safeData, w, h), 0, 0);
  };

  const runUpscale = (input = srcInfo, targetType = mapType) => {
    const t0 = performance.now();
    // Clamp ultra-large browser uploads to protect tab responsiveness
    let workData = input.data;
    let workW = input.width;
    let workH = input.height;
    if (workW * scale > 1024 || workH * scale > 1024) {
      const targetW = Math.min(256, workW);
      const targetH = Math.min(256, workH);
      const tmp = document.createElement('canvas');
      tmp.width = workW;
      tmp.height = workH;
      tmp.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(workData), workW, workH), 0, 0);
      const small = document.createElement('canvas');
      small.width = targetW;
      small.height = targetH;
      const sctx = small.getContext('2d');
      if (sctx) {
        sctx.drawImage(tmp, 0, 0, targetW, targetH);
        workData = new Uint8ClampedArray(sctx.getImageData(0, 0, targetW, targetH).data);
        workW = targetW;
        workH = targetH;
      }
    }

    const res = upscaleRgbaBuffer(workData, workW, workH, {
      scale,
      mapType: targetType,
      sharpen,
      denoise,
      detailBoost,
      preserveNormalUnitLength: preserveNormals,
    });

    paintToCanvas(beforeCanvasRef.current, workData, workW, workH);
    paintToCanvas(afterCanvasRef.current, res.data, res.width, res.height);
    setReport(res.report);
    setDurationMs(Number((performance.now() - t0).toFixed(1)));
    setBatchCount((c) => c + 1);
    onLog(
      res.report.warnings.length > 0 ? 'warn' : 'info',
      'TextureUpscaler',
      `Upscaled ${input.name} (${targetType}) ${scale}x to ${res.width}x${res.height} in ${(performance.now() - t0).toFixed(1)} ms.`,
    );
  };

  useEffect(() => {
    runUpscale(srcInfo, mapType);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadSample = (type: TextureMapType) => {
    setMapType(type);
    const next = {
      name: `sample_${type}_64.png`,
      width: 64,
      height: 64,
      data: generateSampleTexture(type, 64),
    };
    setSrcInfo(next);
    runUpscale(next, type);
  };

  const handleUpload = (file: File) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas');
      const maxDim = 256;
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(16, Math.round(img.width * ratio));
      const h = Math.max(16, Math.round(img.height * ratio));
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const raw = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
        const next = { name: file.name, width: w, height: h, data: raw };
        setSrcInfo(next);
        runUpscale(next, mapType);
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const downloadOutput = () => {
    const canvas = afterCanvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `enhanced_${scale}x_${srcInfo.name.replace(/\.[^.]+$/, '')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div>
      <SectionHeader
        title="AI Texture Upscaler"
        subtitle="Browser-executable 2x/4x Catmull-Rom resampling with sharpening, edge-preserving denoise, detail boost, and PBR normal-map unit-length renormalization. Originals are always preserved."
        action={
          <div className="flex items-center gap-2">
            <SecondaryButton onClick={downloadOutput}>
              <Download className="w-4 h-4" />
              Export PNG
            </SecondaryButton>
            <PrimaryButton onClick={() => runUpscale(srcInfo, mapType)}>
              <Sparkles className="w-4 h-4" />
              Run {scale}x Enhancement
            </PrimaryButton>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Controls */}
        <Panel className="lg:col-span-4 space-y-4">
          <div>
            <label htmlFor="tex-upload" className="flex items-center gap-3 rounded-lg border border-dashed border-[#34384e] bg-[#0b0c12] px-4 py-3 hover:border-[#ff3e8a]/60 cursor-pointer">
              <Upload className="w-4 h-4 text-[#ff6ba3] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">{srcInfo.name}</p>
                <p className="text-[11px] text-[#8b92a8]">Upload PNG/JPG/WebP (CPU fallback active)</p>
              </div>
              <input
                id="tex-upload"
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const file = e.target.files?.[0];
                  if (file) handleUpload(file);
                }}
              />
            </label>
          </div>

          <div>
            <label htmlFor="tex-type" className="block text-xs text-[#989fb3] mb-1.5">Texture Channel Type</label>
            <select
              id="tex-type"
              value={mapType}
              onChange={(e) => loadSample(e.target.value as TextureMapType)}
              className="w-full rounded-lg bg-[#0b0c12] border border-[#232634] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#22d3ee]"
            >
              {MAP_OPTIONS.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </div>

          <div>
            <span className="block text-xs text-[#989fb3] mb-1.5">Upscale Factor</span>
            <div className="grid grid-cols-2 gap-2">
              {([2, 4] as const).map((factor) => (
                <button
                  key={factor}
                  type="button"
                  onClick={() => setScale(factor)}
                  className={`py-2 rounded-lg text-sm font-medium border cursor-pointer ${
                    scale === factor
                      ? 'bg-[#ff3e8a] border-[#ff3e8a] text-white'
                      : 'bg-[#0b0c12] border-[#232634] text-[#c2c7d6] hover:border-[#393f56]'
                  }`}
                >
                  {factor}x Upscale
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="slider-sharpen" className="text-[#989fb3]">Sharpening</label>
                <span className="font-mono tabular-nums text-white">{sharpen}%</span>
              </div>
              <input id="slider-sharpen" type="range" min={0} max={100} value={sharpen} onChange={(e) => setSharpen(Number(e.target.value))} className="w-full accent-[#ff3e8a]" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="slider-denoise" className="text-[#989fb3]">Noise Reduction</label>
                <span className="font-mono tabular-nums text-white">{denoise}%</span>
              </div>
              <input id="slider-denoise" type="range" min={0} max={100} value={denoise} onChange={(e) => setDenoise(Number(e.target.value))} className="w-full accent-[#22d3ee]" />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="slider-detail" className="text-[#989fb3]">Detail Reconstruction</label>
                <span className="font-mono tabular-nums text-white">{detailBoost}%</span>
              </div>
              <input id="slider-detail" type="range" min={0} max={100} value={detailBoost} onChange={(e) => setDetailBoost(Number(e.target.value))} className="w-full accent-[#ff3e8a]" />
            </div>
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#c2c7d6] pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preserveNormals}
              onChange={(e) => setPreserveNormals(e.target.checked)}
              className="mt-0.5 accent-[#22d3ee]"
            />
            <span>Enforce unit-length tangent-space normal renormalization (recommended for PBR material consistency).</span>
          </label>
        </Panel>

        {/* Before / After Comparison & Validation */}
        <Panel className="lg:col-span-8 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h2 className="text-base font-semibold text-white">Before / After Comparison</h2>
            <span className="text-xs font-mono tabular-nums text-[#989fb3]">
              {srcInfo.width}x{srcInfo.height} -&gt; {report ? `${report.width}x${report.height}` : '...'} · {durationMs} ms · Cache runs: {batchCount}
            </span>
          </div>

          <div className="relative w-full aspect-[16/10] max-h-[380px] rounded-lg overflow-hidden bg-[#090a0f] border border-[#1d202d] select-none">
            <canvas
              ref={afterCanvasRef}
              data-testid="upscaler-after-canvas"
              className="absolute inset-0 w-full h-full object-contain [image-rendering:auto]"
            />
            <div
              className="absolute inset-0 overflow-hidden"
              style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
            >
              <canvas
                ref={beforeCanvasRef}
                className="w-full h-full object-contain [image-rendering:pixelated]"
              />
            </div>
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#22d3ee]"
              style={{ left: `${splitPos}%` }}
            />
            <span className="absolute top-3 left-3 text-[11px] font-medium text-white bg-[#09090d]/80 px-2 py-0.5 rounded">
              Original ({srcInfo.width}px)
            </span>
            <span className="absolute top-3 right-3 text-[11px] font-medium text-[#67e8f9] bg-[#09090d]/80 px-2 py-0.5 rounded">
              Enhanced {scale}x ({report?.width ?? srcInfo.width * scale}px)
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3">
            <label htmlFor="split-range" className="text-xs text-[#989fb3] whitespace-nowrap">Compare Split</label>
            <input
              id="split-range"
              type="range"
              min={5}
              max={95}
              value={splitPos}
              onChange={(e) => setSplitPos(Number(e.target.value))}
              className="flex-1 accent-[#22d3ee]"
            />
          </div>

          {report ? (
            <div className="mt-4 pt-3 border-t border-[#1d202d] space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#989fb3]">
                  Recommended Target Compression: <span className="font-mono text-[#67e8f9]">{report.recommendedCompression}</span>
                </span>
                {report.normalUnitDeviationMax !== null ? (
                  <span className="font-mono tabular-nums text-white">
                    Max Normal Deviation: {report.normalUnitDeviationMax}
                  </span>
                ) : null}
              </div>
              {report.warnings.map((w) => (
                <p key={w} className="text-[#fbbf24]">{w}</p>
              ))}
              <p className="text-[#72798f]">
                Note: This interactive preview uses deterministic Catmull-Rom + edge-preserving filtering on CPU/Canvas rather than a neural network checkpoint.
              </p>
            </div>
          ) : null}
        </Panel>
      </div>
    </div>
  );
}
