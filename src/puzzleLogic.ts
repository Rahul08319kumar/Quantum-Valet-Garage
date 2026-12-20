import {
  Direction,
  GridPos,
  HazardConeDef,
  HazardRuntimeState,
  LevelDef,
  MoveResult,
  OilSlickDef,
  OneWayTile,
  PortalPad,
  SecurityGateDef,
  VehicleState,
} from './types';

export interface PortalLinkInfo {
  pad: PortalPad;
  partner: PortalPad;
  activeChannel: 0 | 1;
}

const DEFAULT_HAZARD_STATE: HazardRuntimeState = {
  moves: 0,
  clearedConeIds: [],
};

/**
 * Computes active portal pairings for a given swapPhase (0 or 1).
 * - If 2 pads: pad[0] <-> pad[1], channel 0.
 * - If 4 pads:
 *   Phase 0: pad[0] <-> pad[1] (channel 0), pad[2] <-> pad[3] (channel 1)
 *   Phase 1: pad[0] <-> pad[3] (channel 0), pad[2] <-> pad[1] (channel 1)
 */
export function getActivePortalLinks(portals: PortalPad[], swapPhase: 0 | 1): PortalLinkInfo[] {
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
  // Swapped! p1 and p3 exchange channels & partners
  return [
    { pad: p0, partner: p3, activeChannel: 0 },
    { pad: p3, partner: p0, activeChannel: 0 },
    { pad: p2, partner: p1, activeChannel: 1 },
    { pad: p1, partner: p2, activeChannel: 1 },
  ];
}

export function findPortalLinkAt(
  portals: PortalPad[],
  swapPhase: 0 | 1,
  row: number,
  col: number
): PortalLinkInfo | null {
  const links = getActivePortalLinks(portals, swapPhase);
  for (const link of links) {
    if (link.pad.row === row && link.pad.col === col) {
      return link;
    }
  }
  return null;
}

export function getVehicleCells(v: {
  row: number;
  col: number;
  length: number;
  orientation: 'H' | 'V';
}): GridPos[] {
  const cells: GridPos[] = [];
  for (let i = 0; i < v.length; i++) {
    cells.push({
      row: v.orientation === 'V' ? v.row + i : v.row,
      col: v.orientation === 'H' ? v.col + i : v.col,
    });
  }
  return cells;
}

export function buildOccupancyGrid(
  gridSize: number,
  vehicles: VehicleState[],
  excludeId?: string
): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: gridSize }, () =>
    Array<string | null>(gridSize).fill(null)
  );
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

export function directionForAxisStep(orientation: 'H' | 'V', stepDir: 1 | -1): Direction {
  if (orientation === 'H') {
    return stepDir > 0 ? 'R' : 'L';
  }
  return stepDir > 0 ? 'D' : 'U';
}

export function isOneWayAllowed(
  oneWayTiles: OneWayTile[],
  row: number,
  col: number,
  moveDir: Direction
): boolean {
  for (const tile of oneWayTiles) {
    if (tile.row === row && tile.col === col) {
      return tile.dir === moveDir;
    }
  }
  return true;
}

// ==================== GARAGE HAZARDS LOGIC ====================

/**
 * Deterministic patrol position of a Moving Oil Slick at a given move count.
 * Uses ping-pong along `slick.path` shifting every `moveInterval` moves (default 2).
 */
export function getOilSlickPos(slick: OilSlickDef, moves: number): GridPos {
  const len = slick.path.length;
  if (len === 0) return { row: 0, col: 0 };
  if (len === 1) return slick.path[0];
  const interval = Math.max(1, slick.moveInterval ?? 2);
  const cycleLen = (len - 1) * 2;
  const step = Math.floor(Math.max(0, moves) / interval) % cycleLen;
  const idx = step < len ? step : cycleLen - step;
  return slick.path[idx];
}

