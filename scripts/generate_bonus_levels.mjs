// Generates and 100% BFS-verifies 10 Bonus Campaign Puzzles (Levels 55-64)
// featuring complex portal gravity shifts (multi-warp optimal solutions),
// portal swaps, one-way tiles, moving oil slicks, locked security gates, and hazard cones.
// Uses the exact simulation rules from src/puzzleLogic.ts.
// Run with: node scripts/generate_bonus_levels.mjs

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
    if (tile.row === row && tile.col === col) return tile.dir === moveDir;
  }
  return true;
}

function getOilSlickPos(slick, moves) {
  const len = slick.path.length;
  if (len === 0) return { row: 0, col: 0 };
  if (len === 1) return slick.path[0];
  const interval = Math.max(1, slick.moveInterval ?? 2);
  const cycleLen = (len - 1) * 2;
  const step = Math.floor(Math.max(0, moves) / interval) % cycleLen;
  const idx = step < len ? step : cycleLen - step;
  return slick.path[idx];
}

function findOilSlickAt(level, moves, row, col) {
  const slicks = level.oilSlicks;
  if (!slicks || slicks.length === 0) return null;
  for (const slick of slicks) {
    const pos = getOilSlickPos(slick, moves);
    if (pos.row === row && pos.col === col) return slick;
  }
  return null;
}

function isSecurityGateLocked(gate, vehicles, moves) {
  for (const v of vehicles) {
    for (const c of getVehicleCells(v)) {
      if (c.row === gate.row && c.col === gate.col) return false;
    }
  }
  if (gate.switchPos) {
    for (const v of vehicles) {
      for (const c of getVehicleCells(v)) {
        if (c.row === gate.switchPos.row && c.col === gate.switchPos.col) return false;
      }
    }
  }
  const interval = gate.toggleInterval ?? 0;
  if (interval > 0) {
    const toggled = Math.floor(Math.max(0, moves) / interval) % 2 === 1;
    return gate.startsLocked ? !toggled : toggled;
  }
  return gate.startsLocked;
}

function isBlockedBySecurityGate(level, vehicles, moves, row, col) {
  const gates = level.securityGates;
  if (!gates || gates.length === 0) return false;
  for (const gate of gates) {
    if (gate.row === row && gate.col === col) {
      if (isSecurityGateLocked(gate, vehicles, moves)) return true;
    }
  }
  return false;
}

function findActiveConeAt(level, hazardState, row, col, alreadyKnocked) {
  const cones = level.hazardCones;
  if (!cones || cones.length === 0) return null;
  for (const cone of cones) {
    if (
      cone.row === row &&
      cone.col === col &&
      hazardState.moves >= (cone.spawnOnMove ?? 0) &&
      !hazardState.clearedConeIds.includes(cone.id) &&
      !alreadyKnocked.has(cone.id)
    ) {
      return cone;
    }
  }
  return null;
}

function checkHeroWin(level, v, row, col) {
  return v.isHero && v.orientation === 'H' && row === level.exitRow && col + v.length === level.gridSize;
}

