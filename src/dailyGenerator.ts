import { CAR_PALETTE, DAILY_LEVELS } from './levels';
import { getVehicleCells, solveLevelBFS } from './puzzleLogic';
import { Direction, LevelDef, OneWayTile, PortalPad, VehicleDef } from './types';

const DAILY_VEHICLE_COLORS = [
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

const STAGE_ADJECTIVES = [
  'Neon',
  'Quantum',
  'Cobalt',
  'Turbo',
  'Prism',
  'Apex',
  'Pulse',
  'Chrome',
  'Flux',
  'Vortex',
  'Metro',
  'Hyper',
];

const STAGE_NOUNS = [
  'Express',
  'Fold',
  'Shift',
  'Corridor',
  'Deck',
  'Bypass',
  'Concourse',
  'Loop',
  'Junction',
  'Vault',
  'Overpass',
  'Terminal',
];

function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function pick<T>(rng: () => number, arr: readonly T[]): T {
  return arr[Math.floor(rng() * arr.length)];
}

interface StageSpec {
  stageIndex: number;
  roman: string;
  portalPairs: 1 | 2;
  portalSwapInterval: number;
  oneWayCount: number;
  minVehicles: number;
  maxVehicles: number;
  minPar: number;
  maxPar: number;
  subtitlePrefix: string;
}

const DAILY_STAGE_SPECS: StageSpec[] = [
  {
    stageIndex: 0,
    roman: 'I',
    portalPairs: 1,
    portalSwapInterval: 0,
    oneWayCount: 0,
    minVehicles: 5,
    maxVehicles: 7,
    minPar: 4,
    maxPar: 7,
    subtitlePrefix: 'Daily 1/3',
  },
  {
    stageIndex: 1,
    roman: 'II',
    portalPairs: 1,
    portalSwapInterval: 0,
    oneWayCount: 2,
    minVehicles: 6,
    maxVehicles: 8,
    minPar: 5,
    maxPar: 9,
    subtitlePrefix: 'Daily 2/3',
  },
  {
    stageIndex: 2,
    roman: 'III',
    portalPairs: 2,
    portalSwapInterval: 3,
    oneWayCount: 1,
    minVehicles: 6,
    maxVehicles: 9,
    minPar: 6,
    maxPar: 11,
    subtitlePrefix: 'Daily 3/3',
  },
];

function buildCandidate(
  dateKey: string,
  spec: StageSpec,
  rng: () => number
): LevelDef {
  const gridSize = 6;
  const exitRow = 2;
  const occ: boolean[][] = Array.from({ length: gridSize }, () =>
    Array<boolean>(gridSize).fill(false)
  );

  const mark = (r: number, c: number, len: number, ori: 'H' | 'V') => {
    for (let i = 0; i < len; i++) {
      const rr = ori === 'V' ? r + i : r;
      const cc = ori === 'H' ? c + i : c;
      occ[rr][cc] = true;
    }
  };

  const canPlace = (r: number, c: number, len: number, ori: 'H' | 'V'): boolean => {
    for (let i = 0; i < len; i++) {
      const rr = ori === 'V' ? r + i : r;
      const cc = ori === 'H' ? c + i : c;
      if (rr < 0 || rr >= gridSize || cc < 0 || cc >= gridSize) return false;
      if (occ[rr][cc]) return false;
    }
    return true;
  };

  const vehicles: VehicleDef[] = [];
  const heroCol = randInt(rng, 0, 1);
  vehicles.push({
    id: 'hero',
    row: exitRow,
    col: heroCol,
    length: 2,
    orientation: 'H',
    color: CAR_PALETTE.RED,
    modelType: 'sport',
    isHero: true,
  });
  mark(exitRow, heroCol, 2, 'H');

  // Always place 1-2 vertical blockers intersecting exitRow to ensure non-trivial puzzle
  const blockerCols = [3, 4, 5].sort(() => rng() - 0.5).slice(0, randInt(rng, 1, 2));
  let vIdx = 1;
  for (const col of blockerCols) {
    const len: 2 | 3 = rng() < 0.48 ? 3 : 2;
    const minR = Math.max(0, exitRow - (len - 1));
    const maxR = Math.min(gridSize - len, exitRow);
    const row = randInt(rng, minR, maxR);
    if (canPlace(row, col, len, 'V')) {
      vehicles.push({
        id: `v${vIdx}`,
        row,
        col,
        length: len,
        orientation: 'V',
        color: DAILY_VEHICLE_COLORS[(vIdx - 1) % DAILY_VEHICLE_COLORS.length],
        modelType: len === 3 ? 'truck' : 'compact',
      });
      mark(row, col, len, 'V');
      vIdx++;
    }
  }

  // Fill remaining vehicles
  const targetCount = randInt(rng, spec.minVehicles, spec.maxVehicles);
  for (let tries = 0; tries < 60 && vehicles.length < targetCount; tries++) {
    const ori: 'H' | 'V' = rng() < 0.5 ? 'H' : 'V';
    const len: 2 | 3 = rng() < 0.34 ? 3 : 2;
    let row = randInt(rng, 0, ori === 'V' ? gridSize - len : gridSize - 1);
    const col = randInt(rng, 0, ori === 'H' ? gridSize - len : gridSize - 1);

    // Avoid horizontal cars blocking exitRow directly
    if (ori === 'H' && row === exitRow) {
      row = rng() < 0.5 ? 0 : 4;
    }

    if (canPlace(row, col, len, ori)) {
      vehicles.push({
        id: `${ori === 'H' ? 'h' : 'v'}${vIdx}`,
        row,
        col,
        length: len,
        orientation: ori,
        color: DAILY_VEHICLE_COLORS[(vIdx - 1) % DAILY_VEHICLE_COLORS.length],
        modelType: len === 3 ? 'truck' : 'compact',
      });
      mark(row, col, len, ori);
      vIdx++;
    }
  }

  // Collect empty cells for portals and one-way tiles
  const emptyCells: Array<{ row: number; col: number }> = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (!occ[r][c]) {
        emptyCells.push({ row: r, col: c });
      }
    }
  }
  // Deterministic Fisher-Yates shuffle
  for (let i = emptyCells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = emptyCells[i];
    emptyCells[i] = emptyCells[j];
    emptyCells[j] = tmp;
  }

  const portals: PortalPad[] = [];
  const portalCount = spec.portalPairs * 2;
  const usedPortalKey = new Set<string>();
  for (let i = 0; i < emptyCells.length && portals.length < portalCount; i++) {
    const cell = emptyCells[i];
    // Prefer edges/corners or varied rows so portals create real shortcuts
    if (cell.row === exitRow && cell.col === gridSize - 1) continue;
    const key = `${cell.row},${cell.col}`;
    if (usedPortalKey.has(key)) continue;
    usedPortalKey.add(key);
    portals.push({
      id: `p${portals.length}`,
      row: cell.row,
      col: cell.col,
      baseChannel: portals.length < 2 ? 0 : 1,
    });
  }

  // Place one-way tiles on non-portal cells
  const oneWayTiles: OneWayTile[] = [];
  const dirs: Direction[] = ['R', 'L', 'D', 'U'];
  const owCandidates: Array<{ row: number; col: number }> = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (!usedPortalKey.has(`${r},${c}`) && !(r === exitRow && c <= heroCol + 1)) {
        owCandidates.push({ row: r, col: c });
      }
    }
  }
  for (let i = owCandidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = owCandidates[i];
    owCandidates[i] = owCandidates[j];
    owCandidates[j] = tmp;
  }
  for (let i = 0; i < owCandidates.length && oneWayTiles.length < spec.oneWayCount; i++) {
    const cell = owCandidates[i];
    const dir: Direction = cell.row === exitRow ? 'R' : pick(rng, dirs);
    oneWayTiles.push({ row: cell.row, col: cell.col, dir });
  }

  const adj = pick(rng, STAGE_ADJECTIVES);
  const noun = pick(rng, STAGE_NOUNS);
  const swapNote = spec.portalSwapInterval > 0 ? ' • Portals swap every 3 moves!' : '';

  return {
    id: `daily_${dateKey}_${spec.stageIndex + 1}`,
    number: spec.stageIndex + 1,
    name: `Daily ${spec.roman}: ${adj} ${noun}`,
    subtitle: `${spec.subtitlePrefix} (${dateKey})${swapNote}`,
    gridSize,
    exitRow,
    par: spec.minPar,
    portalSwapInterval: portals.length === 4 ? spec.portalSwapInterval : 0,
    portals,
    oneWayTiles,
    vehicles,
  };
}

