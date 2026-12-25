import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import express from 'express';
import { strToU8, zipSync } from 'fflate';
import { buildRepositoryFiles } from './server/repoBlueprint';

const app = express();
app.use(express.json({ limit: '1mb' }));

function getHostHardware() {
  const cpus = os.cpus();
  const cpuModel = cpus[0]?.model?.trim() || 'Unknown CPU';
  return {
    platform: os.platform(),
    arch: os.arch(),
    osRelease: os.release(),
    hostname: os.hostname(),
    cpuModel,
    cpuCores: Math.max(1, Math.floor(cpus.length / 2)),
    logicalThreads: cpus.length,
    totalRamBytes: os.totalmem(),
    freeRamBytes: os.freemem(),
    loadAvg: os.loadavg().map((n) => Number(n.toFixed(2))),
    uptimeSeconds: Math.round(os.uptime()),
    nodeVersion: process.version,
  };
}

const REPRODUCIBLE_ZIP_DATE = new Date('2026-01-01T00:00:00.000Z');

function buildSourceZipBuffer(): { buffer: Buffer; sha256: string; fileCount: number } {
  const entries = buildRepositoryFiles();
  const fileMap: Record<string, Uint8Array> = {};
  for (const f of entries) {
    fileMap[`GTA6-PC/${f.path}`] = strToU8(f.content);
  }
  const zipped = zipSync(fileMap, { level: 6, mtime: REPRODUCIBLE_ZIP_DATE });
  const buffer = Buffer.from(zipped);
  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  return { buffer, sha256, fileCount: entries.length };
}

app.get('/api/hardware', (_req, res) => {
  res.json(getHostHardware());
});

app.get('/api/telemetry', (_req, res) => {
  const total = os.totalmem();
  const free = os.freemem();
  const used = total - free;
  const load = os.loadavg()[0] || 0;
  const cores = Math.max(1, os.cpus().length);
  const cpuPercent = Math.min(100, Math.max(1, Math.round((load / cores) * 100)));
  res.json({
    timestamp: new Date().toISOString(),
    cpuUsagePercent: cpuPercent,
    ramUsedBytes: used,
    ramTotalBytes: total,
    ramUsagePercent: Math.round((used / total) * 100),
    loadAvg1m: Number(load.toFixed(2)),
    uptimeSeconds: Math.round(os.uptime()),
  });
});

app.get('/api/repo/files', (_req, res) => {
  const files = buildRepositoryFiles().map((f) => ({
    path: f.path,
    language: f.language,
    summary: f.summary,
    sizeBytes: Buffer.byteLength(f.content, 'utf8'),
    content: f.content,
  }));
  res.json({
    name: 'GTA6-PC',
    fileCount: files.length,
    buildEnvironmentNote:
      'Current host is Linux (no MSVC/.NET 8 SDK/Inno Setup). Native Windows EXEs & installer are built by .github/workflows/windows-build.yml on windows-latest.',
    files,
  });
});

app.get('/api/artifacts/GTA6-PC-Source.zip', (_req, res) => {
  const { buffer, sha256 } = buildSourceZipBuffer();
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', 'attachment; filename="GTA6-PC-Source.zip"');
  res.setHeader('X-SHA256', sha256);
  res.send(buffer);
});

app.get('/api/artifacts/SHA256SUMS.txt', (_req, res) => {
  const src = buildSourceZipBuffer();
  const lines = [
    `${src.sha256}  GTA6-PC-Source.zip`,
    '# GTA6-PC-Setup.exe and GTA6-PC-Portable.zip require Windows MSVC + .NET 8 SDK + Inno Setup 6.',
    '# Run .github/workflows/windows-build.yml on windows-latest or build-windows.ps1 on Windows 10/11 x64.',
  ];
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="SHA256SUMS.txt"');
  res.send(lines.join('\n') + '\n');
});

app.get('/api/artifacts/manifest', (_req, res) => {
  const src = buildSourceZipBuffer();
  res.json({
    artifacts: [
      {
        name: 'GTA6-PC-Source.zip',
        available: true,
        sizeBytes: src.buffer.length,
        sha256: src.sha256,
        downloadUrl: '/api/artifacts/GTA6-PC-Source.zip',
        description: `Complete Windows x64 source tree (${src.fileCount} files): C++20 DXGI/D3D12 DLL, .NET 8 WPF app, Inno Setup, build-windows.ps1, and windows-build.yml.`,
      },
      {
        name: 'SHA256SUMS.txt',
        available: true,
        sizeBytes: 260,
        sha256: crypto.createHash('sha256').update(src.sha256).digest('hex'),
        downloadUrl: '/api/artifacts/SHA256SUMS.txt',
        description: 'Live SHA-256 verification checksum for GTA6-PC-Source.zip.',
      },
      {
        name: 'GTA6-PC-Portable.zip',
        available: false,
        sizeBytes: 0,
        sha256: null,
        downloadUrl: null,
        description: 'Not faked on Linux — compiled with GTA6-PC.exe + gta6pc_engine.dll by .github/workflows/windows-build.yml on windows-latest.',
      },
      {
        name: 'GTA6-PC-Setup.exe',
        available: false,
        sizeBytes: 0,
        sha256: null,
        downloadUrl: null,
        description: 'Not faked on Linux — compiled with Inno Setup 6 (installer/GTA6-PC.iss) by .github/workflows/windows-build.yml on windows-latest.',
      },
    ],
  });
});

async function start() {
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`GTA6-PC server running at http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
