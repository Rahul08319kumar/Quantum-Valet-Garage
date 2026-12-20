import * as THREE from 'three';
import { WeatherMode } from './types';

export interface HeadlightBeamSource {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
  isHero: boolean;
  isDragging: boolean;
}

export interface FlickerOutput {
  tubeA: number;
  tubeB: number;
  ambientDip: number;
}

interface RainDropState {
  x: number;
  y: number;
  z: number;
  speed: number;
  len: number;
  driftX: number;
  driftZ: number;
}

interface SplashRippleState {
  active: boolean;
  x: number;
  z: number;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface DustMoteState {
  carSlot: number;
  tAlong: number;
  radialAngle: number;
  radialFrac: number;
  speedAlong: number;
  swirlSpeed: number;
  phase: number;
  bobPhase: number;
  brightness: number;
}

interface TubeFlickerState {
  cooldown: number;
  activeTimer: number;
  duration: number;
  patternSeed: number;
  value: number;
}

/**
 * Dynamic Garage Weather & Atmospheric Effects:
 * 1. Gentle indoor garage rain / drizzle streaks with epoxy floor splash ripples & wet shimmer.
 * 2. Occasional realistic fluorescent overhead light ballast flicker glitches.
 * 3. Floating dust motes dancing inside active vehicle headlight beam cones.
 * 4. Soft perimeter mist drifters for subterranean depth.
 *
 * Uses pre-allocated InstancedMesh / Points buffers with zero per-frame allocations
 * and no extra dynamic lights so WebGL2 shaders stay warm and 60fps smooth.
 */
export class GarageAtmosphere3D {
  public readonly group = new THREE.Group();

  private mode: WeatherMode = 'drizzle';
  private rainBlend = 1;
  private mistBlend = 1;
  private dustBlend = 1;

  // 1. Indoor Rain Streaks
  private rainCount: number;
  private rainMesh: THREE.InstancedMesh;
  private rainMat: THREE.MeshBasicMaterial;
  private rainDrops: RainDropState[] = [];

  // 2. Epoxy Floor Rain Splash Ripples
  private splashCount = 34;
  private splashMesh: THREE.InstancedMesh;
  private splashMat: THREE.MeshBasicMaterial;
  private splashes: SplashRippleState[] = [];
  private splashCursor = 0;

  // 3. Wet Epoxy Floor Shimmer Glints
  private shimmerCount = 26;
  private shimmerPoints: THREE.Points;
  private shimmerMat: THREE.PointsMaterial;
  private shimmerBasePos: Float32Array;
  private shimmerColors: Float32Array;
  private shimmerPhases: Float32Array;

  // 4. Perimeter Garage Mist Drifters
  private mistCount: number;
  private mistPoints: THREE.Points;
  private mistMat: THREE.PointsMaterial;
  private mistPositions: Float32Array;
  private mistSeeds: Array<{ baseX: number; baseY: number; baseZ: number; speed: number; radius: number; phase: number }> = [];

  // 5. Headlight Beam Dancing Dust Motes
  private dustCount: number;
  private dustPoints: THREE.Points;
  private dustMat: THREE.PointsMaterial;
  private dustPositions: Float32Array;
  private dustColors: Float32Array;
  private dustMotes: DustMoteState[] = [];

  // 6. Fluorescent Overhead Tube Flicker State
  private tubeA: TubeFlickerState = { cooldown: 3.4, activeTimer: 0, duration: 0.28, patternSeed: 1.7, value: 1 };
  private tubeB: TubeFlickerState = { cooldown: 6.8, activeTimer: 0, duration: 0.34, patternSeed: 4.3, value: 1 };
  private lastFlickerOutput: FlickerOutput = { tubeA: 1, tubeB: 1, ambientDip: 1 };

  // Pre-allocated scratch helpers (zero per-frame GC)
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();

