import {
  Direction,
  HazardConeDef,
  LevelDef,
  OilSlickDef,
  OneWayTile,
  PortalPad,
  SecurityGateDef,
  VehicleDef,
} from './types';
import { CAR_PALETTE } from './levels';

const PREFIX = 'QVG1-';

const PALETTE_LIST: string[] = [
  CAR_PALETTE.RED,
  CAR_PALETTE.COBALT,
  CAR_PALETTE.MINT,
  CAR_PALETTE.AMBER,
  CAR_PALETTE.VIOLET,
  CAR_PALETTE.CORAL,
  CAR_PALETTE.PEARL,
  CAR_PALETTE.TEAL,
  CAR_PALETTE.LIME,
  CAR_PALETTE.SLATE,
];

interface CompactPayload {
  n: string;       // name
  e: number;       // exitRow
  p: number;       // par
  s: number;       // swapInterval
  // vehicles: [row, col, len, ori(0=H,1=V), colorIdx, isHero(0|1)]
  v: Array<[number, number, number, number, number, number]>;
  // portals: [row, col, baseChannel]
  pt: Array<[number, number, number]>;
  // oneWayTiles: [row, col, dir]
  ow: Array<[number, number, Direction]>;
  // optional oilSlicks: [moveInterval, ...flatPath(r,c)]
  os?: number[][];
  // optional securityGates: [row, col, startsLocked(0|1), toggleInterval, ori(0=H,1=V), swRow?, swCol?]
  sg?: number[][];
  // optional hazardCones: [row, col, spawnOnMove, destructible(0|1)]
  hc?: number[][];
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

export function encodeLevelCode(level: LevelDef): string {
  const payload: CompactPayload = {
    n: (level.name || 'Custom Deck').slice(0, 28),
    e: level.exitRow,
    p: Math.max(1, Math.min(99, Math.floor(level.par || 5))),
    s: level.portalSwapInterval > 0 ? 3 : 0,
    v: level.vehicles.map((v) => {
      const cIdx = Math.max(0, PALETTE_LIST.indexOf(v.color));
      return [
        v.row,
        v.col,
        v.length,
        v.orientation === 'H' ? 0 : 1,
        v.isHero ? 0 : cIdx === 0 ? 1 : cIdx,
        v.isHero ? 1 : 0,
      ];
    }),
    pt: level.portals.map((pt) => [pt.row, pt.col, pt.baseChannel]),
    ow: level.oneWayTiles.map((ow) => [ow.row, ow.col, ow.dir]),
  };
  if (level.oilSlicks && level.oilSlicks.length > 0) {
    payload.os = level.oilSlicks.map((s) => {
      const arr = [s.moveInterval ?? 2];
      for (const p of s.path) arr.push(p.row, p.col);
      return arr;
    });
  }
  if (level.securityGates && level.securityGates.length > 0) {
    payload.sg = level.securityGates.map((g) => {
      const arr = [
        g.row,
        g.col,
        g.startsLocked ? 1 : 0,
        g.toggleInterval ?? 0,
        g.orientation === 'V' ? 1 : 0,
      ];
      if (g.switchPos) arr.push(g.switchPos.row, g.switchPos.col);
      return arr;
    });
  }
  if (level.hazardCones && level.hazardCones.length > 0) {
    payload.hc = level.hazardCones.map((c) => [
      c.row,
      c.col,
      c.spawnOnMove ?? 0,
      c.destructible === false ? 0 : 1,
    ]);
  }
  return PREFIX + toBase64Url(JSON.stringify(payload));
}

export function decodeLevelCode(rawCode: string): { ok: true; level: LevelDef } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(PREFIX)) {
    return { ok: false, error: 'Invalid code format. Codes must start with "QVG1-".' };
  }
  try {
    const jsonStr = fromBase64Url(trimmed.slice(PREFIX.length));
    const parsed = JSON.parse(jsonStr) as CompactPayload;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.v)) {
      return { ok: false, error: 'Corrupted level data.' };
    }

    const exitRow = Number.isInteger(parsed.e) && parsed.e >= 0 && parsed.e < 6 ? parsed.e : 2;
    const par = Number.isInteger(parsed.p) && parsed.p >= 1 && parsed.p <= 99 ? parsed.p : 5;
    const swapInterval = parsed.s > 0 ? 3 : 0;
    const name = typeof parsed.n === 'string' && parsed.n.trim() ? parsed.n.trim().slice(0, 28) : 'Shared Deck';

    const vehicles: VehicleDef[] = [];
    const occupied = new Set<string>();
    let heroCount = 0;

    for (let i = 0; i < parsed.v.length; i++) {
      const tuple = parsed.v[i];
      if (!Array.isArray(tuple) || tuple.length < 6) continue;
      const [row, col, lenRaw, oriRaw, colorIdx, isHeroRaw] = tuple;
      const length: 2 | 3 = lenRaw === 3 ? 3 : 2;
      const orientation = oriRaw === 1 ? 'V' : 'H';
      const isHero = isHeroRaw === 1;
      if (isHero) heroCount++;
      if (!Number.isInteger(row) || !Number.isInteger(col)) continue;

      let valid = true;
      for (let k = 0; k < length; k++) {
        const cr = orientation === 'V' ? row + k : row;
        const cc = orientation === 'H' ? col + k : col;
        if (cr < 0 || cr >= 6 || cc < 0 || cc >= 6 || occupied.has(`${cr},${cc}`)) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;

      for (let k = 0; k < length; k++) {
        const cr = orientation === 'V' ? row + k : row;
        const cc = orientation === 'H' ? col + k : col;
        occupied.add(`${cr},${cc}`);
      }

      const color = isHero
        ? CAR_PALETTE.RED
        : PALETTE_LIST[Math.max(1, Math.min(PALETTE_LIST.length - 1, Number(colorIdx) || 1))];

      vehicles.push({
        id: isHero ? 'hero' : `c${i}`,
        row,
        col,
        length: isHero ? 2 : length,
        orientation: isHero ? 'H' : orientation,
        color,
        modelType: isHero ? 'sport' : length === 3 ? 'truck' : 'compact',
        isHero,
      });
    }

    if (heroCount !== 1) {
      return { ok: false, error: 'Level must contain exactly one Red Hero Car.' };
    }

    const portals: PortalPad[] = [];
    if (Array.isArray(parsed.pt)) {
      for (let i = 0; i < parsed.pt.length && portals.length < 4; i++) {
        const [r, c, ch] = parsed.pt[i];
        if (Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 6 && c >= 0 && c < 6) {
          portals.push({
            id: `p${portals.length}`,
            row: r,
            col: c,
            baseChannel: ch === 1 ? 1 : 0,
          });
        }
      }
    }

    const validDirs: Direction[] = ['R', 'L', 'U', 'D'];
    const oneWayTiles: OneWayTile[] = [];
    if (Array.isArray(parsed.ow)) {
      for (const item of parsed.ow) {
        if (!Array.isArray(item) || item.length < 3) continue;
        const [r, c, dir] = item;
        if (
          Number.isInteger(r) &&
          Number.isInteger(c) &&
          r >= 0 &&
          r < 6 &&
          c >= 0 &&
          c < 6 &&
          validDirs.includes(dir)
        ) {
          oneWayTiles.push({ row: r, col: c, dir });
        }
      }
    }

    const oilSlicks: OilSlickDef[] = [];
    if (Array.isArray(parsed.os)) {
      for (let i = 0; i < parsed.os.length && oilSlicks.length < 6; i++) {
        const arr = parsed.os[i];
        if (!Array.isArray(arr) || arr.length < 3) continue;
        const moveInterval = Math.max(1, Math.min(6, Math.floor(Number(arr[0]) || 2)));
        const path: Array<{ row: number; col: number }> = [];
        for (let k = 1; k + 1 < arr.length; k += 2) {
          const r = arr[k];
          const c = arr[k + 1];
          if (Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 6 && c >= 0 && c < 6) {
            path.push({ row: r, col: c });
          }
        }
        if (path.length > 0) {
          oilSlicks.push({ id: `oil_${i}`, path, moveInterval });
        }
      }
    }

    const securityGates: SecurityGateDef[] = [];
    if (Array.isArray(parsed.sg)) {
      for (let i = 0; i < parsed.sg.length && securityGates.length < 6; i++) {
        const arr = parsed.sg[i];
        if (!Array.isArray(arr) || arr.length < 4) continue;
        const [r, c, sl, ti, ori, swR, swC] = arr;
        if (Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 6 && c >= 0 && c < 6) {
          const gate: SecurityGateDef = {
            id: `gate_${i}`,
            row: r,
            col: c,
            startsLocked: sl === 1,
            toggleInterval: Math.max(0, Math.min(6, Math.floor(Number(ti) || 0))),
            orientation: ori === 1 ? 'V' : 'H',
          };
          if (
            Number.isInteger(swR) &&
            Number.isInteger(swC) &&
            swR >= 0 &&
            swR < 6 &&
            swC >= 0 &&
            swC < 6
          ) {
            gate.switchPos = { row: swR, col: swC };
          }
          securityGates.push(gate);
        }
      }
    }

    const hazardCones: HazardConeDef[] = [];
    if (Array.isArray(parsed.hc)) {
      for (let i = 0; i < parsed.hc.length && hazardCones.length < 8; i++) {
        const arr = parsed.hc[i];
        if (!Array.isArray(arr) || arr.length < 2) continue;
        const [r, c, sp, dest] = arr;
        if (Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 6 && c >= 0 && c < 6) {
          hazardCones.push({
            id: `cone_${i}`,
            row: r,
            col: c,
            spawnOnMove: Math.max(0, Math.min(10, Math.floor(Number(sp) || 0))),
            destructible: dest !== 0,
          });
        }
      }
    }

    const level: LevelDef = {
      id: `custom_${Date.now().toString(36)}`,
      number: 1,
      name,
      subtitle: 'Custom Shared Garage Deck',
      gridSize: 6,
      exitRow,
      par,
      portalSwapInterval: portals.length === 4 ? swapInterval : 0,
      portals,
      oneWayTiles,
      oilSlicks,
      securityGates,
      hazardCones,
      vehicles,
      isCustom: true,
    };

    return { ok: true, level };
  } catch {
    return { ok: false, error: 'Could not decode share code. Please check that the full code was copied.' };
  }
}
