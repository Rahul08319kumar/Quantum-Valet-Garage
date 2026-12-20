import {
  AchievementBadgeDef,
  AchievementCategory,
  CareerSaveData,
  CommunityDifficulty,
  CommunityLevelEntry,
  DailyLeaderboardEntry,
  Direction,
  EditorToolConfig,
  EditorToolType,
  GameMode,
  GhostRunRecord,
  LevelDef,
  LicensePlateBadgeId,
  LightingMode,
  LightingPreference,
  Orientation,
  PaintShopSave,
  RadioStationId,
  SaveData,
  WeatherMode,
} from './types';
import { CAMPAIGN_CHAPTERS, CAR_PALETTE } from './levels';
import {
  ACHIEVEMENT_BADGES,
  CATEGORY_LABELS,
  getBadgeProgress,
  getTrophySummary,
  TIER_META,
} from './achievements';
import { formatGhostTime } from './ghostCodec';
import {
  DECAL_STYLES,
  DEFAULT_LICENSE_PLATE,
  LICENSE_PLATE_BADGES,
  PAINT_FINISHES,
  renderLicensePlateCanvas,
  RIM_STYLES,
  sanitizeLicensePlateText,
} from './paintShop';
import {
  CAREER_MISSIONS,
  CAREER_TIERS,
  CareerMissionDef,
  getCareerSummary,
  getCareerTierMissions,
  isCareerTierUnlocked,
} from './careerCampaign';
import { RADIO_STATIONS } from './audio';
import {
  DEFAULT_PHOTO_SETTINGS,
  getStickerDataUrl,
  getStickerDef,
  PHOTO_PRESETS,
  PHOTO_STICKERS,
  PhotoFilterPreset,
  PhotoModeSettings,
  PhotoStickerKind,
  PlacedSticker,
} from './photoMode';
import {
  CommunityFilterState,
  DIFFICULTY_META,
  mergeAndFilterCommunityLevels,
} from './communityHub';
import { getStrings } from './i18n';

export interface UICallbacks {
  onPlayCampaign: () => void;
  onOpenCareerCampaign: () => void;
  onStartCareerMission: (mission: CareerMissionDef) => void;
  onStartCoop: (index?: number) => void;
  onStartDailySet: () => void;
  onOpenDailyChallenge: () => void;
  onSelectLevel: (index: number, coop: boolean) => void;
  onPlayCustomLevel: (level: LevelDef) => void;
  onEditCustomLevel: (level: LevelDef) => void;
  onDeleteCustomLevel: (levelId: string) => void;
  onOpenEditor: () => void;
  onBackToEditor: () => void;
  onRewind: () => void;
  onReset: () => void;
  onNextLevel: () => void;
  onToggleMute: () => void;
  onRequestHint: () => void;
  onRequestRewardedContinue: () => void;
  onCycleMusicTrack: () => void;
  onSelectRadioStation: (station: RadioStationId) => void;
  onToggleLighting: () => void;
  onCycleWeather: () => void;
  onOpenPaintShop: () => void;
  onClosePaintShop: () => void;
  onPaintShopSelectItem: (category: 'paint' | 'rim' | 'decal', itemId: string, cost: number) => void;
  onPaintShopToggleFleet: () => void;
  onLicensePlateChange: (text: string, badge: LicensePlateBadgeId) => void;
  onOpenLeaderboard: () => void;
  onOpenBadges: () => void;
  onOpenGhostModal: () => void;
  onToggleGhostRace: () => void;
  onExportGhostCode: () => string | null;
  onImportGhostCode: (code: string) => { ok: boolean; message: string };
  onClickSound: () => void;
  // Photo Mode callbacks
  onOpenPhotoMode: () => void;
  onClosePhotoMode: () => void;
  onPhotoSettingsChange: (settings: PhotoModeSettings) => void;
  onPhotoResetCamera: () => void;
  onPhotoTakeSnapshot: (stickers: PlacedSticker[]) => void;
  // Community Hub callbacks
  onOpenCommunityHub: () => void;
  onPlayCommunityLevel: (entry: CommunityLevelEntry) => void;
  onRemixCommunityLevel: (entry: CommunityLevelEntry) => void;
  onRateCommunityLevel: (entryId: string, stars: number) => void;
  onDeleteCommunityLevel: (entryId: string) => void;
  onOpenPublishModal: () => void;
  onPublishCommunityLevel: (params: {
    title: string;
    author: string;
    difficulty: CommunityDifficulty;
    description: string;
  }) => { ok: boolean; message: string };
  // Editor callbacks
  onEditorToolChange: (cfg: EditorToolConfig) => void;
  onEditorNameChange: (name: string) => void;
  onEditorParChange: (par: number) => void;
  onEditorSwapToggle: (enabled: boolean) => void;
  onEditorVerify: () => void;
  onEditorTest: () => void;
  onEditorSave: () => void;
  onEditorClear: () => void;
  onEditorExit: () => void;
  onEditorExportCode: () => string;
  onEditorImportCode: (code: string) => { ok: boolean; message: string };
}

const EDITOR_SWATCHES = [
  CAR_PALETTE.COBALT,
  CAR_PALETTE.MINT,
  CAR_PALETTE.AMBER,
  CAR_PALETTE.VIOLET,
  CAR_PALETTE.CORAL,
  CAR_PALETTE.PEARL,
  CAR_PALETTE.TEAL,
  CAR_PALETTE.LIME,
];

export class GameUI {
  private root: HTMLElement;
  private cb: UICallbacks;

  private rewindFlashEl!: HTMLElement;
  private shutterFlashEl!: HTMLElement;
  private snapshotToastEl!: HTMLElement;
  private snapshotToastTimer: number | null = null;
  private gravityCueEl!: HTMLElement;
  private gravityCueTextEl!: HTMLElement;
  private gravityCueTimer: number | null = null;
  private titleOverlay!: HTMLElement;
  private hudBar!: HTMLElement;
  private bottomTip!: HTMLElement;
  private lvlBadgeEl!: HTMLElement;
  private lvlNameEl!: HTMLElement;
  private movesValEl!: HTMLElement;
  private parValEl!: HTMLElement;
  private swapPillEl!: HTMLElement;
  private swapCountEl!: HTMLElement;
  private gravityPillEl!: HTMLElement;
  private gravityLabelEl!: HTMLElement;
  private ghostPillEl!: HTMLElement;
  private ghostPillTextEl!: HTMLElement;
  private coopTurnPillEl!: HTMLElement;
  private coopTurnTextEl!: HTMLElement;
  private coopTimerPillEl!: HTMLElement;
  private coopTimerTextEl!: HTMLElement;
  private dailyBannerEl!: HTMLElement;
  private muteBtnEl!: HTMLButtonElement;
  private hintBtnEl!: HTMLButtonElement;
  private ytToastEl!: HTMLElement;
  private ytToastTimer: number | null = null;
  private musicBtnEl!: HTMLButtonElement;
  private lightingBtnEl!: HTMLButtonElement;
  private weatherBtnEl!: HTMLButtonElement;
  private paintShopBtnEl!: HTMLButtonElement;
  private photoBtnEl!: HTMLButtonElement;
  private rewindBtnEl!: HTMLButtonElement;
  private rewindBadgeEl!: HTMLElement;
  private backToEditorBtnEl!: HTMLButtonElement;
  private hudEditorBtnEl!: HTMLButtonElement;
  private hudBadgesBtnEl!: HTMLButtonElement;
  private hudGhostBtnEl!: HTMLButtonElement;
  private titleBadgesBtnEl!: HTMLButtonElement;

  // Photo Mode UI elements & state
  private photoOverlay!: HTMLElement;
  private photoStickerLayer!: HTMLElement;
  private photoDofFocusInput!: HTMLInputElement;
  private photoDofFocusValEl!: HTMLElement;
  private photoDofBlurInput!: HTMLInputElement;
  private photoDofBlurValEl!: HTMLElement;
  private photoExposureInput!: HTMLInputElement;
  private photoExposureValEl!: HTMLElement;
  private photoPresetsRow!: HTMLElement;
  private photoStickersRow!: HTMLElement;
  private photoStickerEditBar!: HTMLElement;
  private photoSettings: PhotoModeSettings = { ...DEFAULT_PHOTO_SETTINGS };
  private placedStickers: PlacedSticker[] = [];
  private selectedStickerUid: string | null = null;
  private draggingStickerUid: string | null = null;

  // Editor UI elements
  private editorTopBar!: HTMLElement;
  private editorDock!: HTMLElement;
  private edNameInput!: HTMLInputElement;
  private edParInput!: HTMLInputElement;
  private edSwapBtn!: HTMLButtonElement;
  private edStatusEl!: HTMLElement;
  private edOriBtn!: HTMLButtonElement;
  private edDirBtn!: HTMLButtonElement;
  private edOilOptBtn!: HTMLButtonElement;
  private edGateOptBtn!: HTMLButtonElement;
  private edConeOptBtn!: HTMLButtonElement;
  private edHazardCountsEl!: HTMLElement;
  private editorTool: EditorToolConfig = {
    tool: 'compact',
    orientation: 'H',
    color: CAR_PALETTE.COBALT,
    oneWayDir: 'R',
    oilMoveInterval: 2,
    gateToggleInterval: 2,
    coneSpawnOnMove: 0,
  };

  // Modals
  private modalBackdrop!: HTMLElement;
  private levelModal!: HTMLElement;
  private levelSelectCoop = false;
  private lvlModeSoloBtn!: HTMLButtonElement;
  private lvlModeCoopBtn!: HTMLButtonElement;
  private chapterTabsEl!: HTMLElement;
  private levelGridEl!: HTMLElement;
  private totalStarsEl!: HTMLElement;
  private activeChapterTab: number | 'custom' = 1;
  private cachedLevels: LevelDef[] = [];
  private cachedSave: SaveData | null = null;
  private cachedActiveIndex = 0;

  private paintShopModal!: HTMLElement;
  private paintShopStarsEl!: HTMLElement;
  private paintShopPaintsEl!: HTMLElement;
  private paintShopRimsEl!: HTMLElement;
  private paintShopDecalsEl!: HTMLElement;
  private paintShopFleetBtn!: HTMLButtonElement;
  private paintShopLightBtn!: HTMLButtonElement;
  private paintShopStatusEl!: HTMLElement;
  private paintShopTabCosmeticsBtn!: HTMLButtonElement;
  private paintShopTabPlateBtn!: HTMLButtonElement;
  private paintShopCosmeticsBody!: HTMLElement;
  private paintShopPlateBody!: HTMLElement;
  private platePreviewCanvas!: HTMLCanvasElement;
  private plateTextInput!: HTMLInputElement;
  private plateBadgesGrid!: HTMLElement;
  private activePaintShopTab: 'cosmetics' | 'plate' = 'cosmetics';
  private activePlateBadge: LicensePlateBadgeId = DEFAULT_LICENSE_PLATE.badge;
  private activePlateText: string = DEFAULT_LICENSE_PLATE.text;

  // Story-Driven Valet Career Campaign UI
  private careerModal!: HTMLElement;
  private careerRankTitleEl!: HTMLElement;
  private careerStarsPillEl!: HTMLElement;
  private careerProgressPillEl!: HTMLElement;
  private careerTierTabsEl!: HTMLElement;
  private careerTierDescEl!: HTMLElement;
  private careerMissionsGridEl!: HTMLElement;
  private activeCareerTier: 1 | 2 | 3 | 4 = 1;
  private cachedCareerSave: CareerSaveData | null = null;
  private careerHudStripEl!: HTMLElement;
  private careerHudAvatarEl!: HTMLElement;
  private careerHudVipEl!: HTMLElement;
  private careerHudMovesEl!: HTMLElement;
  private careerHudTimerEl!: HTMLElement;
  private winCareerBoxEl!: HTMLElement;
  private winCareerQuoteEl!: HTMLElement;
  private winCareerUnlockEl!: HTMLElement;

  // In-Game Valet Radio Station Dial UI
  private radioPopoverEl!: HTMLElement;
  private radioKnobEl!: HTMLElement;
  private radioFreqEl!: HTMLElement;
  private radioNowTitleEl!: HTMLElement;
  private radioNowSubEl!: HTMLElement;
  private radioStationsListEl!: HTMLElement;
  private radioEqDotEl!: HTMLElement;
  private currentRadioStation: RadioStationId = 'lofi_garage';

  private dailyModal!: HTMLElement;
  private dailyListEl!: HTMLElement;
  private dailySummaryEl!: HTMLElement;
  private dailySeedBadgeEl!: HTMLElement;
  private dailyResetTimerEl!: HTMLElement;

  // Community Hub & Publish Modals
  private communityModal!: HTMLElement;
  private communitySearchInput!: HTMLInputElement;
  private communitySortSelect!: HTMLSelectElement;
  private communityTabsEl!: HTMLElement;
  private communityGridEl!: HTMLElement;
  private communityCountEl!: HTMLElement;
  private communityFilter: CommunityFilterState = {
    search: '',
    difficulty: 'all',
    sort: 'top_rated',
  };

  private publishModal!: HTMLElement;
  private publishTitleInput!: HTMLInputElement;
  private publishAuthorInput!: HTMLInputElement;
  private publishDiffSelect!: HTMLSelectElement;
  private publishDescInput!: HTMLInputElement;
  private publishCodePreview!: HTMLTextAreaElement;
  private publishStatusEl!: HTMLElement;

  private badgesModal!: HTMLElement;
  private badgesGridEl!: HTMLElement;
  private badgesSummaryEl!: HTMLElement;
  private badgesTierBarEl!: HTMLElement;
  private badgesTabsEl!: HTMLElement;
  private badgeFilter: 'all' | AchievementCategory = 'all';
  private cachedBadgeCampaignIds = new Set<string>();

  private ghostModal!: HTMLElement;
  private ghostPbInfoEl!: HTMLElement;
  private ghostToggleBtn!: HTMLButtonElement;
  private ghostCopyBtn!: HTMLButtonElement;
  private ghostCodeInput!: HTMLTextAreaElement;
  private ghostStatusEl!: HTMLElement;

  private badgeToastEl!: HTMLElement;
  private badgeToastIconEl!: HTMLElement;
  private badgeToastKickerEl!: HTMLElement;
  private badgeToastTitleEl!: HTMLElement;
  private badgeToastDescEl!: HTMLElement;
  private toastQueue: AchievementBadgeDef[] = [];
  private toastTimer: number | null = null;

  private winModal!: HTMLElement;
  private winKickerEl!: HTMLElement;
  private winTitleEl!: HTMLElement;
  private winStarsEl!: HTMLElement;
  private winStatsEl!: HTMLElement;
  private winRateBoxEl!: HTMLElement;
  private winRateStarsEl!: HTMLElement;
  private winNextBtn!: HTMLButtonElement;
  private winReplayBtn!: HTMLButtonElement;
  private winRewardBtn!: HTMLButtonElement;
  private winGhostBtn!: HTMLButtonElement;
  private activeCommunityWinId: string | null = null;

  private shareModal!: HTMLElement;
  private shareCodeInput!: HTMLTextAreaElement;
  private shareStatusEl!: HTMLElement;

  constructor(root: HTMLElement, callbacks: UICallbacks) {
    this.root = root;
    this.cb = callbacks;
    this.renderMarkup();
    this.bindEvents();
  }

