<div align="center">

<h1>QUANTUM VALET GARAGE</h1>

<p><strong>A 64-Level 3D Gravity-Shifting Portal Parking Puzzle — Built for YouTube Playables &amp; the Open Web</strong></p>

<p>
  <a href="https://rahul08319kumar.github.io/Quantum-Valet-Garage/">
    <img src="https://img.shields.io/badge/PLAY%20LIVE-GitHub%20Pages-00c6ff?style=for-the-badge&logo=githubpages&logoColor=white" alt="Play Live on GitHub Pages" />
  </a>
  <img src="https://img.shields.io/badge/YouTube%20Playables-SDK%20v1-ff0033?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube Playables SDK v1" />
  <img src="https://img.shields.io/badge/Three.js-0.186.1-049ef4?style=for-the-badge&logo=threedotjs&logoColor=white" alt="Three.js 0.186.1" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178c6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Howler.js-Audio%20DSP-a855f7?style=for-the-badge" alt="Howler.js Audio" />
  <img src="https://img.shields.io/badge/Levels-64%20Decks-22c55e?style=for-the-badge" alt="64 Campaign Decks" />
</p>

<p>
  <em>Slide cars, trucks, and your red coupe through gravity-shifting quantum portals, tackle VIP Boss Garages, race holographic friend ghosts, build &amp; share custom 3D decks, and snap studio shots in Photo Mode.</em>
</p>

<p>
  <a href="https://rahul08319kumar.github.io/Quantum-Valet-Garage/">Live Demo</a> &bull;
  <a href="#-features">Features</a> &bull;
  <a href="#-campaign-tiers">64 Levels</a> &bull;
  <a href="#-controls">Controls</a> &bull;
  <a href="#-youtube-playables-sdk-v1">Playables SDK</a> &bull;
  <a href="#-project-architecture">Architecture</a> &bull;
  <a href="#-local-development">Local Setup</a>
</p>

<br />

<img src="docs/gameplay.png" alt="Quantum Valet Garage — Evening Neon Portal Gameplay" width="100%" />

</div>

---

## 🎮 Live Showcase

