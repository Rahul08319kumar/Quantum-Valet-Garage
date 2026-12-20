// Generates and BFS-verifies 54 progressive levels for Quantum Valet Garage
// Run with: node scripts/generate_levels.mjs
import fs from 'node:fs';

const GRID = 6;
const EXIT_ROW = 2;

const COLORS = [
  'C.COBALT',
  'C.MINT',
  'C.AMBER',
  'C.VIOLET',
  'C.CORAL',
  'C.PEARL',
  'C.TEAL',
  'C.LIME',
  'C.SLATE',
];

function getActivePortalLinks(portals, swapPhase) {
  if (portals.length < 2) return [];
  if (portals.length === 2) {
    const ch = portals[0].baseChannel;
    return [
      { pad: portals[0], partner: portals[1], activeChannel: ch },
      { pad: portals[1], partner: portals[0], activeChannel: ch },
    ];
  }
  const [p0, p1, p2, p3] = portals;
  if (swapPhase === 0) {
    return [
      { pad: p0, partner: p1, activeChannel: 0 },
      { pad: p1, partner: p0, activeChannel: 0 },
      { pad: p2, partner: p3, activeChannel: 1 },
      { pad: p3, partner: p2, activeChannel: 1 },
    ];
  }
  return [
    { pad: p0, partner: p3, activeChannel: 0 },
    { pad: p3, partner: p0, activeChannel: 0 },
    { pad: p2, partner: p1, activeChannel: 1 },
    { pad: p1, partner: p2, activeChannel: 1 },
  ];
}

function findPortalLinkAt(portals, swapPhase, row, col) {
  const links = getActivePortalLinks(portals, swapPhase);
  for (const link of links) {
    if (link.pad.row === row && link.pad.col === col) return link;
  }
  return null;
}

function getVehicleCells(v) {
  const cells = [];
  for (let i = 0; i < v.length; i++) {
    cells.push({
      row: v.orientation === 'V' ? v.row + i : v.row,
      col: v.orientation === 'H' ? v.col + i : v.col,
    });
  }
  return cells;
}

function buildOccupancyGrid(gridSize, vehicles, excludeId) {
  const grid = Array.from({ length: gridSize }, () => Array(gridSize).fill(null));
  for (const v of vehicles) {
    if (v.id === excludeId) continue;
    for (const c of getVehicleCells(v)) {
      if (c.row >= 0 && c.row < gridSize && c.col >= 0 && c.col < gridSize) {
        grid[c.row][c.col] = v.id;
      }
    }
  }
  return grid;
}

function directionForAxisStep(orientation, stepDir) {
  if (orientation === 'H') return stepDir > 0 ? 'R' : 'L';
  return stepDir > 0 ? 'D' : 'U';
}

function isOneWayAllowed(oneWayTiles, row, col, moveDir) {
  for (const tile of oneWayTiles) {
    if (tile.row === row && tile.col === col) {
      return tile.dir === moveDir;
    }
  }
  return true;
}

function checkHeroWin(level, v, row, col) {
  return v.isHero && v.orientation === 'H' && row === level.exitRow && col + v.length === level.gridSize;
}

