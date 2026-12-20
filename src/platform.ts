import {
  CareerSaveData,
  CommunityDifficulty,
  CommunityLevelEntry,
  DailyLeaderboardEntry,
  GhostRunRecord,
  LevelDef,
  LicensePlateBadgeId,
  LicensePlateConfig,
  LightingPreference,
  PaintShopSave,
  PlayerStats,
  RadioStationId,
  SaveData,
  WeatherMode,
} from './types';
import {
  DEFAULT_LICENSE_PLATE,
  DEFAULT_PAINT_SHOP,
  LICENSE_PLATE_BADGES,
  sanitizeLicensePlateText,
} from './paintShop';
import { DEFAULT_CAREER_SAVE } from './careerCampaign';
import { encodeLevelCode } from './levelCodec';
import {
  YT_MAX_SAVE_BYTES,
  ensureWellFormedUtf16,
  getUtf8ByteLength,
  ytPlayables,
} from './ytPlayables';

const CLOUD_SAVE_SOFT_LIMIT = Math.floor(YT_MAX_SAVE_BYTES * 0.85);

const STORAGE_KEY = 'quantum_valet_save_v1';
const BADGES_LOCAL_KEY = 'quantum_valet_badges_v1';
const PAINTSHOP_LOCAL_KEY = 'quantum_valet_paintshop_v1';
const CAREER_LOCAL_KEY = 'quantum_valet_career_v1';
const RADIO_LOCAL_KEY = 'quantum_valet_radio_v1';
const memoryFallback = new Map<string, string>();

const DEFAULT_STATS: PlayerStats = {
  totalWarps: 0,
  totalRewinds: 0,
  dailyCompleted: 0,
  editorUsed: 0,
  parClears: 0,
  fastClears: 0,
  scratchFreeClears: 0,
  photosTaken: 0,
  coopClears: 0,
  communityPublished: 0,
};

const DEFAULT_SAVE: SaveData = {
  schemaVersion: 8,
  starsByLevel: {},
  bestMovesByLevel: {},
  ghostsByLevel: {},
  dailyBestByDate: {},
  dailyBestTimeByDate: {},
  dailyLeaderboard: [],
  customLevels: [],
  communityLevels: [],
  communityRatings: {},
  communityPlaysById: {},
  authorNickname: 'ValetAce',
  unlockedBadges: {},
  stats: { ...DEFAULT_STATS },
  paintShop: structuredClone(DEFAULT_PAINT_SHOP),
  career: structuredClone(DEFAULT_CAREER_SAVE),
  radioStation: 'lofi_garage',
  coopBestScoreByLevel: {},
  lightingPreference: 'auto',
  weatherMode: 'drizzle',
  muted: false,
};

function safeLocalGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallback.get(key) ?? null;
  }
}

function safeLocalSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    memoryFallback.set(key, value);
  }
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const RIVAL_ROSTER: Array<{ name: string; region: string }> = [
  { name: 'ARIA-9 VALET', region: 'JP' },
  { name: 'KAI DRIFT', region: 'US' },
  { name: 'NOVA PARK', region: 'DE' },
  { name: 'ECHO DECK', region: 'KR' },
  { name: 'VEX TURBO', region: 'UK' },
  { name: 'LYRA SHIFT', region: 'FR' },
  { name: 'ORION BAY', region: 'CA' },
  { name: 'ZED CLUTCH', region: 'SE' },
  { name: 'SOLAR LANE', region: 'AU' },
  { name: 'MIRA FLUX', region: 'BR' },
  { name: 'REN APEX', region: 'SG' },
  { name: 'SORA WARP', region: 'NL' },
  { name: 'DANTE GRID', region: 'IT' },
  { name: 'TESS TURBO', region: 'NO' },
];

