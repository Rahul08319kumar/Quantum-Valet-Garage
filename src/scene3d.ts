import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  Direction,
  EditorToolConfig,
  GridPos,
  HazardConeDef,
  HazardRuntimeState,
  LevelDef,
  MoveResult,
  MoveSnapshot,
  OilSlickDef,
  SecurityGateDef,
  VehicleModelType,
  VehicleState,
  WeatherMode,
} from './types';
import {
  getActivePortalLinks,
  getOilSlickPos,
  getVehicleSlideBounds,
  isBlockedBySecurityGate,
  isSecurityGateLocked,
} from './puzzleLogic';
import { ParticleSystem3D } from './particles';
import { GarageAtmosphere3D, HeadlightBeamSource } from './atmosphere';
import {
  buildGarageStudioEnvironment,
  createBrushedMetalNormalMap,
  createCargoPanelMaps,
  createGarageDeckPBRMaps,
  createHazardStripeTexture,
  createMetallicFlakeNormalMap,
  createSubFloorGridTexture,
  createTireTreadNormalMap,
} from './pbrTextures';
import {
  createDecalTextureSet,
  createLicensePlateTexture,
  DecalTextureSet,
  DEFAULT_LICENSE_PLATE,
  DEFAULT_PAINT_SHOP,
  getPaintFinish,
  getRimStyle,
} from './paintShop';
import { LicensePlateConfig } from './types';
import {
  DEFAULT_PHOTO_SETTINGS,
  drawStickerOnContext,
  PHOTO_PRESETS,
  PhotoModeSettings,
  PlacedSticker,
} from './photoMode';
import { ytPlayables } from './ytPlayables';

export interface PaintShopCosmetics {
  equippedPaint: string;
  equippedRim: string;
  equippedDecal: string;
  applyToFleet: boolean;
  licensePlate?: LicensePlateConfig;
}

export const PORTAL_COLORS: Record<0 | 1, number> = {
  0: 0x00e8ff, // Electric Cyan
  1: 0xff8c1a, // Radiant Amber-Orange
};

/**
 * Lightweight HDR micro-sharpening, Photo Mode tilt-shift Depth of Field bokeh,
 * exposure grading, and filter presets (Clean, Noir, Neon Night, Warm Sunset).
 */
const CrispGradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpness: { value: 0.24 },
    uVignette: { value: 0.22 },
    uPhotoActive: { value: 0.0 },
    uDofFocus: { value: 0.52 },
    uDofBlur: { value: 0.0 },
    uExposureMul: { value: 1.0 },
    uFilterMode: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpness;
    uniform float uVignette;
    uniform float uPhotoActive;
    uniform float uDofFocus;
    uniform float uDofBlur;
    uniform float uExposureMul;
    uniform float uFilterMode;
    varying vec2 vUv;

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec4 center = texture2D(tDiffuse, vUv);
      vec3 col = center.rgb;

      if (uPhotoActive > 0.5 && uDofBlur > 0.005) {
        // Miniature diorama tilt-shift + subtle radial depth-of-field bokeh
        float dy = abs(vUv.y - uDofFocus);
        float dx = abs(vUv.x - 0.5) * 0.28;
        float dist = max(0.0, sqrt(dy * dy + dx * dx) - 0.11);
        float coc = clamp(dist * 2.55, 0.0, 1.0) * uDofBlur;
        if (coc > 0.01) {
          float rad = coc * 11.0;
          vec3 acc = center.rgb * 0.14;
          float wSum = 0.14;
          vec2 dirs[8];
          dirs[0] = vec2( 1.0,  0.0);
          dirs[1] = vec2(-1.0,  0.0);
          dirs[2] = vec2( 0.0,  1.0);
          dirs[3] = vec2( 0.0, -1.0);
          dirs[4] = vec2( 0.707,  0.707);
          dirs[5] = vec2(-0.707,  0.707);
          dirs[6] = vec2( 0.707, -0.707);
          dirs[7] = vec2(-0.707, -0.707);
          for (int i = 0; i < 8; i++) {
            vec3 s1 = texture2D(tDiffuse, clamp(vUv + dirs[i] * texel * rad * 0.55, 0.001, 0.999)).rgb;
            vec3 s2 = texture2D(tDiffuse, clamp(vUv + dirs[i] * texel * rad, 0.001, 0.999)).rgb;
            acc += s1 * 0.065 + s2 * 0.0425;
            wSum += 0.1075;
          }
          col = acc / wSum;
        }
      } else {
        // Clamped luminance-aware unsharp mask for razor-sharp beveled edges
        vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;
        vec3 sharpDelta = clamp(center.rgb - blur, vec3(-0.18), vec3(0.18));
        col = max(vec3(0.0), center.rgb + sharpDelta * uSharpness);
      }

      if (uPhotoActive > 0.5) {
        col *= uExposureMul;

        if (uFilterMode > 0.5 && uFilterMode < 1.5) {
          // Noir: high-contrast silver monochrome
          float luma = dot(col, vec3(0.299, 0.587, 0.114));
          luma = smoothstep(0.03, 0.97, luma);
          col = vec3(luma * 0.98, luma * 0.99, luma * 1.03);
        } else if (uFilterMode >= 1.5 && uFilterMode < 2.5) {
          // Neon Night: electric cyan/magenta split tone + punchy saturation
          float luma = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(luma), col, 1.32);
          col = col * vec3(0.92, 0.98, 1.18) + vec3(0.02, 0.0, 0.045) * (1.0 - luma);
        } else if (uFilterMode >= 2.5) {
          // Warm Sunset: golden amber highlights & rosy twilight shadows
          float luma = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(vec3(luma), col, 1.16);
          col = col * vec3(1.16, 0.99, 0.84) + vec3(0.045, 0.015, 0.0) * (1.0 - luma);
        }
      }

      // Subtle studio radial vignette framing the diorama
      vec2 d = vUv - 0.5;
      float vigStrength = (uPhotoActive > 0.5 && uFilterMode > 0.5 && uFilterMode < 1.5)
        ? uVignette * 2.1
        : uVignette;
      float vig = 1.0 - dot(d, d) * vigStrength;
      col *= clamp(vig, 0.58, 1.0);

      gl_FragColor = vec4(max(vec3(0.0), col), center.a);
    }
  `,
};

interface VehicleVisual {
  id: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  targetX: number;
  targetZ: number;
  curX: number;
  curZ: number;
  velAxis: number;
  prevVelAxis: number;
  tiltAngle: number;
  tiltVel: number;
  squashTimer: number;
  warpAnim: number; // > 0 when emerging from portal
  rewindAnim: number; // > 0 when rewinding smoothly
  isDrivingOut: boolean;
  driveOutSpeed: number;
  exhaustTimer: number;
  orientation: 'H' | 'V';
  length: number;
  modelType: VehicleModelType;
  isHero: boolean;
  baseColor: string;
  paintMat: THREE.MeshPhysicalMaterial;
  rimMeshes: THREE.Mesh[];
  decalGroup: THREE.Group;
  plateMats: THREE.MeshStandardMaterial[];
  heroHaloMat?: THREE.MeshBasicMaterial;
  headLightMat?: THREE.MeshStandardMaterial;
  tailLightMat?: THREE.MeshStandardMaterial;
  headBeamMat?: THREE.MeshBasicMaterial;
  headPoolMat?: THREE.MeshBasicMaterial;
  tailPoolMat?: THREE.MeshBasicMaterial;
  flashPhase: number;
  // Fine-tuned sliding momentum & oil slick hydroplane state
  oilSlideTimer: number;
  oilDriftSign: 1 | -1;
  oilDriftPhase: number;
  oilSprayTimer: number;
  yawAngle: number;
  rollAngle: number;
  lateralDrift: number;
  isOilCommit: boolean;
}

interface PortalVisual {
  id: string;
  row: number;
  col: number;
  root: THREE.Group;
  glowMat: THREE.MeshStandardMaterial;
  coreMat: THREE.MeshBasicMaterial;
  vortexMat: THREE.MeshBasicMaterial;
  rimShroudMat: THREE.MeshBasicMaterial;
  pointLight: THREE.PointLight;
  channel: 0 | 1;
  pulseTimer: number;
}

interface OilSlickVisual {
  def: OilSlickDef;
  root: THREE.Group;
  curX: number;
  curZ: number;
  targetX: number;
  targetZ: number;
  puddleMat: THREE.MeshPhysicalMaterial;
  sheenMat: THREE.MeshBasicMaterial;
}

interface SecurityGateVisual {
  def: SecurityGateDef;
  root: THREE.Group;
  armPivot: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
  laserMat: THREE.MeshBasicMaterial;
  switchMat?: THREE.MeshStandardMaterial;
  isLocked: boolean;
  armAngle: number;
  bumpFlashTimer: number;
}

interface HazardConeVisual {
  def: HazardConeDef;
  root: THREE.Group;
  baseX: number;
  baseZ: number;
  state: 'hidden' | 'active' | 'knocking' | 'cleared';
  popAnim: number;
  knockTimer: number;
  knockVel: THREE.Vector3;
  knockSpin: THREE.Vector3;
}

interface GhostVehicleVisual {
  id: string;
  root: THREE.Group;
  curX: number;
  curZ: number;
  targetX: number;
  targetZ: number;
  isHero: boolean;
  hasMoved: boolean;
  isDrivingOut: boolean;
  driveOutSpeed: number;
  mat: THREE.MeshPhysicalMaterial;
}

export interface SceneCallbacks {
  onCommitMove: (vehicleId: string, deltaSteps: number) => MoveResult | null;
  onSlideStepTick: () => void;
  onBlocked: () => void;
  onObstacleBump?: (isWall: boolean) => void;
  onSecurityGateBump?: () => void;
  onEditorCellClick?: (row: number, col: number) => void;
  onVehicleSelect?: (modelType: VehicleModelType, isHero: boolean) => void;
  onVehicleDragSpeed?: (speedNorm: number) => void;
  onVehicleRelease?: () => void;
}

export class GarageScene3D {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private crispGradePass: ShaderPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private particles = new ParticleSystem3D();
  private atmosphere!: GarageAtmosphere3D;
  private headlightSources: HeadlightBeamSource[] = [];

  private loader = new GLTFLoader();
  private texLoader = new THREE.TextureLoader();
  private modelTemplates: Partial<Record<VehicleModelType | 'portal' | 'exit_gate', THREE.Group>> = {};

  private contactShadowTex: THREE.CanvasTexture;
  private vortexSpiralTex: THREE.CanvasTexture;
  private headlightPoolTex: THREE.CanvasTexture;
  private headlightBeamTex: THREE.CanvasTexture;
  private taillightPoolTex: THREE.CanvasTexture;

  // Paint Shop cosmetics cache
  private paintShopConfig: PaintShopCosmetics = {
    equippedPaint: DEFAULT_PAINT_SHOP.equippedPaint,
    equippedRim: DEFAULT_PAINT_SHOP.equippedRim,
    equippedDecal: DEFAULT_PAINT_SHOP.equippedDecal,
    applyToFleet: DEFAULT_PAINT_SHOP.applyToFleet,
    licensePlate: { ...DEFAULT_LICENSE_PLATE },
  };
  private rimMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();
  private decalTextureCache = new Map<string, DecalTextureSet | null>();
  private customPlateTex: THREE.CanvasTexture | null = null;
  private customPlateKey = '';
  private stockPlateTex: THREE.CanvasTexture | null = null;

  // Evening / Night Garage lighting rig & pooled dynamic headlight SpotLight
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private frontFillLight!: THREE.DirectionalLight;
  private exitBounceLight!: THREE.PointLight;
  private fixtureGlowMat: THREE.MeshStandardMaterial | null = null;
  private fixtureGlowMatB: THREE.MeshStandardMaterial | null = null;
  private headSpotPool: Array<{ light: THREE.SpotLight; target: THREE.Object3D }> = [];
  private eveningTarget = 0; // 0 = Day Studio, 1 = Evening Garage
  private eveningFactor = 0;
  private readonly dayBgColor = new THREE.Color(0x070d19);
  private readonly nightBgColor = new THREE.Color(0x02050d);
  private readonly dayHemiSky = new THREE.Color(0xdbeafe);
  private readonly nightHemiSky = new THREE.Color(0x2c4a7c);
  private readonly dayHemiGround = new THREE.Color(0x162033);
  private readonly nightHemiGround = new THREE.Color(0x080d18);
  private readonly daySunColor = new THREE.Color(0xfff6eb);
  private readonly nightSunColor = new THREE.Color(0x88b4ff);

  // Cached high-definition procedural PBR textures & shared materials
  private maxAniso: number;
  private metallicFlakeNormal: THREE.DataTexture;
  private brushedMetalNormal: THREE.CanvasTexture;
  private tireTreadNormal: THREE.CanvasTexture;
  private cargoPanelMaps: { normalMap: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };
  private hazardStripeTex: THREE.CanvasTexture;
  private subFloorMaps: { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture };

  private sharedGlassMat: THREE.MeshPhysicalMaterial;
  private sharedChromeMat: THREE.MeshPhysicalMaterial;
  private sharedTrimMat: THREE.MeshPhysicalMaterial;
  private sharedTireMat: THREE.MeshStandardMaterial;
  private sharedCargoMat: THREE.MeshPhysicalMaterial;
  private sharedPortalMetalMat: THREE.MeshPhysicalMaterial;

  // Static subterranean environment vs rotating garage deck pivot (for 90° Portal Gravity Shifts)
  private environmentGroup = new THREE.Group();
  private garagePivot = new THREE.Group();
  private boardGroup = new THREE.Group();
  private levelGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();

  // Smooth Portal Gravity Shift rotation state
  private gravityQuarterTurns = 0;
  private gravityCurrentAngle = 0;
  private gravityStartAngle = 0;
  private gravityTargetAngle = 0;
  private gravityAnimElapsed = 0;
  private gravityAnimDuration = 0.62;
  private gravityAnimating = false;
  private gravityCamPulse = 0;

  private vehicleVisuals = new Map<string, VehicleVisual>();
  private portalVisuals = new Map<string, PortalVisual>();
  private oilVisuals = new Map<string, OilSlickVisual>();
  private gateVisuals = new Map<string, SecurityGateVisual>();
  private coneVisuals = new Map<string, HazardConeVisual>();
  private ghostVisuals = new Map<string, GhostVehicleVisual>();
  private oneWayMaterials: THREE.MeshBasicMaterial[] = [];
  private exitGateArm: THREE.Object3D | null = null;
  private exitGateOpen = false;
  private exitGateAngle = 0;
  private underTrimMat: THREE.MeshStandardMaterial | null = null;
  private underTrimPulse = 0;

  // Dynamic Cinematic Camera State (portal warp swoop + victory orbit + paint shop showcase)
  private cinematicMode: 'none' | 'portal_warp' | 'victory_orbit' | 'paint_shop' = 'none';
  private cinematicTimer = 0;
  private cinematicDuration = 1.05;
  private cinematicFocusLocal = new THREE.Vector3(0.32, 0, 0.12);
  private camLookAtCurrent = new THREE.Vector3(0.32, 0, 0.12);
  private victoryHeroId: string | null = null;

  // Dedicated Photo Mode (OrbitControls + DoF + Filters + Snapshot Capture)
  private orbitControls!: OrbitControls;
  private photoModeActive = false;
  private photoSettings: PhotoModeSettings = { ...DEFAULT_PHOTO_SETTINGS };
  private photoSavedCamPos = new THREE.Vector3();
  private photoSavedLookAt = new THREE.Vector3();
  private photoSavedBloomStrength = 0.18;

  // Victory celebration state (headlights flash + secondary confetti wave)
  private victoryFlashTimer = 0;
  private victoryWave2Timer = 0;
  private victoryExitZ = 0;
  private victoryFlashLight: THREE.PointLight;

  // Slide rail highlight mesh
  private railHighlight: THREE.Mesh;
  private hintGroup: THREE.Group;
  private hintMat: THREE.MeshBasicMaterial;
  private hintArrow: THREE.Mesh;
  private hintVehicleId: string | null = null;
  private hintBasePos = new THREE.Vector3();
  private hintArrowDir = new THREE.Vector3(1, 0, 0);

  // Editor 3D hover ghost
  private editorMode = false;
  private editorTool: EditorToolConfig = {
    tool: 'compact',
    orientation: 'H',
    color: '#2575fc',
    oneWayDir: 'R',
    oilMoveInterval: 2,
    gateToggleInterval: 2,
    coneSpawnOnMove: 0,
  };
  private editorGhost: THREE.Mesh;
  private editorHoverCell: { row: number; col: number } | null = null;

  // Camera shake & rewind camera pulse
  private shakeIntensity = 0;
  private shakeTimer = 0;
  private shakeDuration = 0.25;
  private rewindCamPulse = 0;

  // Interaction state
  private raycaster = new THREE.Raycaster();
  private floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private draggingId: string | null = null;
  private dragStartLocal = new THREE.Vector3();
  private dragBounds = {
    minDelta: 0,
    maxDelta: 0,
    posPortalStep: null as number | null,
    negPortalStep: null as number | null,
  };
  private dragPreviewDelta = 0;
  private lastDragIntStep = 0;
  private hitDragBound: 'min' | 'max' | null = null;
  private hoveredId: string | null = null;

  private currentLevel: LevelDef | null = null;
  private currentVehicles: VehicleState[] = [];
  private currentSwapPhase: 0 | 1 = 0;
  private currentHazardState: HazardRuntimeState = { moves: 0, clearedConeIds: [] };
  private inputEnabled = false;
  private externalPaused = false;
  private titleOrbitMode = true;
  private elapsed = 0;

  private callbacks: SceneCallbacks;
  private resizeHandler: () => void;

  private gridSize = 6;
  private currentExitRow = 2;

  constructor(canvas: HTMLCanvasElement, callbacks: SceneCallbacks) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.maxAniso = Math.min(16, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070d19);
    this.scene.fog = new THREE.FogExp2(0x070d19, 0.0135);

    // Custom high-contrast studio garage PMREM reflection map for crisp clearcoat & windshield highlights
    this.scene.environment = buildGarageStudioEnvironment(this.renderer);
    this.scene.environmentIntensity = 0.88;

    // Build shared high-definition procedural PBR maps & vehicle materials once
    this.metallicFlakeNormal = createMetallicFlakeNormalMap(this.maxAniso);
    this.brushedMetalNormal = createBrushedMetalNormalMap(this.maxAniso);
    this.tireTreadNormal = createTireTreadNormalMap(this.maxAniso);
    this.cargoPanelMaps = createCargoPanelMaps(this.maxAniso);
    this.hazardStripeTex = createHazardStripeTexture(this.maxAniso);
    this.subFloorMaps = createSubFloorGridTexture(this.maxAniso);

    this.sharedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1526,
      metalness: 0.18,
      roughness: 0.03,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      ior: 1.55,
      reflectivity: 1.0,
      envMapIntensity: 2.15,
    });
    this.sharedChromeMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf1f8,
      metalness: 0.96,
      roughness: 0.12,
      clearcoat: 0.45,
      clearcoatRoughness: 0.08,
      normalMap: this.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      envMapIntensity: 1.85,
    });
    this.sharedTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0x171e2b,
      metalness: 0.52,
      roughness: 0.32,
      clearcoat: 0.22,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.1,
    });
    this.sharedTireMat = new THREE.MeshStandardMaterial({
      color: 0x12151c,
      metalness: 0.02,
      roughness: 0.92,
      normalMap: this.tireTreadNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
    });
    this.sharedCargoMat = new THREE.MeshPhysicalMaterial({
      color: 0xe6edf6,
      metalness: 0.24,
      roughness: 0.34,
      clearcoat: 0.42,
      clearcoatRoughness: 0.22,
      normalMap: this.cargoPanelMaps.normalMap,
      normalScale: new THREE.Vector2(0.42, 0.42),
      roughnessMap: this.cargoPanelMaps.roughnessMap,
      envMapIntensity: 1.15,
    });
    this.sharedPortalMetalMat = new THREE.MeshPhysicalMaterial({
      color: 0x263144,
      metalness: 0.92,
      roughness: 0.2,
      clearcoat: 0.35,
      normalMap: this.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.22, 0.22),
      envMapIntensity: 1.6,
    });

    this.contactShadowTex = this.createContactShadowTexture();
    this.vortexSpiralTex = this.createVortexSpiralTexture();
    this.headlightPoolTex = this.createHeadlightPoolTexture();
    this.headlightBeamTex = this.createHeadlightBeamFadeTexture();
    this.taillightPoolTex = this.createTaillightPoolTexture();

    // Clean isometric-style telephoto perspective camera
    this.camera = new THREE.PerspectiveCamera(28, 16 / 9, 0.5, 140);
    this.camera.position.set(11.5, 13.8, 12.2);
    this.camera.lookAt(0.3, 0, 0.1);

    // Free Camera OrbitControls (enabled exclusively in Photo Mode)
    this.orbitControls = new OrbitControls(this.camera, this.canvas);
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.enablePan = true;
    this.orbitControls.enableZoom = true;
    this.orbitControls.minDistance = 4.2;
    this.orbitControls.maxDistance = 30;
    this.orbitControls.minPolarAngle = 0.14;
    this.orbitControls.maxPolarAngle = Math.PI * 0.485;
    this.orbitControls.target.set(0.32, 0.15, 0.12);
    this.orbitControls.enabled = false;

    // Multisampled HDR EffectComposer (WebGL2 4x MSAA -> selective HDR Bloom -> CrispGrade -> OutputPass)
    const msaaTarget = new THREE.WebGLRenderTarget(800, 600, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, msaaTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(800, 600), 0.18, 0.26, 1.85);
    this.composer.addPass(this.bloomPass);
    this.crispGradePass = new ShaderPass(CrispGradeShader);
    this.composer.addPass(this.crispGradePass);
    this.composer.addPass(new OutputPass());

    // Celebratory headlight flash point light (pulsed on level completion, rotates with garage)
    this.victoryFlashLight = new THREE.PointLight(0xfff4cc, 0, 14, 1.8);
    this.victoryFlashLight.position.set(1.6, 2.2, 0);

    this.setupLighting();
    const isMobileCoarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    this.atmosphere = new GarageAtmosphere3D(isMobileCoarse);
    this.scene.add(this.environmentGroup);
    this.scene.add(this.garagePivot);
    this.garagePivot.add(this.boardGroup);
    this.garagePivot.add(this.levelGroup);
    this.garagePivot.add(this.ghostGroup);
    this.garagePivot.add(this.particles.group);
    this.garagePivot.add(this.atmosphere.group);
    this.garagePivot.add(this.victoryFlashLight);

    // Subtle floor guide highlight when dragging a car (rotates with garage)
    const railGeo = new THREE.PlaneGeometry(1, 0.82);
    railGeo.rotateX(-Math.PI / 2);
    const railMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    this.railHighlight = new THREE.Mesh(railGeo, railMat);
    this.railHighlight.position.y = 0.02;
    this.railHighlight.visible = false;
    this.garagePivot.add(this.railHighlight);

    // Rewarded-ad optimal move hint guide (pulsing gold strip + directional arrow)
    this.hintGroup = new THREE.Group();
    this.hintMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const hintStripGeo = new THREE.PlaneGeometry(1, 0.92);
    hintStripGeo.rotateX(-Math.PI / 2);
    const hintStrip = new THREE.Mesh(hintStripGeo, this.hintMat);
    hintStrip.name = 'hintStrip';
    hintStrip.position.y = 0.032;
    this.hintGroup.add(hintStrip);

    const arrowGeo = new THREE.ConeGeometry(0.28, 0.56, 4);
    arrowGeo.rotateZ(-Math.PI / 2);
    this.hintArrow = new THREE.Mesh(arrowGeo, this.hintMat);
    this.hintArrow.position.set(0, 0.96, 0);
    this.hintGroup.add(this.hintArrow);

    this.hintGroup.visible = false;
    this.garagePivot.add(this.hintGroup);

    // Editor 3D cell/footprint ghost preview
    const ghostGeo = new THREE.BoxGeometry(0.92, 0.34, 0.92);
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0x22ff99,
      emissive: 0x22ff99,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.editorGhost = new THREE.Mesh(ghostGeo, ghostMat);
    this.editorGhost.visible = false;
    this.garagePivot.add(this.editorGhost);

    this.resizeHandler = () => this.handleResize();
    window.addEventListener('resize', this.resizeHandler);
    this.handleResize();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      ytPlayables.logError();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.handleResize();
    });

    this.bindPointerEvents();
  }

  private getTargetPixelRatio(): number {
    const isCoarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const cap = isCoarse ? 2 : 3;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  private setupLighting(): void {
    // Balanced cool-sky / slate-floor studio hemisphere fill so shadows stay rich and readable
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x162033, 1.12);
    this.scene.add(this.hemiLight);

    // Primary high-res shadow-casting studio key light angled off the camera mirror axis
    // Tight 7.4-unit frustum on 2048x2048 gives ~138 shadow texels/meter (razor-sharp at 60fps)
    this.sunLight = new THREE.DirectionalLight(0xfff6eb, 2.45);
    this.sunLight.position.set(-7.5, 16.5, 11.5);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 36;
    const d = 7.4;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00025;
    this.sunLight.shadow.normalBias = 0.015;
    this.sunLight.shadow.radius = 2.0;
    this.scene.add(this.sunLight);

    // Cool architectural rim light from back-right to carve crisp specular edges on vehicles & curbs
    this.rimLight = new THREE.DirectionalLight(0x60c5ff, 1.1);
    this.rimLight.position.set(11, 10.5, -10.5);
    this.scene.add(this.rimLight);

    // Soft warm studio fill from front-right so camera-facing vehicle sides show rich clearcoat depth
    this.frontFillLight = new THREE.DirectionalLight(0xffe8d1, 0.52);
    this.frontFillLight.position.set(10, 6.5, 9.5);
    this.scene.add(this.frontFillLight);

    // Crisp emerald bounce accent at the exit gantry & runway (rotates with garage)
    this.exitBounceLight = new THREE.PointLight(0x22ff99, 3.6, 8.5, 1.9);
    this.exitBounceLight.position.set(4.6, 1.5, -0.4);
    this.garagePivot.add(this.exitBounceLight);

    // Fixed WebGL2 shader-safe pooled SpotLight (headlight beam) — kept visible=true and modulated by intensity
    // so shaders never recompile and total visible dynamic PointLight/SpotLight count stays <= 4.
    const spot = new THREE.SpotLight(0xfff4d6, 0, 8.6, 0.54, 0.78, 1.45);
    spot.position.set(0, 0.44, 0);
    const target = new THREE.Object3D();
    target.position.set(2.4, 0.04, 0);
    spot.target = target;
    this.garagePivot.add(spot);
    this.garagePivot.add(target);
    this.headSpotPool.push({ light: spot, target });
  }

  private createHeadlightBeamFadeTexture(): THREE.CanvasTexture {
    const w = 64;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Three.js ConeGeometry UV.y goes from 1 at the apex (lens) to 0 at the open base (far end).
    // Fade smoothly from soft bright glow near the lens down to 0% well before the base rim!
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, 'rgba(255, 248, 224, 0.85)');
    grad.addColorStop(0.22, 'rgba(255, 244, 210, 0.48)');
    grad.addColorStop(0.55, 'rgba(235, 242, 255, 0.14)');
    grad.addColorStop(0.85, 'rgba(210, 230, 255, 0.02)');
    grad.addColorStop(1.0, 'rgba(200, 220, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  private createHeadlightPoolTexture(): THREE.CanvasTexture {
    const w = 256;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);

    // Draw dual overlapping headlight beam fans projecting from left (x=0) toward right (x=w)
    for (const cy of [h * 0.33, h * 0.67]) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(0, cy - 10);
      ctx.lineTo(w, cy - 78);
      ctx.lineTo(w, cy + 78);
      ctx.lineTo(0, cy + 10);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, cy, w, cy);
      grad.addColorStop(0, 'rgba(255, 248, 224, 0.92)');
      grad.addColorStop(0.28, 'rgba(255, 240, 200, 0.56)');
      grad.addColorStop(0.7, 'rgba(220, 238, 255, 0.18)');
      grad.addColorStop(1, 'rgba(200, 225, 255, 0.0)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  private createTaillightPoolTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(size * 0.78, size * 0.5, 10, size * 0.55, size * 0.5, size * 0.48);
    grad.addColorStop(0, 'rgba(255, 36, 56, 0.92)');
    grad.addColorStop(0.35, 'rgba(255, 24, 48, 0.45)');
    grad.addColorStop(0.75, 'rgba(220, 12, 34, 0.12)');
    grad.addColorStop(1, 'rgba(180, 0, 20, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  public setEveningMode(enabled: boolean, instant = false): void {
    this.eveningTarget = enabled ? 1 : 0;
    if (instant) {
      this.eveningFactor = this.eveningTarget;
    }
  }

  public isEveningMode(): boolean {
    return this.eveningTarget > 0.5;
  }

  public setWeatherMode(mode: WeatherMode): void {
    this.atmosphere.setMode(mode);
  }

  public getWeatherMode(): WeatherMode {
    return this.atmosphere.getMode();
  }

  public getAtmosphereFlicker(): number {
    const f = this.atmosphere.getFlickerOutput();
    return Math.round(((f.tubeA + f.tubeB) * 0.5) * 100) / 100;
  }

  public setPaintShopCosmetics(config: PaintShopCosmetics): void {
    this.paintShopConfig = { ...config };
    for (const vis of this.vehicleVisuals.values()) {
      this.applyCosmeticsToVehicle(vis);
    }
  }

  public setPaintShopPreview(active: boolean): void {
    if (active) {
      this.cinematicMode = 'paint_shop';
      this.cinematicTimer = 0;
    } else if (this.cinematicMode === 'paint_shop') {
      this.cinematicMode = 'none';
      this.cinematicTimer = 0;
    }
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.12, size / 2, size / 2, size * 0.49);
    grad.addColorStop(0, 'rgba(2, 5, 14, 0.84)');
    grad.addColorStop(0.48, 'rgba(2, 5, 14, 0.56)');
    grad.addColorStop(0.78, 'rgba(2, 5, 14, 0.18)');
    grad.addColorStop(1, 'rgba(2, 5, 14, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  private createVortexSpiralTexture(): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(size / 2, size / 2);

    // Draw 3 ultra-crisp glowing plasma spiral arms
    for (let arm = 0; arm < 3; arm++) {
      ctx.save();
      ctx.rotate((arm * Math.PI * 2) / 3);
      ctx.beginPath();
      for (let t = 0; t <= 1; t += 0.015) {
        const ang = t * Math.PI * 2.0;
        const r = 24 + t * 208;
        const x = Math.cos(ang) * r;
        const y = Math.sin(ang) * r;
        if (t === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 18;
      ctx.stroke();
      ctx.restore();
    }

    const grad = ctx.createRadialGradient(0, 0, 14, 0, 0, 238);
    grad.addColorStop(0, 'rgba(255,255,255,0.92)');
    grad.addColorStop(0.32, 'rgba(255,255,255,0.36)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 238, 0, Math.PI * 2);
    ctx.fill();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  public triggerShake(intensity: number, duration = 0.28): void {
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeDuration = Math.max(duration, 0.12);
    this.shakeTimer = this.shakeDuration;
  }

  public triggerRewindEffect(): void {
    this.rewindCamPulse = 1.0;
    this.cancelCinematicCamera(false);
    this.triggerShake(0.08, 0.2);
  }

  public getCinematicMode(): string {
    return this.cinematicMode;
  }

  public cancelCinematicCamera(snap = false): void {
    this.cinematicMode = 'none';
    this.cinematicTimer = 0;
    this.victoryHeroId = null;
    if (snap) {
      this.camLookAtCurrent.set(0.32, 0, 0.12);
    }
  }

  private triggerPortalWarpCinematic(targetLocalX: number, targetLocalZ: number): void {
    if (this.titleOrbitMode || this.editorMode) return;
    this.cinematicMode = 'portal_warp';
    this.cinematicTimer = 0;
    this.cinematicDuration = 1.05;
    this.cinematicFocusLocal.set(targetLocalX, 0.36, targetLocalZ);
  }

  private triggerVictoryCinematic(heroId: string, exitLocalX: number, exitLocalZ: number): void {
    this.cinematicMode = 'victory_orbit';
    this.cinematicTimer = 0;
    this.victoryHeroId = heroId;
    this.cinematicFocusLocal.set(exitLocalX, 0.38, exitLocalZ);
  }

  /**
   * Smoothly rotates the entire 3D garage deck by 90-degree increments around the Y axis
   * for the Portal Gravity Shift mechanic (and smoothly eases back when stabilizing or rewinding).
   */
  public setGravityQuarterTurns(turns: number, animate: boolean): void {
    const normalized = ((turns % 4) + 4) % 4;
    const prevTurns = this.gravityQuarterTurns;
    this.gravityQuarterTurns = normalized;

    if (!animate) {
      this.gravityAnimating = false;
      this.gravityCurrentAngle = normalized * (Math.PI / 2);
      this.gravityStartAngle = this.gravityCurrentAngle;
      this.gravityTargetAngle = this.gravityCurrentAngle;
      this.garagePivot.rotation.y = this.gravityCurrentAngle;
      this.garagePivot.position.y = 0;
      this.garagePivot.updateMatrixWorld(true);
      return;
    }

    // Compute clean angular delta:
    // If stepping forward by +1 quarter turn (warp), always rotate +90° (CCW viewed from above).
    // Otherwise take shortest angular path (e.g. stabilizing back to 0° or rewinding -90°).
    const stepDiff = (normalized - prevTurns + 4) % 4;
    let deltaAngle: number;
    if (stepDiff === 1) {
      deltaAngle = Math.PI / 2;
    } else if (stepDiff === 3) {
      deltaAngle = -Math.PI / 2;
    } else {
      const targetMod = normalized * (Math.PI / 2);
      deltaAngle = Math.atan2(
        Math.sin(targetMod - this.gravityCurrentAngle),
        Math.cos(targetMod - this.gravityCurrentAngle)
      );
    }

    this.gravityStartAngle = this.gravityCurrentAngle;
    this.gravityTargetAngle = this.gravityCurrentAngle + deltaAngle;
    this.gravityAnimElapsed = 0;
    this.gravityAnimDuration = Math.abs(deltaAngle) > Math.PI * 0.75 ? 0.76 : 0.62;
    this.gravityAnimating = true;
    this.gravityCamPulse = 1.0;
    this.underTrimPulse = 1.15;
    this.triggerShake(0.14, 0.28);
  }

  public async loadAssets(): Promise<void> {
    // Build the 3D garage plinth, bay lines, and atmospheric pillars immediately so Frame 1 renders cleanly
    if (this.boardGroup.children.length === 0) {
      this.buildGarageDeck(6, 2);
    }

    const loadModel = async (path: string): Promise<THREE.Group> => {
      const gltf = await this.loader.loadAsync(path);
      gltf.scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      return gltf.scene;
    };

    const [sport, compact, truck, portal, exitGate] = await Promise.all([
      loadModel('assets/models/car_sport.glb'),
      loadModel('assets/models/car_compact.glb'),
      loadModel('assets/models/car_truck.glb'),
      loadModel('assets/models/portal_ring.glb'),
      loadModel('assets/models/exit_gate.glb'),
    ]);

    this.modelTemplates.sport = sport;
    this.modelTemplates.compact = compact;
    this.modelTemplates.truck = truck;
    this.modelTemplates.portal = portal;
    this.modelTemplates.exit_gate = exitGate;

    this.buildGarageDeck(this.currentLevel?.gridSize ?? 6, this.currentLevel?.exitRow ?? 2);
  }

  private loadTiledTexture(path: string, repeatX: number, repeatY: number, isColor: boolean): THREE.Texture {
    const tex = this.texLoader.load(path);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.anisotropy = this.maxAniso;
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    return tex;
  }

  private buildGarageDeck(gridSize: number, exitRow: number): void {
    this.gridSize = gridSize;
    this.currentExitRow = exitRow;
    while (this.boardGroup.children.length > 0) {
      this.boardGroup.remove(this.boardGroup.children[0]);
    }
    while (this.environmentGroup.children.length > 0) {
      this.environmentGroup.remove(this.environmentGroup.children[0]);
    }

    const asphaltColor = this.loadTiledTexture('assets/textures/garage_asphalt.webp', 2, 1, true);
    const asphaltNorm = this.loadTiledTexture('assets/textures/garage_asphalt_normal.webp', 2, 1, false);
    const asphaltRough = this.loadTiledTexture('assets/textures/garage_asphalt_roughness.webp', 2, 1, false);

    const concreteColor = this.loadTiledTexture('assets/textures/garage_concrete.webp', 4, 1, true);
    const concreteNorm = this.loadTiledTexture('assets/textures/garage_concrete_normal.webp', 4, 1, false);
    const concreteRough = this.loadTiledTexture('assets/textures/garage_concrete_roughness.webp', 4, 1, false);

    // High-definition 2048x2048 procedural epoxy-concrete PBR maps (micro-grain, oil sheen, tire wear, bay lines)
    const deckPBR = createGarageDeckPBRMaps(gridSize, exitRow, this.maxAniso);

    // Architectural concrete diorama plinth
    const plinthMat = new THREE.MeshPhysicalMaterial({
      map: concreteColor,
      normalMap: concreteNorm,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: concreteRough,
      color: 0x334155,
      roughness: 0.72,
      metalness: 0.16,
      clearcoat: 0.08,
      clearcoatRoughness: 0.6,
    });
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(gridSize + 1.24, 0.76, gridSize + 1.24), plinthMat);
    plinth.position.set(0, -0.39, 0);
    plinth.receiveShadow = true;
    this.boardGroup.add(plinth);

    // Brushed steel recessed plinth bezel lip
    const steelBezel = new THREE.Mesh(
      new THREE.BoxGeometry(gridSize + 1.28, 0.04, gridSize + 1.28),
      this.sharedTrimMat
    );
    steelBezel.position.set(0, -0.025, 0);
    steelBezel.receiveShadow = true;
    this.boardGroup.add(steelBezel);

    // Glowing architectural neon under-trim around the plinth (pulses on portal swaps!)
    this.underTrimMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.75,
      roughness: 0.18,
    });
    const underTrim = new THREE.Mesh(new THREE.BoxGeometry(gridSize + 1.32, 0.055, gridSize + 1.32), this.underTrimMat);
    underTrim.position.set(0, -0.14, 0);
    this.boardGroup.add(underTrim);

    // Main satin-epoxy concrete parking deck surface with realistic oil/tire wear roughness & portal reflections
    const floorMat = new THREE.MeshPhysicalMaterial({
      map: deckPBR.map,
      normalMap: deckPBR.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: deckPBR.roughnessMap,
      roughness: 0.78,
      metalness: 0.12,
      clearcoat: 0.34,
      clearcoatRoughness: 0.24,
      reflectivity: 0.72,
      envMapIntensity: 0.82,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(gridSize, gridSize), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.002, 0);
    floor.receiveShadow = true;
    this.boardGroup.add(floor);

    // Outer asphalt collar apron beneath curbs
    const runwayMat = new THREE.MeshPhysicalMaterial({
      map: asphaltColor,
      normalMap: asphaltNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: asphaltRough,
      color: 0x475569,
      roughness: 0.62,
      metalness: 0.12,
      clearcoat: 0.24,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.72,
    });
    const floorBase = new THREE.Mesh(new THREE.BoxGeometry(gridSize + 0.36, 0.04, gridSize + 0.36), runwayMat);
    floorBase.position.set(0, -0.02, 0);
    floorBase.receiveShadow = true;
    this.boardGroup.add(floorBase);

    // Exit runway extension on the right (+X) side of exitRow
    const exitZ = this.gridToWorldZ(exitRow);
    const runway = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.76, 1.42), plinthMat);
    runway.position.set(gridSize / 2 + 1.4, -0.39, exitZ);
    runway.receiveShadow = true;
    this.boardGroup.add(runway);

    const runwayTop = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.04, 1.14), runwayMat);
    runwayTop.position.set(gridSize / 2 + 1.38, -0.018, exitZ);
    runwayTop.receiveShadow = true;
    this.boardGroup.add(runwayTop);

    // Neon green exit-runway edge light strips
    const exitStripMat = new THREE.MeshStandardMaterial({
      color: 0x22ff99,
      emissive: 0x22ff99,
      emissiveIntensity: 2.3,
      roughness: 0.18,
    });
    for (const side of [-0.62, 0.62]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.035, 0.045), exitStripMat);
      strip.position.set(gridSize / 2 + 1.45, 0.02, exitZ + side);
      this.boardGroup.add(strip);
    }

    // Glowing green exit lane chevrons on runway
    const exitChevronTex = this.createOneWayTexture('R', '#22ff99');
    for (let i = 0; i < 2; i++) {
      const chev = new THREE.Mesh(
        new THREE.PlaneGeometry(0.85, 0.85),
        new THREE.MeshBasicMaterial({
          map: exitChevronTex,
          transparent: true,
          opacity: 0.84,
          depthWrite: false,
        })
      );
      chev.rotation.x = -Math.PI / 2;
      chev.position.set(gridSize / 2 + 0.65 + i * 1.05, 0.014, exitZ);
      this.boardGroup.add(chev);
    }

    // Perimeter concrete curbs with gap for exit bay + stainless steel bumper rails
    const wallMat = new THREE.MeshPhysicalMaterial({
      map: concreteColor,
      normalMap: concreteNorm,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: concreteRough,
      color: 0x94a3b8,
      roughness: 0.56,
      metalness: 0.16,
      clearcoat: 0.12,
      clearcoatRoughness: 0.45,
    });
    const hazardMat = new THREE.MeshPhysicalMaterial({
      map: this.hazardStripeTex,
      roughness: 0.34,
      metalness: 0.15,
      clearcoat: 0.35,
      clearcoatRoughness: 0.22,
    });

    const half = gridSize / 2;
    const curbH = 0.28;
    const curbT = 0.24;

    const addCurbSegment = (w: number, d: number, x: number, z: number, railAxis: 'X' | 'Z') => {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(w, curbH, d), wallMat);
      curb.position.set(x, curbH / 2, z);
      curb.castShadow = true;
      curb.receiveShadow = true;
      this.boardGroup.add(curb);

      // Subtle brushed steel bumper rail along the top outer edge
      const railGeo =
        railAxis === 'X'
          ? new THREE.BoxGeometry(w - 0.14, 0.036, 0.055)
          : new THREE.BoxGeometry(0.055, 0.036, d - 0.14);
      const rail = new THREE.Mesh(railGeo, this.sharedChromeMat);
      rail.position.set(x, curbH + 0.018, z);
      rail.castShadow = true;
      this.boardGroup.add(rail);
    };

    addCurbSegment(gridSize + curbT * 2, curbT, 0, -half - curbT / 2, 'X');
    addCurbSegment(gridSize + curbT * 2, curbT, 0, half + curbT / 2, 'X');
    addCurbSegment(curbT, gridSize, -half - curbT / 2, 0, 'Z');

    const topSegLen = exitRow;
    if (topSegLen > 0) {
      addCurbSegment(curbT, topSegLen, half + curbT / 2, -half + topSegLen / 2, 'Z');
      // Hazard-striped exit threshold end cap
      const cap = new THREE.Mesh(new THREE.BoxGeometry(curbT + 0.02, curbH + 0.01, 0.14), hazardMat);
      cap.position.set(half + curbT / 2, curbH / 2, -half + topSegLen - 0.07);
      cap.castShadow = true;
      this.boardGroup.add(cap);
    }
    const botSegLen = gridSize - (exitRow + 1);
    if (botSegLen > 0) {
      addCurbSegment(curbT, botSegLen, half + curbT / 2, half - botSegLen / 2, 'Z');
      const cap = new THREE.Mesh(new THREE.BoxGeometry(curbT + 0.02, curbH + 0.01, 0.14), hazardMat);
      cap.position.set(half + curbT / 2, curbH / 2, half - botSegLen + 0.07);
      cap.castShadow = true;
      this.boardGroup.add(cap);
    }

    // 4 Corner architectural bollards with brushed steel collars & glowing glass beacon caps
    const bollardMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e293b,
      metalness: 0.86,
      roughness: 0.2,
      clearcoat: 0.4,
      normalMap: this.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.18, 0.18),
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xf59e0b,
      emissiveIntensity: 2.35,
      roughness: 0.12,
    });
    const corners = [
      [-half - curbT / 2, -half - curbT / 2],
      [half + curbT / 2, -half - curbT / 2],
      [-half - curbT / 2, half + curbT / 2],
      [half + curbT / 2, half + curbT / 2],
    ];
    for (const [cx, cz] of corners) {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.06, 24), this.sharedChromeMat);
      flange.position.set(cx, 0.03, cz);
      flange.receiveShadow = true;
      this.boardGroup.add(flange);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.155, 0.48, 24), bollardMat);
      post.position.set(cx, 0.27, cz);
      post.castShadow = true;
      this.boardGroup.add(post);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.04, 24), this.sharedChromeMat);
      collar.position.set(cx, 0.44, cz);
      this.boardGroup.add(collar);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.125, 0.085, 24), capMat);
      cap.position.set(cx, 0.51, cz);
      this.boardGroup.add(cap);
    }

    // Detailed subterranean architectural pillars with steel base plates, safety bands & LED accent strips
    const pillarMat = new THREE.MeshPhysicalMaterial({
      map: concreteColor,
      normalMap: concreteNorm,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: concreteRough,
      color: 0x1b2942,
      roughness: 0.68,
      metalness: 0.22,
    });
    const pillarStripMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.55,
      roughness: 0.2,
    });
    const pillarCoords: Array<[number, number]> = [
      [-7.2, -7.2],
      [0, -8.2],
      [7.6, -7.2],
      [-8.2, 0.4],
      [-7.2, 7.6],
    ];
    for (const [px, pz] of pillarCoords) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.74, 5.6, 0.74), pillarMat);
      col.position.set(px, 2.0, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      this.environmentGroup.add(col);

      // Chamfered steel base pedestal
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.32, 0.96), this.sharedTrimMat);
      base.position.set(px, -0.62, pz);
      this.environmentGroup.add(base);

      // Reflective yellow-black hazard band near base
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.26, 0.78), hazardMat);
      band.position.set(px, -0.18, pz);
      this.environmentGroup.add(band);

      // Horizontal cyan architectural LED ring
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.8), pillarStripMat);
      strip.position.set(px, 0.35, pz);
      this.environmentGroup.add(strip);

      // Upper steel capital bracket
      const capital = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.24, 0.98), this.sharedTrimMat);
      capital.position.set(px, 4.65, pz);
      this.environmentGroup.add(capital);
    }

    // Overhead structural steel light trusses along the back perimeter (outside camera sightline)
    // Adds authentic subterranean garage depth and crisp overhead LED fixture reflections
    this.fixtureGlowMat = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0xdbeafe,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    });
    this.fixtureGlowMatB = new THREE.MeshStandardMaterial({
      color: 0xf0f9ff,
      emissive: 0xdbeafe,
      emissiveIntensity: 2.6,
      roughness: 0.15,
    });
    const addOverheadBeam = (
      len: number,
      x: number,
      y: number,
      z: number,
      rotY: number,
      tubeMat: THREE.MeshStandardMaterial
    ) => {
      const beamGroup = new THREE.Group();
      beamGroup.position.set(x, y, z);
      beamGroup.rotation.y = rotY;

      const girder = new THREE.Mesh(new THREE.BoxGeometry(len, 0.28, 0.34), this.sharedTrimMat);
      beamGroup.add(girder);

      const housing = new THREE.Mesh(new THREE.BoxGeometry(len * 0.62, 0.09, 0.24), this.sharedChromeMat);
      housing.position.y = -0.16;
      beamGroup.add(housing);

      const ledTube = new THREE.Mesh(new THREE.BoxGeometry(len * 0.56, 0.045, 0.14), tubeMat);
      ledTube.position.y = -0.21;
      beamGroup.add(ledTube);

      this.environmentGroup.add(beamGroup);
    };
    addOverheadBeam(15.2, 0.2, 4.7, -7.2, 0, this.fixtureGlowMat);
    addOverheadBeam(15.2, -7.2, 4.7, 0.2, Math.PI / 2, this.fixtureGlowMatB);

    // Exit Gate .glb model positioned at East exit opening with upgraded PBR materials
    if (this.modelTemplates.exit_gate) {
      const gate = this.modelTemplates.exit_gate.clone(true);
      const gateYellowMat = new THREE.MeshPhysicalMaterial({
        color: 0xf5b818,
        metalness: 0.18,
        roughness: 0.24,
        clearcoat: 0.85,
        clearcoatRoughness: 0.12,
      });
      const gateArmRedMat = new THREE.MeshPhysicalMaterial({
        color: 0xef233c,
        metalness: 0.12,
        roughness: 0.2,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      });
      const gateArmWhiteMat = new THREE.MeshPhysicalMaterial({
        color: 0xf8fafc,
        metalness: 0.08,
        roughness: 0.18,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
      });
      const gateExitGlowMat = new THREE.MeshStandardMaterial({
        color: 0x22ff99,
        emissive: 0x22ff99,
        emissiveIntensity: 3.1,
        roughness: 0.12,
      });

      gate.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const orig = mesh.material as THREE.MeshStandardMaterial;
          if (!orig) return;
          if (orig.name === 'GateSteel') mesh.material = this.sharedTrimMat;
          else if (orig.name === 'GateYellow') mesh.material = gateYellowMat;
          else if (orig.name === 'ExitGlow') mesh.material = gateExitGlowMat;
          else if (orig.name === 'ArmRed') mesh.material = gateArmRedMat;
          else if (orig.name === 'ArmWhite') mesh.material = gateArmWhiteMat;
        }
      });

      gate.position.set(half + 0.18, 0, exitZ);
      this.boardGroup.add(gate);
      this.exitGateArm = gate.getObjectByName('BarrierArm') ?? null;
      this.exitGateOpen = false;
      this.exitGateAngle = 0;
    }

    // Surrounding subterranean architectural concrete slab sub-floor for rich grounded depth
    const subFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(78, 78),
      new THREE.MeshPhysicalMaterial({
        map: this.subFloorMaps.map,
        roughnessMap: this.subFloorMaps.roughnessMap,
        roughness: 0.82,
        metalness: 0.14,
        clearcoat: 0.12,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.45,
      })
    );
    subFloor.rotation.x = -Math.PI / 2;
    subFloor.position.y = -0.78;
    subFloor.receiveShadow = true;
    this.environmentGroup.add(subFloor);
  }

  private createOneWayTexture(dir: Direction, color = '#fbbf24'): THREE.CanvasTexture {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.translate(size / 2, size / 2);

    const angleMap: Record<Direction, number> = {
      R: 0,
      D: Math.PI / 2,
      L: Math.PI,
      U: -Math.PI / 2,
    };
    ctx.rotate(angleMap[dir]);

    ctx.shadowColor = color;
    ctx.shadowBlur = 28;
    ctx.strokeStyle = color;
    ctx.lineWidth = 42;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const offset of [-64, 52]) {
      ctx.beginPath();
      ctx.moveTo(offset - 56, -112);
      ctx.lineTo(offset + 56, 0);
      ctx.lineTo(offset - 56, 112);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = this.maxAniso;
    return tex;
  }

  public gridToWorldX(col: number): number {
    return col - (this.gridSize - 1) / 2;
  }

  public gridToWorldZ(row: number): number {
    return row - (this.gridSize - 1) / 2;
  }

  public worldToGridCell(wx: number, wz: number): { row: number; col: number } | null {
    const col = Math.round(wx + (this.gridSize - 1) / 2);
    const row = Math.round(wz + (this.gridSize - 1) / 2);
    if (row < 0 || row >= this.gridSize || col < 0 || col >= this.gridSize) return null;
    return { row, col };
  }

  private vehicleCenterWorld(v: { row: number; col: number; length: number; orientation: 'H' | 'V' }): {
    x: number;
    z: number;
  } {
    if (v.orientation === 'H') {
      return {
        x: this.gridToWorldX(v.col + (v.length - 1) / 2),
        z: this.gridToWorldZ(v.row),
      };
    }
    return {
      x: this.gridToWorldX(v.col),
      z: this.gridToWorldZ(v.row + (v.length - 1) / 2),
    };
  }

  public loadLevel(
    level: LevelDef,
    vehicles: VehicleState[],
    swapPhase: 0 | 1,
    hazardState: HazardRuntimeState = { moves: 0, clearedConeIds: [] }
  ): void {
    // Rebuild deck if exitRow changed (e.g. custom level)
    if (level.exitRow !== this.currentExitRow || level.gridSize !== this.gridSize) {
      this.buildGarageDeck(level.gridSize, level.exitRow);
    }

    this.currentLevel = level;
    this.currentVehicles = vehicles;
    this.currentSwapPhase = swapPhase;
    this.currentHazardState = {
      moves: hazardState.moves,
      clearedConeIds: [...hazardState.clearedConeIds],
    };
    this.draggingId = null;
    this.railHighlight.visible = false;
    this.clearHint();
    this.exitGateOpen = false;
    this.exitGateAngle = 0;
    this.victoryFlashTimer = 0;
    this.victoryWave2Timer = 0;
    this.victoryFlashLight.intensity = 0;
    this.cancelCinematicCamera(false);
    this.particles.clearTransientEffects();

    while (this.levelGroup.children.length > 0) {
      this.levelGroup.remove(this.levelGroup.children[0]);
    }
    this.vehicleVisuals.clear();
    this.portalVisuals.clear();
    this.oilVisuals.clear();
    this.gateVisuals.clear();
    this.coneVisuals.clear();
    this.oneWayMaterials = [];
    this.clearGhostVisuals();

    // Build One-Way floor decals
    for (const tile of level.oneWayTiles) {
      const tex = this.createOneWayTexture(tile.dir, '#facc15');
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
      });
      this.oneWayMaterials.push(mat);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.84), mat);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(this.gridToWorldX(tile.col), 0.015, this.gridToWorldZ(tile.row));
      this.levelGroup.add(plane);
    }

    // Build Portal Rings with multi-layer animated spiral vortices & glowing energy rim
    const links = getActivePortalLinks(level.portals, swapPhase);
    const moteConfigs: Array<{ x: number; z: number; color: number }> = [];

    for (const pad of level.portals) {
      const link = links.find((l) => l.pad.id === pad.id);
      const channel: 0 | 1 = link ? link.activeChannel : pad.baseChannel;
      const colorHex = PORTAL_COLORS[channel];

      const root = new THREE.Group();
      const wx = this.gridToWorldX(pad.col);
      const wz = this.gridToWorldZ(pad.row);
      root.position.set(wx, 0.005, wz);

      const glowMat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 2.8,
        roughness: 0.14,
      });
      const coreMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.36,
      });

      if (this.modelTemplates.portal) {
        const clone = this.modelTemplates.portal.clone(true);
        clone.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            const origMat = mesh.material as THREE.MeshStandardMaterial;
            if (origMat && origMat.name === 'PortalGlow') {
              mesh.material = glowMat;
            } else if (origMat && origMat.name === 'PortalCore') {
              mesh.material = coreMat;
            } else if (origMat && origMat.name === 'PortalMetal') {
              mesh.material = this.sharedPortalMetalMat;
            }
          }
        });
        root.add(clone);
      }

      // Animated spiral vortex disc
      const vortexMat = new THREE.MeshBasicMaterial({
        map: this.vortexSpiralTex,
        color: colorHex,
        transparent: true,
        opacity: 0.84,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const vortex = new THREE.Mesh(new THREE.CircleGeometry(0.4, 36), vortexMat);
      vortex.rotation.x = -Math.PI / 2;
      vortex.position.y = 0.028;
      vortex.name = 'VortexDisc';
      root.add(vortex);

      // Counter-rotating inner ring
      const innerRing = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.21, 32),
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.y = 0.036;
      innerRing.name = 'InnerRing';
      root.add(innerRing);

      // Rising luminous energy rim shroud around the portal perimeter
      const rimShroudMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const rimShroud = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.41, 0.22, 32, 1, true),
        rimShroudMat
      );
      rimShroud.position.y = 0.11;
      rimShroud.name = 'PortalRimShroud';
      root.add(rimShroud);

      const light = new THREE.PointLight(colorHex, 3.8, 4.2, 2);
      light.position.set(0, 0.44, 0);
      root.add(light);

      this.levelGroup.add(root);
      this.portalVisuals.set(pad.id, {
        id: pad.id,
        row: pad.row,
        col: pad.col,
        root,
        glowMat,
        coreMat,
        vortexMat,
        rimShroudMat,
        pointLight: light,
        channel,
        pulseTimer: 0,
      });
      moteConfigs.push({ x: wx, z: wz, color: colorHex });
    }
    this.particles.setPortalMotes(moteConfigs);

    // Build Moving Oil Slicks
    if (level.oilSlicks) {
      for (const slick of level.oilSlicks) {
        this.buildOilSlickVisual(slick, hazardState.moves);
      }
    }

    // Build Locked Security Gates (+ optional Pressure-Plate Switches)
    if (level.securityGates) {
      for (const gate of level.securityGates) {
        this.buildSecurityGateVisual(gate, vehicles, hazardState.moves);
      }
    }

    // Build Hazard Cones
    if (level.hazardCones) {
      for (const cone of level.hazardCones) {
        this.buildHazardConeVisual(cone, hazardState);
      }
    }

    // Build Vehicles
    for (const v of vehicles) {
      this.spawnVehicleVisual(v);
    }
  }

  private buildOilSlickVisual(def: OilSlickDef, moves: number): void {
    // Subtle patrol path dots on the deck so players can read where the slick moves
    if (def.path.length > 1) {
      const dotMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      });
      for (const p of def.path) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.14, 0.2, 20), dotMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(this.gridToWorldX(p.col), 0.012, this.gridToWorldZ(p.row));
        this.levelGroup.add(ring);
      }
    }

    const pos = getOilSlickPos(def, moves);
    const wx = this.gridToWorldX(pos.col);
    const wz = this.gridToWorldZ(pos.row);
    const root = new THREE.Group();
    root.position.set(wx, 0.018, wz);

    // Glossy dark iridescent oil puddle with organic multi-lobe silhouette
    const puddleMat = new THREE.MeshPhysicalMaterial({
      color: 0x0a1020,
      emissive: 0x1e1b4b,
      emissiveIntensity: 0.65,
      metalness: 0.88,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      iridescence: 1.0,
      iridescenceIOR: 1.45,
      envMapIntensity: 2.2,
    });

    const mainDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.41, 0.43, 0.016, 28), puddleMat);
    mainDisc.scale.set(1.06, 1, 0.92);
    mainDisc.receiveShadow = true;
    root.add(mainDisc);

    const lobe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.015, 20), puddleMat);
    lobe1.position.set(0.22, 0, 0.14);
    root.add(lobe1);

    const lobe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.015, 20), puddleMat);
    lobe2.position.set(-0.22, 0, -0.15);
    root.add(lobe2);

    // Subtle rainbow oil-sheen highlight ring
    const sheenMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const sheen = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.37, 28), sheenMat);
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.y = 0.011;
    root.add(sheen);

    this.levelGroup.add(root);
    this.oilVisuals.set(def.id, {
      def,
      root,
      curX: wx,
      curZ: wz,
      targetX: wx,
      targetZ: wz,
      puddleMat,
      sheenMat,
    });
  }

  private buildSecurityGateVisual(
    def: SecurityGateDef,
    vehicles: VehicleState[],
    moves: number
  ): void {
    const wx = this.gridToWorldX(def.col);
    const wz = this.gridToWorldZ(def.row);
    const locked = isSecurityGateLocked(def, vehicles, moves);

    const root = new THREE.Group();
    root.position.set(wx, 0, wz);
    if (def.orientation === 'V') {
      root.rotation.y = Math.PI / 2;
    }

    // Floor caution frame
    const frameMat = new THREE.MeshBasicMaterial({
      map: this.hazardStripeTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });
    const floorStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.24), frameMat);
    floorStrip.rotation.x = -Math.PI / 2;
    floorStrip.position.y = 0.014;
    root.add(floorStrip);

    // Two sleek hydraulic steel posts at left/right edges of tile
    const postGeo = new THREE.BoxGeometry(0.12, 0.46, 0.14);
    const leftPost = new THREE.Mesh(postGeo, this.sharedTrimMat);
    leftPost.position.set(-0.42, 0.23, 0);
    leftPost.castShadow = true;
    root.add(leftPost);

    const rightPost = new THREE.Mesh(postGeo, this.sharedTrimMat);
    rightPost.position.set(0.42, 0.23, 0);
    rightPost.castShadow = true;
    root.add(rightPost);

    // Status LED beacon caps (Red = LOCKED, Emerald = OPEN)
    const statusColor = locked ? 0xff3b4e : 0x22ff99;
    const statusMat = new THREE.MeshStandardMaterial({
      color: statusColor,
      emissive: statusColor,
      emissiveIntensity: 2.8,
      roughness: 0.15,
    });
    const capGeo = new THREE.CylinderGeometry(0.055, 0.06, 0.06, 16);
    const leftCap = new THREE.Mesh(capGeo, statusMat);
    leftCap.position.set(-0.42, 0.49, 0);
    root.add(leftCap);

    const rightCap = new THREE.Mesh(capGeo, statusMat);
    rightCap.position.set(0.42, 0.49, 0);
    root.add(rightCap);

    // Pivoting red-and-white striped barrier arm
    const armPivot = new THREE.Group();
    armPivot.position.set(-0.42, 0.34, 0);
    const armRedMat = new THREE.MeshPhysicalMaterial({
      color: 0xef233c,
      roughness: 0.2,
      clearcoat: 0.8,
    });
    const armWhiteMat = new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      roughness: 0.18,
      clearcoat: 0.8,
    });
    const segCount = 5;
    const segLen = 0.82 / segCount;
    for (let i = 0; i < segCount; i++) {
      const seg = new THREE.Mesh(
        new THREE.BoxGeometry(segLen, 0.075, 0.06),
        i % 2 === 0 ? armRedMat : armWhiteMat
      );
      seg.position.set(segLen * (i + 0.5), 0, 0);
      seg.castShadow = true;
      armPivot.add(seg);
    }
    const initAngle = locked ? 0 : Math.PI * 0.46;
    armPivot.rotation.z = initAngle;
    root.add(armPivot);

    // Glowing red security laser line when locked
    const laserMat = new THREE.MeshBasicMaterial({
      color: 0xff3b4e,
      transparent: true,
      opacity: locked ? 0.72 : 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const laser = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.025, 0.025), laserMat);
    laser.position.set(0, 0.18, 0);
    root.add(laser);

    this.levelGroup.add(root);

    // Optional pressure-plate switch pad
    let switchMat: THREE.MeshStandardMaterial | undefined;
    if (def.switchPos) {
      const swGroup = new THREE.Group();
      swGroup.position.set(
        this.gridToWorldX(def.switchPos.col),
        0.015,
        this.gridToWorldZ(def.switchPos.row)
      );
      const padBase = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.03, 0.76),
        this.sharedTrimMat
      );
      swGroup.add(padBase);

      switchMat = new THREE.MeshStandardMaterial({
        color: locked ? 0xff9c2a : 0x22ff99,
        emissive: locked ? 0xff9c2a : 0x22ff99,
        emissiveIntensity: 2.2,
        roughness: 0.2,
      });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 0.56), switchMat);
      plate.position.y = 0.01;
      swGroup.add(plate);
      this.levelGroup.add(swGroup);
    }

    this.gateVisuals.set(def.id, {
      def,
      root,
      armPivot,
      statusMat,
      laserMat,
      switchMat,
      isLocked: locked,
      armAngle: initAngle,
      bumpFlashTimer: 0,
    });
  }

  private flashSecurityGateAt(row: number, col: number): void {
    for (const gv of this.gateVisuals.values()) {
      if (gv.def.row === row && gv.def.col === col) {
        gv.bumpFlashTimer = 0.28;
      }
    }
  }

  private buildHazardConeVisual(def: HazardConeDef, hazardState: HazardRuntimeState): void {
    const wx = this.gridToWorldX(def.col);
    const wz = this.gridToWorldZ(def.row);
    const root = new THREE.Group();
    root.position.set(wx, 0, wz);

    // Weighted black rubber square base
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.46), this.sharedTireMat);
    base.position.y = 0.025;
    base.castShadow = true;
    base.receiveShadow = true;
    root.add(base);

    // Safety-orange tapered cone
    const orangeMat = new THREE.MeshPhysicalMaterial({
      color: 0xff5a00,
      emissive: 0xff4500,
      emissiveIntensity: 0.22,
      roughness: 0.28,
      clearcoat: 0.6,
    });
    const coneMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.21, 0.48, 18), orangeMat);
    coneMesh.position.y = 0.28;
    coneMesh.castShadow = true;
    root.add(coneMesh);

    // Two crisp reflective white stripes
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.55,
      roughness: 0.16,
    });
    const stripe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.132, 0.085, 18), stripeMat);
    stripe1.position.y = 0.34;
    root.add(stripe1);

    const stripe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.18, 0.075, 18), stripeMat);
    stripe2.position.y = 0.18;
    root.add(stripe2);

    const isCleared = hazardState.clearedConeIds.includes(def.id);
    const isSpawned = this.editorMode || hazardState.moves >= (def.spawnOnMove ?? 0);
    const state = isCleared ? 'cleared' : isSpawned ? 'active' : 'hidden';
    root.visible = state === 'active';

    this.levelGroup.add(root);
    this.coneVisuals.set(def.id, {
      def,
      root,
      baseX: wx,
      baseZ: wz,
      state,
      popAnim: 0,
      knockTimer: 0,
      knockVel: new THREE.Vector3(),
      knockSpin: new THREE.Vector3(),
    });
  }

  public syncHazards(
    hazardState: HazardRuntimeState,
    vehicles: VehicleState[],
    moveResult?: MoveResult
  ): { gateChanged: boolean; gateOpened: boolean } {
    this.currentHazardState = {
      moves: hazardState.moves,
      clearedConeIds: [...hazardState.clearedConeIds],
    };

    // 1. Update Moving Oil Slicks target positions
    for (const ov of this.oilVisuals.values()) {
      const pos = getOilSlickPos(ov.def, hazardState.moves);
      ov.targetX = this.gridToWorldX(pos.col);
      ov.targetZ = this.gridToWorldZ(pos.row);
    }
    if ((moveResult?.slippedOnOil || moveResult?.passedOilSlick) && moveResult.oilPos) {
      this.particles.spawnOilSplash(
        this.gridToWorldX(moveResult.oilPos.col),
        this.gridToWorldZ(moveResult.oilPos.row)
      );
      if (moveResult.slippedOnOil) {
        this.triggerShake(0.11, 0.22);
      }
    }

    // 2. Update Locked Security Gates
    let gateChanged = false;
    let gateOpened = false;
    for (const gv of this.gateVisuals.values()) {
      const nextLocked = isSecurityGateLocked(gv.def, vehicles, hazardState.moves);
      if (nextLocked !== gv.isLocked) {
        gateChanged = true;
        if (!nextLocked) gateOpened = true;
        gv.isLocked = nextLocked;
        const col = nextLocked ? 0xff3b4e : 0x22ff99;
        gv.statusMat.color.setHex(col);
        gv.statusMat.emissive.setHex(col);
        gv.laserMat.opacity = nextLocked ? 0.72 : 0.0;
        if (gv.switchMat) {
          const swCol = nextLocked ? 0xff9c2a : 0x22ff99;
          gv.switchMat.color.setHex(swCol);
          gv.switchMat.emissive.setHex(swCol);
        }
      }
    }

    // 3. Update Hazard Cones (spawn, knock over, or restore on rewind)
    const clearedSet = new Set(hazardState.clearedConeIds);
    const knockedNow = new Set(moveResult?.knockedConeIds ?? []);
    for (const cv of this.coneVisuals.values()) {
      const shouldBeCleared = clearedSet.has(cv.def.id);
      const shouldBeSpawned = hazardState.moves >= (cv.def.spawnOnMove ?? 0);

      if (knockedNow.has(cv.def.id) && cv.state === 'active') {
        cv.state = 'knocking';
        cv.knockTimer = 0.55;
        cv.knockVel.set(
          (Math.random() - 0.5) * 3.2,
          4.2,
          (Math.random() - 0.5) * 3.2
        );
        cv.knockSpin.set(9 + Math.random() * 6, 7, 10 + Math.random() * 5);
        this.particles.spawnConeKnockBurst(cv.baseX, cv.baseZ);
        this.triggerShake(0.09, 0.16);
      } else if (shouldBeCleared) {
        if (cv.state !== 'knocking') {
          cv.state = 'cleared';
          cv.root.visible = false;
        }
      } else if (shouldBeSpawned) {
        if (cv.state !== 'active') {
          cv.state = 'active';
          cv.root.visible = true;
          cv.root.position.set(cv.baseX, 0, cv.baseZ);
          cv.root.rotation.set(0, 0, 0);
          cv.popAnim = 1.0;
        }
      } else {
        cv.state = 'hidden';
        cv.root.visible = false;
      }
    }

    return { gateChanged, gateOpened };
  }

  // ==================== HOLOGRAPHIC 3D GHOST RACE VISUALS ====================

  public clearGhostVisuals(): void {
    while (this.ghostGroup.children.length > 0) {
      this.ghostGroup.remove(this.ghostGroup.children[0]);
    }
    for (const gv of this.ghostVisuals.values()) {
      gv.mat.dispose();
    }
    this.ghostVisuals.clear();
  }

  public startGhostVisuals(vehicles: VehicleState[]): void {
    this.clearGhostVisuals();
    for (const v of vehicles) {
      const template = this.modelTemplates[v.modelType] ?? this.modelTemplates.compact;
      const root = new THREE.Group();
      const colorHex = v.isHero ? 0x00f5d4 : 0x38bdf8;
      const mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: v.isHero ? 1.55 : 0.95,
        roughness: 0.12,
        metalness: 0.35,
        transparent: true,
        opacity: v.isHero ? 0.48 : 0.28,
        depthWrite: false,
      });

      if (template) {
        const clone = template.clone(true);
        clone.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.material = mat;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            mesh.raycast = () => {}; // Never intercept player pointer raycasts!
          }
        });
        if (v.orientation === 'V') {
          clone.rotation.y = -Math.PI / 2;
        }
        root.add(clone);
      }

      if (v.isHero) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.46, 0.56, 32),
          new THREE.MeshBasicMaterial({
            color: 0x00f5d4,
            transparent: true,
            opacity: 0.55,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        ring.scale.set(1.65, 0.96, 1);
        ring.raycast = () => {};
        root.add(ring);
      }

      const pos = this.vehicleCenterWorld(v);
      root.position.set(pos.x, 0.04, pos.z);
      // Hero ghost is always visible; support cars become visible once the ghost moves them
      root.visible = v.isHero;
      this.ghostGroup.add(root);

      this.ghostVisuals.set(v.id, {
        id: v.id,
        root,
        curX: pos.x,
        curZ: pos.z,
        targetX: pos.x,
        targetZ: pos.z,
        isHero: v.isHero,
        hasMoved: v.isHero,
        isDrivingOut: false,
        driveOutSpeed: 0,
        mat,
      });
    }
  }

  public syncGhostVehicles(
    vehicles: VehicleState[],
    movedId?: string,
    warped?: boolean,
    warpTo?: GridPos,
    won?: boolean
  ): void {
    for (const v of vehicles) {
      const gv = this.ghostVisuals.get(v.id);
      if (!gv) continue;
      const pos = this.vehicleCenterWorld(v);
      gv.targetX = pos.x;
      gv.targetZ = pos.z;
      if (movedId === v.id) {
        gv.hasMoved = true;
        gv.root.visible = true;
        if (warped) {
          gv.curX = pos.x;
          gv.curZ = pos.z;
          gv.root.position.set(pos.x, 0.04, pos.z);
          if (warpTo) {
            this.particles.spawnGhostWarpRipple(
              this.gridToWorldX(warpTo.col),
              this.gridToWorldZ(warpTo.row)
            );
          }
        }
        if (won && v.isHero) {
          gv.isDrivingOut = true;
          gv.driveOutSpeed = 3.2;
        }
      }
    }
  }

  private getRimMaterial(rimId: string): THREE.MeshPhysicalMaterial {
    const cached = this.rimMaterialCache.get(rimId);
    if (cached) return cached;
    const def = getRimStyle(rimId);
    const mat = new THREE.MeshPhysicalMaterial({
      color: def.color,
      metalness: def.metalness,
      roughness: def.roughness,
      clearcoat: 0.55,
      clearcoatRoughness: 0.08,
      normalMap: this.brushedMetalNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      envMapIntensity: 1.9,
      emissive: def.emissive ?? 0x000000,
      emissiveIntensity: def.emissiveIntensity ?? 0,
    });
    this.rimMaterialCache.set(rimId, mat);
    return mat;
  }

  private getDecalTextures(decalId: string): DecalTextureSet | null {
    if (this.decalTextureCache.has(decalId)) {
      return this.decalTextureCache.get(decalId) ?? null;
    }
    const set = createDecalTextureSet(decalId, this.maxAniso);
    this.decalTextureCache.set(decalId, set);
    return set;
  }

  private getLicensePlateTexture(isCustom: boolean): THREE.CanvasTexture {
    if (!isCustom) {
      if (!this.stockPlateTex) {
        this.stockPlateTex = createLicensePlateTexture({ text: 'VALET 01', badge: 'EU' }, this.maxAniso);
      }
      return this.stockPlateTex;
    }
    const cfg = this.paintShopConfig.licensePlate ?? DEFAULT_LICENSE_PLATE;
    const key = `${cfg.badge}:${cfg.text}`;
    if (this.customPlateTex && this.customPlateKey === key) {
      return this.customPlateTex;
    }
    if (this.customPlateTex) {
      this.customPlateTex.dispose();
    }
    this.customPlateTex = createLicensePlateTexture(cfg, this.maxAniso);
    this.customPlateKey = key;
    return this.customPlateTex;
  }

  private applyCosmeticsToVehicle(vis: VehicleVisual): void {
    const cfg = this.paintShopConfig;
    const applyPaint = vis.isHero;
    const applyCustomExtras = vis.isHero || cfg.applyToFleet;

    if (applyPaint) {
      const finish = getPaintFinish(cfg.equippedPaint);
      vis.paintMat.color.set(finish.hex);
      vis.paintMat.metalness = finish.metalness;
      vis.paintMat.roughness = finish.roughness;
      vis.paintMat.clearcoat = finish.clearcoat;
      vis.paintMat.clearcoatRoughness = finish.clearcoatRoughness;
      vis.paintMat.iridescence = finish.iridescence ?? 0;
      vis.paintMat.iridescenceIOR = finish.iridescenceIOR ?? 1.35;
      vis.paintMat.envMapIntensity = finish.envMapIntensity ?? 1.5;
      if (vis.heroHaloMat) {
        vis.heroHaloMat.color.set(finish.haloColor);
      }
    } else if (cfg.applyToFleet) {
      // Enhance fleet cars with the equipped metallic clearcoat sheen while preserving their distinct lane color
      const finish = getPaintFinish(cfg.equippedPaint);
      vis.paintMat.color.set(vis.baseColor);
      vis.paintMat.metalness = Math.min(0.82, Math.max(0.35, finish.metalness * 0.85));
      vis.paintMat.roughness = Math.max(0.1, finish.roughness);
      vis.paintMat.iridescence = (finish.iridescence ?? 0) * 0.55;
      vis.paintMat.envMapIntensity = Math.max(1.4, (finish.envMapIntensity ?? 1.5) * 0.9);
    } else {
      vis.paintMat.color.set(vis.baseColor);
      vis.paintMat.metalness = 0.32;
      vis.paintMat.roughness = 0.17;
      vis.paintMat.iridescence = 0;
      vis.paintMat.envMapIntensity = 1.5;
    }

    // Apply custom rim style
    const rimMat = applyCustomExtras
      ? this.getRimMaterial(cfg.equippedRim)
      : this.sharedChromeMat;
    for (const rm of vis.rimMeshes) {
      rm.material = rimMat;
    }

    // Apply custom license plate texture to front & rear plates
    const plateTex = this.getLicensePlateTexture(applyCustomExtras);
    for (const pm of vis.plateMats) {
      pm.map = plateTex;
      pm.emissiveMap = plateTex;
      pm.needsUpdate = true;
    }

    // Rebuild fitted 3D decal overlays
    this.rebuildVehicleDecals(vis, applyCustomExtras ? cfg.equippedDecal : 'none');
  }

  private rebuildVehicleDecals(vis: VehicleVisual, decalId: string): void {
    while (vis.decalGroup.children.length > 0) {
      const child = vis.decalGroup.children[0] as THREE.Mesh;
      vis.decalGroup.remove(child);
      if (child.geometry) child.geometry.dispose();
      if (child.material && !Array.isArray(child.material)) {
        child.material.dispose();
      }
    }

    const texSet = this.getDecalTextures(decalId);
    if (!texSet) return;

    const makeDecalMat = (map: THREE.CanvasTexture): THREE.MeshStandardMaterial =>
      new THREE.MeshStandardMaterial({
        map,
        transparent: true,
        roughness: 0.22,
        metalness: 0.25,
        emissive: texSet.emissive ? new THREE.Color(0xffffff) : new THREE.Color(0x000000),
        emissiveMap: texSet.emissive ? map : null,
        emissiveIntensity: texSet.emissive ? 0.55 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        depthWrite: false,
      });

    const addTopPatch = (w: number, d: number, x: number, y: number) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), makeDecalMat(texSet.topMap));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(x, y, 0);
      mesh.raycast = () => {};
      vis.decalGroup.add(mesh);
    };

    const addSidePatches = (w: number, h: number, x: number, y: number, halfZ: number) => {
      if (!texSet.sideMap) return;
      const mat = makeDecalMat(texSet.sideMap);
      const left = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      left.position.set(x, y, halfZ);
      left.raycast = () => {};
      vis.decalGroup.add(left);

      const right = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat.clone());
      right.rotation.y = Math.PI;
      right.position.set(x, y, -halfZ);
      right.raycast = () => {};
      vis.decalGroup.add(right);
    };

    if (vis.modelType === 'sport') {
      // HoodScoop top (y=0.522) + RoofCap top (y=0.743) + Rear deck (y=0.483) + Flanks (z=±0.394)
      addTopPatch(0.46, 0.44, 0.36, 0.523);
      addTopPatch(0.48, 0.42, -0.13, 0.743);
      addSidePatches(1.32, 0.19, 0.0, 0.35, 0.394);
    } else if (vis.modelType === 'compact') {
      // Front hood (y=0.513) + RoofCap (y=0.793) + Flanks (z=±0.384)
      addTopPatch(0.42, 0.48, 0.54, 0.513);
      addTopPatch(0.62, 0.44, -0.11, 0.793);
      addSidePatches(1.24, 0.21, 0.0, 0.36, 0.384);
    } else {
      // Truck cab roof (y=0.893) + Cargo roof (y=1.053) + Cargo flanks (z=±0.415)
      addTopPatch(0.58, 0.56, 0.96, 0.893);
      addTopPatch(1.56, 0.62, -0.42, 1.053);
      addSidePatches(1.52, 0.34, -0.42, 0.76, 0.415);
    }
  }

  private spawnVehicleVisual(v: VehicleState): void {
    const template = this.modelTemplates[v.modelType] ?? this.modelTemplates.compact;
    const root = new THREE.Group();
    const bodyPivot = new THREE.Group();
    root.add(bodyPivot);

    // Photorealistic-toy automotive metallic-flake clearcoat paint
    const paintColor = new THREE.Color(v.color);
    const paintMat = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      metalness: v.isHero ? 0.42 : 0.32,
      roughness: v.isHero ? 0.12 : 0.17,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.52,
      reflectivity: 1.0,
      normalMap: this.metallicFlakeNormal,
      normalScale: new THREE.Vector2(0.08, 0.08),
      envMapIntensity: 1.5,
    });

    const rimMeshes: THREE.Mesh[] = [];

    if (template) {
      const clone = template.clone(true);
      clone.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          if (mat) {
            if (mat.name === 'CarPaint') {
              mesh.material = paintMat;
            } else if (mat.name === 'CargoPaint') {
              mesh.material = this.sharedCargoMat;
            } else if (mat.name === 'CarGlass') {
              mesh.material = this.sharedGlassMat;
            } else if (mat.name === 'CarRim') {
              mesh.material = this.sharedChromeMat;
              rimMeshes.push(mesh);
            } else if (mat.name === 'CarTrim') {
              mesh.material = this.sharedTrimMat;
            } else if (mat.name === 'CarTire') {
              mesh.material = this.sharedTireMat;
            }
          }
          mesh.userData.vehicleId = v.id;
        }
      });
      if (v.orientation === 'V') {
        clone.rotation.y = -Math.PI / 2;
      }
      bodyPivot.add(clone);
    } else {
      // Lightweight fallback chassis while GLBs stream in asynchronously
      const lenUnits = v.length === 3 ? 2.68 : 1.74;
      const bodyGeo = new THREE.BoxGeometry(
        v.orientation === 'H' ? lenUnits : 0.78,
        v.modelType === 'truck' ? 0.62 : 0.38,
        v.orientation === 'H' ? 0.78 : lenUnits
      );
      const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
      bodyMesh.position.y = v.modelType === 'truck' ? 0.34 : 0.24;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      bodyMesh.userData.vehicleId = v.id;
      bodyPivot.add(bodyMesh);

      const cabinGeo = new THREE.BoxGeometry(
        v.orientation === 'H' ? lenUnits * 0.52 : 0.62,
        0.22,
        v.orientation === 'H' ? 0.62 : lenUnits * 0.52
      );
      const cabinMesh = new THREE.Mesh(cabinGeo, this.sharedGlassMat);
      cabinMesh.position.y = v.modelType === 'truck' ? 0.72 : 0.5;
      cabinMesh.userData.vehicleId = v.id;
      bodyPivot.add(cabinMesh);
    }

    // Fitted 3D racing stripes & vinyl decals group
    const decalGroup = new THREE.Group();
    if (v.orientation === 'V') {
      decalGroup.rotation.y = -Math.PI / 2;
    }
    bodyPivot.add(decalGroup);

    // Emissive Headlights (front +X for H, +Z for V), volumetric beam cones, floor light pools, Taillights & Chrome bumper trim
    const headMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfff3d6,
      emissiveIntensity: v.isHero ? 2.7 : 2.0,
      roughness: 0.08,
    });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0xff2233,
      emissive: 0xff1e33,
      emissiveIntensity: v.isHero ? 2.3 : 1.6,
      roughness: 0.12,
    });
    const headBeamMat = new THREE.MeshBasicMaterial({
      map: this.headlightBeamTex,
      color: 0xfff4cc,
      transparent: true,
      opacity: v.isHero ? 0.16 : 0.08,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const headPoolMat = new THREE.MeshBasicMaterial({
      map: this.headlightPoolTex,
      color: 0xfff5db,
      transparent: true,
      opacity: 0.06,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const tailPoolMat = new THREE.MeshBasicMaterial({
      map: this.taillightPoolTex,
      color: 0xff2a3c,
      transparent: true,
      opacity: 0.05,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const halfLen = v.length === 3 ? 1.34 : 0.87;
    const lampY = v.modelType === 'truck' ? 0.27 : 0.24;
    const lampGroup = new THREE.Group();
    const headGeo = new THREE.BoxGeometry(0.05, 0.08, 0.16);
    const tailGeo = new THREE.BoxGeometry(0.05, 0.075, 0.22);
    const beamGeo = new THREE.ConeGeometry(0.24, 1.32, 16, 1, true);
    beamGeo.rotateZ(Math.PI / 2);

    // Crisp chrome front & rear bumper trim strips
    const bumperGeo = new THREE.BoxGeometry(0.045, 0.045, 0.64);
    const frontBumper = new THREE.Mesh(bumperGeo, this.sharedChromeMat);
    frontBumper.position.set(halfLen + 0.015, 0.16, 0);
    frontBumper.userData.vehicleId = v.id;
    lampGroup.add(frontBumper);

    const rearBumper = new THREE.Mesh(bumperGeo, this.sharedChromeMat);
    rearBumper.position.set(-halfLen - 0.015, 0.16, 0);
    rearBumper.userData.vehicleId = v.id;
    lampGroup.add(rearBumper);

    // Custom 3D Front & Rear License Plates (visible in gameplay, Paint Shop & Photo Mode)
    const plateMats: THREE.MeshStandardMaterial[] = [];
    const initPlateTex = this.getLicensePlateTexture(v.isHero || this.paintShopConfig.applyToFleet);
    const plateW = 0.34;
    const plateH = 0.088;
    const plateBezelGeo = new THREE.BoxGeometry(0.014, plateH + 0.014, plateW + 0.014);
    const plateFaceGeo = new THREE.PlaneGeometry(plateW, plateH);
    const plateY = v.modelType === 'truck' ? 0.22 : 0.205;

    const addLicensePlate = (isFront: boolean) => {
      const sign = isFront ? 1 : -1;
      const bezel = new THREE.Mesh(plateBezelGeo, this.sharedTrimMat);
      bezel.position.set(sign * (halfLen + 0.028), plateY, 0);
      bezel.userData.vehicleId = v.id;
      lampGroup.add(bezel);

      const plateMat = new THREE.MeshStandardMaterial({
        map: initPlateTex,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: initPlateTex,
        emissiveIntensity: 0.24,
        roughness: 0.22,
        metalness: 0.28,
      });
      plateMats.push(plateMat);

      const face = new THREE.Mesh(plateFaceGeo, plateMat);
      face.position.set(sign * (halfLen + 0.0365), plateY, 0);
      face.rotation.y = isFront ? Math.PI / 2 : -Math.PI / 2;
      face.userData.vehicleId = v.id;
      lampGroup.add(face);
    };
    addLicensePlate(true);
    addLicensePlate(false);

    for (const side of [-0.24, 0.24]) {
      const hl = new THREE.Mesh(headGeo, headMat);
      hl.position.set(halfLen, lampY, side);
      lampGroup.add(hl);

      const beam = new THREE.Mesh(beamGeo, headBeamMat);
      beam.position.set(halfLen + 0.66, lampY - 0.06, side);
      beam.rotation.z = -0.09;
      beam.raycast = () => {};
      lampGroup.add(beam);

      const tl = new THREE.Mesh(tailGeo, tailMat);
      tl.position.set(-halfLen, lampY, side);
      lampGroup.add(tl);
    }

    // Projected additive headlight floor pool illuminating the epoxy floor ahead of the car
    const headPool = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.48), headPoolMat);
    headPool.rotation.x = -Math.PI / 2;
    headPool.position.set(halfLen + 1.12, 0.021, 0);
    headPool.raycast = () => {};
    lampGroup.add(headPool);

    // Glowing red taillight floor spill behind the rear bumper
    const tailPool = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.05), tailPoolMat);
    tailPool.rotation.x = -Math.PI / 2;
    tailPool.position.set(-halfLen - 0.34, 0.02, 0);
    tailPool.raycast = () => {};
    lampGroup.add(tailPool);

    if (v.orientation === 'V') {
      lampGroup.rotation.y = -Math.PI / 2;
    }
    bodyPivot.add(lampGroup);

    // Soft ambient-occlusion contact shadow directly under vehicle
    const aoPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(v.length * 1.04, 0.96),
      new THREE.MeshBasicMaterial({
        map: this.contactShadowTex,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      })
    );
    aoPlane.rotation.x = -Math.PI / 2;
    if (v.orientation === 'V') {
      aoPlane.rotation.z = Math.PI / 2;
    }
    aoPlane.position.y = 0.011;
    aoPlane.raycast = () => {};
    root.add(aoPlane);

    // Hero pulsing underglow ring
    let heroHaloMat: THREE.MeshBasicMaterial | undefined;
    if (v.isHero) {
      heroHaloMat = new THREE.MeshBasicMaterial({
        color: 0xff3b4e,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const halo = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.57, 32), heroHaloMat);
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.017;
      halo.scale.set(1.68, 0.98, 1);
      halo.name = 'HeroHalo';
      halo.raycast = () => {};
      root.add(halo);
    }

    const pos = this.vehicleCenterWorld(v);
    root.position.set(pos.x, 0, pos.z);
    this.levelGroup.add(root);

    const vis: VehicleVisual = {
      id: v.id,
      root,
      bodyPivot,
      targetX: pos.x,
      targetZ: pos.z,
      curX: pos.x,
      curZ: pos.z,
      velAxis: 0,
      prevVelAxis: 0,
      tiltAngle: 0,
      tiltVel: 0,
      squashTimer: 0,
      warpAnim: 0,
      rewindAnim: 0,
      isDrivingOut: false,
      driveOutSpeed: 0,
      exhaustTimer: 0,
      orientation: v.orientation,
      length: v.length,
      modelType: v.modelType,
      isHero: v.isHero,
      baseColor: v.color,
      paintMat,
      rimMeshes,
      decalGroup,
      plateMats,
      heroHaloMat,
      headLightMat: headMat,
      tailLightMat: tailMat,
      headBeamMat,
      headPoolMat,
      tailPoolMat,
      flashPhase: (this.vehicleVisuals.size * 0.55) % (Math.PI * 2),
      oilSlideTimer: 0,
      oilDriftSign: 1,
      oilDriftPhase: 0,
      oilSprayTimer: 0,
      yawAngle: 0,
      rollAngle: 0,
      lateralDrift: 0,
      isOilCommit: false,
    };
    this.vehicleVisuals.set(v.id, vis);
    this.applyCosmeticsToVehicle(vis);
  }

  public syncVehicles(
    vehicles: VehicleState[],
    moveResult?: MoveResult,
    movedId?: string,
    rewindInfo?: MoveSnapshot
  ): void {
    this.currentVehicles = vehicles;
    for (const v of vehicles) {
      const vis = this.vehicleVisuals.get(v.id);
      if (!vis) continue;
      const pos = this.vehicleCenterWorld(v);
      const axisDelta = vis.orientation === 'H' ? pos.x - vis.curX : pos.z - vis.curZ;
      vis.targetX = pos.x;
      vis.targetZ = pos.z;

      if (rewindInfo && rewindInfo.movedVehicleId === v.id) {
        vis.isOilCommit = false;
        vis.oilSlideTimer = 0;
        vis.velAxis = 0;
        if (rewindInfo.wasWarped && rewindInfo.warpFrom && rewindInfo.warpTo) {
          const ch = rewindInfo.warpChannel ?? 0;
          const colHex = PORTAL_COLORS[ch];
          this.particles.spawnRewindPulse(
            this.gridToWorldX(rewindInfo.warpTo.col),
            this.gridToWorldZ(rewindInfo.warpTo.row),
            colHex
          );
          this.particles.spawnRewindPulse(
            this.gridToWorldX(rewindInfo.warpFrom.col),
            this.gridToWorldZ(rewindInfo.warpFrom.row),
            0xa855f7
          );
          // Snap back through the portal with reverse pop animation
          vis.curX = pos.x;
          vis.curZ = pos.z;
          vis.root.position.set(pos.x, 0, pos.z);
          vis.warpAnim = 0.85;
          vis.rewindAnim = 1.0;
        } else {
          this.particles.spawnRewindPulse(pos.x, pos.z, 0xa855f7);
          vis.rewindAnim = 1.0;
        }
        continue;
      }

      if (movedId === v.id && moveResult) {
        if (moveResult.warped && moveResult.warpFrom && moveResult.warpTo) {
          const ch = moveResult.warpChannel ?? 0;
          const colHex = PORTAL_COLORS[ch];
          const fromX = this.gridToWorldX(moveResult.warpFrom.col);
          const fromZ = this.gridToWorldZ(moveResult.warpFrom.row);
          const toX = this.gridToWorldX(moveResult.warpTo.col);
          const toZ = this.gridToWorldZ(moveResult.warpTo.row);

          this.particles.spawnPortalWarpBurst(fromX, fromZ, colHex);
          this.particles.spawnPortalWarpBurst(toX, toZ, colHex);
          this.pulsePortalAt(moveResult.warpFrom.row, moveResult.warpFrom.col, 1.3);
          this.pulsePortalAt(moveResult.warpTo.row, moveResult.warpTo.col, 1.3);
          this.triggerShake(0.24, 0.3);

          vis.curX = pos.x;
          vis.curZ = pos.z;
          vis.velAxis = 0;
          vis.isOilCommit = false;
          vis.root.position.set(pos.x, 0, pos.z);
          vis.warpAnim = 1.0;
          vis.squashTimer = 1.0;

          if (!moveResult.won) {
            this.triggerPortalWarpCinematic(pos.x, pos.z);
          }
        } else if (moveResult.slippedOnOil || moveResult.passedOilSlick) {
          // Slippery hydroplane momentum surge + fishtail wobble!
          vis.isOilCommit = true;
          vis.oilSlideTimer = moveResult.slippedOnOil ? 1.0 : 0.68;
          vis.oilDriftSign = Math.random() < 0.5 ? 1 : -1;
          vis.oilDriftPhase = 0;
          vis.oilSprayTimer = 0;
          const dirSign = axisDelta >= 0 ? 1 : -1;
          const launchBoost = moveResult.slippedOnOil ? 9.5 : 6.2;
          vis.velAxis = dirSign * Math.max(Math.abs(vis.velAxis) * 1.25, launchBoost);
          vis.squashTimer = 0.65;
        } else {
          vis.isOilCommit = false;
          // Crisp weighty launch nudge for non-oil slides
          const dirSign = axisDelta >= 0 ? 1 : -1;
          if (Math.abs(axisDelta) > 0.08) {
            const weightFactor = vis.modelType === 'sport' ? 4.8 : vis.modelType === 'truck' ? 3.2 : 4.0;
            vis.velAxis = dirSign * Math.max(Math.abs(vis.velAxis), weightFactor);
          }
          vis.squashTimer = 0.85;
        }
        if (moveResult.won && v.isHero) {
          this.triggerHeroExitAnimation(vis);
        }
      }
    }
  }

  private pulsePortalAt(row: number, col: number, strength = 1.0): void {
    for (const pv of this.portalVisuals.values()) {
      if (pv.row === row && pv.col === col) {
        pv.pulseTimer = Math.max(pv.pulseTimer, strength);
      }
    }
  }

  public applyPortalSwap(swapPhase: 0 | 1, animate: boolean): void {
    this.currentSwapPhase = swapPhase;
    if (!this.currentLevel) return;
    const links = getActivePortalLinks(this.currentLevel.portals, swapPhase);
    const moteConfigs: Array<{ x: number; z: number; color: number }> = [];

    for (const link of links) {
      const pv = this.portalVisuals.get(link.pad.id);
      if (!pv) continue;
      pv.channel = link.activeChannel;
      const colHex = PORTAL_COLORS[link.activeChannel];
      pv.glowMat.color.setHex(colHex);
      pv.glowMat.emissive.setHex(colHex);
      pv.coreMat.color.setHex(colHex);
      pv.vortexMat.color.setHex(colHex);
      pv.rimShroudMat.color.setHex(colHex);
      pv.pointLight.color.setHex(colHex);
      if (animate) {
        pv.pulseTimer = 1.35;
      }
      moteConfigs.push({
        x: this.gridToWorldX(link.pad.col),
        z: this.gridToWorldZ(link.pad.row),
        color: colHex,
      });
    }

    this.particles.setPortalMotes(moteConfigs);

    if (animate && this.currentLevel.portals.length >= 4) {
      const [p0, p1, p2, p3] = this.currentLevel.portals;
      this.particles.spawnPortalSwapArc(
        this.gridToWorldX(p1.col),
        this.gridToWorldZ(p1.row),
        this.gridToWorldX(p3.col),
        this.gridToWorldZ(p3.row),
        PORTAL_COLORS[0]
      );
      this.particles.spawnPortalSwapArc(
        this.gridToWorldX(p0.col),
        this.gridToWorldZ(p0.row),
        this.gridToWorldX(p2.col),
        this.gridToWorldZ(p2.row),
        PORTAL_COLORS[1]
      );
      this.underTrimPulse = 1.0;
      this.triggerShake(0.32, 0.38);
    }
  }

  private triggerHeroExitAnimation(vis: VehicleVisual): void {
    this.exitGateOpen = true;
    vis.isDrivingOut = true;
    vis.driveOutSpeed = 3.2;
    this.victoryFlashTimer = 2.8;
    this.victoryWave2Timer = 0.32;
    this.victoryExitZ = vis.targetZ;
    this.victoryFlashLight.position.set(this.gridSize / 2 + 0.5, 2.0, vis.targetZ);
    this.underTrimPulse = 1.15;
    this.triggerShake(0.16, 0.28);
    this.particles.spawnVictoryConfetti(this.gridSize / 2 + 0.35, vis.targetZ, 88);
    this.triggerVictoryCinematic(vis.id, this.gridSize / 2 + 0.65, vis.targetZ);
  }

  public setExternalPaused(paused: boolean): void {
    this.externalPaused = paused;
    if (paused) {
      if (this.draggingId) {
        this.draggingId = null;
        this.hitDragBound = null;
        this.dragPreviewDelta = 0;
        this.railHighlight.visible = false;
        this.canvas.style.cursor = 'default';
        this.callbacks.onVehicleRelease?.();
      }
      this.orbitControls.enabled = false;
    } else if (this.photoModeActive) {
      this.orbitControls.enabled = true;
    }
  }

  public showHint(vehicleId: string, delta: number): void {
    const v = this.currentVehicles.find((item) => item.id === vehicleId);
    if (!v || delta === 0) {
      this.clearHint();
      return;
    }
    this.hintVehicleId = vehicleId;
    const base = this.vehicleCenterWorld(v);
    const stepDir = delta > 0 ? 1 : -1;
    const targetOffset = delta / 2;
    const span = v.length + Math.abs(delta);
    const strip = this.hintGroup.getObjectByName('hintStrip') as THREE.Mesh | undefined;
    if (strip) {
      if (v.orientation === 'H') {
        strip.rotation.y = 0;
        strip.scale.set(span - 0.08, 1, 1);
      } else {
        strip.rotation.y = Math.PI / 2;
        strip.scale.set(span - 0.08, 1, 1);
      }
    }
    if (v.orientation === 'H') {
      this.hintBasePos.set(base.x + targetOffset, 0, base.z);
      this.hintArrowDir.set(stepDir, 0, 0);
      this.hintArrow.rotation.set(0, stepDir > 0 ? 0 : Math.PI, 0);
    } else {
      this.hintBasePos.set(base.x, 0, base.z + targetOffset);
      this.hintArrowDir.set(0, 0, stepDir);
      this.hintArrow.rotation.set(0, stepDir > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
    }
    this.hintGroup.position.copy(this.hintBasePos);
    this.hintArrow.position.set(this.hintArrowDir.x * 0.25, 1.05, this.hintArrowDir.z * 0.25);
    this.hintGroup.visible = true;
  }

  public isDragging(): boolean {
    return this.draggingId !== null;
  }

  public clearHint(): void {
    this.hintVehicleId = null;
    if (this.hintGroup) {
      this.hintGroup.visible = false;
    }
  }

  public setInputEnabled(enabled: boolean): void {
    this.inputEnabled = enabled;
    if (!enabled) {
      this.draggingId = null;
      this.railHighlight.visible = false;
    }
  }

  public setTitleOrbitMode(orbit: boolean): void {
    this.titleOrbitMode = orbit;
    if (orbit) {
      this.cancelCinematicCamera(false);
    }
  }

  public setEditorMode(active: boolean): void {
    this.editorMode = active;
    if (!active) {
      this.editorGhost.visible = false;
      this.editorHoverCell = null;
      this.canvas.style.cursor = 'default';
    } else {
      this.cancelCinematicCamera(false);
      this.draggingId = null;
      this.railHighlight.visible = false;
      this.clearHint();
    }
  }

  public setEditorTool(cfg: EditorToolConfig): void {
    this.editorTool = { ...cfg };
    if (this.editorHoverCell) {
      this.updateEditorGhost(this.editorHoverCell.row, this.editorHoverCell.col);
    }
  }

  private updateEditorGhost(row: number, col: number): void {
    if (!this.editorMode) {
      this.editorGhost.visible = false;
      return;
    }
    const tool = this.editorTool.tool;
    const mat = this.editorGhost.material as THREE.MeshStandardMaterial;

    let spanX = 0.92;
    let spanZ = 0.92;
    let centerX = this.gridToWorldX(col);
    let centerZ = this.gridToWorldZ(row);
    let height = 0.34;
    let colorHex = 0x22ff99;

    if (tool === 'hero' || tool === 'compact' || tool === 'truck') {
      const len = tool === 'truck' ? 3 : 2;
      const ori = tool === 'hero' ? 'H' : this.editorTool.orientation;
      if (ori === 'H') {
        const clampedCol = Math.min(col, this.gridSize - len);
        spanX = len - 0.1;
        spanZ = 0.84;
        centerX = this.gridToWorldX(clampedCol + (len - 1) / 2);
        centerZ = this.gridToWorldZ(row);
      } else {
        const clampedRow = Math.min(row, this.gridSize - len);
        spanX = 0.84;
        spanZ = len - 0.1;
        centerX = this.gridToWorldX(col);
        centerZ = this.gridToWorldZ(clampedRow + (len - 1) / 2);
      }
      height = tool === 'truck' ? 0.56 : 0.42;
      colorHex = tool === 'hero' ? 0xff3b4e : new THREE.Color(this.editorTool.color).getHex();
    } else if (tool === 'portal_0') {
      height = 0.14;
      colorHex = PORTAL_COLORS[0];
    } else if (tool === 'portal_1') {
      height = 0.14;
      colorHex = PORTAL_COLORS[1];
    } else if (tool === 'oneway') {
      height = 0.1;
      colorHex = 0xfacc15;
    } else if (tool === 'oil_slick') {
      height = 0.08;
      colorHex = 0x6366f1;
    } else if (tool === 'security_gate') {
      height = 0.42;
      colorHex = 0xef4444;
    } else if (tool === 'hazard_cone') {
      height = 0.44;
      colorHex = 0xff6b00;
    } else if (tool === 'erase') {
      height = 0.18;
      colorHex = 0xff3b4e;
    }

    this.editorGhost.visible = true;
    this.editorGhost.scale.set(spanX, height / 0.34, spanZ);
    this.editorGhost.position.set(centerX, height / 2 + 0.02, centerZ);
    mat.color.setHex(colorHex);
    mat.emissive.setHex(colorHex);
  }

  private getPointerNDC(clientX: number, clientY: number): THREE.Vector2 {
    const rect = this.canvas.getBoundingClientRect();
    return new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
  }

  private raycastFloor(ndc: THREE.Vector2): THREE.Vector3 | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const out = new THREE.Vector3();
    const hit = this.raycaster.ray.intersectPlane(this.floorPlane, out);
    if (!hit) return null;
    this.garagePivot.updateMatrixWorld();
    return this.garagePivot.worldToLocal(out);
  }

  private raycastVehicle(ndc: THREE.Vector2): string | null {
    this.raycaster.setFromCamera(ndc, this.camera);
    const roots = Array.from(this.vehicleVisuals.values()).map((v) => v.root);
    const hits = this.raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      const id = hit.object.userData?.vehicleId;
      if (typeof id === 'string') return id;
    }
    return null;
  }

  private bindPointerEvents(): void {
    const onPointerDown = (e: PointerEvent) => {
      if (this.externalPaused || this.photoModeActive) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const ndc = this.getPointerNDC(e.clientX, e.clientY);

      if (this.editorMode) {
        const floorPt = this.raycastFloor(ndc);
        if (!floorPt) return;
        const cell = this.worldToGridCell(floorPt.x, floorPt.z);
        if (cell && this.callbacks.onEditorCellClick) {
          this.callbacks.onEditorCellClick(cell.row, cell.col);
        }
        return;
      }

      if (!this.inputEnabled || !this.currentLevel) return;

      // Immediately release portal-warp cinematic swoop if the player starts dragging
      if (this.cinematicMode === 'portal_warp') {
        this.cancelCinematicCamera(false);
      }

      const vid = this.raycastVehicle(ndc);
      if (!vid) return;

      const floorPt = this.raycastFloor(ndc);
      if (!floorPt) return;

      this.draggingId = vid;
      this.dragStartLocal.copy(floorPt);
      this.dragPreviewDelta = 0;
      this.lastDragIntStep = 0;
      this.hitDragBound = null;
      this.dragBounds = getVehicleSlideBounds(
        this.currentLevel,
        this.currentVehicles,
        this.currentSwapPhase,
        vid,
        this.currentHazardState
      );

      this.showSlideRail(vid);
      const selectedVis = this.vehicleVisuals.get(vid);
      if (selectedVis) {
        this.callbacks.onVehicleSelect?.(selectedVis.modelType, selectedVis.isHero);
      }
      this.canvas.setPointerCapture(e.pointerId);
      this.canvas.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.externalPaused) return;
      const ndc = this.getPointerNDC(e.clientX, e.clientY);

      if (this.editorMode) {
        const floorPt = this.raycastFloor(ndc);
        if (floorPt) {
          const cell = this.worldToGridCell(floorPt.x, floorPt.z);
          this.editorHoverCell = cell;
          if (cell) {
            this.updateEditorGhost(cell.row, cell.col);
            this.canvas.style.cursor = 'crosshair';
          } else {
            this.editorGhost.visible = false;
            this.canvas.style.cursor = 'default';
          }
        }
        return;
      }

      if (!this.inputEnabled || !this.currentLevel) return;

      if (!this.draggingId) {
        const hover = this.raycastVehicle(ndc);
        this.hoveredId = hover;
        this.canvas.style.cursor = hover ? 'grab' : 'default';
        return;
      }

      const floorPt = this.raycastFloor(ndc);
      if (!floorPt) return;

      const vis = this.vehicleVisuals.get(this.draggingId);
      if (!vis) return;

      const rawDelta =
        vis.orientation === 'H'
          ? floorPt.x - this.dragStartLocal.x
          : floorPt.z - this.dragStartLocal.z;

      const clamped = THREE.MathUtils.clamp(
        rawDelta,
        this.dragBounds.minDelta,
        this.dragBounds.maxDelta
      );
      const deltaVel = Math.abs(clamped - this.dragPreviewDelta);
      this.dragPreviewDelta = clamped;
      this.callbacks.onVehicleDragSpeed?.(Math.min(1, deltaVel * 6.5));

      // Detect crisp tire-stop / bumper contact against locked security gates, obstacles, or garage walls
      const vState = this.currentVehicles.find((item) => item.id === this.draggingId);
      if (rawDelta > this.dragBounds.maxDelta + 0.09 && this.dragBounds.posPortalStep === null) {
        if (this.hitDragBound !== 'max') {
          this.hitDragBound = 'max';
          const nextRow = vState
            ? vState.orientation === 'V'
              ? vState.row + vState.length + this.dragBounds.maxDelta
              : vState.row
            : -1;
          const nextCol = vState
            ? vState.orientation === 'H'
              ? vState.col + vState.length + this.dragBounds.maxDelta
              : vState.col
            : -1;
          const hitGate =
            vState &&
            nextRow >= 0 &&
            nextRow < this.gridSize &&
            nextCol >= 0 &&
            nextCol < this.gridSize &&
            isBlockedBySecurityGate(
              this.currentLevel,
              this.currentVehicles,
              this.currentHazardState.moves,
              nextRow,
              nextCol
            );
          if (hitGate) {
            this.flashSecurityGateAt(nextRow, nextCol);
            this.callbacks.onSecurityGateBump?.();
            this.triggerShake(0.08, 0.16);
          } else {
            const isWall = vState
              ? vState.orientation === 'H'
                ? vState.col + vState.length + this.dragBounds.maxDelta >= this.gridSize
                : vState.row + vState.length + this.dragBounds.maxDelta >= this.gridSize
              : false;
            this.callbacks.onObstacleBump?.(isWall);
            this.triggerShake(0.045, 0.11);
          }
        }
      } else if (rawDelta < this.dragBounds.minDelta - 0.09 && this.dragBounds.negPortalStep === null) {
        if (this.hitDragBound !== 'min') {
          this.hitDragBound = 'min';
          const nextRow = vState
            ? vState.orientation === 'V'
              ? vState.row + this.dragBounds.minDelta - 1
              : vState.row
            : -1;
          const nextCol = vState
            ? vState.orientation === 'H'
              ? vState.col + this.dragBounds.minDelta - 1
              : vState.col
            : -1;
          const hitGate =
            vState &&
            nextRow >= 0 &&
            nextRow < this.gridSize &&
            nextCol >= 0 &&
            nextCol < this.gridSize &&
            isBlockedBySecurityGate(
              this.currentLevel,
              this.currentVehicles,
              this.currentHazardState.moves,
              nextRow,
              nextCol
            );
          if (hitGate) {
            this.flashSecurityGateAt(nextRow, nextCol);
            this.callbacks.onSecurityGateBump?.();
            this.triggerShake(0.08, 0.16);
          } else {
            const isWall = vState
              ? vState.orientation === 'H'
                ? vState.col + this.dragBounds.minDelta <= 0
                : vState.row + this.dragBounds.minDelta <= 0
              : false;
            this.callbacks.onObstacleBump?.(isWall);
            this.triggerShake(0.045, 0.11);
          }
        }
      } else if (
        rawDelta < this.dragBounds.maxDelta - 0.05 &&
        rawDelta > this.dragBounds.minDelta + 0.05
      ) {
        this.hitDragBound = null;
      }

      const intStep = Math.round(clamped);
      if (intStep !== this.lastDragIntStep) {
        this.lastDragIntStep = intStep;
        this.callbacks.onSlideStepTick();
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (this.externalPaused || this.editorMode || !this.draggingId) return;
      const vid = this.draggingId;
      const rawSteps = Math.round(this.dragPreviewDelta);

      this.draggingId = null;
      this.hitDragBound = null;
      this.railHighlight.visible = false;
      this.canvas.style.cursor = 'default';
      this.callbacks.onVehicleRelease?.();
      if (this.canvas.hasPointerCapture(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }

      if (rawSteps !== 0) {
        const res = this.callbacks.onCommitMove(vid, rawSteps);
        if (res && !res.moved && res.blockedByGate) {
          this.triggerShake(0.09, 0.16);
          this.callbacks.onSecurityGateBump?.();
        } else if (res && !res.moved && res.blockedByOneWay) {
          this.triggerShake(0.08, 0.14);
          this.callbacks.onBlocked();
        }
      } else if (Math.abs(this.dragPreviewDelta) > 0.15) {
        this.triggerShake(0.07, 0.14);
        this.callbacks.onBlocked();
      }
      this.dragPreviewDelta = 0;
    };

    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.canvas.addEventListener('pointermove', onPointerMove);
    this.canvas.addEventListener('pointerup', onPointerUp);
    this.canvas.addEventListener('pointercancel', onPointerUp);
  }

  private showSlideRail(vehicleId: string): void {
    const v = this.currentVehicles.find((item) => item.id === vehicleId);
    if (!v) return;
    const span = v.length + (this.dragBounds.maxDelta - this.dragBounds.minDelta);
    const centerOffset = (this.dragBounds.maxDelta + this.dragBounds.minDelta) / 2;
    const base = this.vehicleCenterWorld(v);

    this.railHighlight.visible = true;
    if (v.orientation === 'H') {
      this.railHighlight.rotation.y = 0;
      this.railHighlight.scale.set(span - 0.12, 1, 1);
      this.railHighlight.position.set(base.x + centerOffset, 0.02, base.z);
    } else {
      this.railHighlight.rotation.y = Math.PI / 2;
      this.railHighlight.scale.set(span - 0.12, 1, 1);
      this.railHighlight.position.set(base.x, 0.02, base.z + centerOffset);
    }
  }

  public handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    if (w <= 0 || h <= 0) return;

    const aspect = w / h;
    this.camera.aspect = aspect;

    const baseDist = aspect < 1.0 ? 22.8 / Math.max(0.28, aspect) : aspect < 1.35 ? 19.8 : 17.6;
    this.camera.userData.baseDist = baseDist;
    this.camera.updateProjectionMatrix();

    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
    this.crispGradePass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  }

  public update(dt: number): void {
    if (this.photoModeActive) {
      this.updatePhotoMode(dt);
      return;
    }
    this.elapsed += dt;

    // Smooth Day Studio <-> Evening Garage lighting transition
    if (Math.abs(this.eveningFactor - this.eveningTarget) > 0.001) {
      this.eveningFactor = THREE.MathUtils.lerp(
        this.eveningFactor,
        this.eveningTarget,
        Math.min(1, dt * 4.2)
      );
      if (Math.abs(this.eveningFactor - this.eveningTarget) <= 0.002) {
        this.eveningFactor = this.eveningTarget;
      }
    }
    const ef = this.eveningFactor;

    // Collect active vehicle headlight beams for floating dust motes (reuses pre-allocated array)
    let beamCount = 0;
    for (const vis of this.vehicleVisuals.values()) {
      const halfLen = vis.length === 3 ? 1.34 : 0.87;
      const fwdX = vis.orientation === 'H' ? 1 : 0;
      const fwdZ = vis.orientation === 'V' ? 1 : 0;
      const lampY = vis.modelType === 'truck' ? 0.27 : 0.24;
      let src = this.headlightSources[beamCount];
      if (!src) {
        src = { x: 0, y: 0, z: 0, dirX: 1, dirZ: 0, isHero: false, isDragging: false };
        this.headlightSources.push(src);
      }
      src.x = vis.root.position.x + fwdX * halfLen;
      src.y = vis.root.position.y + lampY;
      src.z = vis.root.position.z + fwdZ * halfLen;
      src.dirX = fwdX;
      src.dirZ = fwdZ;
      src.isHero = vis.isHero;
      src.isDragging = this.draggingId === vis.id;
      beamCount++;
    }
    this.headlightSources.length = beamCount;

    const flicker = this.atmosphere.update(dt, this.elapsed, ef, this.headlightSources);

    this.hemiLight.intensity = THREE.MathUtils.lerp(1.12, 0.44, ef) * flicker.ambientDip;
    this.hemiLight.color.lerpColors(this.dayHemiSky, this.nightHemiSky, ef);
    this.hemiLight.groundColor.lerpColors(this.dayHemiGround, this.nightHemiGround, ef);
    this.sunLight.intensity = THREE.MathUtils.lerp(2.45, 0.56, ef) * flicker.ambientDip;
    this.sunLight.color.lerpColors(this.daySunColor, this.nightSunColor, ef);
    this.rimLight.intensity = THREE.MathUtils.lerp(1.1, 0.58, ef);
    this.frontFillLight.intensity = THREE.MathUtils.lerp(0.52, 0.16, ef);
    this.exitBounceLight.intensity = THREE.MathUtils.lerp(3.6, 5.2, ef);
    this.scene.environmentIntensity = THREE.MathUtils.lerp(0.88, 0.42, ef);
    if (this.scene.background instanceof THREE.Color) {
      this.scene.background.lerpColors(this.dayBgColor, this.nightBgColor, ef);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerpColors(this.dayBgColor, this.nightBgColor, ef);
      this.scene.fog.density = THREE.MathUtils.lerp(0.0135, 0.02, ef);
    }
    const baseFixtureIntensity = THREE.MathUtils.lerp(2.6, 0.55, ef);
    if (this.fixtureGlowMat) {
      this.fixtureGlowMat.emissiveIntensity = baseFixtureIntensity * flicker.tubeA;
    }
    if (this.fixtureGlowMatB) {
      this.fixtureGlowMatB.emissiveIntensity = baseFixtureIntensity * flicker.tubeB;
    }
    this.bloomPass.strength = THREE.MathUtils.lerp(0.18, 0.34, ef);
    this.bloomPass.threshold = THREE.MathUtils.lerp(1.85, 1.35, ef);

    // Smooth Portal Gravity Shift 90° board rotation with cubic ease-in-out
    if (this.gravityAnimating) {
      this.gravityAnimElapsed += dt;
      const t = Math.min(1, this.gravityAnimElapsed / this.gravityAnimDuration);
      const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      this.gravityCurrentAngle = THREE.MathUtils.lerp(
        this.gravityStartAngle,
        this.gravityTargetAngle,
        eased
      );
      this.garagePivot.rotation.y = this.gravityCurrentAngle;
      // Subtle anti-gravity float arc during rotation
      this.garagePivot.position.y = Math.sin(t * Math.PI) * 0.16;
      if (t >= 1) {
        this.gravityAnimating = false;
        this.gravityCurrentAngle = this.gravityQuarterTurns * (Math.PI / 2);
        this.garagePivot.rotation.y = this.gravityCurrentAngle;
        this.garagePivot.position.y = 0;
      }
      this.garagePivot.updateMatrixWorld();
    }

    // Camera framing + Dynamic Cinematic Camera (portal warp swoop, victory orbit & paint shop showcase) + damped trauma shake
    const baseDist = ((this.camera.userData.baseDist as number) || 17.6) + (this.editorMode ? 1.8 : 0);
    if (this.rewindCamPulse > 0) {
      this.rewindCamPulse = Math.max(0, this.rewindCamPulse - dt * 3.8);
    }
    if (this.gravityCamPulse > 0) {
      this.gravityCamPulse = Math.max(0, this.gravityCamPulse - dt * 1.9);
    }
    const dist =
      baseDist -
      Math.sin(this.rewindCamPulse * Math.PI) * 0.45 +
      Math.sin(this.gravityCamPulse * Math.PI) * 0.72;

    const defaultAzimuth = this.titleOrbitMode
      ? Math.PI * 0.25 + Math.sin(this.elapsed * 0.35) * 0.18
      : Math.PI * 0.25;
    const defaultElev = this.titleOrbitMode ? 0.72 : this.editorMode ? 0.86 : 0.78;
    const defaultCamPos = new THREE.Vector3(
      Math.cos(defaultAzimuth) * Math.cos(defaultElev) * dist + 0.35,
      Math.sin(defaultElev) * dist,
      Math.sin(defaultAzimuth) * Math.cos(defaultElev) * dist + 0.25
    );
    const defaultLookAt = new THREE.Vector3(0.32, 0, 0.12);

    let desiredCamPos = defaultCamPos;
    let desiredLookAt = defaultLookAt;
    let camLerpSpeed = 5.5;

    if (this.cinematicMode === 'paint_shop') {
      this.cinematicTimer += dt;
      let heroVis: VehicleVisual | undefined;
      for (const v of this.vehicleVisuals.values()) {
        if (v.isHero) {
          heroVis = v;
          break;
        }
      }
      this.garagePivot.updateMatrixWorld();
      const focusLocal = heroVis
        ? new THREE.Vector3(heroVis.curX, 0.38, heroVis.curZ)
        : new THREE.Vector3(0, 0.38, 0);
      const focusWorld = focusLocal.applyMatrix4(this.garagePivot.matrixWorld);
      const showcaseAzimuth = Math.PI * 0.22 + Math.sin(this.cinematicTimer * 0.55) * 0.55;
      const showcaseElev = 0.44;
      const showcaseDist = 7.4;

      // Offset lookAt to camera-right so the Hero Car sits cleanly centered in the open left half beside the Paint Shop drawer
      const rightOffset = new THREE.Vector3(Math.sin(showcaseAzimuth), 0, -Math.cos(showcaseAzimuth)).multiplyScalar(
        this.camera.aspect > 1.15 ? 1.05 : 0.0
      );
      desiredLookAt = focusWorld.clone().add(rightOffset);
      desiredCamPos = new THREE.Vector3(
        desiredLookAt.x + Math.cos(showcaseAzimuth) * Math.cos(showcaseElev) * showcaseDist,
        desiredLookAt.y + Math.sin(showcaseElev) * showcaseDist,
        desiredLookAt.z + Math.sin(showcaseAzimuth) * Math.cos(showcaseElev) * showcaseDist
      );
      camLerpSpeed = 5.8;
    } else if (this.cinematicMode === 'portal_warp') {
      this.cinematicTimer += dt;
      const t = Math.min(1, this.cinematicTimer / this.cinematicDuration);
      // Fast swoop-in (0..0.32), smooth ease-out back to isometric (0.32..1.0)
      let weight: number;
      if (t < 0.32) {
        const u = t / 0.32;
        weight = 1 - Math.pow(1 - u, 3);
      } else {
        const u = (t - 0.32) / 0.68;
        weight = 1 - (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
      }

      this.garagePivot.updateMatrixWorld();
      const focusWorld = this.cinematicFocusLocal.clone().applyMatrix4(this.garagePivot.matrixWorld);
      const swoopAzimuth = defaultAzimuth + 0.32 * weight;
      const swoopElev = THREE.MathUtils.lerp(defaultElev, 0.52, weight);
      const swoopDist = THREE.MathUtils.lerp(dist, dist * 0.65, weight);

      desiredCamPos = new THREE.Vector3(
        focusWorld.x + Math.cos(swoopAzimuth) * Math.cos(swoopElev) * swoopDist,
        focusWorld.y + Math.sin(swoopElev) * swoopDist,
        focusWorld.z + Math.sin(swoopAzimuth) * Math.cos(swoopElev) * swoopDist
      );
      desiredLookAt = defaultLookAt.clone().lerp(focusWorld, weight * 0.85);
      camLerpSpeed = 9.0;

      if (t >= 1) {
        this.cinematicMode = 'none';
      }
    } else if (this.cinematicMode === 'victory_orbit') {
      this.cinematicTimer += dt;
      // Follow the escaping red car smoothly near the exit gantry & confetti burst
      if (this.victoryHeroId) {
        const heroVis = this.vehicleVisuals.get(this.victoryHeroId);
        if (heroVis) {
          const clampedX = Math.min(heroVis.curX, this.gridSize / 2 + 2.05);
          this.cinematicFocusLocal.set(clampedX, 0.36, heroVis.curZ);
        }
      }
      this.garagePivot.updateMatrixWorld();
      const focusWorld = this.cinematicFocusLocal.clone().applyMatrix4(this.garagePivot.matrixWorld);
      const ramp = Math.min(1, this.cinematicTimer / 0.65);
      const easeRamp = 1 - Math.pow(1 - ramp, 3);
      const orbitAzimuth =
        defaultAzimuth - 0.22 * easeRamp + Math.sin(this.cinematicTimer * 0.78) * 0.56 * easeRamp;
      const orbitElev = THREE.MathUtils.lerp(defaultElev, 0.44, easeRamp);
      const orbitDist = THREE.MathUtils.lerp(dist, dist * 0.62, easeRamp);

      desiredCamPos = new THREE.Vector3(
        focusWorld.x + Math.cos(orbitAzimuth) * Math.cos(orbitElev) * orbitDist,
        focusWorld.y + Math.sin(orbitElev) * orbitDist,
        focusWorld.z + Math.sin(orbitAzimuth) * Math.cos(orbitElev) * orbitDist
      );
      desiredLookAt = defaultLookAt.clone().lerp(focusWorld, easeRamp);
      camLerpSpeed = 5.8;
    }

    this.camera.position.lerp(desiredCamPos, Math.min(1, dt * camLerpSpeed));
    this.camLookAtCurrent.lerp(desiredLookAt, Math.min(1, dt * (camLerpSpeed + 1.2)));

    let shakeX = 0;
    let shakeY = 0;
    let shakeZ = 0;
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
      const decay = this.shakeTimer / this.shakeDuration;
      const amp = this.shakeIntensity * decay * decay;
      shakeX = Math.sin(this.elapsed * 68) * amp;
      shakeY = Math.cos(this.elapsed * 82) * amp * 0.75;
      shakeZ = Math.sin(this.elapsed * 55 + 1.4) * amp;
      if (this.shakeTimer === 0) {
        this.shakeIntensity = 0;
      }
    }

    this.camera.position.x += shakeX;
    this.camera.position.y += shakeY;
    this.camera.position.z += shakeZ;
    this.camera.lookAt(
      this.camLookAtCurrent.x + shakeX * 0.3,
      this.camLookAtCurrent.y + shakeY * 0.3,
      this.camLookAtCurrent.z + shakeZ * 0.3
    );

    // Animate Moving Oil Slicks (smooth patrol glide + iridescent rainbow sheen)
    for (const ov of this.oilVisuals.values()) {
      ov.curX = THREE.MathUtils.lerp(ov.curX, ov.targetX, Math.min(1, dt * 10));
      ov.curZ = THREE.MathUtils.lerp(ov.curZ, ov.targetZ, Math.min(1, dt * 10));
      ov.root.position.set(ov.curX, 0.018, ov.curZ);
      const hue = (this.elapsed * 0.14 + ov.curX * 0.12) % 1;
      ov.sheenMat.color.setHSL(hue, 0.85, 0.58);
      ov.sheenMat.opacity = 0.32 + Math.sin(this.elapsed * 3.4 + ov.curZ) * 0.12;
      ov.puddleMat.emissive.setHSL((hue + 0.15) % 1, 0.65, 0.16);
    }

    // Animate Locked Security Gates (smooth barrier arm raising/lowering + beacon pulse + bump flash)
    for (const gv of this.gateVisuals.values()) {
      const targetAngle = gv.isLocked ? 0 : Math.PI * 0.46;
      gv.armAngle = THREE.MathUtils.lerp(gv.armAngle, targetAngle, Math.min(1, dt * 11));
      gv.armPivot.rotation.z = gv.armAngle;
      if (gv.bumpFlashTimer > 0) {
        gv.bumpFlashTimer = Math.max(0, gv.bumpFlashTimer - dt);
      }
      const flashBoost = gv.bumpFlashTimer > 0 ? (gv.bumpFlashTimer / 0.28) * 5.5 : 0;
      gv.statusMat.emissiveIntensity =
        (gv.isLocked ? 2.2 + Math.sin(this.elapsed * 6.5) * 0.9 : 2.4) + flashBoost;
      if (gv.isLocked) {
        gv.laserMat.opacity = Math.min(
          1.0,
          0.55 + Math.sin(this.elapsed * 9.0) * 0.22 + (gv.bumpFlashTimer > 0 ? 0.45 : 0)
        );
      }
    }

    // Animate Hazard Cones (spawn pop-in + knocked-over flying tumble)
    for (const cv of this.coneVisuals.values()) {
      if (cv.state === 'active' && cv.popAnim > 0) {
        cv.popAnim = Math.max(0, cv.popAnim - dt * 4.0);
        const p = 1 - cv.popAnim;
        const sc = 1 + Math.sin(p * Math.PI) * 0.28;
        cv.root.scale.set(sc, sc, sc);
      } else if (cv.state === 'active') {
        cv.root.scale.set(1, 1, 1);
      } else if (cv.state === 'knocking') {
        cv.knockTimer -= dt;
        cv.knockVel.y -= 14.5 * dt;
        cv.root.position.addScaledVector(cv.knockVel, dt);
        cv.root.rotation.x += cv.knockSpin.x * dt;
        cv.root.rotation.y += cv.knockSpin.y * dt;
        cv.root.rotation.z += cv.knockSpin.z * dt;
        const fade = Math.max(0.01, cv.knockTimer / 0.55);
        cv.root.scale.setScalar(fade);
        if (cv.knockTimer <= 0) {
          cv.state = 'cleared';
          cv.root.visible = false;
          cv.root.scale.set(1, 1, 1);
        }
      }
    }

    // Animate Holographic Ghost Vehicles
    for (const gv of this.ghostVisuals.values()) {
      if (!gv.root.visible) continue;
      if (gv.isDrivingOut) {
        gv.driveOutSpeed += dt * 7.5;
        gv.curX += gv.driveOutSpeed * dt;
        gv.root.position.set(gv.curX, 0.04, gv.curZ);
        if (gv.curX > this.gridSize / 2 + 5.5) {
          gv.root.visible = false;
        }
      } else {
        gv.curX = THREE.MathUtils.lerp(gv.curX, gv.targetX, Math.min(1, dt * 15));
        gv.curZ = THREE.MathUtils.lerp(gv.curZ, gv.targetZ, Math.min(1, dt * 15));
        gv.root.position.set(gv.curX, 0.04 + Math.sin(this.elapsed * 4.2) * 0.015, gv.curZ);
      }
      gv.mat.emissiveIntensity = (gv.isHero ? 1.35 : 0.8) + Math.sin(this.elapsed * 5.2) * 0.28;
    }

    // Victory celebration: secondary confetti wave & dynamic headlight flash light pool
    if (this.victoryWave2Timer > 0) {
      this.victoryWave2Timer -= dt;
      if (this.victoryWave2Timer <= 0) {
        this.particles.spawnVictoryConfetti(this.gridSize / 2 + 1.15, this.victoryExitZ, 64);
      }
    }
    let victoryFlashWave = 0;
    if (this.victoryFlashTimer > 0) {
      this.victoryFlashTimer = Math.max(0, this.victoryFlashTimer - dt);
      const decay = Math.min(1, this.victoryFlashTimer / 0.8);
      // Crisp double-blink celebratory strobe wave
      const blink = Math.pow(Math.max(0, Math.sin(this.elapsed * 18.0)), 2);
      victoryFlashWave = blink * decay;
      this.victoryFlashLight.intensity = victoryFlashWave * 14.0;
    } else if (this.victoryFlashLight.intensity > 0) {
      this.victoryFlashLight.intensity = 0;
    }

    // Animate Plinth neon trim pulse on portal swaps, gravity shifts & victory
    if (this.underTrimMat) {
      const targetTrimHex = this.gravityQuarterTurns !== 0 ? 0xa855f7 : 0x0ea5e9;
      this.underTrimMat.color.lerp(new THREE.Color(targetTrimHex), Math.min(1, dt * 6));
      this.underTrimMat.emissive.lerp(new THREE.Color(targetTrimHex), Math.min(1, dt * 6));
      if (this.underTrimPulse > 0) {
        this.underTrimPulse = Math.max(0, this.underTrimPulse - dt * 2.4);
        this.underTrimMat.emissiveIntensity = 1.65 + this.underTrimPulse * 3.8;
      } else {
        this.underTrimMat.emissiveIntensity =
          1.55 + Math.sin(this.elapsed * 2.2) * 0.2 + victoryFlashWave * 2.2;
      }
    }

    // Animate Exit Gate arm lifting
    if (this.exitGateArm) {
      const goalAngle = this.exitGateOpen ? Math.PI * 0.44 : 0;
      this.exitGateAngle = THREE.MathUtils.lerp(this.exitGateAngle, goalAngle, Math.min(1, dt * 8));
      this.exitGateArm.rotation.x = this.exitGateAngle;
    }

    // Animate Portal rings, spiral vortices, glowing energy rim shroud & dynamic light flashes
    for (const pv of this.portalVisuals.values()) {
      const vortex = pv.root.getObjectByName('VortexDisc');
      if (vortex) {
        vortex.rotation.z = this.elapsed * (pv.channel === 0 ? 2.6 : -2.6);
      }
      const inner = pv.root.getObjectByName('InnerRing');
      if (inner) {
        inner.rotation.z = -this.elapsed * (pv.channel === 0 ? 3.5 : -3.5);
      }
      const shroud = pv.root.getObjectByName('PortalRimShroud');
      if (shroud) {
        shroud.rotation.y = this.elapsed * (pv.channel === 0 ? 1.4 : -1.4);
        const breathe = 1 + Math.sin(this.elapsed * 3.8 + pv.row) * 0.14 + pv.pulseTimer * 0.65;
        shroud.scale.set(1, breathe, 1);
        pv.rimShroudMat.opacity = 0.2 + Math.sin(this.elapsed * 4.2 + pv.col) * 0.07 + pv.pulseTimer * 0.35;
      }
      if (pv.pulseTimer > 0) {
        pv.pulseTimer = Math.max(0, pv.pulseTimer - dt * 2.0);
        const s = 1 + Math.sin(Math.min(1, pv.pulseTimer) * Math.PI) * 0.38;
        pv.root.scale.set(s, 1, s);
        pv.glowMat.emissiveIntensity = 2.8 + pv.pulseTimer * 5.2;
        pv.pointLight.intensity = 3.0 + pv.pulseTimer * 6.5;
      } else {
        pv.root.scale.set(1, 1, 1);
        pv.glowMat.emissiveIntensity = 2.7 + Math.sin(this.elapsed * 3.4 + pv.row) * 0.5;
        pv.pointLight.intensity = 2.8 + Math.sin(this.elapsed * 4.2 + pv.col) * 0.45;
      }
    }

    // Subtle pulse on one-way floor arrows
    const owOpacity = 0.72 + Math.sin(this.elapsed * 4.0) * 0.18;
    for (const mat of this.oneWayMaterials) {
      mat.opacity = owOpacity;
    }

    // Pulsing animation on rewarded-ad optimal move hint strip & directional arrow
    if (this.hintGroup && this.hintGroup.visible && this.hintVehicleId) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsed * 5.2);
      this.hintMat.opacity = 0.36 + wave * 0.44;
      const bounce = Math.sin(this.elapsed * 6.0) * 0.18;
      this.hintArrow.position.set(
        this.hintArrowDir.x * (0.28 + bounce),
        1.04 + wave * 0.14,
        this.hintArrowDir.z * (0.28 + bounce)
      );
    }

    // Update vehicle smooth sliding, spring-damper suspension pitch/braking, headlight flashes & portal emerge
    for (const vis of this.vehicleVisuals.values()) {
      let desiredX = vis.targetX;
      let desiredZ = vis.targetZ;

      // Headlights, volumetric beam cones & floor illumination pools (ramped up dramatically in Evening mode!)
      if (vis.headLightMat && vis.headBeamMat) {
        const baseHead = (vis.isHero ? 2.6 : 1.9) + ef * (vis.isHero ? 4.4 : 3.2);
        const baseBeam = (vis.isHero ? 0.08 : 0.025) + ef * (vis.isHero ? 0.24 : 0.16);
        const basePool = (vis.isHero ? 0.08 : 0.03) + ef * (vis.isHero ? 0.48 : 0.34);
        if (this.victoryFlashTimer > 0) {
          const decay = Math.min(1, this.victoryFlashTimer / 0.75);
          const carWave = Math.pow(Math.max(0, Math.sin(this.elapsed * 18.0 + vis.flashPhase)), 2) * decay;
          vis.headLightMat.emissiveIntensity = baseHead + carWave * 11.5;
          vis.headBeamMat.opacity = Math.min(0.62, baseBeam + carWave * 0.42);
          if (vis.headPoolMat) {
            vis.headPoolMat.opacity = Math.min(0.85, basePool + carWave * 0.42);
          }
        } else {
          const dragBoost = this.draggingId === vis.id ? 1.8 : 0;
          vis.headLightMat.emissiveIntensity = baseHead + dragBoost;
          vis.headBeamMat.opacity = baseBeam + (this.draggingId === vis.id ? 0.12 : 0);
          if (vis.headPoolMat) {
            vis.headPoolMat.opacity = basePool + (this.draggingId === vis.id ? 0.16 : 0);
          }
        }
      }

      if (vis.isDrivingOut) {
        vis.driveOutSpeed += dt * 7.8;
        vis.curX += vis.driveOutSpeed * dt;
        vis.root.position.set(vis.curX, 0, vis.curZ);
        vis.bodyPivot.rotation.z = Math.min(0.08, vis.driveOutSpeed * 0.009);
        vis.exhaustTimer -= dt;
        if (vis.exhaustTimer <= 0 && vis.curX < 7.5) {
          vis.exhaustTimer = 0.036;
          this.particles.spawnExhaustSpark(vis.curX - 0.9, vis.curZ);
        }
        continue;
      }

      const isDraggingThis = this.draggingId === vis.id;
      let draggingOverOil = false;
      if (isDraggingThis) {
        if (vis.orientation === 'H') {
          desiredX = vis.targetX + this.dragPreviewDelta;
        } else {
          desiredZ = vis.targetZ + this.dragPreviewDelta;
        }
        // Check if dragged car footprint currently overlaps an active oil slick for live slippery feel
        for (const ov of this.oilVisuals.values()) {
          const halfX = vis.orientation === 'H' ? vis.length * 0.5 : 0.45;
          const halfZ = vis.orientation === 'V' ? vis.length * 0.5 : 0.45;
          if (Math.abs(ov.curX - vis.curX) < halfX && Math.abs(ov.curZ - vis.curZ) < halfZ) {
            draggingOverOil = true;
            break;
          }
        }
        if (draggingOverOil && Math.abs(vis.velAxis) > 0.35) {
          vis.oilSlideTimer = Math.max(vis.oilSlideTimer, 0.38);
        }
      }

      const prevX = vis.curX;
      const prevZ = vis.curZ;

      if (isDraggingThis) {
        // Weight-tuned responsive direct-follow drag (extra slick over oil)
        const dragRate = draggingOverOil
          ? 36
          : vis.modelType === 'sport'
            ? 32
            : vis.modelType === 'truck'
              ? 22
              : 27;
        const alpha = Math.min(1, dt * dragRate);
        vis.curX = THREE.MathUtils.lerp(vis.curX, desiredX, alpha);
        vis.curZ = THREE.MathUtils.lerp(vis.curZ, desiredZ, alpha);
        vis.velAxis =
          vis.orientation === 'H'
            ? (vis.curX - prevX) / Math.max(dt, 0.001)
            : (vis.curZ - prevZ) / Math.max(dt, 0.001);
      } else {
        // Fine-tuned spring-damper momentum curve:
        // - Normal slides feel crisp, weighty, and snap decisively into grid stalls
        // - Oil slick slides have faster low-friction hydroplane glide with slight slide-through before grip catches
        const distAxis = vis.orientation === 'H' ? desiredX - vis.curX : desiredZ - vis.curZ;
        if (Math.abs(distAxis) < 0.006 && Math.abs(vis.velAxis) < 0.09) {
          vis.curX = desiredX;
          vis.curZ = desiredZ;
          vis.velAxis = 0;
          if (vis.isOilCommit) {
            vis.isOilCommit = false;
            vis.squashTimer = Math.max(vis.squashTimer, 0.45);
          }
        } else {
          let stiffness: number;
          let damping: number;
          if (vis.isOilCommit) {
            // Slippery low-friction hydroplane momentum, then crisp grip bite as it approaches target
            const nearStop = Math.abs(distAxis) < 0.18;
            stiffness = nearStop ? 245 : 270;
            damping = nearStop ? 24.5 : 15.2;
          } else {
            stiffness =
              vis.modelType === 'sport' ? 225 : vis.modelType === 'truck' ? 158 : 192;
            damping =
              vis.modelType === 'sport' ? 27.5 : vis.modelType === 'truck' ? 23.0 : 25.2;
          }

          const force = distAxis * stiffness - vis.velAxis * damping;
          vis.velAxis += force * dt;
          // Clamp max velocity so large teleports/steps stay visually readable
          vis.velAxis = THREE.MathUtils.clamp(vis.velAxis, -18, 18);

          if (vis.orientation === 'H') {
            vis.curX += vis.velAxis * dt;
            vis.curZ = THREE.MathUtils.lerp(vis.curZ, desiredZ, Math.min(1, dt * 22));
          } else {
            vis.curZ += vis.velAxis * dt;
            vis.curX = THREE.MathUtils.lerp(vis.curX, desiredX, Math.min(1, dt * 22));
          }
        }
      }

      const moveAxisVel =
        vis.orientation === 'H'
          ? (vis.curX - prevX) / Math.max(dt, 0.001)
          : (vis.curZ - prevZ) / Math.max(dt, 0.001);

      // Oil slick hydroplane fishtail yaw, body roll, micro-lateral drift & wet spray droplets
      let targetYaw = 0;
      let targetRoll = 0;
      let targetLateral = 0;
      if (vis.oilSlideTimer > 0) {
        vis.oilSlideTimer = Math.max(0, vis.oilSlideTimer - dt * 1.85);
        vis.oilDriftPhase += dt * 16.5;
        const env = vis.oilSlideTimer * vis.oilSlideTimer;
        const wave = Math.sin(vis.oilDriftPhase) * env * vis.oilDriftSign;
        targetYaw = wave * 0.145;
        targetRoll = wave * 0.09;
        targetLateral = wave * 0.072;

        // Emit subtle iridescent oil spray droplets while actively hydroplaning
        vis.oilSprayTimer -= dt;
        if (vis.oilSprayTimer <= 0 && Math.abs(moveAxisVel) > 1.2) {
          vis.oilSprayTimer = 0.045;
          const vx = vis.orientation === 'H' ? moveAxisVel : 0;
          const vz = vis.orientation === 'V' ? moveAxisVel : 0;
          this.particles.spawnOilTrailDroplet(vis.curX, vis.curZ, vx, vz);
        }
      }
      const driftLerp = Math.min(1, dt * 16);
      vis.yawAngle = THREE.MathUtils.lerp(vis.yawAngle, targetYaw, driftLerp);
      vis.rollAngle = THREE.MathUtils.lerp(vis.rollAngle, targetRoll, driftLerp);
      vis.lateralDrift = THREE.MathUtils.lerp(vis.lateralDrift, targetLateral, driftLerp);

      // Spring-damper suspension pitch: leans back on acceleration, nose-dives on braking!
      const accel = (moveAxisVel - vis.prevVelAxis) / Math.max(dt, 0.016);
      vis.prevVelAxis = moveAxisVel;
      const pitchWeight = vis.modelType === 'truck' ? 1.22 : vis.modelType === 'sport' ? 0.92 : 1.05;
      const targetTilt = THREE.MathUtils.clamp(
        (moveAxisVel * 0.019 + accel * 0.0024) * pitchWeight,
        -0.14,
        0.14
      );
      const springK = vis.modelType === 'truck' ? 115 : 148;
      const dampC = vis.modelType === 'truck' ? 13.5 : 16;
      vis.tiltVel += ((targetTilt - vis.tiltAngle) * springK - vis.tiltVel * dampC) * dt;
      vis.tiltAngle = THREE.MathUtils.clamp(vis.tiltAngle + vis.tiltVel * dt, -0.16, 0.16);

      vis.bodyPivot.rotation.y = vis.yawAngle;
      if (vis.orientation === 'H') {
        vis.bodyPivot.rotation.z = vis.tiltAngle;
        vis.bodyPivot.rotation.x = vis.rollAngle;
      } else {
        vis.bodyPivot.rotation.x = -vis.tiltAngle;
        vis.bodyPivot.rotation.z = vis.rollAngle;
      }

      // Dynamic brake/taillight glow & rear red floor spill (flares brightly when braking or in Evening mode!)
      if (vis.tailLightMat) {
        const baseTail = (vis.isHero ? 2.2 : 1.4) + ef * (vis.isHero ? 3.2 : 2.4);
        const brakingGlow = Math.abs(accel) > 8 && Math.sign(accel) !== Math.sign(moveAxisVel) ? 2.4 : 0;
        const snapGlow = vis.squashTimer > 0 ? vis.squashTimer * 3.0 : 0;
        vis.tailLightMat.emissiveIntensity = baseTail + snapGlow + brakingGlow;
        if (vis.tailPoolMat) {
          const baseTailPool = (vis.isHero ? 0.06 : 0.03) + ef * (vis.isHero ? 0.44 : 0.3);
          const flare = (brakingGlow > 0 ? 0.28 : 0) + (vis.squashTimer > 0 ? vis.squashTimer * 0.25 : 0);
          vis.tailPoolMat.opacity = Math.min(0.85, baseTailPool + flare);
        }
      }

      // Hover lift, subtle hero engine breathing & squash-and-stretch on grid snap
      let sy = 1.0;
      let sxz = 1.0;
      let hoverY = 0;

      if (this.hoveredId === vis.id && !this.draggingId && !this.editorMode) {
        hoverY = 0.048;
      } else if (this.draggingId === vis.id) {
        hoverY = 0.072;
      } else if (vis.isHero) {
        hoverY = Math.sin(this.elapsed * 4.5) * 0.008;
        const halo = vis.root.getObjectByName('HeroHalo') as THREE.Mesh | undefined;
        if (halo) {
          (halo.material as THREE.MeshBasicMaterial).opacity =
            0.30 + ef * 0.16 + Math.sin(this.elapsed * 3.8) * 0.12;
        }
      }

      if (vis.squashTimer > 0) {
        vis.squashTimer = Math.max(0, vis.squashTimer - dt * 4.5);
        const bounce = Math.sin(vis.squashTimer * Math.PI * 2) * vis.squashTimer * 0.085;
        sy = 1 - bounce;
        sxz = 1 + bounce * 0.5;
      }

      if (vis.rewindAnim > 0) {
        vis.rewindAnim = Math.max(0, vis.rewindAnim - dt * 3.8);
      }

      if (vis.warpAnim > 0) {
        vis.warpAnim = Math.max(0, vis.warpAnim - dt * 3.2);
        const pop = 1 - vis.warpAnim;
        const easeOutBack = 1 + 1.4 * Math.pow(pop - 1, 3) + 0.4 * Math.pow(pop - 1, 2);
        const sc = Math.max(0.05, easeOutBack);
        vis.bodyPivot.scale.set(sc * sxz, sc * sy, sc * sxz);
      } else {
        vis.bodyPivot.scale.set(sxz, sy, sxz);
      }

      const renderX = vis.curX + (vis.orientation === 'V' ? vis.lateralDrift : 0);
      const renderZ = vis.curZ + (vis.orientation === 'H' ? vis.lateralDrift : 0);
      vis.root.position.set(
        renderX,
        THREE.MathUtils.lerp(vis.root.position.y, hoverY, Math.min(1, dt * 16)),
        renderZ
      );
    }

    // Update pooled dynamic 3D SpotLight (headlight beam) & reuse victoryFlashLight for Hero taillight bounce
    // Illuminates epoxy floor, nearby vehicles, and garage curbs/walls dynamically as cars slide!
    let heroVis: VehicleVisual | undefined;
    let activeVis: VehicleVisual | undefined;
    for (const vis of this.vehicleVisuals.values()) {
      if (vis.isHero) heroVis = vis;
      if (this.draggingId && vis.id === this.draggingId) {
        activeVis = vis;
      }
    }
    const spotSubject = activeVis ?? heroVis;
    const slot = this.headSpotPool[0];
    if (slot) {
      if (!spotSubject || ef <= 0.01) {
        slot.light.intensity = 0;
      } else {
        const halfLen = spotSubject.length === 3 ? 1.34 : 0.87;
        const fwdX = spotSubject.orientation === 'H' ? 1 : 0;
        const fwdZ = spotSubject.orientation === 'V' ? 1 : 0;
        const cx = spotSubject.root.position.x;
        const cz = spotSubject.root.position.z;

        slot.light.position.set(cx + fwdX * (halfLen - 0.05), 0.44, cz + fwdZ * (halfLen - 0.05));
        slot.target.position.set(cx + fwdX * (halfLen + 2.8), 0.04, cz + fwdZ * (halfLen + 2.8));
        slot.target.updateMatrixWorld();
        const dragExtra = this.draggingId === spotSubject.id ? 6.0 : 0;
        slot.light.intensity = ef * (20.0 + dragExtra);
      }
    }

    if (this.victoryFlashTimer > 0) {
      this.victoryFlashLight.color.setHex(0xfff4cc);
    } else if (heroVis && ef > 0.01) {
      const halfLen = heroVis.length === 3 ? 1.34 : 0.87;
      const fwdX = heroVis.orientation === 'H' ? 1 : 0;
      const fwdZ = heroVis.orientation === 'V' ? 1 : 0;
      this.victoryFlashLight.color.setHex(0xff2036);
      this.victoryFlashLight.position.set(
        heroVis.root.position.x - fwdX * (halfLen + 0.22),
        0.34,
        heroVis.root.position.z - fwdZ * (halfLen + 0.22)
      );
      const brakeBoost = heroVis.squashTimer > 0 ? heroVis.squashTimer * 3.8 : 0;
      this.victoryFlashLight.intensity = ef * (4.2 + brakeBoost);
    } else {
      this.victoryFlashLight.intensity = 0;
    }

    this.particles.update(dt, this.elapsed);
  }

  // ==================== DEDICATED PHOTO MODE ====================

  public isPhotoModeActive(): boolean {
    return this.photoModeActive;
  }

  public setPhotoMode(active: boolean, settings?: PhotoModeSettings): void {
    if (this.photoModeActive === active) {
      if (active && settings) this.applyPhotoSettings(settings);
      return;
    }
    this.photoModeActive = active;

    if (active) {
      this.draggingId = null;
      this.hoveredId = null;
      this.railHighlight.visible = false;
      this.editorGhost.visible = false;

      this.photoSavedCamPos.copy(this.camera.position);
      this.photoSavedLookAt.copy(this.camLookAtCurrent);
      this.photoSavedBloomStrength = this.bloomPass.strength;

      this.orbitControls.target.copy(this.camLookAtCurrent);
      this.orbitControls.enabled = true;
      this.orbitControls.update();

      this.crispGradePass.uniforms.uPhotoActive.value = 1.0;
      this.applyPhotoSettings(settings ?? this.photoSettings);
    } else {
      this.orbitControls.enabled = false;
      this.camera.position.copy(this.photoSavedCamPos);
      this.camLookAtCurrent.copy(this.photoSavedLookAt);
      this.camera.lookAt(this.camLookAtCurrent);

      this.crispGradePass.uniforms.uPhotoActive.value = 0.0;
      this.crispGradePass.uniforms.uDofBlur.value = 0.0;
      this.crispGradePass.uniforms.uExposureMul.value = 1.0;
      this.crispGradePass.uniforms.uFilterMode.value = 0.0;
      this.bloomPass.strength = this.photoSavedBloomStrength;
    }
  }

  public applyPhotoSettings(settings: PhotoModeSettings): void {
    this.photoSettings = { ...settings };
    if (!this.photoModeActive) return;

    const presetMeta = PHOTO_PRESETS.find((p) => p.id === settings.preset) ?? PHOTO_PRESETS[0];
    this.crispGradePass.uniforms.uDofFocus.value = THREE.MathUtils.clamp(settings.dofFocus, 0.05, 0.95);
    this.crispGradePass.uniforms.uDofBlur.value = THREE.MathUtils.clamp(settings.dofBlur, 0.0, 1.0);
    this.crispGradePass.uniforms.uExposureMul.value = THREE.MathUtils.clamp(settings.exposure, 0.5, 1.85);
    this.crispGradePass.uniforms.uFilterMode.value = presetMeta.shaderIndex;
    this.bloomPass.strength = Math.max(0.05, this.photoSavedBloomStrength + presetMeta.bloomBoost);
  }

  public resetPhotoCamera(): void {
    if (!this.photoModeActive) return;
    this.camera.position.copy(this.photoSavedCamPos);
    this.orbitControls.target.copy(this.photoSavedLookAt);
    this.orbitControls.update();
  }

  public updatePhotoMode(_dt: number): void {
    if (!this.photoModeActive) return;
    this.orbitControls.update();
    // Clamp pan target inside the garage diorama so the user never loses the scene
    this.orbitControls.target.x = THREE.MathUtils.clamp(this.orbitControls.target.x, -4.8, 4.8);
    this.orbitControls.target.y = THREE.MathUtils.clamp(this.orbitControls.target.y, -0.3, 3.2);
    this.orbitControls.target.z = THREE.MathUtils.clamp(this.orbitControls.target.z, -4.8, 4.8);
  }

  public captureSnapshotDataUrl(stickers: PlacedSticker[]): string {
    // Render synchronously right before reading the WebGL drawing buffer
    this.composer.render();

    const srcW = this.canvas.width || 1280;
    const srcH = this.canvas.height || 720;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = srcW;
    outCanvas.height = srcH;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return this.canvas.toDataURL('image/png');

    ctx.drawImage(this.canvas, 0, 0, srcW, srcH);

    // Composite placed stickers at matching normalized viewport coordinates & scale
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width || srcW;
    const scaleRatio = srcW / cssW;

    for (const st of stickers) {
      const cx = st.nx * srcW;
      const cy = st.ny * srcH;
      drawStickerOnContext(ctx, st.kind, cx, cy, st.scale * scaleRatio, st.rotationDeg);
    }

    // Subtle crisp corner watermark in bottom-right
    ctx.save();
    ctx.font = `700 ${Math.round(13 * scaleRatio)}px "Chakra Petch", sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 6 * scaleRatio;
    ctx.fillText('QUANTUM VALET GARAGE', srcW - 18 * scaleRatio, srcH - 14 * scaleRatio);
    ctx.restore();

    return outCanvas.toDataURL('image/png');
  }

  public render(): void {
    this.composer.render();
  }

  public dispose(): void {
    window.removeEventListener('resize', this.resizeHandler);
    this.orbitControls.dispose();
    this.renderer.dispose();
  }
}
