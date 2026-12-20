import { CAR_PALETTE } from './levels';
import { encodeLevelCode } from './levelCodec';
import { LevelDef } from './types';

export type CommunityDifficulty = 'chill' | 'standard' | 'tricky' | 'master';

export interface CommunityLevelEntry {
  id: string;
  title: string;
  author: string;
  difficulty: CommunityDifficulty;
  description: string;
  level: LevelDef;
  code: string;
  ratingSum: number;
  ratingCount: number;
  plays: number;
  createdAt: number;
  isStarter?: boolean;
  isPlayerPublished?: boolean;
}

export interface CommunityFilterState {
  search: string;
  difficulty: CommunityDifficulty | 'all' | 'mine';
  sort: 'top_rated' | 'newest' | 'most_played';
}

function makeStarter(
  id: string,
  title: string,
  author: string,
  difficulty: CommunityDifficulty,
  description: string,
  ratingAvg: number,
  ratingCount: number,
  plays: number,
  daysAgo: number,
  levelData: Omit<LevelDef, 'id' | 'number' | 'name' | 'subtitle' | 'gridSize' | 'isCustom'>
): CommunityLevelEntry {
  const level: LevelDef = {
    id,
    number: 1,
    name: title,
    subtitle: `By ${author} • ${description}`,
    gridSize: 6,
    isCustom: true,
    ...levelData,
  };
  return {
    id,
    title,
    author,
    difficulty,
    description,
    level,
    code: encodeLevelCode(level),
    ratingSum: Math.round(ratingAvg * ratingCount * 10) / 10,
    ratingCount,
    plays,
    createdAt: Date.now() - daysAgo * 86400000,
    isStarter: true,
  };
}

/**
 * Curated, creative starter community garage puzzles pre-populated in the Community Hub.
 * Every layout is non-overlapping and verified solvable.
 */
