import * as THREE from 'three';
import { CAMPAIGN_LEVELS, CAR_PALETTE } from './levels';
import { getDailyLevelsForDate, getDailyTotalPar } from './dailyGenerator';
import {
  CommunityDifficulty,
  CommunityLevelEntry,
  EditorToolConfig,
  GameMode,
  GameStateSnapshot,
  GhostMoveEntry,
  GhostRunRecord,
  LevelDef,
  LicensePlateBadgeId,
  LightingMode,
  LightingPreference,
  MoveResult,
  MoveSnapshot,
  RadioStationId,
  ScreenState,
  VehicleState,
  WeatherMode,
} from './types';
import { computeStars, evaluateVehicleSlide, getVehicleCells, solveLevelBFS } from './puzzleLogic';
import { PlatformStorage, getTodayDateKey } from './platform';
import { AudioManager } from './audio';
import { GarageScene3D } from './scene3d';
import { GameUI } from './ui';
import { decodeLevelCode, encodeLevelCode } from './levelCodec';
import { decodeGhostCode, encodeGhostCode } from './ghostCodec';
import { evaluateNewBadges, getTrophySummary } from './achievements';
import { getDecalStyle, getPaintFinish, getRimStyle } from './paintShop';
import {
  CAREER_MISSIONS,
  CareerMissionDef,
  getCareerMissionById,
  getCareerSummary,
  getNextCareerMission,
  isCareerTierUnlocked,
} from './careerCampaign';
import { PhotoModeSettings, PlacedSticker } from './photoMode';
import { STARTER_COMMUNITY_LEVELS } from './communityHub';
import { REWARD_IDS, ytPlayables } from './ytPlayables';
import { getStrings, setActiveLanguage } from './i18n';

class QuantumValetGame {
  private storage = new PlatformStorage();
  private audio = new AudioManager();
  private scene3d!: GarageScene3D;
  private ui: GameUI;
  private campaignLevelIds = new Set(CAMPAIGN_LEVELS.map((l) => l.id));

  private screen: ScreenState = 'title';
  private mode: GameMode = 'campaign';
  private levelIndex = 0;
  private dailyDateKey = getTodayDateKey();
  private dailyLevels: LevelDef[] = [];
  private dailyStage = 0;
  private dailyTotalMoves = 0;
  private dailyTotalTimeMs = 0;

  private currentLevel: LevelDef = CAMPAIGN_LEVELS[0];
  private activeCommunityEntry: CommunityLevelEntry | null = null;
  private activeCareerMission: CareerMissionDef | null = null;
  private careerTimeRemaining: number | null = null;
  private careerFailed = false;
  private careerFailReason: 'moves' | 'time' | null = null;
  private careerBonusMoves = 0;
  private careerHudAccum = 0;
  private vehicles: VehicleState[] = [];
  private moves = 0;
  private swapPhase: 0 | 1 = 0;
  private gravityQuarterTurns = 0;
  private gravityShiftRemaining = 0;
  private clearedConeIds: string[] = [];
  private rewindStack: MoveSnapshot[] = [];
  private levelRewindsUsed = 0;
  private levelBumps = 0;
  private won = false;
  private ytPaused = false;
  private debugPaused = false;
  private adActive = false;
  private rewardedContinueUsed = false;
  private lastSentScore = -1;
  private lastInterstitialMs = 0;
  private ytHooksInstalled = false;
  private photoModeActive = false;
  private pendingWinTimer = 0;

  private get paused(): boolean {
    return this.ytPaused || this.debugPaused || this.adActive;
  }

  // Co-op Two-Player Valet Mode state
  private coopActivePlayer: 1 | 2 = 1;
  private coopTimeLimit = 90;
  private coopTimeRemaining = 90;
  private coopP1Moves = 0;
  private coopP2Moves = 0;
  private coopLastTeamScore = 0;
  private coopTimedOut = false;
  private coopHudAccum = 0;

  // Evening / Night Garage lighting & Dynamic Weather state
  private lightingMode: LightingMode = 'day';
  private weatherMode: WeatherMode = 'drizzle';

  // Ghost Race Mode state
  private runTimeMs = 0;
  private currentRunEntries: GhostMoveEntry[] = [];
  private newGhostPB = false;
  private ghostRaceActive = false;
  private activeGhostRun: GhostRunRecord | null = null;
  private importedGhostByLevel: Record<string, GhostRunRecord> = {};
  private ghostVehicles: VehicleState[] = [];
  private ghostSwapPhase: 0 | 1 = 0;
  private ghostMoves = 0;
  private ghostClearedCones: string[] = [];
  private ghostEntryIndex = 0;
  private ghostFinished = false;
  private ghostHudAccum = 0;

  // Custom Level Editor state
  private editorDraft: LevelDef = this.createDefaultEditorDraft();
  private editorTool: EditorToolConfig = {
    tool: 'compact',
    orientation: 'H',
    color: CAR_PALETTE.COBALT,
    oneWayDir: 'R',
    oilMoveInterval: 2,
    gateToggleInterval: 2,
    coneSpawnOnMove: 0,
  };

  private timer = new THREE.Timer();
  private rafId = 0;

  private canvasEl: HTMLCanvasElement;

  constructor() {
    this.canvasEl = document.getElementById('game-canvas') as HTMLCanvasElement;
    const uiRoot = document.getElementById('ui-root') as HTMLElement;

    this.dailyLevels = getDailyLevelsForDate(this.dailyDateKey);

    this.ui = new GameUI(uiRoot, {
      onPlayCampaign: () => this.startCampaign(this.levelIndex),
      onOpenCareerCampaign: () => this.openCareerCampaign(),
      onStartCareerMission: (mission) => this.startCareerMission(mission),
      onStartCoop: (idx) => this.startCoop(idx),
      onStartDailySet: () => this.startDailySet(),
      onOpenDailyChallenge: () => this.openDailyChallengeModal(),
      onSelectLevel: (idx, coop) => (coop ? this.startCoop(idx) : this.startCampaign(idx)),
      onPlayCustomLevel: (lvl) => this.startCustomLevel(lvl),
      onEditCustomLevel: (lvl) => this.openEditor(lvl),
      onDeleteCustomLevel: (id) => {
        this.storage.deleteCustomLevel(id);
        this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
      },
      onOpenEditor: () => this.openEditor(),
      onBackToEditor: () => this.openEditor(this.editorDraft),
      onRewind: () => this.rewindMove(),
      onReset: () => this.resetCurrentLevel(),
      onNextLevel: () => {
        void this.advanceAfterWin();
      },
      onToggleMute: () => this.toggleMute(),
      onRequestHint: () => {
        void this.requestHintWithAd();
      },
      onRequestRewardedContinue: () => {
        void this.requestRewardedContinue();
      },
      onCycleMusicTrack: () => this.cycleMusicTrack(),
      onSelectRadioStation: (station) => this.setRadioStation(station),
      onToggleLighting: () => this.toggleLightingMode(),
      onCycleWeather: () => this.cycleWeatherMode(),
      onOpenPaintShop: () => this.openPaintShop(),
      onClosePaintShop: () => this.closePaintShop(),
      onPaintShopSelectItem: (cat, id, cost) => this.handlePaintShopSelectItem(cat, id, cost),
      onPaintShopToggleFleet: () => this.handlePaintShopToggleFleet(),
      onLicensePlateChange: (text, badge) => this.handleLicensePlateChange(text, badge),
      onOpenLeaderboard: () => this.refreshLeaderboardUI(),
      onOpenBadges: () => this.openBadgesModal(),
      onOpenGhostModal: () => this.openGhostModal(),
      onToggleGhostRace: () => this.toggleGhostRace(),
      onExportGhostCode: () => this.exportCurrentLevelGhostCode(),
      onImportGhostCode: (code) => this.importFriendGhostCode(code),
      onClickSound: () => this.audio.play('click'),

      // Photo Mode callbacks
      onOpenPhotoMode: () => this.setPhotoMode(true),
      onClosePhotoMode: () => this.setPhotoMode(false),
      onPhotoSettingsChange: (settings: PhotoModeSettings) => {
        this.scene3d.applyPhotoSettings(settings);
        this.syncWindowState();
      },
      onPhotoResetCamera: () => this.scene3d.resetPhotoCamera(),
      onPhotoTakeSnapshot: (stickers: PlacedSticker[]) => this.takePhotoSnapshot(stickers),

      // Community Hub callbacks
      onOpenCommunityHub: () => this.openCommunityHub(),
      onPlayCommunityLevel: (entry) => this.startCommunityLevel(entry),
      onRemixCommunityLevel: (entry) => this.remixCommunityLevel(entry),
      onRateCommunityLevel: (id, stars) => this.rateCommunityLevel(id, stars),
      onDeleteCommunityLevel: (id) => this.deleteCommunityLevel(id),
      onOpenPublishModal: () => this.openPublishModal(),
      onPublishCommunityLevel: (params) => this.publishCommunityLevel(params),

      onEditorToolChange: (cfg) => {
        this.editorTool = cfg;
        this.scene3d.setEditorTool(cfg);
      },
      onEditorNameChange: (name) => {
        this.editorDraft.name = name.trim() || 'My Quantum Deck';
      },
      onEditorParChange: (par) => {
        this.editorDraft.par = par;
      },
      onEditorSwapToggle: (enabled) => {
        this.editorDraft.portalSwapInterval = enabled ? 3 : 0;
        this.refreshEditorPreview();
      },
      onEditorVerify: () => this.verifyEditorDraft(),
      onEditorTest: () => this.testEditorDraft(),
      onEditorSave: () => this.saveEditorDraft(),
      onEditorClear: () => this.clearEditorDraft(),
      onEditorExit: () => this.exitEditor(),
      onEditorExportCode: () => encodeLevelCode(this.editorDraft),
      onEditorImportCode: (code) => this.importEditorCode(code),
    });

    this.registerKeyboardShortcuts();
    this.registerWindowHandle();
  }

  private createDefaultEditorDraft(): LevelDef {
    return {
      id: `custom_${Date.now().toString(36)}`,
      number: 1,
      name: 'My Quantum Deck',
      subtitle: 'Custom Player Garage Deck',
      gridSize: 6,
      exitRow: 2,
      par: 4,
      portalSwapInterval: 0,
      portals: [
        { id: 'p0', row: 4, col: 3, baseChannel: 0 },
        { id: 'p1', row: 0, col: 0, baseChannel: 0 },
      ],
      oneWayTiles: [],
      oilSlicks: [],
      securityGates: [],
      hazardCones: [],
      vehicles: [
        {
          id: 'hero',
          row: 2,
          col: 0,
          length: 2,
          orientation: 'H',
          color: CAR_PALETTE.RED,
          modelType: 'sport',
          isHero: true,
        },
        {
          id: 'v1',
          row: 1,
          col: 3,
          length: 3,
          orientation: 'V',
          color: CAR_PALETTE.AMBER,
          modelType: 'truck',
        },
      ],
      isCustom: true,
    };
  }

  private assetsReady = false;
  private audioInitialized = false;
  private sceneInitialized = false;

  private ensureScene3D(): void {
    if (this.sceneInitialized) return;
    this.sceneInitialized = true;
    this.scene3d = new GarageScene3D(this.canvasEl, {
      onCommitMove: (vid, delta) => this.commitMove(vid, delta),
      onSlideStepTick: () => this.audio.play('slide', 0.95 + Math.random() * 0.12),
      onBlocked: () => {
        if (this.screen === 'playing' && !this.won) this.levelBumps += 1;
        this.audio.play('blocked');
        this.audio.playObstacleBump(false);
      },
      onObstacleBump: (isWall) => {
        if (this.screen === 'playing' && !this.won) this.levelBumps += 1;
        this.audio.playObstacleBump(isWall);
      },
      onSecurityGateBump: () => {
        if (this.screen === 'playing' && !this.won) this.levelBumps += 1;
        this.audio.playSecurityGateBump();
      },
      onEditorCellClick: (row, col) => this.handleEditorCellClick(row, col),
      onVehicleSelect: (modelType, isHero) => this.audio.startEnginePurr(modelType, isHero),
      onVehicleDragSpeed: (speedNorm) => this.audio.updateEnginePurr(speedNorm),
      onVehicleRelease: () => this.audio.stopEnginePurr(),
    });
  }