export function getDefaultDailyRivals(
  dateKey: string,
  totalPar = 16
): DailyLeaderboardEntry[] {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  const nextRand = (): number => {
    hash = (hash + 0x6d2b79f5) | 0;
    let t = Math.imul(hash ^ (hash >>> 15), 1 | hash);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const pool = [...RIVAL_ROSTER];
  const chosen: Array<{ name: string; region: string }> = [];
  for (let i = 0; i < 10 && pool.length > 0; i++) {
    const idx = Math.floor(nextRand() * pool.length);
    chosen.push(pool.splice(idx, 1)[0]);
  }
  const base = Math.max(10, totalPar);
  const spreads = [0, 0, 1, 2, 3, 4, 5, 7, 9, 12];
  return chosen.map((rival, i) => {
    const moveBonus = spreads[i] + (i > 2 ? Math.floor(nextRand() * 2) : 0);
    const totalMoves = base + moveBonus;
    // Realistic run time in ms: ~2.1s - 4.4s per move + jitter
    const totalTimeMs = Math.round(
      (totalMoves * (2250 + i * 190) + nextRand() * 6800 + 8500)
    );
    return {
      name: rival.name,
      region: rival.region,
      totalMoves,
      totalTimeMs,
      dateKey,
    };
  });
}

function sanitizeCustomLevel(raw: unknown): LevelDef | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== 'string' || typeof o.name !== 'string' || !Array.isArray(o.vehicles)) {
    return null;
  }
  return {
    id: o.id,
    number: typeof o.number === 'number' && Number.isFinite(o.number) ? Math.max(1, Math.floor(o.number)) : 1,
    name: o.name.slice(0, 32),
    subtitle: typeof o.subtitle === 'string' ? o.subtitle.slice(0, 100) : 'Custom Player Deck',
    gridSize: 6,
    exitRow: typeof o.exitRow === 'number' && o.exitRow >= 0 && o.exitRow < 6 ? Math.floor(o.exitRow) : 2,
    par: typeof o.par === 'number' && Number.isFinite(o.par) && o.par > 0 ? Math.floor(o.par) : 5,
    portalSwapInterval: typeof o.portalSwapInterval === 'number' && o.portalSwapInterval > 0 ? 3 : 0,
    portals: Array.isArray(o.portals) ? (o.portals as LevelDef['portals']) : [],
    oneWayTiles: Array.isArray(o.oneWayTiles) ? (o.oneWayTiles as LevelDef['oneWayTiles']) : [],
    oilSlicks: Array.isArray(o.oilSlicks) ? (o.oilSlicks as LevelDef['oilSlicks']) : [],
    securityGates: Array.isArray(o.securityGates) ? (o.securityGates as LevelDef['securityGates']) : [],
    hazardCones: Array.isArray(o.hazardCones) ? (o.hazardCones as LevelDef['hazardCones']) : [],
    vehicles: o.vehicles as LevelDef['vehicles'],
    isCustom: true,
  };
}

function sanitizeGhostRun(raw: unknown): GhostRunRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.levelId !== 'string' || !Array.isArray(o.entries) || o.entries.length === 0) {
    return null;
  }
  const entries = (o.entries as Array<Record<string, unknown>>)
    .filter(
      (e) =>
        e &&
        typeof e.t === 'number' &&
        Number.isFinite(e.t) &&
        typeof e.id === 'string' &&
        typeof e.d === 'number' &&
        Number.isInteger(e.d) &&
        e.d !== 0
    )
    .map((e) => ({ t: Math.max(0, Math.round(e.t as number)), id: e.id as string, d: e.d as number }));
  if (entries.length === 0) return null;
  return {
    levelId: o.levelId,
    label: typeof o.label === 'string' ? o.label.slice(0, 20) : 'PERSONAL BEST',
    moves:
      typeof o.moves === 'number' && Number.isFinite(o.moves) && o.moves > 0
        ? Math.floor(o.moves)
        : entries.length,
    timeMs:
      typeof o.timeMs === 'number' && Number.isFinite(o.timeMs) && o.timeMs > 0
        ? Math.round(o.timeMs)
        : entries[entries.length - 1].t + 200,
    entries,
    recordedAt:
      typeof o.recordedAt === 'number' && Number.isFinite(o.recordedAt) ? o.recordedAt : Date.now(),
  };
}

