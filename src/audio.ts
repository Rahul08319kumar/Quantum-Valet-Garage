import { Howl, Howler } from 'howler';
import { MusicTrackId, VehicleModelType } from './types';

export type SfxName =
  | 'slide'
  | 'snap'
  | 'portal_warp'
  | 'portal_swap'
  | 'blocked'
  | 'win'
  | 'click'
  | 'rewind';

export interface RadioStationMeta {
  id: MusicTrackId;
  shortLabel: string;
  name: string;
  freq: string;
  tagline: string;
  accent: string;
  dialAngleDeg: number;
}

export const RADIO_STATIONS: RadioStationMeta[] = [
  {
    id: 'lofi_garage',
    shortLabel: 'LO-FI',
    name: 'Lo-Fi Garage Beats',
    freq: '88.5 FM',
    tagline: 'Dusty Rhodes chords & chilled subterranean beats',
    accent: '#00e8ff',
    dialAngleDeg: -42,
  },
  {
    id: 'smooth_jazz',
    shortLabel: 'JAZZ',
    name: 'Smooth Jazz Parking',
    freq: '94.7 FM',
    tagline: 'Silky walking bass, brushed rides & penthouse sax',
    accent: '#fbbf24',
    dialAngleDeg: 0,
  },
  {
    id: 'synthwave_valet',
    shortLabel: 'SYNTH',
    name: 'Synthwave Valet',
    freq: '107.3 FM',
    tagline: 'Midnight neon arps & driving analog synth bass',
    accent: '#c084fc',
    dialAngleDeg: 42,
  },
];