> **Play instantly in your browser:** [**rahul08319kumar.github.io/Quantum-Valet-Garage**](https://rahul08319kumar.github.io/Quantum-Valet-Garage/)

<p align="center">
  <img src="docs/preview.png" alt="Quantum Valet Garage — Title Screen Preview" width="88%" />
</p>

---

## ✨ Features

- **🌀 Gravity-Shifting Portal Physics** — Drive vehicles into paired Cyan and Amber quantum portals that warp cars across the deck, swap links every *N* moves, and smoothly rotate the entire 3D garage **90°** for two moves before stabilizing.
- **🚦 Tactical Garage Hazards** — Master one-way directional arrows, patrolling **Oil Slicks** (hydroplane slide-through), timed/pressure-plate **Security Gates**, and destructible/delayed **Hazard Cones**.
- **👑 Story-Driven Valet Career Campaign** — Deliver **12 VIP requests &amp; Boss Parking Garages** across 4 tiers (*Rookie Valet*, *Penthouse Specialist*, *Quantum Concierge*, *Master Boss Garages*) with move/time limits and exclusive cosmetic rewards.
- **🤝 Co-op 2P Timed Valet Mode** — Take alternating turns with a friend on one device against a shared countdown timer to rack up team high scores.
- **📅 Daily Seeded Challenge &amp; Leaderboard** — Every player gets the exact same 3 date-seeded parking puzzles each day, ranked ascending by total moves and fastest clear time.
- **🛠 3D Level Editor &amp; Community Hub** — Design custom puzzles with vehicles, portals, one-way lanes, oil slicks, gates, and cones; auto-verify solvability and optimal Par with the built-in **BFS Solver**; share compact `QVG1-...` codes or publish directly to the Community Hub.
- **👻 Holographic Ghost Race Mode** — Record your personal best run on every deck, export/import `QVG-GHOST-...` codes, and race a translucent hologram in real time.
- **🎨 Garage Paint Shop &amp; Custom 3D License Plates** — Spend earned stars or unlock VIP rewards for metallic clearcoat finishes, custom rims, racing decals, fleet-wide styling, and stamped front/rear 3D license plates (`US`, `JP`, `UK`, `EU`, `DE`, `FR`, `CA`, `QV`).
- **📷 Photo Mode Studio** — Free orbit camera with depth-of-field sliders, exposure control, filter presets, draggable stamp stickers, and PNG snapshot export.
- **📻 3-Station Valet Radio &amp; Dynamic Atmosphere** — Tune between **88.5 FM Lo-Fi Garage Beats**, **94.7 FM Smooth Jazz Parking**, and **107.3 FM Synthwave Valet**; switch between **Studio Day / Evening Neon Headlights** and **Drizzle / Mist / Clear** garage weather with procedural Web Audio ambience, engine purrs, tire chirps, and Howler.js SFX.
- **🏆 19 Achievement Badges** — Track mastery, campaign, game-mode, and creator trophies across Bronze, Silver, Gold, and Platinum tiers.
- **⏪ Step-by-Step Time Rewind** — Rewind moves effortlessly with full portal-swap, gravity-angle, cone, and turn restoration.
- **📦 Offline-Bundled &amp; CSP-Clean** — Local TTF fonts, GLB models, PBR textures, and audio assets bundled via `esbuild` — zero external CDN dependencies beyond the official YouTube Playables SDK script.

---

## 🗺 Campaign Tiers

**64 handcrafted puzzles** organized across 7 escalating chapters, plus custom and community decks:

| Decks | Tier | Chapter | Focus |
| :---: | :---: | :--- | :--- |
| `1–9` | **T1** | Valet Basics | Core sliding mechanics &amp; optimal clears |
| `10–18` | **T2** | Portal Pairs | Paired quantum warps &amp; 90° gravity shifts |
| `19–27` | **T3** | Twin Channels | Dual Cyan &amp; Amber portal routing |
| `28–36` | **T4** | One-Way Traffic | Directional floor arrows &amp; constrained lanes |
| `37–45` | **T5** | Phase Shift | Timed portal link swaps every *N* moves |
| `46–54` | **T6** | Quantum Master | Combined portals, phase swaps &amp; tight pars |
| `55–64` | **T7** | Bonus Pack | Advanced multi-hazard garage gauntlets |

---

## 🕹 Controls

| Action | Mouse / Touch | Keyboard |
| :--- | :--- | :--- |
| **Slide Vehicle** | Drag any car or truck along its axis | — |
| **Rewind Move** | Tap `↺ REWIND` | `Z` / `Backspace` |
| **Reset Deck** | Tap `RESET` | `R` |
| **Photo Mode Studio** | Tap `📷 PHOTO` | `P` |
| **Switch Radio Station** | Tap `📻` Radio Dial | `T` |
| **Day / Night Lighting** | Tap `☀ DAY` / `☾ NIGHT` | `N` |
| **Cycle Weather** | Tap `🌧 RAIN` / `🌫 MIST` / `☁ CLEAR` | `W` |
| **Mute / Unmute Audio** | Tap `SFX ON` / `SFX OFF` | `M` |
| **Close Modal / Exit Photo** | Tap `✕` | `Esc` |

---

## 📺 YouTube Playables SDK (v1)

Quantum Valet Garage integrates the official **YouTube Playables SDK** (`https://www.youtube.com/game_api/v1`), loaded in `index.html` strictly **before** any game code, with full CSP compliance and local no-op fallbacks when hosted outside YouTube (such as on GitHub Pages).

| SDK API | Tier | Implementation in Quantum Valet Garage |
| :--- | :---: | :--- |
| `ytgame.IN_PLAYABLES_ENV` | Required | Forks storage cleanly to cloud save in Playables (no `localStorage` writes) |
| `ytgame.SDK_VERSION` | Required | Read safely via `ytPlayables.getSdkVersion()` (never overrides `ytgame`) |
| `ytgame.SdkError` / `SdkErrorType` | Required | Typed error classification handling `API_UNAVAILABLE`, `INVALID_PARAMS`, `SIZE_LIMIT_EXCEEDED`, `UNKNOWN` |
| `ytgame.game.firstFrameReady()` | Required | Called right after the `#yt-loading-overlay` frame paints (before `gameReady()`) |
| `ytgame.game.gameReady()` | Required | Called only after assets, cloud save, and language finish loading and the title screen is interactive |
| `ytgame.system.isAudioEnabled()` | Required | Applied before boot; platform mute overrides the in-game toggle without losing user preference |
| `ytgame.system.onAudioEnabledChange()` | Required | Dynamically mutes/restores Howler.js, Web Audio DSP, radio, and engine SFX |
| `ytgame.system.onPause()` / `onResume()` | Required | Cancels `requestAnimationFrame`, suspends audio contexts/timers, locks input, and flushes cloud save |
| `ytgame.game.loadData()` / `saveData()` | Required | Awaits load before allowing saves; coalesced queue, UTF-16 `isWellFormed()`, soft-pruned under 3 MiB, zero locale stored |
| `ytgame.system.getLanguage()` | Recommended | BCP-47 localization (`en`, `es`, `pt`, `fr`, `de`, `ja`, `ko`, `zh`, `hi`) — never reads `navigator.language` |
| `ytgame.engagement.sendScore()` | Recommended | Reports total earned stars (integer, aligned with in-game score &amp; Paint Shop/Level Select totals) |
| `ytgame.engagement.openYTContent()` | Recommended | Fully wrapped for `VIDEO` &amp; `PLAYABLE` links (`YT_CONTENT_IDS` config ready for published IDs) |
| `ytgame.health.logError()` / `logWarning()` | Recommended | Rate-limited hooks for global errors, unhandled rejections, WebGL context loss, and SDK warnings |
| `ytgame.ads.requestInterstitialAd()` | Recommended | Cooldown-guarded natural breakpoints between levels and retries (with audio/sim pause guard) |
| `ytgame.ads.requestRewardedAd(id)` | Recommended | Static non-PII IDs: `quantum-valet-next-move-hint-v1`, `quantum-valet-overtime-30s-v1`, `quantum-valet-extra-moves-3-v1` |

```mermaid
flowchart LR
  A["index.html loads\nyoutube.com/game_api/v1"] --> B["Install Health, Audio\n& Pause/Resume Hooks"]
  B --> C["Paint Loading Overlay\nfirstFrameReady()"]
  C --> D["Parallel Load:\nloadData() + getLanguage() + GLBs"]
  D --> E["Hide Loading Overlay\ngameReady()"]
  E --> F["Gameplay Loop\n(Hints, Rewind, Pause/Resume)"]
  F --> G["Level Clear / Fail\nsaveData() + sendScore() + Ads"]
```

---

## 🗂 Project Architecture

```text
Quantum-Valet-Garage/
├── index.html                  # Root entry (loads YT Playables SDK before dist/bundle.js)
├── .nojekyll                   # Serves assets cleanly on GitHub Pages
├── dist/
│   └── bundle.js               # Minified ES module bundle built with esbuild
├── docs/
│   ├── preview.png             # Title screen screenshot
│   └── gameplay.png            # Evening neon portal gameplay screenshot
├── assets/
│   ├── audio/                  # BGM & sampled SFX (.mp3 / .wav)
│   ├── fonts/                  # Offline Chakra Petch Regular & Bold (.ttf)
│   ├── models/                 # GLB vehicles, portal ring & exit gate
│   └── textures/               # Asphalt & concrete PBR albedo/normal/roughness maps
├── scripts/                    # Offline asset & level generator scripts
├── src/
│   ├── ytgame.d.ts             # TypeScript declarations for YouTube Playables SDK v1
│   ├── ytPlayables.ts          # Safe SDK bridge, UTF-16 guard, size check & reward IDs
│   ├── i18n.ts                 # In-memory BCP-47 localization driven by getLanguage()
│   ├── main.ts                 # Game controller, lifecycle hooks, ads & score sync
│   ├── platform.ts             # Cloud save (Playables) / local fallback storage adapter
│   ├── audio.ts                # 3-station procedural radio, ambience & Howler.js manager
│   ├── scene3d.ts              # Three.js PBR renderer, bloom, hints, weather & cameras
│   ├── puzzleLogic.ts          # Deterministic slide physics & BFS optimal Par/Hint solver
│   ├── levels.ts               # 64 campaign decks across 7 chapters
│   ├── careerCampaign.ts       # 4-tier VIP Career Campaign & Boss Garages
│   ├── dailyGenerator.ts       # Date-seeded daily challenge generator
│   ├── communityHub.ts         # Starter puzzles, filtering & rating helpers
│   ├── paintShop.ts            # Metallic finishes, rims, decals & 3D license plates
│   ├── photoMode.ts            # DoF, filters & stamp stickers for Photo Studio
│   ├── achievements.ts         # 19 tiered achievement badges & trophy summary
│   ├── levelCodec.ts           # Compact QVG1-... level share code codec
│   ├── ghostCodec.ts           # Compact QVG-GHOST-... replay code codec
│   ├── particles.ts            # Warp sparks, tire smoke, confetti & exhaust effects
│   ├── pbrTextures.ts          # Procedural 2048×2048 epoxy-concrete PBR map generator
│   ├── atmosphere.ts           # Indoor rain, mist, flicker & headlight dust motes
│   ├── ui.ts                   # HUD, modals, editor dock, radio dial & overlays
│   └── types.ts                # Shared TypeScript interfaces & state snapshots
├── package.json
├── tsconfig.json
└── LICENSES.txt
```

---

## 💻 Local Development

```bash
# Install dependencies
npm install

# Type-check with TypeScript
npm run typecheck

# Rebuild the production bundle (dist/bundle.js)
npm run build

# Serve locally (ES modules require an HTTP server)
npx serve .
```

> **Note:** Outside YouTube, `https://www.youtube.com/game_api/v1` operates as a safe no-op (`IN_PLAYABLES_ENV === false`), so saves fall back to `localStorage` on GitHub Pages and localhost. To test full Playables sandbox integration, upload the game build to the [YouTube Playables Test Suite](https://developers.google.com/youtube/gaming/playables/test_suite).

---

<div align="center">

Built with **Three.js**, **TypeScript**, **Howler.js**, **esbuild**, and the **YouTube Playables SDK (v1)**.

<a href="https://rahul08319kumar.github.io/Quantum-Valet-Garage/"><strong>▶ Launch Quantum Valet Garage</strong></a>

</div>