function hydrateSave(raw: unknown): SaveData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SAVE);
  }
  const obj = raw as Record<string, unknown>;
  const starsByLevel: Record<string, number> = {};
  if (obj.starsByLevel && typeof obj.starsByLevel === 'object') {
    for (const [k, v] of Object.entries(obj.starsByLevel as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        starsByLevel[k] = Math.max(0, Math.min(3, Math.floor(v)));
      }
    }
  }
  const bestMovesByLevel: Record<string, number> = {};
  if (obj.bestMovesByLevel && typeof obj.bestMovesByLevel === 'object') {
    for (const [k, v] of Object.entries(obj.bestMovesByLevel as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        bestMovesByLevel[k] = Math.floor(v);
      }
    }
  }
  const ghostsByLevel: Record<string, GhostRunRecord> = {};
  if (obj.ghostsByLevel && typeof obj.ghostsByLevel === 'object') {
    for (const [k, v] of Object.entries(obj.ghostsByLevel as Record<string, unknown>)) {
      const clean = sanitizeGhostRun(v);
      if (clean) ghostsByLevel[k] = clean;
    }
  }
  const dailyBestByDate: Record<string, number> = {};
  if (obj.dailyBestByDate && typeof obj.dailyBestByDate === 'object') {
    for (const [k, v] of Object.entries(obj.dailyBestByDate as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        dailyBestByDate[k] = Math.floor(v);
      }
    }
  }
  const dailyBestTimeByDate: Record<string, number> = {};
  if (obj.dailyBestTimeByDate && typeof obj.dailyBestTimeByDate === 'object') {
    for (const [k, v] of Object.entries(obj.dailyBestTimeByDate as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        dailyBestTimeByDate[k] = Math.round(v);
      }
    }
  }
  const dailyLeaderboard: DailyLeaderboardEntry[] = Array.isArray(obj.dailyLeaderboard)
    ? (obj.dailyLeaderboard as DailyLeaderboardEntry[])
        .filter(
          (e) =>
            e &&
            typeof e.name === 'string' &&
            typeof e.totalMoves === 'number' &&
            Number.isFinite(e.totalMoves) &&
            typeof e.dateKey === 'string'
        )
        .map((e) => ({
          ...e,
          totalTimeMs:
            typeof e.totalTimeMs === 'number' && Number.isFinite(e.totalTimeMs) && e.totalTimeMs > 0
              ? Math.round(e.totalTimeMs)
              : e.totalMoves * 3100 + 12000,
        }))
    : [];

  const customLevels: LevelDef[] = Array.isArray(obj.customLevels)
    ? obj.customLevels.map(sanitizeCustomLevel).filter((l): l is LevelDef => l !== null)
    : [];

  const validDiffs: CommunityDifficulty[] = ['chill', 'standard', 'tricky', 'master'];
  const communityLevels: CommunityLevelEntry[] = Array.isArray(obj.communityLevels)
    ? (obj.communityLevels as Array<Record<string, unknown>>)
        .map((rawItem): CommunityLevelEntry | null => {
          if (!rawItem || typeof rawItem !== 'object') return null;
          const cleanLvl = sanitizeCustomLevel(rawItem.level);
          if (!cleanLvl || typeof rawItem.id !== 'string' || typeof rawItem.title !== 'string') {
            return null;
          }
          const diff = validDiffs.includes(rawItem.difficulty as CommunityDifficulty)
            ? (rawItem.difficulty as CommunityDifficulty)
            : 'standard';
          return {
            id: rawItem.id,
            title: rawItem.title.slice(0, 32),
            author:
              typeof rawItem.author === 'string' && rawItem.author.trim()
                ? rawItem.author.trim().slice(0, 20)
                : 'ValetAce',
            difficulty: diff,
            description:
              typeof rawItem.description === 'string'
                ? rawItem.description.slice(0, 120)
                : 'Community custom garage puzzle.',
            level: cleanLvl,
            code: typeof rawItem.code === 'string' ? rawItem.code : encodeLevelCode(cleanLvl),
            ratingSum:
              typeof rawItem.ratingSum === 'number' && Number.isFinite(rawItem.ratingSum)
                ? Math.max(0, rawItem.ratingSum)
                : 0,
            ratingCount:
              typeof rawItem.ratingCount === 'number' && Number.isFinite(rawItem.ratingCount)
                ? Math.max(0, Math.floor(rawItem.ratingCount))
                : 0,
            plays:
              typeof rawItem.plays === 'number' && Number.isFinite(rawItem.plays)
                ? Math.max(0, Math.floor(rawItem.plays))
                : 0,
            createdAt:
              typeof rawItem.createdAt === 'number' && Number.isFinite(rawItem.createdAt)
                ? rawItem.createdAt
                : Date.now(),
            isPlayerPublished: true,
          };
        })
        .filter((x): x is CommunityLevelEntry => x !== null)
    : [];

  const communityRatings: Record<string, number> = {};
  if (obj.communityRatings && typeof obj.communityRatings === 'object') {
    for (const [k, v] of Object.entries(obj.communityRatings as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 5) {
        communityRatings[k] = Math.round(v);
      }
    }
  }

  const communityPlaysById: Record<string, number> = {};
  if (obj.communityPlaysById && typeof obj.communityPlaysById === 'object') {
    for (const [k, v] of Object.entries(obj.communityPlaysById as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        communityPlaysById[k] = Math.floor(v);
      }
    }
  }

  const authorNickname =
    typeof obj.authorNickname === 'string' && obj.authorNickname.trim()
      ? obj.authorNickname.trim().slice(0, 20)
      : 'ValetAce';

  const unlockedBadges: Record<string, number> = {};
  if (obj.unlockedBadges && typeof obj.unlockedBadges === 'object') {
    for (const [k, v] of Object.entries(obj.unlockedBadges as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        unlockedBadges[k] = Math.floor(v);
      }
    }
  }

  const rawStats = obj.stats && typeof obj.stats === 'object' ? (obj.stats as Record<string, unknown>) : {};
  const toCount = (val: unknown): number =>
    typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;

  const stats: PlayerStats = {
    totalWarps: toCount(rawStats.totalWarps),
    totalRewinds: toCount(rawStats.totalRewinds),
    dailyCompleted: toCount(rawStats.dailyCompleted),
    editorUsed: toCount(rawStats.editorUsed),
    parClears: toCount(rawStats.parClears),
    fastClears: toCount(rawStats.fastClears),
    scratchFreeClears: toCount(rawStats.scratchFreeClears),
    photosTaken: toCount(rawStats.photosTaken),
    coopClears: toCount(rawStats.coopClears),
    communityPublished: toCount(rawStats.communityPublished),
  };

  const rawPaint =
    obj.paintShop && typeof obj.paintShop === 'object'
      ? (obj.paintShop as Record<string, unknown>)
      : {};
  const strArr = (val: unknown, fallback: string[]): string[] => {
    if (!Array.isArray(val)) return [...fallback];
    const clean = val.filter((x): x is string => typeof x === 'string' && x.length > 0);
    for (const req of fallback) {
      if (!clean.includes(req)) clean.unshift(req);
    }
    return clean;
  };
  const unlockedPaints = strArr(rawPaint.unlockedPaints, DEFAULT_PAINT_SHOP.unlockedPaints);
  const unlockedRims = strArr(rawPaint.unlockedRims, DEFAULT_PAINT_SHOP.unlockedRims);
  const unlockedDecals = strArr(rawPaint.unlockedDecals, DEFAULT_PAINT_SHOP.unlockedDecals);
  const equippedPaint =
    typeof rawPaint.equippedPaint === 'string' && unlockedPaints.includes(rawPaint.equippedPaint)
      ? rawPaint.equippedPaint
      : DEFAULT_PAINT_SHOP.equippedPaint;
  const equippedRim =
    typeof rawPaint.equippedRim === 'string' && unlockedRims.includes(rawPaint.equippedRim)
      ? rawPaint.equippedRim
      : DEFAULT_PAINT_SHOP.equippedRim;
  const equippedDecal =
    typeof rawPaint.equippedDecal === 'string' && unlockedDecals.includes(rawPaint.equippedDecal)
      ? rawPaint.equippedDecal
      : DEFAULT_PAINT_SHOP.equippedDecal;

  const rawPlate =
    rawPaint.licensePlate && typeof rawPaint.licensePlate === 'object'
      ? (rawPaint.licensePlate as Record<string, unknown>)
      : {};
  const validBadges = new Set<string>(LICENSE_PLATE_BADGES.map((b) => b.id));
  const plateBadge: LicensePlateBadgeId =
    typeof rawPlate.badge === 'string' && validBadges.has(rawPlate.badge)
      ? (rawPlate.badge as LicensePlateBadgeId)
      : DEFAULT_LICENSE_PLATE.badge;
  const plateText =
    typeof rawPlate.text === 'string'
      ? sanitizeLicensePlateText(rawPlate.text)
      : DEFAULT_LICENSE_PLATE.text;

  const paintShop: PaintShopSave = {
    unlockedPaints,
    unlockedRims,
    unlockedDecals,
    equippedPaint,
    equippedRim,
    equippedDecal,
    applyToFleet: Boolean(rawPaint.applyToFleet),
    spentStars: toCount(rawPaint.spentStars),
    licensePlate: {
      text: plateText || DEFAULT_LICENSE_PLATE.text,
      badge: plateBadge,
    },
  };

  const rawCareer =
    obj.career && typeof obj.career === 'object' ? (obj.career as Record<string, unknown>) : {};
  const completedMissions: CareerSaveData['completedMissions'] = {};
  if (rawCareer.completedMissions && typeof rawCareer.completedMissions === 'object') {
    for (const [k, v] of Object.entries(rawCareer.completedMissions as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const rec = v as Record<string, unknown>;
      completedMissions[k] = {
        stars:
          typeof rec.stars === 'number' && Number.isFinite(rec.stars)
            ? Math.max(1, Math.min(3, Math.floor(rec.stars)))
            : 1,
        bestMoves:
          typeof rec.bestMoves === 'number' && Number.isFinite(rec.bestMoves) && rec.bestMoves > 0
            ? Math.floor(rec.bestMoves)
            : 1,
        bestTimeMs:
          typeof rec.bestTimeMs === 'number' && Number.isFinite(rec.bestTimeMs) && rec.bestTimeMs > 0
            ? Math.round(rec.bestTimeMs)
            : 10000,
        completedAt:
          typeof rec.completedAt === 'number' && Number.isFinite(rec.completedAt)
            ? rec.completedAt
            : Date.now(),
      };
    }
  }
  const unlockedRewards = Array.isArray(rawCareer.unlockedRewards)
    ? rawCareer.unlockedRewards.filter((x): x is string => typeof x === 'string' && x.length > 0)
    : [];
  const highestTierUnlocked =
    typeof rawCareer.highestTierUnlocked === 'number' && Number.isFinite(rawCareer.highestTierUnlocked)
      ? Math.max(1, Math.min(4, Math.floor(rawCareer.highestTierUnlocked)))
      : 1;
  const career: CareerSaveData = {
    completedMissions,
    unlockedRewards,
    highestTierUnlocked,
  };

  const validStations: RadioStationId[] = ['lofi_garage', 'smooth_jazz', 'synthwave_valet'];
  const radioStation: RadioStationId =
    typeof obj.radioStation === 'string' && validStations.includes(obj.radioStation as RadioStationId)
      ? (obj.radioStation as RadioStationId)
      : 'lofi_garage';

  const coopBestScoreByLevel: Record<string, number> = {};
  if (obj.coopBestScoreByLevel && typeof obj.coopBestScoreByLevel === 'object') {
    for (const [k, v] of Object.entries(obj.coopBestScoreByLevel as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        coopBestScoreByLevel[k] = Math.floor(v);
      }
    }
  }

  const lightingPreference: LightingPreference =
    obj.lightingPreference === 'day' || obj.lightingPreference === 'evening'
      ? obj.lightingPreference
      : 'auto';

  const weatherMode: WeatherMode =
    obj.weatherMode === 'drizzle' || obj.weatherMode === 'mist' || obj.weatherMode === 'off'
      ? obj.weatherMode
      : 'drizzle';

  return {
    schemaVersion: 8,
    starsByLevel,
    bestMovesByLevel,
    ghostsByLevel,
    dailyBestByDate,
    dailyBestTimeByDate,
    dailyLeaderboard,
    customLevels,
    communityLevels,
    communityRatings,
    communityPlaysById,
    authorNickname,
    unlockedBadges,
    stats,
    paintShop,
    career,
    radioStation,
    coopBestScoreByLevel,
    lightingPreference,
    weatherMode,
    muted: Boolean(obj.muted),
  };
}