function evaluateVehicleSlide(level, vehicles, swapPhase, vehicleId, deltaSteps) {
  const v = vehicles.find((item) => item.id === vehicleId);
  if (!v || deltaSteps === 0) {
    return { moved: false, newRow: v?.row ?? 0, newCol: v?.col ?? 0, stepsMoved: 0, warped: false, won: false };
  }
  const gridSize = level.gridSize;
  const occ = buildOccupancyGrid(gridSize, vehicles, v.id);
  const stepDir = deltaSteps > 0 ? 1 : -1;
  const maxAbs = Math.abs(deltaSteps);
  const moveDir = directionForAxisStep(v.orientation, stepDir);

  let curRow = v.row;
  let curCol = v.col;
  let stepsMoved = 0;

  for (let s = 0; s < maxAbs; s++) {
    const leadRow = v.orientation === 'V' ? (stepDir > 0 ? curRow + v.length : curRow - 1) : curRow;
    const leadCol = v.orientation === 'H' ? (stepDir > 0 ? curCol + v.length : curCol - 1) : curCol;

    if (leadRow < 0 || leadRow >= gridSize || leadCol < 0 || leadCol >= gridSize) break;
    if (!isOneWayAllowed(level.oneWayTiles, leadRow, leadCol, moveDir)) break;
    if (occ[leadRow][leadCol] !== null) break;

    const portalLink = findPortalLinkAt(level.portals, swapPhase, leadRow, leadCol);
    if (portalLink) {
      const out = portalLink.partner;
      let exitRow = out.row;
      let exitCol = out.col;
      if (v.orientation === 'H') {
        exitCol = stepDir > 0 ? out.col : out.col - (v.length - 1);
      } else {
        exitRow = stepDir > 0 ? out.row : out.row - (v.length - 1);
      }

      let canExit = true;
      for (let i = 0; i < v.length; i++) {
        const cr = v.orientation === 'V' ? exitRow + i : exitRow;
        const cc = v.orientation === 'H' ? exitCol + i : exitCol;
        if (cr < 0 || cr >= gridSize || cc < 0 || cc >= gridSize) {
          canExit = false;
          break;
        }
        if (occ[cr][cc] !== null) {
          canExit = false;
          break;
        }
        if (!isOneWayAllowed(level.oneWayTiles, cr, cc, moveDir)) {
          canExit = false;
          break;
        }
      }

      if (canExit) {
        const won = checkHeroWin(level, v, exitRow, exitCol);
        return {
          moved: true,
          newRow: exitRow,
          newCol: exitCol,
          stepsMoved: stepsMoved + 1,
          warped: true,
          won,
        };
      }
      break;
    }

    if (v.orientation === 'H') curCol += stepDir;
    else curRow += stepDir;
    stepsMoved++;
  }

  const moved = curRow !== v.row || curCol !== v.col;
  const won = moved ? checkHeroWin(level, v, curRow, curCol) : false;
  return { moved, newRow: curRow, newCol: curCol, stepsMoved, warped: false, won };
}

function solveLevelBFS(level, maxStates = 45000) {
  const initialVehicles = level.vehicles.map((v) => ({ ...v, isHero: Boolean(v.isHero) }));
  const encode = (vs, modMoves) => {
    let s = String(modMoves) + '|';
    for (let i = 0; i < vs.length; i++) s += `${vs[i].row},${vs[i].col};`;
    return s;
  };
  const swapInterval = level.portalSwapInterval;
  const getPhase = (m) => (swapInterval > 0 ? Math.floor(m / swapInterval) % 2 : 0);
  const getMod = (m) => (swapInterval > 0 ? m % (swapInterval * 2) : 0);

  const visited = new Set();
  const queue = [{ vehicles: initialVehicles, moves: 0, warpsUsed: 0 }];
  visited.add(encode(initialVehicles, 0));

  let head = 0;
  while (head < queue.length && visited.size < maxStates) {
    const cur = queue[head++];
    const phase = getPhase(cur.moves);

    for (let vi = 0; vi < cur.vehicles.length; vi++) {
      const v = cur.vehicles[vi];
      for (const dir of [1, -1]) {
        for (let dist = 1; dist <= level.gridSize; dist++) {
          const delta = dir * dist;
          const res = evaluateVehicleSlide(level, cur.vehicles, phase, v.id, delta);
          if (!res.moved) break;
          if (!res.warped && res.stepsMoved < dist) break;

          const nextVehicles = cur.vehicles.map((item, idx) =>
            idx === vi ? { ...item, row: res.newRow, col: res.newCol } : item
          );
          const nextMoves = cur.moves + 1;
          const nextWarps = cur.warpsUsed + (res.warped ? 1 : 0);

          if (res.won) {
            return { solvable: true, minMoves: nextMoves, warpsUsed: nextWarps };
          }

          const key = encode(nextVehicles, getMod(nextMoves));
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({ vehicles: nextVehicles, moves: nextMoves, warpsUsed: nextWarps });
          }

          if (res.warped) break;
        }
      }
    }
  }
  return { solvable: false, minMoves: -1, warpsUsed: 0 };
}

// Seeded PRNG (mulberry32) for deterministic, reproducible level generation
function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function hasOverlap(vehicles) {
  const seen = new Set();
  for (const v of vehicles) {
    for (const c of getVehicleCells(v)) {
      if (c.row < 0 || c.row >= GRID || c.col < 0 || c.col >= GRID) return true;
      const k = `${c.row},${c.col}`;
      if (seen.has(k)) return true;
      seen.add(k);
    }
  }
  return false;
}

