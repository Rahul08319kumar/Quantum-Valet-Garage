/**
 * YouTube Playables SDK (v1) integration wrapper for Quantum Valet Garage.
 *
 * Covers all required and recommended ytgame APIs safely without ever
 * assigning to or overriding the globally scoped `ytgame` namespace.
 */

export const YT_MAX_SAVE_BYTES = 3 * 1024 * 1024; // 3 MiB hard limit for ytgame.game.saveData

/**
 * Unique, static, readable reward IDs with zero user data.
 * Each reward type reuses the exact same ID across the game.
 */
export const REWARD_IDS = {
  HINT_MOVE: 'quantum-valet-next-move-hint-v1',
  OVERTIME_30S: 'quantum-valet-overtime-30s-v1',
  EXTRA_MOVES_3: 'quantum-valet-extra-moves-3-v1',
} as const;

export type RewardId = (typeof REWARD_IDS)[keyof typeof REWARD_IDS];

/**
 * Optional YouTube content IDs for ytgame.engagement.openYTContent().
 * Leave empty until official published video / Playable IDs are available
 * so no broken links or placeholder buttons are ever exposed to players.
 */
export const YT_CONTENT_IDS = {
  TRAILER_VIDEO_ID: '',
  COMPANION_PLAYABLE_ID: '',
} as const;

export interface SdkCallResult<T> {
  ok: boolean;
  value?: T;
  errorType?: ytgame.SdkErrorType;
}

export interface LoadDataResult {
  /** True when ytgame.game.loadData() completed (including empty string for new players). */
  loaded: boolean;
  /** Raw serialized save string (null if unavailable/failed). */
  data: string | null;
  errorType?: ytgame.SdkErrorType;
}

type WellFormedString = string & {
  isWellFormed?: () => boolean;
  toWellFormed?: () => string;
};

/**
 * Ensures a serialized string is valid, well-formed UTF-16 per ytgame.game.saveData requirements.
 */
export function ensureWellFormedUtf16(input: string): string {
  const s = input as WellFormedString;
  if (typeof s.isWellFormed === 'function') {
    if (s.isWellFormed()) return input;
    if (typeof s.toWellFormed === 'function') {
      return s.toWellFormed();
    }
  }
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < input.length ? input.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += input[i] + input[i + 1];
        i++;
      } else {
        out += '\uFFFD';
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      out += '\uFFFD';
    } else {
      out += input[i];
    }
  }
  return out;
}

export function getUtf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length * 2;
}

export function isSaveWithinSizeLimit(str: string): boolean {
  // Check both UTF-8 bytes and UTF-16 code-unit bytes to stay strictly <= 3 MiB
  return getUtf8ByteLength(str) <= YT_MAX_SAVE_BYTES && str.length * 2 <= YT_MAX_SAVE_BYTES;
}

function classifySdkError(error: unknown): ytgame.SdkErrorType {
  if (error && typeof error === 'object' && 'errorType' in error) {
    const t = (error as { errorType?: unknown }).errorType;
    if (
      t === 'API_UNAVAILABLE' ||
      t === 'INVALID_PARAMS' ||
      t === 'SIZE_LIMIT_EXCEEDED' ||
      t === 'UNKNOWN'
    ) {
      return t as ytgame.SdkErrorType;
    }
  }
  return 'UNKNOWN' as ytgame.SdkErrorType;
}

class YouTubePlayablesBridge {
  private firstFrameSent = false;
  private gameReadySent = false;
  private healthHooksInstalled = false;
  private errorReportCount = 0;
  private lastErrorReportMs = 0;
  private warningReportCount = 0;
  private lastWarningReportMs = 0;
  private activeLanguage = 'en';

  public isSdkPresent(): boolean {
    return typeof ytgame !== 'undefined';
  }

  public isInPlayablesEnv(): boolean {
    return typeof ytgame !== 'undefined' && Boolean(ytgame.IN_PLAYABLES_ENV);
  }

  public getSdkVersion(): string {
    return typeof ytgame !== 'undefined' && typeof ytgame.SDK_VERSION === 'string'
      ? ytgame.SDK_VERSION
      : 'local-noop';
  }

  public getActiveLanguage(): string {
    return this.activeLanguage;
  }

  public installHealthHooks(): void {
    if (this.healthHooksInstalled) return;
    this.healthHooksInstalled = true;

    window.addEventListener('error', () => {
      this.logError();
    });
    window.addEventListener('unhandledrejection', () => {
      this.logError();
    });
  }