export class PlatformStorage {
  private data: SaveData = structuredClone(DEFAULT_SAVE);
  private unsubAutoSave?: () => void;
  private usingPlayablesCloud = false;
  private cloudLoadCompleted = false;
  private cloudSaveInFlight = false;
  private cloudSavePendingPayload: string | null = null;

  public getData(): SaveData {
    return this.data;
  }

  public isUsingCloudSave(): boolean {
    return this.usingPlayablesCloud;
  }

  public isCloudLoadCompleted(): boolean {
    return this.cloudLoadCompleted;
  }

  public async init(): Promise<SaveData> {
    this.usingPlayablesCloud = ytPlayables.isInPlayablesEnv();
    if (this.usingPlayablesCloud) {
      const loadRes = await ytPlayables.loadData(5000);
      if (loadRes.loaded) {
        this.cloudLoadCompleted = true;
        if (loadRes.data && loadRes.data.trim().length > 0) {
          try {
            this.data = hydrateSave(JSON.parse(loadRes.data));
          } catch {
            ytPlayables.logWarning();
            this.data = structuredClone(DEFAULT_SAVE);
          }
        }
      }
      // If loadData failed or timed out, keep cloudLoadCompleted=false so we
      // never risk overwriting an existing player's cloud progress with defaults.
      return this.data;
    }

    const pfStorage = window.pillowfort?.storage;
    if (pfStorage) {
      try {
        const loaded = await Promise.race([
          pfStorage.get<SaveData | null>(STORAGE_KEY, null),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
        ]);
        if (loaded) {
          this.data = hydrateSave(loaded);
        }
      } catch {
        // Fallback to defaults
      }
      if (pfStorage.onAutoSave) {
        this.unsubAutoSave = pfStorage.onAutoSave(() => ({ [STORAGE_KEY]: this.data }), {
          intervalMs: 12000,
        });
      }
    } else {
      const rawStr = safeLocalGet(STORAGE_KEY);
      if (rawStr) {
        try {
          this.data = hydrateSave(JSON.parse(rawStr));
        } catch {
          this.data = structuredClone(DEFAULT_SAVE);
        }
      }
      // Also merge any standalone badge mirror if present
      const badgeStr = safeLocalGet(BADGES_LOCAL_KEY);
      if (badgeStr) {
        try {
          const parsed = JSON.parse(badgeStr) as Record<string, unknown>;
          if (parsed && typeof parsed === 'object') {
            for (const [k, v] of Object.entries(parsed)) {
              if (typeof v === 'number' && Number.isFinite(v) && !this.data.unlockedBadges[k]) {
                this.data.unlockedBadges[k] = Math.floor(v);
              }
            }
          }
        } catch {
          // Ignore malformed mirror
        }
      }
      // Also merge any standalone Paint Shop mirror if present
      const paintStr = safeLocalGet(PAINTSHOP_LOCAL_KEY);
      if (paintStr) {
        try {
          const parsed = JSON.parse(paintStr) as Partial<PaintShopSave>;
          if (parsed && typeof parsed === 'object') {
            const hydrated = hydrateSave({ ...this.data, paintShop: parsed });
            this.data.paintShop = hydrated.paintShop;
          }
        } catch {
          // Ignore malformed mirror
        }
      }
      // Also merge any standalone Career mirror if present
      const careerStr = safeLocalGet(CAREER_LOCAL_KEY);
      if (careerStr) {
        try {
          const parsed = JSON.parse(careerStr) as Partial<CareerSaveData>;
          if (parsed && typeof parsed === 'object') {
            const hydrated = hydrateSave({ ...this.data, career: parsed });
            this.data.career = hydrated.career;
          }
        } catch {
          // Ignore malformed mirror
        }
      }
      // Also merge standalone Radio Station mirror if present
      const radioStr = safeLocalGet(RADIO_LOCAL_KEY);
      if (
        radioStr === 'lofi_garage' ||
        radioStr === 'smooth_jazz' ||
        radioStr === 'synthwave_valet'
      ) {
        this.data.radioStation = radioStr;
      }
    }
    return this.data;
  }