function generateCandidate(rng, cfg) {
  const occ = Array.from({ length: GRID }, () => Array(GRID).fill(false));
  const vehicles = [];

  // Place hero on exitRow (col 0..2)
  const heroCol = randInt(rng, 0, cfg.maxHeroCol ?? 2);
  vehicles.push({
    id: 'hero',
    row: EXIT_ROW,
    col: heroCol,
    length: 2,
    orientation: 'H',
    color: 'C.RED',
    modelType: 'sport',
    isHero: true,
  });
  occ[EXIT_ROW][heroCol] = true;
  occ[EXIT_ROW][heroCol + 1] = true;

  // Ensure at least 1-2 vertical blockers in front of hero
  const blockersNeeded = cfg.minBlockers ?? 2;
  let placedBlockers = 0;
  for (let tries = 0; tries < 40 && placedBlockers < blockersNeeded; tries++) {
    const col = randInt(rng, heroCol + 2, GRID - 1);
    const len = rng() < 0.48 ? 3 : 2;
    const minRow = Math.max(0, EXIT_ROW - len + 1);
    const maxRow = Math.min(EXIT_ROW, GRID - len);
    const row = randInt(rng, minRow, maxRow);
    let ok = true;
    for (let i = 0; i < len; i++) {
      if (occ[row + i][col]) ok = false;
    }
    if (ok) {
      for (let i = 0; i < len; i++) occ[row + i][col] = true;
      vehicles.push({
        id: `v${vehicles.length}`,
        row,
        col,
        length: len,
        orientation: 'V',
        color: COLORS[(vehicles.length - 1) % COLORS.length],
        modelType: len === 3 ? 'truck' : 'compact',
      });
      placedBlockers++;
    }
  }

  // Place remaining vehicles
  const targetCount = randInt(rng, cfg.minCars, cfg.maxCars);
  for (let tries = 0; tries < 140 && vehicles.length < targetCount; tries++) {
    const orientation = rng() < 0.5 ? 'H' : 'V';
    const len = rng() < 0.32 ? 3 : 2;
    let row, col;
    if (orientation === 'H') {
      row = randInt(rng, 0, GRID - 1);
      if (row === EXIT_ROW) continue; // Don't place horizontal cars on exitRow
      col = randInt(rng, 0, GRID - len);
    } else {
      row = randInt(rng, 0, GRID - len);
      col = randInt(rng, 0, GRID - 1);
    }
    let ok = true;
    for (let i = 0; i < len; i++) {
      const r = orientation === 'V' ? row + i : row;
      const c = orientation === 'H' ? col + i : col;
      if (occ[r][c]) ok = false;
    }
    if (ok) {
      for (let i = 0; i < len; i++) {
        const r = orientation === 'V' ? row + i : row;
        const c = orientation === 'H' ? col + i : col;
        occ[r][c] = true;
      }
      vehicles.push({
        id: `${orientation === 'H' ? 'h' : 'v'}${vehicles.length}`,
        row,
        col,
        length: len,
        orientation,
        color: COLORS[(vehicles.length - 1) % COLORS.length],
        modelType: len === 3 ? 'truck' : 'compact',
      });
    }
  }

  // Place Portals on empty or edge-friendly cells (never on hero start cells)
  const portals = [];
  const portalUsed = new Set();
  const pickPortalCell = (preferEmpty) => {
    for (let t = 0; t < 40; t++) {
      const r = randInt(rng, 0, GRID - 1);
      const c = randInt(rng, 0, GRID - 1);
      const k = `${r},${c}`;
      if (portalUsed.has(k)) continue;
      if (r === EXIT_ROW && (c === heroCol || c === heroCol + 1)) continue;
      if (preferEmpty && occ[r][c]) continue;
      portalUsed.add(k);
      return { row: r, col: c };
    }
    return null;
  };

  if (cfg.portalPairs >= 1) {
    const p0 = pickPortalCell(true);
    const p1 = pickPortalCell(true);
    if (!p0 || !p1) return null;
    portals.push({ id: 'p0', ...p0, baseChannel: 0 });
    portals.push({ id: 'p1', ...p1, baseChannel: 0 });
  }
  if (cfg.portalPairs >= 2) {
    const p2 = pickPortalCell(true);
    const p3 = pickPortalCell(true);
    if (!p2 || !p3) return null;
    portals.push({ id: 'p2', ...p2, baseChannel: 1 });
    portals.push({ id: 'p3', ...p3, baseChannel: 1 });
  }

  // Place One-Way tiles on empty cells not on portals
  const oneWayTiles = [];
  const dirs = ['R', 'L', 'U', 'D'];
  for (let i = 0; i < (cfg.oneWayCount ?? 0); i++) {
    for (let t = 0; t < 30; t++) {
      const r = randInt(rng, 0, GRID - 1);
      const c = randInt(rng, 0, GRID - 1);
      const k = `${r},${c}`;
      if (portalUsed.has(k)) continue;
      if (occ[r][c]) continue;
      if (oneWayTiles.some((ow) => ow.row === r && ow.col === c)) continue;
      // If on exit row, make sure direction isn't blocking hero's final exit rightwards (or make it 'R')
      const dir = r === EXIT_ROW ? 'R' : dirs[randInt(rng, 0, 3)];
      oneWayTiles.push({ row: r, col: c, dir });
      break;
    }
  }

  return {
    gridSize: GRID,
    exitRow: EXIT_ROW,
    portalSwapInterval: cfg.swapInterval ?? 0,
    portals,
    oneWayTiles,
    vehicles,
  };
}

