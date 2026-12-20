import { GhostMoveEntry, GhostRunRecord } from './types';

const GHOST_PREFIX = 'QVG-GHOST-';

interface CompactGhostPayload {
  /** levelId */
  l: string;
  /** label */
  n: string;
  /** total moves */
  m: number;
  /** total time in ms */
  ms: number;
  /** entries: [tMs, vehicleId, deltaSteps] */
  e: Array<[number, string, number]>;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeGhostCode(run: GhostRunRecord): string {
  const payload: CompactGhostPayload = {
    l: run.levelId.slice(0, 32),
    n: (run.label || 'FRIEND GHOST').slice(0, 20),
    m: Math.max(1, Math.floor(run.moves)),
    ms: Math.max(100, Math.round(run.timeMs)),
    e: run.entries.slice(0, 200).map((entry) => [
      Math.max(0, Math.round(entry.t)),
      entry.id.slice(0, 16),
      Math.max(-6, Math.min(6, Math.round(entry.d))),
    ]),
  };
  return GHOST_PREFIX + toBase64Url(JSON.stringify(payload));
}

export function decodeGhostCode(
  rawCode: string
): { ok: true; ghost: GhostRunRecord } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(GHOST_PREFIX)) {
    return {
      ok: false,
      error: 'Invalid ghost code. Codes must start with "QVG-GHOST-".',
    };
  }
  try {
    const jsonStr = fromBase64Url(trimmed.slice(GHOST_PREFIX.length));
    const parsed = JSON.parse(jsonStr) as CompactGhostPayload;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.l !== 'string' ||
      !Array.isArray(parsed.e) ||
      parsed.e.length === 0
    ) {
      return { ok: false, error: 'Corrupted ghost replay data.' };
    }

    const entries: GhostMoveEntry[] = [];
    for (const item of parsed.e) {
      if (!Array.isArray(item) || item.length < 3) continue;
      const [t, id, d] = item;
      if (
        typeof t === 'number' &&
        Number.isFinite(t) &&
        t >= 0 &&
        typeof id === 'string' &&
        id.length > 0 &&
        typeof d === 'number' &&
        Number.isInteger(d) &&
        d !== 0 &&
        Math.abs(d) <= 6
      ) {
        entries.push({ t: Math.round(t), id: id.slice(0, 16), d });
      }
    }

    if (entries.length === 0) {
      return { ok: false, error: 'Ghost code contains no valid moves.' };
    }

    // Sort by timestamp ascending just in case
    entries.sort((a, b) => a.t - b.t);

    const moves =
      typeof parsed.m === 'number' && Number.isFinite(parsed.m) && parsed.m > 0
        ? Math.floor(parsed.m)
        : entries.length;
    const lastT = entries[entries.length - 1].t;
    const timeMs =
      typeof parsed.ms === 'number' && Number.isFinite(parsed.ms) && parsed.ms > 0
        ? Math.max(Math.round(parsed.ms), lastT)
        : lastT + 200;

    return {
      ok: true,
      ghost: {
        levelId: parsed.l.slice(0, 32),
        label:
          typeof parsed.n === 'string' && parsed.n.trim()
            ? parsed.n.trim().slice(0, 20)
            : 'FRIEND GHOST',
        moves,
        timeMs,
        entries,
        recordedAt: Date.now(),
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Could not decode ghost code. Check that the entire code was copied.',
    };
  }
}

export function formatGhostTime(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalTenths = Math.floor(clamped / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60);
  const mm = String(min).padStart(2, '0');
  const ss = String(sec).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}