  private serializeForCloud(): string {
    const fits = (str: string): boolean =>
      getUtf8ByteLength(str) <= CLOUD_SAVE_SOFT_LIMIT && str.length * 2 <= CLOUD_SAVE_SOFT_LIMIT;

    let serialized = ensureWellFormedUtf16(JSON.stringify(this.data));
    if (fits(serialized)) {
      return serialized;
    }

    // Progressively prune optional large caches so saves stay well under the 3 MiB YT limit
    ytPlayables.logWarning();
    const trimmed = structuredClone(this.data);

    // 1. Keep only the 30 newest ghost replays
    const ghostEntries = Object.entries(trimmed.ghostsByLevel).sort(
      (a, b) => (b[1].recordedAt ?? 0) - (a[1].recordedAt ?? 0)
    );
    if (ghostEntries.length > 30) {
      trimmed.ghostsByLevel = Object.fromEntries(ghostEntries.slice(0, 30));
      serialized = ensureWellFormedUtf16(JSON.stringify(trimmed));
      if (fits(serialized)) return serialized;
    }

    // 2. Cap daily leaderboard history to the most recent 20 dates
    if (trimmed.dailyLeaderboard.length > 30) {
      trimmed.dailyLeaderboard = trimmed.dailyLeaderboard.slice(-30);
      serialized = ensureWellFormedUtf16(JSON.stringify(trimmed));
      if (fits(serialized)) return serialized;
    }

    // 3. Drop oldest ghost replays if still oversized
    if (Object.keys(trimmed.ghostsByLevel).length > 0) {
      trimmed.ghostsByLevel = {};
      serialized = ensureWellFormedUtf16(JSON.stringify(trimmed));
      if (fits(serialized)) return serialized;
    }

    // 4. Trim optional custom/community copies as a last resort while preserving progression
    if (trimmed.communityLevels.length > 10) {
      trimmed.communityLevels.length = 10;
    }
    if (trimmed.customLevels.length > 15) {
      trimmed.customLevels.length = 15;
    }
    return ensureWellFormedUtf16(JSON.stringify(trimmed));
  }