const CHAPTERS = [
  {
    tier: 1,
    chapterName: 'Valet Basics',
    names: [
      'Valet Warmup',
      'Morning Commute',
      'Compact Squeeze',
      'Double Parked',
      'Service Bay',
      'Tight Turn',
      'Crossroad Jam',
      'Rush Hour Deck',
      'Gridlock Escape',
    ],
    subtitle: 'Drag vehicles along their lane to free the red coupe.',
    specs: [
      { minPar: 3, maxPar: 4, minCars: 5, maxCars: 6, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 4, maxPar: 5, minCars: 5, maxCars: 7, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 5, maxPar: 6, minCars: 6, maxCars: 7, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 5, maxPar: 7, minCars: 6, maxCars: 8, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 6, maxPar: 7, minCars: 7, maxCars: 8, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 7, maxPar: 8, minCars: 7, maxCars: 9, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 8, maxPar: 9, minCars: 8, maxCars: 9, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 9, maxPar: 11, minCars: 8, maxCars: 10, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
      { minPar: 10, maxPar: 13, minCars: 8, maxCars: 10, portalPairs: 0, oneWayCount: 0, swapInterval: 0, maxHeroCol: 1 },
    ],
  },
  {
    tier: 2,
    chapterName: 'Portal Pairs',
    names: [
      'Quantum Shortcut',
      'Cyan Fold',
      'Warp Detour',
      'Pocket Lane',
      'Rift Valet',
      'Dimensional Drop',
      'Slipstream Bay',
      'Wormhole Shuffle',
      'Event Horizon',
    ],
    subtitle: 'Slide vehicles into glowing portals to warp them across the deck.',
    specs: [
      { minPar: 3, maxPar: 4, minCars: 5, maxCars: 6, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 4, maxPar: 5, minCars: 6, maxCars: 7, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 5, maxPar: 6, minCars: 6, maxCars: 8, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 6, maxPar: 7, minCars: 7, maxCars: 8, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 6, maxPar: 8, minCars: 7, maxCars: 9, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 7, maxPar: 9, minCars: 7, maxCars: 9, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 8, maxPar: 10, minCars: 8, maxCars: 10, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 9, maxPar: 11, minCars: 8, maxCars: 10, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 10, maxPar: 13, minCars: 8, maxCars: 10, portalPairs: 1, oneWayCount: 0, swapInterval: 0, requireWarp: true },
    ],
  },
  {
    tier: 3,
    chapterName: 'Twin Channels',
    names: [
      'Twin Channels',
      'Dual Frequency',
      'Cyan & Amber',
      'Cross-Deck Relay',
      'Harmonic Split',
      'Bifurcated Bay',
      'Parallel Parking',
      'Mirror Conduit',
      'Quad Nexus',
    ],
    subtitle: 'Cyan warps to Cyan; Amber warps to Amber. Keep your heading!',
    specs: [
      { minPar: 4, maxPar: 5, minCars: 6, maxCars: 7, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 5, maxPar: 6, minCars: 6, maxCars: 8, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 6, maxPar: 7, minCars: 7, maxCars: 8, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 7, maxPar: 8, minCars: 7, maxCars: 9, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 7, maxPar: 9, minCars: 8, maxCars: 9, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 8, maxPar: 10, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 9, maxPar: 11, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 10, maxPar: 12, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
      { minPar: 11, maxPar: 14, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 0, swapInterval: 0, requireWarp: true },
    ],
  },
  {
    tier: 4,
    chapterName: 'One-Way Traffic',
    names: [
      'One-Way Express',
      'Arrow Corridor',
      'Directed Flow',
      'No Reversing',
      'Tollway Twist',
      'Choke Point',
      'Vector Lock',
      'Traffic Control',
      'Flux Freeway',
    ],
    subtitle: 'Glowing floor arrows only allow cars moving in that direction.',
    specs: [
      { minPar: 5, maxPar: 6, minCars: 6, maxCars: 7, portalPairs: 1, oneWayCount: 2, swapInterval: 0, requireWarp: true },
      { minPar: 5, maxPar: 7, minCars: 6, maxCars: 8, portalPairs: 1, oneWayCount: 2, swapInterval: 0, requireWarp: true },
      { minPar: 6, maxPar: 8, minCars: 7, maxCars: 8, portalPairs: 2, oneWayCount: 2, swapInterval: 0, requireWarp: true },
      { minPar: 7, maxPar: 9, minCars: 7, maxCars: 9, portalPairs: 2, oneWayCount: 2, swapInterval: 0, requireWarp: true },
      { minPar: 8, maxPar: 10, minCars: 7, maxCars: 9, portalPairs: 2, oneWayCount: 3, swapInterval: 0, requireWarp: true },
      { minPar: 8, maxPar: 11, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 3, swapInterval: 0, requireWarp: true },
      { minPar: 9, maxPar: 12, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 3, swapInterval: 0, requireWarp: true },
      { minPar: 10, maxPar: 13, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 3, swapInterval: 0, requireWarp: true },
      { minPar: 11, maxPar: 14, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 4, swapInterval: 0, requireWarp: true },
    ],
  },
  {
    tier: 5,
    chapterName: 'Phase Shift',
    names: [
      'Phase Shift',
      'Three-Step Flip',
      'Cadence Warp',
      'Alternating Deck',
      'Polarity Pulse',
      'Clockwork Rift',
      'Syncopated Bay',
      'Quantum Pendulum',
      'Harmonic Inversion',
    ],
    subtitle: 'Portals swap partners every 3 moves! Time your warps.',
    specs: [
      { minPar: 6, maxPar: 7, minCars: 6, maxCars: 8, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 6, maxPar: 8, minCars: 7, maxCars: 8, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 7, maxPar: 9, minCars: 7, maxCars: 9, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 8, maxPar: 10, minCars: 7, maxCars: 9, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 9, maxPar: 11, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 9, maxPar: 12, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 10, maxPar: 13, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 11, maxPar: 14, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
      { minPar: 12, maxPar: 15, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 0, swapInterval: 3, requireWarp: true },
    ],
  },
  {
    tier: 6,
    chapterName: 'Quantum Master',
    names: [
      'Cross-Flux Deck',
      'Folding Labyrinth',
      'Singularity Lot',
      'Paradox Parkway',
      'Temporal Gridlock',
      'Chrono Valet',
      'Hyper-Fold Garage',
      'Apex Conduit',
      'Grand Quantum Valet',
    ],
    subtitle: 'Master deck: swapping portals, one-way lanes, and tight traffic.',
    specs: [
      { minPar: 8, maxPar: 10, minCars: 7, maxCars: 9, portalPairs: 2, oneWayCount: 2, swapInterval: 3, requireWarp: true },
      { minPar: 9, maxPar: 11, minCars: 8, maxCars: 9, portalPairs: 2, oneWayCount: 2, swapInterval: 3, requireWarp: true },
      { minPar: 9, maxPar: 12, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 2, swapInterval: 3, requireWarp: true },
      { minPar: 10, maxPar: 13, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 3, swapInterval: 3, requireWarp: true },
      { minPar: 11, maxPar: 14, minCars: 8, maxCars: 10, portalPairs: 2, oneWayCount: 3, swapInterval: 3, requireWarp: true },
      { minPar: 11, maxPar: 15, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 3, swapInterval: 3, requireWarp: true },
      { minPar: 12, maxPar: 16, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 3, swapInterval: 3, requireWarp: true },
      { minPar: 13, maxPar: 17, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 4, swapInterval: 3, requireWarp: true },
      { minPar: 14, maxPar: 20, minCars: 9, maxCars: 11, portalPairs: 2, oneWayCount: 4, swapInterval: 3, requireWarp: true },
    ],
  },
];

// Handcrafted iconic Level 1 & Level 2 so opening tutorial flow is crystal clear
const HANDCRAFTED_OVERRIDES = {
  1: {
    gridSize: 6,
    exitRow: 2,
    portalSwapInterval: 0,
    portals: [],
    oneWayTiles: [],
    hint: 'Slide the blue sedan down, shift the pearl truck left, and clear the amber van.',
    vehicles: [
      { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: 'C.RED', modelType: 'sport', isHero: true },
      { id: 'v1', row: 1, col: 2, length: 2, orientation: 'V', color: 'C.COBALT', modelType: 'compact' },
      { id: 'v2', row: 2, col: 4, length: 3, orientation: 'V', color: 'C.AMBER', modelType: 'truck' },
      { id: 'h1', row: 0, col: 0, length: 2, orientation: 'H', color: 'C.MINT', modelType: 'compact' },
      { id: 'h2', row: 5, col: 2, length: 3, orientation: 'H', color: 'C.PEARL', modelType: 'truck' },
    ],
  },
  10: {
    gridSize: 6,
    exitRow: 2,
    portalSwapInterval: 0,
    portals: [
      { id: 'p0', row: 4, col: 3, baseChannel: 0 },
      { id: 'p1', row: 0, col: 0, baseChannel: 0 },
    ],
    oneWayTiles: [],
    hint: 'Slide the tall amber truck down into the cyan portal — it warps to the top-left!',
    vehicles: [
      { id: 'hero', row: 2, col: 1, length: 2, orientation: 'H', color: 'C.RED', modelType: 'sport', isHero: true },
      { id: 'v1', row: 1, col: 3, length: 3, orientation: 'V', color: 'C.AMBER', modelType: 'truck' },
      { id: 'h1', row: 0, col: 2, length: 2, orientation: 'H', color: 'C.COBALT', modelType: 'compact' },
      { id: 'h2', row: 5, col: 2, length: 2, orientation: 'H', color: 'C.VIOLET', modelType: 'compact' },
      { id: 'v2', row: 3, col: 5, length: 2, orientation: 'V', color: 'C.MINT', modelType: 'compact' },
    ],
  },
};

const rng = createRng(20261213);
const generatedLevels = [];
let levelNumber = 1;

for (const chapter of CHAPTERS) {
  for (let i = 0; i < chapter.specs.length; i++) {
    const spec = chapter.specs[i];
    const name = chapter.names[i];
    let chosen = null;

    if (HANDCRAFTED_OVERRIDES[levelNumber]) {
      const hc = HANDCRAFTED_OVERRIDES[levelNumber];
      const sol = solveLevelBFS(hc);
      if (!sol.solvable) {
        throw new Error(`Handcrafted level ${levelNumber} is not solvable!`);
      }
      chosen = { ...hc, par: sol.minMoves };
    } else {
      let bestFallback = null;
      for (let attempt = 0; attempt < 2400; attempt++) {
        const cand = generateCandidate(rng, spec);
        if (!cand || hasOverlap(cand.vehicles)) continue;
        const sol = solveLevelBFS(cand, 22000);
        if (!sol.solvable) continue;

        // If portals are featured, prefer puzzles where portals actually reduce moves or are used in optimal solution
        if (spec.requireWarp && sol.warpsUsed === 0) {
          // Allow fallback only if really tight
          if (!bestFallback && sol.minMoves >= spec.minPar && sol.minMoves <= spec.maxPar) {
            bestFallback = { ...cand, par: sol.minMoves };
          }
          continue;
        }

        if (sol.minMoves >= spec.minPar && sol.minMoves <= spec.maxPar) {
          chosen = { ...cand, par: sol.minMoves };
          break;
        }
      }
      if (!chosen && bestFallback) {
        chosen = bestFallback;
      }
      if (!chosen) {
        // Relax minPar by 1 and retry
        for (let attempt = 0; attempt < 2000; attempt++) {
          const cand = generateCandidate(rng, spec);
          if (!cand || hasOverlap(cand.vehicles)) continue;
          const sol = solveLevelBFS(cand, 28000);
          if (sol.solvable && sol.minMoves >= Math.max(3, spec.minPar - 2)) {
            chosen = { ...cand, par: sol.minMoves };
            break;
          }
        }
      }
    }

    if (!chosen) {
      throw new Error(`Failed to generate level ${levelNumber} (${name})`);
    }

    generatedLevels.push({
      id: `lvl_${levelNumber}`,
      number: levelNumber,
      chapter: chapter.tier,
      chapterName: chapter.chapterName,
      name,
      subtitle: chapter.subtitle,
      gridSize: chosen.gridSize,
      exitRow: chosen.exitRow,
      par: chosen.par,
      portalSwapInterval: chosen.portalSwapInterval,
      portals: chosen.portals,
      oneWayTiles: chosen.oneWayTiles,
      hint: chosen.hint,
      vehicles: chosen.vehicles,
    });
    console.log(
      `Level ${String(levelNumber).padStart(2, '0')} [T${chapter.tier} ${chapter.chapterName}] ${name.padEnd(20)} -> par=${chosen.par}, cars=${chosen.vehicles.length}, portals=${chosen.portals.length}, 1way=${chosen.oneWayTiles.length}, swap=${chosen.portalSwapInterval}`
    );
    levelNumber++;
  }
}

// Format src/levels.ts
function formatLevel(l) {
  const portalsStr =
    l.portals.length === 0
      ? '[]'
      : '[\n' +
        l.portals
          .map((p) => `      { id: '${p.id}', row: ${p.row}, col: ${p.col}, baseChannel: ${p.baseChannel} },`)
          .join('\n') +
        '\n    ]';
  const owStr =
    l.oneWayTiles.length === 0
      ? '[]'
      : '[\n' +
        l.oneWayTiles
          .map((o) => `      { row: ${o.row}, col: ${o.col}, dir: '${o.dir}' },`)
          .join('\n') +
        '\n    ]';
  const vehiclesStr =
    '[\n' +
    l.vehicles
      .map(
        (v) =>
          `      { id: '${v.id}', row: ${v.row}, col: ${v.col}, length: ${v.length}, orientation: '${v.orientation}', color: ${v.color}, modelType: '${v.modelType}'${v.isHero ? ', isHero: true' : ''} },`
      )
      .join('\n') +
    '\n    ]';

  return `  {
    id: '${l.id}',
    number: ${l.number},
    chapter: ${l.chapter},
    chapterName: '${l.chapterName}',
    name: '${l.name.replace(/'/g, "\\'")}',
    subtitle: '${l.subtitle.replace(/'/g, "\\'")}',
    gridSize: ${l.gridSize},
    exitRow: ${l.exitRow},
    par: ${l.par},
    portalSwapInterval: ${l.portalSwapInterval},
    portals: ${portalsStr},
    oneWayTiles: ${owStr},${l.hint ? `\n    hint: '${l.hint.replace(/'/g, "\\'")}',` : ''}
    vehicles: ${vehiclesStr},
  }`;
}

const tsOutput = `import { LevelDef } from './types';

// Glossy automotive clearcoat color palette
export const CAR_PALETTE = {
  RED: '#e82436',      // Hero red sports coupe
  COBALT: '#2575fc',   // Bright royal blue
  MINT: '#14c990',     // Emerald mint
  AMBER: '#f5a623',    // Warm taxi/van amber
  VIOLET: '#8b5cf6',   // Electric violet
  CORAL: '#ff6b4a',    // Tangerine coral
  PEARL: '#e2e8f0',    // Glossy pearl white
  TEAL: '#06b6d4',     // Sleek cyan-teal
  LIME: '#84cc16',     // Fresh lime
  SLATE: '#64748b',    // Metallic graphite
} as const;

const C = CAR_PALETTE;

export interface ChapterInfo {
  tier: number;
  name: string;
  range: string;
}

export const CAMPAIGN_CHAPTERS: ChapterInfo[] = [
  { tier: 1, name: 'Valet Basics', range: '1–9' },
  { tier: 2, name: 'Portal Pairs', range: '10–18' },
  { tier: 3, name: 'Twin Channels', range: '19–27' },
  { tier: 4, name: 'One-Way Traffic', range: '28–36' },
  { tier: 5, name: 'Phase Shift', range: '37–45' },
  { tier: 6, name: 'Quantum Master', range: '46–54' },
];

export const CAMPAIGN_LEVELS: LevelDef[] = [
${generatedLevels.map(formatLevel).join(',\n')}
];

export const DAILY_LEVELS: LevelDef[] = [
  {
    id: 'daily_1',
    number: 1,
    name: 'Daily I: Portal Express',
    subtitle: 'Daily Set (1 of 3) — Minimize total moves!',
    gridSize: 6,
    exitRow: 2,
    par: 4,
    portalSwapInterval: 0,
    portals: [
      { id: 'p0', row: 4, col: 3, baseChannel: 0 },
      { id: 'p1', row: 0, col: 0, baseChannel: 0 },
    ],
    oneWayTiles: [],
    vehicles: [
      { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: C.RED, modelType: 'sport', isHero: true },
      { id: 'v1', row: 1, col: 3, length: 3, orientation: 'V', color: C.COBALT, modelType: 'truck' },
      { id: 'v2', row: 2, col: 5, length: 2, orientation: 'V', color: C.MINT, modelType: 'compact' },
      { id: 'h1', row: 4, col: 4, length: 2, orientation: 'H', color: C.AMBER, modelType: 'compact' },
      { id: 'h2', row: 0, col: 2, length: 2, orientation: 'H', color: C.VIOLET, modelType: 'compact' },
    ],
  },
  {
    id: 'daily_2',
    number: 2,
    name: 'Daily II: One-Way Fold',
    subtitle: 'Daily Set (2 of 3) — Respect the floor arrows.',
    gridSize: 6,
    exitRow: 2,
    par: 5,
    portalSwapInterval: 0,
    portals: [
      { id: 'p0', row: 5, col: 2, baseChannel: 0 },
      { id: 'p1', row: 0, col: 5, baseChannel: 0 },
    ],
    oneWayTiles: [
      { row: 1, col: 2, dir: 'D' },
      { row: 2, col: 4, dir: 'R' },
    ],
    vehicles: [
      { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: C.RED, modelType: 'sport', isHero: true },
      { id: 'v1', row: 2, col: 2, length: 2, orientation: 'V', color: C.AMBER, modelType: 'compact' },
      { id: 'v2', row: 1, col: 4, length: 3, orientation: 'V', color: C.TEAL, modelType: 'truck' },
      { id: 'h1', row: 4, col: 1, length: 3, orientation: 'H', color: C.PEARL, modelType: 'truck' },
      { id: 'h2', row: 0, col: 1, length: 2, orientation: 'H', color: C.CORAL, modelType: 'compact' },
    ],
  },
  {
    id: 'daily_3',
    number: 3,
    name: 'Daily III: Quantum Finale',
    subtitle: 'Daily Set (3 of 3) — Portals swap every 3 moves!',
    gridSize: 6,
    exitRow: 2,
    par: 7,
    portalSwapInterval: 3,
    portals: [
      { id: 'p0', row: 5, col: 3, baseChannel: 0 },
      { id: 'p1', row: 0, col: 0, baseChannel: 0 },
      { id: 'p2', row: 5, col: 5, baseChannel: 1 },
      { id: 'p3', row: 0, col: 1, baseChannel: 1 },
    ],
    oneWayTiles: [
      { row: 1, col: 3, dir: 'D' },
    ],
    vehicles: [
      { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: C.RED, modelType: 'sport', isHero: true },
      { id: 'v1', row: 2, col: 3, length: 2, orientation: 'V', color: C.COBALT, modelType: 'compact' },
      { id: 'v2', row: 1, col: 5, length: 3, orientation: 'V', color: C.AMBER, modelType: 'truck' },
      { id: 'h1', row: 4, col: 2, length: 2, orientation: 'H', color: C.VIOLET, modelType: 'compact' },
      { id: 'h2', row: 0, col: 2, length: 2, orientation: 'H', color: C.MINT, modelType: 'compact' },
      { id: 'v3', row: 0, col: 0, length: 2, orientation: 'V', color: C.SLATE, modelType: 'compact' },
      { id: 'h3', row: 4, col: 4, length: 2, orientation: 'H', color: C.CORAL, modelType: 'compact' },
    ],
  },
];
`;

fs.writeFileSync('/workspace/src/levels.ts', tsOutput, 'utf8');
console.log(`Successfully generated and verified ${generatedLevels.length} campaign levels into src/levels.ts!`);
