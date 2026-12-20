import { PhotoFilterPreset } from './photoMode';
import { CommunityDifficulty, CommunityLevelEntry } from './communityHub';

export type Orientation = 'H' | 'V';
export type Direction = 'R' | 'L' | 'D' | 'U';
export type VehicleModelType = 'sport' | 'compact' | 'truck';

export interface VehicleDef {
  id: string;
  row: number;
  col: number;
  length: 2 | 3;
  orientation: Orientation;
  color: string;
  modelType: VehicleModelType;
  isHero?: boolean;
}

export interface VehicleState {
  id: string;
  row: number;
  col: number;
  length: 2 | 3;
  orientation: Orientation;
  color: string;
  modelType: VehicleModelType;
  isHero: boolean;
}

export interface GridPos {
  row: number;
  col: number;
}

export interface PortalPad {
  id: string;
  row: number;
  col: number;
  /** Base channel index (0 = Cyan, 1 = Amber) */
  baseChannel: 0 | 1;
}

export interface OneWayTile {
  row: number;
  col: number;
  dir: Direction;
}

export interface OilSlickDef {
  id: string;
  /** Patrol path of grid cells; shifts every `moveInterval` moves (ping-pong). */
  path: GridPos[];
  /** Moves between position shifts (default 2). */
  moveInterval?: number;
}

export interface SecurityGateDef {
  id: string;
  row: number;
  col: number;
  /** Visual barrier orientation ('H' or 'V') */
  orientation?: Orientation;
  /** Whether the gate starts locked on move 0 */
  startsLocked: boolean;
  /** If > 0, toggles locked/unlocked every N moves */
  toggleInterval?: number;
  /** Optional pressure-plate switch tile; occupied = gate unlocked */
  switchPos?: GridPos;
}

export interface HazardConeDef {
  id: string;
  row: number;
  col: number;
  /** Move count on which this cone spawns (default 0) */
  spawnOnMove?: number;
  /** If true (default), nudging into the cone knocks it clear */
  destructible?: boolean;
}

export interface HazardRuntimeState {
  moves: number;
  clearedConeIds: string[];
}

export interface LevelDef {
  id: string;
  number: number;
  chapter?: number;
  chapterName?: string;
  name: string;
  subtitle: string;
  gridSize: number;
  exitRow: number;
  par: number;
  vehicles: VehicleDef[];
  /** Paired portal pads; 2 pads = 1 pair, 4 pads = 2 pairs (index 0<->1, 2<->3 in phase 0; 0<->3, 2<->1 in phase 1) */
  portals: PortalPad[];
  /** If > 0, portal pairs swap links every N moves (e.g. 3) */
  portalSwapInterval: number;
  oneWayTiles: OneWayTile[];
  oilSlicks?: OilSlickDef[];
  securityGates?: SecurityGateDef[];
  hazardCones?: HazardConeDef[];
  hint?: string;
  isCustom?: boolean;
}

export interface MoveResult {
  moved: boolean;
  newRow: number;
  newCol: number;
  stepsMoved: number;
  warped: boolean;
  warpFrom?: GridPos;
  warpTo?: GridPos;
  warpChannel?: 0 | 1;
  warpDir?: 1 | -1;
  blockedByOneWay?: boolean;
  blockedByGate?: boolean;
  slippedOnOil?: boolean;
  passedOilSlick?: boolean;
  oilPos?: GridPos;
  knockedConeIds?: string[];
  knockedConePos?: GridPos;
  won: boolean;
}

export interface MoveSnapshot {
  vehicles: Array<{ id: string; row: number; col: number }>;
  moves: number;
  swapPhase: 0 | 1;
  gravityQuarterTurns: number;
  gravityShiftRemaining: number;
  clearedConeIds: string[];
  movedVehicleId: string;
  wasWarped: boolean;
  warpFrom?: GridPos;
  warpTo?: GridPos;
  warpChannel?: 0 | 1;
  portalSwapped: boolean;
  coopActivePlayer?: 1 | 2;
}