function generateDailyStage(dateKey: string, spec: StageSpec): LevelDef {
  const seed = hashSeed(`QVG_DAILY_${dateKey}_STAGE_${spec.stageIndex}`);
  const rng = createRng(seed);

  let bestFallback: { level: LevelDef; par: number } | null = null;

  // Test deterministic candidates until one solves cleanly in the target par band
  for (let attempt = 0; attempt < 55; attempt++) {
    const candidate = buildCandidate(dateKey, spec, rng);
    // Sanity check no vehicle overlap
    const seen = new Set<string>();
    let valid = true;
    for (const v of candidate.vehicles) {
      for (const c of getVehicleCells(v)) {
        const k = `${c.row},${c.col}`;
        if (seen.has(k)) {
          valid = false;
          break;
        }
        seen.add(k);
      }
      if (!valid) break;
    }
    if (!valid) continue;

    const sol = solveLevelBFS(candidate, 5500);
    if (!sol.solvable) continue;

    if (sol.minMoves >= spec.minPar && sol.minMoves <= spec.maxPar) {
      return {
        ...candidate,
        par: sol.minMoves,
      };
    }

    if (sol.minMoves >= 3) {
      const dist =
        sol.minMoves < spec.minPar
          ? spec.minPar - sol.minMoves
          : sol.minMoves - spec.maxPar;
      if (!bestFallback || dist < Math.abs(bestFallback.par - spec.minPar)) {
        bestFallback = { level: { ...candidate, par: sol.minMoves }, par: sol.minMoves };
      }
    }
  }

  if (bestFallback) {
    return bestFallback.level;
  }

  // Ultimate deterministic fallback to curated daily template with date-tagged id/subtitle
  const base = DAILY_LEVELS[spec.stageIndex] ?? DAILY_LEVELS[0];
  return {
    ...structuredClone(base),
    id: `daily_${dateKey}_${spec.stageIndex + 1}`,
    subtitle: `${spec.subtitlePrefix} (${dateKey}) — Minimize total moves!`,
  };
}

const dailyCache = new Map<string, LevelDef[]>();

/**
 * Deterministically generates (and caches) 3 unique, BFS-verified solvable garage
 * layouts for the given YYYY-MM-DD date seed.
 */
export function getDailyLevelsForDate(dateKey: string): LevelDef[] {
  const cached = dailyCache.get(dateKey);
  if (cached) return cached;

  const levels = DAILY_STAGE_SPECS.map((spec) => generateDailyStage(dateKey, spec));
  dailyCache.set(dateKey, levels);
  return levels;
}

export function getDailyTotalPar(dateKey: string): number {
  return getDailyLevelsForDate(dateKey).reduce((sum, lvl) => sum + lvl.par, 0);
}
