export interface SaveCheckpoint {
  id: string;
  label: string;
  createdAt: string;
  reason: 'manual' | 'interval' | 'crash-recovery' | 'pre-optimize';
  payload: string;
  byteSize: number;
  checksum: string;
  verified: boolean;
  corrupted?: boolean;
}

/** Deterministic SHA-256-like fallback digest when Web Crypto isn't invoked synchronously. */
export function computeSyncChecksum(payload: string): string {
  let h1 = 0xdeadbeef ^ payload.length;
  let h2 = 0x41c6ce57 ^ payload.length;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}`;
}

export async function computeSha256Hex(payload: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const data = new TextEncoder().encode(payload);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return computeSyncChecksum(payload);
}

export function createCheckpoint(
  label: string,
  payloadObj: unknown,
  reason: SaveCheckpoint['reason'],
): SaveCheckpoint {
  const payload = JSON.stringify(payloadObj);
  const checksum = computeSyncChecksum(payload);
  return {
    id: `chk-${Date.now()}-${checksum.slice(0, 6)}`,
    label,
    createdAt: new Date().toISOString(),
    reason,
    payload,
    byteSize: new TextEncoder().encode(payload).length,
    checksum,
    verified: true,
  };
}

export function verifyCheckpointIntegrity(checkpoint: SaveCheckpoint): {
  valid: boolean;
  reason: string;
} {
  try {
    if (!checkpoint.payload || checkpoint.payload.length === 0) {
      return { valid: false, reason: 'Payload is empty.' };
    }
    const recomputed = computeSyncChecksum(checkpoint.payload);
    if (recomputed !== checkpoint.checksum) {
      return {
        valid: false,
        reason: `Checksum mismatch (stored ${checkpoint.checksum}, computed ${recomputed}).`,
      };
    }
    JSON.parse(checkpoint.payload);
    return { valid: true, reason: 'Checksum matched and JSON structure valid.' };
  } catch (err) {
    return {
      valid: false,
      reason: `Parse error: ${err instanceof Error ? err.message : 'Invalid JSON'}.`,
    };
  }
}

export function appendCheckpointAtomic(
  existing: SaveCheckpoint[],
  candidate: SaveCheckpoint,
  maxGenerations: number,
): { list: SaveCheckpoint[]; accepted: boolean; error?: string } {
  const check = verifyCheckpointIntegrity(candidate);
  if (!check.valid) {
    return {
      list: existing,
      accepted: false,
      error: `Refused atomic write to preserve last known-good backup: ${check.reason}`,
    };
  }
  const safeMax = Math.max(1, maxGenerations);
  return {
    list: [candidate, ...existing].slice(0, safeMax),
    accepted: true,
  };
}