export interface GhostMoveEntry {
  /** Milliseconds elapsed since run start */
  t: number;
  /** Vehicle ID moved */
  id: string;
  /** Delta steps */
  d: number;
}

export interface GhostRunRecord {
  levelId: string;
  label: string;
  moves: number;
  timeMs: number;
  entries: GhostMoveEntry[];
  recordedAt: number;
}

export interface DailyLeaderboardEntry {
  name: string;
  totalMoves: number;
  totalTimeMs: number;
  region?: string;
  dateKey: string;
  isPlayer?: boolean;
}

export interface PlayerStats {
  totalWarps: number;
  totalRewinds: number;
  dailyCompleted: number;
  editorUsed: number;
  parClears: number;
  fastClears: number;
  scratchFreeClears: number;
  photosTaken: number;
  coopClears: number;
  communityPublished: number;
}

export type AchievementTier = 'bronze' | 'silver' | 'gold' | 'platinum';
export type AchievementCategory = 'mastery' | 'campaign' | 'modes' | 'community';

export interface AchievementBadgeDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  accent: 'cyan' | 'amber' | 'green' | 'violet' | 'red';
  tier: AchievementTier;
  category: AchievementCategory;
  target: number;
}

export interface AchievementProgress {
  current: number;
  target: number;
  unlocked: boolean;
  unlockedAt?: number;
  percent: number;
}

export type LicensePlateBadgeId = 'US' | 'JP' | 'UK' | 'EU' | 'DE' | 'FR' | 'CA' | 'QV';

export interface LicensePlateConfig {
  text: string;
  badge: LicensePlateBadgeId;
}

export interface PaintShopSave {
  unlockedPaints: string[];
  unlockedRims: string[];
  unlockedDecals: string[];
  equippedPaint: string;
  equippedRim: string;
  equippedDecal: string;
  applyToFleet: boolean;
  spentStars: number;
  licensePlate: LicensePlateConfig;
}

export interface CareerMissionRecord {
  stars: number;
  bestMoves: number;
  bestTimeMs: number;
  completedAt: number;
}

export interface CareerSaveData {
  completedMissions: Record<string, CareerMissionRecord>;
  unlockedRewards: string[];
  highestTierUnlocked: number;
}

export type RadioStationId = 'lofi_garage' | 'smooth_jazz' | 'synthwave_valet';

export type LightingPreference = 'auto' | 'day' | 'evening';
export type LightingMode = 'day' | 'evening';
export type WeatherMode = 'drizzle' | 'mist' | 'off';

export interface SaveData {
  schemaVersion: number;
  starsByLevel: Record<string, number>;
  bestMovesByLevel: Record<string, number>;
  ghostsByLevel: Record<string, GhostRunRecord>;
  dailyBestByDate: Record<string, number>;
  dailyBestTimeByDate: Record<string, number>;
  dailyLeaderboard: DailyLeaderboardEntry[];
  customLevels: LevelDef[];
  communityLevels: CommunityLevelEntry[];
  communityRatings: Record<string, number>;
  communityPlaysById: Record<string, number>;
  authorNickname: string;
  unlockedBadges: Record<string, number>;
  stats: PlayerStats;
  paintShop: PaintShopSave;
  career: CareerSaveData;
  radioStation: RadioStationId;
  coopBestScoreByLevel: Record<string, number>;
  lightingPreference: LightingPreference;
  weatherMode: WeatherMode;
  muted: boolean;
}

export type GameMode =
  | 'campaign'
  | 'career'
  | 'daily'
  | 'custom_play'
  | 'community_play'
  | 'editor_test'
  | 'coop';
export type ScreenState = 'title' | 'playing' | 'level_complete' | 'editor' | 'gameover';

export type EditorToolType =
  | 'erase'
  | 'hero'
  | 'compact'
  | 'truck'
  | 'portal_0'
  | 'portal_1'
  | 'oneway'
  | 'oil_slick'
  | 'security_gate'
  | 'hazard_cone';