  private async drainCloudSaveQueue(): Promise<void> {
    if (this.cloudSaveInFlight) return;
    this.cloudSaveInFlight = true;
    try {
      while (this.cloudSavePendingPayload !== null) {
        const nextPayload = this.cloudSavePendingPayload;
        this.cloudSavePendingPayload = null;
        await ytPlayables.saveData(nextPayload);
      }
    } finally {
      this.cloudSaveInFlight = false;
    }
  }

  /**
   * Immediately queues and awaits cloud save persistence (e.g. inside ytgame.system.onPause).
   */
  public async flushCloudSave(): Promise<void> {
    if (!this.usingPlayablesCloud || !this.cloudLoadCompleted) return;
    this.cloudSavePendingPayload = this.serializeForCloud();
    await this.drainCloudSaveQueue();
  }

  public save(): void {
    if (this.usingPlayablesCloud) {
      if (!this.cloudLoadCompleted) return;
      try {
        this.cloudSavePendingPayload = this.serializeForCloud();
        void this.drainCloudSaveQueue();
      } catch {
        ytPlayables.logWarning();
      }
      return;
    }

    const pfStorage = window.pillowfort?.storage;
    if (pfStorage) {
      pfStorage.set(STORAGE_KEY, this.data).catch(() => {});
    }
    try {
      safeLocalSet(STORAGE_KEY, JSON.stringify(this.data));
      safeLocalSet(BADGES_LOCAL_KEY, JSON.stringify(this.data.unlockedBadges));
      safeLocalSet(PAINTSHOP_LOCAL_KEY, JSON.stringify(this.data.paintShop));
      safeLocalSet(CAREER_LOCAL_KEY, JSON.stringify(this.data.career));
      safeLocalSet(RADIO_LOCAL_KEY, this.data.radioStation);
    } catch {
      // Ignore quota errors
    }
  }

  public getTotalEarnedStars(): number {
    return Object.values(this.data.starsByLevel).reduce((a, b) => a + b, 0);
  }

  public getAvailableStars(): number {
    return Math.max(0, this.getTotalEarnedStars() - this.data.paintShop.spentStars);
  }

  public getPaintShop(): PaintShopSave {
    return this.data.paintShop;
  }

  public unlockPaintShopItem(
    category: 'paint' | 'rim' | 'decal',
    itemId: string,
    cost: number
  ): boolean {
    const ps = this.data.paintShop;
    const list =
      category === 'paint'
        ? ps.unlockedPaints
        : category === 'rim'
          ? ps.unlockedRims
          : ps.unlockedDecals;
    if (list.includes(itemId)) return true;
    if (this.getAvailableStars() < cost) return false;
    ps.spentStars += cost;
    list.push(itemId);
    if (category === 'paint') ps.equippedPaint = itemId;
    else if (category === 'rim') ps.equippedRim = itemId;
    else ps.equippedDecal = itemId;
    this.save();
    return true;
  }

  public grantCareerReward(
    category: 'paint' | 'rim' | 'decal',
    itemId: string
  ): boolean {
    const ps = this.data.paintShop;
    const list =
      category === 'paint'
        ? ps.unlockedPaints
        : category === 'rim'
          ? ps.unlockedRims
          : ps.unlockedDecals;
    let newlyUnlocked = false;
    if (!list.includes(itemId)) {
      list.push(itemId);
      newlyUnlocked = true;
    }
    const rewardKey = `${category}:${itemId}`;
    if (!this.data.career.unlockedRewards.includes(rewardKey)) {
      this.data.career.unlockedRewards.push(rewardKey);
      newlyUnlocked = true;
    }
    this.save();
    return newlyUnlocked;
  }