function evaluateVehicleSlide(level, vehicles, swapPhase, vehicleId, deltaSteps, hazardState) {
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
  let slippedOnOil = false;
  let passedOilSlick = false;
  const knockedConeSet = new Set();

  const tryStepOne = () => {
    const leadRow = v.orientation === 'V' ? (stepDir > 0 ? curRow + v.length : curRow - 1) : curRow;
    const leadCol = v.orientation === 'H' ? (stepDir > 0 ? curCol + v.length : curCol - 1) : curCol;

    if (leadRow < 0 || leadRow >= gridSize || leadCol < 0 || leadCol >= gridSize) return { stepped: false };
    if (!isOneWayAllowed(level.oneWayTiles, leadRow, leadCol, moveDir)) return { stepped: false };
    if (isBlockedBySecurityGate(level, vehicles, hazardState.moves, leadRow, leadCol)) return { stepped: false };
    if (occ[leadRow][leadCol] !== null) return { stepped: false };

    const cone = findActiveConeAt(level, hazardState, leadRow, leadCol, knockedConeSet);
    if (cone) {
      if (cone.destructible === false) return { stepped: false };
      knockedConeSet.add(cone.id);
      if (v.orientation === 'H') curCol += stepDir;
      else curRow += stepDir;
      stepsMoved++;
      return { stepped: true, hitConeStop: true };
    }

    if (level.oilSlicks && level.oilSlicks.length > 0) {
      if (findOilSlickAt(level, hazardState.moves, leadRow, leadCol)) {
        passedOilSlick = true;
      }
    }

    const portalLink = findPortalLinkAt(level.portals, swapPhase, leadRow, leadCol);
    if (portalLink) {
      const out = portalLink.partner;
      let exitRow = out.row;
      let exitCol = out.col;
      if (v.orientation === 'H') exitCol = stepDir > 0 ? out.col : out.col - (v.length - 1);
      else exitRow = stepDir > 0 ? out.row : out.row - (v.length - 1);

      let canExit = true;
      for (let i = 0; i < v.length; i++) {
        const cr = v.orientation === 'V' ? exitRow + i : exitRow;
        const cc = v.orientation === 'H' ? exitCol + i : exitCol;
        if (cr < 0 || cr >= gridSize || cc < 0 || cc >= gridSize) { canExit = false; break; }
        if (occ[cr][cc] !== null) { canExit = false; break; }
        if (!isOneWayAllowed(level.oneWayTiles, cr, cc, moveDir)) { canExit = false; break; }
        if (isBlockedBySecurityGate(level, vehicles, hazardState.moves, cr, cc)) { canExit = false; break; }
      }

      if (canExit) {
        for (let i = 0; i < v.length; i++) {
          const cr = v.orientation === 'V' ? exitRow + i : exitRow;
          const cc = v.orientation === 'H' ? exitCol + i : exitCol;
          const exitCone = findActiveConeAt(level, hazardState, cr, cc, knockedConeSet);
          if (exitCone && exitCone.destructible !== false) knockedConeSet.add(exitCone.id);
        }
        const won = checkHeroWin(level, v, exitRow, exitCol);
        return {
          stepped: true,
          warpedResult: {
            moved: true,
            newRow: exitRow,
            newCol: exitCol,
            stepsMoved: stepsMoved + 1,
            warped: true,
            passedOilSlick,
            knockedConeIds: knockedConeSet.size > 0 ? Array.from(knockedConeSet) : undefined,
            won,
          },
        };
      }
      return { stepped: false };
    }

    if (v.orientation === 'H') curCol += stepDir;
    else curRow += stepDir;
    stepsMoved++;
    return { stepped: true };
  };

  let hitConeStop = false;
  for (let s = 0; s < maxAbs; s++) {
    const stepRes = tryStepOne();
    if (stepRes.warpedResult) return stepRes.warpedResult;
    if (!stepRes.stepped) break;
    if (stepRes.hitConeStop) { hitConeStop = true; break; }
  }

  if (stepsMoved > 0 && !hitConeStop && level.oilSlicks && level.oilSlicks.length > 0) {
    const frontRow = v.orientation === 'V' ? (stepDir > 0 ? curRow + v.length - 1 : curRow) : curRow;
    const frontCol = v.orientation === 'H' ? (stepDir > 0 ? curCol + v.length - 1 : curCol) : curCol;
    const slick = findOilSlickAt(level, hazardState.moves, frontRow, frontCol);
    if (slick) {
      slippedOnOil = true;
      passedOilSlick = true;
      const extraRes = tryStepOne();
      if (extraRes.warpedResult) {
        extraRes.warpedResult.slippedOnOil = true;
        extraRes.warpedResult.passedOilSlick = true;
        return extraRes.warpedResult;
      }
    }
  }

  const moved = curRow !== v.row || curCol !== v.col;
  const won = moved ? checkHeroWin(level, v, curRow, curCol) : false;
  return {
    moved,
    newRow: curRow,
    newCol: curCol,
    stepsMoved,
    warped: false,
    slippedOnOil,
    passedOilSlick,
    knockedConeIds: knockedConeSet.size > 0 ? Array.from(knockedConeSet) : undefined,
    won,
  };
}

