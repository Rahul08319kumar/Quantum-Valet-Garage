import * as THREE from 'three';

interface BurstParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  spin: THREE.Vector3;
  baseScale: number;
  implodeTarget?: THREE.Vector3;
  isConfetti?: boolean;
  flutterPhase?: number;
  scaleVec?: THREE.Vector3;
}

interface ShockRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  riseHeight: number;
  tiltSpeed: number;
}

interface EnergyBeam {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  baseHeight: number;
}

interface AmbientMote {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  phase: number;
  speed: number;
  radius: number;
  height: number;
}

export class ParticleSystem3D {
  public readonly group = new THREE.Group();
  private particles: BurstParticle[] = [];
  private rings: ShockRing[] = [];
  private beams: EnergyBeam[] = [];
  private motes: AmbientMote[] = [];

  private boxGeo = new THREE.BoxGeometry(0.085, 0.085, 0.085);
  private octGeo = new THREE.OctahedronGeometry(0.068, 0);
  private ringGeo = new THREE.TorusGeometry(0.38, 0.036, 10, 36);
  private beamGeo = new THREE.CylinderGeometry(0.32, 0.44, 1.0, 20, 1, true);

  constructor() {
    this.ringGeo.rotateX(Math.PI / 2);
  }

  public clearTransientEffects(): void {
    for (const p of this.particles) {
      this.group.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.particles = [];
    for (const r of this.rings) {
      this.group.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    }
    this.rings = [];
    for (const b of this.beams) {
      this.group.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
    }
    this.beams = [];
  }

  public setPortalMotes(portals: Array<{ x: number; z: number; color: number }>): void {
    for (const m of this.motes) {
      this.group.remove(m.mesh);
      (m.mesh.material as THREE.Material).dispose();
    }
    this.motes = [];

    for (const p of portals) {
      for (let i = 0; i < 8; i++) {
        const mat = new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffffff : p.color,
          transparent: true,
          opacity: 0.88,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.octGeo, mat);
        mesh.scale.setScalar(0.48 + Math.random() * 0.45);
        this.group.add(mesh);
        this.motes.push({
          mesh,
          origin: new THREE.Vector3(p.x, 0.08, p.z),
          phase: (i / 8) * Math.PI * 2 + Math.random(),
          speed: 1.3 + Math.random() * 0.9,
          radius: 0.22 + Math.random() * 0.22,
          height: 0.78 + Math.random() * 0.52,
        });
      }
    }
  }

  public spawnPortalWarpBurst(x: number, z: number, colorHex: number): void {
    // 1. Vertical glowing light-pillar flash beam
    const beamMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const beamMesh = new THREE.Mesh(this.beamGeo, beamMat);
    beamMesh.position.set(x, 0.9, z);
    beamMesh.scale.set(1.0, 1.8, 1.0);
    this.group.add(beamMesh);
    this.beams.push({ mesh: beamMesh, life: 0, maxLife: 0.42, baseHeight: 1.8 });

    // 2. Dual staggered expanding shockwave rings (horizontal + orbital tilted)
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: rIdx === 0 ? colorHex : 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
      ringMesh.position.set(x, 0.14 + rIdx * 0.08, z);
      ringMesh.scale.setScalar(0.35);
      if (rIdx === 1) {
        ringMesh.rotation.z = 0.35;
        ringMesh.rotation.x = 0.22;
      }
      this.group.add(ringMesh);
      this.rings.push({
        mesh: ringMesh,
        life: -rIdx * 0.05,
        maxLife: 0.52 + rIdx * 0.1,
        startScale: 0.35,
        endScale: 2.8 + rIdx * 0.5,
        riseHeight: 0.45 + rIdx * 0.35,
        tiltSpeed: rIdx === 1 ? 3.2 : 0,
      });
    }