  /**
   * Notifies YouTube that the game has begun showing frames (e.g. loading screen).
   * Must be called before gameReady().
   */
  public notifyFirstFrameReady(): void {
    if (this.firstFrameSent) return;
    this.firstFrameSent = true;
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.game?.firstFrameReady === 'function') {
        ytgame.game.firstFrameReady();
      }
    } catch {
      this.logWarning();
    }
  }

  /**
   * Notifies YouTube that the game is fully interactable (no loading screen visible).
   */
  public notifyGameReady(): void {
    if (this.gameReadySent) return;
    if (!this.firstFrameSent) {
      this.notifyFirstFrameReady();
    }
    this.gameReadySent = true;
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.game?.gameReady === 'function') {
        ytgame.game.gameReady();
      }
    } catch {
      this.logWarning();
    }
  }

  public isAudioEnabled(): boolean {
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.system?.isAudioEnabled === 'function') {
        return Boolean(ytgame.system.isAudioEnabled());
      }
    } catch {
      this.logWarning();
    }
    return true;
  }

  public onAudioEnabledChange(callback: (isAudioEnabled: boolean) => void): () => void {
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.system?.onAudioEnabledChange === 'function') {
        return ytgame.system.onAudioEnabledChange((enabled) => {
          callback(Boolean(enabled));
        });
      }
    } catch {
      this.logWarning();
    }
    return () => {};
  }

  public onPause(callback: () => void): () => void {
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.system?.onPause === 'function') {
        return ytgame.system.onPause(() => {
          callback();
        });
      }
    } catch {
      this.logWarning();
    }
    return () => {};
  }

  public onResume(callback: () => void): () => void {
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.system?.onResume === 'function') {
        return ytgame.system.onResume(() => {
          callback();
        });
      }
    } catch {
      this.logWarning();
    }
    return () => {};
  }

  /**
   * Retrieves the user's BCP-47 language tag from YouTube settings (never navigator.language).
   * Must never be persisted to cloud save.
   */
  public async getLanguage(timeoutMs = 2000): Promise<string> {
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.system?.getLanguage === 'function') {
        const tag = await Promise.race([
          ytgame.system.getLanguage(),
          new Promise<string>((resolve) => setTimeout(() => resolve(''), timeoutMs)),
        ]);
        if (typeof tag === 'string' && tag.trim().length > 0) {
          this.activeLanguage = tag.trim();
          if (typeof document !== 'undefined' && document.documentElement) {
            document.documentElement.lang = this.activeLanguage;
          }
          return this.activeLanguage;
        }
      }
    } catch {
      this.logWarning();
    }
    if (typeof document !== 'undefined' && document.documentElement && !document.documentElement.lang) {
      document.documentElement.lang = this.activeLanguage;
    }
    return this.activeLanguage;
  }

  /**
   * Loads game save data from YouTube cloud storage.
   * Distinguishes between a successful load (including empty string "" for new players)
   * and an unavailable/failed/timed-out call so callers never overwrite cloud data blindly.
   */
  public async loadData(timeoutMs = 5000): Promise<LoadDataResult> {
    if (typeof ytgame === 'undefined' || typeof ytgame.game?.loadData !== 'function') {
      return { loaded: false, data: null };
    }
    try {
      const sentinel = Symbol('timeout');
      const result = await Promise.race([
        ytgame.game.loadData(),
        new Promise<typeof sentinel>((resolve) => setTimeout(() => resolve(sentinel), timeoutMs)),
      ]);
      if (result === sentinel) {
        this.logWarning();
        return { loaded: false, data: null, errorType: 'API_UNAVAILABLE' as ytgame.SdkErrorType };
      }
      if (typeof result === 'string') {
        return { loaded: true, data: result };
      }
      return { loaded: true, data: '' };
    } catch (error) {
      const errorType = classifySdkError(error);
      this.logWarning();
      return { loaded: false, data: null, errorType };
    }
  }

  /**
   * Saves a well-formed UTF-16 string (<= 3 MiB) to YouTube cloud storage.
   */
  public async saveData(serialized: string): Promise<SdkCallResult<void>> {
    if (typeof ytgame === 'undefined' || typeof ytgame.game?.saveData !== 'function') {
      return { ok: false };
    }
    try {
      const wellFormed = ensureWellFormedUtf16(serialized);
      if (!isSaveWithinSizeLimit(wellFormed)) {
        this.logWarning();
        return { ok: false, errorType: 'SIZE_LIMIT_EXCEEDED' as ytgame.SdkErrorType };
      }
      await ytgame.game.saveData(wellFormed);
      return { ok: true };
    } catch (error) {
      const errorType = classifySdkError(error);
      this.logWarning();
      return { ok: false, errorType };
    }
  }

  /**
   * Sends an integer score (0..Number.MAX_SAFE_INTEGER) to YouTube engagement API.
   * Aligns with the in-game total earned stars score metric.
   */
  public async sendScore(rawScore: number): Promise<SdkCallResult<void>> {
    const safeInt = Number.isFinite(rawScore)
      ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(rawScore)))
      : 0;
    if (typeof ytgame === 'undefined' || typeof ytgame.engagement?.sendScore !== 'function') {
      return { ok: false };
    }
    try {
      await ytgame.engagement.sendScore({ value: safeInt });
      return { ok: true };
    } catch (error) {
      const errorType = classifySdkError(error);
      this.logWarning();
      return { ok: false, errorType };
    }
  }

  /**
   * Requests YouTube to open a video or another Playable.
   */
  public async openYTContent(
    id: string,
    contentType: 'VIDEO' | 'PLAYABLE' = 'VIDEO'
  ): Promise<SdkCallResult<void>> {
    const trimmed = id.trim();
    if (!trimmed) {
      return { ok: false, errorType: 'INVALID_PARAMS' as ytgame.SdkErrorType };
    }
    if (typeof ytgame === 'undefined' || typeof ytgame.engagement?.openYTContent !== 'function') {
      return { ok: false };
    }
    try {
      const resolvedType =
        contentType === 'PLAYABLE'
          ? (ytgame.engagement.ContentType?.PLAYABLE ?? ('PLAYABLE' as ytgame.engagement.ContentType))
          : (ytgame.engagement.ContentType?.VIDEO ?? ('VIDEO' as ytgame.engagement.ContentType));
      await ytgame.engagement.openYTContent({
        id: trimmed,
        contentType: resolvedType,
      });
      return { ok: true };
    } catch (error) {
      const errorType = classifySdkError(error);
      this.logWarning();
      return { ok: false, errorType };
    }
  }

  /**
   * Requests an interstitial ad at a natural breakpoint.
   * Never grants rewards; always resolves cleanly even if ad fails or rejects.
   */
  public async requestInterstitialAd(timeoutMs = 15000): Promise<boolean> {
    if (typeof ytgame === 'undefined' || typeof ytgame.ads?.requestInterstitialAd !== 'function') {
      return false;
    }
    try {
      await Promise.race([
        ytgame.ads.requestInterstitialAd(),
        new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
      ]);
      return true;
    } catch {
      this.logWarning();
      return false;
    }
  }

  /**
   * Requests a rewarded ad for a static, non-PII reward ID.
   * Returns true strictly when YouTube resolves the promise with true.
   */
  public async requestRewardedAd(rewardId: RewardId | string, timeoutMs = 60000): Promise<boolean> {
    const cleanId = rewardId.trim();
    if (!cleanId) return false;
    if (typeof ytgame === 'undefined' || typeof ytgame.ads?.requestRewardedAd !== 'function') {
      return false;
    }
    try {
      const earned = await Promise.race([
        ytgame.ads.requestRewardedAd(cleanId),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), timeoutMs)),
      ]);
      return earned === true;
    } catch {
      this.logWarning();
      return false;
    }
  }

  public logError(): void {
    const now = Date.now();
    if (now - this.lastErrorReportMs < 2000 && this.errorReportCount >= 5) {
      return;
    }
    if (now - this.lastErrorReportMs >= 2000) {
      this.errorReportCount = 0;
      this.lastErrorReportMs = now;
    }
    this.errorReportCount++;
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.health?.logError === 'function') {
        ytgame.health.logError();
      }
    } catch {
      // Best-effort health reporting
    }
  }

  public logWarning(): void {
    const now = Date.now();
    if (now - this.lastWarningReportMs < 2000 && this.warningReportCount >= 5) {
      return;
    }
    if (now - this.lastWarningReportMs >= 2000) {
      this.warningReportCount = 0;
      this.lastWarningReportMs = now;
    }
    this.warningReportCount++;
    try {
      if (typeof ytgame !== 'undefined' && typeof ytgame.health?.logWarning === 'function') {
        ytgame.health.logWarning();
      }
    } catch {
      // Best-effort health reporting
    }
  }
}

export const ytPlayables = new YouTubePlayablesBridge();