  private renderMarkup(): void {
    this.root.innerHTML = `
      <!-- REWIND TEMPORAL FLASH -->
      <div id="rewind-flash" class="rewind-flash"></div>

      <!-- PHOTO MODE SHUTTER FLASH & SNAPSHOT TOAST -->
      <div id="shutter-flash" class="shutter-flash"></div>
      <div id="snapshot-toast" class="snapshot-toast">📷 SNAPSHOT SAVED TO DOWNLOADS!</div>
      <div id="yt-toast" class="yt-toast" role="status" aria-live="polite"></div>

      <!-- GRAVITY SHIFT VISUAL CUE BANNER -->
      <div id="gravity-cue" class="gravity-cue">
        <span>&#10227;</span>
        <span id="gravity-cue-text">GRAVITY SHIFT 90&deg;</span>
      </div>

      <!-- ACHIEVEMENT UNLOCK TOAST -->
      <div id="badge-toast" class="badge-toast">
        <div id="badge-toast-icon" class="badge-toast-icon">🏆</div>
        <div>
          <div id="badge-toast-kicker" class="badge-toast-kicker">TROPHY UNLOCKED</div>
          <div id="badge-toast-title" class="badge-toast-title">First Valet</div>
          <div id="badge-toast-desc" class="badge-toast-desc">Clear your first campaign deck.</div>
        </div>
      </div>

      <!-- DEDICATED PHOTO MODE OVERLAY -->
      <div id="photo-overlay" class="photo-overlay hidden">
        <div class="photo-viewfinder">
          <span class="photo-vf-corner photo-vf-tl"></span>
          <span class="photo-vf-corner photo-vf-tr"></span>
          <span class="photo-vf-corner photo-vf-bl"></span>
          <span class="photo-vf-corner photo-vf-br"></span>
        </div>

        <div id="photo-sticker-layer" class="photo-sticker-layer"></div>

        <div class="photo-top-bar">
          <div class="hud-left">
            <div class="hud-plate">
              <span class="lvl-badge">📷 PHOTO STUDIO</span>
              <span class="lvl-name">Free Orbit &bull; DoF &bull; Stickers</span>
            </div>
            <span class="photo-hint-pill">Drag to Orbit &bull; Right-Drag to Pan &bull; Scroll to Zoom</span>
          </div>
          <div class="hud-right">
            <button id="photo-btn-reset-cam" class="hud-btn">RESET CAM</button>
            <button id="photo-btn-snapshot" class="btn btn-green btn-sm">📷 TAKE SNAPSHOT</button>
            <button id="photo-btn-exit" class="hud-btn">✕ EXIT [P]</button>
          </div>
        </div>

        <div class="photo-dock">
          <div class="photo-sliders-grid">
            <div class="photo-slider-box">
              <div class="photo-slider-head"><span>DOF FOCUS</span><span id="photo-dof-focus-val">52%</span></div>
              <input id="photo-dof-focus" class="photo-range" type="range" min="10" max="90" value="52" />
            </div>
            <div class="photo-slider-box">
              <div class="photo-slider-head"><span>DOF BLUR</span><span id="photo-dof-blur-val">25%</span></div>
              <input id="photo-dof-blur" class="photo-range" type="range" min="0" max="100" value="25" />
            </div>
            <div class="photo-slider-box">
              <div class="photo-slider-head"><span>EXPOSURE</span><span id="photo-exposure-val">1.08</span></div>
              <input id="photo-exposure" class="photo-range" type="range" min="55" max="175" value="108" />
            </div>
          </div>

          <div class="photo-dock-tabs">
            <div id="photo-presets-row" class="photo-presets-row">
              <span style="font-size:11px;color:#94a3b8;font-weight:700;letter-spacing:0.1em;margin-right:2px;">FILTER:</span>
              ${PHOTO_PRESETS.map(
                (p, idx) =>
                  `<button class="ed-tool-btn ${idx === 0 ? 'active' : ''}" data-photo-preset="${p.id}">${p.label}</button>`
              ).join('')}
            </div>
            <div id="photo-sticker-edit-bar" class="photo-sticker-edit-bar hidden">
              <span style="color:#00e8ff;font-weight:700;">STICKER:</span>
              <button id="photo-st-smaller" class="ed-tool-btn" style="padding:4px 8px;">− SIZE</button>
              <button id="photo-st-larger" class="ed-tool-btn" style="padding:4px 8px;">+ SIZE</button>
              <button id="photo-st-rot-l" class="ed-tool-btn" style="padding:4px 8px;">↺</button>
              <button id="photo-st-rot-r" class="ed-tool-btn" style="padding:4px 8px;">↻</button>
              <button id="photo-st-del" class="ed-tool-btn active-red" style="padding:4px 8px;">REMOVE</button>
              <button id="photo-st-clear" class="ed-tool-btn" style="padding:4px 8px;">CLEAR ALL</button>
            </div>
          </div>

          <div id="photo-stickers-row" class="photo-stickers-row">
            <span style="font-size:11px;color:#94a3b8;font-weight:700;letter-spacing:0.1em;margin-right:2px;">STAMP STICKER:</span>
            ${PHOTO_STICKERS.map(
              (s) =>
                `<button class="photo-sticker-btn" data-add-sticker="${s.id}"><span class="photo-sticker-dot" style="background:${s.accent}"></span>${s.label}</button>`
            ).join('')}
          </div>
        </div>
      </div>

      <!-- TITLE OVERLAY (transparent over live 3D garage) -->
      <div id="title-overlay" class="overlay title-overlay">
        <div class="title-card">
          <div class="title-kicker">64-LEVEL 3D PORTAL PUZZLE &bull; DAILY CHALLENGE &bull; COMMUNITY HUB &bull; PHOTO MODE</div>
          <h1 class="title-logo">QUANTUM VALET<span class="accent-red"> GARAGE</span></h1>
          <p class="title-sub">Slide vehicles through gravity-shifting portals, compete on the Daily Seeded Global Leaderboard, browse Community Puzzles, or snap studio shots in Photo Mode.</p>
          <div class="title-actions">
            <button id="btn-play" class="btn btn-primary">PLAY 64 DECKS</button>
            <button id="btn-title-career" class="btn btn-secondary">★ CAREER CAMPAIGN</button>
            <button id="btn-title-daily" class="btn btn-green">DAILY CHALLENGE</button>
            <button id="btn-title-community" class="btn btn-violet">COMMUNITY HUB</button>
            <button id="btn-title-coop" class="btn btn-ghost">CO-OP 2P</button>
            <button id="btn-title-paint" class="btn btn-ghost">PAINT SHOP</button>
            <button id="btn-title-editor" class="btn btn-ghost">LEVEL EDITOR</button>
            <button id="btn-title-badges" class="btn btn-ghost">BADGES</button>
          </div>
          <div class="title-legend">
            <span><i class="dot dot-red"></i>Free Red Car</span>
            <span><i class="dot dot-amber"></i>VIP Career &amp; Boss Garages</span>
            <span><i class="dot dot-cyan"></i>Custom License Plates</span>
            <span><i class="dot dot-violet"></i>Valet Radio Dial</span>
          </div>
        </div>
      </div>

      <!-- IN-GAME HUD -->
      <div id="hud-bar" class="hud-bar hidden">
        <div class="hud-left">
          <div class="hud-plate level-plate">
            <span id="hud-lvl-badge" class="lvl-badge">LVL 1</span>
            <span id="hud-lvl-name" class="lvl-name">Valet Warmup</span>
          </div>
          <div id="hud-daily-banner" class="hud-pill daily-pill hidden">DAILY 1/3 &bull; TOTAL: 0</div>
          <div id="hud-career-strip" class="career-hud-strip hidden">
            <span id="hud-career-avatar" class="career-hud-avatar">👑</span>
            <span id="hud-career-vip">Countess Evelyn</span>
            <span id="hud-career-moves" class="career-limit-pill hidden">0 / 8 MOVES</span>
            <span id="hud-career-timer" class="career-limit-pill hidden">01:00.0</span>
          </div>
        </div>

        <div class="hud-center">
          <div class="hud-plate stats-plate">
            <div class="stat-item">
              <span class="stat-label">MOVES</span>
              <span id="hud-moves" class="stat-val">0</span>
            </div>
            <div class="stat-divider"></div>
            <div class="stat-item">
              <span class="stat-label">PAR</span>
              <span id="hud-par" class="stat-val par-val">4</span>
            </div>
          </div>
          <div id="hud-coop-turn" class="coop-pill coop-turn-p1 hidden">
            <span class="coop-dot"></span>
            <span id="hud-coop-turn-text">PLAYER 1 TURN</span>
          </div>
          <div id="hud-coop-timer" class="coop-pill coop-timer-pill hidden">
            <span>&#9201;</span>
            <span id="hud-coop-timer-text">01:30.0</span>
          </div>
          <div id="hud-swap-pill" class="hud-pill swap-pill hidden">
            <span class="swap-dot"></span>
            <span>SWAP IN <strong id="hud-swap-count">3</strong></span>
          </div>
          <div id="hud-gravity-pill" class="hud-pill gravity-pill hidden">
            <span class="gravity-dot"></span>
            <span id="hud-gravity-label">GRAVITY 90&deg;</span>
          </div>
          <div id="hud-ghost-pill" class="hud-pill ghost-pill hidden">
            <span class="ghost-dot"></span>
            <span id="hud-ghost-text">GHOST 00:00.0</span>
          </div>
        </div>

        <div class="hud-right">
          <button id="btn-back-editor" class="hud-btn hud-btn-green hidden" title="Return to Level Editor">EDIT DECK</button>
          <button id="btn-hint" class="hud-btn hud-btn-hint" title="Watch an optional rewarded ad for the optimal next move">🎬 HINT</button>
          <button id="btn-rewind" class="hud-btn hud-btn-rewind" title="Rewind Time Step (Z / Backspace)">
            <span>&#8634; REWIND</span>
            <span id="hud-rewind-badge" class="rewind-badge">0</span>
          </button>
          <button id="btn-reset" class="hud-btn" title="Reset Level (R)">RESET</button>
          <button id="btn-career-hud" class="hud-btn hud-btn-accent" title="Valet Career Campaign & Boss Garages">★ CAREER</button>
          <button id="btn-photo-mode" class="hud-btn hud-btn-photo" title="Open Photo Mode Studio (P)">📷 PHOTO</button>
          <button id="btn-paint-shop" class="hud-btn hud-btn-paint" title="Garage Paint Shop & Custom License Plates">PAINT SHOP</button>
          <button id="btn-lighting" class="hud-btn" title="Toggle Evening / Night Garage Headlights (N)">☀ DAY</button>
          <button id="btn-weather" class="hud-btn hud-btn-weather-rain" title="Cycle Garage Weather: Drizzle / Mist / Clear (W)">🌧 RAIN</button>
          <button id="btn-ghost-race" class="hud-btn" title="Ghost Race Mode & Friend Codes">GHOST</button>
          <button id="btn-levels" class="hud-btn" title="64 Levels, Co-op 2P, Bonus Pack & Custom Decks">LEVELS</button>
          <button id="btn-community" class="hud-btn" title="Browse & Rate Community Puzzles">HUB</button>
          <button id="btn-hud-editor" class="hud-btn" title="Custom Level Editor">EDITOR</button>
          <button id="btn-daily" class="hud-btn hud-btn-accent" title="Daily Seeded Challenge & Global Leaderboard">DAILY</button>
          <button id="btn-badges" class="hud-btn" title="Valet Trophy Room & Achievement Badges">🏆 TROPHIES</button>
          <div id="radio-widget" class="radio-widget">
            <button id="btn-music" class="hud-btn hud-btn-radio" title="Open Valet Radio Station Dial (T to quick-tune)">
              <span id="radio-eq-dot" class="radio-eq-dot"></span>
              <span id="btn-music-label">📻 88.5 LO-FI</span>
            </button>
            <div id="radio-popover" class="radio-popover hidden">
              <div class="radio-dial-header">
                <span class="radio-dial-kicker">VALET RADIO TUNER</span>
                <span id="radio-freq-readout" class="radio-freq-readout">88.5 FM</span>
              </div>
              <div class="radio-tuner-visual">
                <div id="radio-knob" class="radio-knob" title="Click dial to tune next station (T)"></div>
                <div class="radio-now-playing">
                  <div id="radio-now-title" class="radio-now-title">Lo-Fi Garage Beats</div>
                  <div id="radio-now-sub" class="radio-now-sub">Dusty Rhodes chords &amp; chilled subterranean beats</div>
                </div>
              </div>
              <div id="radio-station-list" class="radio-station-list">
                ${RADIO_STATIONS.map(
                  (st) => `
                    <button class="radio-station-btn" data-radio-station="${st.id}">
                      <span>${st.name}</span>
                      <span class="radio-station-freq">${st.freq}</span>
                    </button>
                  `
                ).join('')}
              </div>
            </div>
          </div>
          <button id="btn-mute" class="hud-btn" title="Toggle Sound (M)">SFX ON</button>
        </div>
      </div>

      <div id="bottom-tip" class="bottom-tip hidden">
        Drag cars along their axis &bull; <strong class="accent-violet">Z</strong> Rewind &bull; <strong class="accent-cyan">P</strong> Photo &bull; <strong class="accent-cyan">N</strong> Night &bull; <strong class="accent-cyan">W</strong> Weather &bull; Free the <strong class="accent-red">Red Car</strong>
      </div>

      <!-- 3D LEVEL EDITOR TOP BAR -->
      <div id="editor-top-bar" class="editor-top-bar hidden">
        <div class="hud-plate">
          <span class="lvl-badge">3D EDITOR</span>
          <input id="ed-name-input" class="ed-input ed-name-input" type="text" maxlength="28" value="My Quantum Deck" aria-label="Level Name" />
          <label style="font-size:11px;color:#94a3b8;font-weight:700;">PAR
            <input id="ed-par-input" class="ed-input ed-par-input" type="number" min="1" max="99" value="5" />
          </label>
          <button id="ed-swap-btn" class="ed-tool-btn" title="Toggle 3-Move Portal Swapping (requires 4 portals)">SWAP /3: OFF</button>
        </div>
        <div class="hud-right">
          <span id="ed-status" class="ed-status">Click grid cells to build your puzzle</span>
          <button id="ed-btn-verify" class="hud-btn hud-btn-accent">VERIFY &amp; PAR</button>
          <button id="ed-btn-test" class="hud-btn hud-btn-green">TEST LIVE</button>
          <button id="ed-btn-save" class="hud-btn">SAVE</button>
          <button id="ed-btn-publish" class="hud-btn hud-btn-photo">PUBLISH TO HUB</button>
          <button id="ed-btn-hub" class="hud-btn">COMMUNITY HUB</button>
          <button id="ed-btn-share" class="hud-btn hud-btn-rewind">SHARE CODE</button>
          <button id="ed-btn-clear" class="hud-btn">CLEAR</button>
          <button id="ed-btn-exit" class="hud-btn">EXIT</button>
        </div>
      </div>

      <!-- 3D LEVEL EDITOR BOTTOM TOOL DOCK -->
      <div id="editor-dock" class="editor-dock hidden">
        <div class="editor-row">
          <div class="editor-group" id="ed-tools-group">
            <button class="ed-tool-btn" data-tool="hero">RED HERO (2)</button>
            <button class="ed-tool-btn active" data-tool="compact">CAR (2)</button>
            <button class="ed-tool-btn" data-tool="truck">TRUCK (3)</button>
            <button class="ed-tool-btn" data-tool="portal_0">CYAN PORTAL</button>
            <button class="ed-tool-btn" data-tool="portal_1">AMBER PORTAL</button>
            <button class="ed-tool-btn" data-tool="oneway">1-WAY</button>
            <button class="ed-tool-btn" data-tool="erase">ERASE</button>
          </div>
          <div class="editor-group">
            <button id="ed-ori-btn" class="ed-tool-btn">AXIS: HORIZ (H)</button>
            <button id="ed-dir-btn" class="ed-tool-btn">ARROW: RIGHT &rarr;</button>
          </div>
        </div>
        <div class="editor-row hazard-customizer-row" id="ed-hazard-customizer">
          <div class="editor-group" id="ed-hazard-tools">
            <span class="hazard-kicker">HAZARD CUSTOMIZER:</span>
            <button class="ed-tool-btn" data-tool="oil_slick">OIL SLICK</button>
            <button class="ed-tool-btn" data-tool="security_gate">SECURITY GATE</button>
            <button class="ed-tool-btn" data-tool="hazard_cone">HAZARD CONE</button>
          </div>
          <div class="editor-group">
            <button id="ed-oil-opt-btn" class="ed-tool-btn hazard-opt-btn" title="Cycle Oil Slick patrol interval">OIL: /2M</button>
            <button id="ed-gate-opt-btn" class="ed-tool-btn hazard-opt-btn" title="Cycle Security Gate toggle interval">GATE: /2M</button>
            <button id="ed-cone-opt-btn" class="ed-tool-btn hazard-opt-btn" title="Cycle Hazard Cone spawn move">CONE: NOW</button>
            <span id="ed-hazard-counts" class="hazard-counts">0 OIL &bull; 0 GATE &bull; 0 CONE</span>
          </div>
        </div>
        <div class="editor-row">
          <div class="editor-group" id="ed-swatches">
            <span style="font-size:11px;color:#94a3b8;font-weight:700;margin-right:4px;">PAINT:</span>
            ${EDITOR_SWATCHES.map(
              (hex, i) =>
                `<button class="color-swatch ${i === 0 ? 'active' : ''}" data-color="${hex}" style="background:${hex}" title="Vehicle Color"></button>`
            ).join('')}
          </div>
          <div style="font-size:11px;color:#94a3b8;">
            Click cell to place &bull; Click existing portal/hazard to remove &bull; Hero sets Exit Row
          </div>
        </div>
      </div>

      <!-- MODAL BACKDROP -->
      <div id="modal-backdrop" class="modal-backdrop hidden">
        <!-- LEVEL SELECT MODAL (64 Levels + Co-op 2P + Bonus Pack + Custom Levels) -->
        <div id="level-modal" class="modal-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">64 CAMPAIGN DECKS &bull; CO-OP 2P &bull; BONUS PACK &amp; CUSTOM</div>
              <h2 class="modal-title">SELECT LEVEL</h2>
            </div>
            <div class="modal-head-right">
              <span id="total-stars" class="stars-summary">★ 0 / 192</span>
              <button class="btn-close" data-close-modal="true">✕</button>
            </div>
          </div>
          <div class="mode-switch-bar">
            <button id="btn-lvl-mode-solo" class="mode-switch-btn active">SOLO CAMPAIGN</button>
            <button id="btn-lvl-mode-coop" class="mode-switch-btn">CO-OP 2P VALET (TIMED)</button>
          </div>
          <div id="chapter-tabs" class="chapter-tabs"></div>
          <div id="level-grid" class="level-grid"></div>
        </div>

        <!-- GARAGE PAINT SHOP & LICENSE PLATE CREATOR MODAL (Live 3D Preview) -->
        <div id="paintshop-modal" class="paintshop-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">CUSTOM FINISHES, DECALS &amp; PLATES</div>
              <h2 class="modal-title">GARAGE PAINT SHOP</h2>
            </div>
            <div class="modal-head-right">
              <span id="paintshop-stars" class="paintshop-stars-pill">★ 0 STARS</span>
              <button class="btn-close" data-close-modal="true">✕</button>
            </div>
          </div>
          <div class="paintshop-tabs">
            <button id="btn-ps-tab-cosmetics" class="paintshop-tab-btn active">FINISHES &amp; DECALS</button>
            <button id="btn-ps-tab-plate" class="paintshop-tab-btn">LICENSE PLATE</button>
          </div>
          <div class="paintshop-toolbar">
            <button id="btn-paintshop-fleet" class="ed-tool-btn">SCOPE: HERO CAR</button>
            <button id="btn-paintshop-light" class="ed-tool-btn">LIGHTING: DAY</button>
          </div>
          <div id="paintshop-status" class="paintshop-status">
            Spend campaign stars or clear VIP Career requests to unlock metallic paint, rims, decals &amp; custom plates.
          </div>

          <div id="paintshop-cosmetics-body">
            <div class="paintshop-section">
              <div class="paintshop-sec-title"><span>METALLIC &amp; CLEARCOAT FINISHES</span><span>HERO PAINT</span></div>
              <div id="paintshop-paints" class="paintshop-grid"></div>
            </div>
            <div class="paintshop-section">
              <div class="paintshop-sec-title"><span>CUSTOM RIM STYLES</span><span>WHEELS</span></div>
              <div id="paintshop-rims" class="paintshop-grid"></div>
            </div>
            <div class="paintshop-section">
              <div class="paintshop-sec-title"><span>RACING STRIPES &amp; DECALS</span><span>VINYL WRAP</span></div>
              <div id="paintshop-decals" class="paintshop-grid"></div>
            </div>
          </div>

          <div id="paintshop-plate-body" class="hidden">
            <div class="plate-preview-stage">
              <canvas id="plate-preview-canvas" class="plate-preview-canvas" width="512" height="128"></canvas>
              <div class="plate-input-row">
                <input id="plate-text-input" class="plate-text-input" type="text" maxlength="8" placeholder="Q-VALET" aria-label="Custom License Plate Text" />
                <button id="btn-plate-clear" class="btn btn-ghost btn-sm">RESET</button>
              </div>
              <div class="plate-presets-row">
                <button class="ed-tool-btn" data-plate-preset="Q-VALET">Q-VALET</button>
                <button class="ed-tool-btn" data-plate-preset="WARP-01">WARP-01</button>
                <button class="ed-tool-btn" data-plate-preset="VIP-777">VIP-777</button>
                <button class="ed-tool-btn" data-plate-preset="BOSS-99">BOSS-99</button>
              </div>
            </div>
            <div class="paintshop-sec-title"><span>COUNTRY &amp; REGION BADGE</span><span>FRONT &amp; REAR 3D PLATES</span></div>
            <div id="plate-badges-grid" class="plate-badges-grid"></div>
          </div>

          <div class="modal-footer">
            <button class="btn btn-primary" data-close-modal="true">DONE</button>
          </div>
        </div>

        <!-- STORY-DRIVEN VALET CAREER CAMPAIGN MODAL -->
        <div id="career-modal" class="modal-panel career-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">STORY-DRIVEN VIP DELIVERIES &amp; BOSS PARKING GARAGES</div>
              <h2 class="modal-title">VALET CAREER CAMPAIGN</h2>
            </div>
            <button class="btn-close" data-close-modal="true">✕</button>
          </div>
          <div class="career-hero-bar">
            <div class="career-rank-block">
              <span class="career-rank-badge">VALET RANK</span>
              <span id="career-rank-title" class="career-rank-title">Rookie Valet</span>
            </div>
            <div class="career-stats-pills">
              <span id="career-progress-pill" class="lvl-badge">0 / 12 REQUESTS</span>
              <span id="career-stars-pill" class="paintshop-stars-pill">★ 0 / 36</span>
            </div>
          </div>
          <div id="career-tier-tabs" class="career-tier-tabs"></div>
          <p id="career-tier-desc" class="modal-desc"></p>
          <div id="career-missions-grid" class="career-missions-grid"></div>
          <div class="modal-footer">
            <button id="btn-career-paintshop" class="btn btn-secondary">OPEN PAINT SHOP</button>
            <button class="btn btn-ghost" data-close-modal="true">CLOSE</button>
          </div>
        </div>

        <!-- DAILY CHALLENGE & GLOBAL LEADERBOARD MODAL -->
        <div id="daily-modal" class="modal-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">DETERMINISTIC DATE-SEEDED PUZZLE SET</div>
              <h2 class="modal-title">DAILY CHALLENGE &amp; GLOBAL LEADERBOARD</h2>
            </div>
            <button class="btn-close" data-close-modal="true">✕</button>
          </div>
          <div class="daily-meta-bar">
            <span id="daily-seed-badge" class="daily-seed-badge">📅 SEED: 2026-01-01</span>
            <span id="daily-reset-timer" class="daily-reset-timer">NEXT SEED IN 12:00:00</span>
          </div>
          <p id="daily-summary" class="modal-desc">
            Every player worldwide gets the exact same 3 date-seeded parking puzzles today. Ranked ascending by total moves, then fastest time!
          </p>
          <div class="lb-header">
            <span>RANK</span>
            <span>VALET CALLSIGN</span>
            <span style="text-align:center;">REGION</span>
            <span style="text-align:right;">MOVES</span>
            <span style="text-align:right;">TIME</span>
          </div>
          <div id="daily-list" class="lb-list"></div>
          <div class="modal-footer">
            <button id="btn-start-daily" class="btn btn-green">PLAY DAILY CHALLENGE</button>
            <button class="btn btn-ghost" data-close-modal="true">CLOSE</button>
          </div>
        </div>

        <!-- COMMUNITY LEVEL SHARING HUB MODAL -->
        <div id="community-modal" class="modal-panel community-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">PLAYER-CREATED PARKING GARAGE PUZZLES</div>
              <h2 class="modal-title">COMMUNITY LEVEL HUB</h2>
            </div>
            <div class="modal-head-right">
              <span id="community-count" class="badges-summary">8 PUZZLES</span>
              <button class="btn-close" data-close-modal="true">✕</button>
            </div>
          </div>
          <div class="community-toolbar">
            <input id="community-search" class="community-search" type="text" placeholder="Search title, author, or tag..." />
            <select id="community-sort" class="community-select" aria-label="Sort community puzzles">
              <option value="top_rated">SORT: TOP RATED</option>
              <option value="newest">SORT: NEWEST</option>
              <option value="most_played">SORT: MOST PLAYED</option>
            </select>
            <button id="btn-comm-open-publish" class="btn btn-green btn-sm">+ PUBLISH MY LEVEL</button>
            <button id="btn-comm-open-editor" class="btn btn-violet btn-sm">3D EDITOR</button>
          </div>
          <div id="community-tabs" class="chapter-tabs"></div>
          <div id="community-grid" class="community-grid"></div>
          <div class="modal-footer">
            <button class="btn btn-ghost" data-close-modal="true">CLOSE</button>
          </div>
        </div>

        <!-- PUBLISH TO COMMUNITY HUB MODAL -->
        <div id="publish-modal" class="modal-panel share-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">SHARE YOUR CUSTOM GARAGE PUZZLE</div>
              <h2 class="modal-title">PUBLISH TO COMMUNITY HUB</h2>
            </div>
            <button class="btn-close" data-close-modal="true">✕</button>
          </div>
          <div class="publish-form">
            <div class="publish-row-2">
              <label class="publish-field">PUZZLE TITLE
                <input id="pub-title-input" class="ed-input" type="text" maxlength="32" placeholder="e.g. Neon Portal Bypass" />
              </label>
              <label class="publish-field">AUTHOR NICKNAME
                <input id="pub-author-input" class="ed-input" type="text" maxlength="20" placeholder="ValetAce" />
              </label>
            </div>
            <div class="publish-row-2">
              <label class="publish-field">DIFFICULTY TAG
                <select id="pub-diff-select" class="community-select">
                  <option value="chill">CHILL</option>
                  <option value="standard" selected>STANDARD</option>
                  <option value="tricky">TRICKY</option>
                  <option value="master">MASTER</option>
                </select>
              </label>
              <label class="publish-field">SHORT DESCRIPTION
                <input id="pub-desc-input" class="ed-input" type="text" maxlength="90" placeholder="Describe the trick or hazard!" />
              </label>
            </div>
            <label class="publish-field">SHAREABLE LEVEL DATA CODE
              <textarea id="pub-code-preview" class="share-textarea" readonly style="min-height:60px;margin-bottom:0;"></textarea>
            </label>
          </div>
          <div id="pub-status" class="ed-status" style="margin-bottom:14px;max-width:none;">Ready to publish your active 3D Editor deck to the Community Hub.</div>
          <div class="modal-footer">
            <button id="btn-pub-submit" class="btn btn-green">PUBLISH TO HUB</button>
            <button id="btn-pub-back-hub" class="btn btn-ghost">BROWSE HUB</button>
            <button class="btn btn-ghost" data-close-modal="true">CANCEL</button>
          </div>
        </div>

        <!-- VALET TROPHY ROOM & ACHIEVEMENT BADGES MODAL -->
        <div id="badges-modal" class="modal-panel badges-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">VALET ACHIEVEMENT SHOWCASE</div>
              <h2 class="modal-title">VALET TROPHY ROOM</h2>
            </div>
            <div class="modal-head-right">
              <span id="badges-summary" class="badges-summary">0 / 19 UNLOCKED</span>
              <button class="btn-close" data-close-modal="true">✕</button>
            </div>
          </div>
          <div id="badges-tier-bar" class="badges-tier-bar"></div>
          <div id="badges-tabs" class="badges-tabs"></div>
          <div id="badges-grid" class="badges-grid"></div>
          <div class="modal-footer">
            <button class="btn btn-ghost" data-close-modal="true">CLOSE</button>
          </div>
        </div>

        <!-- GHOST RACE MODAL -->
        <div id="ghost-modal" class="modal-panel ghost-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">HOLOGRAPHIC TIME TRIAL</div>
              <h2 class="modal-title">GHOST RACE MODE</h2>
            </div>
            <button class="btn-close" data-close-modal="true">✕</button>
          </div>
          <div class="ghost-summary-box">
            <div id="ghost-pb-info" class="ghost-pb-meta">
              No Personal Best ghost recorded for this deck yet. Clear the level to record your first run!
            </div>
            <button id="btn-ghost-toggle" class="btn btn-primary btn-sm">RACE MY GHOST</button>
          </div>
          <p class="modal-desc">
            Share your best run with friends using a compact <code>QVG-GHOST-...</code> code, or paste a friend's ghost code below to race their hologram!
          </p>
          <textarea id="ghost-code-input" class="share-textarea" spellcheck="false" placeholder="Paste QVG-GHOST-... code here or click Copy My Ghost"></textarea>
          <div id="ghost-status" class="ed-status" style="margin-bottom:14px;max-width:none;">Ready to race or share ghost runs.</div>
          <div class="modal-footer">
            <button id="btn-ghost-copy" class="btn btn-secondary">COPY MY GHOST</button>
            <button id="btn-ghost-import" class="btn btn-green">RACE FRIEND GHOST</button>
            <button class="btn btn-ghost" data-close-modal="true">CLOSE</button>
          </div>
        </div>

        <!-- SHARE / IMPORT LEVEL CODE MODAL -->
        <div id="share-modal" class="modal-panel share-panel hidden">
          <div class="modal-head">
            <div>
              <div class="modal-kicker">CUSTOM PUZZLE SHARING</div>
              <h2 class="modal-title">SHARE OR IMPORT CODE</h2>
            </div>
            <button class="btn-close" data-close-modal="true">✕</button>
          </div>
          <p class="modal-desc">
            Copy this compact code to share your parking garage puzzle, or paste a friend's <code>QVG1-...</code> code below and click Import.
          </p>
          <textarea id="share-code-input" class="share-textarea" spellcheck="false" placeholder="QVG1-..."></textarea>
          <div id="share-status" class="ed-status" style="margin-bottom:14px;">Ready to copy or import.</div>
          <div class="modal-footer">
            <button id="btn-copy-code" class="btn btn-primary">COPY CODE</button>
            <button id="btn-import-code" class="btn btn-green">IMPORT INTO EDITOR</button>
            <button class="btn btn-ghost" data-close-modal="true">CLOSE</button>
          </div>
        </div>

        <!-- LEVEL COMPLETE / CO-OP RESULT MODAL -->
        <div id="win-modal" class="modal-panel win-panel hidden">
          <div id="win-kicker" class="modal-kicker">VEHICLE CLEARED</div>
          <h2 id="win-title" class="modal-title">LEVEL COMPLETE!</h2>
          <div id="win-stars" class="win-stars">★★★</div>
          <div id="win-stats" class="win-stats">Moves: 4 / Par: 4</div>
          <div id="win-career-box" class="career-win-reward hidden">
            <div id="win-career-quote" class="career-win-quote"></div>
            <div id="win-career-unlock" class="career-win-unlock"></div>
          </div>
          <div id="win-rate-box" class="win-rate-box hidden">
            <div class="win-rate-label">RATE THIS COMMUNITY PUZZLE</div>
            <div id="win-rate-stars" class="rate-stars"></div>
          </div>
          <div class="modal-footer">
            <button id="btn-win-reward" class="btn btn-green hidden">🎬 +30s OVERTIME</button>
            <button id="btn-win-replay" class="btn btn-ghost">REPLAY</button>
            <button id="btn-win-ghost" class="btn btn-violet">GHOST RACE</button>
            <button id="btn-win-next" class="btn btn-primary">NEXT LEVEL</button>
          </div>
        </div>
      </div>
    `;

    this.rewindFlashEl = this.root.querySelector('#rewind-flash')!;
    this.shutterFlashEl = this.root.querySelector('#shutter-flash')!;
    this.snapshotToastEl = this.root.querySelector('#snapshot-toast')!;
    this.gravityCueEl = this.root.querySelector('#gravity-cue')!;
    this.gravityCueTextEl = this.root.querySelector('#gravity-cue-text')!;
    this.titleOverlay = this.root.querySelector('#title-overlay')!;
    this.hudBar = this.root.querySelector('#hud-bar')!;
    this.bottomTip = this.root.querySelector('#bottom-tip')!;
    this.lvlBadgeEl = this.root.querySelector('#hud-lvl-badge')!;
    this.lvlNameEl = this.root.querySelector('#hud-lvl-name')!;
    this.movesValEl = this.root.querySelector('#hud-moves')!;
    this.parValEl = this.root.querySelector('#hud-par')!;
    this.swapPillEl = this.root.querySelector('#hud-swap-pill')!;
    this.swapCountEl = this.root.querySelector('#hud-swap-count')!;
    this.gravityPillEl = this.root.querySelector('#hud-gravity-pill')!;
    this.gravityLabelEl = this.root.querySelector('#hud-gravity-label')!;
    this.ghostPillEl = this.root.querySelector('#hud-ghost-pill')!;
    this.ghostPillTextEl = this.root.querySelector('#hud-ghost-text')!;
    this.coopTurnPillEl = this.root.querySelector('#hud-coop-turn')!;
    this.coopTurnTextEl = this.root.querySelector('#hud-coop-turn-text')!;
    this.coopTimerPillEl = this.root.querySelector('#hud-coop-timer')!;
    this.coopTimerTextEl = this.root.querySelector('#hud-coop-timer-text')!;
    this.dailyBannerEl = this.root.querySelector('#hud-daily-banner')!;
    this.careerHudStripEl = this.root.querySelector('#hud-career-strip')!;
    this.careerHudAvatarEl = this.root.querySelector('#hud-career-avatar')!;
    this.careerHudVipEl = this.root.querySelector('#hud-career-vip')!;
    this.careerHudMovesEl = this.root.querySelector('#hud-career-moves')!;
    this.careerHudTimerEl = this.root.querySelector('#hud-career-timer')!;
    this.muteBtnEl = this.root.querySelector('#btn-mute') as HTMLButtonElement;
    this.hintBtnEl = this.root.querySelector('#btn-hint') as HTMLButtonElement;
    this.ytToastEl = this.root.querySelector('#yt-toast')!;
    this.musicBtnEl = this.root.querySelector('#btn-music') as HTMLButtonElement;
    this.radioPopoverEl = this.root.querySelector('#radio-popover')!;
    this.radioKnobEl = this.root.querySelector('#radio-knob')!;
    this.radioFreqEl = this.root.querySelector('#radio-freq-readout')!;
    this.radioNowTitleEl = this.root.querySelector('#radio-now-title')!;
    this.radioNowSubEl = this.root.querySelector('#radio-now-sub')!;
    this.radioStationsListEl = this.root.querySelector('#radio-station-list')!;
    this.radioEqDotEl = this.root.querySelector('#radio-eq-dot')!;
    this.lightingBtnEl = this.root.querySelector('#btn-lighting') as HTMLButtonElement;
    this.weatherBtnEl = this.root.querySelector('#btn-weather') as HTMLButtonElement;
    this.paintShopBtnEl = this.root.querySelector('#btn-paint-shop') as HTMLButtonElement;
    this.photoBtnEl = this.root.querySelector('#btn-photo-mode') as HTMLButtonElement;
    this.rewindBtnEl = this.root.querySelector('#btn-rewind') as HTMLButtonElement;
    this.rewindBadgeEl = this.root.querySelector('#hud-rewind-badge')!;
    this.backToEditorBtnEl = this.root.querySelector('#btn-back-editor') as HTMLButtonElement;
    this.hudEditorBtnEl = this.root.querySelector('#btn-hud-editor') as HTMLButtonElement;
    this.hudBadgesBtnEl = this.root.querySelector('#btn-badges') as HTMLButtonElement;
    this.hudGhostBtnEl = this.root.querySelector('#btn-ghost-race') as HTMLButtonElement;
    this.titleBadgesBtnEl = this.root.querySelector('#btn-title-badges') as HTMLButtonElement;

    // Photo Mode refs
    this.photoOverlay = this.root.querySelector('#photo-overlay')!;
    this.photoStickerLayer = this.root.querySelector('#photo-sticker-layer')!;
    this.photoDofFocusInput = this.root.querySelector('#photo-dof-focus') as HTMLInputElement;
    this.photoDofFocusValEl = this.root.querySelector('#photo-dof-focus-val')!;
    this.photoDofBlurInput = this.root.querySelector('#photo-dof-blur') as HTMLInputElement;
    this.photoDofBlurValEl = this.root.querySelector('#photo-dof-blur-val')!;
    this.photoExposureInput = this.root.querySelector('#photo-exposure') as HTMLInputElement;
    this.photoExposureValEl = this.root.querySelector('#photo-exposure-val')!;
    this.photoPresetsRow = this.root.querySelector('#photo-presets-row')!;
    this.photoStickersRow = this.root.querySelector('#photo-stickers-row')!;
    this.photoStickerEditBar = this.root.querySelector('#photo-sticker-edit-bar')!;

    this.editorTopBar = this.root.querySelector('#editor-top-bar')!;
    this.editorDock = this.root.querySelector('#editor-dock')!;
    this.edNameInput = this.root.querySelector('#ed-name-input') as HTMLInputElement;
    this.edParInput = this.root.querySelector('#ed-par-input') as HTMLInputElement;
    this.edSwapBtn = this.root.querySelector('#ed-swap-btn') as HTMLButtonElement;
    this.edStatusEl = this.root.querySelector('#ed-status')!;
    this.edOriBtn = this.root.querySelector('#ed-ori-btn') as HTMLButtonElement;
    this.edDirBtn = this.root.querySelector('#ed-dir-btn') as HTMLButtonElement;
    this.edOilOptBtn = this.root.querySelector('#ed-oil-opt-btn') as HTMLButtonElement;
    this.edGateOptBtn = this.root.querySelector('#ed-gate-opt-btn') as HTMLButtonElement;
    this.edConeOptBtn = this.root.querySelector('#ed-cone-opt-btn') as HTMLButtonElement;
    this.edHazardCountsEl = this.root.querySelector('#ed-hazard-counts')!;

    this.modalBackdrop = this.root.querySelector('#modal-backdrop')!;
    this.levelModal = this.root.querySelector('#level-modal')!;
    this.lvlModeSoloBtn = this.root.querySelector('#btn-lvl-mode-solo') as HTMLButtonElement;
    this.lvlModeCoopBtn = this.root.querySelector('#btn-lvl-mode-coop') as HTMLButtonElement;
    this.chapterTabsEl = this.root.querySelector('#chapter-tabs')!;
    this.levelGridEl = this.root.querySelector('#level-grid')!;
    this.totalStarsEl = this.root.querySelector('#total-stars')!;

    this.paintShopModal = this.root.querySelector('#paintshop-modal')!;
    this.paintShopStarsEl = this.root.querySelector('#paintshop-stars')!;
    this.paintShopPaintsEl = this.root.querySelector('#paintshop-paints')!;
    this.paintShopRimsEl = this.root.querySelector('#paintshop-rims')!;
    this.paintShopDecalsEl = this.root.querySelector('#paintshop-decals')!;
    this.paintShopFleetBtn = this.root.querySelector('#btn-paintshop-fleet') as HTMLButtonElement;
    this.paintShopLightBtn = this.root.querySelector('#btn-paintshop-light') as HTMLButtonElement;
    this.paintShopStatusEl = this.root.querySelector('#paintshop-status')!;
    this.paintShopTabCosmeticsBtn = this.root.querySelector('#btn-ps-tab-cosmetics') as HTMLButtonElement;
    this.paintShopTabPlateBtn = this.root.querySelector('#btn-ps-tab-plate') as HTMLButtonElement;
    this.paintShopCosmeticsBody = this.root.querySelector('#paintshop-cosmetics-body')!;
    this.paintShopPlateBody = this.root.querySelector('#paintshop-plate-body')!;
    this.platePreviewCanvas = this.root.querySelector('#plate-preview-canvas') as HTMLCanvasElement;
    this.plateTextInput = this.root.querySelector('#plate-text-input') as HTMLInputElement;
    this.plateBadgesGrid = this.root.querySelector('#plate-badges-grid')!;

    this.careerModal = this.root.querySelector('#career-modal')!;
    this.careerRankTitleEl = this.root.querySelector('#career-rank-title')!;
    this.careerStarsPillEl = this.root.querySelector('#career-stars-pill')!;
    this.careerProgressPillEl = this.root.querySelector('#career-progress-pill')!;
    this.careerTierTabsEl = this.root.querySelector('#career-tier-tabs')!;
    this.careerTierDescEl = this.root.querySelector('#career-tier-desc')!;
    this.careerMissionsGridEl = this.root.querySelector('#career-missions-grid')!;

    this.dailyModal = this.root.querySelector('#daily-modal')!;
    this.dailyListEl = this.root.querySelector('#daily-list')!;
    this.dailySummaryEl = this.root.querySelector('#daily-summary')!;
    this.dailySeedBadgeEl = this.root.querySelector('#daily-seed-badge')!;
    this.dailyResetTimerEl = this.root.querySelector('#daily-reset-timer')!;

    this.communityModal = this.root.querySelector('#community-modal')!;
    this.communitySearchInput = this.root.querySelector('#community-search') as HTMLInputElement;
    this.communitySortSelect = this.root.querySelector('#community-sort') as HTMLSelectElement;
    this.communityTabsEl = this.root.querySelector('#community-tabs')!;
    this.communityGridEl = this.root.querySelector('#community-grid')!;
    this.communityCountEl = this.root.querySelector('#community-count')!;

    this.publishModal = this.root.querySelector('#publish-modal')!;
    this.publishTitleInput = this.root.querySelector('#pub-title-input') as HTMLInputElement;
    this.publishAuthorInput = this.root.querySelector('#pub-author-input') as HTMLInputElement;
    this.publishDiffSelect = this.root.querySelector('#pub-diff-select') as HTMLSelectElement;
    this.publishDescInput = this.root.querySelector('#pub-desc-input') as HTMLInputElement;
    this.publishCodePreview = this.root.querySelector('#pub-code-preview') as HTMLTextAreaElement;
    this.publishStatusEl = this.root.querySelector('#pub-status')!;

    this.badgesModal = this.root.querySelector('#badges-modal')!;
    this.badgesGridEl = this.root.querySelector('#badges-grid')!;
    this.badgesSummaryEl = this.root.querySelector('#badges-summary')!;
    this.badgesTierBarEl = this.root.querySelector('#badges-tier-bar')!;
    this.badgesTabsEl = this.root.querySelector('#badges-tabs')!;

    this.ghostModal = this.root.querySelector('#ghost-modal')!;
    this.ghostPbInfoEl = this.root.querySelector('#ghost-pb-info')!;
    this.ghostToggleBtn = this.root.querySelector('#btn-ghost-toggle') as HTMLButtonElement;
    this.ghostCopyBtn = this.root.querySelector('#btn-ghost-copy') as HTMLButtonElement;
    this.ghostCodeInput = this.root.querySelector('#ghost-code-input') as HTMLTextAreaElement;
    this.ghostStatusEl = this.root.querySelector('#ghost-status')!;

    this.badgeToastEl = this.root.querySelector('#badge-toast')!;
    this.badgeToastIconEl = this.root.querySelector('#badge-toast-icon')!;
    this.badgeToastKickerEl = this.root.querySelector('#badge-toast-kicker')!;
    this.badgeToastTitleEl = this.root.querySelector('#badge-toast-title')!;
    this.badgeToastDescEl = this.root.querySelector('#badge-toast-desc')!;

    this.shareModal = this.root.querySelector('#share-modal')!;
    this.shareCodeInput = this.root.querySelector('#share-code-input') as HTMLTextAreaElement;
    this.shareStatusEl = this.root.querySelector('#share-status')!;

    this.winModal = this.root.querySelector('#win-modal')!;
    this.winKickerEl = this.root.querySelector('#win-kicker')!;
    this.winTitleEl = this.root.querySelector('#win-title')!;
    this.winStarsEl = this.root.querySelector('#win-stars')!;
    this.winStatsEl = this.root.querySelector('#win-stats')!;
    this.winCareerBoxEl = this.root.querySelector('#win-career-box')!;
    this.winCareerQuoteEl = this.root.querySelector('#win-career-quote')!;
    this.winCareerUnlockEl = this.root.querySelector('#win-career-unlock')!;
    this.winRateBoxEl = this.root.querySelector('#win-rate-box')!;
    this.winRateStarsEl = this.root.querySelector('#win-rate-stars')!;
    this.winNextBtn = this.root.querySelector('#btn-win-next') as HTMLButtonElement;
    this.winReplayBtn = this.root.querySelector('#btn-win-replay') as HTMLButtonElement;
    this.winRewardBtn = this.root.querySelector('#btn-win-reward') as HTMLButtonElement;
    this.winGhostBtn = this.root.querySelector('#btn-win-ghost') as HTMLButtonElement;
  }