function gcd(a, b) {
  let x = Math.abs(a), y = Math.abs(b);
  while (y !== 0) { const t = y; y = x % y; x = t; }
  return x || 1;
}
function lcm(a, b) {
  if (a === 0 || b === 0) return Math.max(a, b, 1);
  return Math.floor((a * b) / gcd(a, b));
}

function solveLevelBFS(level, maxStates = 55000) {
  const initialVehicles = level.vehicles.map((v) => ({ ...v, isHero: Boolean(v.isHero) }));
  const swapInterval = level.portalSwapInterval;
  const getPhase = (m) => (swapInterval > 0 ? Math.floor(m / swapInterval) % 2 : 0);

  let cyclePeriod = swapInterval > 0 ? swapInterval * 2 : 1;
  if (level.oilSlicks) {
    for (const s of level.oilSlicks) {
      if (s.path.length > 1) {
        cyclePeriod = lcm(cyclePeriod, Math.max(1, s.moveInterval ?? 2) * (s.path.length - 1) * 2);
      }
    }
  }
  if (level.securityGates) {
    for (const g of level.securityGates) {
      if (g.toggleInterval && g.toggleInterval > 0) {
        cyclePeriod = lcm(cyclePeriod, g.toggleInterval * 2);
      }
    }
  }
  let maxConeSpawn = 0;
  if (level.hazardCones) {
    for (const c of level.hazardCones) maxConeSpawn = Math.max(maxConeSpawn, c.spawnOnMove ?? 0);
  }

  const encode = (vs, moves, cleared) => {
    const phaseKey = moves < maxConeSpawn ? `m${moves}` : `p${moves % cyclePeriod}`;
    let s = `${phaseKey}|${cleared.join(',')}|`;
    for (let i = 0; i < vs.length; i++) s += `${vs[i].row},${vs[i].col};`;
    return s;
  };

  const visited = new Set();
  const queue = [{ vehicles: initialVehicles, moves: 0, clearedConeIds: [], warpsUsed: 0, oilUsed: 0 }];
  visited.add(encode(initialVehicles, 0, []));

  let head = 0;
  while (head < queue.length && visited.size < maxStates) {
    const cur = queue[head++];
    const phase = getPhase(cur.moves);
    const hzState = { moves: cur.moves, clearedConeIds: cur.clearedConeIds };

    for (let vi = 0; vi < cur.vehicles.length; vi++) {
      const v = cur.vehicles[vi];
      for (const dir of [1, -1]) {
        for (let dist = 1; dist <= level.gridSize; dist++) {
          const delta = dir * dist;
          const res = evaluateVehicleSlide(level, cur.vehicles, phase, v.id, delta, hzState);
          if (!res.moved) break;
          if (!res.warped && !res.slippedOnOil && res.stepsMoved < dist) break;

          const nextVehicles = cur.vehicles.map((item, idx) =>
            idx === vi ? { ...item, row: res.newRow, col: res.newCol } : item
          );
          const nextMoves = cur.moves + 1;
          const nextCleared =
            res.knockedConeIds && res.knockedConeIds.length > 0
              ? Array.from(new Set([...cur.clearedConeIds, ...res.knockedConeIds])).sort()
              : cur.clearedConeIds;
          const nextWarps = cur.warpsUsed + (res.warped ? 1 : 0);
          const nextOil = cur.oilUsed + (res.slippedOnOil || res.passedOilSlick ? 1 : 0);

          if (res.won) {
            return { solvable: true, minMoves: nextMoves, warpsUsed: nextWarps, oilUsed: nextOil };
          }

          const key = encode(nextVehicles, nextMoves, nextCleared);
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({
              vehicles: nextVehicles,
              moves: nextMoves,
              clearedConeIds: nextCleared,
              warpsUsed: nextWarps,
              oilUsed: nextOil,
            });
          }

          if (res.warped || (res.knockedConeIds && res.knockedConeIds.length > 0)) break;
        }
      }
    }
  }
  return { solvable: false, minMoves: -1, warpsUsed: 0, oilUsed: 0 };
}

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