export const STARTER_COMMUNITY_LEVELS: CommunityLevelEntry[] = [
  makeStarter(
    'comm_starter_1',
    'Neon Alley Express',
    'AriaDrift',
    'chill',
    'Clean cyan portal shortcut bypassing a central truck jam.',
    4.8,
    64,
    412,
    12,
    {
      exitRow: 2,
      par: 4,
      portalSwapInterval: 0,
      portals: [
        { id: 'p0', row: 2, col: 2, baseChannel: 0 },
        { id: 'p1', row: 2, col: 4, baseChannel: 0 },
      ],
      oneWayTiles: [],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 0, col: 3, length: 3, orientation: 'V', color: CAR_PALETTE.AMBER, modelType: 'truck' },
        { id: 'v2', row: 3, col: 3, length: 2, orientation: 'V', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'h1', row: 0, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.MINT, modelType: 'compact' },
        { id: 'v3', row: 1, col: 5, length: 2, orientation: 'V', color: CAR_PALETTE.VIOLET, modelType: 'compact' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_2',
    'One-Way Overpass',
    'KaiValet',
    'chill',
    'Mind the directional floor arrows to clear the express lane.',
    4.6,
    49,
    318,
    10,
    {
      exitRow: 2,
      par: 5,
      portalSwapInterval: 0,
      portals: [],
      oneWayTiles: [
        { row: 1, col: 3, dir: 'U' },
        { row: 3, col: 4, dir: 'D' },
        { row: 2, col: 5, dir: 'R' },
      ],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 1, col: 3, length: 2, orientation: 'V', color: CAR_PALETTE.TEAL, modelType: 'compact' },
        { id: 'v2', row: 2, col: 4, length: 2, orientation: 'V', color: CAR_PALETTE.CORAL, modelType: 'compact' },
        { id: 'h1', row: 4, col: 3, length: 2, orientation: 'H', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'h2', row: 0, col: 1, length: 2, orientation: 'H', color: CAR_PALETTE.AMBER, modelType: 'compact' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_3',
    'Twin Warp Loop',
    'NovaFlux',
    'standard',
    'Dual portal pairs swap every 3 moves — time your warp!',
    4.9,
    88,
    625,
    8,
    {
      exitRow: 2,
      par: 5,
      portalSwapInterval: 3,
      portals: [
        { id: 'p0', row: 1, col: 2, baseChannel: 0 },
        { id: 'p1', row: 4, col: 2, baseChannel: 0 },
        { id: 'p2', row: 2, col: 3, baseChannel: 1 },
        { id: 'p3', row: 2, col: 5, baseChannel: 1 },
      ],
      oneWayTiles: [{ row: 0, col: 4, dir: 'L' }],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 0, col: 2, length: 2, orientation: 'V', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'v2', row: 1, col: 4, length: 3, orientation: 'V', color: CAR_PALETTE.AMBER, modelType: 'truck' },
        { id: 'h1', row: 4, col: 3, length: 3, orientation: 'H', color: CAR_PALETTE.VIOLET, modelType: 'truck' },
        { id: 'h2', row: 5, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.MINT, modelType: 'compact' },
        { id: 'v3', row: 3, col: 1, length: 2, orientation: 'V', color: CAR_PALETTE.PEARL, modelType: 'compact' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_4',
    'Slick Midnight Bay',
    'MiraShift',
    'standard',
    'Watch the patrolling oil slicks while threading between trucks.',
    4.7,
    53,
    374,
    7,
    {
      exitRow: 2,
      par: 5,
      portalSwapInterval: 0,
      portals: [
        { id: 'p0', row: 0, col: 5, baseChannel: 0 },
        { id: 'p1', row: 5, col: 0, baseChannel: 0 },
      ],
      oneWayTiles: [],
      oilSlicks: [
        { id: 'oil_0', path: [{ row: 2, col: 3 }, { row: 3, col: 3 }], moveInterval: 2 },
      ],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 0, col: 2, length: 2, orientation: 'V', color: CAR_PALETTE.MINT, modelType: 'compact' },
        { id: 'v2', row: 1, col: 4, length: 3, orientation: 'V', color: CAR_PALETTE.AMBER, modelType: 'truck' },
        { id: 'h1', row: 4, col: 2, length: 2, orientation: 'H', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'v3', row: 0, col: 3, length: 2, orientation: 'V', color: CAR_PALETTE.CORAL, modelType: 'compact' },
        { id: 'h2', row: 5, col: 3, length: 3, orientation: 'H', color: CAR_PALETTE.SLATE, modelType: 'truck' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_5',
    'Laser Gate Lockdown',
    'VexTurbo',
    'tricky',
    'Sync your moves with the security gate cycle and bash the cones.',
    4.8,
    71,
    498,
    5,
    {
      exitRow: 2,
      par: 6,
      portalSwapInterval: 0,
      portals: [],
      oneWayTiles: [{ row: 4, col: 1, dir: 'R' }],
      securityGates: [
        { id: 'gate_0', row: 2, col: 4, orientation: 'V', startsLocked: true, toggleInterval: 2 },
      ],
      hazardCones: [
        { id: 'cone_0', row: 2, col: 2, spawnOnMove: 0, destructible: true },
      ],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 0, col: 3, length: 3, orientation: 'V', color: CAR_PALETTE.COBALT, modelType: 'truck' },
        { id: 'h1', row: 3, col: 2, length: 2, orientation: 'H', color: CAR_PALETTE.AMBER, modelType: 'compact' },
        { id: 'v2', row: 3, col: 4, length: 2, orientation: 'V', color: CAR_PALETTE.VIOLET, modelType: 'compact' },
        { id: 'h2', row: 5, col: 2, length: 3, orientation: 'H', color: CAR_PALETTE.TEAL, modelType: 'truck' },
        { id: 'v3', row: 0, col: 5, length: 2, orientation: 'V', color: CAR_PALETTE.LIME, modelType: 'compact' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_6',
    'Crossfire Deck 9',
    'OrionBay',
    'tricky',
    'Tight interlocking fleet with a sneaky corner portal escape.',
    4.5,
    41,
    289,
    4,
    {
      exitRow: 2,
      par: 6,
      portalSwapInterval: 3,
      portals: [
        { id: 'p0', row: 0, col: 2, baseChannel: 0 },
        { id: 'p1', row: 5, col: 5, baseChannel: 0 },
        { id: 'p2', row: 3, col: 0, baseChannel: 1 },
        { id: 'p3', row: 1, col: 5, baseChannel: 1 },
      ],
      oneWayTiles: [{ row: 2, col: 3, dir: 'R' }],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 1, col: 2, length: 2, orientation: 'V', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'h1', row: 3, col: 1, length: 2, orientation: 'H', color: CAR_PALETTE.MINT, modelType: 'compact' },
        { id: 'v2', row: 0, col: 4, length: 3, orientation: 'V', color: CAR_PALETTE.AMBER, modelType: 'truck' },
        { id: 'h2', row: 4, col: 2, length: 3, orientation: 'H', color: CAR_PALETTE.CORAL, modelType: 'truck' },
        { id: 'v3', row: 2, col: 5, length: 2, orientation: 'V', color: CAR_PALETTE.VIOLET, modelType: 'compact' },
        { id: 'h3', row: 0, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.PEARL, modelType: 'compact' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_7',
    'Quantum Vault Protocol',
    'ZedClutch',
    'master',
    'Swapping portals + timed security gate + dense convoy gridlock.',
    4.9,
    95,
    740,
    2,
    {
      exitRow: 2,
      par: 7,
      portalSwapInterval: 3,
      portals: [
        { id: 'p0', row: 0, col: 1, baseChannel: 0 },
        { id: 'p1', row: 4, col: 4, baseChannel: 0 },
        { id: 'p2', row: 1, col: 4, baseChannel: 1 },
        { id: 'p3', row: 5, col: 1, baseChannel: 1 },
      ],
      oneWayTiles: [{ row: 2, col: 2, dir: 'R' }],
      securityGates: [
        { id: 'gate_0', row: 2, col: 5, orientation: 'V', startsLocked: true, toggleInterval: 3 },
      ],
      hazardCones: [
        { id: 'cone_0', row: 3, col: 3, spawnOnMove: 0, destructible: true },
      ],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 0, col: 2, length: 2, orientation: 'V', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'v2', row: 0, col: 3, length: 3, orientation: 'V', color: CAR_PALETTE.AMBER, modelType: 'truck' },
        { id: 'h1', row: 3, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.MINT, modelType: 'compact' },
        { id: 'v3', row: 2, col: 4, length: 2, orientation: 'V', color: CAR_PALETTE.VIOLET, modelType: 'compact' },
        { id: 'h2', row: 4, col: 1, length: 3, orientation: 'H', color: CAR_PALETTE.CORAL, modelType: 'truck' },
        { id: 'h3', row: 5, col: 3, length: 2, orientation: 'H', color: CAR_PALETTE.TEAL, modelType: 'compact' },
      ],
    }
  ),
  makeStarter(
    'comm_starter_8',
    'Apex Rooftop Sprint',
    'LyraPulse',
    'master',
    'Zero wasted slides allowed — oil slicks guard the final straight.',
    4.7,
    62,
    510,
    1,
    {
      exitRow: 2,
      par: 7,
      portalSwapInterval: 0,
      portals: [
        { id: 'p0', row: 5, col: 2, baseChannel: 0 },
        { id: 'p1', row: 0, col: 4, baseChannel: 0 },
      ],
      oneWayTiles: [
        { row: 1, col: 2, dir: 'U' },
        { row: 3, col: 5, dir: 'D' },
      ],
      oilSlicks: [
        { id: 'oil_0', path: [{ row: 2, col: 4 }, { row: 2, col: 5 }], moveInterval: 2 },
      ],
      vehicles: [
        { id: 'hero', row: 2, col: 0, length: 2, orientation: 'H', color: CAR_PALETTE.RED, modelType: 'sport', isHero: true },
        { id: 'v1', row: 1, col: 2, length: 3, orientation: 'V', color: CAR_PALETTE.AMBER, modelType: 'truck' },
        { id: 'h1', row: 0, col: 1, length: 2, orientation: 'H', color: CAR_PALETTE.COBALT, modelType: 'compact' },
        { id: 'v2', row: 0, col: 3, length: 3, orientation: 'V', color: CAR_PALETTE.VIOLET, modelType: 'truck' },
        { id: 'h2', row: 4, col: 2, length: 2, orientation: 'H', color: CAR_PALETTE.MINT, modelType: 'compact' },
        { id: 'v3', row: 3, col: 4, length: 2, orientation: 'V', color: CAR_PALETTE.CORAL, modelType: 'compact' },
        { id: 'h3', row: 5, col: 3, length: 3, orientation: 'H', color: CAR_PALETTE.PEARL, modelType: 'truck' },
      ],
    }
  ),
];

export function getEffectiveCommunityRating(
  entry: CommunityLevelEntry,
  playerRating?: number
): { avg: number; count: number } {
  const extraCount = playerRating && playerRating >= 1 && playerRating <= 5 ? 1 : 0;
  const sum = entry.ratingSum + (extraCount ? playerRating! : 0);
  const count = entry.ratingCount + extraCount;
  if (count <= 0) return { avg: 0, count: 0 };
  return { avg: Math.round((sum / count) * 10) / 10, count };
}

export function mergeAndFilterCommunityLevels(
  playerPublished: CommunityLevelEntry[],
  playerRatings: Record<string, number>,
  playsById: Record<string, number>,
  filter: CommunityFilterState
): Array<CommunityLevelEntry & { effectiveAvg: number; effectiveCount: number; effectivePlays: number; myRating: number }> {
  const combined: CommunityLevelEntry[] = [...playerPublished, ...STARTER_COMMUNITY_LEVELS];
  const q = filter.search.trim().toLowerCase();

  const enriched = combined
    .filter((entry) => {
      if (filter.difficulty === 'mine' && !entry.isPlayerPublished) return false;
      if (
        filter.difficulty !== 'all' &&
        filter.difficulty !== 'mine' &&
        entry.difficulty !== filter.difficulty
      ) {
        return false;
      }
      if (q) {
        const hay = `${entry.title} ${entry.author} ${entry.description} ${entry.difficulty}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .map((entry) => {
      const myRating = playerRatings[entry.id] ?? 0;
      const { avg, count } = getEffectiveCommunityRating(entry, myRating || undefined);
      const effectivePlays = entry.plays + (playsById[entry.id] ?? 0);
      return {
        ...entry,
        effectiveAvg: avg,
        effectiveCount: count,
        effectivePlays,
        myRating,
      };
    });

  enriched.sort((a, b) => {
    if (filter.sort === 'newest') {
      return b.createdAt - a.createdAt;
    }
    if (filter.sort === 'most_played') {
      return b.effectivePlays - a.effectivePlays;
    }
    // top_rated: sort by avg desc, then count desc
    if (b.effectiveAvg !== a.effectiveAvg) return b.effectiveAvg - a.effectiveAvg;
    return b.effectiveCount - a.effectiveCount;
  });

  return enriched;
}

export const DIFFICULTY_META: Record<CommunityDifficulty, { label: string; colorClass: string }> = {
  chill: { label: 'CHILL', colorClass: 'tag-green' },
  standard: { label: 'STANDARD', colorClass: '' },
  tricky: { label: 'TRICKY', colorClass: 'tag-amber' },
  master: { label: 'MASTER', colorClass: 'tag-red' },
};