export function findOilSlickAt(
  level: LevelDef,
  moves: number,
  row: number,
  col: number
): OilSlickDef | null {
  const slicks = level.oilSlicks;
  if (!slicks || slicks.length === 0) return null;
  for (const slick of slicks) {
    const pos = getOilSlickPos(slick, moves);
    if (pos.row === row && pos.col === col) {
      return slick;
    }
  }
  return null;
}

/**
 * Evaluates whether a Security Gate is currently LOCKED (blocking its tile).
 * - If any vehicle currently sits ON the gate's tile, it is held open so a barrier never clips a car.
 * - If the gate has a `switchPos` and any vehicle occupies `switchPos`, the gate is UNLOCKED.
 * - If `toggleInterval > 0`, toggles locked/unlocked every `toggleInterval` moves.
 */
export function isSecurityGateLocked(
  gate: SecurityGateDef,
  vehicles: VehicleState[],
  moves: number
): boolean {
  // Never slam shut onto a car already sitting in the gate tile
  for (const v of vehicles) {
    for (const c of getVehicleCells(v)) {
      if (c.row === gate.row && c.col === gate.col) {
        return false;
      }
    }
  }

  // Pressure-plate switch overrides lock when any vehicle rests on it
  if (gate.switchPos) {
    for (const v of vehicles) {
      for (const c of getVehicleCells(v)) {
        if (c.row === gate.switchPos.row && c.col === gate.switchPos.col) {
          return false;
        }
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

export function isBlockedBySecurityGate(
  level: LevelDef,
  vehicles: VehicleState[],
  moves: number,
  row: number,
  col: number
): boolean {
  const gates = level.securityGates;
  if (!gates || gates.length === 0) return false;
  for (const gate of gates) {
    if (gate.row === row && gate.col === col) {
      if (isSecurityGateLocked(gate, vehicles, moves)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Returns active hazard cones currently standing on the board.
 * A cone is active if `moves >= (cone.spawnOnMove ?? 0)` and it hasn't been cleared yet.
 */
export function getActiveHazardCones(
  level: LevelDef,
  hazardState: HazardRuntimeState = DEFAULT_HAZARD_STATE
): HazardConeDef[] {
  const cones = level.hazardCones;
  if (!cones || cones.length === 0) return [];
  const cleared = new Set(hazardState.clearedConeIds);
  return cones.filter(
    (cone) => hazardState.moves >= (cone.spawnOnMove ?? 0) && !cleared.has(cone.id)
  );
}

export function findActiveConeAt(
  level: LevelDef,
  hazardState: HazardRuntimeState,
  row: number,
  col: number,
  alreadyKnocked: Set<string>
): HazardConeDef | null {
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

/**
 * Evaluates sliding a single vehicle by `deltaSteps` along its axis.
 * - Steps 1 cell at a time in `stepDir` (+1 or -1).
 * - Checks bounds, collisions with other vehicles, locked security gates, one-way floor restrictions,
 *   and hazard cones (destructible cones are knocked clear and halt the slide on that tile).
 * - If the leading cell newly enters an active portal pad `P_in`, the vehicle
 *   immediately warps to `P_out`, maintaining orientation and heading `stepDir`.
 * - If the vehicle lands on (or slides onto) an active Moving Oil Slick, it loses traction
 *   and slides 1 extra tile in `stepDir` (if clear).
 */
export function evaluateVehicleSlide(
  level: LevelDef,
  vehicles: VehicleState[],
  swapPhase: 0 | 1,
  vehicleId: string,
  deltaSteps: number,
  hazardState: HazardRuntimeState = DEFAULT_HAZARD_STATE
): MoveResult {
  const v = vehicles.find((item) => item.id === vehicleId);
  if (!v || deltaSteps === 0) {
    return {
      moved: false,
      newRow: v?.row ?? 0,
      newCol: v?.col ?? 0,
      stepsMoved: 0,
      warped: false,
      won: false,
    };
  }

  const gridSize = level.gridSize;
  const occ = buildOccupancyGrid(gridSize, vehicles, v.id);
  const stepDir: 1 | -1 = deltaSteps > 0 ? 1 : -1;
  const maxAbs = Math.abs(deltaSteps);
  const moveDir = directionForAxisStep(v.orientation, stepDir);

  let curRow = v.row;
  let curCol = v.col;
  let stepsMoved = 0;
  let blockedByOneWay = false;
  let blockedByGate = false;
  let slippedOnOil = false;
  let passedOilSlick = false;
  let oilPos: GridPos | undefined;
  const knockedConeSet = new Set<string>();
  let knockedConePos: GridPos | undefined;

  const tryStepOne = (): {
    stepped: boolean;
    warpedResult?: MoveResult;
    hitConeStop?: boolean;
  } => {
    const leadRow =
      v.orientation === 'V' ? (stepDir > 0 ? curRow + v.length : curRow - 1) : curRow;
    const leadCol =
      v.orientation === 'H' ? (stepDir > 0 ? curCol + v.length : curCol - 1) : curCol;

    // Bounds check
    if (leadRow < 0 || leadRow >= gridSize || leadCol < 0 || leadCol >= gridSize) {
      return { stepped: false };
    }

    // One-way check on the cell being entered
    if (!isOneWayAllowed(level.oneWayTiles, leadRow, leadCol, moveDir)) {
      blockedByOneWay = true;
      return { stepped: false };
    }

    // Locked Security Gate check
    if (isBlockedBySecurityGate(level, vehicles, hazardState.moves, leadRow, leadCol)) {
      blockedByGate = true;
      return { stepped: false };
    }

    // Occupancy check
    if (occ[leadRow][leadCol] !== null) {
      return { stepped: false };
    }

    // Active Hazard Cone check
    const cone = findActiveConeAt(level, hazardState, leadRow, leadCol, knockedConeSet);
    if (cone) {
      if (cone.destructible === false) {
        return { stepped: false };
      }
      // Knock cone clear and occupy its tile, stopping momentum on impact
      knockedConeSet.add(cone.id);
      knockedConePos = { row: leadRow, col: leadCol };
      if (v.orientation === 'H') curCol += stepDir;
      else curRow += stepDir;
      stepsMoved++;
      return { stepped: true, hitConeStop: true };
    }

    // Check if sliding onto/across an active Oil Slick tile (for audio/VFX feedback)
    if (level.oilSlicks && level.oilSlicks.length > 0) {
      if (findOilSlickAt(level, hazardState.moves, leadRow, leadCol)) {
        passedOilSlick = true;
        if (!oilPos) {
          oilPos = { row: leadRow, col: leadCol };
        }
      }
    }

    // Check if the newly entered leading cell is an active portal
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

      // Validate all exit cells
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
        if (isBlockedBySecurityGate(level, vehicles, hazardState.moves, cr, cc)) {
          canExit = false;
          break;
        }
      }

      if (canExit) {
        // Clear any destructible cones on exit footprint
        for (let i = 0; i < v.length; i++) {
          const cr = v.orientation === 'V' ? exitRow + i : exitRow;
          const cc = v.orientation === 'H' ? exitCol + i : exitCol;
          const exitCone = findActiveConeAt(level, hazardState, cr, cc, knockedConeSet);
          if (exitCone && exitCone.destructible !== false) {
            knockedConeSet.add(exitCone.id);
            knockedConePos = { row: cr, col: cc };
          }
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
            warpFrom: { row: leadRow, col: leadCol },
            warpTo: { row: out.row, col: out.col },
            warpChannel: portalLink.activeChannel,
            warpDir: stepDir,
            passedOilSlick,
            oilPos,
            knockedConeIds: knockedConeSet.size > 0 ? Array.from(knockedConeSet) : undefined,
            knockedConePos,
            won,
          },
        };
      }
      return { stepped: false };
    }

    // Normal 1-cell slide
    if (v.orientation === 'H') {
      curCol += stepDir;
    } else {
      curRow += stepDir;
    }
    stepsMoved++;
    return { stepped: true };
  };

  let hitConeStop = false;
  for (let s = 0; s < maxAbs; s++) {
    const stepRes = tryStepOne();
    if (stepRes.warpedResult) {
      return stepRes.warpedResult;
    }
    if (!stepRes.stepped) break;
    if (stepRes.hitConeStop) {
      hitConeStop = true;
      break;
    }
  }

  // Moving Oil Slick hydroplane check:
  // If the vehicle moved and did not hit a cone stop, check if its newly entered leading cell
  // sits on an active oil slick — if so, lose traction and slide 1 extra tile!
  if (stepsMoved > 0 && !hitConeStop && level.oilSlicks && level.oilSlicks.length > 0) {
    const frontRow = v.orientation === 'V' ? (stepDir > 0 ? curRow + v.length - 1 : curRow) : curRow;
    const frontCol = v.orientation === 'H' ? (stepDir > 0 ? curCol + v.length - 1 : curCol) : curCol;
    const slick = findOilSlickAt(level, hazardState.moves, frontRow, frontCol);
    if (slick) {
      slippedOnOil = true;
      passedOilSlick = true;
      oilPos = { row: frontRow, col: frontCol };
      // Slide 1 extra tile in the same direction (can even slip into a portal or exit!)
      const extraRes = tryStepOne();
      if (extraRes.warpedResult) {
        extraRes.warpedResult.slippedOnOil = true;
        extraRes.warpedResult.passedOilSlick = true;
        extraRes.warpedResult.oilPos = oilPos;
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
    blockedByOneWay,
    blockedByGate,
    slippedOnOil,
    passedOilSlick,
    oilPos,
    knockedConeIds: knockedConeSet.size > 0 ? Array.from(knockedConeSet) : undefined,
    knockedConePos,
    won,
  };
}

export function checkHeroWin(
  level: LevelDef,
  v: { isHero: boolean; orientation: 'H' | 'V'; length: number },
  row: number,
  col: number
): boolean {
  return (
    v.isHero &&
    v.orientation === 'H' &&
    row === level.exitRow &&
    col + v.length === level.gridSize
  );
}

/**
 * Computes the valid drag range (in grid steps) for a vehicle along its axis,
 * including whether a portal sits at the positive or negative extreme.
 */
export function getVehicleSlideBounds(
  level: LevelDef,
  vehicles: VehicleState[],
  swapPhase: 0 | 1,
  vehicleId: string,
  hazardState: HazardRuntimeState = DEFAULT_HAZARD_STATE
): {
  minDelta: number;
  maxDelta: number;
  posPortalStep: number | null;
  negPortalStep: number | null;
} {
  let maxDelta = 0;
  let posPortalStep: number | null = null;
  for (let d = 1; d <= level.gridSize; d++) {
    const res = evaluateVehicleSlide(level, vehicles, swapPhase, vehicleId, d, hazardState);
    if (!res.moved) break;
    if (res.warped) {
      maxDelta = d;
      posPortalStep = d;
      break;
    }
    if (res.stepsMoved < d && !res.slippedOnOil) break;
    maxDelta = d;
    if (res.knockedConeIds && res.knockedConeIds.length > 0) break;
  }

  let minDelta = 0;
  let negPortalStep: number | null = null;
  for (let d = 1; d <= level.gridSize; d++) {
    const res = evaluateVehicleSlide(level, vehicles, swapPhase, vehicleId, -d, hazardState);
    if (!res.moved) break;
    if (res.warped) {
      minDelta = -d;
      negPortalStep = -d;
      break;
    }
    if (res.stepsMoved < d && !res.slippedOnOil) break;
    minDelta = -d;
    if (res.knockedConeIds && res.knockedConeIds.length > 0) break;
  }

  return { minDelta, maxDelta, posPortalStep, negPortalStep };
}

export function computeStars(moves: number, par: number): number {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return Math.max(a, b, 1);
  return Math.floor((a * b) / gcd(a, b));
}

/**
 * Deterministic BFS solver to verify level solvability and exact minimum moves (par),
 * supporting portals, portal swaps, one-way tiles, moving oil slicks, security gates, and hazard cones.
 */
export function solveLevelBFS(
  level: LevelDef,
  maxStates = 60000,
  options?: {
    initialMoves?: number;
    initialClearedConeIds?: string[];
  }
): { solvable: boolean; minMoves: number; solution: Array<{ id: string; delta: number }> } {
  const initialMoves = Math.max(0, Math.floor(options?.initialMoves ?? 0));
  const initialClearedConeIds = options?.initialClearedConeIds
    ? Array.from(new Set(options.initialClearedConeIds)).sort()
    : [];
  const initialVehicles: VehicleState[] = level.vehicles.map((v) => ({
    ...v,
    isHero: Boolean(v.isHero),
  }));

  const swapInterval = level.portalSwapInterval;
  const getPhase = (m: number): 0 | 1 =>
    swapInterval > 0 ? ((Math.floor(m / swapInterval) % 2) as 0 | 1) : 0;

  // Compute combined periodic cycle length across portal swaps, oil slick patrols, and timed gates
  let cyclePeriod = swapInterval > 0 ? swapInterval * 2 : 1;
  if (level.oilSlicks) {
    for (const s of level.oilSlicks) {
      if (s.path.length > 1) {
        const p = Math.max(1, s.moveInterval ?? 2) * (s.path.length - 1) * 2;
        cyclePeriod = lcm(cyclePeriod, p);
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
    for (const c of level.hazardCones) {
      maxConeSpawn = Math.max(maxConeSpawn, c.spawnOnMove ?? 0);
    }
  }

  const encode = (vs: VehicleState[], moves: number, cleared: string[]): string => {
    const phaseKey = moves < maxConeSpawn ? `m${moves}` : `p${moves % cyclePeriod}`;
    let s = `${phaseKey}|${cleared.join(',')}|`;
    for (let i = 0; i < vs.length; i++) {
      s += `${vs[i].row},${vs[i].col};`;
    }
    return s;
  };

  interface Node {
    vehicles: VehicleState[];
    moves: number;
    clearedConeIds: string[];
    path: Array<{ id: string; delta: number }>;
  }

  const visited = new Set<string>();
  const queue: Node[] = [
    {
      vehicles: initialVehicles,
      moves: initialMoves,
      clearedConeIds: initialClearedConeIds,
      path: [],
    },
  ];
  visited.add(encode(initialVehicles, initialMoves, initialClearedConeIds));

  let head = 0;
  while (head < queue.length && visited.size < maxStates) {
    const cur = queue[head++];
    const phase = getPhase(cur.moves);
    const hzState: HazardRuntimeState = {
      moves: cur.moves,
      clearedConeIds: cur.clearedConeIds,
    };

    for (let vi = 0; vi < cur.vehicles.length; vi++) {
      const v = cur.vehicles[vi];
      for (const dir of [1, -1] as const) {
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
          const nextPath = [...cur.path, { id: v.id, delta }];

          if (res.won) {
            return {
              solvable: true,
              minMoves: nextMoves - initialMoves,
              solution: nextPath,
            };
          }

          const key = encode(nextVehicles, nextMoves, nextCleared);
          if (!visited.has(key)) {
            visited.add(key);
            queue.push({
              vehicles: nextVehicles,
              moves: nextMoves,
              clearedConeIds: nextCleared,
              path: nextPath,
            });
          }

          if (res.warped || (res.knockedConeIds && res.knockedConeIds.length > 0)) break;
        }
      }
    }
  }

  return { solvable: false, minMoves: -1, solution: [] };
}