  public equipPaintShopItem(category: 'paint' | 'rim' | 'decal', itemId: string): boolean {
    const ps = this.data.paintShop;
    if (category === 'paint') {
      if (!ps.unlockedPaints.includes(itemId)) return false;
      ps.equippedPaint = itemId;
    } else if (category === 'rim') {
      if (!ps.unlockedRims.includes(itemId)) return false;
      ps.equippedRim = itemId;
    } else {
      if (!ps.unlockedDecals.includes(itemId)) return false;
      ps.equippedDecal = itemId;
    }
    this.save();
    return true;
  }

  public setPaintShopApplyToFleet(applyToFleet: boolean): void {
    this.data.paintShop.applyToFleet = applyToFleet;
    this.save();
  }

  public setLicensePlate(plate: Partial<LicensePlateConfig>): LicensePlateConfig {
    const cur = this.data.paintShop.licensePlate ?? { ...DEFAULT_LICENSE_PLATE };
    const nextText =
      plate.text !== undefined ? sanitizeLicensePlateText(plate.text) : cur.text;
    const nextBadge = plate.badge ?? cur.badge;
    this.data.paintShop.licensePlate = {
      text: nextText || DEFAULT_LICENSE_PLATE.text,
      badge: nextBadge,
    };
    this.save();
    return this.data.paintShop.licensePlate;
  }

  public getCareerSave(): CareerSaveData {
    return this.data.career;
  }

  public recordCareerMissionWin(params: {
    missionId: string;
    tier: number;
    isBoss: boolean;
    moves: number;
    stars: number;
    timeMs: number;
  }): { unlockedNextTier: boolean } {
    const career = this.data.career;
    const prev = career.completedMissions[params.missionId];
    career.completedMissions[params.missionId] = {
      stars: Math.max(prev?.stars ?? 0, params.stars),
      bestMoves: prev ? Math.min(prev.bestMoves, params.moves) : params.moves,
      bestTimeMs: prev ? Math.min(prev.bestTimeMs, params.timeMs) : params.timeMs,
      completedAt: Date.now(),
    };
    let unlockedNextTier = false;
    if (params.isBoss && params.tier < 4 && career.highestTierUnlocked < params.tier + 1) {
      career.highestTierUnlocked = params.tier + 1;
      unlockedNextTier = true;
    }
    this.save();
    return { unlockedNextTier };
  }

  public setRadioStation(station: RadioStationId): void {
    this.data.radioStation = station;
    this.save();
  }

  public recordCoopScore(levelId: string, teamScore: number): boolean {
    const prev = this.data.coopBestScoreByLevel[levelId] ?? 0;
    if (teamScore > prev) {
      this.data.coopBestScoreByLevel[levelId] = teamScore;
      this.save();
      return true;
    }
    return false;
  }

  public setLightingPreference(pref: LightingPreference): void {
    this.data.lightingPreference = pref;
    this.save();
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.data.weatherMode = mode;
    this.save();
  }

  public unlockBadge(badgeId: string): boolean {
    if (this.data.unlockedBadges[badgeId]) return false;
    this.data.unlockedBadges[badgeId] = Date.now();
    this.save();
    return true;
  }

  public getUnlockedBadgeIds(): string[] {
    return Object.keys(this.data.unlockedBadges);
  }

  public incrementStat(key: keyof PlayerStats, delta = 1): void {
    this.data.stats[key] = (this.data.stats[key] ?? 0) + delta;
    this.save();
  }

  public recordLevelWin(levelId: string, moves: number, stars: number): void {
    const prevStars = this.data.starsByLevel[levelId] ?? 0;
    if (stars > prevStars) {
      this.data.starsByLevel[levelId] = stars;
    }
    const prevBest = this.data.bestMovesByLevel[levelId];
    if (prevBest === undefined || moves < prevBest) {
      this.data.bestMovesByLevel[levelId] = moves;
    }
    this.save();
  }

  /**
   * Records a personal best ghost run if it beats the existing record
   * (fewer moves, or equal moves in faster time). Returns true if a new PB was set.
   */
  public recordGhostRun(run: GhostRunRecord): boolean {
    const prev = this.data.ghostsByLevel[run.levelId];
    const isBetter =
      !prev ||
      run.moves < prev.moves ||
      (run.moves === prev.moves && run.timeMs < prev.timeMs);
    if (!isBetter) return false;
    this.data.ghostsByLevel[run.levelId] = {
      ...run,
      label: 'PERSONAL BEST',
      recordedAt: Date.now(),
    };
    this.save();
    return true;
  }

  public getGhostRun(levelId: string): GhostRunRecord | null {
    return this.data.ghostsByLevel[levelId] ?? null;
  }