export const MUSIC_TRACKS = RADIO_STATIONS;

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export class AudioManager {
  private bgm: Howl | null = null;
  private sfx: Partial<Record<SfxName, Howl>> = {};
  private userMuted = false;
  private platformAudioEnabled = true;
  private systemPaused = false;
  private unlocked = false;

  private get muted(): boolean {
    return this.userMuted || !this.platformAudioEnabled || this.systemPaused;
  }

  // Dynamic Valet Radio 3-station soundtrack state
  private currentTrack: MusicTrackId = 'lofi_garage';
  private bgmGain: GainNode | null = null;
  private bgmFilter: BiquadFilterNode | null = null;
  private bgmSchedulerTimer: number | null = null;
  private bgmNextStepTime = 0;
  private bgmStep = 0;
  private gravityShiftActive = false;

  // Procedural Web Audio API graph for garage ambience & toy-car engine purrs
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Atmospheric underground garage ambience nodes
  private ambienceStarted = false;
  private ambienceGain: GainNode | null = null;
  private echoTimer: number | null = null;
  private distantEngineTimer: number | null = null;
  private ventSwellTimer: number | null = null;

  // Synthesized toy-car engine purr nodes
  private engineGain: GainNode | null = null;
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineBaseFreq = 68;
  private engineActive = false;
  private engineIsHeavy = false;

  // Synthesized realistic rubber-on-epoxy-floor tire screech nodes
  private whiteNoiseBuf: AudioBuffer | null = null;
  private screechGain: GainNode | null = null;
  private screechBp1: BiquadFilterNode | null = null;
  private screechBp2: BiquadFilterNode | null = null;
  private screechHissGain: GainNode | null = null;
  private screechLfo: OscillatorNode | null = null;
  private screechActive = false;
  private lastBumpTime = 0;
  private lastGateBumpTime = 0;

  public init(initialMuted: boolean, initialStation: MusicTrackId = 'lofi_garage'): void {
    this.userMuted = initialMuted;
    this.currentTrack = RADIO_STATIONS.some((s) => s.id === initialStation)
      ? initialStation
      : 'lofi_garage';
    Howler.mute(this.muted);

    this.bgm = new Howl({
      src: ['assets/audio/bgm_valet.mp3'],
      loop: true,
      volume: 0.24,
      preload: false,
    });

    const files: Record<SfxName, { path: string; vol: number }> = {
      slide: { path: 'assets/audio/sfx_slide.wav', vol: 0.36 },
      snap: { path: 'assets/audio/sfx_snap.wav', vol: 0.52 },
      portal_warp: { path: 'assets/audio/sfx_portal_warp.wav', vol: 0.72 },
      portal_swap: { path: 'assets/audio/sfx_portal_swap.wav', vol: 0.68 },
      blocked: { path: 'assets/audio/sfx_blocked.wav', vol: 0.45 },
      win: { path: 'assets/audio/sfx_win.wav', vol: 0.72 },
      click: { path: 'assets/audio/sfx_click.wav', vol: 0.46 },
      rewind: { path: 'assets/audio/sfx_rewind.wav', vol: 0.68 },
    };

    for (const [name, cfg] of Object.entries(files) as Array<
      [SfxName, { path: string; vol: number }]
    >) {
      this.sfx[name] = new Howl({
        src: [cfg.path],
        volume: cfg.vol,
        preload: false,
      });
    }
  }

  public preloadSfx(): void {
    for (const sound of Object.values(this.sfx)) {
      if (sound && sound.state() === 'unloaded') {
        sound.load();
      }
    }
  }

  public getMusicTrack(): MusicTrackId {
    return this.currentTrack;
  }

  public getMusicTrackMeta(): RadioStationMeta {
    return RADIO_STATIONS.find((t) => t.id === this.currentTrack) ?? RADIO_STATIONS[0];
  }

  public cycleMusicTrack(): MusicTrackId {
    const idx = RADIO_STATIONS.findIndex((t) => t.id === this.currentTrack);
    const next = RADIO_STATIONS[(idx + 1) % RADIO_STATIONS.length].id;
    this.setMusicTrack(next, true);
    return next;
  }

  public setMusicTrack(track: MusicTrackId, playStaticCue = true): void {
    const changed = this.currentTrack !== track;
    this.currentTrack = RADIO_STATIONS.some((s) => s.id === track) ? track : 'lofi_garage';
    if (!this.unlocked || this.systemPaused) return;
    if (changed && playStaticCue) {
      this.playRadioTuneStatic();
    }
    this.applyActiveTrackPlayback(changed && playStaticCue);
  }

  /**
   * Subtle tactile radio dial click + brief FM static sweep when tuning between stations.
   */
  public playRadioTuneStatic(): void {
    if (this.muted) return;
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Tactile rotary dial detent click
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1150, now);
    clickOsc.frequency.exponentialRampToValueAtTime(280, now + 0.028);
    clickGain.gain.setValueAtTime(0.0001, now);
    clickGain.gain.linearRampToValueAtTime(0.14, now + 0.003);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.04);

    // 2. Brief FM band-pass static burst with frequency sweep
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.getWhiteNoiseBuffer(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, now);
    bp.frequency.exponentialRampToValueAtTime(3400, now + 0.11);
    bp.frequency.exponentialRampToValueAtTime(1200, now + 0.22);
    bp.Q.value = 1.9;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.23);

    noiseSrc.connect(bp);
    bp.connect(env);
    env.connect(this.masterGain);
    noiseSrc.start(now, Math.random() * 0.5, 0.25);
  }

  /**
   * Subtly opens the procedural BGM filter when Portal Gravity Shift is active.
   */
  public setGravityShiftIntensity(active: boolean): void {
    this.gravityShiftActive = active;
    if (!this.ctx || !this.bgmFilter) return;
    const now = this.ctx.currentTime;
    const baseFreq =
      this.currentTrack === 'lofi_garage'
        ? 1950
        : this.currentTrack === 'smooth_jazz'
          ? 2850
          : 2650;
    const target = active ? baseFreq * 1.45 : baseFreq;
    this.bgmFilter.frequency.cancelScheduledValues(now);
    this.bgmFilter.frequency.setTargetAtTime(target, now, 0.25);
  }

  private ensureWebAudio(): AudioContext | null {
    if (this.systemPaused) return this.ctx;
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && !this.muted) {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(this.ctx.destination);
      return this.ctx;
    } catch {
      return null;
    }
  }

  private ensureProceduralBgmBus(): boolean {
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return false;
    if (this.bgmGain && this.bgmFilter) return true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    filter.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    filter.connect(gain);
    gain.connect(this.masterGain);

    this.bgmFilter = filter;
    this.bgmGain = gain;
    return true;
  }

  private applyActiveTrackPlayback(withCrossfadeDip = false): void {
    if (this.bgm && this.bgm.playing()) {
      this.bgm.pause();
    }
    this.startProceduralBgm(withCrossfadeDip);
  }

  private startProceduralBgm(withCrossfadeDip = false): void {
    if (!this.ensureProceduralBgmBus() || !this.ctx || !this.bgmGain || !this.bgmFilter) return;
    const now = this.ctx.currentTime;

    this.bgmStep = 0;
    this.bgmNextStepTime = now + (withCrossfadeDip ? 0.18 : 0.08);

    // Smooth crossfade dip during radio static, then swell cleanly into the new station
    this.bgmGain.gain.cancelScheduledValues(now);
    if (withCrossfadeDip) {
      this.bgmGain.gain.setTargetAtTime(0.02, now, 0.04);
      this.bgmGain.gain.setTargetAtTime(0.26, now + 0.16, 0.18);
    } else {
      this.bgmGain.gain.setTargetAtTime(0.26, now, 0.22);
    }
    this.setGravityShiftIntensity(this.gravityShiftActive);

    if (this.bgmSchedulerTimer === null) {
      this.bgmSchedulerTimer = window.setInterval(() => this.tickProceduralBgm(), 50);
    }
  }

  private stopProceduralBgm(): void {
    if (this.bgmSchedulerTimer !== null) {
      window.clearInterval(this.bgmSchedulerTimer);
      this.bgmSchedulerTimer = null;
    }
    if (this.ctx && this.bgmGain) {
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }
  }

  private getStepDurationSeconds(): number {
    // 16th-note step duration per Valet Radio genre
    const bpm =
      this.currentTrack === 'lofi_garage'
        ? 82
        : this.currentTrack === 'smooth_jazz'
          ? 96
          : 108;
    return 60 / bpm / 4;
  }

  private tickProceduralBgm(): void {
    if (!this.ctx || !this.bgmFilter) return;
    if (this.ctx.state !== 'running') return;

    const lookahead = 0.16;
    const stepDur = this.getStepDurationSeconds();
    if (this.bgmNextStepTime < this.ctx.currentTime - 0.5) {
      this.bgmNextStepTime = this.ctx.currentTime + 0.05;
    }

    while (this.bgmNextStepTime < this.ctx.currentTime + lookahead) {
      if (!this.muted) {
        if (this.currentTrack === 'lofi_garage') {
          this.scheduleLofiGarageStep(this.bgmStep, this.bgmNextStepTime, stepDur);
        } else if (this.currentTrack === 'smooth_jazz') {
          this.scheduleSmoothJazzStep(this.bgmStep, this.bgmNextStepTime, stepDur);
        } else {
          this.scheduleSynthwaveValetStep(this.bgmStep, this.bgmNextStepTime, stepDur);
        }
      }
      this.bgmNextStepTime += stepDur;
      this.bgmStep = (this.bgmStep + 1) % 64;
    }
  }

  private playSynthVoice(
    time: number,
    midi: number,
    dur: number,
    type: OscillatorType,
    gainPeak: number,
    attack = 0.015,
    detuneCents = 0,
    cutoffHz?: number
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmFilter) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(midiToHz(midi), time);
    if (detuneCents !== 0) osc.detune.setValueAtTime(detuneCents, time);

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(attack + 0.02, dur));

    if (cutoffHz) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(cutoffHz, time);
      osc.connect(lp);
      lp.connect(env);
    } else {
      osc.connect(env);
    }
    env.connect(this.bgmFilter);
    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  private playSoftKick(time: number, gainPeak: number, punchHz = 128): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmFilter) return;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(punchHz, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    osc.connect(env);
    env.connect(this.bgmFilter);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private playSoftHat(time: number, gainPeak: number, dur = 0.045, hpHz = 6200): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmFilter) return;
    const src = ctx.createBufferSource();
    src.buffer = this.getWhiteNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(hpHz, time);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(hp);
    hp.connect(env);
    env.connect(this.bgmFilter);
    src.start(time, Math.random() * 0.7, dur + 0.015);
  }

  private playSoftRim(time: number, gainPeak: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.bgmFilter) return;
    const osc = ctx.createOscillator();
    const bp = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640, time);
    osc.frequency.exponentialRampToValueAtTime(290, time + 0.045);
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 2.4;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(gainPeak, time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
    osc.connect(bp);
    bp.connect(env);
    env.connect(this.bgmFilter);
    osc.start(time);
    osc.stop(time + 0.075);
  }

  /**
   * Station 1: Lo-Fi Garage Beats (88.5 FM, 82 BPM)
   * Dusty warm Rhodes minor/major 9th chords, subtle vinyl crackle, boom-bap pocket, gentle bell accents
   */
  private scheduleLofiGarageStep(step: number, time: number, stepDur: number): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;

    const chords = [
      [60, 64, 67, 71, 74], // Cmaj9
      [57, 60, 64, 67, 71], // Am9
      [53, 57, 60, 64, 67], // Fmaj9
      [55, 59, 62, 65, 69], // G9sus/13
    ];
    const bassRoots = [36, 33, 29, 31]; // C2, A1, F1, G1
    const bellPhrase = [76, 0, 0, 74, 0, 71, 0, 0, 72, 0, 76, 0, 79, 0, 74, 0];

    // Warm dusty Rhodes chord with slight lazy human timing
    if (s === 0 || s === 10) {
      const chord = chords[bar];
      const dur = s === 0 ? stepDur * 10.5 : stepDur * 5.8;
      for (let i = 0; i < chord.length; i++) {
        this.playSynthVoice(
          time + i * 0.018,
          chord[i],
          dur,
          'sine',
          0.048,
          0.032,
          (i - 2) * 4,
          1450
        );
        this.playSynthVoice(
          time + i * 0.018,
          chord[i] + 12,
          dur * 0.35,
          'triangle',
          0.011,
          0.015,
          0,
          1700
        );
      }
    }

    // Sub-warm bass pulse
    if (s === 0 || s === 7 || s === 10) {
      const note = bassRoots[bar] + (s === 7 ? 7 : 0);
      this.playSynthVoice(time, note, stepDur * 4.8, 'triangle', 0.145, 0.018, 0, 290);
    }

    // Soft lo-fi music-box bell motif
    const bell = bellPhrase[s];
    if (bell > 0 && (bar === 1 || bar === 3 || s < 6)) {
      this.playSynthVoice(time + 0.008, bell, stepDur * 2.6, 'sine', 0.024, 0.012, 3, 2100);
    }

    // Dusty lo-fi boom-bap kit + faint vinyl crackle tick
    if (s === 0 || s === 7 || s === 10) this.playSoftKick(time, s === 7 ? 0.095 : 0.15, 98);
    if (s === 4 || s === 12) {
      this.playSoftRim(time + 0.006, 0.055);
      this.playSoftHat(time + 0.006, 0.022, 0.055, 2900);
    }
    if (s % 2 === 0) {
      this.playSoftHat(time + (s % 4 === 2 ? 0.012 : 0), s % 4 === 2 ? 0.022 : 0.011, 0.032, 5400);
    }
    if (Math.random() < 0.18) {
      this.playSoftHat(time + Math.random() * stepDur * 0.6, 0.006, 0.012, 8200);
    }
  }

  /**
   * Station 2: Smooth Jazz Parking (94.7 FM, 96 BPM)
   * Swung upright walking bass, brushed ride cymbal, lush ii-V-I vibraphone/Rhodes & mellow sax lead
   */
  private scheduleSmoothJazzStep(step: number, time: number, stepDur: number): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    // Gentle jazz swing offset on offbeat 8ths
    const swing = s % 4 === 2 ? stepDur * 0.24 : 0;
    const t = time + swing;

    const chords = [
      [62, 65, 69, 72, 76], // Dm9
      [62, 65, 67, 71, 76], // G13
      [60, 64, 67, 71, 74], // Cmaj9
      [57, 61, 64, 67, 73], // A13
    ];
    const walkingBass: number[][] = [
      [38, 41, 45, 43], // D2 F2 A2 G2
      [43, 47, 45, 42], // G2 B2 A2 F#2
      [36, 40, 43, 45], // C2 E2 G2 A2
      [45, 43, 41, 40], // A2 G2 F2 E2
    ];
    const saxLead: number[][] = [
      [76, 0, 0, 0, 74, 0, 72, 0, 69, 0, 0, 0, 72, 0, 74, 0],
      [76, 0, 79, 0, 77, 0, 74, 0, 71, 0, 0, 0, 0, 0, 74, 0],
      [76, 0, 0, 0, 72, 0, 74, 0, 76, 0, 79, 0, 81, 0, 79, 0],
      [76, 0, 73, 0, 74, 0, 76, 0, 73, 0, 0, 0, 69, 0, 0, 0],
    ];

    // Upright walking bass on every quarter note (steps 0, 4, 8, 12)
    if (s % 4 === 0) {
      const bNote = walkingBass[bar][s >> 2];
      this.playSynthVoice(time, bNote, stepDur * 3.6, 'triangle', 0.155, 0.014, 0, 410);
      this.playSynthVoice(time, bNote + 12, stepDur * 1.4, 'sine', 0.032, 0.008, 0, 650);
    }

    // Comping vibraphone / electric piano jazz voicings
    if (s === 0 || s === 6 || s === 12) {
      const chord = chords[bar];
      const dur = s === 6 ? stepDur * 3.4 : stepDur * 4.8;
      for (let i = 0; i < chord.length; i++) {
        this.playSynthVoice(t + i * 0.01, chord[i], dur, 'sine', 0.036, 0.018, (i - 2) * 2.5, 2100);
      }
    }

    // Mellow velvet sax/flute lead
    const lead = saxLead[bar][s];
    if (lead > 0) {
      this.playSynthVoice(t, lead, stepDur * 2.9, 'triangle', 0.044, 0.035, 2, 1650);
      this.playSynthVoice(t, lead, stepDur * 2.6, 'sine', 0.026, 0.04, -2);
    }

    // Brushed jazz ride cymbal pattern (ding-ding-a-ding) & soft feather kick
    if (s === 0 || s === 8) this.playSoftKick(time, 0.095, 92);
    if (s === 4 || s === 12) this.playSoftRim(time, 0.034);
    if (s === 0 || s === 4 || s === 6 || s === 8 || s === 12 || s === 14) {
      const accent = s === 4 || s === 12 ? 0.032 : 0.018;
      this.playSoftHat(t, accent, 0.062, 6600);
    }
  }

  /**
   * Station 3: Synthwave Valet (107.3 FM, 108 BPM)
   * Driving 16th-note analog bass, shimmering detuned midnight pads, glassy neon arps & retro drums
   */
  private scheduleSynthwaveValetStep(step: number, time: number, stepDur: number): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;

    const bassProg = [41, 39, 37, 36]; // F2, Eb2, Db2, C2
    const padChords = [
      [53, 56, 60, 63], // Fm7
      [51, 55, 58, 63], // Eb6
      [49, 53, 56, 60], // Dbmaj7
      [48, 52, 55, 58], // C7
    ];
    const arpOffsets = [0, 12, 7, 12, 3, 12, 7, 10];

    // Rolling 8th/16th-note analog synthwave bassline
    if (s % 2 === 0) {
      const root = bassProg[bar] + (s === 14 ? 2 : 0);
      this.playSynthVoice(time, root, stepDur * 1.75, 'sawtooth', 0.088, 0.008, 0, 560);
      this.playSynthVoice(time, root - 12, stepDur * 1.7, 'sine', 0.075, 0.008);
    }

    // Shimmering detuned midnight pad on bar start
    if (s === 0) {
      const chord = padChords[bar];
      for (const note of chord) {
        this.playSynthVoice(time, note, stepDur * 15.2, 'sawtooth', 0.025, 0.22, -7, 1180);
        this.playSynthVoice(time, note, stepDur * 15.2, 'sawtooth', 0.025, 0.22, 7, 1180);
      }
    }

    // Glassy neon arpeggio pulse
    if (s % 2 === 1) {
      const note = bassProg[bar] + 24 + arpOffsets[(s >> 1) % arpOffsets.length];
      this.playSynthVoice(time, note, stepDur * 1.4, 'triangle', 0.038, 0.008, 0, 2400);
    }

    // Retro synthwave drums
    if (s === 0 || s === 8) this.playSoftKick(time, 0.175, 138);
    if (s === 4 || s === 12) {
      this.playSoftRim(time, 0.068);
      this.playSoftHat(time, 0.042, 0.09, 3400);
    }
    if (s % 4 === 2) this.playSoftHat(time, 0.024, 0.04, 7500);
  }

  /**
   * Starts subtle underground garage ambience:
   * - Filtered brownian ventilation air hum with slow LFO breathing
   * - Soft 58Hz/116Hz fluorescent & exhaust fan hum
   * - Periodic distant muffled engine rumbles passing through lower concrete decks
   * - Faint concrete chamber echoes & occasional distant ventilation swells
   */
  private startGarageAmbience(): void {
    if (this.ambienceStarted) return;
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    this.ambienceStarted = true;

    const ambGain = ctx.createGain();
    ambGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    ambGain.gain.exponentialRampToValueAtTime(0.15, ctx.currentTime + 1.8);
    ambGain.connect(this.masterGain);
    this.ambienceGain = ambGain;

    // 1. Looping brownian ventilation noise buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, length, sampleRate);
    const data = noiseBuf.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 2.8;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const ventFilter = ctx.createBiquadFilter();
    ventFilter.type = 'bandpass';
    ventFilter.frequency.value = 145;
    ventFilter.Q.value = 0.85;

    // Slow breathing LFO on ventilation filter cutoff
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.14;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 34;
    lfo.connect(lfoDepth);
    lfoDepth.connect(ventFilter.frequency);
    lfo.start();

    const ventGain = ctx.createGain();
    ventGain.gain.value = 0.34;
    noiseSrc.connect(ventFilter);
    ventFilter.connect(ventGain);
    ventGain.connect(ambGain);
    noiseSrc.start();

    // 2. Subtle underground turbine / HVAC low hum (58Hz + 116Hz)
    const hum1 = ctx.createOscillator();
    hum1.type = 'sine';
    hum1.frequency.value = 58;
    const hum2 = ctx.createOscillator();
    hum2.type = 'triangle';
    hum2.frequency.value = 116;

    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 155;

    const humGain = ctx.createGain();
    humGain.gain.value = 0.11;

    hum1.connect(humFilter);
    hum2.connect(humFilter);
    humFilter.connect(humGain);
    humGain.connect(ambGain);
    hum1.start();
    hum2.start();

    // 3. Soft periodic distant concrete echoes, muffled engine rumbles & ventilation swells
    this.scheduleDistantEcho();
    this.scheduleDistantEngineRumble();
    this.scheduleVentilationSwell();
  }

  private scheduleDistantEcho(): void {
    if (this.echoTimer !== null || this.systemPaused) return;
    this.echoTimer = window.setTimeout(() => {
      this.echoTimer = null;
      if (!this.muted && this.ctx && this.ambienceGain && this.ctx.state === 'running') {
        this.playSoftGarageEcho();
      }
      this.scheduleDistantEcho();
    }, 5200 + Math.random() * 6200);
  }

  private playSoftGarageEcho(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienceGain) return;
    const now = ctx.currentTime;

    // Alternate between hollow concrete chamber ping and distant muffled bay door/drip echo
    const isThump = Math.random() < 0.38;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    const delay = ctx.createDelay(0.75);
    const fb = ctx.createGain();

    const baseFreq = isThump ? 95 + Math.random() * 45 : 210 + Math.random() * 150;
    osc.type = isThump ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * (isThump ? 0.58 : 0.76), now + 0.34);

    bp.type = 'bandpass';
    bp.frequency.value = isThump ? 140 : baseFreq * 1.15;
    bp.Q.value = isThump ? 2.2 : 3.8;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(isThump ? 0.085 : 0.055, now + 0.035);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

    delay.delayTime.value = isThump ? 0.31 : 0.24;
    fb.gain.value = 0.42;

    osc.connect(bp);
    bp.connect(env);
    env.connect(this.ambienceGain);
    env.connect(delay);
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(this.ambienceGain);

    osc.start(now);
    osc.stop(now + 0.45);
  }

  private scheduleDistantEngineRumble(): void {
    if (this.distantEngineTimer !== null || this.systemPaused) return;
    this.distantEngineTimer = window.setTimeout(() => {
      this.distantEngineTimer = null;
      if (!this.muted && this.ctx && this.ambienceGain && this.ctx.state === 'running') {
        this.playDistantEngineRumble();
      }
      this.scheduleDistantEngineRumble();
    }, 7500 + Math.random() * 7500);
  }

  /**
   * Subtle muffled distant car engine idling/cruising on a lower concrete deck.
   */
  private playDistantEngineRumble(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienceGain) return;
    const now = ctx.currentTime;
    const dur = 2.6 + Math.random() * 1.8;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();
    const delay = ctx.createDelay(0.5);
    const delayGain = ctx.createGain();

    const startHz = 44 + Math.random() * 18;
    const peakHz = startHz * (1.28 + Math.random() * 0.25);

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(startHz, now);
    osc1.frequency.linearRampToValueAtTime(peakHz, now + dur * 0.48);
    osc1.frequency.exponentialRampToValueAtTime(startHz * 0.88, now + dur);

    osc2.frequency.setValueAtTime(startHz * 0.5, now);
    osc2.frequency.linearRampToValueAtTime(peakHz * 0.5, now + dur * 0.48);
    osc2.frequency.exponentialRampToValueAtTime(startHz * 0.44, now + dur);

    // Heavily muffled concrete lowpass so it sits far in the background
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(115, now);
    lp.frequency.linearRampToValueAtTime(185, now + dur * 0.48);
    lp.frequency.exponentialRampToValueAtTime(95, now + dur);
    lp.Q.value = 1.6;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.095, now + dur * 0.42);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    delay.delayTime.value = 0.19;
    delayGain.gain.value = 0.32;

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(env);

    // Optional subtle stereo pan sweep across the lower garage level
    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      const dir = Math.random() < 0.5 ? 1 : -1;
      panner.pan.setValueAtTime(-0.55 * dir, now);
      panner.pan.linearRampToValueAtTime(0.55 * dir, now + dur);
      env.connect(panner);
      panner.connect(this.ambienceGain);
      panner.connect(delay);
    } else {
      env.connect(this.ambienceGain);
      env.connect(delay);
    }
    delay.connect(delayGain);
    delayGain.connect(this.ambienceGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.08);
    osc2.stop(now + dur + 0.08);
  }

  private scheduleVentilationSwell(): void {
    if (this.ventSwellTimer !== null || this.systemPaused) return;
    this.ventSwellTimer = window.setTimeout(() => {
      this.ventSwellTimer = null;
      if (!this.muted && this.ctx && this.ambienceGain && this.ctx.state === 'running') {
        this.playVentilationSwell();
      }
      this.scheduleVentilationSwell();
    }, 10500 + Math.random() * 8500);
  }

  /**
   * Subtle distant HVAC air-handler swell & metallic duct hum texture.
   */
  private playVentilationSwell(): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambienceGain) return;
    const now = ctx.currentTime;
    const dur = 3.2 + Math.random() * 2.0;

    const src = ctx.createBufferSource();
    src.buffer = this.getWhiteNoiseBuffer(ctx);
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const centerHz = 240 + Math.random() * 140;
    bp.frequency.setValueAtTime(centerHz * 0.8, now);
    bp.frequency.linearRampToValueAtTime(centerHz * 1.15, now + dur * 0.5);
    bp.frequency.linearRampToValueAtTime(centerHz * 0.75, now + dur);
    bp.Q.value = 3.2;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.055, now + dur * 0.45);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.ambienceGain);

    src.start(now, Math.random() * 0.6, dur + 0.1);
  }

  private ensureEngineSynth(): void {
    if (this.engineGain) return;
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;

    const oscMain = ctx.createOscillator();
    const oscSub = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    oscMain.type = 'sawtooth';
    oscSub.type = 'triangle';
    oscMain.frequency.value = 68;
    oscSub.frequency.value = 34;

    filter.type = 'lowpass';
    filter.frequency.value = 210;
    filter.Q.value = 2.6;

    gain.gain.value = 0.0001;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;

    oscMain.connect(filter);
    oscSub.connect(subGain);
    subGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    oscMain.start();
    oscSub.start();

    this.engineOscMain = oscMain;
    this.engineOscSub = oscSub;
    this.engineFilter = filter;
    this.engineGain = gain;
  }

  /**
   * Starts a warm toy-car engine purr when a vehicle is selected/grabbed.
   */
  public startEnginePurr(modelType: VehicleModelType, isHero: boolean): void {
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    this.ensureEngineSynth();
    if (!this.ctx || !this.engineGain || !this.engineOscMain || !this.engineOscSub || !this.engineFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    this.engineBaseFreq = isHero ? 82 : modelType === 'truck' ? 52 : 70;
    this.engineIsHeavy = modelType === 'truck';
    this.engineActive = true;

    this.engineOscMain.frequency.cancelScheduledValues(now);
    this.engineOscSub.frequency.cancelScheduledValues(now);
    this.engineFilter.frequency.cancelScheduledValues(now);
    this.engineGain.gain.cancelScheduledValues(now);

    this.engineOscMain.frequency.setTargetAtTime(this.engineBaseFreq, now, 0.04);
    this.engineOscSub.frequency.setTargetAtTime(this.engineBaseFreq * 0.5, now, 0.04);
    this.engineFilter.frequency.setTargetAtTime(isHero ? 320 : 220, now, 0.05);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0.0001 : isHero ? 0.12 : 0.09, now, 0.05);

    // Subtle mechanical ignition click
    if (!this.muted) {
      this.playMechanicalLatch(isHero ? 520 : 420);
    }
  }

  /**
   * Modulates engine purr pitch and realistic tire screech smoothly as the car slides.
   */
  public updateEnginePurr(speedNorm: number): void {
    if (!this.engineActive || !this.ctx || !this.engineOscMain || !this.engineOscSub || !this.engineFilter) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, speedNorm));
    const now = this.ctx.currentTime;
    const freq = this.engineBaseFreq * (1 + clamped * 0.85);
    const cutoff = 230 + clamped * 520;
    this.engineOscMain.frequency.setTargetAtTime(freq, now, 0.035);
    this.engineOscSub.frequency.setTargetAtTime(freq * 0.5, now, 0.035);
    this.engineFilter.frequency.setTargetAtTime(cutoff, now, 0.04);

    this.updateTireScreech(clamped, this.engineIsHeavy);
  }

  /**
   * Smoothly ramps down the toy-car motor hum and tire screech on release.
   */
  public stopEnginePurr(): void {
    this.stopTireScreech();
    if (!this.engineActive) return;
    this.engineActive = false;
    if (!this.ctx || !this.engineGain) return;
    const now = this.ctx.currentTime;
    this.engineGain.gain.cancelScheduledValues(now);
    this.engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
  }

  private getWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whiteNoiseBuf && this.whiteNoiseBuf.sampleRate === ctx.sampleRate) {
      return this.whiteNoiseBuf;
    }
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuf = buf;
    return buf;
  }

  /**
   * Lazily initializes a continuous rubber-on-epoxy-floor tire screech synthesizer:
   * - Two narrow, high-Q bandpass-filtered noise channels modeling resonant rubber stick-slip squeal
   * - Subtle fast LFO flutter (28 Hz) modulating the primary resonant frequency
   * - Wide high-frequency tire scrub hiss layer
   */
  private ensureTireScreechSynth(): void {
    if (this.screechGain) return;
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;

    const noiseBuf = this.getWhiteNoiseBuffer(ctx);
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.value = 1480;
    bp1.Q.value = 14.0;

    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.frequency.value = 2280;
    bp2.Q.value = 16.0;

    // Subtle stick-slip flutter LFO on primary tire squeal resonance
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 29;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 55;
    lfo.connect(lfoDepth);
    lfoDepth.connect(bp1.frequency);
    lfo.start();

    // High-frequency epoxy scrub hiss
    const hissFilter = ctx.createBiquadFilter();
    hissFilter.type = 'bandpass';
    hissFilter.frequency.value = 3400;
    hissFilter.Q.value = 2.0;

    const hissGain = ctx.createGain();
    hissGain.gain.value = 0.0001;

    // Gentle soft-clip waveshaper for realistic rubber bite harmonics
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 255 - 1;
      curve[i] = Math.tanh(x * 2.2);
    }
    shaper.curve = curve;

    const gain = ctx.createGain();
    gain.gain.value = 0.0001;

    const bp2Gain = ctx.createGain();
    bp2Gain.gain.value = 0.55;

    noiseSrc.connect(bp1);
    noiseSrc.connect(bp2);
    noiseSrc.connect(hissFilter);

    bp1.connect(shaper);
    bp2.connect(bp2Gain);
    bp2Gain.connect(shaper);
    shaper.connect(gain);

    hissFilter.connect(hissGain);
    hissGain.connect(this.masterGain);
    gain.connect(this.masterGain);

    noiseSrc.start();

    this.screechBp1 = bp1;
    this.screechBp2 = bp2;
    this.screechHissGain = hissGain;
    this.screechLfo = lfo;
    this.screechGain = gain;
  }

  /**
   * Modulates continuous rubber-on-epoxy tire screech while sliding a car.
   */
  public updateTireScreech(speedNorm: number, isHeavy = false): void {
    if (this.muted) {
      this.stopTireScreech();
      return;
    }
    const clamped = Math.max(0, Math.min(1, speedNorm));
    if (clamped < 0.14) {
      if (this.screechActive) {
        this.stopTireScreech();
      }
      return;
    }

    this.ensureTireScreechSynth();
    if (!this.ctx || !this.screechGain || !this.screechBp1 || !this.screechBp2 || !this.screechHissGain) {
      return;
    }

    this.screechActive = true;
    const now = this.ctx.currentTime;
    const intensity = Math.pow((clamped - 0.14) / 0.86, 1.15);
    const baseF1 = isHeavy ? 1020 : 1480;
    const baseF2 = isHeavy ? 1680 : 2280;

    this.screechBp1.frequency.setTargetAtTime(baseF1 + intensity * 340, now, 0.03);
    this.screechBp2.frequency.setTargetAtTime(baseF2 + intensity * 460, now, 0.03);
    if (this.screechLfo) {
      this.screechLfo.frequency.setTargetAtTime(24 + intensity * 18, now, 0.04);
    }
    this.screechGain.gain.setTargetAtTime(0.015 + intensity * 0.135, now, 0.025);
    this.screechHissGain.gain.setTargetAtTime(0.008 + intensity * 0.045, now, 0.03);
  }

  public stopTireScreech(): void {
    if (!this.screechActive) return;
    this.screechActive = false;
    if (!this.ctx || !this.screechGain || !this.screechHissGain) return;
    const now = this.ctx.currentTime;
    this.screechGain.gain.cancelScheduledValues(now);
    this.screechGain.gain.setTargetAtTime(0.0001, now, 0.035);
    this.screechHissGain.gain.cancelScheduledValues(now);
    this.screechHissGain.gain.setTargetAtTime(0.0001, now, 0.035);
  }

  /**
   * Short realistic rubber-on-epoxy tire chirp when sliding a vehicle into place.
   */
  public playTireSlideChirp(steps = 1, isHeavy = false): void {
    if (this.muted) return;
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const dur = Math.min(0.22, 0.095 + Math.abs(steps) * 0.026);
    const src = ctx.createBufferSource();
    src.buffer = this.getWhiteNoiseBuffer(ctx);
    const offset = Math.random() * 0.9;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const startF = (isHeavy ? 1080 : 1580) + (Math.random() - 0.5) * 140;
    bp.frequency.setValueAtTime(startF, now);
    bp.frequency.exponentialRampToValueAtTime(startF * 1.18, now + dur * 0.35);
    bp.frequency.exponentialRampToValueAtTime(startF * 0.84, now + dur);
    bp.Q.value = 12.5;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.085, now + 0.018);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(env);
    env.connect(this.masterGain);

    src.start(now, offset, dur + 0.02);
  }

  /**
   * Crisp tire-brake lock chirp + solid bumper/wall thud when stopping against an obstacle or garage curb.
   */
  public playObstacleBump(isWall = false): void {
    if (this.muted) return;
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;

    const nowMs = performance.now();
    if (nowMs - this.lastBumpTime < 150) return;
    this.lastBumpTime = nowMs;

    const now = ctx.currentTime;

    // 1. Low-end bumper/chassis thud
    const thudOsc = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(isWall ? 135 : 165, now);
    thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    thudGain.gain.setValueAtTime(0.0001, now);
    thudGain.gain.linearRampToValueAtTime(isWall ? 0.24 : 0.19, now + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    thudOsc.connect(thudGain);
    thudGain.connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.14);

    // 2. Muffled contact knock noise burst
    const knockSrc = ctx.createBufferSource();
    knockSrc.buffer = this.getWhiteNoiseBuffer(ctx);
    const knockFilter = ctx.createBiquadFilter();
    knockFilter.type = 'lowpass';
    knockFilter.frequency.setValueAtTime(isWall ? 340 : 460, now);
    const knockGain = ctx.createGain();
    knockGain.gain.setValueAtTime(0.16, now);
    knockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);
    knockSrc.connect(knockFilter);
    knockFilter.connect(knockGain);
    knockGain.connect(this.masterGain);
    knockSrc.start(now, Math.random() * 0.5, 0.075);

    // 3. Crisp short tire brake-bite squeak on epoxy floor
    const chirpSrc = ctx.createBufferSource();
    chirpSrc.buffer = this.getWhiteNoiseBuffer(ctx);
    const chirpBp = ctx.createBiquadFilter();
    chirpBp.type = 'bandpass';
    chirpBp.frequency.setValueAtTime(1820, now);
    chirpBp.frequency.exponentialRampToValueAtTime(1320, now + 0.075);
    chirpBp.Q.value = 13.0;
    const chirpGain = ctx.createGain();
    chirpGain.gain.setValueAtTime(0.0001, now);
    chirpGain.gain.linearRampToValueAtTime(0.11, now + 0.01);
    chirpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
    chirpSrc.connect(chirpBp);
    chirpBp.connect(chirpGain);
    chirpGain.connect(this.masterGain);
    chirpSrc.start(now, Math.random() * 0.5, 0.095);
  }

  /**
   * Resonant sci-fi gravity shift whoosh when the 3D garage rotates 90 degrees (or stabilizes).
   */
  public playGravityShift(stabilizing = false): void {
    if (this.muted) return;
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    if (stabilizing) {
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(72, now + 0.42);
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.42);
    } else {
      osc.frequency.setValueAtTime(74, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(128, now + 0.56);
      filter.frequency.setValueAtTime(260, now);
      filter.frequency.exponentialRampToValueAtTime(1350, now + 0.32);
      filter.frequency.exponentialRampToValueAtTime(420, now + 0.56);
    }
    filter.type = 'bandpass';
    filter.Q.value = 2.8;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (stabilizing ? 0.45 : 0.58));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.62);
  }

  /**
   * Bright ascending harmonic chime when an Achievement Badge is unlocked.
   */
  public playBadgeUnlock(): void {
    if (this.muted) return;
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];

    notes.forEach((freq, idx) => {
      const t = now + idx * 0.065;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  private playMechanicalLatch(freq: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, now + 0.045);
    env.gain.setValueAtTime(0.08, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  /**
   * Celebratory sporty engine rev + cheerful double-honk chime on level clear.
   */
  public playVictoryCelebration(): void {
    if (this.muted) return;
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // Sporty rev up
    const revOsc = ctx.createOscillator();
    const revFilter = ctx.createBiquadFilter();
    const revGain = ctx.createGain();
    revOsc.type = 'sawtooth';
    revOsc.frequency.setValueAtTime(86, now);
    revOsc.frequency.exponentialRampToValueAtTime(220, now + 0.45);
    revOsc.frequency.exponentialRampToValueAtTime(160, now + 0.85);
    revFilter.type = 'lowpass';
    revFilter.frequency.setValueAtTime(340, now);
    revFilter.frequency.exponentialRampToValueAtTime(1200, now + 0.45);
    revGain.gain.setValueAtTime(0.001, now);
    revGain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    revGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
    revOsc.connect(revFilter);
    revFilter.connect(revGain);
    revGain.connect(this.masterGain);
    revOsc.start(now);
    revOsc.stop(now + 0.9);

    // Cheerful toy-car double-chirp horn (two quick harmonic bursts)
    for (const offset of [0.12, 0.28]) {
      for (const freq of [523.25, 659.25]) {
        const horn = ctx.createOscillator();
        const hGain = ctx.createGain();
        horn.type = 'triangle';
        horn.frequency.setValueAtTime(freq, now + offset);
        hGain.gain.setValueAtTime(0.0001, now + offset);
        hGain.gain.linearRampToValueAtTime(0.065, now + offset + 0.015);
        hGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.11);
        horn.connect(hGain);
        hGain.connect(this.masterGain);
        horn.start(now + offset);
        horn.stop(now + offset + 0.12);
      }
    }
  }

  /**
   * Wet, slippery hydroplane / squelch-whoosh when a vehicle slides across an Oil Slick tile.
   */
  public playOilSkid(): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlockAndStartBgm();
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Wet hydroplane spray whoosh (bandpass-filtered noise with LFO liquid flutter)
    const spraySrc = ctx.createBufferSource();
    spraySrc.buffer = this.getWhiteNoiseBuffer(ctx);
    const sprayBp = ctx.createBiquadFilter();
    sprayBp.type = 'bandpass';
    sprayBp.frequency.setValueAtTime(1750, now);
    sprayBp.frequency.exponentialRampToValueAtTime(620, now + 0.18);
    sprayBp.frequency.exponentialRampToValueAtTime(980, now + 0.27);
    sprayBp.frequency.exponentialRampToValueAtTime(380, now + 0.42);
    sprayBp.Q.value = 3.6;

    const flutter = ctx.createOscillator();
    flutter.type = 'sine';
    flutter.frequency.value = 24;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 140;
    flutter.connect(flutterDepth);
    flutterDepth.connect(sprayBp.frequency);

    const sprayGain = ctx.createGain();
    sprayGain.gain.setValueAtTime(0.0001, now);
    sprayGain.gain.linearRampToValueAtTime(0.24, now + 0.035);
    sprayGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.43);

    spraySrc.connect(sprayBp);
    sprayBp.connect(sprayGain);
    sprayGain.connect(this.masterGain);
    spraySrc.start(now, Math.random() * 0.5, 0.45);
    flutter.start(now);
    flutter.stop(now + 0.45);

    // 2. Slippery rubber-on-oil squelch formant glissando
    const squelchOsc = ctx.createOscillator();
    const squelchFilter = ctx.createBiquadFilter();
    const squelchGain = ctx.createGain();
    squelchOsc.type = 'triangle';
    squelchOsc.frequency.setValueAtTime(510, now);
    squelchOsc.frequency.exponentialRampToValueAtTime(195, now + 0.16);
    squelchOsc.frequency.exponentialRampToValueAtTime(330, now + 0.26);
    squelchOsc.frequency.exponentialRampToValueAtTime(135, now + 0.38);

    squelchFilter.type = 'bandpass';
    squelchFilter.frequency.setValueAtTime(920, now);
    squelchFilter.frequency.exponentialRampToValueAtTime(340, now + 0.38);
    squelchFilter.Q.value = 4.8;

    squelchGain.gain.setValueAtTime(0.0001, now);
    squelchGain.gain.linearRampToValueAtTime(0.14, now + 0.025);
    squelchGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.39);

    squelchOsc.connect(squelchFilter);
    squelchFilter.connect(squelchGain);
    squelchGain.connect(this.masterGain);
    squelchOsc.start(now);
    squelchOsc.stop(now + 0.4);

    // 3. Wet splash bubble pops
    for (const [offset, freq] of [
      [0.045, 960],
      [0.135, 1280],
    ] as const) {
      const popSrc = ctx.createBufferSource();
      popSrc.buffer = this.getWhiteNoiseBuffer(ctx);
      const popBp = ctx.createBiquadFilter();
      popBp.type = 'bandpass';
      popBp.frequency.setValueAtTime(freq, now + offset);
      popBp.frequency.exponentialRampToValueAtTime(freq * 1.45, now + offset + 0.055);
      popBp.Q.value = 8.0;
      const popGain = ctx.createGain();
      popGain.gain.setValueAtTime(0.0001, now + offset);
      popGain.gain.linearRampToValueAtTime(0.11, now + offset + 0.01);
      popGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.065);
      popSrc.connect(popBp);
      popBp.connect(popGain);
      popGain.connect(this.masterGain);
      popSrc.start(now + offset, Math.random() * 0.5, 0.075);
    }
  }

  /**
   * Metallic clang + electronic lock-latch denial buzzer when bumping into a Locked Security Gate.
   */
  public playSecurityGateBump(): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlockAndStartBgm();
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;

    const nowMs = performance.now();
    if (nowMs - this.lastGateBumpTime < 180) return;
    this.lastGateBumpTime = nowMs;

    const now = ctx.currentTime;

    // 1. Metallic steel barrier clang (inharmonic ring partials)
    const partials: Array<[number, number, number]> = [
      [415, 0.14, 0.28],
      [928, 0.11, 0.24],
      [1510, 0.085, 0.20],
      [2340, 0.055, 0.15],
    ];
    for (const [freq, amp, dur] of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + dur);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    // 2. Crisp steel-on-steel impact transient
    const hitSrc = ctx.createBufferSource();
    hitSrc.buffer = this.getWhiteNoiseBuffer(ctx);
    const hitHp = ctx.createBiquadFilter();
    hitHp.type = 'highpass';
    hitHp.frequency.value = 1900;
    const hitGain = ctx.createGain();
    hitGain.gain.setValueAtTime(0.18, now);
    hitGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    hitSrc.connect(hitHp);
    hitHp.connect(hitGain);
    hitGain.connect(this.masterGain);
    hitSrc.start(now, Math.random() * 0.5, 0.055);

    // 3. Electronic security lock-latch double-pulse buzzer ("bzz-bzz")
    for (const pulseOffset of [0.025, 0.135]) {
      const t = now + pulseOffset;
      const buzzFilter = ctx.createBiquadFilter();
      buzzFilter.type = 'bandpass';
      buzzFilter.frequency.value = 920;
      buzzFilter.Q.value = 2.2;

      const buzzGain = ctx.createGain();
      buzzGain.gain.setValueAtTime(0.0001, t);
      buzzGain.gain.linearRampToValueAtTime(0.11, t + 0.008);
      buzzGain.gain.setValueAtTime(0.10, t + 0.068);
      buzzGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.088);

      buzzFilter.connect(buzzGain);
      buzzGain.connect(this.masterGain);

      for (const [type, freq] of [
        ['sawtooth', 138],
        ['square', 207],
      ] as const) {
        const bOsc = ctx.createOscillator();
        bOsc.type = type;
        bOsc.frequency.setValueAtTime(freq, t);
        bOsc.connect(buzzFilter);
        bOsc.start(t);
        bOsc.stop(t + 0.095);
      }
    }
  }

  /**
   * Pneumatic servo latch sound when a Locked Security Gate opens or closes.
   */
  public playGateToggle(opened: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    if (opened) {
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.14);
    } else {
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.14);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Crisp DSLR mechanical shutter click + soft mirror return for Photo Mode snapshots.
   */
  public playCameraShutter(): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlockAndStartBgm();
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    for (const [offset, freq, dur, vol] of [
      [0, 3200, 0.032, 0.22],
      [0.055, 2200, 0.038, 0.16],
    ] as const) {
      const src = ctx.createBufferSource();
      src.buffer = this.getWhiteNoiseBuffer(ctx);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = freq;
      bp.Q.value = 1.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + offset);
      g.gain.linearRampToValueAtTime(vol, now + offset + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      src.start(now + offset, Math.random() * 0.4, dur + 0.01);
    }
  }

  /**
   * Pleasant pitched chime when rating a Community Hub level (1-5 stars).
   */
  public playStarRate(stars: number): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlockAndStartBgm();
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0];
    const freq = notes[Math.max(0, Math.min(4, stars - 1))];
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /**
   * Hollow plastic clatter & tumbling bounce sequence when knocking over Hazard Cones.
   */
  public playConeKnock(): void {
    if (this.muted) return;
    if (!this.unlocked) this.unlockAndStartBgm();
    const ctx = this.ensureWebAudio();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;

    // 1. Initial hollow PVC thwack (filtered noise burst + dual hollow-tube formant)
    const thwackSrc = ctx.createBufferSource();
    thwackSrc.buffer = this.getWhiteNoiseBuffer(ctx);
    const thwackBp = ctx.createBiquadFilter();
    thwackBp.type = 'bandpass';
    thwackBp.frequency.setValueAtTime(860, now);
    thwackBp.Q.value = 3.8;
    const thwackGain = ctx.createGain();
    thwackGain.gain.setValueAtTime(0.22, now);
    thwackGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
    thwackSrc.connect(thwackBp);
    thwackBp.connect(thwackGain);
    thwackGain.connect(this.masterGain);
    thwackSrc.start(now, Math.random() * 0.5, 0.055);

    // 2. Decaying hollow plastic tumble-clatter bounces on concrete
    const bounces: Array<[number, number, number, number]> = [
      [0.0, 520, 0.17, 0.085],
      [0.068, 460, 0.12, 0.072],
      [0.138, 560, 0.085, 0.062],
      [0.198, 640, 0.055, 0.052],
      [0.246, 710, 0.032, 0.042],
    ];
    for (const [offset, baseFreq, amp, dur] of bounces) {
      const t = now + offset;
      // Primary hollow body tone
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(baseFreq, t);
      osc1.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, t + dur);

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(baseFreq * 1.68, t);
      osc2.frequency.exponentialRampToValueAtTime(baseFreq * 0.92, t + dur);

      bp.type = 'bandpass';
      bp.frequency.value = baseFreq * 1.25;
      bp.Q.value = 3.2;

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(amp, t + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc1.connect(bp);
      osc2.connect(bp);
      bp.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(t);
      osc2.start(t);
      osc1.stop(t + dur + 0.015);
      osc2.stop(t + dur + 0.015);

      // Tiny crisp plastic tap on each floor bounce
      if (offset > 0) {
        const tapSrc = ctx.createBufferSource();
        tapSrc.buffer = this.getWhiteNoiseBuffer(ctx);
        const tapBp = ctx.createBiquadFilter();
        tapBp.type = 'bandpass';
        tapBp.frequency.value = baseFreq * 2.1;
        tapBp.Q.value = 5.0;
        const tapGain = ctx.createGain();
        tapGain.gain.setValueAtTime(amp * 0.65, t);
        tapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.026);
        tapSrc.connect(tapBp);
        tapBp.connect(tapGain);
        tapGain.connect(this.masterGain);
        tapSrc.start(t, Math.random() * 0.5, 0.032);
      }
    }
  }

  private syncAudioOutputs(): void {
    const effectiveMuted = this.muted;
    Howler.mute(effectiveMuted);
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(effectiveMuted ? 0 : 1, now, 0.02);
    }
    if (effectiveMuted) {
      this.stopEnginePurr();
      this.stopTireScreech();
    }
  }

  public setPlatformAudioEnabled(enabled: boolean): void {
    this.platformAudioEnabled = enabled;
    this.syncAudioOutputs();
    if (enabled && !this.systemPaused && !this.userMuted && this.unlocked) {
      if (Howler.ctx && Howler.ctx.state === 'suspended') {
        Howler.ctx.resume().catch(() => {});
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    }
  }

  public isPlatformAudioEnabled(): boolean {
    return this.platformAudioEnabled;
  }

  public setSystemPaused(paused: boolean): void {
    if (this.systemPaused === paused) return;
    this.systemPaused = paused;
    this.syncAudioOutputs();

    if (paused) {
      if (this.bgmSchedulerTimer !== null) {
        window.clearInterval(this.bgmSchedulerTimer);
        this.bgmSchedulerTimer = null;
      }
      if (this.echoTimer !== null) {
        window.clearTimeout(this.echoTimer);
        this.echoTimer = null;
      }
      if (this.distantEngineTimer !== null) {
        window.clearTimeout(this.distantEngineTimer);
        this.distantEngineTimer = null;
      }
      if (this.ventSwellTimer !== null) {
        window.clearTimeout(this.ventSwellTimer);
        this.ventSwellTimer = null;
      }
      if (this.bgm && this.bgm.playing()) {
        this.bgm.pause();
      }
      if (this.ctx && this.ctx.state === 'running' && typeof this.ctx.suspend === 'function') {
        this.ctx.suspend().catch(() => {});
      }
      if (Howler.ctx && Howler.ctx.state === 'running' && typeof Howler.ctx.suspend === 'function') {
        Howler.ctx.suspend().catch(() => {});
      }
      return;
    }

    if (this.unlocked) {
      if (!this.muted) {
        if (Howler.ctx && Howler.ctx.state === 'suspended') {
          Howler.ctx.resume().catch(() => {});
        }
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      }
      if (this.bgmGain && this.bgmSchedulerTimer === null) {
        this.bgmNextStepTime = (this.ctx?.currentTime ?? 0) + 0.08;
        this.bgmSchedulerTimer = window.setInterval(() => this.tickProceduralBgm(), 50);
      }
      if (this.ambienceStarted) {
        this.scheduleDistantEcho();
        this.scheduleDistantEngineRumble();
        this.scheduleVentilationSwell();
      }
    }
  }

  public unlockAndStartBgm(): void {
    if (this.systemPaused) return;
    if (this.unlocked) {
      if (!this.muted) {
        if (Howler.ctx && Howler.ctx.state === 'suspended') {
          Howler.ctx.resume().catch(() => {});
        }
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
      }
      return;
    }
    this.unlocked = true;
    this.preloadSfx();
    if (!this.muted && Howler.ctx && Howler.ctx.state === 'suspended') {
      Howler.ctx.resume().catch(() => {});
    }
    this.ensureWebAudio();
    this.applyActiveTrackPlayback();
    this.startGarageAmbience();
    this.syncAudioOutputs();
  }

  public play(name: SfxName, rate = 1.0): void {
    if (this.systemPaused) return;
    if (!this.unlocked) {
      this.unlockAndStartBgm();
    }
    if (this.muted) return;
    const sound = this.sfx[name];
    if (!sound) return;
    const id = sound.play();
    if (rate !== 1.0) {
      sound.rate(rate, id);
    }
  }

  public setMuted(muted: boolean): void {
    this.userMuted = muted;
    this.syncAudioOutputs();
  }

  public isMuted(): boolean {
    return this.userMuted || !this.platformAudioEnabled;
  }

  public isUserMuted(): boolean {
    return this.userMuted;
  }

  public toggleMute(): boolean {
    if (!this.platformAudioEnabled) {
      // Platform audio setting always takes precedence over in-game mute toggle
      this.syncAudioOutputs();
      return true;
    }
    this.setMuted(!this.userMuted);
    return this.userMuted;
  }
}