  private installYouTubeHooks(): void {
    if (this.ytHooksInstalled) return;
    this.ytHooksInstalled = true;

    ytPlayables.installHealthHooks();

    ytPlayables.onAudioEnabledChange((isAudioEnabled) => {
      this.audio.setPlatformAudioEnabled(isAudioEnabled);
      this.syncHUD();
    });

    ytPlayables.onPause(() => {
      this.ytPaused = true;
      this.applyEffectivePause();
      void this.storage.flushCloudSave();
    });

    ytPlayables.onResume(() => {
      this.ytPaused = false;
      this.audio.setPlatformAudioEnabled(ytPlayables.isAudioEnabled());
      this.applyEffectivePause();
      this.syncHUD();
    });

    const retryBtn = document.getElementById('yt-loading-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        this.ui.setLoadingState(getStrings().loadingAssets, false);
        void this.boot();
      });
    }
  }

  private waitNextFrame(): Promise<void> {
    return new Promise((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }

  private applyEffectivePause(): void {
    const isPaused = this.paused;
    this.audio.setSystemPaused(isPaused);
    if (this.scene3d) {
      this.scene3d.setExternalPaused(isPaused);
    }
    if (isPaused) {
      if (this.rafId !== 0) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
      return;
    }
    this.timer.update(performance.now());
    if (this.rafId === 0) {
      this.startLoop();
    }
  }

  private syncBestScoreToYouTube(): void {
    const totalStars = this.storage.getTotalEarnedStars();
    if (totalStars > this.lastSentScore && totalStars >= 0) {
      this.lastSentScore = totalStars;
      void ytPlayables.sendScore(totalStars);
    }
  }

  private async maybeShowInterstitialAd(): Promise<void> {
    if (this.adActive) return;
    const now = Date.now();
    // Guard against back-to-back interstitial requests while letting natural transitions trigger ads
    if (now - this.lastInterstitialMs < 30000) return;
    this.lastInterstitialMs = now;
    this.adActive = true;
    this.applyEffectivePause();
    try {
      await ytPlayables.requestInterstitialAd();
    } finally {
      this.adActive = false;
      this.applyEffectivePause();
    }
  }

  private async requestHintWithAd(): Promise<void> {
    const s = getStrings();
    if (
      this.screen !== 'playing' ||
      this.won ||
      this.coopTimedOut ||
      this.careerFailed ||
      this.adActive ||
      this.ui.isModalOpen()
    ) {
      return;
    }

    const stateLevel: LevelDef = {
      ...this.currentLevel,
      vehicles: this.vehicles.map((v) => ({ ...v })),
    };
    const sol = solveLevelBFS(stateLevel, 30000, {
      initialMoves: this.moves,
      initialClearedConeIds: this.clearedConeIds,
    });
    if (!sol.solvable || sol.solution.length === 0) {
      this.ui.showStatusToast(s.hintNoSolution);
      return;
    }

    this.ui.setHintButtonBusy(true);
    this.adActive = true;
    this.applyEffectivePause();
    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.HINT_MOVE);
    } finally {
      this.adActive = false;
      this.applyEffectivePause();
      this.ui.setHintButtonBusy(false);
    }

    if (!earned) {
      this.ui.showStatusToast(s.adUnavailable);
      return;
    }

    const step = sol.solution[0];
    const target = this.vehicles.find((v) => v.id === step.id);
    if (!target) return;

    this.scene3d.showHint(step.id, step.delta);
    const dirLabel =
      target.orientation === 'H'
        ? step.delta > 0
          ? s.dirRight
          : s.dirLeft
        : step.delta > 0
          ? s.dirDown
          : s.dirUp;
    const vehicleName = target.isHero
      ? s.vehicleHero
      : target.modelType === 'truck'
        ? s.vehicleTruck
        : s.vehicleCar;
    this.ui.showStatusToast(
      `${s.hintMovePrefix} ${vehicleName} ${dirLabel} (${Math.abs(step.delta)})`,
      4200
    );
  }

  private async requestRewardedContinue(): Promise<void> {
    const s = getStrings();
    if (this.screen !== 'gameover' || this.rewardedContinueUsed || this.adActive) return;

    const rewardId =
      this.mode === 'career' && this.careerFailReason === 'moves'
        ? REWARD_IDS.EXTRA_MOVES_3
        : REWARD_IDS.OVERTIME_30S;

    this.ui.setRewardButtonBusy(true);
    this.adActive = true;
    this.applyEffectivePause();
    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(rewardId);
    } finally {
      this.adActive = false;
      this.applyEffectivePause();
      this.ui.setRewardButtonBusy(false);
    }

    if (!earned) {
      this.ui.showStatusToast(s.adUnavailable);
      return;
    }

    this.rewardedContinueUsed = true;
    if (this.mode === 'coop' && this.coopTimedOut) {
      this.coopTimedOut = false;
      this.coopTimeRemaining = 30;
      this.screen = 'playing';
      this.scene3d.setInputEnabled(true);
      this.ui.showPlaying();
      this.ui.showStatusToast(s.overtimeGranted);
    } else if (this.mode === 'career' && this.careerFailed) {
      this.careerFailed = false;
      if (this.careerFailReason === 'moves') {
        this.careerBonusMoves += 3;
        this.ui.showStatusToast(s.extraMovesGranted);
      } else {
        this.careerTimeRemaining = 30;
        this.ui.showStatusToast(s.overtimeGranted);
      }
      this.careerFailReason = null;
      this.screen = 'playing';
      this.scene3d.setInputEnabled(true);
      this.ui.showPlaying();
    }
    this.syncHUD();
    this.syncWindowState();
  }

  public async boot(): Promise<void> {
    this.installYouTubeHooks();
    this.ui.applyLanguage();

    // Signal firstFrameReady() immediately once the loading overlay paints
    await this.waitNextFrame();
    ytPlayables.notifyFirstFrameReady();

    try {
      this.ensureScene3D();
      if (this.paused) {
        this.scene3d.setExternalPaused(true);
      }
      const assetPromise = this.assetsReady ? Promise.resolve() : this.scene3d.loadAssets();

      const [save, langTag] = await Promise.all([
        this.storage.init(),
        ytPlayables.getLanguage(),
      ]);
      setActiveLanguage(langTag);
      this.ui.applyLanguage();

      this.audio.setPlatformAudioEnabled(ytPlayables.isAudioEnabled());
      if (!this.audioInitialized) {
        this.audio.init(save.muted, save.radioStation);
        this.audioInitialized = true;
      } else {
        this.audio.setMuted(save.muted);
        this.audio.setMusicTrack(save.radioStation, false);
      }

      // Apply persisted Paint Shop cosmetics (including custom license plate) & Dynamic Garage Weather
      this.scene3d.setPaintShopCosmetics(save.paintShop);
      this.weatherMode = save.weatherMode;
      this.scene3d.setWeatherMode(this.weatherMode);

      if (this.screen === 'title') {
        // Load Level 10 showcase immediately (uses fast deck + proxy cars if GLBs are still streaming)
        const showcase = CAMPAIGN_LEVELS[9] ?? CAMPAIGN_LEVELS[0];
        this.loadLevelState(showcase, false);
        this.scene3d.setTitleOrbitMode(true);
        this.scene3d.setInputEnabled(false);
        this.scene3d.setEditorMode(false);
        this.ui.showTitle();
      } else if (this.screen === 'editor') {
        this.refreshEditorPreview();
      } else {
        this.loadLevelState(this.currentLevel, this.screen === 'playing');
      }

      this.syncWindowState();
      if (!this.paused) {
        this.scene3d.render();
        this.startLoop();
      }

      // Remove loading screen strictly before calling gameReady()
      this.ui.hideLoadingOverlay();
      await this.waitNextFrame();

      ytPlayables.notifyGameReady();

      // Hot-swap full high-detail GLB models seamlessly once streamed in
      void assetPromise
        .then(() => {
          this.assetsReady = true;
          this.scene3d.setPaintShopCosmetics(this.storage.getPaintShop());
          const applySwap = () => {
            if (this.scene3d.isDragging()) {
              setTimeout(applySwap, 80);
              return;
            }
            if (this.screen === 'title') {
              const showcase = CAMPAIGN_LEVELS[9] ?? CAMPAIGN_LEVELS[0];
              this.loadLevelState(showcase, false);
            } else if (this.screen === 'editor') {
              this.refreshEditorPreview();
            } else if (this.screen === 'playing') {
              this.scene3d.loadLevel(this.currentLevel, this.vehicles, this.swapPhase, {
                moves: this.moves,
                clearedConeIds: this.clearedConeIds,
              });
            }
          };
          applySwap();
        })
        .catch(() => {
          ytPlayables.logWarning();
        });

      // Defer non-critical modal DOM population & SFX preload until right after gameReady()
      setTimeout(() => {
        this.audio.preloadSfx();
        this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
        this.ui.populateCareerCampaign(this.storage.getCareerSave());
        this.ui.populateBadges(this.storage.getData(), this.campaignLevelIds);
        this.ui.populateCommunityHub(this.storage.getData());
        this.refreshLeaderboardUI();
        this.syncHUD();
        this.syncWindowState();
      }, 0);

      const totalStars = this.storage.getTotalEarnedStars();
      if (totalStars > 0) {
        this.lastSentScore = totalStars;
        void ytPlayables.sendScore(totalStars);
      }
    } catch (err) {
      ytPlayables.logError();
      this.ui.setLoadingState(getStrings().loadingError, true);
      // Reveal retry UI cleanly if boot fails so the player isn't trapped under YouTube's splash
      await this.waitNextFrame();
      ytPlayables.notifyGameReady();
      throw err;
    }
  }

  private startLoop(): void {
    if (this.rafId !== 0 || this.paused) return;
    const tick = (now: number) => {
      if (this.paused) {
        this.rafId = 0;
        return;
      }
      this.rafId = requestAnimationFrame(tick);
      this.timer.update(now);
      const dt = Math.min(this.timer.getDelta(), 0.05);
      this.stepSimulation(dt);
      this.scene3d.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stepSimulation(dt: number): void {
    if (this.photoModeActive) {
      this.scene3d.updatePhotoMode(dt);
      return;
    }
    this.scene3d.update(dt);

    // Run timer, Career VIP countdown, Co-op 2P shared countdown timer & real-time holographic Ghost Race replay
    if (
      this.screen === 'playing' &&
      !this.won &&
      !this.coopTimedOut &&
      !this.careerFailed &&
      !this.ui.isModalOpen()
    ) {
      this.runTimeMs += dt * 1000;

      if (
        this.mode === 'career' &&
        this.activeCareerMission &&
        this.careerTimeRemaining !== null
      ) {
        this.careerTimeRemaining = Math.max(0, this.careerTimeRemaining - dt);
        this.careerHudAccum += dt;
        if (this.careerHudAccum >= 0.08 || this.careerTimeRemaining <= 0) {
          this.careerHudAccum = 0;
          this.ui.updateCareerTimerHUD(this.careerTimeRemaining);
        }
        if (this.careerTimeRemaining <= 0) {
          this.careerFailed = true;
          this.careerFailReason = 'time';
          this.screen = 'gameover';
          this.scene3d.setInputEnabled(false);
          this.scene3d.clearHint();
          this.audio.stopEnginePurr();
          this.audio.play('blocked');
          this.ui.showCareerFailed(this.activeCareerMission, 'time', !this.rewardedContinueUsed);
          this.syncWindowState();
          return;
        }
      }

      if (this.mode === 'coop') {
        this.coopTimeRemaining = Math.max(0, this.coopTimeRemaining - dt);
        this.coopHudAccum += dt;
        if (this.coopHudAccum >= 0.08 || this.coopTimeRemaining <= 0) {
          this.coopHudAccum = 0;
          this.ui.updateCoopTimerHUD(this.coopTimeRemaining);
        }
        if (this.coopTimeRemaining <= 0) {
          this.coopTimedOut = true;
          this.screen = 'gameover';
          this.scene3d.setInputEnabled(false);
          this.scene3d.clearHint();
          this.audio.stopEnginePurr();
          this.audio.play('blocked');
          this.ui.showCoopTimeUp(
            this.currentLevel,
            this.coopP1Moves,
            this.coopP2Moves,
            !this.rewardedContinueUsed
          );
          this.syncWindowState();
          return;
        }
      }

      if (this.ghostRaceActive && this.activeGhostRun) {
        this.stepGhostReplay();
        this.ghostHudAccum += dt;
        if (this.ghostHudAccum >= 0.06) {
          this.ghostHudAccum = 0;
          this.syncGhostHUD();
        }
      }
    }

    if (this.pendingWinTimer > 0) {
      this.pendingWinTimer -= dt;
      if (this.pendingWinTimer <= 0) {
        this.presentWinModal();
      }
    }
  }

  private stepGhostReplay(): void {
    if (!this.activeGhostRun || this.ghostFinished) return;
    const entries = this.activeGhostRun.entries;
    while (
      this.ghostEntryIndex < entries.length &&
      this.runTimeMs >= entries[this.ghostEntryIndex].t
    ) {
      const entry = entries[this.ghostEntryIndex++];
      const res = evaluateVehicleSlide(
        this.currentLevel,
        this.ghostVehicles,
        this.ghostSwapPhase,
        entry.id,
        entry.d,
        { moves: this.ghostMoves, clearedConeIds: this.ghostClearedCones }
      );
      if (res.moved) {
        const gv = this.ghostVehicles.find((item) => item.id === entry.id);
        if (gv) {
          gv.row = res.newRow;
          gv.col = res.newCol;
        }
        if (res.knockedConeIds && res.knockedConeIds.length > 0) {
          for (const cid of res.knockedConeIds) {
            if (!this.ghostClearedCones.includes(cid)) this.ghostClearedCones.push(cid);
          }
        }
        this.ghostMoves += 1;
        const interval = this.currentLevel.portalSwapInterval;
        if (interval > 0 && !res.won && this.ghostMoves % interval === 0) {
          this.ghostSwapPhase = this.ghostSwapPhase === 0 ? 1 : 0;
        }
        this.scene3d.syncGhostVehicles(
          this.ghostVehicles,
          entry.id,
          res.warped,
          res.warpTo,
          res.won
        );
        if (res.won) {
          this.ghostFinished = true;
          this.syncGhostHUD();
          break;
        }
      }
    }
    if (this.ghostEntryIndex >= entries.length && this.runTimeMs >= this.activeGhostRun.timeMs) {
      this.ghostFinished = true;
      this.syncGhostHUD();
    }
  }

  private syncGhostHUD(): void {
    if (!this.ghostRaceActive || !this.activeGhostRun) {
      this.ui.updateGhostRaceHUD({
        active: false,
        runTimeMs: 0,
        playerMoves: this.moves,
        ghostTimeMs: 0,
        ghostMovesSoFar: 0,
        ghostTotalMoves: 0,
        ghostFinished: false,
      });
      return;
    }
    this.ui.updateGhostRaceHUD({
      active: true,
      label: this.activeGhostRun.label,
      runTimeMs: this.runTimeMs,
      playerMoves: this.moves,
      ghostTimeMs: this.activeGhostRun.timeMs,
      ghostMovesSoFar: this.ghostMoves,
      ghostTotalMoves: this.activeGhostRun.moves,
      ghostFinished: this.ghostFinished,
    });
  }

  private initGhostForCurrentLevel(): void {
    const preferred =
      this.importedGhostByLevel[this.currentLevel.id] ??
      this.storage.getGhostRun(this.currentLevel.id);

    if (this.ghostRaceActive && preferred && preferred.levelId === this.currentLevel.id) {
      this.activeGhostRun = preferred;
      this.ghostVehicles = this.currentLevel.vehicles.map((v) => ({
        ...v,
        isHero: Boolean(v.isHero),
      }));
      this.ghostSwapPhase = 0;
      this.ghostMoves = 0;
      this.ghostClearedCones = [];
      this.ghostEntryIndex = 0;
      this.ghostFinished = false;
      this.ghostHudAccum = 0;
      this.scene3d.startGhostVisuals(this.ghostVehicles);
    } else {
      this.activeGhostRun = null;
      this.ghostVehicles = [];
      this.ghostFinished = false;
      this.scene3d.clearGhostVisuals();
      if (this.ghostRaceActive && !preferred) {
        // Keep toggle off on levels without a ghost yet
        this.ghostRaceActive = false;
      }
    }
    this.syncGhostHUD();
  }

  private isLevelEveningByDefault(level: LevelDef): boolean {
    if (level.isCustom) return false;
    return (level.chapter ?? 1) >= 5 || level.number % 4 === 0;
  }

  private applyEffectiveLighting(instant = false): void {
    const pref = this.storage.getData().lightingPreference;
    const evening =
      pref === 'evening'
        ? true
        : pref === 'day'
          ? false
          : this.isLevelEveningByDefault(this.currentLevel);
    this.lightingMode = evening ? 'evening' : 'day';
    this.scene3d.setEveningMode(evening, instant);
  }

  private startCampaign(index: number): void {
    this.audio.unlockAndStartBgm();
    this.mode = 'campaign';
    this.levelIndex = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index));
    this.screen = 'playing';
    this.scene3d.setTitleOrbitMode(false);
    this.scene3d.setEditorMode(false);
    this.loadLevelState(CAMPAIGN_LEVELS[this.levelIndex], true);
    this.ui.showPlaying();
    this.syncHUD();
    this.syncWindowState();
  }

  public startCoop(index?: number): void {
    this.audio.unlockAndStartBgm();
    this.mode = 'coop';
    if (index !== undefined) {
      this.levelIndex = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index));
    }
    this.screen = 'playing';
    this.scene3d.setTitleOrbitMode(false);
    this.scene3d.setEditorMode(false);
    this.loadLevelState(CAMPAIGN_LEVELS[this.levelIndex], true);
    this.ui.showPlaying();
    this.ui.showGravityShiftCue('CO-OP 2P • PLAYER 1 STARTS!', true);
    this.syncHUD();
    this.syncWindowState();
  }

  private startCustomLevel(level: LevelDef): void {
    this.audio.unlockAndStartBgm();
    this.mode = 'custom_play';
    this.screen = 'playing';
    this.scene3d.setTitleOrbitMode(false);
    this.scene3d.setEditorMode(false);
    this.loadLevelState(structuredClone(level), true);
    this.ui.showPlaying();
    this.syncHUD();
    this.syncWindowState();
  }

  private startDailySet(customDateKey?: string): void {
    this.audio.unlockAndStartBgm();
    this.dailyDateKey = customDateKey || getTodayDateKey();
    this.dailyLevels = getDailyLevelsForDate(this.dailyDateKey);
    this.mode = 'daily';
    this.dailyStage = 0;
    this.dailyTotalMoves = 0;
    this.dailyTotalTimeMs = 0;
    this.screen = 'playing';
    this.scene3d.setTitleOrbitMode(false);
    this.scene3d.setEditorMode(false);
    this.loadLevelState(this.dailyLevels[0], true);
    this.ui.showPlaying();
    this.syncHUD();
    this.syncWindowState();
  }

  private loadLevelState(level: LevelDef, enableInput: boolean): void {
    this.currentLevel = level;
    this.vehicles = level.vehicles.map((v) => ({
      ...v,
      isHero: Boolean(v.isHero),
    }));
    this.moves = 0;
    this.swapPhase = 0;
    this.gravityQuarterTurns = 0;
    this.gravityShiftRemaining = 0;
    this.clearedConeIds = [];
    this.rewindStack = [];
    this.levelRewindsUsed = 0;
    this.levelBumps = 0;
    this.won = false;
    this.pendingWinTimer = 0;
    this.runTimeMs = 0;
    this.currentRunEntries = [];
    this.newGhostPB = false;

    // Reset Co-op 2P state (90s for early tiers, 120s for later/complex tiers)
    this.coopActivePlayer = 1;
    this.coopTimeLimit = (level.chapter ?? 1) >= 4 || level.par >= 10 ? 120 : 90;
    this.coopTimeRemaining = this.coopTimeLimit;
    this.coopP1Moves = 0;
    this.coopP2Moves = 0;
    this.coopTimedOut = false;
    this.coopHudAccum = 0;
    this.careerFailed = false;
    this.careerFailReason = null;
    this.careerBonusMoves = 0;
    this.rewardedContinueUsed = false;
    this.scene3d.clearHint();

    this.applyEffectiveLighting(false);
    this.scene3d.setGravityQuarterTurns(0, false);
    this.audio.setGravityShiftIntensity(false);
    this.scene3d.loadLevel(level, this.vehicles, this.swapPhase, {
      moves: 0,
      clearedConeIds: [],
    });
    this.scene3d.setInputEnabled(enableInput);
    if (enableInput && this.mode !== 'coop') {
      this.initGhostForCurrentLevel();
    } else {
      this.scene3d.clearGhostVisuals();
      this.syncGhostHUD();
    }
  }

  private getMovesUntilSwap(): number {
    const interval = this.currentLevel.portalSwapInterval;
    if (interval <= 0) return 0;
    const rem = interval - (this.moves % interval);
    return rem === 0 ? interval : rem;
  }

  public commitMove(vehicleId: string, deltaSteps: number): MoveResult | null {
    if (this.won || this.coopTimedOut || this.screen !== 'playing') return null;

    const result = evaluateVehicleSlide(
      this.currentLevel,
      this.vehicles,
      this.swapPhase,
      vehicleId,
      deltaSteps,
      { moves: this.moves, clearedConeIds: this.clearedConeIds }
    );

    if (!result.moved) {
      if (result.blockedByGate) {
        this.audio.playSecurityGateBump();
      }
      return result;
    }

    this.scene3d.clearHint();

    const interval = this.currentLevel.portalSwapInterval;
    const willSwap = interval > 0 && !result.won && (this.moves + 1) % interval === 0;

    // Save rich snapshot for step-by-step Time Rewind (including Gravity Shift, Hazards & Co-op Turn)
    this.rewindStack.push({
      vehicles: this.vehicles.map((v) => ({ id: v.id, row: v.row, col: v.col })),
      moves: this.moves,
      swapPhase: this.swapPhase,
      gravityQuarterTurns: this.gravityQuarterTurns,
      gravityShiftRemaining: this.gravityShiftRemaining,
      clearedConeIds: [...this.clearedConeIds],
      movedVehicleId: vehicleId,
      wasWarped: result.warped,
      warpFrom: result.warpFrom,
      warpTo: result.warpTo,
      warpChannel: result.warpChannel,
      portalSwapped: willSwap,
      coopActivePlayer: this.coopActivePlayer,
    });

    // Record move timestamp for Ghost Race replay
    this.currentRunEntries.push({
      t: Math.round(this.runTimeMs),
      id: vehicleId,
      d: deltaSteps,
    });

    // Apply vehicle position & knocked hazard cones
    const target = this.vehicles.find((v) => v.id === vehicleId);
    if (target) {
      target.row = result.newRow;
      target.col = result.newCol;
    }
    if (result.knockedConeIds && result.knockedConeIds.length > 0) {
      for (const cid of result.knockedConeIds) {
        if (!this.clearedConeIds.includes(cid)) {
          this.clearedConeIds.push(cid);
        }
      }
    }
    this.moves += 1;

    // Co-op 2P turn tracking & turn swap after each move
    if (this.mode === 'coop') {
      if (this.coopActivePlayer === 1) this.coopP1Moves += 1;
      else this.coopP2Moves += 1;
      if (!result.won) {
        this.coopActivePlayer = this.coopActivePlayer === 1 ? 2 : 1;
      }
    }

    // Play SFX (oil skid, cone knock, warp chime, or tire slide chirp)
    if (result.warped) {
      this.audio.play('portal_warp');
    } else {
      this.audio.play('snap');
      this.audio.playTireSlideChirp(result.stepsMoved, target?.modelType === 'truck');
    }
    if (result.slippedOnOil || result.passedOilSlick) {
      this.audio.playOilSkid();
    }
    if (result.knockedConeIds && result.knockedConeIds.length > 0) {
      this.audio.playConeKnock();
    }

    // Sync 3D visual, particles & hazards
    this.scene3d.syncVehicles(this.vehicles, result, vehicleId);
    const hzFeedback = this.scene3d.syncHazards(
      { moves: this.moves, clearedConeIds: this.clearedConeIds },
      this.vehicles,
      result
    );
    if (hzFeedback.gateChanged) {
      this.audio.playGateToggle(hzFeedback.gateOpened);
    }

    // Portal Gravity Shift Mechanic:
    // Warping through a portal smoothly rotates the 3D garage grid 90° for 2 moves.
    // After 2 non-warp moves, gravity smoothly stabilizes back to 0°.
    let showedCue = false;
    if (result.warped) {
      this.storage.incrementStat('totalWarps', 1);
      if (!result.won) {
        this.gravityQuarterTurns = (this.gravityQuarterTurns + 1) % 4;
        this.gravityShiftRemaining = 2;
        this.scene3d.setGravityQuarterTurns(this.gravityQuarterTurns, true);
        this.audio.setGravityShiftIntensity(this.gravityQuarterTurns !== 0);
        this.audio.playGravityShift(false);
        const deg = this.gravityQuarterTurns * 90;
        this.ui.showGravityShiftCue(
          deg === 0 ? 'GRAVITY SHIFT 360°' : `GRAVITY SHIFT ${deg}°`,
          false
        );
        showedCue = true;
      }
      this.checkAndUnlockBadges({ justWarped: true });
    } else if (this.gravityShiftRemaining > 0 && !result.won) {
      this.gravityShiftRemaining -= 1;
      if (this.gravityShiftRemaining === 0 && this.gravityQuarterTurns !== 0) {
        this.gravityQuarterTurns = 0;
        this.scene3d.setGravityQuarterTurns(0, true);
        this.audio.setGravityShiftIntensity(false);
        this.audio.playGravityShift(true);
        this.ui.showGravityShiftCue('GRAVITY STABILIZED', true);
        showedCue = true;
      }
    }

    if (this.mode === 'coop' && !result.won && !showedCue) {
      this.ui.showGravityShiftCue(
        this.coopActivePlayer === 1 ? "PLAYER 1'S TURN!" : "PLAYER 2'S TURN!",
        this.coopActivePlayer === 1
      );
    }

    // Check Portal Swap every N moves
    if (willSwap) {
      this.swapPhase = this.swapPhase === 0 ? 1 : 0;
      this.scene3d.applyPortalSwap(this.swapPhase, true);
      this.ui.flashPortalSwap();
      this.audio.play('portal_swap');
    }

    // Check Victory
    if (result.won) {
      this.won = true;
      this.scene3d.setInputEnabled(false);
      this.audio.stopEnginePurr();
      this.audio.play('win');
      this.audio.playVictoryCelebration();

      // Persist Personal Best Ghost run
      const finalTimeMs = Math.max(250, Math.round(this.runTimeMs));
      this.newGhostPB = this.storage.recordGhostRun({
        levelId: this.currentLevel.id,
        label: 'PERSONAL BEST',
        moves: this.moves,
        timeMs: finalTimeMs,
        entries: [...this.currentRunEntries],
        recordedAt: Date.now(),
      });

      // Allow celebratory victory orbit camera & confetti burst to shine before win modal
      this.pendingWinTimer = 1.85;
    } else if (
      this.mode === 'career' &&
      this.activeCareerMission &&
      this.activeCareerMission.moveLimit !== null &&
      this.moves >= this.activeCareerMission.moveLimit + this.careerBonusMoves
    ) {
      this.careerFailed = true;
      this.careerFailReason = 'moves';
      this.screen = 'gameover';
      this.scene3d.setInputEnabled(false);
      this.scene3d.clearHint();
      this.audio.stopEnginePurr();
      this.audio.play('blocked');
      this.ui.showCareerFailed(this.activeCareerMission, 'moves', !this.rewardedContinueUsed);
    }

    this.syncHUD();
    this.syncGhostHUD();
    this.syncWindowState();
    return result;
  }

  public rewindMove(): void {
    if (
      this.won ||
      this.coopTimedOut ||
      this.careerFailed ||
      this.screen !== 'playing' ||
      this.rewindStack.length === 0
    )
      return;
    const prev = this.rewindStack.pop()!;
    this.currentRunEntries.pop();

    for (const saved of prev.vehicles) {
      const v = this.vehicles.find((item) => item.id === saved.id);
      if (v) {
        v.row = saved.row;
        v.col = saved.col;
      }
    }
    this.moves = prev.moves;
    this.clearedConeIds = [...(prev.clearedConeIds ?? [])];

    if (this.mode === 'coop' && prev.coopActivePlayer) {
      this.coopActivePlayer = prev.coopActivePlayer;
      if (prev.coopActivePlayer === 1 && this.coopP1Moves > 0) this.coopP1Moves -= 1;
      if (prev.coopActivePlayer === 2 && this.coopP2Moves > 0) this.coopP2Moves -= 1;
    }

    if (this.swapPhase !== prev.swapPhase) {
      this.swapPhase = prev.swapPhase;
      this.scene3d.applyPortalSwap(this.swapPhase, true);
      this.ui.flashPortalSwap();
    }

    // Restore Portal Gravity Shift orientation smoothly on Time Rewind
    const prevTurns = prev.gravityQuarterTurns ?? 0;
    this.gravityShiftRemaining = prev.gravityShiftRemaining ?? 0;
    if (this.gravityQuarterTurns !== prevTurns) {
      this.gravityQuarterTurns = prevTurns;
      this.scene3d.setGravityQuarterTurns(this.gravityQuarterTurns, true);
      this.ui.showGravityShiftCue(
        this.gravityQuarterTurns === 0
          ? 'GRAVITY RESTORED 0°'
          : `GRAVITY REWOUND ${this.gravityQuarterTurns * 90}°`,
        this.gravityQuarterTurns === 0
      );
    }

    this.scene3d.clearHint();
    this.scene3d.syncVehicles(this.vehicles, undefined, undefined, prev);
    this.scene3d.syncHazards(
      { moves: this.moves, clearedConeIds: this.clearedConeIds },
      this.vehicles
    );
    this.scene3d.triggerRewindEffect();
    this.ui.flashRewind();
    this.audio.play('rewind');

    this.levelRewindsUsed += 1;
    this.storage.incrementStat('totalRewinds', 1);
    this.checkAndUnlockBadges({ justRewound: true });

    this.syncHUD();
    this.syncGhostHUD();
    this.syncWindowState();
  }

  private presentWinModal(): void {
    this.screen = 'level_complete';
    const stars = computeStars(this.moves, this.currentLevel.par);
    const beatOrMatchedPar = this.moves <= this.currentLevel.par;
    const isFastClear = this.runTimeMs > 0 && this.runTimeMs < 15000;
    const isScratchFree = beatOrMatchedPar && this.levelRewindsUsed === 0 && this.levelBumps === 0;
    if (beatOrMatchedPar) {
      this.storage.incrementStat('parClears', 1);
    }
    if (isFastClear) {
      this.storage.incrementStat('fastClears', 1);
    }
    if (isScratchFree) {
      this.storage.incrementStat('scratchFreeClears', 1);
    }

    if (this.mode === 'career' && this.activeCareerMission) {
      const mission = this.activeCareerMission;
      const finalTimeMs = Math.max(500, Math.round(this.runTimeMs));
      this.storage.recordLevelWin(mission.id, this.moves, stars);
      const { unlockedNextTier } = this.storage.recordCareerMissionWin({
        missionId: mission.id,
        tier: mission.tier,
        isBoss: mission.isBoss,
        moves: this.moves,
        stars,
        timeMs: finalTimeMs,
      });
      const newlyUnlockedReward = this.storage.grantCareerReward(
        mission.reward.category,
        mission.reward.itemId
      );
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
      });
      this.ui.populateCareerCampaign(this.storage.getCareerSave());
      this.refreshPaintShopUI();
      const nextMission = getNextCareerMission(mission.id);
      const hasNext = Boolean(
        nextMission && isCareerTierUnlocked(nextMission.tier, this.storage.getCareerSave())
      );
      this.ui.showLevelComplete({
        mode: 'career',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext,
        dailyFinished: false,
        dailyTotalMoves: 0,
        runTimeMs: this.runTimeMs,
        careerSummary: {
          mission,
          newlyUnlockedReward,
          unlockedNextTier,
        },
      });
    } else if (this.mode === 'coop') {
      const baseScore = stars * 500 + (beatOrMatchedPar ? 300 : 0);
      const timeBonus = Math.round(this.coopTimeRemaining * 15);
      const teamScore = baseScore + timeBonus;
      this.coopLastTeamScore = teamScore;
      const isNewRecord = this.storage.recordCoopScore(this.currentLevel.id, teamScore);
      this.storage.recordLevelWin(this.currentLevel.id, this.moves, stars);
      this.storage.incrementStat('coopClears', 1);
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
        justCompletedCoop: true,
      });
      this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
      this.ui.showLevelComplete({
        mode: 'coop',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext: this.levelIndex < CAMPAIGN_LEVELS.length - 1,
        dailyFinished: false,
        dailyTotalMoves: 0,
        coopSummary: {
          teamScore,
          timeBonus,
          timeRemaining: this.coopTimeRemaining,
          p1Moves: this.coopP1Moves,
          p2Moves: this.coopP2Moves,
          isNewRecord,
        },
      });
    } else if (this.mode === 'editor_test') {
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
        justUsedEditor: true,
      });
      this.ui.showLevelComplete({
        mode: 'editor_test',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext: false,
        dailyFinished: false,
        dailyTotalMoves: 0,
        runTimeMs: this.runTimeMs,
        newGhostPB: this.newGhostPB,
      });
    } else if (this.mode === 'community_play') {
      this.storage.recordLevelWin(this.currentLevel.id, this.moves, stars);
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
      });
      const entryId = this.activeCommunityEntry?.id ?? this.currentLevel.id;
      const myRating = this.storage.getData().communityRatings[entryId] ?? 0;
      this.ui.showLevelComplete({
        mode: 'community_play',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext: false,
        dailyFinished: false,
        dailyTotalMoves: 0,
        runTimeMs: this.runTimeMs,
        communityEntryId: entryId,
        communityMyRating: myRating,
      });
    } else if (this.mode === 'custom_play') {
      this.storage.recordLevelWin(this.currentLevel.id, this.moves, stars);
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
      });
      this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
      this.ui.showLevelComplete({
        mode: 'custom_play',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext: false,
        dailyFinished: false,
        dailyTotalMoves: 0,
        runTimeMs: this.runTimeMs,
        newGhostPB: this.newGhostPB,
      });
    } else if (this.mode === 'campaign') {
      this.storage.recordLevelWin(this.currentLevel.id, this.moves, stars);
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
      });
      this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
      this.ui.showLevelComplete({
        mode: 'campaign',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext: this.levelIndex < CAMPAIGN_LEVELS.length - 1,
        dailyFinished: false,
        dailyTotalMoves: 0,
        runTimeMs: this.runTimeMs,
        newGhostPB: this.newGhostPB,
      });
    } else {
      this.dailyTotalMoves += this.moves;
      this.dailyTotalTimeMs += Math.max(500, Math.round(this.runTimeMs));
      const dailyFinished = this.dailyStage >= this.dailyLevels.length - 1;
      if (dailyFinished) {
        const totalPar = getDailyTotalPar(this.dailyDateKey);
        this.storage.recordDailyScore(
          this.dailyDateKey,
          this.dailyTotalMoves,
          this.dailyTotalTimeMs,
          totalPar
        );
        this.storage.incrementStat('dailyCompleted', 1);
        this.refreshLeaderboardUI();
      }
      this.checkAndUnlockBadges({
        justWonUnderOrAtPar: beatOrMatchedPar,
        justWonFast: isFastClear,
        justWonScratchFree: isScratchFree,
        justCompletedDaily: dailyFinished,
      });
      this.ui.showLevelComplete({
        mode: 'daily',
        level: this.currentLevel,
        moves: this.moves,
        stars,
        hasNext: !dailyFinished,
        dailyFinished,
        dailyTotalMoves: this.dailyTotalMoves,
        dailyTotalTimeMs: this.dailyTotalTimeMs,
        runTimeMs: this.runTimeMs,
        newGhostPB: this.newGhostPB,
      });
    }
    this.syncBestScoreToYouTube();
    this.syncHUD();
    this.syncWindowState();
  }

  private async advanceAfterWin(): Promise<void> {
    if (this.coopTimedOut || this.careerFailed) {
      await this.maybeShowInterstitialAd();
      this.resetCurrentLevel();
      return;
    }
    if (this.mode === 'career' && this.activeCareerMission) {
      await this.maybeShowInterstitialAd();
      const nextMission = getNextCareerMission(this.activeCareerMission.id);
      if (nextMission && isCareerTierUnlocked(nextMission.tier, this.storage.getCareerSave())) {
        this.startCareerMission(nextMission);
      } else {
        this.openCareerCampaign();
      }
      return;
    }
    if (this.mode === 'coop') {
      await this.maybeShowInterstitialAd();
      if (this.levelIndex < CAMPAIGN_LEVELS.length - 1) {
        this.startCoop(this.levelIndex + 1);
      } else {
        this.ui.openModal('levels');
      }
      return;
    }
    if (this.mode === 'editor_test') {
      this.openEditor(this.editorDraft);
      return;
    }
    if (this.mode === 'community_play') {
      await this.maybeShowInterstitialAd();
      this.openCommunityHub();
      return;
    }
    if (this.mode === 'custom_play') {
      await this.maybeShowInterstitialAd();
      this.ui.openModal('levels');
      return;
    }
    if (this.mode === 'campaign') {
      await this.maybeShowInterstitialAd();
      if (this.levelIndex < CAMPAIGN_LEVELS.length - 1) {
        this.startCampaign(this.levelIndex + 1);
      } else {
        this.startDailySet();
      }
    } else {
      await this.maybeShowInterstitialAd();
      if (this.dailyStage < this.dailyLevels.length - 1) {
        this.dailyStage += 1;
        this.screen = 'playing';
        this.loadLevelState(this.dailyLevels[this.dailyStage], true);
        this.ui.showPlaying();
        this.syncHUD();
        this.syncWindowState();
      } else {
        this.refreshLeaderboardUI();
        this.ui.openModal('daily');
      }
    }
  }

  public resetCurrentLevel(): void {
    this.screen = 'playing';
    this.careerFailed = false;
    if (this.mode === 'career' && this.activeCareerMission) {
      this.careerTimeRemaining = this.activeCareerMission.timeLimitSec;
      this.careerHudAccum = 0;
    }
    this.loadLevelState(this.currentLevel, true);
    this.ui.showPlaying();
    this.syncHUD();
    this.syncWindowState();
  }

  // ==================== STORY-DRIVEN VALET CAREER CAMPAIGN ====================

  public openCareerCampaign(): void {
    this.audio.unlockAndStartBgm();
    this.ui.populateCareerCampaign(this.storage.getCareerSave());
    this.ui.openModal('career');
    this.syncWindowState();
  }

  public startCareerMission(missionOrId: CareerMissionDef | string): void {
    const mission =
      typeof missionOrId === 'string' ? getCareerMissionById(missionOrId) : missionOrId;
    if (!mission) return;
    this.audio.unlockAndStartBgm();
    this.mode = 'career';
    this.screen = 'playing';
    this.activeCareerMission = mission;
    this.careerTimeRemaining = mission.timeLimitSec;
    this.careerFailed = false;
    this.careerHudAccum = 0;
    this.activeCommunityEntry = null;
    this.ghostRaceActive = false;
    this.loadLevelState(structuredClone(mission.level), true);
    if (mission.preferredLighting) {
      this.lightingMode = mission.preferredLighting;
      this.scene3d.setEveningMode(this.lightingMode === 'evening', false);
    }
    this.ui.showPlaying();
    if (mission.isBoss) {
      this.ui.showGravityShiftCue(`BOSS GARAGE: ${mission.vipName.toUpperCase()}`, false);
    }
    this.syncHUD();
    this.syncWindowState();
  }

  // ==================== CUSTOM 3D LEVEL EDITOR ====================

  public openEditor(levelToEdit?: LevelDef): void {
    this.audio.unlockAndStartBgm();
    if (levelToEdit) {
      this.editorDraft = structuredClone(levelToEdit);
    }
    this.screen = 'editor';
    this.gravityQuarterTurns = 0;
    this.gravityShiftRemaining = 0;
    this.scene3d.setGravityQuarterTurns(0, false);
    this.scene3d.setTitleOrbitMode(false);
    this.scene3d.setInputEnabled(false);
    this.scene3d.setEditorMode(true);
    this.ui.showEditor(this.editorDraft);
    this.refreshEditorPreview();
    this.syncWindowState();
  }

  private refreshEditorPreview(): void {
    const previewVehicles: VehicleState[] = this.editorDraft.vehicles.map((v) => ({
      ...v,
      isHero: Boolean(v.isHero),
    }));
    this.scene3d.loadLevel(this.editorDraft, previewVehicles, 0);
    this.ui.updateEditorHazardCounts(this.editorDraft);
  }

  private handleEditorCellClick(row: number, col: number): void {
    const tool = this.editorTool.tool;

    if (tool === 'erase') {
      const removedVehicle = this.removeVehicleAt(row, col);
      const removedPortal = this.removePortalAt(row, col);
      const removedOw = this.removeOneWayAt(row, col);
      const removedHz = this.removeHazardAt(row, col);
      if (removedVehicle || removedPortal || removedOw || removedHz) {
        this.audio.play('click');
        this.ui.setEditorStatus('Removed item from deck.', 'neutral');
        this.refreshEditorPreview();
      }
      return;
    }

    if (tool === 'oil_slick') {
      const list = (this.editorDraft.oilSlicks = this.editorDraft.oilSlicks ?? []);
      const idx = list.findIndex((s) => s.path.some((p) => p.row === row && p.col === col));
      if (idx >= 0) {
        list.splice(idx, 1);
        this.audio.play('click');
        this.ui.setEditorStatus('Removed Oil Slick.', 'neutral');
      } else {
        const interval = this.editorTool.oilMoveInterval;
        if (interval <= 0) {
          list.push({
            id: `oil_${Date.now().toString(36)}`,
            path: [{ row, col }],
            moveInterval: 2,
          });
          this.audio.playOilSkid();
          this.ui.setEditorStatus('Placed Static Oil Slick.', 'ok');
        } else {
          // Patrol between clicked cell and adjacent cell along chosen axis
          const nextRow = this.editorTool.orientation === 'V' ? (row + 1 < 6 ? row + 1 : row - 1) : row;
          const nextCol = this.editorTool.orientation === 'H' ? (col + 1 < 6 ? col + 1 : col - 1) : col;
          list.push({
            id: `oil_${Date.now().toString(36)}`,
            path: [
              { row, col },
              { row: nextRow, col: nextCol },
            ],
            moveInterval: interval,
          });
          this.audio.playOilSkid();
          this.ui.setEditorStatus(`Placed Moving Oil Slick (shifts every ${interval} move${interval === 1 ? '' : 's'}).`, 'ok');
        }
      }
      this.refreshEditorPreview();
      return;
    }

    if (tool === 'security_gate') {
      const list = (this.editorDraft.securityGates = this.editorDraft.securityGates ?? []);
      const idx = list.findIndex((g) => g.row === row && g.col === col);
      if (idx >= 0) {
        list.splice(idx, 1);
        this.audio.play('click');
        this.ui.setEditorStatus('Removed Security Gate.', 'neutral');
      } else {
        const toggleInterval = this.editorTool.gateToggleInterval;
        list.push({
          id: `gate_${Date.now().toString(36)}`,
          row,
          col,
          orientation: this.editorTool.orientation,
          startsLocked: true,
          toggleInterval,
        });
        this.audio.playSecurityGateBump();
        this.ui.setEditorStatus(
          toggleInterval > 0
            ? `Placed Security Gate (toggles every ${toggleInterval} moves).`
            : 'Placed Permanently Locked Security Gate.',
          'ok'
        );
      }
      this.refreshEditorPreview();
      return;
    }

    if (tool === 'hazard_cone') {
      const list = (this.editorDraft.hazardCones = this.editorDraft.hazardCones ?? []);
      const idx = list.findIndex((c) => c.row === row && c.col === col);
      if (idx >= 0) {
        list.splice(idx, 1);
        this.audio.play('click');
        this.ui.setEditorStatus('Removed Hazard Cone.', 'neutral');
      } else {
        const spawnOnMove = this.editorTool.coneSpawnOnMove;
        list.push({
          id: `cone_${Date.now().toString(36)}`,
          row,
          col,
          spawnOnMove,
          destructible: true,
        });
        this.audio.playConeKnock();
        this.ui.setEditorStatus(
          spawnOnMove > 0
            ? `Placed Delayed Hazard Cone (spawns on move ${spawnOnMove}).`
            : 'Placed Hazard Cone (nudge to knock over).',
          'ok'
        );
      }
      this.refreshEditorPreview();
      return;
    }

    if (tool === 'portal_0' || tool === 'portal_1') {
      const ch: 0 | 1 = tool === 'portal_0' ? 0 : 1;
      // Clicking an existing portal at this cell removes it
      if (this.removePortalAt(row, col)) {
        this.audio.play('click');
        this.ui.setEditorStatus('Removed portal pad.', 'neutral');
        this.refreshEditorPreview();
        return;
      }
      const sameChannel = this.editorDraft.portals.filter((p) => p.baseChannel === ch);
      if (sameChannel.length >= 2) {
        // Replace the oldest pad of this channel so placing stays effortless
        const oldest = sameChannel[0];
        this.editorDraft.portals = this.editorDraft.portals.filter((p) => p !== oldest);
      }
      this.editorDraft.portals.push({
        id: `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        row,
        col,
        baseChannel: ch,
      });
      this.normalizeEditorPortals();
      this.audio.play('portal_warp', 1.25);
      this.ui.setEditorStatus(
        ch === 0 ? 'Placed Cyan Portal pad (pair of 2).' : 'Placed Amber Portal pad (pair of 2).',
        'ok'
      );
      this.refreshEditorPreview();
      return;
    }

    if (tool === 'oneway') {
      const existingIdx = this.editorDraft.oneWayTiles.findIndex(
        (t) => t.row === row && t.col === col
      );
      if (existingIdx >= 0) {
        this.editorDraft.oneWayTiles.splice(existingIdx, 1);
        this.audio.play('click');
        this.ui.setEditorStatus('Removed one-way floor arrow.', 'neutral');
      } else {
        this.editorDraft.oneWayTiles.push({ row, col, dir: this.editorTool.oneWayDir });
        this.audio.play('snap');
        this.ui.setEditorStatus(`Placed One-Way arrow (${this.editorTool.oneWayDir}).`, 'ok');
      }
      this.refreshEditorPreview();
      return;
    }

    // Placing Hero Car, Compact Car, or Heavy Truck
    const isHero = tool === 'hero';
    const length: 2 | 3 = tool === 'truck' ? 3 : 2;
    const orientation = isHero ? 'H' : this.editorTool.orientation;
    const clampedRow = orientation === 'V' ? Math.min(row, 6 - length) : row;
    const clampedCol = orientation === 'H' ? Math.min(col, 6 - length) : col;

    // Compute footprint
    const newCells = getVehicleCells({
      row: clampedRow,
      col: clampedCol,
      length,
      orientation,
    });

    // Check overlap with existing vehicles (excluding hero if we are moving hero)
    for (const v of this.editorDraft.vehicles) {
      if (isHero && v.isHero) continue;
      const cells = getVehicleCells(v);
      for (const c1 of newCells) {
        if (cells.some((c2) => c2.row === c1.row && c2.col === c1.col)) {
          this.audio.play('blocked');
          this.ui.setEditorStatus('Cannot place here — overlaps another vehicle!', 'err');
          return;
        }
      }
    }

    if (isHero) {
      this.editorDraft.vehicles = this.editorDraft.vehicles.filter((v) => !v.isHero);
      this.editorDraft.exitRow = clampedRow;
      this.editorDraft.vehicles.unshift({
        id: 'hero',
        row: clampedRow,
        col: clampedCol,
        length: 2,
        orientation: 'H',
        color: CAR_PALETTE.RED,
        modelType: 'sport',
        isHero: true,
      });
      this.audio.play('snap');
      this.ui.setEditorStatus(`Placed Red Hero Car (Exit Row ${clampedRow + 1}).`, 'ok');
    } else {
      this.editorDraft.vehicles.push({
        id: `c_${Date.now().toString(36)}_${this.editorDraft.vehicles.length}`,
        row: clampedRow,
        col: clampedCol,
        length,
        orientation,
        color: this.editorTool.color,
        modelType: length === 3 ? 'truck' : 'compact',
      });
      this.audio.play('snap');
      this.ui.setEditorStatus(
        length === 3 ? 'Placed 3-cell Heavy Truck.' : 'Placed 2-cell Compact Car.',
        'ok'
      );
    }
    this.refreshEditorPreview();
  }

  private removeVehicleAt(row: number, col: number): boolean {
    const idx = this.editorDraft.vehicles.findIndex((v) =>
      getVehicleCells(v).some((c) => c.row === row && c.col === col)
    );
    if (idx < 0) return false;
    if (this.editorDraft.vehicles[idx].isHero) {
      this.ui.setEditorStatus('Relocate the Red Hero Car using the RED HERO tool.', 'err');
      return false;
    }
    this.editorDraft.vehicles.splice(idx, 1);
    return true;
  }

  private removePortalAt(row: number, col: number): boolean {
    const idx = this.editorDraft.portals.findIndex((p) => p.row === row && p.col === col);
    if (idx < 0) return false;
    this.editorDraft.portals.splice(idx, 1);
    this.normalizeEditorPortals();
    return true;
  }

  private removeOneWayAt(row: number, col: number): boolean {
    const idx = this.editorDraft.oneWayTiles.findIndex((t) => t.row === row && t.col === col);
    if (idx < 0) return false;
    this.editorDraft.oneWayTiles.splice(idx, 1);
    return true;
  }

  private normalizeEditorPortals(): void {
    // Keep channel 0 first (p0, p1), then channel 1 (p2, p3) so getActivePortalLinks pairs cleanly
    const c0 = this.editorDraft.portals.filter((p) => p.baseChannel === 0);
    const c1 = this.editorDraft.portals.filter((p) => p.baseChannel === 1);
    this.editorDraft.portals = [...c0, ...c1].map((p, i) => ({
      ...p,
      id: `p${i}`,
    }));
  }

  private validateEditorStructure(): string | null {
    const hero = this.editorDraft.vehicles.find((v) => v.isHero);
    if (!hero) return 'Place a Red Hero Car first!';
    const c0 = this.editorDraft.portals.filter((p) => p.baseChannel === 0).length;
    const c1 = this.editorDraft.portals.filter((p) => p.baseChannel === 1).length;
    if (c0 === 1) return 'Cyan Portal needs 2 pads (currently 1).';
    if (c1 === 1) return 'Amber Portal needs 2 pads (currently 1).';
    if (this.editorDraft.portalSwapInterval > 0 && this.editorDraft.portals.length < 4) {
      return '3-Move Swap requires both Cyan & Amber portal pairs (4 pads).';
    }
    return null;
  }

  private verifyEditorDraft(): boolean {
    const err = this.validateEditorStructure();
    if (err) {
      this.audio.play('blocked');
      this.ui.setEditorStatus(err, 'err');
      return false;
    }
    const sol = solveLevelBFS(this.editorDraft, 35000);
    if (sol.solvable) {
      this.editorDraft.par = sol.minMoves;
      this.ui.setEditorPar(sol.minMoves);
      this.audio.play('win');
      this.ui.setEditorStatus(`Solvable! Optimal Par set to ${sol.minMoves} moves.`, 'ok');
      return true;
    }
    this.audio.play('blocked');
    this.ui.setEditorStatus('Unsolvable — adjust blocking vehicles, portals, or arrows.', 'err');
    return false;
  }

  private testEditorDraft(): void {
    const err = this.validateEditorStructure();
    if (err) {
      this.audio.play('blocked');
      this.ui.setEditorStatus(err, 'err');
      return;
    }
    this.storage.incrementStat('editorUsed', 1);
    this.checkAndUnlockBadges({ justUsedEditor: true });
    this.mode = 'editor_test';
    this.screen = 'playing';
    this.scene3d.setEditorMode(false);
    this.loadLevelState(structuredClone(this.editorDraft), true);
    this.ui.showPlaying();
    this.syncHUD();
    this.syncWindowState();
  }

  private saveEditorDraft(): void {
    const err = this.validateEditorStructure();
    if (err) {
      this.audio.play('blocked');
      this.ui.setEditorStatus(err, 'err');
      return;
    }
    this.storage.saveCustomLevel(this.editorDraft);
    this.storage.incrementStat('editorUsed', 1);
    this.checkAndUnlockBadges({ justUsedEditor: true });
    this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
    this.audio.play('snap');
    this.ui.setEditorStatus(`Saved "${this.editorDraft.name}" to Custom Decks!`, 'ok');
    this.syncWindowState();
  }

  private clearEditorDraft(): void {
    this.editorDraft = {
      id: `custom_${Date.now().toString(36)}`,
      number: 1,
      name: this.editorDraft.name || 'My Quantum Deck',
      subtitle: 'Custom Player Garage Deck',
      gridSize: 6,
      exitRow: 2,
      par: 4,
      portalSwapInterval: 0,
      portals: [],
      oneWayTiles: [],
      oilSlicks: [],
      securityGates: [],
      hazardCones: [],
      vehicles: [
        {
          id: 'hero',
          row: 2,
          col: 0,
          length: 2,
          orientation: 'H',
          color: CAR_PALETTE.RED,
          modelType: 'sport',
          isHero: true,
        },
      ],
      isCustom: true,
    };
    this.ui.setEditorSwapState(false);
    this.ui.setEditorStatus('Deck cleared. Red Hero Car reset to Row 3.', 'neutral');
    this.refreshEditorPreview();
  }

  private exitEditor(): void {
    this.scene3d.setEditorMode(false);
    this.startCampaign(this.levelIndex);
  }

  private importEditorCode(code: string): { ok: boolean; message: string } {
    const res = decodeLevelCode(code);
    if (!res.ok) {
      this.audio.play('blocked');
      return { ok: false, message: res.error };
    }
    this.editorDraft = res.level;
    this.storage.saveCustomLevel(res.level);
    this.ui.populateLevelSelect(CAMPAIGN_LEVELS, this.storage.getData(), this.levelIndex);
    this.ui.showEditor(this.editorDraft);
    this.refreshEditorPreview();
    this.audio.play('portal_warp');
    this.ui.setEditorStatus(`Imported "${res.level.name}"!`, 'ok');
    return { ok: true, message: `Imported "${res.level.name}" into Editor & saved!` };
  }

  // ==================== ACHIEVEMENT BADGES ====================

  private checkAndUnlockBadges(flags: {
    justWonUnderOrAtPar?: boolean;
    justWonFast?: boolean;
    justWonScratchFree?: boolean;
    justCompletedDaily?: boolean;
    justCompletedCoop?: boolean;
    justTookPhoto?: boolean;
    justUsedEditor?: boolean;
    justPublishedCommunity?: boolean;
    justWarped?: boolean;
    justRewound?: boolean;
  }): void {
    const newlyUnlocked = evaluateNewBadges({
      save: this.storage.getData(),
      campaignLevelIds: this.campaignLevelIds,
      ...flags,
    });
    if (newlyUnlocked.length === 0) return;

    let anyNew = false;
    for (const badge of newlyUnlocked) {
      if (this.storage.unlockBadge(badge.id)) {
        anyNew = true;
        this.ui.showBadgeToast(badge);
      }
    }
    if (anyNew) {
      this.audio.playBadgeUnlock();
      this.ui.populateBadges(this.storage.getData(), this.campaignLevelIds);
    }
  }

  public openBadgesModal(): void {
    this.ui.populateBadges(this.storage.getData(), this.campaignLevelIds);
    this.ui.openModal('badges');
  }

  private removeHazardAt(row: number, col: number): boolean {
    let removed = false;
    if (this.editorDraft.oilSlicks) {
      const idx = this.editorDraft.oilSlicks.findIndex((s) =>
        s.path.some((p) => p.row === row && p.col === col)
      );
      if (idx >= 0) {
        this.editorDraft.oilSlicks.splice(idx, 1);
        removed = true;
      }
    }
    if (this.editorDraft.securityGates) {
      const idx = this.editorDraft.securityGates.findIndex((g) => g.row === row && g.col === col);
      if (idx >= 0) {
        this.editorDraft.securityGates.splice(idx, 1);
        removed = true;
      }
    }
    if (this.editorDraft.hazardCones) {
      const idx = this.editorDraft.hazardCones.findIndex((c) => c.row === row && c.col === col);
      if (idx >= 0) {
        this.editorDraft.hazardCones.splice(idx, 1);
        removed = true;
      }
    }
    return removed;
  }

  // ==================== GHOST RACE MODE ====================

  public openGhostModal(): void {
    const pb = this.storage.getGhostRun(this.currentLevel.id);
    const imported = this.importedGhostByLevel[this.currentLevel.id] ?? null;
    this.ui.populateGhostModal({
      levelName: this.currentLevel.name,
      pbGhost: pb,
      importedGhost: imported,
      activeGhost: this.activeGhostRun,
      ghostRaceActive: this.ghostRaceActive,
    });
    this.ui.openModal('ghost');
  }

  public toggleGhostRace(forceEnable?: boolean): void {
    const target = forceEnable !== undefined ? forceEnable : !this.ghostRaceActive;
    const available =
      this.importedGhostByLevel[this.currentLevel.id] ??
      this.storage.getGhostRun(this.currentLevel.id);

    if (target && !available) {
      this.audio.play('blocked');
      this.ui.setGhostStatus('Clear this deck first or import a friend ghost code!', 'err');
      return;
    }

    this.ghostRaceActive = target;
    if (target) {
      this.ui.closeModals();
      this.resetCurrentLevel();
    } else {
      this.activeGhostRun = null;
      this.scene3d.clearGhostVisuals();
      this.syncGhostHUD();
      const pb = this.storage.getGhostRun(this.currentLevel.id);
      const imported = this.importedGhostByLevel[this.currentLevel.id] ?? null;
      this.ui.populateGhostModal({
        levelName: this.currentLevel.name,
        pbGhost: pb,
        importedGhost: imported,
        activeGhost: null,
        ghostRaceActive: false,
      });
    }
    this.syncWindowState();
  }

  public exportCurrentLevelGhostCode(): string | null {
    const pb = this.storage.getGhostRun(this.currentLevel.id);
    if (!pb) return null;
    return encodeGhostCode(pb);
  }

  public importFriendGhostCode(code: string): { ok: boolean; message: string } {
    const res = decodeGhostCode(code);
    if (!res.ok) {
      this.audio.play('blocked');
      return { ok: false, message: res.error };
    }
    const ghost = res.ghost;
    ghost.label = ghost.label === 'PERSONAL BEST' ? 'FRIEND GHOST' : ghost.label;
    this.importedGhostByLevel[ghost.levelId] = ghost;
    this.ghostRaceActive = true;

    // If the ghost belongs to a different campaign or saved custom level, jump straight to it!
    if (ghost.levelId !== this.currentLevel.id) {
      const targetIdx = CAMPAIGN_LEVELS.findIndex((l) => l.id === ghost.levelId);
      if (targetIdx >= 0) {
        this.audio.play('portal_warp');
        this.startCampaign(targetIdx);
        return {
          ok: true,
          message: `Loaded friend ghost for Deck ${targetIdx + 1}! Racing now!`,
        };
      }
      const customMatch = this.storage.getCustomLevels().find((l) => l.id === ghost.levelId);
      if (customMatch) {
        this.audio.play('portal_warp');
        this.startCustomLevel(customMatch);
        return {
          ok: true,
          message: `Loaded friend ghost for "${customMatch.name}"! Racing now!`,
        };
      }
      this.ghostRaceActive = false;
      return {
        ok: false,
        message: `Ghost is for deck "${ghost.levelId}" — load that deck first.`,
      };
    }

    this.audio.play('portal_warp');
    this.resetCurrentLevel();
    return {
      ok: true,
      message: `Racing ${ghost.label} (${ghost.moves} moves)!`,
    };
  }

  // ==================== GARAGE PAINT SHOP & LIGHTING ====================

  public openPaintShop(): void {
    this.audio.unlockAndStartBgm();
    this.refreshPaintShopUI();
    this.ui.openModal('paintshop');
    this.scene3d.setPaintShopPreview(true);
    this.syncWindowState();
  }

  private closePaintShop(): void {
    this.scene3d.setPaintShopPreview(false);
    this.syncWindowState();
  }

  private refreshPaintShopUI(): void {
    this.ui.populatePaintShop({
      paintShop: this.storage.getPaintShop(),
      availableStars: this.storage.getAvailableStars(),
      totalEarnedStars: this.storage.getTotalEarnedStars(),
      lightingMode: this.lightingMode,
    });
  }

  private handlePaintShopSelectItem(
    category: 'paint' | 'rim' | 'decal',
    itemId: string,
    cost: number
  ): void {
    const ps = this.storage.getPaintShop();
    const ownedList =
      category === 'paint'
        ? ps.unlockedPaints
        : category === 'rim'
          ? ps.unlockedRims
          : ps.unlockedDecals;
    const itemDef =
      category === 'paint'
        ? getPaintFinish(itemId)
        : category === 'rim'
          ? getRimStyle(itemId)
          : getDecalStyle(itemId);
    const itemName = itemDef.name;

    if (ownedList.includes(itemId)) {
      this.storage.equipPaintShopItem(category, itemId);
      this.scene3d.setPaintShopCosmetics(this.storage.getPaintShop());
      this.audio.play('snap');
      this.ui.setPaintShopStatus(`Equipped ${itemName}!`);
    } else if (itemDef.careerExclusive) {
      this.audio.play('blocked');
      this.ui.setPaintShopStatus(
        `${itemName} is an exclusive Career VIP reward — clear VIP requests to unlock!`
      );
    } else if (this.storage.unlockPaintShopItem(category, itemId, cost)) {
      this.scene3d.setPaintShopCosmetics(this.storage.getPaintShop());
      this.audio.play('portal_warp');
      this.ui.setPaintShopStatus(`Unlocked & equipped ${itemName} for ★ ${cost}!`);
      this.checkAndUnlockBadges({});
    } else {
      const needed = cost - this.storage.getAvailableStars();
      this.audio.play('blocked');
      this.ui.setPaintShopStatus(
        `Need ★ ${needed} more star${needed === 1 ? '' : 's'} from campaign decks to unlock ${itemName}.`
      );
    }
    this.refreshPaintShopUI();
    this.syncWindowState();
  }

  private handleLicensePlateChange(text: string, badge: LicensePlateBadgeId): void {
    const saved = this.storage.setLicensePlate({ text, badge });
    this.scene3d.setPaintShopCosmetics(this.storage.getPaintShop());
    this.ui.setPaintShopStatus(`Stamped custom 3D plate: [${saved.badge}] ${saved.text}`);
    this.syncWindowState();
  }

  private handlePaintShopToggleFleet(): void {
    const next = !this.storage.getPaintShop().applyToFleet;
    this.storage.setPaintShopApplyToFleet(next);
    this.scene3d.setPaintShopCosmetics(this.storage.getPaintShop());
    this.ui.setPaintShopStatus(
      next
        ? 'Applied metallic clearcoat, rims, decals & plates to the entire fleet!'
        : 'Customizations applied to the Hero Car only.'
    );
    this.refreshPaintShopUI();
    this.syncWindowState();
  }

  private toggleLightingMode(): void {
    const next: LightingPreference = this.lightingMode === 'evening' ? 'day' : 'evening';
    this.setLightingPreference(next);
  }

  public setLightingPreference(pref: LightingPreference): void {
    this.storage.setLightingPreference(pref);
    this.applyEffectiveLighting(false);
    this.syncHUD();
    this.refreshPaintShopUI();
    this.syncWindowState();
  }

  public cycleWeatherMode(): WeatherMode {
    const order: WeatherMode[] = ['drizzle', 'mist', 'off'];
    const idx = order.indexOf(this.weatherMode);
    const next = order[(idx + 1) % order.length];
    this.setWeatherMode(next);
    return next;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.weatherMode = mode;
    this.storage.setWeatherMode(mode);
    this.scene3d.setWeatherMode(mode);
    this.syncHUD();
    this.syncWindowState();
  }

  // ==================== SHARED CONTROLS & STATE ====================

  private toggleMute(): void {
    if (!this.audio.isPlatformAudioEnabled()) {
      this.ui.showStatusToast(getStrings().audioMutedByYt);
      this.syncHUD();
      return;
    }
    const muted = this.audio.toggleMute();
    this.storage.setMuted(muted);
    this.syncHUD();
  }

  private cycleMusicTrack(): void {
    this.audio.unlockAndStartBgm();
    const next = this.audio.cycleMusicTrack();
    this.storage.setRadioStation(next);
    this.syncHUD();
    this.syncWindowState();
  }

  public setRadioStation(station: RadioStationId): void {
    this.audio.unlockAndStartBgm();
    this.audio.setMusicTrack(station, true);
    this.storage.setRadioStation(station);
    this.syncHUD();
    this.syncWindowState();
  }

  // ==================== PHOTO MODE, DAILY CHALLENGE & COMMUNITY HUB ====================

  public setPhotoMode(enable: boolean): void {
    if (enable && this.screen !== 'playing' && this.screen !== 'level_complete') {
      return;
    }
    if (this.photoModeActive === enable) return;
    this.photoModeActive = enable;

    if (enable) {
      this.audio.stopEnginePurr();
      this.scene3d.setInputEnabled(false);
      this.scene3d.setPhotoMode(true, this.ui.getPhotoSettings());
      this.ui.showPhotoMode();
    } else {
      this.scene3d.setPhotoMode(false);
      this.ui.hidePhotoMode();
      if (this.screen === 'playing' && !this.won && !this.coopTimedOut) {
        this.scene3d.setInputEnabled(true);
      }
    }
    this.syncWindowState();
  }

  private takePhotoSnapshot(stickers: PlacedSticker[]): void {
    this.audio.playCameraShutter();
    const dataUrl = this.scene3d.captureSnapshotDataUrl(stickers);
    try {
      const a = document.createElement('a');
      a.href = dataUrl;
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      a.download = `quantum-valet-snapshot-${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      // Headless or restricted download environment
    }
    this.storage.incrementStat('photosTaken', 1);
    this.checkAndUnlockBadges({ justTookPhoto: true });
    this.ui.triggerShutterFlashAndToast('📷 SNAPSHOT SAVED AS PNG!');
  }

  public openDailyChallengeModal(): void {
    this.audio.unlockAndStartBgm();
    this.refreshLeaderboardUI();
    this.ui.openModal('daily');
  }

  public openCommunityHub(): void {
    this.audio.unlockAndStartBgm();
    this.ui.populateCommunityHub(this.storage.getData());
    this.ui.openModal('community');
  }

  private startCommunityLevel(entry: CommunityLevelEntry): void {
    this.audio.unlockAndStartBgm();
    this.storage.incrementCommunityPlays(entry.id);
    this.checkAndUnlockBadges({});
    this.activeCommunityEntry = entry;
    this.mode = 'community_play';
    this.screen = 'playing';
    this.scene3d.setTitleOrbitMode(false);
    this.scene3d.setEditorMode(false);
    this.loadLevelState(structuredClone(entry.level), true);
    this.ui.showPlaying();
    this.syncHUD();
    this.syncWindowState();
  }

  private remixCommunityLevel(entry: CommunityLevelEntry): void {
    const remixed: LevelDef = {
      ...structuredClone(entry.level),
      id: `custom_${Date.now().toString(36)}`,
      name: `${entry.title.slice(0, 21)} Remix`,
      isCustom: true,
    };
    this.openEditor(remixed);
    this.ui.setEditorStatus(`Remixing "${entry.title}" by ${entry.author}!`, 'ok');
  }

  private rateCommunityLevel(entryId: string, stars: number): void {
    this.storage.rateCommunityLevel(entryId, stars);
    this.checkAndUnlockBadges({});
    this.audio.playStarRate(stars);
    this.ui.populateCommunityHub(this.storage.getData());
  }

  private deleteCommunityLevel(entryId: string): void {
    this.storage.deleteCommunityLevel(entryId);
    this.ui.populateCommunityHub(this.storage.getData());
    this.syncWindowState();
  }

  private openPublishModal(): void {
    const err = this.validateEditorStructure();
    if (err) {
      this.audio.play('blocked');
      if (this.screen === 'editor') {
        this.ui.setEditorStatus(err, 'err');
      }
      return;
    }
    const code = encodeLevelCode(this.editorDraft);
    this.ui.openPublishModal({
      defaultTitle: this.editorDraft.name || 'My Quantum Deck',
      defaultAuthor: this.storage.getData().authorNickname || 'ValetAce',
      code,
    });
  }

  private publishCommunityLevel(params: {
    title: string;
    author: string;
    difficulty: CommunityDifficulty;
    description: string;
  }): { ok: boolean; message: string } {
    const err = this.validateEditorStructure();
    if (err) {
      this.audio.play('blocked');
      return { ok: false, message: err };
    }
    const title = params.title.trim();
    if (!title) {
      this.audio.play('blocked');
      return { ok: false, message: 'Please enter a puzzle title.' };
    }
    const sol = solveLevelBFS(this.editorDraft, 25000);
    if (sol.solvable) {
      this.editorDraft.par = sol.minMoves;
      this.ui.setEditorPar(sol.minMoves);
    }
    const published = this.storage.publishCommunityLevel({
      title,
      author: params.author.trim() || 'ValetAce',
      difficulty: params.difficulty,
      description: params.description.trim() || 'Custom parking garage puzzle.',
      level: this.editorDraft,
    });
    this.storage.incrementStat('editorUsed', 1);
    this.storage.incrementStat('communityPublished', 1);
    this.checkAndUnlockBadges({ justUsedEditor: true, justPublishedCommunity: true });
    this.ui.populateCommunityHub(this.storage.getData());
    this.audio.play('win');
    this.syncWindowState();
    return {
      ok: true,
      message: `Published "${published.title}" to the Community Hub!`,
    };
  }

  private refreshLeaderboardUI(): void {
    const dateKey = this.dailyDateKey || getTodayDateKey();
    const totalPar = getDailyTotalPar(dateKey);
    const entries = this.storage.getDailyLeaderboard(dateKey, totalPar);
    const save = this.storage.getData();
    const bestMoves = save.dailyBestByDate[dateKey];
    const bestTimeMs = save.dailyBestTimeByDate[dateKey];
    this.ui.populateDailyLeaderboard(dateKey, entries, totalPar, bestMoves, bestTimeMs);
  }

  private syncHUD(): void {
    const trackMeta = this.audio.getMusicTrackMeta();
    this.ui.updateHUD({
      level: this.currentLevel,
      totalLevels: CAMPAIGN_LEVELS.length,
      mode: this.mode,
      moves: this.moves,
      rewindCount: this.rewindStack.length,
      canRewind:
        this.rewindStack.length > 0 && !this.won && !this.coopTimedOut && !this.careerFailed,
      movesUntilSwap: this.getMovesUntilSwap(),
      gravityShiftDeg: this.gravityQuarterTurns * 90,
      gravityShiftRemaining: this.gravityShiftRemaining,
      unlockedBadgesCount: this.storage.getUnlockedBadgeIds().length,
      dailyStage: this.dailyStage,
      dailyTotalMoves: this.dailyTotalMoves,
      dailyDateKey: this.dailyDateKey,
      muted: this.audio.isMuted(),
      platformAudioEnabled: this.audio.isPlatformAudioEnabled(),
      careerBonusMoves: this.careerBonusMoves,
      musicTrackLabel: trackMeta.shortLabel,
      musicTrackName: trackMeta.name,
      radioStation: this.audio.getMusicTrack(),
      lightingMode: this.lightingMode,
      lightingPreference: this.storage.getData().lightingPreference,
      weatherMode: this.weatherMode,
      coopActivePlayer: this.coopActivePlayer,
      coopTimeRemaining: this.coopTimeRemaining,
      activeCareerMission: this.mode === 'career' ? this.activeCareerMission : null,
      careerTimeRemaining: this.mode === 'career' ? this.careerTimeRemaining : null,
    });
  }

  private registerKeyboardShortcuts(): void {
    window.addEventListener('keydown', (e) => {
      if (this.paused) return;
      // Ignore shortcuts while typing in text inputs/textareas
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        if (this.photoModeActive) {
          this.setPhotoMode(false);
          return;
        }
        if (this.ui.isModalOpen()) {
          const onEndScreen = this.screen === 'level_complete' || this.screen === 'gameover';
          this.ui.closeModals();
          if (onEndScreen) {
            this.resetCurrentLevel();
          }
          return;
        }
      }

      if (e.key === 'p' || e.key === 'P') {
        if (this.photoModeActive) {
          this.setPhotoMode(false);
          return;
        }
        if (this.screen === 'playing' && !this.ui.isModalOpen()) {
          e.preventDefault();
          this.setPhotoMode(true);
          return;
        }
      }

      if (this.photoModeActive || this.screen !== 'playing' || this.ui.isModalOpen()) return;
      if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
        e.preventDefault();
        this.rewindMove();
      } else if (e.key === 'r' || e.key === 'R') {
        this.resetCurrentLevel();
      } else if (e.key === 'm' || e.key === 'M') {
        this.toggleMute();
      } else if (e.key === 't' || e.key === 'T') {
        this.cycleMusicTrack();
      } else if (e.key === 'n' || e.key === 'N') {
        this.toggleLightingMode();
      } else if (e.key === 'w' || e.key === 'W') {
        this.cycleWeatherMode();
      }
    });
  }

  private getStateSnapshot(): GameStateSnapshot {
    const hero = this.vehicles.find((v) => v.isHero);
    const save = this.storage.getData();
    const totalStars = this.storage.getTotalEarnedStars();
    const availableStars = this.storage.getAvailableStars();
    const careerSummary = getCareerSummary(save.career);
    return {
      screen: this.screen,
      mode: this.mode,
      levelId: this.currentLevel.id,
      levelIndex: this.levelIndex,
      totalLevels: CAMPAIGN_LEVELS.length,
      moves: this.moves,
      par: this.currentLevel.par,
      rewindCount: this.rewindStack.length,
      score: totalStars,
      availableStars,
      starsEarned: this.won ? computeStars(this.moves, this.currentLevel.par) : 0,
      swapPhase: this.swapPhase,
      movesUntilSwap: this.getMovesUntilSwap(),
      gravityShiftDeg: this.gravityQuarterTurns * 90,
      gravityShiftRemaining: this.gravityShiftRemaining,
      totalWarps: save.stats.totalWarps,
      unlockedBadges: this.storage.getUnlockedBadgeIds(),
      dailyStage: this.dailyStage,
      dailyTotalMoves: this.dailyTotalMoves,
      dailyTotalTimeMs: this.dailyTotalTimeMs,
      dailyDateKey: this.dailyDateKey,
      ghostRaceActive: this.ghostRaceActive,
      ghostLabel: this.activeGhostRun?.label ?? '',
      runTimeMs: Math.round(this.runTimeMs),
      musicTrack: this.audio.getMusicTrack(),
      radioStation: this.audio.getMusicTrack(),
      lightingMode: this.lightingMode,
      lightingPreference: save.lightingPreference,
      weatherMode: this.weatherMode,
      atmosphereFlicker: this.scene3d ? this.scene3d.getAtmosphereFlicker() : 1,
      trophyProgress: getTrophySummary(save),
      photoModeActive: this.photoModeActive,
      photoFilter: this.ui.getPhotoSettings().preset,
      communityLevelCount: STARTER_COMMUNITY_LEVELS.length + save.communityLevels.length,
      paintShop: {
        equippedPaint: save.paintShop.equippedPaint,
        equippedRim: save.paintShop.equippedRim,
        equippedDecal: save.paintShop.equippedDecal,
        applyToFleet: save.paintShop.applyToFleet,
        availableStars,
        licensePlate: { ...save.paintShop.licensePlate },
      },
      career: {
        activeMissionId: this.mode === 'career' ? (this.activeCareerMission?.id ?? null) : null,
        completedCount: careerSummary.completedCount,
        totalCount: CAREER_MISSIONS.length,
        highestTierUnlocked: save.career.highestTierUnlocked,
        rankTitle: careerSummary.rankTitle,
        moveLimit:
          this.mode === 'career' && this.activeCareerMission?.moveLimit !== null && this.activeCareerMission
            ? this.activeCareerMission.moveLimit + this.careerBonusMoves
            : null,
        timeRemaining:
          this.mode === 'career' && this.careerTimeRemaining !== null
            ? Math.round(this.careerTimeRemaining * 10) / 10
            : null,
        isBoss: this.mode === 'career' && Boolean(this.activeCareerMission?.isBoss),
      },
      coop: {
        active: this.mode === 'coop',
        activePlayer: this.coopActivePlayer,
        timeRemaining: Math.round(this.coopTimeRemaining * 10) / 10,
        timeLimit: this.coopTimeLimit,
        p1Moves: this.coopP1Moves,
        p2Moves: this.coopP2Moves,
        teamScore: this.coopLastTeamScore,
      },
      activeHazards: {
        oilSlicks: this.currentLevel.oilSlicks?.length ?? 0,
        securityGates: this.currentLevel.securityGates?.length ?? 0,
        hazardCones: this.currentLevel.hazardCones?.length ?? 0,
      },
      cinematicMode: this.scene3d ? this.scene3d.getCinematicMode() : 'none',
      lives: 3,
      player: {
        row: hero?.row ?? 2,
        col: hero?.col ?? 0,
        won: this.won,
      },
    };
  }

  private syncWindowState(): void {
    if (window.game) {
      window.game.state = this.getStateSnapshot();
    }
  }

  private registerWindowHandle(): void {
    window.game = {
      state: this.getStateSnapshot(),
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.ceil(seconds / (1 / 60)));
        const dt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(dt);
        }
        this.scene3d.render();
        this.syncWindowState();
      },
      pause: () => {
        this.debugPaused = true;
        this.applyEffectivePause();
      },
      resume: () => {
        this.debugPaused = false;
        this.applyEffectivePause();
      },
      loadLevel: (idx: number) => {
        this.startCampaign(idx);
      },
      startCoop: (idx?: number) => {
        this.startCoop(idx);
      },
      startDaily: (dateKey?: string) => {
        this.startDailySet(dateKey);
      },
      openCareerCampaign: () => {
        this.openCareerCampaign();
      },
      startCareerMission: (missionId: string) => {
        this.startCareerMission(missionId);
      },
      openDailyChallenge: () => {
        this.openDailyChallengeModal();
      },
      openCommunityHub: () => {
        this.openCommunityHub();
      },
      togglePhotoMode: (enable?: boolean) => {
        this.setPhotoMode(enable !== undefined ? enable : !this.photoModeActive);
      },
      moveVehicle: (vehicleId: string, deltaSteps: number) => {
        return this.commitMove(vehicleId, deltaSteps);
      },
      undo: () => this.rewindMove(),
      rewind: () => this.rewindMove(),
      reset: () => this.resetCurrentLevel(),
      openEditor: () => this.openEditor(),
      openBadges: () => this.openBadgesModal(),
      openPaintShop: () => this.openPaintShop(),
      setLicensePlate: (text: string, badge?: LicensePlateBadgeId) => {
        const curBadge = badge ?? this.storage.getPaintShop().licensePlate.badge;
        this.handleLicensePlateChange(text, curBadge);
        this.refreshPaintShopUI();
      },
      setLightingMode: (pref: LightingPreference) => this.setLightingPreference(pref),
      setWeatherMode: (mode: WeatherMode) => this.setWeatherMode(mode),
      cycleWeatherMode: () => this.cycleWeatherMode(),
      openGhostModal: () => this.openGhostModal(),
      toggleGhostRace: (enable?: boolean) => this.toggleGhostRace(enable),
      exportGhostCode: () => this.exportCurrentLevelGhostCode(),
      importGhostCode: (code: string) => this.importFriendGhostCode(code),
      getUnlockedBadges: () => this.storage.getUnlockedBadgeIds(),
      getLevelCount: () => CAMPAIGN_LEVELS.length,
      cycleMusicTrack: () => {
        const next = this.audio.cycleMusicTrack();
        this.storage.setRadioStation(next);
        this.syncHUD();
        this.syncWindowState();
        return next;
      },
      setMusicTrack: (track) => {
        this.setRadioStation(track);
      },
    };
  }
}

const app = new QuantumValetGame();
app.boot().catch((err) => {
  console.error('Failed to boot Quantum Valet Garage:', err);
});