  public saveCustomLevel(level: LevelDef): void {
    const copy: LevelDef = { ...structuredClone(level), isCustom: true };
    const idx = this.data.customLevels.findIndex((l) => l.id === copy.id);
    if (idx >= 0) {
      this.data.customLevels[idx] = copy;
    } else {
      this.data.customLevels.unshift(copy);
      // Cap at 30 saved custom levels to stay well within storage quota
      if (this.data.customLevels.length > 30) {
        this.data.customLevels.length = 30;
      }
    }
    this.save();
  }

  public deleteCustomLevel(levelId: string): void {
    this.data.customLevels = this.data.customLevels.filter((l) => l.id !== levelId);
    this.save();
  }

  public getCustomLevels(): LevelDef[] {
    return this.data.customLevels;
  }

  public publishCommunityLevel(params: {
    title: string;
    author: string;
    difficulty: CommunityDifficulty;
    description: string;
    level: LevelDef;
  }): CommunityLevelEntry {
    const cleanAuthor = params.author.trim().slice(0, 20) || 'ValetAce';
    const cleanTitle = params.title.trim().slice(0, 32) || params.level.name || 'Custom Deck';
    const cleanDesc = params.description.trim().slice(0, 120) || 'Custom parking garage puzzle.';
    this.data.authorNickname = cleanAuthor;

    const id = `comm_user_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    const levelCopy: LevelDef = {
      ...structuredClone(params.level),
      id,
      name: cleanTitle,
      subtitle: `By ${cleanAuthor} • ${cleanDesc}`,
      isCustom: true,
    };
    const entry: CommunityLevelEntry = {
      id,
      title: cleanTitle,
      author: cleanAuthor,
      difficulty: params.difficulty,
      description: cleanDesc,
      level: levelCopy,
      code: encodeLevelCode(levelCopy),
      ratingSum: 0,
      ratingCount: 0,
      plays: 0,
      createdAt: Date.now(),
      isPlayerPublished: true,
    };
    this.data.communityLevels.unshift(entry);
    if (this.data.communityLevels.length > 25) {
      this.data.communityLevels.length = 25;
    }
    this.save();
    return entry;
  }

  public deleteCommunityLevel(id: string): void {
    this.data.communityLevels = this.data.communityLevels.filter((c) => c.id !== id);
    delete this.data.communityRatings[id];
    delete this.data.communityPlaysById[id];
    this.save();
  }

  public rateCommunityLevel(id: string, stars: number): void {
    const clamped = Math.max(1, Math.min(5, Math.round(stars)));
    this.data.communityRatings[id] = clamped;
    this.save();
  }

  public incrementCommunityPlays(id: string): void {
    this.data.communityPlaysById[id] = (this.data.communityPlaysById[id] ?? 0) + 1;
    this.save();
  }

  public setAuthorNickname(name: string): void {
    const clean = name.trim().slice(0, 20);
    if (clean) {
      this.data.authorNickname = clean;
      this.save();
    }
  }

  public recordDailyScore(
    dateKey: string,
    totalMoves: number,
    totalTimeMs = 0,
    totalPar = 16
  ): DailyLeaderboardEntry[] {
    const cleanTime = Math.max(1000, Math.round(totalTimeMs || totalMoves * 2500));
    const prevBestMoves = this.data.dailyBestByDate[dateKey];
    const prevBestTime = this.data.dailyBestTimeByDate[dateKey];
    const isBetter =
      prevBestMoves === undefined ||
      totalMoves < prevBestMoves ||
      (totalMoves === prevBestMoves && (prevBestTime === undefined || cleanTime < prevBestTime));

    if (isBetter) {
      this.data.dailyBestByDate[dateKey] = totalMoves;
      this.data.dailyBestTimeByDate[dateKey] = cleanTime;
    }
    const bestMoves = this.data.dailyBestByDate[dateKey];
    const bestTime = this.data.dailyBestTimeByDate[dateKey] ?? cleanTime;

    this.data.dailyLeaderboard = this.data.dailyLeaderboard.filter(
      (e) => !(e.dateKey === dateKey && e.isPlayer)
    );
    this.data.dailyLeaderboard.push({
      name: `${(this.data.authorNickname || 'YOU').toUpperCase()} (YOU)`,
      region: 'LOCAL',
      totalMoves: bestMoves,
      totalTimeMs: bestTime,
      dateKey,
      isPlayer: true,
    });
    this.save();
    return this.getDailyLeaderboard(dateKey, totalPar);
  }

  public getDailyLeaderboard(dateKey: string, totalPar = 16): DailyLeaderboardEntry[] {
    const rivals = getDefaultDailyRivals(dateKey, totalPar);
    const saved = this.data.dailyLeaderboard.filter((e) => e.dateKey === dateKey);
    const merged = [...rivals, ...saved];
    merged.sort((a, b) => {
      if (a.totalMoves !== b.totalMoves) return a.totalMoves - b.totalMoves;
      return (a.totalTimeMs ?? 0) - (b.totalTimeMs ?? 0);
    });
    return merged;
  }

  public setMuted(muted: boolean): void {
    this.data.muted = muted;
    this.save();
  }

  public dispose(): void {
    if (this.unsubAutoSave) {
      this.unsubAutoSave();
      this.unsubAutoSave = undefined;
    }
  }
}