    // 3. Rich helical + radial plasma sparks
    const sparkCount = 34;
    for (let i = 0; i < sparkCount; i++) {
      const isCore = i % 3 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: isCore ? 0xffffff : colorHex,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.octGeo, mat);
      const ang = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.25;
      const spd = 1.8 + Math.random() * 3.1;
      mesh.position.set(
        x + Math.cos(ang) * 0.16,
        0.18 + Math.random() * 0.45,
        z + Math.sin(ang) * 0.16
      );
      const baseScale = isCore ? 0.65 + Math.random() * 0.55 : 0.8 + Math.random() * 0.95;
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          2.2 + Math.random() * 2.9,
          Math.sin(ang) * spd
        ),
        life: 0,
        maxLife: 0.48 + Math.random() * 0.32,
        gravity: 5.2,
        spin: new THREE.Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        baseScale,
      });
    }
  }

  public spawnPortalSwapArc(
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    colorHex: number
  ): void {
    // Synchronized shockwave rings + vertical flash pillars at both endpoints
    for (const [px, pz] of [
      [x1, z1],
      [x2, z2],
    ]) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
      ringMesh.position.set(px, 0.16, pz);
      ringMesh.scale.setScalar(0.4);
      this.group.add(ringMesh);
      this.rings.push({
        mesh: ringMesh,
        life: 0,
        maxLife: 0.56,
        startScale: 0.4,
        endScale: 2.5,
        riseHeight: 0.55,
        tiltSpeed: 0,
      });

      const beamMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const beamMesh = new THREE.Mesh(this.beamGeo, beamMat);
      beamMesh.position.set(px, 0.75, pz);
      beamMesh.scale.set(0.85, 1.5, 0.85);
      this.group.add(beamMesh);
      this.beams.push({ mesh: beamMesh, life: 0, maxLife: 0.36, baseHeight: 1.5 });
    }

    // Glowing twin-helix energy arc across the garage
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = THREE.MathUtils.lerp(x1, x2, t);
      const pz = THREE.MathUtils.lerp(z1, z2, t);
      const arcLift = Math.sin(t * Math.PI) * 1.45;
      const spiral = Math.sin(t * Math.PI * 6) * 0.14;
      const py = 0.22 + arcLift;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 4 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 0.96,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.octGeo, mat);
      mesh.position.set(px + spiral, py, pz - spiral);
      const baseScale = 0.65 + Math.sin(t * Math.PI) * 0.65;
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 0.85,
          0.9 + Math.random() * 0.85,
          (Math.random() - 0.5) * 0.85
        ),
        life: 0,
        maxLife: 0.54 + Math.random() * 0.24,
        gravity: 1.4,
        spin: new THREE.Vector3(5, 5, 5),
        baseScale,
      });
    }
  }

  public spawnRewindPulse(x: number, z: number, colorHex = 0xa855f7): void {
    // Imploding temporal ring (shrinks inward for crisp rewind feel)
    const ringMat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.set(x, 0.3, z);
    ringMesh.scale.setScalar(2.1);
    this.group.add(ringMesh);
    this.rings.push({
      mesh: ringMesh,
      life: 0,
      maxLife: 0.36,
      startScale: 2.1,
      endScale: 0.2,
      riseHeight: -0.18,
      tiltSpeed: -2.2,
    });

    // Inward-pulling temporal motes
    const target = new THREE.Vector3(x, 0.25, z);
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2;
      const dist = 0.85 + Math.random() * 0.55;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x38bdf8 : colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.octGeo, mat);
      mesh.position.set(x + Math.cos(ang) * dist, 0.35 + Math.random() * 0.45, z + Math.sin(ang) * dist);
      const baseScale = 0.65 + Math.random() * 0.45;
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(0, 0, 0),
        life: 0,
        maxLife: 0.34 + Math.random() * 0.12,
        gravity: 0,
        spin: new THREE.Vector3(6, -6, 6),
        baseScale,
        implodeTarget: target,
      });
    }
  }

  public spawnExhaustSpark(x: number, z: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: Math.random() < 0.5 ? 0x38bdf8 : 0xfbbf24,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.octGeo, mat);
    mesh.position.set(x, 0.18 + Math.random() * 0.1, z + (Math.random() - 0.5) * 0.28);
    const baseScale = 0.5 + Math.random() * 0.45;
    mesh.scale.setScalar(baseScale);
    this.group.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3(-2.5 - Math.random() * 1.5, 0.6 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8),
      life: 0,
      maxLife: 0.28 + Math.random() * 0.16,
      gravity: 0.8,
      spin: new THREE.Vector3(5, 5, 5),
      baseScale,
    });
  }

  public spawnVictoryConfetti(x: number, z: number, count = 88): void {
    // 1. Celebratory emerald & gold shockwave rings at the exit gate
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: rIdx === 0 ? 0x22ff99 : 0xffd166,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
      ringMesh.position.set(x, 0.2 + rIdx * 0.12, z);
      ringMesh.scale.setScalar(0.4);
      this.group.add(ringMesh);
      this.rings.push({
        mesh: ringMesh,
        life: -rIdx * 0.08,
        maxLife: 0.65 + rIdx * 0.14,
        startScale: 0.4,
        endScale: 3.4 + rIdx * 0.6,
        riseHeight: 0.55 + rIdx * 0.35,
        tiltSpeed: rIdx === 1 ? 2.4 : -1.6,
      });
    }

    // 2. Lush fluttering 3D confetti ribbons + celebratory sparkle shards
    const palette = [0x22ff99, 0x00e8ff, 0xffd166, 0xff3b4e, 0xa855f7, 0xff9c2a, 0xffffff];
    for (let i = 0; i < count; i++) {
      const col = palette[i % palette.length];
      const isSparkle = i % 5 === 0;
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 1,
        side: THREE.DoubleSide,
        blending: isSparkle ? THREE.AdditiveBlending : THREE.NormalBlending,
        depthWrite: !isSparkle,
      });
      const mesh = new THREE.Mesh(isSparkle ? this.octGeo : this.boxGeo, mat);
      mesh.position.set(
        x + (Math.random() - 0.5) * 1.15,
        0.45 + Math.random() * 0.65,
        z + (Math.random() - 0.5) * 1.15
      );
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      const baseScale = isSparkle ? 0.65 + Math.random() * 0.55 : 1.05 + Math.random() * 1.05;
      const scaleVec = isSparkle
        ? new THREE.Vector3(baseScale, baseScale, baseScale)
        : new THREE.Vector3(baseScale * 1.25, baseScale * 0.18, baseScale * 2.15);
      mesh.scale.copy(scaleVec);
      mesh.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          Math.cos(ang) * spd,
          4.1 + Math.random() * 3.8,
          Math.sin(ang) * spd
        ),
        life: 0,
        maxLife: 1.45 + Math.random() * 0.85,
        gravity: isSparkle ? 5.2 : 3.1,
        spin: new THREE.Vector3(
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14,
          (Math.random() - 0.5) * 14
        ),
        baseScale,
        isConfetti: !isSparkle,
        flutterPhase: Math.random() * Math.PI * 2,
        scaleVec,
      });
    }
  }

  public spawnOilSplash(x: number, z: number): void {
    const palette = [0x0f172a, 0x3b0764, 0x06b6d4, 0x10b981, 0x6366f1];
    // Expanding dark iridescent puddle ripple
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.set(x, 0.06, z);
    ringMesh.scale.setScalar(0.35);
    this.group.add(ringMesh);
    this.rings.push({
      mesh: ringMesh,
      life: 0,
      maxLife: 0.45,
      startScale: 0.35,
      endScale: 2.1,
      riseHeight: 0.08,
      tiltSpeed: 0,
    });

    for (let i = 0; i < 22; i++) {
      const col = palette[i % palette.length];
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.95,
      });
      const mesh = new THREE.Mesh(this.octGeo, mat);
      const ang = (i / 22) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 1.4 + Math.random() * 2.4;
      const baseScale = 0.55 + Math.random() * 0.7;
      mesh.position.set(x, 0.14, z);
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 1.8 + Math.random() * 1.9, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.42 + Math.random() * 0.24,
        gravity: 7.5,
        spin: new THREE.Vector3(6, 8, 5),
        baseScale,
      });
    }
  }

  public spawnOilTrailDroplet(x: number, z: number, velX: number, velZ: number): void {
    const palette = [0x0f172a, 0x38bdf8, 0x6366f1, 0x10b981];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[Math.floor(Math.random() * palette.length)],
        transparent: true,
        opacity: 0.9,
      });
      const mesh = new THREE.Mesh(this.octGeo, mat);
      const baseScale = 0.34 + Math.random() * 0.36;
      mesh.position.set(
        x + (Math.random() - 0.5) * 0.36,
        0.1,
        z + (Math.random() - 0.5) * 0.36
      );
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          -velX * 0.28 + (Math.random() - 0.5) * 1.4,
          1.1 + Math.random() * 1.2,
          -velZ * 0.28 + (Math.random() - 0.5) * 1.4
        ),
        life: 0,
        maxLife: 0.26 + Math.random() * 0.16,
        gravity: 8.0,
        spin: new THREE.Vector3(5, 7, 4),
        baseScale,
      });
    }
  }

  public spawnConeKnockBurst(x: number, z: number): void {
    const palette = [0xff6b00, 0xff9c2a, 0xffffff, 0xfacc15];
    for (let i = 0; i < 18; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0.96,
      });
      const mesh = new THREE.Mesh(this.boxGeo, mat);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 2.6;
      const baseScale = 0.55 + Math.random() * 0.65;
      mesh.position.set(x, 0.25, z);
      mesh.scale.setScalar(baseScale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.4 + Math.random() * 2.2, Math.sin(ang) * spd),
        life: 0,
        maxLife: 0.44 + Math.random() * 0.22,
        gravity: 7.2,
        spin: new THREE.Vector3(10, 12, 9),
        baseScale,
      });
    }
  }

  public spawnGhostWarpRipple(x: number, z: number): void {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00f5d4,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ringMesh = new THREE.Mesh(this.ringGeo, ringMat);
    ringMesh.position.set(x, 0.14, z);
    ringMesh.scale.setScalar(0.3);
    this.group.add(ringMesh);
    this.rings.push({
      mesh: ringMesh,
      life: 0,
      maxLife: 0.42,
      startScale: 0.3,
      endScale: 2.2,
      riseHeight: 0.32,
      tiltSpeed: 2.5,
    });
  }

  public update(dt: number, elapsed: number): void {
    // Ambient portal motes
    for (const m of this.motes) {
      const cycle = ((elapsed * m.speed + m.phase) % (Math.PI * 2)) / (Math.PI * 2);
      const ang = m.phase + elapsed * 1.9;
      const r = m.radius * (1 - cycle * 0.38);
      m.mesh.position.set(
        m.origin.x + Math.cos(ang) * r,
        m.origin.y + cycle * m.height,
        m.origin.z + Math.sin(ang) * r
      );
      m.mesh.rotation.y = elapsed * 2.8 + m.phase;
      const mat = m.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.9;
    }

    // Expanding / imploding rings
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dt;
      if (r.life < 0) {
        r.mesh.visible = false;
        continue;
      }
      r.mesh.visible = true;
      const t = Math.min(1, r.life / r.maxLife);
      const ease = 1 - Math.pow(1 - t, 3);
      const sc = THREE.MathUtils.lerp(r.startScale, r.endScale, ease);
      r.mesh.scale.setScalar(Math.max(0.05, sc));
      r.mesh.position.y = Math.max(0.05, 0.14 + ease * r.riseHeight);
      if (r.tiltSpeed !== 0) {
        r.mesh.rotation.y += r.tiltSpeed * dt;
      }
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.92;
      if (t >= 1) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
      }
    }

    // Vertical flash beams
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life += dt;
      const t = Math.min(1, b.life / b.maxLife);
      const ease = 1 - Math.pow(1 - t, 2);
      const radiusScale = 1 - ease * 0.72;
      const heightScale = b.baseHeight * (1 + ease * 0.65);
      b.mesh.scale.set(Math.max(0.05, radiusScale), heightScale, Math.max(0.05, radiusScale));
      b.mesh.position.y = heightScale * 0.5;
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.78;
      if (t >= 1) {
        this.group.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }

    // Burst, confetti & implode particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      const t = Math.min(1, p.life / p.maxLife);

      if (p.implodeTarget) {
        p.mesh.position.lerp(p.implodeTarget, Math.min(1, dt * 11));
      } else {
        p.vel.y -= p.gravity * dt;
        if (p.isConfetti) {
          // Gentle aerodynamic drag + horizontal flutter sway
          const drag = Math.exp(-dt * 1.45);
          p.vel.x *= drag;
          p.vel.z *= drag;
          p.vel.y = Math.max(p.vel.y, -1.85);
          const sway = Math.sin(elapsed * 7.5 + (p.flutterPhase ?? 0)) * 0.85 * dt;
          p.mesh.position.x += sway;
          p.mesh.position.z += Math.cos(elapsed * 6.2 + (p.flutterPhase ?? 0)) * 0.65 * dt;
        }
        p.mesh.position.addScaledVector(p.vel, dt);
        if (p.mesh.position.y < 0.04) {
          p.mesh.position.y = 0.04;
          p.vel.y *= p.isConfetti ? -0.15 : -0.35;
          p.vel.x *= 0.65;
          p.vel.z *= 0.65;
        }
      }

      p.mesh.rotation.x += p.spin.x * dt;
      p.mesh.rotation.y += p.spin.y * dt;
      p.mesh.rotation.z += p.spin.z * dt;

      if (p.scaleVec) {
        const fadeScale = 1 - Math.max(0, (t - 0.55) / 0.45) * 0.75;
        p.mesh.scale.copy(p.scaleVec).multiplyScalar(Math.max(0.02, fadeScale));
      } else {
        const s = p.baseScale * (1 - t * 0.78);
        p.mesh.scale.setScalar(Math.max(0.01, s));
      }
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = p.isConfetti
        ? 1 - Math.max(0, (t - 0.65) / 0.35)
        : 1 - t;
      if (t >= 1) {
        this.group.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
      }
    }
  }
}