export interface EditorToolConfig {
  tool: EditorToolType;
  orientation: Orientation;
  color: string;
  oneWayDir: Direction;
  oilMoveInterval: number;
  gateToggleInterval: number;
  coneSpawnOnMove: number;
}

export type MusicTrackId = RadioStationId;

export interface GameStateSnapshot {
  screen: ScreenState;
  mode: GameMode;
  levelId: string;
  levelIndex: number;
  totalLevels: number;
  moves: number;
  par: number;
  rewindCount: number;
  score: number;
  availableStars: number;
  starsEarned: number;
  swapPhase: 0 | 1;
  movesUntilSwap: number;
  gravityShiftDeg: number;
  gravityShiftRemaining: number;
  totalWarps: number;
  unlockedBadges: string[];
  dailyStage: number;
  dailyTotalMoves: number;
  dailyTotalTimeMs: number;
  dailyDateKey: string;
  ghostRaceActive: boolean;
  ghostLabel: string;
  runTimeMs: number;
  musicTrack: MusicTrackId;
  lightingMode: LightingMode;
  lightingPreference: LightingPreference;
  weatherMode: WeatherMode;
  atmosphereFlicker: number;
  trophyProgress: {
    unlocked: number;
    total: number;
    tiers: Record<AchievementTier, { unlocked: number; total: number }>;
  };
  photoModeActive: boolean;
  photoFilter: PhotoFilterPreset;
  communityLevelCount: number;
  paintShop: {
    equippedPaint: string;
    equippedRim: string;
    equippedDecal: string;
    applyToFleet: boolean;
    availableStars: number;
    licensePlate: LicensePlateConfig;
  };
  career: {
    activeMissionId: string | null;
    completedCount: number;
    totalCount: number;
    highestTierUnlocked: number;
    rankTitle: string;
    moveLimit: number | null;
    timeRemaining: number | null;
    isBoss: boolean;
  };
  radioStation: RadioStationId;
  coop: {
    active: boolean;
    activePlayer: 1 | 2;
    timeRemaining: number;
    timeLimit: number;
    p1Moves: number;
    p2Moves: number;
    teamScore: number;
  };
  activeHazards: {
    oilSlicks: number;
    securityGates: number;
    hazardCones: number;
  };
  cinematicMode: string;
  lives: number;
  player: { row: number; col: number; won: boolean };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  loadLevel(index: number): void;
  startCoop(index?: number): void;
  startDaily(dateKey?: string): void;
  openCareerCampaign(): void;
  startCareerMission(missionId: string): void;
  openDailyChallenge(): void;
  openCommunityHub(): void;
  togglePhotoMode(enable?: boolean): void;
  moveVehicle(vehicleId: string, deltaSteps: number): MoveResult | null;
  undo(): void;
  rewind(): void;
  reset(): void;
  openEditor(): void;
  openBadges(): void;
  openPaintShop(): void;
  setLicensePlate(text: string, badge?: LicensePlateBadgeId): void;
  setLightingMode(pref: LightingPreference): void;
  setWeatherMode(mode: WeatherMode): void;
  cycleWeatherMode(): WeatherMode;
  openGhostModal(): void;
  toggleGhostRace(enable?: boolean): void;
  exportGhostCode(): string | null;
  importGhostCode(code: string): { ok: boolean; message: string };
  getUnlockedBadges(): string[];
  getLevelCount(): number;
  cycleMusicTrack(): MusicTrackId;
  setMusicTrack(track: MusicTrackId): void;
}

export type { CommunityDifficulty, CommunityLevelEntry, PhotoFilterPreset };

declare global {
  interface Window {
    game?: GameHandle;
    pillowfort?: {
      storage?: {
        get<T>(key: string, defaultValue: T): Promise<T>;
        set(key: string, value: unknown): Promise<void>;
        delete(key: string): Promise<void>;
        onAutoSave?(cb: () => Record<string, unknown>, opts?: { intervalMs?: number }): () => void;
      };
      gamepad?: {
        setControls?(config: unknown): void;
      };
      multiplayer?: unknown;
    };
  }
}