  constructor(isMobile = false) {
    this.rainCount = isMobile ? 54 : 92;
    this.mistCount = isMobile ? 14 : 22;
    this.dustCount = isMobile ? 84 : 144;

    const softDotTex = this.createSoftGlowTexture(64, false);
    const mistPuffTex = this.createSoftGlowTexture(128, true);

    // --- 1. Indoor Rain Streaks ---
    const rainGeo = new THREE.BoxGeometry(0.0085, 0.28, 0.0085);
    this.rainMat = new THREE.MeshBasicMaterial({
      color: 0xbfe4ff,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.rainMesh = new THREE.InstancedMesh(rainGeo, this.rainMat, this.rainCount);
    this.rainMesh.frustumCulled = false;
    this.rainMesh.raycast = () => {};
    for (let i = 0; i < this.rainCount; i++) {
      const drop: RainDropState = {
        x: (Math.random() - 0.5) * 11.2,
        y: 0.1 + Math.random() * 6.0,
        z: (Math.random() - 0.5) * 11.2,
        speed: 4.8 + Math.random() * 2.6,
        len: 0.68 + Math.random() * 0.58,
        driftX: 0.28 + Math.random() * 0.14,
        driftZ: 0.18 + Math.random() * 0.12,
      };
      this.rainDrops.push(drop);
      this.dummy.position.set(drop.x, drop.y, drop.z);
      this.dummy.rotation.set(0.05, 0, -0.06);
      this.dummy.scale.set(1, drop.len, 1);
      this.dummy.updateMatrix();
      this.rainMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.rainMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.rainMesh);

    // --- 2. Epoxy Floor Splash Ripples ---
    const splashGeo = new THREE.RingGeometry(0.11, 0.142, 22);
    splashGeo.rotateX(-Math.PI / 2);
    this.splashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.splashMesh = new THREE.InstancedMesh(splashGeo, this.splashMat, this.splashCount);
    this.splashMesh.frustumCulled = false;
    this.splashMesh.raycast = () => {};
    for (let i = 0; i < this.splashCount; i++) {
      this.splashes.push({
        active: false,
        x: 0,
        z: 0,
        life: 0,
        maxLife: 0.48,
        maxScale: 1.0,
      });
      this.dummy.position.set(0, -10, 0);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.001);
      this.dummy.updateMatrix();
      this.splashMesh.setMatrixAt(i, this.dummy.matrix);
      this.splashMesh.setColorAt(i, this.tmpColor.setRGB(0, 0, 0));
    }
    this.splashMesh.instanceMatrix.needsUpdate = true;
    if (this.splashMesh.instanceColor) this.splashMesh.instanceColor.needsUpdate = true;
    this.group.add(this.splashMesh);

    // --- 3. Wet Epoxy Floor Shimmer Glints ---
    this.shimmerBasePos = new Float32Array(this.shimmerCount * 3);
    this.shimmerColors = new Float32Array(this.shimmerCount * 3);
    this.shimmerPhases = new Float32Array(this.shimmerCount);
    for (let i = 0; i < this.shimmerCount; i++) {
      this.shimmerBasePos[i * 3] = (Math.random() - 0.5) * 6.4;
      this.shimmerBasePos[i * 3 + 1] = 0.025;
      this.shimmerBasePos[i * 3 + 2] = (Math.random() - 0.5) * 6.4;
      this.shimmerPhases[i] = Math.random() * Math.PI * 2;
    }
    const shimmerGeo = new THREE.BufferGeometry();
    shimmerGeo.setAttribute('position', new THREE.BufferAttribute(this.shimmerBasePos, 3));
    shimmerGeo.setAttribute('color', new THREE.BufferAttribute(this.shimmerColors, 3));
    this.shimmerMat = new THREE.PointsMaterial({
      size: 0.14,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.shimmerPoints = new THREE.Points(shimmerGeo, this.shimmerMat);
    this.shimmerPoints.frustumCulled = false;
    this.shimmerPoints.raycast = () => {};
    this.group.add(this.shimmerPoints);

    // --- 4. Perimeter Garage Mist Drifters ---
    this.mistPositions = new Float32Array(this.mistCount * 3);
    for (let i = 0; i < this.mistCount; i++) {
      const angle = (i / this.mistCount) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 3.6 + Math.random() * 2.8;
      const bx = Math.cos(angle) * dist;
      const bz = Math.sin(angle) * dist;
      const by = 0.45 + Math.random() * 1.9;
      this.mistSeeds.push({
        baseX: bx,
        baseY: by,
        baseZ: bz,
        speed: 0.18 + Math.random() * 0.24,
        radius: 0.45 + Math.random() * 0.65,
        phase: Math.random() * Math.PI * 2,
      });
      this.mistPositions[i * 3] = bx;
      this.mistPositions[i * 3 + 1] = by;
      this.mistPositions[i * 3 + 2] = bz;
    }
    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPositions, 3));
    this.mistMat = new THREE.PointsMaterial({
      color: 0x9ec5e8,
      size: 2.35,
      map: mistPuffTex,
      transparent: true,
      opacity: 0.085,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.mistPoints = new THREE.Points(mistGeo, this.mistMat);
    this.mistPoints.frustumCulled = false;
    this.mistPoints.raycast = () => {};
    this.group.add(this.mistPoints);

    // --- 5. Floating Dust Motes in Dynamic Headlight Beams ---
    this.dustPositions = new Float32Array(this.dustCount * 3);
    this.dustColors = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      this.dustMotes.push({
        carSlot: i,
        tAlong: Math.random(),
        radialAngle: Math.random() * Math.PI * 2,
        radialFrac: 0.12 + Math.random() * 0.88,
        speedAlong: 0.06 + Math.random() * 0.14,
        swirlSpeed: (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.85),
        phase: Math.random() * Math.PI * 2,
        bobPhase: Math.random() * Math.PI * 2,
        brightness: 0.55 + Math.random() * 0.45,
      });
      this.dustPositions[i * 3 + 1] = -20;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    dustGeo.setAttribute('color', new THREE.BufferAttribute(this.dustColors, 3));
    this.dustMat = new THREE.PointsMaterial({
      size: 0.11,
      map: softDotTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.dustPoints = new THREE.Points(dustGeo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.raycast = () => {};
    this.group.add(this.dustPoints);
  }

  private createSoftGlowTexture(size: number, isMist: boolean): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    if (isMist) {
      grad.addColorStop(0.0, 'rgba(210, 232, 255, 0.55)');
      grad.addColorStop(0.38, 'rgba(170, 208, 245, 0.25)');
      grad.addColorStop(0.74, 'rgba(130, 175, 225, 0.06)');
      grad.addColorStop(1.0, 'rgba(100, 150, 210, 0.0)');
    } else {
      grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      grad.addColorStop(0.28, 'rgba(255, 249, 230, 0.72)');
      grad.addColorStop(0.65, 'rgba(255, 242, 205, 0.18)');
      grad.addColorStop(1.0, 'rgba(255, 238, 190, 0.0)');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public setMode(mode: WeatherMode): void {
    this.mode = mode;
  }

  public getMode(): WeatherMode {
    return this.mode;
  }

  public getFlickerOutput(): FlickerOutput {
    return this.lastFlickerOutput;
  }

  private spawnSplash(x: number, z: number): void {
    const slot = this.splashes[this.splashCursor];
    this.splashCursor = (this.splashCursor + 1) % this.splashCount;
    slot.active = true;
    slot.x = x;
    slot.z = z;
    slot.life = 0;
    slot.maxLife = 0.36 + Math.random() * 0.24;
    slot.maxScale = 0.75 + Math.random() * 0.7;
  }

  private stepTubeFlicker(state: TubeFlickerState, dt: number, enabled: boolean): number {
    if (!enabled) {
      state.activeTimer = 0;
      state.value = THREE.MathUtils.lerp(state.value, 1.0, Math.min(1, dt * 12));
      return state.value;
    }

    if (state.activeTimer > 0) {
      state.activeTimer = Math.max(0, state.activeTimer - dt);
      const u = 1 - state.activeTimer / Math.max(0.01, state.duration);
      // Realistic fluorescent ballast stutter: rapid double/triple dip with slight buzz
      const wave =
        Math.sin((u * 19.0 + state.patternSeed) * Math.PI) *
        Math.cos((u * 7.5 + state.patternSeed * 0.7) * Math.PI);
      if (wave < -0.18) {
        state.value = 0.22 + (wave + 1) * 0.24;
      } else if (wave < 0.22) {
        state.value = 0.58 + wave * 0.4;
      } else {
        state.value = 1.04;
      }
      if (state.activeTimer <= 0) {
        state.value = 1.0;
        state.cooldown = 4.2 + Math.random() * 6.2;
      }
    } else {
      state.value = 1.0;
      state.cooldown -= dt;
      if (state.cooldown <= 0) {
        state.duration = 0.16 + Math.random() * 0.28;
        state.activeTimer = state.duration;
        state.patternSeed = Math.random() * 10;
      }
    }
    return state.value;
  }

  public update(
    dt: number,
    elapsed: number,
    eveningFactor: number,
    beamSources: HeadlightBeamSource[]
  ): FlickerOutput {
    const targetRain = this.mode === 'drizzle' ? 1 : 0;
    const targetMist = this.mode === 'mist' ? 1.35 : this.mode === 'drizzle' ? 0.75 : 0;
    const targetDust = this.mode === 'off' ? 0 : 1;

    const blendSpeed = Math.min(1, dt * 4.5);
    this.rainBlend = THREE.MathUtils.lerp(this.rainBlend, targetRain, blendSpeed);
    this.mistBlend = THREE.MathUtils.lerp(this.mistBlend, targetMist, blendSpeed);
    this.dustBlend = THREE.MathUtils.lerp(this.dustBlend, targetDust, blendSpeed);

    // --- 1. Indoor Rain Streaks & Epoxy Floor Splash Spawning ---
    const rainActive = this.rainBlend > 0.015;
    this.rainMesh.visible = rainActive;
    if (rainActive) {
      this.rainMat.opacity = (0.14 + eveningFactor * 0.1) * this.rainBlend;
      for (let i = 0; i < this.rainCount; i++) {
        const drop = this.rainDrops[i];
        drop.y -= drop.speed * dt;
        drop.x += drop.driftX * dt;
        drop.z += drop.driftZ * dt;

        if (drop.y <= 0.05) {
          // Spawn floor ripple if landing on the epoxy garage deck
          if (Math.abs(drop.x) < 3.45 && Math.abs(drop.z) < 3.45 && Math.random() < 0.72) {
            this.spawnSplash(drop.x, drop.z);
          }
          drop.y = 5.4 + Math.random() * 1.4;
          drop.x = (Math.random() - 0.5) * 11.2;
          drop.z = (Math.random() - 0.5) * 11.2;
        }

        this.dummy.position.set(drop.x, drop.y, drop.z);
        this.dummy.rotation.set(0.05, 0, -0.06);
        this.dummy.scale.set(1, drop.len, 1);
        this.dummy.updateMatrix();
        this.rainMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
    }

    // --- 2. Epoxy Floor Splash Ripples ---
    let anySplashVisible = false;
    this.splashMat.opacity = 0.24 + eveningFactor * 0.14;
    for (let i = 0; i < this.splashCount; i++) {
      const sp = this.splashes[i];
      if (!sp.active) {
        this.dummy.position.set(0, -10, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.splashMesh.setMatrixAt(i, this.dummy.matrix);
        this.splashMesh.setColorAt(i, this.tmpColor.setRGB(0, 0, 0));
        continue;
      }

      sp.life += dt;
      const t = sp.life / sp.maxLife;
      if (t >= 1) {
        sp.active = false;
        this.dummy.position.set(0, -10, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.splashMesh.setMatrixAt(i, this.dummy.matrix);
        this.splashMesh.setColorAt(i, this.tmpColor.setRGB(0, 0, 0));
        continue;
      }

      anySplashVisible = true;
      const ease = 1 - Math.pow(1 - t, 2.2);
      const sc = (0.1 + ease * sp.maxScale * 0.78) * Math.max(0.25, this.rainBlend);
      const alpha = Math.sin(t * Math.PI) * (1 - t * 0.5) * Math.max(0.2, this.rainBlend);
      this.dummy.position.set(sp.x, 0.024, sp.z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(sc);
      this.dummy.updateMatrix();
      this.splashMesh.setMatrixAt(i, this.dummy.matrix);
      // Soft icy cyan-white shimmer on the wet epoxy deck
      this.tmpColor.setRGB(0.62 * alpha, 0.86 * alpha, 1.0 * alpha);
      this.splashMesh.setColorAt(i, this.tmpColor);
    }
    this.splashMesh.visible = anySplashVisible;
    if (anySplashVisible) {
      this.splashMesh.instanceMatrix.needsUpdate = true;
      if (this.splashMesh.instanceColor) this.splashMesh.instanceColor.needsUpdate = true;
    }

    // --- 3. Wet Epoxy Floor Shimmer Glints ---
    const shimmerActive = this.rainBlend > 0.02;
    this.shimmerPoints.visible = shimmerActive;
    if (shimmerActive) {
      const shimmerIntensity = (0.24 + eveningFactor * 0.48) * this.rainBlend;
      for (let i = 0; i < this.shimmerCount; i++) {
        const tw = Math.pow(Math.max(0, Math.sin(elapsed * 2.4 + this.shimmerPhases[i])), 4);
        const lum = tw * shimmerIntensity;
        this.shimmerColors[i * 3] = lum * 0.72;
        this.shimmerColors[i * 3 + 1] = lum * 0.92;
        this.shimmerColors[i * 3 + 2] = lum * 1.0;
      }
      (this.shimmerPoints.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }

    // --- 4. Perimeter Garage Mist Drifters ---
    const mistActive = this.mistBlend > 0.02;
    this.mistPoints.visible = mistActive;
    if (mistActive) {
      this.mistMat.opacity = (0.05 + eveningFactor * 0.05) * this.mistBlend;
      for (let i = 0; i < this.mistCount; i++) {
        const s = this.mistSeeds[i];
        this.mistPositions[i * 3] = s.baseX + Math.cos(elapsed * s.speed + s.phase) * s.radius;
        this.mistPositions[i * 3 + 1] = s.baseY + Math.sin(elapsed * s.speed * 0.7 + s.phase) * 0.25;
        this.mistPositions[i * 3 + 2] = s.baseZ + Math.sin(elapsed * s.speed * 0.85 + s.phase) * s.radius;
      }
      (this.mistPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    // --- 5. Floating Dust Motes Dancing in Dynamic Headlight Beams ---
    const dustActive = this.dustBlend > 0.02 && beamSources.length > 0;
    this.dustPoints.visible = dustActive;
    if (dustActive) {
      const srcLen = beamSources.length;
      // Weight the Hero Car & dragged vehicle so they always get rich dancing dust motes
      let heroIdx = 0;
      let dragIdx = -1;
      for (let i = 0; i < srcLen; i++) {
        if (beamSources[i].isHero) heroIdx = i;
        if (beamSources[i].isDragging) dragIdx = i;
      }

      const modeBoost = 0.42 + eveningFactor * 0.85;
      this.dustMat.size = 0.115 + eveningFactor * 0.045;

      for (let i = 0; i < this.dustCount; i++) {
        const m = this.dustMotes[i];
        m.tAlong += m.speedAlong * dt;
        if (m.tAlong > 1) m.tAlong -= 1;
        m.radialAngle += m.swirlSpeed * dt;

        // Assign 40% of motes to Hero Car (or dragged car), 60% distributed across all cars
        let src: HeadlightBeamSource;
        if (i % 5 < 2) {
          src = beamSources[dragIdx >= 0 && i % 2 === 0 ? dragIdx : heroIdx];
        } else {
          src = beamSources[m.carSlot % srcLen];
        }

        const alongDist = 0.16 + m.tAlong * 2.18;
        const coneRadius = (0.14 + m.tAlong * 0.56) * m.radialFrac;
        const perpX = -src.dirZ;
        const perpZ = src.dirX;

        const swirlSide = Math.cos(m.radialAngle + Math.sin(elapsed * 1.1 + m.phase) * 0.6) * coneRadius;
        const swirlUp =
          Math.sin(m.radialAngle * 0.85 + m.bobPhase) * coneRadius * 0.42 +
          Math.sin(elapsed * 1.6 + m.bobPhase) * 0.045;

        const px = src.x + src.dirX * alongDist + perpX * swirlSide;
        const py = Math.max(0.06, src.y + 0.06 + swirlUp + m.tAlong * 0.05);
        const pz = src.z + src.dirZ * alongDist + perpZ * swirlSide;

        this.dustPositions[i * 3] = px;
        this.dustPositions[i * 3 + 1] = py;
        this.dustPositions[i * 3 + 2] = pz;

        // Soft fade at cone entry/exit + sparkling twinkle
        const edgeFade = Math.sin(m.tAlong * Math.PI);
        const twinkle = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(elapsed * 3.8 + m.phase), 2);
        const carBoost = src.isDragging ? 1.38 : src.isHero ? 1.18 : 0.72;
        const lum = Math.min(1.0, edgeFade * twinkle * m.brightness * modeBoost * carBoost * this.dustBlend);

        // Warm golden-ivory headlight dust tint
        this.dustColors[i * 3] = lum * 1.0;
        this.dustColors[i * 3 + 1] = lum * 0.94;
        this.dustColors[i * 3 + 2] = lum * 0.74;
      }
      (this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      (this.dustPoints.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    }

    // --- 6. Fluorescent Overhead Light Flicker Glitches ---
    const flickerEnabled = this.mode !== 'off';
    const vA = this.stepTubeFlicker(this.tubeA, dt, flickerEnabled);
    const vB = this.stepTubeFlicker(this.tubeB, dt, flickerEnabled);
    // Keep ambient dip subtle (max ~9%) so gameplay readability never suffers
    const avgTube = (vA + vB) * 0.5;
    const ambientDip = 1 - (1 - Math.min(1, avgTube)) * 0.14;

    this.lastFlickerOutput.tubeA = vA;
    this.lastFlickerOutput.tubeB = vB;
    this.lastFlickerOutput.ambientDip = ambientDip;
    return this.lastFlickerOutput;
  }
}