  private bindEvents(): void {
    this.root.querySelector('#btn-play')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onPlayCampaign();
    });

    this.root.querySelector('#btn-title-coop')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onStartCoop();
    });

    this.root.querySelector('#btn-title-paint')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenPaintShop();
    });

    this.root.querySelector('#btn-title-daily')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenDailyChallenge();
    });

    this.root.querySelector('#btn-title-community')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenCommunityHub();
    });

    this.root.querySelector('#btn-title-editor')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenEditor();
    });

    this.titleBadgesBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenBadges();
    });

    this.rewindBtnEl.addEventListener('click', () => {
      this.cb.onRewind();
    });

    this.root.querySelector('#btn-reset')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onReset();
    });

    this.photoBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenPhotoMode();
    });

    this.root.querySelector('#btn-community')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenCommunityHub();
    });

    this.paintShopBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenPaintShop();
    });

    this.lightingBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onToggleLighting();
    });

    this.weatherBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onCycleWeather();
    });

    this.paintShopFleetBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onPaintShopToggleFleet();
    });

    this.paintShopLightBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onToggleLighting();
    });

    this.lvlModeSoloBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.levelSelectCoop = false;
      this.syncLevelSelectModeButtons();
    });

    this.lvlModeCoopBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.levelSelectCoop = true;
      this.syncLevelSelectModeButtons();
    });

    this.root.querySelector('#btn-levels')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.openModal('levels');
    });

    this.hudEditorBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenEditor();
    });

    this.backToEditorBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onBackToEditor();
    });

    this.root.querySelector('#btn-daily')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenLeaderboard();
      this.openModal('daily');
    });

    this.hudBadgesBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenBadges();
    });

    this.hudGhostBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenGhostModal();
    });

    this.winGhostBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenGhostModal();
    });

    this.ghostToggleBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onToggleGhostRace();
    });

    this.ghostCopyBtn.addEventListener('click', async () => {
      this.cb.onClickSound();
      const code = this.cb.onExportGhostCode();
      if (!code) {
        this.setGhostStatus('Clear this level first to generate your ghost code.', 'err');
        return;
      }
      this.ghostCodeInput.value = code;
      this.ghostCodeInput.select();
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          this.setGhostStatus('Copied your Ghost Code to clipboard!', 'ok');
          return;
        }
      } catch {
        // Fallback below
      }
      try {
        document.execCommand('copy');
        this.setGhostStatus('Copied your Ghost Code!', 'ok');
      } catch {
        this.setGhostStatus('Ghost code selected — press Ctrl+C / Cmd+C to copy.', 'ok');
      }
    });

    this.root.querySelector('#btn-ghost-import')!.addEventListener('click', () => {
      this.cb.onClickSound();
      const res = this.cb.onImportGhostCode(this.ghostCodeInput.value);
      this.setGhostStatus(res.message, res.ok ? 'ok' : 'err');
      if (res.ok) {
        setTimeout(() => this.closeModals(), 450);
      }
    });

    this.root.querySelector('#btn-title-career')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenCareerCampaign();
    });

    this.root.querySelector('#btn-career-hud')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenCareerCampaign();
    });

    this.root.querySelector('#btn-career-paintshop')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenPaintShop();
    });

    this.paintShopTabCosmeticsBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.setPaintShopTab('cosmetics');
    });

    this.paintShopTabPlateBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.setPaintShopTab('plate');
    });

    this.plateTextInput.addEventListener('input', () => {
      const cleaned = sanitizeLicensePlateText(this.plateTextInput.value);
      if (this.plateTextInput.value !== cleaned) {
        this.plateTextInput.value = cleaned;
      }
      this.activePlateText = cleaned || DEFAULT_LICENSE_PLATE.text;
      this.renderLicensePlatePreview();
      this.cb.onLicensePlateChange(this.activePlateText, this.activePlateBadge);
    });

    this.root.querySelector('#btn-plate-clear')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.activePlateText = DEFAULT_LICENSE_PLATE.text;
      this.activePlateBadge = DEFAULT_LICENSE_PLATE.badge;
      this.plateTextInput.value = this.activePlateText;
      this.renderLicensePlatePreview();
      this.renderLicensePlateBadges();
      this.cb.onLicensePlateChange(this.activePlateText, this.activePlateBadge);
    });

    this.root.querySelectorAll('[data-plate-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        const preset = (btn as HTMLElement).dataset.platePreset || DEFAULT_LICENSE_PLATE.text;
        this.activePlateText = sanitizeLicensePlateText(preset);
        this.plateTextInput.value = this.activePlateText;
        this.renderLicensePlatePreview();
        this.cb.onLicensePlateChange(this.activePlateText, this.activePlateBadge);
      });
    });

    // Valet Radio Station Dial toggle & station selection
    this.musicBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.radioPopoverEl.classList.toggle('hidden');
    });

    this.radioKnobEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cb.onCycleMusicTrack();
    });

    this.radioStationsListEl.querySelectorAll('[data-radio-station]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const st = (btn as HTMLElement).dataset.radioStation as RadioStationId;
        this.cb.onSelectRadioStation(st);
      });
    });

    document.addEventListener('click', (e) => {
      if (this.radioPopoverEl.classList.contains('hidden')) return;
      const target = e.target as Node | null;
      const widget = this.root.querySelector('#radio-widget');
      if (widget && target && !widget.contains(target)) {
        this.radioPopoverEl.classList.add('hidden');
      }
    });

    this.muteBtnEl.addEventListener('click', () => {
      this.cb.onToggleMute();
    });

    this.hintBtnEl.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onRequestHint();
    });

    this.winRewardBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onRequestRewardedContinue();
    });

    this.root.querySelector('#btn-start-daily')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeModals();
      this.cb.onStartDailySet();
    });

    this.root.querySelector('#btn-win-replay')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeModals();
      this.cb.onReset();
    });

    this.winNextBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeModals();
      this.cb.onNextLevel();
    });

    // Editor toolbar & Hazard Customizer events
    this.root.querySelectorAll('#editor-dock [data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        const tool = (btn as HTMLElement).dataset.tool as EditorToolType;
        this.editorTool.tool = tool;
        this.syncEditorToolButtons();
        this.cb.onEditorToolChange({ ...this.editorTool });
      });
    });

    const oilIntervals = [2, 1, 3, 0];
    this.edOilOptBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      const idx = oilIntervals.indexOf(this.editorTool.oilMoveInterval);
      const next = oilIntervals[(idx + 1) % oilIntervals.length];
      this.editorTool.oilMoveInterval = next;
      this.edOilOptBtn.textContent = next === 0 ? 'OIL: STATIC' : `OIL: /${next}M`;
      this.editorTool.tool = 'oil_slick';
      this.syncEditorToolButtons();
      this.cb.onEditorToolChange({ ...this.editorTool });
    });

    const gateIntervals = [2, 3, 0];
    this.edGateOptBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      const idx = gateIntervals.indexOf(this.editorTool.gateToggleInterval);
      const next = gateIntervals[(idx + 1) % gateIntervals.length];
      this.editorTool.gateToggleInterval = next;
      this.edGateOptBtn.textContent = next === 0 ? 'GATE: LOCKED' : `GATE: /${next}M`;
      this.editorTool.tool = 'security_gate';
      this.syncEditorToolButtons();
      this.cb.onEditorToolChange({ ...this.editorTool });
    });

    const coneSpawns = [0, 2, 4];
    this.edConeOptBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      const idx = coneSpawns.indexOf(this.editorTool.coneSpawnOnMove);
      const next = coneSpawns[(idx + 1) % coneSpawns.length];
      this.editorTool.coneSpawnOnMove = next;
      this.edConeOptBtn.textContent = next === 0 ? 'CONE: NOW' : `CONE: M${next}`;
      this.editorTool.tool = 'hazard_cone';
      this.syncEditorToolButtons();
      this.cb.onEditorToolChange({ ...this.editorTool });
    });

    this.root.querySelectorAll('#ed-swatches [data-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        const hex = (btn as HTMLElement).dataset.color!;
        this.editorTool.color = hex;
        this.root.querySelectorAll('#ed-swatches [data-color]').forEach((el) => {
          el.classList.toggle('active', el === btn);
        });
        this.cb.onEditorToolChange({ ...this.editorTool });
      });
    });

    this.edOriBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      this.editorTool.orientation = this.editorTool.orientation === 'H' ? 'V' : 'H';
      this.edOriBtn.textContent =
        this.editorTool.orientation === 'H' ? 'AXIS: HORIZ (H)' : 'AXIS: VERT (V)';
      this.cb.onEditorToolChange({ ...this.editorTool });
    });

    const dirs: Direction[] = ['R', 'D', 'L', 'U'];
    const dirLabels: Record<Direction, string> = {
      R: 'ARROW: RIGHT →',
      D: 'ARROW: DOWN ↓',
      L: 'ARROW: LEFT ←',
      U: 'ARROW: UP ↑',
    };
    this.edDirBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      const idx = dirs.indexOf(this.editorTool.oneWayDir);
      this.editorTool.oneWayDir = dirs[(idx + 1) % dirs.length];
      this.edDirBtn.textContent = dirLabels[this.editorTool.oneWayDir];
      this.cb.onEditorToolChange({ ...this.editorTool });
    });

    this.edNameInput.addEventListener('input', () => {
      this.cb.onEditorNameChange(this.edNameInput.value);
    });

    this.edParInput.addEventListener('change', () => {
      const val = Math.max(1, Math.min(99, parseInt(this.edParInput.value, 10) || 5));
      this.edParInput.value = String(val);
      this.cb.onEditorParChange(val);
    });

    this.edSwapBtn.addEventListener('click', () => {
      this.cb.onClickSound();
      const next = !this.edSwapBtn.classList.contains('active-amber');
      this.setEditorSwapState(next);
      this.cb.onEditorSwapToggle(next);
    });

    this.root.querySelector('#ed-btn-verify')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onEditorVerify();
    });

    this.root.querySelector('#ed-btn-test')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onEditorTest();
    });

    this.root.querySelector('#ed-btn-save')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onEditorSave();
    });

    this.root.querySelector('#ed-btn-publish')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenPublishModal();
    });

    this.root.querySelector('#ed-btn-hub')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenCommunityHub();
    });

    this.root.querySelector('#ed-btn-share')!.addEventListener('click', () => {
      this.cb.onClickSound();
      const code = this.cb.onEditorExportCode();
      this.openShareModal(code);
    });

    this.root.querySelector('#ed-btn-clear')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onEditorClear();
    });

    this.root.querySelector('#ed-btn-exit')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onEditorExit();
    });

    // ==================== PHOTO MODE EVENTS ====================
    this.root.querySelector('#photo-btn-exit')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onClosePhotoMode();
    });

    this.root.querySelector('#photo-btn-reset-cam')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onPhotoResetCamera();
    });

    this.root.querySelector('#photo-btn-snapshot')!.addEventListener('click', () => {
      this.cb.onPhotoTakeSnapshot([...this.placedStickers]);
    });

    const emitPhotoSettings = () => {
      this.photoSettings.dofFocus = Number(this.photoDofFocusInput.value) / 100;
      this.photoSettings.dofBlur = Number(this.photoDofBlurInput.value) / 100;
      this.photoSettings.exposure = Number(this.photoExposureInput.value) / 100;
      this.photoDofFocusValEl.textContent = `${this.photoDofFocusInput.value}%`;
      this.photoDofBlurValEl.textContent = `${this.photoDofBlurInput.value}%`;
      this.photoExposureValEl.textContent = this.photoSettings.exposure.toFixed(2);
      this.cb.onPhotoSettingsChange({ ...this.photoSettings });
    };

    this.photoDofFocusInput.addEventListener('input', emitPhotoSettings);
    this.photoDofBlurInput.addEventListener('input', emitPhotoSettings);
    this.photoExposureInput.addEventListener('input', emitPhotoSettings);

    this.photoPresetsRow.querySelectorAll('[data-photo-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        const preset = (btn as HTMLElement).dataset.photoPreset as PhotoFilterPreset;
        this.photoSettings.preset = preset;
        this.photoPresetsRow.querySelectorAll('[data-photo-preset]').forEach((el) => {
          el.classList.toggle('active', el === btn);
        });
        this.cb.onPhotoSettingsChange({ ...this.photoSettings });
      });
    });

    this.photoStickersRow.querySelectorAll('[data-add-sticker]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        const kind = (btn as HTMLElement).dataset.addSticker as PhotoStickerKind;
        this.addPlacedSticker(kind);
      });
    });

    this.root.querySelector('#photo-st-smaller')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.modifySelectedSticker((s) => {
        s.scale = Math.max(0.45, Math.round((s.scale - 0.15) * 100) / 100);
      });
    });
    this.root.querySelector('#photo-st-larger')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.modifySelectedSticker((s) => {
        s.scale = Math.min(2.2, Math.round((s.scale + 0.15) * 100) / 100);
      });
    });
    this.root.querySelector('#photo-st-rot-l')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.modifySelectedSticker((s) => {
        s.rotationDeg = (s.rotationDeg - 12 + 360) % 360;
      });
    });
    this.root.querySelector('#photo-st-rot-r')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.modifySelectedSticker((s) => {
        s.rotationDeg = (s.rotationDeg + 12) % 360;
      });
    });
    this.root.querySelector('#photo-st-del')!.addEventListener('click', () => {
      this.cb.onClickSound();
      if (!this.selectedStickerUid) return;
      this.placedStickers = this.placedStickers.filter((s) => s.uid !== this.selectedStickerUid);
      this.selectedStickerUid = this.placedStickers[this.placedStickers.length - 1]?.uid ?? null;
      this.renderPlacedStickers();
    });
    this.root.querySelector('#photo-st-clear')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.placedStickers = [];
      this.selectedStickerUid = null;
      this.renderPlacedStickers();
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.draggingStickerUid) return;
      const st = this.placedStickers.find((s) => s.uid === this.draggingStickerUid);
      if (!st) return;
      const rect = this.photoStickerLayer.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      st.nx = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));
      st.ny = Math.max(0.08, Math.min(0.86, (e.clientY - rect.top) / rect.height));
      const el = this.photoStickerLayer.querySelector(
        `[data-sticker-uid="${st.uid}"]`
      ) as HTMLElement | null;
      if (el) {
        el.style.left = `${st.nx * 100}%`;
        el.style.top = `${st.ny * 100}%`;
      }
    });
    window.addEventListener('pointerup', () => {
      this.draggingStickerUid = null;
    });

    // ==================== COMMUNITY HUB & PUBLISH EVENTS ====================
    this.communitySearchInput.addEventListener('input', () => {
      this.communityFilter.search = this.communitySearchInput.value;
      this.renderCommunityGrid();
    });

    this.communitySortSelect.addEventListener('change', () => {
      this.communityFilter.sort = this.communitySortSelect.value as CommunityFilterState['sort'];
      this.renderCommunityGrid();
    });

    this.root.querySelector('#btn-comm-open-publish')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenPublishModal();
    });

    this.root.querySelector('#btn-comm-open-editor')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.closeModals();
      this.cb.onOpenEditor();
    });

    this.root.querySelector('#btn-pub-submit')!.addEventListener('click', () => {
      this.cb.onClickSound();
      const res = this.cb.onPublishCommunityLevel({
        title: this.publishTitleInput.value,
        author: this.publishAuthorInput.value,
        difficulty: this.publishDiffSelect.value as CommunityDifficulty,
        description: this.publishDescInput.value,
      });
      this.publishStatusEl.textContent = res.message;
      this.publishStatusEl.classList.remove('ok', 'err');
      this.publishStatusEl.classList.add(res.ok ? 'ok' : 'err');
      if (res.ok) {
        setTimeout(() => {
          this.cb.onOpenCommunityHub();
        }, 550);
      }
    });

    this.root.querySelector('#btn-pub-back-hub')!.addEventListener('click', () => {
      this.cb.onClickSound();
      this.cb.onOpenCommunityHub();
    });

    // Share / Import modal buttons
    this.root.querySelector('#btn-copy-code')!.addEventListener('click', async () => {
      this.cb.onClickSound();
      const code = this.shareCodeInput.value.trim();
      this.shareCodeInput.select();
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(code);
          this.setShareStatus('Copied share code to clipboard!', 'ok');
          return;
        }
      } catch {
        // Fallback below
      }
      try {
        document.execCommand('copy');
        this.setShareStatus('Copied share code!', 'ok');
      } catch {
        this.setShareStatus('Code selected — press Ctrl+C / Cmd+C to copy.', 'ok');
      }
    });

    this.root.querySelector('#btn-import-code')!.addEventListener('click', () => {
      this.cb.onClickSound();
      const res = this.cb.onEditorImportCode(this.shareCodeInput.value);
      this.setShareStatus(res.message, res.ok ? 'ok' : 'err');
      if (res.ok) {
        setTimeout(() => this.closeModals(), 450);
      }
    });

    this.root.querySelectorAll('[data-close-modal="true"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        this.closeModals();
      });
    });

    this.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === this.modalBackdrop && !this.winModal.classList.contains('hidden')) {
        return;
      }
      if (e.target === this.modalBackdrop) {
        this.cb.onClickSound();
        this.closeModals();
      }
    });
  }

  private syncEditorToolButtons(): void {
    this.root.querySelectorAll('#editor-dock [data-tool]').forEach((btn) => {
      const t = (btn as HTMLElement).dataset.tool as EditorToolType;
      btn.classList.remove('active', 'active-red', 'active-amber', 'active-violet');
      if (t === this.editorTool.tool) {
        if (t === 'erase' || t === 'hero' || t === 'security_gate') btn.classList.add('active-red');
        else if (t === 'portal_1' || t === 'oneway' || t === 'hazard_cone')
          btn.classList.add('active-amber');
        else if (t === 'oil_slick') btn.classList.add('active-violet');
        else btn.classList.add('active');
      }
    });
  }

  public updateEditorHazardCounts(level: LevelDef): void {
    const oils = level.oilSlicks?.length ?? 0;
    const gates = level.securityGates?.length ?? 0;
    const cones = level.hazardCones?.length ?? 0;
    this.edHazardCountsEl.textContent = `${oils} OIL • ${gates} GATE • ${cones} CONE`;
  }

  public showTitle(): void {
    this.titleOverlay.classList.remove('hidden');
    this.hudBar.classList.add('hidden');
    this.bottomTip.classList.add('hidden');
    this.editorTopBar.classList.add('hidden');
    this.editorDock.classList.add('hidden');
    this.closeModals();
  }

  public showPlaying(): void {
    this.titleOverlay.classList.add('hidden');
    this.hudBar.classList.remove('hidden');
    this.bottomTip.classList.remove('hidden');
    this.editorTopBar.classList.add('hidden');
    this.editorDock.classList.add('hidden');
    this.closeModals();
  }

  public showEditor(level: LevelDef): void {
    this.titleOverlay.classList.add('hidden');
    this.hudBar.classList.add('hidden');
    this.bottomTip.classList.add('hidden');
    this.editorTopBar.classList.remove('hidden');
    this.editorDock.classList.remove('hidden');
    this.closeModals();

    this.edNameInput.value = level.name;
    this.edParInput.value = String(level.par);
    this.setEditorSwapState(level.portalSwapInterval > 0);
    this.syncEditorToolButtons();
    this.updateEditorHazardCounts(level);
    this.cb.onEditorToolChange({ ...this.editorTool });
  }

  public setEditorSwapState(enabled: boolean): void {
    this.edSwapBtn.classList.toggle('active-amber', enabled);
    this.edSwapBtn.textContent = enabled ? 'SWAP /3: ON' : 'SWAP /3: OFF';
  }

  public setEditorPar(par: number): void {
    this.edParInput.value = String(par);
  }

  public setEditorStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
    this.edStatusEl.textContent = msg;
    this.edStatusEl.classList.remove('ok', 'err');
    if (tone === 'ok') this.edStatusEl.classList.add('ok');
    if (tone === 'err') this.edStatusEl.classList.add('err');
  }

  public openShareModal(code: string): void {
    this.shareCodeInput.value = code;
    this.setShareStatus('Share code generated. Copy or paste another code to import.', 'neutral');
    this.openModal('share');
  }

  private setShareStatus(msg: string, tone: 'neutral' | 'ok' | 'err'): void {
    this.shareStatusEl.textContent = msg;
    this.shareStatusEl.classList.remove('ok', 'err');
    if (tone === 'ok') this.shareStatusEl.classList.add('ok');
    if (tone === 'err') this.shareStatusEl.classList.add('err');
  }

  public populateGhostModal(params: {
    levelName: string;
    pbGhost: GhostRunRecord | null;
    importedGhost?: GhostRunRecord | null;
    activeGhost: GhostRunRecord | null;
    ghostRaceActive: boolean;
  }): void {
    const { levelName, pbGhost, importedGhost, activeGhost, ghostRaceActive } = params;
    const raceable = importedGhost ?? pbGhost;
    if (pbGhost) {
      this.ghostPbInfoEl.innerHTML = `<strong>${levelName} PB:</strong> ${pbGhost.moves} moves in <strong>${formatGhostTime(pbGhost.timeMs)}</strong>${
        ghostRaceActive && activeGhost
          ? `<br><span style="color:#00f5d4;">ACTIVE: Racing ${activeGhost.label} (${activeGhost.moves}m • ${formatGhostTime(activeGhost.timeMs)})</span>`
          : importedGhost
            ? `<br><span style="color:#a7f3d0;">LOADED: ${importedGhost.label} (${importedGhost.moves}m • ${formatGhostTime(importedGhost.timeMs)})</span>`
            : ''
      }`;
      this.ghostToggleBtn.disabled = false;
      this.ghostToggleBtn.textContent = ghostRaceActive
        ? 'STOP GHOST'
        : importedGhost
          ? 'RACE FRIEND'
          : 'RACE MY GHOST';
      this.ghostCopyBtn.disabled = false;
    } else if (raceable) {
      this.ghostPbInfoEl.innerHTML = `<strong>${ghostRaceActive ? 'RACING' : 'LOADED'} ${raceable.label}:</strong> ${raceable.moves} moves in <strong>${formatGhostTime(raceable.timeMs)}</strong>`;
      this.ghostToggleBtn.disabled = false;
      this.ghostToggleBtn.textContent = ghostRaceActive ? 'STOP GHOST' : 'RACE FRIEND';
      this.ghostCopyBtn.disabled = true;
    } else {
      this.ghostPbInfoEl.innerHTML = `No Personal Best ghost recorded for <strong>${levelName}</strong> yet.<br>Clear this deck once to record your ghost, or paste a friend's code below!`;
      this.ghostToggleBtn.disabled = true;
      this.ghostToggleBtn.textContent = 'NO PB YET';
      this.ghostCopyBtn.disabled = true;
    }
    this.setGhostStatus('Ready to race or share ghost runs.', 'neutral');
  }

  public setGhostStatus(msg: string, tone: 'neutral' | 'ok' | 'err'): void {
    this.ghostStatusEl.textContent = msg;
    this.ghostStatusEl.classList.remove('ok', 'err');
    if (tone === 'ok') this.ghostStatusEl.classList.add('ok');
    if (tone === 'err') this.ghostStatusEl.classList.add('err');
  }

  public updateGhostRaceHUD(params: {
    active: boolean;
    label?: string;
    runTimeMs: number;
    playerMoves: number;
    ghostTimeMs: number;
    ghostMovesSoFar: number;
    ghostTotalMoves: number;
    ghostFinished: boolean;
  }): void {
    const {
      active,
      label,
      runTimeMs,
      playerMoves,
      ghostTimeMs,
      ghostMovesSoFar,
      ghostTotalMoves,
      ghostFinished,
    } = params;
    this.hudGhostBtnEl.classList.toggle('hud-btn-ghost-on', active);
    this.hudGhostBtnEl.textContent = active ? 'GHOST ON' : 'GHOST';
    if (!active) {
      this.ghostPillEl.classList.add('hidden');
      return;
    }
    this.ghostPillEl.classList.remove('hidden');
    const isBehind = runTimeMs > ghostTimeMs || playerMoves > ghostTotalMoves;
    this.ghostPillEl.classList.toggle('is-finished', ghostFinished);
    this.ghostPillEl.classList.toggle('is-behind', !ghostFinished && isBehind);

    const tag = (label || 'GHOST').slice(0, 12);
    if (ghostFinished) {
      this.ghostPillTextEl.textContent = `${tag} FINISHED (${formatGhostTime(ghostTimeMs)}) • YOU ${formatGhostTime(runTimeMs)}`;
    } else {
      this.ghostPillTextEl.textContent = `${formatGhostTime(runTimeMs)} vs ${formatGhostTime(ghostTimeMs)} • M ${playerMoves}/${ghostMovesSoFar}`;
    }
  }

  private formatCoopTimer(seconds: number): string {
    const clamped = Math.max(0, seconds);
    const mins = Math.floor(clamped / 60);
    const secs = Math.floor(clamped % 60);
    const tenths = Math.floor((clamped % 1) * 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  public updateCoopTimerHUD(timeRemaining: number): void {
    this.coopTimerTextEl.textContent = this.formatCoopTimer(timeRemaining);
    this.coopTimerPillEl.classList.toggle('is-low', timeRemaining <= 15);
  }

  public updateCareerTimerHUD(timeRemaining: number): void {
    this.careerHudTimerEl.textContent = `⏱ ${this.formatCoopTimer(timeRemaining)}`;
    this.careerHudTimerEl.classList.toggle('is-warn', timeRemaining <= 15);
  }

  public syncRadioDialUI(stationId: RadioStationId, muted: boolean): void {
    this.currentRadioStation = stationId;
    const meta = RADIO_STATIONS.find((s) => s.id === stationId) ?? RADIO_STATIONS[0];
    const labelEl = this.root.querySelector('#btn-music-label');
    if (labelEl) {
      labelEl.textContent = `📻 ${meta.freq.replace(' FM', '')} ${meta.shortLabel}`;
    }
    this.musicBtnEl.title = `Valet Radio: ${meta.name} (${meta.freq}) — Click for dial or press T`;
    this.musicBtnEl.classList.toggle('is-muted', muted);
    this.radioEqDotEl.style.background = muted ? '#64748b' : meta.accent;
    this.radioEqDotEl.style.boxShadow = muted ? 'none' : `0 0 8px ${meta.accent}`;
    this.radioFreqEl.textContent = meta.freq;
    this.radioNowTitleEl.textContent = meta.name;
    this.radioNowSubEl.textContent = meta.tagline;
    this.radioKnobEl.style.transform = `rotate(${meta.dialAngleDeg}deg)`;

    this.radioStationsListEl.querySelectorAll('[data-radio-station]').forEach((btn) => {
      const el = btn as HTMLElement;
      el.classList.toggle('active', el.dataset.radioStation === meta.id);
    });
  }

  public updateHUD(params: {
    level: LevelDef;
    totalLevels?: number;
    mode: GameMode;
    moves: number;
    rewindCount: number;
    canRewind: boolean;
    movesUntilSwap: number;
    gravityShiftDeg: number;
    gravityShiftRemaining: number;
    unlockedBadgesCount: number;
    dailyStage: number;
    dailyTotalMoves: number;
    dailyDateKey?: string;
    muted: boolean;
    platformAudioEnabled?: boolean;
    careerBonusMoves?: number;
    musicTrackLabel?: string;
    musicTrackName?: string;
    radioStation?: RadioStationId;
    lightingMode?: LightingMode;
    lightingPreference?: LightingPreference;
    weatherMode?: WeatherMode;
    coopActivePlayer?: 1 | 2;
    coopTimeRemaining?: number;
    activeCareerMission?: CareerMissionDef | null;
    careerTimeRemaining?: number | null;
  }): void {
    const {
      level,
      totalLevels,
      mode,
      moves,
      rewindCount,
      canRewind,
      movesUntilSwap,
      gravityShiftDeg,
      gravityShiftRemaining,
      unlockedBadgesCount,
      dailyStage,
      dailyTotalMoves,
      dailyDateKey,
      muted,
      platformAudioEnabled = true,
      careerBonusMoves = 0,
      radioStation,
      lightingMode,
      lightingPreference,
      weatherMode,
      coopActivePlayer,
      coopTimeRemaining,
      activeCareerMission,
      careerTimeRemaining,
    } = params;

    const deckCount = totalLevels ?? (this.cachedLevels.length || 64);

    if (mode === 'career' && activeCareerMission) {
      this.lvlBadgeEl.textContent = activeCareerMission.isBoss
        ? `TIER ${activeCareerMission.tier} BOSS`
        : `VIP TIER ${activeCareerMission.tier}`;
    } else if (mode === 'daily') {
      this.lvlBadgeEl.textContent = `DAILY ${dailyStage + 1}/3`;
    } else if (mode === 'coop') {
      this.lvlBadgeEl.textContent = `CO-OP 2P • LVL ${level.number}`;
    } else if (mode === 'editor_test') {
      this.lvlBadgeEl.textContent = 'TEST MODE';
    } else if (mode === 'community_play') {
      this.lvlBadgeEl.textContent = 'COMMUNITY';
    } else if (mode === 'custom_play') {
      this.lvlBadgeEl.textContent = 'CUSTOM';
    } else if (level.chapter === 7) {
      this.lvlBadgeEl.textContent = `BONUS ${level.number} / ${deckCount}`;
    } else {
      this.lvlBadgeEl.textContent = `LVL ${level.number} / ${deckCount}`;
    }

    this.lvlNameEl.textContent = level.name;
    this.movesValEl.textContent = String(moves);
    this.parValEl.textContent = String(level.par);
    this.rewindBtnEl.disabled = !canRewind;
    this.rewindBadgeEl.textContent = String(rewindCount);

    this.backToEditorBtnEl.classList.toggle('hidden', mode !== 'editor_test');
    this.hudEditorBtnEl.classList.toggle('hidden', mode === 'editor_test');

    // Career VIP HUD strip
    const isCareer = mode === 'career' && Boolean(activeCareerMission);
    this.careerHudStripEl.classList.toggle('hidden', !isCareer);
    if (isCareer && activeCareerMission) {
      this.careerHudStripEl.classList.toggle('is-boss', activeCareerMission.isBoss);
      this.careerHudAvatarEl.textContent = activeCareerMission.vipPortraitIcon;
      this.careerHudAvatarEl.style.background = activeCareerMission.vipBgGradient;
      this.careerHudVipEl.textContent = activeCareerMission.isBoss
        ? `BOSS • ${activeCareerMission.vipName}`
        : activeCareerMission.vipName;

      if (activeCareerMission.moveLimit !== null) {
        const rem = Math.max(0, activeCareerMission.moveLimit + careerBonusMoves - moves);
        this.careerHudMovesEl.classList.remove('hidden');
        this.careerHudMovesEl.textContent = `${rem} MOVES LEFT`;
        this.careerHudMovesEl.classList.toggle('is-warn', rem <= 2);
      } else {
        this.careerHudMovesEl.classList.add('hidden');
      }

      if (activeCareerMission.timeLimitSec !== null) {
        this.careerHudTimerEl.classList.remove('hidden');
        this.updateCareerTimerHUD(careerTimeRemaining ?? activeCareerMission.timeLimitSec);
      } else {
        this.careerHudTimerEl.classList.add('hidden');
      }
    }

    // Co-op 2P Turn & Shared Countdown Timer pills
    const isCoop = mode === 'coop';
    this.coopTurnPillEl.classList.toggle('hidden', !isCoop);
    this.coopTimerPillEl.classList.toggle('hidden', !isCoop);
    if (isCoop) {
      const p = coopActivePlayer ?? 1;
      this.coopTurnPillEl.classList.toggle('coop-turn-p1', p === 1);
      this.coopTurnPillEl.classList.toggle('coop-turn-p2', p === 2);
      this.coopTurnTextEl.textContent = p === 1 ? 'PLAYER 1 TURN' : 'PLAYER 2 TURN';
      this.updateCoopTimerHUD(coopTimeRemaining ?? 90);
    }

    if (level.portalSwapInterval > 0) {
      this.swapPillEl.classList.remove('hidden');
      this.swapCountEl.textContent = String(movesUntilSwap);
      this.swapPillEl.classList.toggle('swap-imminent', movesUntilSwap === 1);
    } else {
      this.swapPillEl.classList.add('hidden');
    }

    if (gravityShiftDeg !== 0) {
      this.gravityPillEl.classList.remove('hidden');
      const remSuffix = gravityShiftRemaining > 0 ? ` (${gravityShiftRemaining})` : '';
      this.gravityLabelEl.textContent = `GRAVITY ${gravityShiftDeg}°${remSuffix}`;
    } else {
      this.gravityPillEl.classList.add('hidden');
    }

    if (mode === 'daily') {
      this.dailyBannerEl.classList.remove('hidden');
      const seedLabel = dailyDateKey ? `${dailyDateKey} • ` : '';
      this.dailyBannerEl.textContent = `${seedLabel}TOTAL: ${dailyTotalMoves + moves}`;
    } else {
      this.dailyBannerEl.classList.add('hidden');
    }

    if (isCareer && activeCareerMission) {
      this.bottomTip.innerHTML = `<strong class="accent-cyan">${activeCareerMission.vipName}:</strong> ${activeCareerMission.briefingQuote}`;
    } else if (isCoop) {
      const p = coopActivePlayer ?? 1;
      const pClass = p === 1 ? 'accent-cyan' : 'accent-amber';
      this.bottomTip.innerHTML = `<strong class="${pClass}">PLAYER ${p}'S TURN</strong> &bull; Take turns sliding vehicles before time runs out! &bull; <strong class="accent-violet">Z</strong> Rewind`;
    } else {
      this.bottomTip.innerHTML = level.subtitle
        ? `${level.subtitle} &bull; <strong class="accent-violet">Z</strong> Rewind &bull; <strong class="accent-cyan">P</strong> Photo &bull; <strong class="accent-cyan">T</strong> Radio &bull; <strong class="accent-cyan">N</strong> Night`
        : `Drag cars along their axis &bull; <strong class="accent-violet">Z</strong> Rewind &bull; <strong class="accent-cyan">P</strong> Photo &bull; <strong class="accent-cyan">T</strong> Radio &bull; Free the <strong class="accent-red">Red Car</strong>`;
    }

    this.hudBadgesBtnEl.textContent = `🏆 ${unlockedBadgesCount}/${ACHIEVEMENT_BADGES.length}`;
    this.titleBadgesBtnEl.textContent = `TROPHIES (${unlockedBadgesCount}/${ACHIEVEMENT_BADGES.length})`;

    const isNight = lightingMode === 'evening';
    this.lightingBtnEl.classList.toggle('hud-btn-night', isNight);
    this.lightingBtnEl.textContent = isNight ? '☾ NIGHT' : '☀ DAY';
    this.lightingBtnEl.title = `Garage Lighting: ${isNight ? 'Evening / Night Beams' : 'Studio Day'} (${lightingPreference ?? 'auto'}) — Press N to toggle`;
    this.paintShopLightBtn.classList.toggle('active-violet', isNight);
    this.paintShopLightBtn.textContent = isNight ? 'LIGHTING: NIGHT' : 'LIGHTING: DAY';

    const wm: WeatherMode = weatherMode ?? 'drizzle';
    this.weatherBtnEl.classList.toggle('hud-btn-weather-rain', wm === 'drizzle');
    this.weatherBtnEl.classList.toggle('hud-btn-weather-mist', wm === 'mist');
    this.weatherBtnEl.textContent = wm === 'drizzle' ? '🌧 RAIN' : wm === 'mist' ? '🌫 MIST' : '☁ CLEAR';
    this.weatherBtnEl.title =
      wm === 'drizzle'
        ? 'Atmosphere: Indoor Rain, Flicker & Headlight Dust Motes (W to cycle)'
        : wm === 'mist'
          ? 'Atmosphere: Garage Mist, Flicker & Headlight Dust Motes (W to cycle)'
          : 'Atmosphere: Clear Studio (W to enable Rain / Dust Motes)';

    this.syncRadioDialUI(radioStation ?? this.currentRadioStation, muted || !platformAudioEnabled);

    const s = getStrings();
    if (!platformAudioEnabled) {
      this.muteBtnEl.textContent = s.audioYtOff;
      this.muteBtnEl.classList.add('is-muted');
      this.muteBtnEl.title = s.audioMutedByYt;
    } else {
      this.muteBtnEl.textContent = muted ? s.sfxOff : s.sfxOn;
      this.muteBtnEl.classList.toggle('is-muted', muted);
      this.muteBtnEl.title = 'Toggle Sound (M)';
    }
  }

  public showStatusToast(message: string, durationMs = 2600): void {
    this.ytToastEl.textContent = message;
    this.ytToastEl.classList.add('visible');
    if (this.ytToastTimer !== null) {
      window.clearTimeout(this.ytToastTimer);
    }
    this.ytToastTimer = window.setTimeout(() => {
      this.ytToastEl.classList.remove('visible');
      this.ytToastTimer = null;
    }, durationMs);
  }

  public setHintButtonBusy(busy: boolean): void {
    const s = getStrings();
    this.hintBtnEl.disabled = busy;
    this.hintBtnEl.textContent = busy ? s.hintLoading : s.hintBtn;
  }

  public setRewardButtonBusy(busy: boolean): void {
    this.winRewardBtn.disabled = busy;
  }

  public applyLanguage(): void {
    const s = getStrings();
    const setText = (sel: string, txt: string) => {
      const el = this.root.querySelector(sel);
      if (el) el.textContent = txt;
    };
    setText('#btn-play', s.playDecks);
    setText('#btn-title-career', s.careerBtn);
    setText('#btn-title-daily', s.dailyBtn);
    setText('#btn-title-community', s.communityBtn);
    setText('#btn-title-coop', s.coopBtn);
    setText('#btn-title-paint', s.paintShopBtn);
    setText('#btn-title-editor', s.editorBtn);
    setText('#btn-reset', s.resetLabel);
    setText('#btn-levels', s.levelsLabel);
    const rwSpan = this.rewindBtnEl.querySelector('span:first-child');
    if (rwSpan) rwSpan.textContent = s.rewindLabel;
    this.hintBtnEl.textContent = s.hintBtn;
    this.winReplayBtn.textContent = s.replayBtn;
    const statLabels = this.hudBar.querySelectorAll('.stats-plate .stat-label');
    if (statLabels[0]) statLabels[0].textContent = s.movesLabel;
    if (statLabels[1]) statLabels[1].textContent = s.parLabel;

    const loadTitle = document.getElementById('yt-loading-title');
    if (loadTitle) loadTitle.textContent = s.loadingTitle;
    const loadStatus = document.getElementById('yt-loading-status');
    if (loadStatus && !loadStatus.dataset.error) {
      loadStatus.textContent = s.loadingAssets;
    }
    const loadRetry = document.getElementById('yt-loading-retry');
    if (loadRetry) loadRetry.textContent = s.retry;
  }

  public setLoadingState(message: string, showRetry = false): void {
    const overlay = document.getElementById('yt-loading-overlay');
    const status = document.getElementById('yt-loading-status');
    const retryBtn = document.getElementById('yt-loading-retry');
    const spinner = document.getElementById('yt-loading-spinner');
    if (overlay) overlay.classList.remove('hidden');
    if (status) {
      status.textContent = message;
      if (showRetry) status.dataset.error = '1';
      else delete status.dataset.error;
    }
    if (retryBtn) retryBtn.classList.toggle('hidden', !showRetry);
    if (spinner) spinner.classList.toggle('hidden', showRetry);
  }

  public hideLoadingOverlay(): void {
    const overlay = document.getElementById('yt-loading-overlay');
    if (overlay) {
      overlay.classList.add('is-done');
      overlay.classList.add('hidden');
    }
  }

  public setPaintShopTab(tab: 'cosmetics' | 'plate'): void {
    this.activePaintShopTab = tab;
    this.paintShopTabCosmeticsBtn.classList.toggle('active', tab === 'cosmetics');
    this.paintShopTabPlateBtn.classList.toggle('active', tab === 'plate');
    this.paintShopCosmeticsBody.classList.toggle('hidden', tab !== 'cosmetics');
    this.paintShopPlateBody.classList.toggle('hidden', tab !== 'plate');
    if (tab === 'plate') {
      this.renderLicensePlatePreview();
    }
  }

  private renderLicensePlatePreview(): void {
    renderLicensePlateCanvas(this.platePreviewCanvas, {
      text: this.activePlateText,
      badge: this.activePlateBadge,
    });
  }

  private renderLicensePlateBadges(): void {
    this.plateBadgesGrid.innerHTML = LICENSE_PLATE_BADGES.map((b) => {
      const active = this.activePlateBadge === b.id;
      const chipBg = `linear-gradient(135deg, ${b.flagColors[0]} 0%, ${b.flagColors[1]} 50%, ${b.flagColors[2]} 100%)`;
      return `
        <button class="plate-badge-card ${active ? 'active' : ''}" data-plate-badge="${b.id}">
          <span class="plate-flag-chip" style="background:${chipBg};color:#ffffff;text-shadow:0 1px 3px rgba(0,0,0,0.85);">${b.id}</span>
          <div>
            <div style="font-size:12.5px;font-weight:700;line-height:1.15;">${b.name}</div>
            <div style="font-size:10px;color:#94a3b8;">${b.regionLabel}</div>
          </div>
        </button>
      `;
    }).join('');

    this.plateBadgesGrid.querySelectorAll('[data-plate-badge]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        const badge = (btn as HTMLElement).dataset.plateBadge as LicensePlateBadgeId;
        this.activePlateBadge = badge;
        this.renderLicensePlatePreview();
        this.renderLicensePlateBadges();
        this.cb.onLicensePlateChange(this.activePlateText, this.activePlateBadge);
      });
    });
  }

  public populatePaintShop(params: {
    paintShop: PaintShopSave;
    availableStars: number;
    totalEarnedStars: number;
    lightingMode: LightingMode;
  }): void {
    const { paintShop, availableStars, lightingMode } = params;
    this.paintShopStarsEl.textContent = `★ ${availableStars} STARS`;
    this.paintShopFleetBtn.textContent = paintShop.applyToFleet
      ? 'SCOPE: ENTIRE FLEET'
      : 'SCOPE: HERO CAR';
    this.paintShopFleetBtn.classList.toggle('active', paintShop.applyToFleet);
    const isNight = lightingMode === 'evening';
    this.paintShopLightBtn.classList.toggle('active-violet', isNight);
    this.paintShopLightBtn.textContent = isNight ? 'LIGHTING: NIGHT' : 'LIGHTING: DAY';

    // Sync Custom License Plate state
    const plate = paintShop.licensePlate ?? DEFAULT_LICENSE_PLATE;
    this.activePlateText = plate.text || DEFAULT_LICENSE_PLATE.text;
    this.activePlateBadge = plate.badge || DEFAULT_LICENSE_PLATE.badge;
    if (document.activeElement !== this.plateTextInput) {
      this.plateTextInput.value = this.activePlateText;
    }
    this.renderLicensePlatePreview();
    this.renderLicensePlateBadges();
    this.setPaintShopTab(this.activePaintShopTab);

    this.paintShopPaintsEl.innerHTML = PAINT_FINISHES.map((p) => {
      const owned = paintShop.unlockedPaints.includes(p.id);
      const equipped = paintShop.equippedPaint === p.id;
      const canAfford = !p.careerExclusive && availableStars >= p.cost;
      const badgeCls = equipped
        ? 'is-equipped'
        : owned
          ? 'is-owned'
          : p.careerExclusive
            ? 'is-locked-cost'
            : canAfford
              ? 'is-cost'
              : 'is-locked-cost';
      const badgeTxt = equipped
        ? 'EQUIPPED'
        : owned
          ? 'OWNED'
          : p.careerExclusive
            ? 'CAREER VIP'
            : `★ ${p.cost}`;
      return `
        <button class="cosmetic-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}" data-ps-cat="paint" data-ps-id="${p.id}" data-ps-cost="${p.cost}">
          <div class="cosmetic-swatch" style="background:${p.swatchGradient}"></div>
          <div class="cosmetic-info">
            <div class="cosmetic-name">${p.name}</div>
            <span class="cosmetic-badge ${badgeCls}">${badgeTxt}</span>
          </div>
        </button>
      `;
    }).join('');

    this.paintShopRimsEl.innerHTML = RIM_STYLES.map((r) => {
      const owned = paintShop.unlockedRims.includes(r.id);
      const equipped = paintShop.equippedRim === r.id;
      const canAfford = !r.careerExclusive && availableStars >= r.cost;
      const badgeCls = equipped
        ? 'is-equipped'
        : owned
          ? 'is-owned'
          : r.careerExclusive
            ? 'is-locked-cost'
            : canAfford
              ? 'is-cost'
              : 'is-locked-cost';
      const badgeTxt = equipped
        ? 'EQUIPPED'
        : owned
          ? 'OWNED'
          : r.careerExclusive
            ? 'CAREER VIP'
            : `★ ${r.cost}`;
      return `
        <button class="cosmetic-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}" data-ps-cat="rim" data-ps-id="${r.id}" data-ps-cost="${r.cost}">
          <div class="cosmetic-swatch" style="background:radial-gradient(circle, ${r.accentColor} 0%, ${r.swatchColor} 72%);border-color:${r.accentColor};">◎</div>
          <div class="cosmetic-info">
            <div class="cosmetic-name">${r.name}</div>
            <span class="cosmetic-badge ${badgeCls}">${badgeTxt}</span>
          </div>
        </button>
      `;
    }).join('');

    this.paintShopDecalsEl.innerHTML = DECAL_STYLES.map((d) => {
      const owned = paintShop.unlockedDecals.includes(d.id);
      const equipped = paintShop.equippedDecal === d.id;
      const canAfford = !d.careerExclusive && availableStars >= d.cost;
      const badgeCls = equipped
        ? 'is-equipped'
        : owned
          ? 'is-owned'
          : d.careerExclusive
            ? 'is-locked-cost'
            : canAfford
              ? 'is-cost'
              : 'is-locked-cost';
      const badgeTxt = equipped
        ? 'EQUIPPED'
        : owned
          ? 'OWNED'
          : d.careerExclusive
            ? 'CAREER VIP'
            : `★ ${d.cost}`;
      return `
        <button class="cosmetic-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}" data-ps-cat="decal" data-ps-id="${d.id}" data-ps-cost="${d.cost}" title="${d.description}">
          <div class="cosmetic-swatch" style="background:rgba(15,23,42,0.95);color:${d.accentHex};border-color:${d.accentHex};font-size:13px;">${d.previewBadge}</div>
          <div class="cosmetic-info">
            <div class="cosmetic-name">${d.name}</div>
            <span class="cosmetic-badge ${badgeCls}">${badgeTxt}</span>
          </div>
        </button>
      `;
    }).join('');

    this.paintShopModal.querySelectorAll('[data-ps-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = btn as HTMLElement;
        const cat = el.dataset.psCat as 'paint' | 'rim' | 'decal';
        const id = el.dataset.psId!;
        const cost = parseInt(el.dataset.psCost || '0', 10);
        this.cb.onPaintShopSelectItem(cat, id, cost);
      });
    });
  }

  public populateCareerCampaign(careerSave: CareerSaveData): void {
    this.cachedCareerSave = careerSave;
    const summary = getCareerSummary(careerSave);
    this.careerRankTitleEl.textContent = summary.rankTitle;
    this.careerProgressPillEl.textContent = `${summary.completedCount} / ${summary.totalCount} REQUESTS`;
    this.careerStarsPillEl.textContent = `★ ${summary.totalStars} / ${summary.maxStars}`;

    if (!isCareerTierUnlocked(this.activeCareerTier, careerSave)) {
      this.activeCareerTier = 1;
    }

    this.renderCareerTierTabs();
    this.renderCareerMissions();
  }

  private renderCareerTierTabs(): void {
    const save = this.cachedCareerSave;
    if (!save) return;
    this.careerTierTabsEl.innerHTML = '';

    for (const t of CAREER_TIERS) {
      const unlocked = isCareerTierUnlocked(t.tier, save);
      const missions = getCareerTierMissions(t.tier);
      const cleared = missions.filter((m) => Boolean(save.completedMissions[m.id])).length;
      const btn = document.createElement('button');
      btn.className = `career-tier-tab ${this.activeCareerTier === t.tier ? 'active' : ''} ${unlocked ? '' : 'locked'}`;
      btn.disabled = !unlocked;
      btn.innerHTML = `
        <span class="career-tier-kicker" style="color:${unlocked ? t.accent : '#64748b'};">${unlocked ? `${t.rankBadge} • ${cleared}/${missions.length}` : `🔒 ${t.rankBadge}`}</span>
        <span class="career-tier-name">${t.name}</span>
      `;
      btn.title = unlocked ? t.subtitle : t.unlockHint;
      btn.addEventListener('click', () => {
        if (!unlocked) return;
        this.cb.onClickSound();
        this.activeCareerTier = t.tier;
        this.renderCareerTierTabs();
        this.renderCareerMissions();
      });
      this.careerTierTabsEl.appendChild(btn);
    }
  }

  private renderCareerMissions(): void {
    const save = this.cachedCareerSave;
    if (!save) return;
    const tierDef = CAREER_TIERS.find((t) => t.tier === this.activeCareerTier) ?? CAREER_TIERS[0];
    this.careerTierDescEl.textContent = tierDef.subtitle;
    this.careerMissionsGridEl.innerHTML = '';

    const missions = getCareerTierMissions(this.activeCareerTier);
    for (const m of missions) {
      const rec = save.completedMissions[m.id];
      const stars = rec?.stars ?? 0;
      const rewardKey = `${m.reward.category}:${m.reward.itemId}`;
      const claimed = save.unlockedRewards.includes(rewardKey) || Boolean(rec);

      const constraints: string[] = [`PAR ${m.level.par}`];
      if (m.moveLimit !== null) constraints.push(`MAX ${m.moveLimit} MOVES`);
      if (m.timeLimitSec !== null) constraints.push(`⏱ ${m.timeLimitSec}s LIMIT`);
      if (m.level.portalSwapInterval > 0) constraints.push(`SWAP /${m.level.portalSwapInterval}`);

      const card = document.createElement('div');
      card.className = `vip-card ${m.isBoss ? 'is-boss' : ''}`;
      card.innerHTML = `
        <div class="vip-card-head">
          <div class="vip-portrait" style="background:${m.vipBgGradient};">${m.vipPortraitIcon}</div>
          <div class="vip-meta">
            <div class="vip-role-row">
              <span class="vip-name">${m.vipName}</span>
              ${m.isBoss ? '<span class="boss-tag">BOSS GARAGE</span>' : `<span class="lvl-stars">${'★'.repeat(stars)}<span class="star-empty">${'★'.repeat(3 - stars)}</span></span>`}
            </div>
            <div class="vip-subtitle">${m.vipTitle}${m.isBoss ? ` • ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : ''}</div>
          </div>
        </div>
        <div class="vip-mission-title">${m.title}</div>
        <div class="vip-quote">${m.briefingQuote}</div>
        <div class="vip-constraints">
          ${constraints.map((c) => `<span class="tag ${m.isBoss ? 'tag-red' : ''}">${c}</span>`).join('')}
        </div>
        <div class="vip-reward-chip ${claimed ? 'claimed' : ''}">
          ${claimed ? '✓ UNLOCKED: ' : '🎁 REWARD: '}${m.reward.label}
        </div>
        <button class="btn ${m.isBoss ? 'btn-secondary' : 'btn-primary'} btn-sm" data-career-play="${m.id}" style="width:100%;margin-top:auto;">
          ${rec ? 'REPLAY REQUEST' : m.isBoss ? 'ENTER BOSS GARAGE' : 'ACCEPT VIP REQUEST'}
        </button>
      `;

      card.querySelector('[data-career-play]')!.addEventListener('click', () => {
        this.cb.onClickSound();
        this.closeModals();
        this.cb.onStartCareerMission(m);
      });
      this.careerMissionsGridEl.appendChild(card);
    }
  }

  public setPaintShopStatus(msg: string): void {
    this.paintShopStatusEl.textContent = msg;
  }

  private syncLevelSelectModeButtons(): void {
    this.lvlModeSoloBtn.classList.toggle('active', !this.levelSelectCoop);
    this.lvlModeCoopBtn.classList.toggle('active-coop', this.levelSelectCoop);
  }

  public showGravityShiftCue(label: string, stabilized = false): void {
    this.gravityCueTextEl.textContent = label;
    this.gravityCueEl.classList.toggle('stabilized', stabilized);
    this.gravityCueEl.classList.add('visible');

    if (!stabilized) {
      this.gravityPillEl.classList.remove('shift-flash');
      void this.gravityPillEl.offsetWidth;
      this.gravityPillEl.classList.add('shift-flash');
    }

    if (this.gravityCueTimer !== null) {
      window.clearTimeout(this.gravityCueTimer);
    }
    this.gravityCueTimer = window.setTimeout(() => {
      this.gravityCueEl.classList.remove('visible');
      this.gravityCueTimer = null;
    }, 1850);
  }

  public populateBadges(save: SaveData, campaignLevelIds?: Set<string>): void {
    this.cachedSave = save;
    if (campaignLevelIds) {
      this.cachedBadgeCampaignIds = campaignLevelIds;
    }
    const summary = getTrophySummary(save);
    this.badgesSummaryEl.textContent = `${summary.unlocked} / ${summary.total} TROPHIES`;
    this.hudBadgesBtnEl.textContent = `🏆 ${summary.unlocked}/${summary.total}`;
    this.titleBadgesBtnEl.textContent = `TROPHIES (${summary.unlocked}/${summary.total})`;

    // Tier summary pills
    const tiers: Array<'bronze' | 'silver' | 'gold' | 'platinum'> = ['bronze', 'silver', 'gold', 'platinum'];
    this.badgesTierBarEl.innerHTML = tiers
      .map((tier) => {
        const meta = TIER_META[tier];
        const t = summary.tiers[tier];
        return `<span class="tier-pill tier-${tier}">${meta.shortIcon} ${meta.label} <strong>${t.unlocked}/${t.total}</strong></span>`;
      })
      .join('');

    // Category filter tabs
    const categories: Array<'all' | AchievementCategory> = ['all', 'mastery', 'campaign', 'modes', 'community'];
    this.badgesTabsEl.innerHTML = categories
      .map(
        (cat) =>
          `<button class="badge-tab-btn ${this.badgeFilter === cat ? 'active' : ''}" data-badge-cat="${cat}">${CATEGORY_LABELS[cat]}</button>`
      )
      .join('');
    this.badgesTabsEl.querySelectorAll('[data-badge-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        this.badgeFilter = (btn as HTMLElement).dataset.badgeCat as 'all' | AchievementCategory;
        if (this.cachedSave) {
          this.populateBadges(this.cachedSave, this.cachedBadgeCampaignIds);
        }
      });
    });

    const filtered =
      this.badgeFilter === 'all'
        ? ACHIEVEMENT_BADGES
        : ACHIEVEMENT_BADGES.filter((b) => b.category === this.badgeFilter);

    this.badgesGridEl.innerHTML = filtered
      .map((badge) => {
        const prog = getBadgeProgress(badge, save, this.cachedBadgeCampaignIds);
        const tierMeta = TIER_META[badge.tier];
        const statusLabel = prog.unlocked
          ? 'UNLOCKED ✓'
          : prog.current > 0
            ? 'IN PROGRESS'
            : 'LOCKED';
        return `
        <div class="badge-card tier-${badge.tier} ${prog.unlocked ? `unlocked accent-${badge.accent}` : 'locked'}">
          <div class="badge-icon">${badge.icon}</div>
          <div class="badge-body">
            <div class="badge-head-row">
              <div class="badge-title">${badge.title}</div>
              <span class="badge-tier-tag tier-${badge.tier}">${tierMeta.shortIcon} ${tierMeta.label}</span>
            </div>
            <div class="badge-desc">${badge.description}</div>
            <div class="badge-prog-wrap">
              <div class="badge-prog-bar">
                <div class="badge-prog-fill" style="width:${prog.percent}%"></div>
              </div>
              <span class="badge-prog-text">${prog.current}/${prog.target}</span>
            </div>
            <span class="badge-status ${prog.unlocked ? 'is-unlocked' : 'is-locked'}">${statusLabel}</span>
          </div>
        </div>
      `;
      })
      .join('');
  }

  public showBadgeToast(badge: AchievementBadgeDef): void {
    this.toastQueue.push(badge);
    if (this.toastTimer === null) {
      this.flushNextToast();
    }
  }

  private flushNextToast(): void {
    const next = this.toastQueue.shift();
    if (!next) {
      this.toastTimer = null;
      return;
    }
    const tierMeta = TIER_META[next.tier];
    this.badgeToastEl.classList.remove('tier-bronze', 'tier-silver', 'tier-gold', 'tier-platinum');
    this.badgeToastEl.classList.add(`tier-${next.tier}`);
    this.badgeToastIconEl.textContent = next.icon;
    this.badgeToastKickerEl.textContent = `${tierMeta.shortIcon} ${tierMeta.label} TROPHY UNLOCKED`;
    this.badgeToastTitleEl.textContent = next.title;
    this.badgeToastDescEl.textContent = next.description;
    this.badgeToastEl.classList.add('visible');

    this.toastTimer = window.setTimeout(() => {
      this.badgeToastEl.classList.remove('visible');
      this.toastTimer = window.setTimeout(() => {
        this.toastTimer = null;
        this.flushNextToast();
      }, 280);
    }, 3400);
  }

  public flashPortalSwap(): void {
    this.swapPillEl.classList.remove('swap-flash');
    void this.swapPillEl.offsetWidth;
    this.swapPillEl.classList.add('swap-flash');
  }

  public flashRewind(): void {
    this.rewindFlashEl.classList.remove('active');
    void this.rewindFlashEl.offsetWidth;
    this.rewindFlashEl.classList.add('active');
  }

  public populateLevelSelect(levels: LevelDef[], save: SaveData, activeIndex: number): void {
    this.cachedLevels = levels;
    this.cachedSave = save;
    this.cachedActiveIndex = activeIndex;

    let total = 0;
    const maxStars = levels.length * 3;
    for (const lvl of levels) {
      total += save.starsByLevel[lvl.id] ?? 0;
    }
    const allStars = Object.values(save.starsByLevel).reduce((a, b) => a + b, 0);
    this.totalStarsEl.textContent =
      allStars > total ? `★ ${total} / ${maxStars} (ALL: ${allStars})` : `★ ${total} / ${maxStars}`;

    this.syncLevelSelectModeButtons();
    this.renderChapterTabs();
    this.renderLevelGrid();
  }

  private renderChapterTabs(): void {
    this.chapterTabsEl.innerHTML = '';

    for (const ch of CAMPAIGN_CHAPTERS) {
      const btn = document.createElement('button');
      const isBonus = ch.tier === 7;
      btn.className = `chapter-tab ${isBonus ? 'bonus-tab ' : ''}${this.activeChapterTab === ch.tier ? 'active' : ''}`;
      btn.textContent = isBonus
        ? `✦ ${ch.name} (${ch.range})`
        : `T${ch.tier}: ${ch.name} (${ch.range})`;
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        this.activeChapterTab = ch.tier;
        this.renderChapterTabs();
        this.renderLevelGrid();
      });
      this.chapterTabsEl.appendChild(btn);
    }

    const customCount = this.cachedSave?.customLevels.length ?? 0;
    const customTab = document.createElement('button');
    customTab.className = `chapter-tab custom-tab ${this.activeChapterTab === 'custom' ? 'active' : ''}`;
    customTab.textContent = `★ CUSTOM (${customCount})`;
    customTab.addEventListener('click', () => {
      this.cb.onClickSound();
      this.activeChapterTab = 'custom';
      this.renderChapterTabs();
      this.renderLevelGrid();
    });
    this.chapterTabsEl.appendChild(customTab);
  }

  private renderLevelGrid(): void {
    const save = this.cachedSave;
    if (!save) return;
    this.levelGridEl.innerHTML = '';

    if (this.activeChapterTab === 'custom') {
      // Create New Level Card
      const createCard = document.createElement('button');
      createCard.className = 'lvl-card';
      createCard.style.borderColor = 'rgba(168,85,247,0.6)';
      createCard.innerHTML = `
        <div class="lvl-card-top">
          <span class="lvl-num" style="color:#c084fc;">+ NEW DECK</span>
        </div>
        <div class="lvl-card-title">Open 3D Level Editor</div>
        <div class="lvl-card-meta">Design, verify, test, and share your own portal puzzles.</div>
        <div class="lvl-tags"><span class="tag tag-violet">EDITOR</span><span class="tag">IMPORT CODE</span></div>
      `;
      createCard.addEventListener('click', () => {
        this.cb.onClickSound();
        this.closeModals();
        this.cb.onOpenEditor();
      });
      this.levelGridEl.appendChild(createCard);

      for (const lvl of save.customLevels) {
        const card = document.createElement('div');
        card.className = 'lvl-card';
        const tags: Array<{ text: string; cls: string }> = [];
        if (lvl.portals.length > 0) tags.push({ text: 'PORTAL', cls: '' });
        if (lvl.portalSwapInterval > 0) tags.push({ text: `SWAP /${lvl.portalSwapInterval}`, cls: 'tag-amber' });
        if (lvl.oneWayTiles.length > 0) tags.push({ text: '1-WAY', cls: '' });
        if (lvl.oilSlicks && lvl.oilSlicks.length > 0) tags.push({ text: 'OIL', cls: 'tag-violet' });
        if (lvl.securityGates && lvl.securityGates.length > 0)
          tags.push({ text: 'GATE', cls: 'tag-red' });
        if (lvl.hazardCones && lvl.hazardCones.length > 0)
          tags.push({ text: 'CONE', cls: 'tag-orange' });

        card.innerHTML = `
          <div class="lvl-card-top">
            <span class="lvl-num" style="color:#c084fc;">CUSTOM</span>
            <span class="lvl-stars">${'★'.repeat(save.starsByLevel[lvl.id] ?? 0)}<span class="star-empty">${'★'.repeat(3 - (save.starsByLevel[lvl.id] ?? 0))}</span></span>
          </div>
          <div class="lvl-card-title">${lvl.name}</div>
          <div class="lvl-card-meta">PAR ${lvl.par} &bull; ${lvl.vehicles.length} Vehicles</div>
          <div class="lvl-tags">${tags.map((t) => `<span class="tag ${t.cls}">${t.text}</span>`).join('')}</div>
          <div class="custom-card-actions">
            <button class="btn btn-primary btn-sm" data-act="play">PLAY</button>
            <button class="btn btn-ghost btn-sm" data-act="edit">EDIT</button>
            <button class="btn btn-ghost btn-sm" data-act="del" style="color:#fda4af;">DEL</button>
          </div>
        `;
        card.querySelector('[data-act="play"]')!.addEventListener('click', (e) => {
          e.stopPropagation();
          this.cb.onClickSound();
          this.closeModals();
          this.cb.onPlayCustomLevel(lvl);
        });
        card.querySelector('[data-act="edit"]')!.addEventListener('click', (e) => {
          e.stopPropagation();
          this.cb.onClickSound();
          this.closeModals();
          this.cb.onEditCustomLevel(lvl);
        });
        card.querySelector('[data-act="del"]')!.addEventListener('click', (e) => {
          e.stopPropagation();
          this.cb.onClickSound();
          this.cb.onDeleteCustomLevel(lvl.id);
        });
        this.levelGridEl.appendChild(card);
      }
      return;
    }

    const tier = this.activeChapterTab;
    this.cachedLevels.forEach((lvl, idx) => {
      if ((lvl.chapter ?? 1) !== tier) return;
      const stars = save.starsByLevel[lvl.id] ?? 0;
      const best = save.bestMovesByLevel[lvl.id];
      const coopBest = save.coopBestScoreByLevel[lvl.id];

      const tags: Array<{ text: string; cls: string }> = [];
      if ((lvl.chapter ?? 1) >= 5 || lvl.number % 4 === 0) tags.push({ text: 'NIGHT', cls: 'tag-violet' });
      if (lvl.portals.length === 2) tags.push({ text: '1 PORTAL', cls: '' });
      if (lvl.portals.length === 4) tags.push({ text: '2 PORTALS', cls: '' });
      if (lvl.portalSwapInterval > 0) tags.push({ text: `SWAP /${lvl.portalSwapInterval}`, cls: 'tag-amber' });
      if (lvl.oneWayTiles.length > 0) tags.push({ text: '1-WAY', cls: '' });
      if (lvl.oilSlicks && lvl.oilSlicks.length > 0) tags.push({ text: 'OIL', cls: 'tag-violet' });
      if (lvl.securityGates && lvl.securityGates.length > 0)
        tags.push({ text: 'GATE', cls: 'tag-red' });
      if (lvl.hazardCones && lvl.hazardCones.length > 0)
        tags.push({ text: 'CONE', cls: 'tag-orange' });

      const card = document.createElement('button');
      card.className = `lvl-card ${idx === this.cachedActiveIndex ? 'active' : ''}`;
      card.innerHTML = `
        <div class="lvl-card-top">
          <span class="lvl-num">#${lvl.number}</span>
          <span class="lvl-stars">${'★'.repeat(stars)}<span class="star-empty">${'★'.repeat(3 - stars)}</span></span>
        </div>
        <div class="lvl-card-title">${lvl.name}</div>
        <div class="lvl-card-meta">
          <span>PAR ${lvl.par}${best !== undefined ? ` • BEST ${best}` : ''}${coopBest ? ` • 2P ${coopBest}` : ''}</span>
        </div>
        <div class="lvl-tags">${tags.map((t) => `<span class="tag ${t.cls}">${t.text}</span>`).join('')}</div>
      `;
      card.addEventListener('click', () => {
        this.cb.onClickSound();
        this.closeModals();
        this.cb.onSelectLevel(idx, this.levelSelectCoop);
      });
      this.levelGridEl.appendChild(card);
    });
  }

  // ==================== DEDICATED PHOTO MODE UI ====================

  public showPhotoMode(): void {
    this.closeModals();
    this.hudBar.classList.add('hidden');
    this.bottomTip.classList.add('hidden');
    this.photoOverlay.classList.remove('hidden');
    this.renderPlacedStickers();
    this.cb.onPhotoSettingsChange({ ...this.photoSettings });
  }

  public hidePhotoMode(): void {
    this.photoOverlay.classList.add('hidden');
    this.draggingStickerUid = null;
    this.hudBar.classList.remove('hidden');
    this.bottomTip.classList.remove('hidden');
  }

  public isPhotoModeOpen(): boolean {
    return !this.photoOverlay.classList.contains('hidden');
  }

  public getPhotoSettings(): PhotoModeSettings {
    return { ...this.photoSettings };
  }

  public triggerShutterFlashAndToast(message = '📷 SNAPSHOT SAVED TO DOWNLOADS!'): void {
    this.shutterFlashEl.classList.remove('active');
    void this.shutterFlashEl.offsetWidth;
    this.shutterFlashEl.classList.add('active');

    this.snapshotToastEl.textContent = message;
    this.snapshotToastEl.classList.add('visible');
    if (this.snapshotToastTimer !== null) {
      window.clearTimeout(this.snapshotToastTimer);
    }
    this.snapshotToastTimer = window.setTimeout(() => {
      this.snapshotToastEl.classList.remove('visible');
      this.snapshotToastTimer = null;
    }, 2400);
  }

  private addPlacedSticker(kind: PhotoStickerKind): void {
    const uid = `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    // Slightly stagger each new sticker so multiple stamps don't overlap identically
    const offset = (this.placedStickers.length % 5) * 0.04;
    const st: PlacedSticker = {
      uid,
      kind,
      nx: Math.min(0.82, 0.36 + offset),
      ny: Math.min(0.68, 0.34 + offset),
      scale: 0.9,
      rotationDeg: 0,
    };
    this.placedStickers.push(st);
    this.selectedStickerUid = uid;
    this.renderPlacedStickers();
  }

  private modifySelectedSticker(fn: (s: PlacedSticker) => void): void {
    if (!this.selectedStickerUid) return;
    const st = this.placedStickers.find((s) => s.uid === this.selectedStickerUid);
    if (!st) return;
    fn(st);
    this.renderPlacedStickers();
  }

  private renderPlacedStickers(): void {
    this.photoStickerLayer.innerHTML = '';
    this.photoStickerEditBar.classList.toggle('hidden', this.placedStickers.length === 0);

    for (const st of this.placedStickers) {
      const def = getStickerDef(st.kind);
      const wrap = document.createElement('div');
      wrap.className = `photo-placed-sticker ${st.uid === this.selectedStickerUid ? 'selected' : ''}`;
      wrap.dataset.stickerUid = st.uid;
      wrap.style.left = `${st.nx * 100}%`;
      wrap.style.top = `${st.ny * 100}%`;
      wrap.style.transform = `translate(-50%, -50%) rotate(${st.rotationDeg}deg) scale(${st.scale})`;

      const img = document.createElement('img');
      img.src = getStickerDataUrl(st.kind);
      img.alt = def.label;
      img.width = def.baseWidth + 44;
      img.height = def.baseHeight + 44;
      wrap.appendChild(img);

      wrap.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.selectedStickerUid = st.uid;
        this.draggingStickerUid = st.uid;
        this.photoStickerLayer.querySelectorAll('.photo-placed-sticker').forEach((el) => {
          el.classList.toggle('selected', (el as HTMLElement).dataset.stickerUid === st.uid);
        });
      });

      this.photoStickerLayer.appendChild(wrap);
    }
  }

  // ==================== DAILY CHALLENGE & GLOBAL LEADERBOARD ====================

  private formatResetCountdown(): string {
    const now = new Date();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
    const diffSec = Math.max(0, Math.floor((tomorrow.getTime() - now.getTime()) / 1000));
    const h = Math.floor(diffSec / 3600);
    const m = Math.floor((diffSec % 3600) / 60);
    const s = diffSec % 60;
    return `NEXT SEED IN ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  public populateDailyLeaderboard(
    dateKey: string,
    entries: DailyLeaderboardEntry[],
    totalPar: number,
    playerBestMoves?: number,
    playerBestTimeMs?: number
  ): void {
    this.dailySeedBadgeEl.textContent = `📅 DAILY SEED: ${dateKey} • TOTAL PAR ${totalPar}`;
    this.dailyResetTimerEl.textContent = this.formatResetCountdown();

    const playerRankIdx = entries.findIndex((e) => e.isPlayer);
    const rankStr =
      playerRankIdx >= 0 ? ` • Global Rank: <strong class="accent-green">#${playerRankIdx + 1} / ${entries.length}</strong>` : '';
    const timeStr = playerBestTimeMs ? ` in <strong>${formatGhostTime(playerBestTimeMs)}</strong>` : '';

    this.dailySummaryEl.innerHTML =
      playerBestMoves !== undefined
        ? `Every player gets the exact same 3 seeded puzzles today. Your Best: <strong class="accent-cyan">${playerBestMoves} moves</strong>${timeStr}${rankStr}.`
        : `Every player worldwide gets the exact same 3 date-seeded parking puzzles today. Ranked ascending by total moves, then fastest time!`;

    const startBtn = this.root.querySelector('#btn-start-daily') as HTMLButtonElement | null;
    if (startBtn) {
      startBtn.textContent = playerBestMoves !== undefined ? 'REPLAY DAILY CHALLENGE' : 'PLAY DAILY CHALLENGE';
    }

    this.dailyListEl.innerHTML = entries
      .map(
        (e, idx) => `
        <div class="lb-row-grid ${e.isPlayer ? 'lb-player' : ''}">
          <span class="lb-rank">#${idx + 1}</span>
          <span class="lb-name">${e.name}</span>
          <span class="lb-region">${e.region || 'GLB'}</span>
          <span class="lb-moves-col">${e.totalMoves} M</span>
          <span class="lb-time">${formatGhostTime(e.totalTimeMs || 0)}</span>
        </div>
      `
      )
      .join('');
  }

  // ==================== COMMUNITY LEVEL SHARING HUB ====================

  public populateCommunityHub(save: SaveData): void {
    this.cachedSave = save;
    this.renderCommunityTabs();
    this.renderCommunityGrid();
  }

  private renderCommunityTabs(): void {
    const tabs: Array<{ id: CommunityFilterState['difficulty']; label: string }> = [
      { id: 'all', label: 'ALL PUZZLES' },
      { id: 'chill', label: 'CHILL' },
      { id: 'standard', label: 'STANDARD' },
      { id: 'tricky', label: 'TRICKY' },
      { id: 'master', label: 'MASTER' },
      { id: 'mine', label: `MY UPLOADS (${this.cachedSave?.communityLevels.length ?? 0})` },
    ];
    this.communityTabsEl.innerHTML = '';
    for (const tab of tabs) {
      const btn = document.createElement('button');
      btn.className = `chapter-tab ${tab.id === 'mine' ? 'custom-tab ' : ''}${this.communityFilter.difficulty === tab.id ? 'active' : ''}`;
      btn.textContent = tab.label;
      btn.addEventListener('click', () => {
        this.cb.onClickSound();
        this.communityFilter.difficulty = tab.id;
        this.renderCommunityTabs();
        this.renderCommunityGrid();
      });
      this.communityTabsEl.appendChild(btn);
    }
  }

  private renderCommunityGrid(): void {
    const save = this.cachedSave;
    if (!save) return;
    const list = mergeAndFilterCommunityLevels(
      save.communityLevels,
      save.communityRatings,
      save.communityPlaysById,
      this.communityFilter
    );
    this.communityCountEl.textContent = `${list.length} PUZZLE${list.length === 1 ? '' : 'S'}`;
    this.communityGridEl.innerHTML = '';

    if (list.length === 0) {
      this.communityGridEl.innerHTML = `
        <div class="comm-card" style="grid-column:1 / -1;text-align:center;padding:22px;">
          <div class="comm-title">No matching community puzzles found</div>
          <div class="comm-desc">Try clearing your search filter, or publish your own parking garage puzzle from the 3D Level Editor!</div>
        </div>
      `;
      return;
    }

    for (const entry of list) {
      const diffMeta = DIFFICULTY_META[entry.difficulty];
      const lvl = entry.level;
      const tags: Array<{ text: string; cls: string }> = [
        { text: diffMeta.label, cls: diffMeta.colorClass },
      ];
      if (lvl.portals.length > 0) tags.push({ text: 'PORTAL', cls: '' });
      if (lvl.portalSwapInterval > 0) tags.push({ text: `SWAP /${lvl.portalSwapInterval}`, cls: 'tag-amber' });
      if (lvl.oneWayTiles.length > 0) tags.push({ text: '1-WAY', cls: '' });
      if (lvl.oilSlicks && lvl.oilSlicks.length > 0) tags.push({ text: 'OIL', cls: 'tag-violet' });
      if (lvl.securityGates && lvl.securityGates.length > 0) tags.push({ text: 'GATE', cls: 'tag-red' });
      if (lvl.hazardCones && lvl.hazardCones.length > 0) tags.push({ text: 'CONE', cls: 'tag-orange' });

      const avgLabel =
        entry.effectiveCount > 0
          ? `★ ${entry.effectiveAvg.toFixed(1)} (${entry.effectiveCount})`
          : '★ NEW';

      const card = document.createElement('div');
      card.className = 'comm-card';
      card.innerHTML = `
        <div class="comm-card-head">
          <div>
            <div class="comm-title">${entry.title}</div>
            <div class="comm-author">by ${entry.author} &bull; ${entry.effectivePlays} plays</div>
          </div>
          <span class="lvl-num">PAR ${lvl.par}</span>
        </div>
        <div class="comm-desc">${entry.description}</div>
        <div class="lvl-tags">${tags.map((t) => `<span class="tag ${t.cls}">${t.text}</span>`).join('')}</div>
        <div class="comm-rating-row">
          <span class="comm-avg">${avgLabel}</span>
          <div class="rate-stars" title="Rate this puzzle (1-5 stars)">
            ${[1, 2, 3, 4, 5]
              .map(
                (n) =>
                  `<button class="rate-star-btn ${entry.myRating >= n ? 'lit' : ''}" data-rate="${n}" aria-label="Rate ${n} stars">★</button>`
              )
              .join('')}
          </div>
        </div>
        <div class="comm-actions">
          <button class="btn btn-primary btn-sm" data-cact="play">PLAY</button>
          <button class="btn btn-ghost btn-sm" data-cact="remix">REMIX</button>
          <button class="btn btn-ghost btn-sm" data-cact="code">COPY CODE</button>
          ${
            entry.isPlayerPublished
              ? `<button class="btn btn-ghost btn-sm" data-cact="del" style="color:#fda4af;">DEL</button>`
              : ''
          }
        </div>
      `;

      card.querySelectorAll('[data-rate]').forEach((starBtn) => {
        starBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const stars = parseInt((starBtn as HTMLElement).dataset.rate || '5', 10);
          this.cb.onRateCommunityLevel(entry.id, stars);
        });
      });

      card.querySelector('[data-cact="play"]')!.addEventListener('click', () => {
        this.cb.onClickSound();
        this.closeModals();
        this.cb.onPlayCommunityLevel(entry);
      });

      card.querySelector('[data-cact="remix"]')!.addEventListener('click', () => {
        this.cb.onClickSound();
        this.closeModals();
        this.cb.onRemixCommunityLevel(entry);
      });

      card.querySelector('[data-cact="code"]')!.addEventListener('click', async (e) => {
        this.cb.onClickSound();
        const btn = e.currentTarget as HTMLButtonElement;
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(entry.code);
          }
        } catch {
          // Ignore clipboard errors in headless environments
        }
        btn.textContent = 'COPIED!';
        setTimeout(() => {
          btn.textContent = 'COPY CODE';
        }, 1200);
      });

      const delBtn = card.querySelector('[data-cact="del"]');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          this.cb.onClickSound();
          this.cb.onDeleteCommunityLevel(entry.id);
        });
      }

      this.communityGridEl.appendChild(card);
    }
  }

  public openPublishModal(params: {
    defaultTitle: string;
    defaultAuthor: string;
    code: string;
  }): void {
    this.publishTitleInput.value = params.defaultTitle;
    this.publishAuthorInput.value = params.defaultAuthor;
    this.publishDescInput.value = '';
    this.publishCodePreview.value = params.code;
    this.publishStatusEl.textContent = 'Set a title, nickname & difficulty tag, then publish to the Community Hub!';
    this.publishStatusEl.classList.remove('ok', 'err');
    this.openModal('publish');
  }

  public showLevelComplete(params: {
    mode: GameMode;
    level: LevelDef;
    moves: number;
    stars: number;
    hasNext: boolean;
    dailyFinished: boolean;
    dailyTotalMoves: number;
    dailyTotalTimeMs?: number;
    runTimeMs?: number;
    newGhostPB?: boolean;
    communityEntryId?: string;
    communityMyRating?: number;
    careerSummary?: {
      mission: CareerMissionDef;
      newlyUnlockedReward: boolean;
      unlockedNextTier: boolean;
    };
    coopSummary?: {
      teamScore: number;
      timeBonus: number;
      timeRemaining: number;
      p1Moves: number;
      p2Moves: number;
      isNewRecord: boolean;
    };
  }): void {
    const {
      mode,
      level,
      moves,
      stars,
      hasNext,
      dailyFinished,
      dailyTotalMoves,
      dailyTotalTimeMs,
      runTimeMs,
      newGhostPB,
      communityEntryId,
      communityMyRating,
      careerSummary,
      coopSummary,
    } = params;
    const timeSuffix =
      typeof runTimeMs === 'number' && runTimeMs > 0
        ? ` • ${formatGhostTime(runTimeMs)}${newGhostPB ? ' (NEW GHOST PB!)' : ''}`
        : '';

    this.winKickerEl.textContent =
      mode === 'career' && careerSummary
        ? careerSummary.mission.isBoss
          ? `TIER ${careerSummary.mission.tier} BOSS GARAGE CONQUERED`
          : `VIP REQUEST DELIVERED • ${careerSummary.mission.vipName.toUpperCase()}`
        : mode === 'coop'
          ? '2P VALET TEAM VICTORY'
          : mode === 'community_play'
            ? 'COMMUNITY PUZZLE CLEARED'
            : 'VEHICLE CLEARED';
    this.winRewardBtn.classList.add('hidden');
    this.winRewardBtn.disabled = false;
    this.winGhostBtn.classList.toggle(
      'hidden',
      mode === 'coop' || mode === 'community_play' || mode === 'career'
    );

    // Inline 1-5 Star Rating box when clearing a Community Hub level
    this.activeCommunityWinId = mode === 'community_play' && communityEntryId ? communityEntryId : null;
    this.winRateBoxEl.classList.toggle('hidden', !this.activeCommunityWinId);
    if (this.activeCommunityWinId) {
      this.renderWinCommunityRating(this.activeCommunityWinId, communityMyRating ?? 0);
    }

    // Career VIP quote & exclusive reward banner
    const showCareerBox = mode === 'career' && Boolean(careerSummary);
    this.winCareerBoxEl.classList.toggle('hidden', !showCareerBox);
    if (showCareerBox && careerSummary) {
      this.winCareerQuoteEl.textContent = `${careerSummary.mission.vipPortraitIcon} ${careerSummary.mission.vipName}: ${careerSummary.mission.victoryQuote}`;
      const tierMsg = careerSummary.unlockedNextTier
        ? ` • TIER ${careerSummary.mission.tier + 1} UNLOCKED!`
        : '';
      this.winCareerUnlockEl.textContent = careerSummary.newlyUnlockedReward
        ? `🎁 NEW PAINT SHOP REWARD UNLOCKED: ${careerSummary.mission.reward.label}${tierMsg}`
        : `✓ REWARD OWNED: ${careerSummary.mission.reward.label}${tierMsg}`;
    }

    if (mode === 'career' && careerSummary) {
      this.winTitleEl.textContent = careerSummary.mission.isBoss
        ? 'BOSS GARAGE CLEARED!'
        : `${careerSummary.mission.title} COMPLETE!`;
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.textContent = `Moves: ${moves} • Par: ${level.par}${timeSuffix}`;
      this.winNextBtn.textContent = hasNext ? 'NEXT VIP REQUEST' : 'CAREER HQ';
    } else if (mode === 'coop' && coopSummary) {
      this.winTitleEl.textContent = `TEAM SCORE: ${coopSummary.teamScore.toLocaleString()}${coopSummary.isNewRecord ? ' ★' : ''}`;
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.innerHTML = `Time Bonus: <strong class="accent-green">+${coopSummary.timeBonus}</strong> (${this.formatCoopTimer(coopSummary.timeRemaining)} left)<br>P1: <strong>${coopSummary.p1Moves} moves</strong> &bull; P2: <strong>${coopSummary.p2Moves} moves</strong> &bull; Par: ${level.par}`;
      this.winNextBtn.textContent = hasNext ? 'NEXT CO-OP DECK' : 'LEVEL SELECT';
    } else if (mode === 'editor_test') {
      this.winTitleEl.textContent = 'CUSTOM DECK VERIFIED!';
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.textContent = `Cleared in ${moves} moves (Par: ${level.par})${timeSuffix}`;
      this.winNextBtn.textContent = 'BACK TO EDITOR';
    } else if (mode === 'community_play') {
      this.winTitleEl.textContent = `${level.name} CLEARED!`;
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.textContent = `Moves: ${moves} • Par: ${level.par}${timeSuffix}`;
      this.winNextBtn.textContent = 'COMMUNITY HUB';
    } else if (mode === 'custom_play') {
      this.winTitleEl.textContent = `${level.name} CLEARED!`;
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.textContent = `Moves: ${moves} • Par: ${level.par}${timeSuffix}`;
      this.winNextBtn.textContent = 'LEVEL SELECT';
    } else if (mode === 'daily' && dailyFinished) {
      const totalTimeStr =
        typeof dailyTotalTimeMs === 'number' && dailyTotalTimeMs > 0
          ? ` • Time: ${formatGhostTime(dailyTotalTimeMs)}`
          : '';
      this.winTitleEl.textContent = 'DAILY CHALLENGE COMPLETE!';
      this.winStarsEl.innerHTML = `<span class="star-lit">★★★</span>`;
      this.winStatsEl.textContent = `Total Moves: ${dailyTotalMoves}${totalTimeStr} • Ranked on Global Leaderboard!`;
      this.winNextBtn.textContent = 'VIEW LEADERBOARD';
    } else if (mode === 'daily') {
      this.winTitleEl.textContent = `${level.name} CLEARED!`;
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.textContent = `Moves: ${moves} (Par ${level.par}) • Running Total: ${dailyTotalMoves}`;
      this.winNextBtn.textContent = 'NEXT DAILY';
    } else {
      this.winTitleEl.textContent = `DECK ${level.number} CLEARED!`;
      this.winStarsEl.innerHTML = `<span class="star-lit">${'★'.repeat(stars)}</span><span class="star-empty">${'★'.repeat(3 - stars)}</span>`;
      this.winStatsEl.textContent = `Moves: ${moves} • Par: ${level.par}${timeSuffix}`;
      this.winNextBtn.textContent = hasNext ? 'NEXT LEVEL' : 'DAILY CHALLENGE';
    }
    this.openModal('win');
  }

  private renderWinCommunityRating(entryId: string, myRating: number): void {
    this.winRateStarsEl.innerHTML = [1, 2, 3, 4, 5]
      .map(
        (n) =>
          `<button class="rate-star-btn ${myRating >= n ? 'lit' : ''}" data-wrate="${n}" style="font-size:24px;">★</button>`
      )
      .join('');
    this.winRateStarsEl.querySelectorAll('[data-wrate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const stars = parseInt((btn as HTMLElement).dataset.wrate || '5', 10);
        this.cb.onRateCommunityLevel(entryId, stars);
        this.renderWinCommunityRating(entryId, stars);
      });
    });
  }

  public showCoopTimeUp(
    level: LevelDef,
    p1Moves: number,
    p2Moves: number,
    rewardAvailable = true
  ): void {
    const s = getStrings();
    this.winKickerEl.textContent = 'CO-OP 2P COUNTDOWN EXPIRED';
    this.winTitleEl.textContent = "TIME'S UP!";
    this.winStarsEl.innerHTML = `<span class="star-empty">★★★</span>`;
    this.winStatsEl.innerHTML = `Deck ${level.number}: ${level.name}<br>P1: <strong>${p1Moves} moves</strong> &bull; P2: <strong>${p2Moves} moves</strong>`;
    this.winCareerBoxEl.classList.add('hidden');
    this.winRateBoxEl.classList.add('hidden');
    this.winGhostBtn.classList.add('hidden');
    this.winRewardBtn.textContent = s.overtimeRewardBtn;
    this.winRewardBtn.disabled = false;
    this.winRewardBtn.classList.toggle('hidden', !rewardAvailable);
    this.winNextBtn.textContent = 'RETRY CO-OP';
    this.openModal('win');
  }

  public showCareerFailed(
    mission: CareerMissionDef,
    reason: 'moves' | 'time',
    rewardAvailable = true
  ): void {
    const s = getStrings();
    this.winKickerEl.textContent = mission.isBoss ? 'BOSS GARAGE LOCKDOWN' : 'VIP REQUEST FAILED';
    this.winTitleEl.textContent = reason === 'time' ? "TIME'S UP!" : 'OUT OF MOVES!';
    this.winStarsEl.innerHTML = `<span class="star-empty">★★★</span>`;
    this.winStatsEl.innerHTML = `${mission.vipPortraitIcon} <strong>${mission.vipName}</strong> &bull; ${mission.title}<br>${
      reason === 'time'
        ? `Delivery exceeded the ${mission.timeLimitSec}s VIP deadline.`
        : `Exceeded the ${mission.moveLimit}-move VIP limit.`
    }`;
    this.winCareerBoxEl.classList.add('hidden');
    this.winRateBoxEl.classList.add('hidden');
    this.winGhostBtn.classList.add('hidden');
    this.winRewardBtn.textContent =
      reason === 'time' ? s.overtimeRewardBtn : s.extraMovesRewardBtn;
    this.winRewardBtn.disabled = false;
    this.winRewardBtn.classList.toggle('hidden', !rewardAvailable);
    this.winNextBtn.textContent = 'RETRY REQUEST';
    this.openModal('win');
  }

  private titleWasVisibleBeforePaintShop = false;

  public openModal(
    which:
      | 'levels'
      | 'daily'
      | 'badges'
      | 'win'
      | 'share'
      | 'ghost'
      | 'paintshop'
      | 'community'
      | 'publish'
      | 'career'
  ): void {
    this.radioPopoverEl.classList.add('hidden');
    if (which === 'paintshop' && !this.titleOverlay.classList.contains('hidden')) {
      this.titleWasVisibleBeforePaintShop = true;
      this.titleOverlay.classList.add('hidden');
    }
    this.modalBackdrop.classList.remove('hidden');
    this.modalBackdrop.classList.toggle('is-paintshop', which === 'paintshop');
    this.levelModal.classList.toggle('hidden', which !== 'levels');
    this.paintShopModal.classList.toggle('hidden', which !== 'paintshop');
    this.careerModal.classList.toggle('hidden', which !== 'career');
    this.dailyModal.classList.toggle('hidden', which !== 'daily');
    this.communityModal.classList.toggle('hidden', which !== 'community');
    this.publishModal.classList.toggle('hidden', which !== 'publish');
    this.badgesModal.classList.toggle('hidden', which !== 'badges');
    this.winModal.classList.toggle('hidden', which !== 'win');
    this.shareModal.classList.toggle('hidden', which !== 'share');
    this.ghostModal.classList.toggle('hidden', which !== 'ghost');
  }

  public closeModals(): void {
    const wasPaintShop = !this.paintShopModal.classList.contains('hidden');
    this.modalBackdrop.classList.add('hidden');
    this.modalBackdrop.classList.remove('is-paintshop');
    this.levelModal.classList.add('hidden');
    this.paintShopModal.classList.add('hidden');
    this.careerModal.classList.add('hidden');
    this.dailyModal.classList.add('hidden');
    this.communityModal.classList.add('hidden');
    this.publishModal.classList.add('hidden');
    this.badgesModal.classList.add('hidden');
    this.winModal.classList.add('hidden');
    this.shareModal.classList.add('hidden');
    this.ghostModal.classList.add('hidden');
    if (wasPaintShop) {
      if (this.titleWasVisibleBeforePaintShop) {
        this.titleWasVisibleBeforePaintShop = false;
        this.titleOverlay.classList.remove('hidden');
      }
      this.cb.onClosePaintShop();
    }
  }

  public isModalOpen(): boolean {
    return !this.modalBackdrop.classList.contains('hidden');
  }

  public getOrientation(): Orientation {
    return this.editorTool.orientation;
  }
}