function generateBonusCandidate(rng, spec, levelNum) {
  const occ = Array.from({ length: GRID }, () => Array(GRID).fill(false));
  const vehicles = [];

  const heroCol = randInt(rng, 0, 1);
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

  // Place 2 vertical blockers in front of hero
  let placedBlockers = 0;
  for (let tries = 0; tries < 50 && placedBlockers < 2; tries++) {
    const col = randInt(rng, heroCol + 2, GRID - 1);
    const len = rng() < 0.45 ? 3 : 2;
    const minRow = Math.max(0, EXIT_ROW - len + 1);
    const maxRow = Math.min(EXIT_ROW, GRID - len);
    const row = randInt(rng, minRow, maxRow);
    let ok = true;
    for (let i = 0; i < len; i++) if (occ[row + i][col]) ok = false;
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

  const targetCars = randInt(rng, spec.minCars, spec.maxCars);
  for (let tries = 0; tries < 140 && vehicles.length < targetCars; tries++) {
    const orientation = rng() < 0.5 ? 'H' : 'V';
    const len = rng() < 0.3 ? 3 : 2;
    let row, col;
    if (orientation === 'H') {
      row = randInt(rng, 0, GRID - 1);
      if (row === EXIT_ROW) continue;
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

  // Track used special cells
  const specialUsed = new Set();
  const markSpecial = (r, c) => specialUsed.add(`${r},${c}`);
  const isFreeEmpty = (r, c) =>
    r >= 0 && r < GRID && c >= 0 && c < GRID && !occ[r][c] && !specialUsed.has(`${r},${c}`);

  const pickEmpty = () => {
    const cands = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (isFreeEmpty(r, c)) cands.push({ row: r, col: c });
      }
    }
    if (cands.length === 0) return null;
    return cands[randInt(rng, 0, cands.length - 1)];
  };

  // Portals (always 4 pads = 2 pairs for rich portal gravity shifts & swaps)
  const portals = [];
  for (let p = 0; p < 4; p++) {
    const cell = pickEmpty();
    if (!cell) return null;
    markSpecial(cell.row, cell.col);
    portals.push({ id: `p${p}`, row: cell.row, col: cell.col, baseChannel: p < 2 ? 0 : 1 });
  }

  // One-way tiles
  const oneWayTiles = [];
  const dirs = ['R', 'L', 'U', 'D'];
  for (let i = 0; i < spec.oneWayCount; i++) {
    const cell = pickEmpty();
    if (!cell) break;
    markSpecial(cell.row, cell.col);
    const dir = cell.row === EXIT_ROW ? 'R' : dirs[randInt(rng, 0, 3)];
    oneWayTiles.push({ row: cell.row, col: cell.col, dir });
  }

  // Moving Oil Slicks (1 or 2 patrolling slicks with 2-3 cell paths)
  const oilSlicks = [];
  const adjDirs = [
    { row: 0, col: 1 },
    { row: 1, col: 0 },
    { row: 0, col: -1 },
    { row: -1, col: 0 },
  ];
  for (let oi = 0; oi < spec.oilCount; oi++) {
    const start = pickEmpty();
    if (!start) break;
    markSpecial(start.row, start.col);
    const path = [start];
    let cur = start;
    for (let step = 0; step < spec.oilPathLen - 1; step++) {
      const nexts = adjDirs
        .map((d) => ({ row: cur.row + d.row, col: cur.col + d.col }))
        .filter((p) => isFreeEmpty(p.row, p.col));
      if (nexts.length === 0) break;
      const nxt = nexts[randInt(rng, 0, nexts.length - 1)];
      markSpecial(nxt.row, nxt.col);
      path.push(nxt);
      cur = nxt;
    }
    oilSlicks.push({
      id: `oil_${levelNum}_${oi}`,
      path,
      moveInterval: spec.oilInterval,
    });
  }

  // Security Gates (timed and/or pressure-plate switched)
  const securityGates = [];
  for (let gi = 0; gi < spec.gateCount; gi++) {
    const cands = [];
    for (let r = 0; r < GRID; r++) {
      for (let c = 0; c < GRID; c++) {
        if (isFreeEmpty(r, c) && !(r === EXIT_ROW && c === GRID - 1)) {
          cands.push({ row: r, col: c });
        }
      }
    }
    if (cands.length === 0) break;
    const gPos = cands[randInt(rng, 0, cands.length - 1)];
    markSpecial(gPos.row, gPos.col);
    let switchPos;
    if (spec.useSwitch && gi === 0) {
      const swCands = [];
      for (let r = 0; r < GRID; r++) {
        for (let c = 0; c < GRID; c++) {
          if (isFreeEmpty(r, c) && Math.abs(r - gPos.row) + Math.abs(c - gPos.col) >= 2) {
            swCands.push({ row: r, col: c });
          }
        }
      }
      if (swCands.length > 0) {
        switchPos = swCands[randInt(rng, 0, swCands.length - 1)];
        markSpecial(switchPos.row, switchPos.col);
      }
    }
    securityGates.push({
      id: `gate_${levelNum}_${gi}`,
      row: gPos.row,
      col: gPos.col,
      orientation: gPos.row === EXIT_ROW ? 'V' : 'H',
      startsLocked: true,
      toggleInterval: spec.gateInterval,
      ...(switchPos ? { switchPos } : {}),
    });
  }

  // Hazard Cones (immediate + delayed spawns)
  const hazardCones = [];
  for (let ci = 0; ci < spec.coneCount; ci++) {
    const cPos = pickEmpty();
    if (!cPos) break;
    markSpecial(cPos.row, cPos.col);
    hazardCones.push({
      id: `cone_${levelNum}_${ci}`,
      row: cPos.row,
      col: cPos.col,
      spawnOnMove: ci === 1 ? 2 : spec.coneSpawn,
      destructible: true,
    });
  }

  return {
    gridSize: GRID,
    exitRow: EXIT_ROW,
    portalSwapInterval: spec.swapInterval,
    portals,
    oneWayTiles,
    oilSlicks,
    securityGates,
    hazardCones,
    vehicles,
  };
}

const BONUS_SPECS = [
  {
    number: 55,
    name: 'Gravity Hydroplane',
    subtitle: 'Bonus Deck: Patrol oil slicks & 90° portal gravity shifts.',
    minPar: 8, maxPar: 11, minCars: 7, maxCars: 8,
    oneWayCount: 1, swapInterval: 3, oilCount: 2, oilPathLen: 2, oilInterval: 2,
    gateCount: 1, gateInterval: 2, useSwitch: false, coneCount: 1, coneSpawn: 0, minWarps: 1,
  },
  {
    number: 56,
    name: 'Slick Vortex',
    subtitle: 'Bonus Deck: Hydroplane across patrolling slicks into twin portals.',
    minPar: 8, maxPar: 12, minCars: 7, maxCars: 9,
    oneWayCount: 2, swapInterval: 3, oilCount: 2, oilPathLen: 3, oilInterval: 1,
    gateCount: 1, gateInterval: 3, useSwitch: true, coneCount: 1, coneSpawn: 0, minWarps: 1,
  },
  {
    number: 57,
    name: 'Torque Labyrinth',
    subtitle: 'Bonus Deck: Pressure-plate gates & swapping quantum conduits.',
    minPar: 9, maxPar: 13, minCars: 7, maxCars: 9,
    oneWayCount: 2, swapInterval: 3, oilCount: 1, oilPathLen: 3, oilInterval: 2,
    gateCount: 2, gateInterval: 2, useSwitch: true, coneCount: 1, coneSpawn: 2, minWarps: 1,
  },
  {
    number: 58,
    name: 'Midnight Skid',
    subtitle: 'Bonus Deck: Fast-shifting oil slicks & timed security barriers.',
    minPar: 9, maxPar: 13, minCars: 8, maxCars: 9,
    oneWayCount: 2, swapInterval: 3, oilCount: 2, oilPathLen: 3, oilInterval: 1,
    gateCount: 1, gateInterval: 2, useSwitch: false, coneCount: 2, coneSpawn: 0, minWarps: 1,
  },
  {
    number: 59,
    name: 'Gyroscopic Valet',
    subtitle: 'Bonus Deck: Chain portal warps to rotate gravity around locked lanes.',
    minPar: 10, maxPar: 14, minCars: 8, maxCars: 10,
    oneWayCount: 2, swapInterval: 3, oilCount: 2, oilPathLen: 2, oilInterval: 1,
    gateCount: 1, gateInterval: 2, useSwitch: true, coneCount: 2, coneSpawn: 0, minWarps: 2,
  },
  {
    number: 60,
    name: 'Pendulum Gridlock',
    subtitle: 'Bonus Deck: Synchronize 2-move portal swaps with security gates.',
    minPar: 10, maxPar: 14, minCars: 8, maxCars: 10,
    oneWayCount: 3, swapInterval: 2, oilCount: 1, oilPathLen: 3, oilInterval: 2,
    gateCount: 2, gateInterval: 2, useSwitch: true, coneCount: 2, coneSpawn: 0, minWarps: 1,
  },
  {
    number: 61,
    name: 'Neon Drift Deck',
    subtitle: 'Bonus Deck: Double patrolling oil slicks & delayed hazard cones.',
    minPar: 11, maxPar: 15, minCars: 8, maxCars: 10,
    oneWayCount: 3, swapInterval: 3, oilCount: 2, oilPathLen: 3, oilInterval: 1,
    gateCount: 1, gateInterval: 2, useSwitch: false, coneCount: 2, coneSpawn: 2, minWarps: 1,
  },
  {
    number: 62,
    name: 'Quantum Gatekeeper',
    subtitle: 'Bonus Deck: Dual security barriers & phase-shifting warp pads.',
    minPar: 11, maxPar: 16, minCars: 8, maxCars: 10,
    oneWayCount: 3, swapInterval: 3, oilCount: 2, oilPathLen: 2, oilInterval: 1,
    gateCount: 2, gateInterval: 3, useSwitch: true, coneCount: 2, coneSpawn: 0, minWarps: 1,
  },
  {
    number: 63,
    name: 'Centrifuge Overdrive',
    subtitle: 'Bonus Deck: Full hazard Gauntlet with rapid portal inversions.',
    minPar: 12, maxPar: 16, minCars: 8, maxCars: 10,
    oneWayCount: 3, swapInterval: 2, oilCount: 2, oilPathLen: 3, oilInterval: 1,
    gateCount: 2, gateInterval: 2, useSwitch: true, coneCount: 2, coneSpawn: 0, minWarps: 2,
  },
  {
    number: 64,
    name: 'Singularity Finale',
    subtitle: 'Final Bonus Deck: Master gravity shifts, moving slicks, gates & cones!',
    minPar: 13, maxPar: 18, minCars: 9, maxCars: 10,
    oneWayCount: 3, swapInterval: 3, oilCount: 2, oilPathLen: 3, oilInterval: 1,
    gateCount: 2, gateInterval: 2, useSwitch: true, coneCount: 2, coneSpawn: 0, minWarps: 2,
  },
];

const rng = createRng(20261217);
const bonusLevels = [];

for (const spec of BONUS_SPECS) {
  let chosen = null;
  let fallback = null;
  for (let attempt = 0; attempt < 3500; attempt++) {
    const cand = generateBonusCandidate(rng, spec, spec.number);
    if (!cand) continue;
    const sol = solveLevelBFS(cand, 28000);
    if (!sol.solvable) continue;

    if (sol.minMoves >= spec.minPar && sol.minMoves <= spec.maxPar && sol.warpsUsed >= spec.minWarps) {
      chosen = { ...cand, par: sol.minMoves, warpsUsed: sol.warpsUsed, oilUsed: sol.oilUsed };
      break;
    }
    if (!fallback && sol.minMoves >= spec.minPar - 1 && sol.minMoves <= spec.maxPar + 1 && sol.warpsUsed >= 1) {
      fallback = { ...cand, par: sol.minMoves, warpsUsed: sol.warpsUsed, oilUsed: sol.oilUsed };
    }
  }
  if (!chosen) chosen = fallback;
  if (!chosen) throw new Error(`Failed to generate Bonus Level ${spec.number}`);

  // Final full-depth BFS verification to guarantee 100% exact optimal par!
  const verify = solveLevelBFS(chosen, 90000);
  if (!verify.solvable) throw new Error(`Verification failed on Bonus Level ${spec.number}`);
  chosen.par = verify.minMoves;

  bonusLevels.push({
    id: `lvl_${spec.number}`,
    number: spec.number,
    chapter: 7,
    chapterName: 'Bonus Pack',
    name: spec.name,
    subtitle: spec.subtitle,
    gridSize: chosen.gridSize,
    exitRow: chosen.exitRow,
    par: chosen.par,
    portalSwapInterval: chosen.portalSwapInterval,
    portals: chosen.portals,
    oneWayTiles: chosen.oneWayTiles,
    oilSlicks: chosen.oilSlicks,
    securityGates: chosen.securityGates,
    hazardCones: chosen.hazardCones,
    vehicles: chosen.vehicles,
  });

  console.error(
    `Bonus #${spec.number} ${spec.name.padEnd(22)} -> par=${chosen.par} warps=${verify.warpsUsed} oil=${verify.oilUsed} cars=${chosen.vehicles.length} slicks=${chosen.oilSlicks.length} gates=${chosen.securityGates.length} cones=${chosen.hazardCones.length}`
  );
}

// Output TypeScript code for bonusLevels
function formatBonusLevel(l) {
  const portalsStr =
    '[\n' +
    l.portals.map((p) => `      { id: '${p.id}', row: ${p.row}, col: ${p.col}, baseChannel: ${p.baseChannel} },`).join('\n') +
    '\n    ]';
  const owStr =
    l.oneWayTiles.length === 0
      ? '[]'
      : '[\n' +
        l.oneWayTiles.map((o) => `      { row: ${o.row}, col: ${o.col}, dir: '${o.dir}' },`).join('\n') +
        '\n    ]';
  const oilStr =
    '[\n' +
    l.oilSlicks
      .map(
        (s) =>
          `      { id: '${s.id}', path: [${s.path.map((p) => `{ row: ${p.row}, col: ${p.col} }`).join(', ')}], moveInterval: ${s.moveInterval} },`
      )
      .join('\n') +
    '\n    ]';
  const gateStr =
    '[\n' +
    l.securityGates
      .map(
        (g) =>
          `      { id: '${g.id}', row: ${g.row}, col: ${g.col}, orientation: '${g.orientation}', startsLocked: ${g.startsLocked}, toggleInterval: ${g.toggleInterval}${g.switchPos ? `, switchPos: { row: ${g.switchPos.row}, col: ${g.switchPos.col} }` : ''} },`
      )
      .join('\n') +
    '\n    ]';
  const coneStr =
    '[\n' +
    l.hazardCones
      .map(
        (c) =>
          `      { id: '${c.id}', row: ${c.row}, col: ${c.col}, spawnOnMove: ${c.spawnOnMove}, destructible: ${c.destructible} },`
      )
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
    oneWayTiles: ${owStr},
    oilSlicks: ${oilStr},
    securityGates: ${gateStr},
    hazardCones: ${coneStr},
    vehicles: ${vehiclesStr},
  }`;
}

console.log(bonusLevels.map(formatBonusLevel).join(',\n'));
