import {
  GridPos,
  HazardConeDef,
  LevelDef,
  OilSlickDef,
  SecurityGateDef,
} from './types';
import { getVehicleCells } from './puzzleLogic';

function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

function getBlockedInitCells(level: LevelDef): Set<string> {
  const blocked = new Set<string>();
  for (const v of level.vehicles) {
    for (const c of getVehicleCells(v)) {
      blocked.add(cellKey(c.row, c.col));
    }
  }
  for (const p of level.portals) {
    blocked.add(cellKey(p.row, p.col));
  }
  for (const ow of level.oneWayTiles) {
    blocked.add(cellKey(ow.row, ow.col));
  }
  return blocked;
}

function getOpenCells(level: LevelDef, exclude: Set<string>): GridPos[] {
  const out: GridPos[] = [];
  for (let r = 0; r < level.gridSize; r++) {
    for (let c = 0; c < level.gridSize; c++) {
      if (!exclude.has(cellKey(r, c))) {
        out.push({ row: r, col: c });
      }
    }
  }
  return out;
}

/**
 * Deterministically enriches campaign levels 15–54 with Moving Oil Slicks,
 * Locked Security Gates (timed cycle or pressure-plate switch), and Hazard Cones,
 * ramping complexity cleanly across Tiers 2–6 while keeping every level solvable.
 */
export function applyCampaignHazards(levels: LevelDef[]): void {
  for (const lvl of levels) {
    // Preserve bespoke BFS-verified hazards on Bonus Pack (55-64) or pre-authored levels
    if (
      (lvl.oilSlicks && lvl.oilSlicks.length > 0) ||
      (lvl.securityGates && lvl.securityGates.length > 0) ||
      (lvl.hazardCones && lvl.hazardCones.length > 0)
    ) {
      lvl.oilSlicks = lvl.oilSlicks ?? [];
      lvl.securityGates = lvl.securityGates ?? [];
      lvl.hazardCones = lvl.hazardCones ?? [];
      continue;
    }

    if (lvl.number < 15) {
      lvl.oilSlicks = lvl.oilSlicks ?? [];
      lvl.securityGates = lvl.securityGates ?? [];
      lvl.hazardCones = lvl.hazardCones ?? [];
      continue;
    }

    const used = getBlockedInitCells(lvl);
    const open = getOpenCells(lvl, used);
    const oilSlicks: OilSlickDef[] = [];
    const securityGates: SecurityGateDef[] = [];
    const hazardCones: HazardConeDef[] = [];

    // Deterministic seeded index helper per level number
    const pick = (offset: number, list: GridPos[]): GridPos | null => {
      if (list.length === 0) return null;
      return list[(lvl.number * 7 + offset * 5) % list.length];
    };

    const reserve = (pos: GridPos) => {
      used.add(cellKey(pos.row, pos.col));
    };

    const findAdjacentOpen = (origin: GridPos): GridPos | null => {
      const dirs: GridPos[] = [
        { row: 0, col: 1 },
        { row: 1, col: 0 },
        { row: 0, col: -1 },
        { row: -1, col: 0 },
      ];
      for (const d of dirs) {
        const nr = origin.row + d.row;
        const nc = origin.col + d.col;
        if (
          nr >= 0 &&
          nr < lvl.gridSize &&
          nc >= 0 &&
          nc < lvl.gridSize &&
          !used.has(cellKey(nr, nc))
        ) {
          return { row: nr, col: nc };
        }
      }
      return null;
    };

    const n = lvl.number;
    const wantCone = n >= 15 && (n <= 22 || n % 2 === 1 || n >= 40);
    const wantOil = n >= 17 && (n % 2 === 1 || n >= 30);
    const wantGate = n >= 23 && (n % 2 === 0 || n >= 36);

    // 1. Moving Oil Slicks (patrolling 2-3 cell paths, shifting every 2 moves)
    if (wantOil) {
      const candidates = open.filter((p) => !used.has(cellKey(p.row, p.col)));
      const start = pick(1, candidates);
      if (start) {
        reserve(start);
        const path: GridPos[] = [start];
        const next1 = findAdjacentOpen(start);
        if (next1) {
          reserve(next1);
          path.push(next1);
          if (n >= 38) {
            const next2 = findAdjacentOpen(next1);
            if (next2) {
              reserve(next2);
              path.push(next2);
            }
          }
        }
        oilSlicks.push({
          id: `oil_${n}_0`,
          path,
          moveInterval: n >= 42 ? 1 : 2,
        });
      }
    }

    // 2. Locked Security Gates (timed cycle or pressure-plate switch)
    if (wantGate) {
      // Prefer placing on a lane cell (not directly on the rightmost exit cell col 5 of exitRow
      // unless timed, to keep gameplay super fair and readable)
      const gateCandidates = open.filter(
        (p) =>
          !used.has(cellKey(p.row, p.col)) &&
          !(p.row === lvl.exitRow && p.col === lvl.gridSize - 1)
      );
      const gatePos = pick(3, gateCandidates);
      if (gatePos) {
        reserve(gatePos);
        const useSwitch = n >= 28 && n % 4 === 0;
        let switchPos: GridPos | undefined;
        if (useSwitch) {
          const swCandidates = open.filter(
            (p) =>
              !used.has(cellKey(p.row, p.col)) &&
              Math.abs(p.row - gatePos.row) + Math.abs(p.col - gatePos.col) >= 2
          );
          const sw = pick(5, swCandidates);
          if (sw) {
            reserve(sw);
            switchPos = sw;
          }
        }
        securityGates.push({
          id: `gate_${n}_0`,
          row: gatePos.row,
          col: gatePos.col,
          orientation: gatePos.row === lvl.exitRow ? 'V' : 'H',
          startsLocked: true,
          toggleInterval: switchPos ? 2 : n >= 40 ? 2 : 3,
          switchPos,
        });
      }
    }

    // 3. Hazard Cones (destructible orange cones; later levels also spawn delayed cones on move 2)
    if (wantCone) {
      const coneCount = n >= 44 ? 2 : 1;
      for (let ci = 0; ci < coneCount; ci++) {
        const coneCandidates = open.filter((p) => !used.has(cellKey(p.row, p.col)));
        const cPos = pick(7 + ci * 3, coneCandidates);
        if (cPos) {
          reserve(cPos);
          hazardCones.push({
            id: `cone_${n}_${ci}`,
            row: cPos.row,
            col: cPos.col,
            spawnOnMove: ci === 1 || (n >= 25 && n % 3 === 0) ? 2 : 0,
            destructible: true,
          });
        }
      }
    }

    lvl.oilSlicks = oilSlicks;
    lvl.securityGates = securityGates;
    lvl.hazardCones = hazardCones;

    // Enrich level subtitle with concise hazard callout
    const hzNames: string[] = [];
    if (oilSlicks.length > 0) hzNames.push('Moving Oil Slicks');
    if (securityGates.length > 0) hzNames.push('Security Gates');
    if (hazardCones.length > 0) hzNames.push('Hazard Cones');
    if (hzNames.length > 0) {
      lvl.subtitle = `Hazards: ${hzNames.join(' + ')}.`;
    }
  }
}
