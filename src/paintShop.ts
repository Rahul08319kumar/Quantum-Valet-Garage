import * as THREE from 'three';
import { LicensePlateBadgeId, LicensePlateConfig, PaintShopSave } from './types';

export interface PaintFinishDef {
  id: string;
  name: string;
  cost: number;
  hex: string;
  swatchGradient: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  iridescence?: number;
  iridescenceIOR?: number;
  envMapIntensity?: number;
  haloColor: string;
  careerExclusive?: boolean;
}

export interface RimStyleDef {
  id: string;
  name: string;
  cost: number;
  swatchColor: string;
  accentColor: string;
  color: number;
  metalness: number;
  roughness: number;
  emissive?: number;
  emissiveIntensity?: number;
  careerExclusive?: boolean;
}

export interface DecalStyleDef {
  id: string;
  name: string;
  cost: number;
  description: string;
  previewBadge: string;
  accentHex: string;
  careerExclusive?: boolean;
}

export interface LicensePlateBadgeDef {
  id: LicensePlateBadgeId;
  name: string;
  regionLabel: string;
  plateBg: string;
  plateText: string;
  bandBg: string;
  bandText: string;
  borderColor: string;
  flagColors: [string, string, string];
}

export const LICENSE_PLATE_BADGES: LicensePlateBadgeDef[] = [
  {
    id: 'US',
    name: 'United States',
    regionLabel: 'QUANTUM BAY',
    plateBg: '#f8fafc',
    plateText: '#1e3a8a',
    bandBg: '#1d4ed8',
    bandText: '#ffffff',
    borderColor: '#1e40af',
    flagColors: ['#dc2626', '#ffffff', '#1d4ed8'],
  },
  {
    id: 'JP',
    name: 'Japan',
    regionLabel: 'TOKYO BAY',
    plateBg: '#f8fafc',
    plateText: '#065f46',
    bandBg: '#ffffff',
    bandText: '#dc2626',
    borderColor: '#047857',
    flagColors: ['#ffffff', '#dc2626', '#ffffff'],
  },
  {
    id: 'UK',
    name: 'United Kingdom',
    regionLabel: 'LONDON',
    plateBg: '#fde047',
    plateText: '#0f172a',
    bandBg: '#1e3a8a',
    bandText: '#ffffff',
    borderColor: '#0f172a',
    flagColors: ['#1e3a8a', '#dc2626', '#ffffff'],
  },
  {
    id: 'EU',
    name: 'European Union',
    regionLabel: 'EURO VALET',
    plateBg: '#f8fafc',
    plateText: '#0f172a',
    bandBg: '#1d4ed8',
    bandText: '#fde047',
    borderColor: '#1e293b',
    flagColors: ['#1d4ed8', '#fde047', '#1d4ed8'],
  },
  {
    id: 'DE',
    name: 'Germany',
    regionLabel: 'AUTOBAHN',
    plateBg: '#f8fafc',
    plateText: '#0f172a',
    bandBg: '#111827',
    bandText: '#facc15',
    borderColor: '#111827',
    flagColors: ['#111827', '#dc2626', '#facc15'],
  },
  {
    id: 'FR',
    name: 'France',
    regionLabel: 'COTE D AZUR',
    plateBg: '#f8fafc',
    plateText: '#0f172a',
    bandBg: '#1d4ed8',
    bandText: '#ffffff',
    borderColor: '#1e3a8a',
    flagColors: ['#1d4ed8', '#ffffff', '#dc2626'],
  },
  {
    id: 'CA',
    name: 'Canada',
    regionLabel: 'NORTH DECK',
    plateBg: '#f8fafc',
    plateText: '#991b1b',
    bandBg: '#dc2626',
    bandText: '#ffffff',
    borderColor: '#b91c1c',
    flagColors: ['#dc2626', '#ffffff', '#dc2626'],
  },
  {
    id: 'QV',
    name: 'Quantum VIP',
    regionLabel: 'VIP CONCIERGE',
    plateBg: '#0b1220',
    plateText: '#00e8ff',
    bandBg: '#0891b2',
    bandText: '#fef08a',
    borderColor: '#fbbf24',
    flagColors: ['#00e8ff', '#fbbf24', '#a855f7'],
  },
];

export const DEFAULT_LICENSE_PLATE: LicensePlateConfig = {
  text: 'Q-VALET',
  badge: 'US',
};

export function sanitizeLicensePlateText(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9 -]/g, '')
    .slice(0, 8);
  return cleaned;
}

export function getLicensePlateBadge(id: string): LicensePlateBadgeDef {
  return LICENSE_PLATE_BADGES.find((b) => b.id === id) ?? LICENSE_PLATE_BADGES[0];
}

export const PAINT_FINISHES: PaintFinishDef[] = [
  {
    id: 'crimson_stock',
    name: 'Valet Red',
    cost: 0,
    hex: '#e82436',
    swatchGradient: 'linear-gradient(135deg, #ff4d5e 0%, #c8102e 100%)',
    metalness: 0.42,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.5,
    haloColor: '#ff3b4e',
  },
  {
    id: 'crimson_metallic',
    name: 'Crimson Metallic',
    cost: 3,
    hex: '#d90429',
    swatchGradient: 'linear-gradient(135deg, #ff3355 0%, #8d0801 55%, #ff6b81 100%)',
    metalness: 0.78,
    roughness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.3,
    iridescenceIOR: 1.4,
    envMapIntensity: 1.9,
    haloColor: '#ff2a4b',
  },
  {
    id: 'midnight_chrome',
    name: 'Midnight Chrome',
    cost: 6,
    hex: '#283852',
    swatchGradient: 'linear-gradient(135deg, #94a3b8 0%, #1e293b 48%, #38bdf8 100%)',
    metalness: 0.96,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.2,
    envMapIntensity: 2.35,
    haloColor: '#38bdf8',
  },
  {
    id: 'solar_gold',
    name: 'Solar Gold',
    cost: 9,
    hex: '#f59e0b',
    swatchGradient: 'linear-gradient(135deg, #fef08a 0%, #d97706 55%, #f59e0b 100%)',
    metalness: 0.88,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.38,
    iridescenceIOR: 1.35,
    envMapIntensity: 2.1,
    haloColor: '#fbbf24',
  },
  {
    id: 'emerald_pearl',
    name: 'Emerald Pearl',
    cost: 12,
    hex: '#10b981',
    swatchGradient: 'linear-gradient(135deg, #6ee7b7 0%, #047857 55%, #22d3ee 100%)',
    metalness: 0.68,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.68,
    iridescenceIOR: 1.45,
    envMapIntensity: 1.95,
    haloColor: '#22ff99',
  },
  {
    id: 'cyber_violet',
    name: 'Cyber Violet',
    cost: 15,
    hex: '#7c3aed',
    swatchGradient: 'linear-gradient(135deg, #e879f9 0%, #5b21b6 55%, #00e8ff 100%)',
    metalness: 0.78,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.8,
    iridescenceIOR: 1.5,
    envMapIntensity: 2.05,
    haloColor: '#c084fc',
  },
  {
    id: 'arctic_titanium',
    name: 'Arctic Titanium',
    cost: 18,
    hex: '#e2e8f0',
    swatchGradient: 'linear-gradient(135deg, #ffffff 0%, #94a3b8 55%, #e0f2fe 100%)',
    metalness: 0.9,
    roughness: 0.09,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.22,
    envMapIntensity: 2.2,
    haloColor: '#e2e8f0',
  },
  {
    id: 'quantum_cyan',
    name: 'Quantum Cyan',
    cost: 24,
    hex: '#06b6d4',
    swatchGradient: 'linear-gradient(135deg, #67e8f9 0%, #0284c7 52%, #a855f7 100%)',
    metalness: 0.82,
    roughness: 0.09,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.92,
    iridescenceIOR: 1.55,
    envMapIntensity: 2.25,
    haloColor: '#00e8ff',
  },
  // Career Campaign Exclusive VIP Finishes
  {
    id: 'rose_velvet',
    name: 'Velvet Rose Pearl',
    cost: 0,
    hex: '#db2777',
    swatchGradient: 'linear-gradient(135deg, #f9a8d4 0%, #be185d 55%, #ec4899 100%)',
    metalness: 0.72,
    roughness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.62,
    iridescenceIOR: 1.45,
    envMapIntensity: 2.0,
    haloColor: '#f472b6',
    careerExclusive: true,
  },
  {
    id: 'champagne_silk',
    name: 'Champagne Silk',
    cost: 0,
    hex: '#e7c89b',
    swatchGradient: 'linear-gradient(135deg, #fef3c7 0%, #d4a373 55%, #f5deb3 100%)',
    metalness: 0.84,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.35,
    envMapIntensity: 2.1,
    haloColor: '#fde68a',
    careerExclusive: true,
  },
  {
    id: 'obsidian_gold',
    name: 'Obsidian Gold',
    cost: 0,
    hex: '#1c1917',
    swatchGradient: 'linear-gradient(135deg, #fbbf24 0%, #1c1917 48%, #d97706 100%)',
    metalness: 0.94,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 0.55,
    iridescenceIOR: 1.5,
    envMapIntensity: 2.35,
    haloColor: '#fbbf24',
    careerExclusive: true,
  },
  {
    id: 'prismatic_opal',
    name: 'Prismatic Opal',
    cost: 0,
    hex: '#c4b5fd',
    swatchGradient: 'linear-gradient(135deg, #a5f3fc 0%, #c084fc 50%, #f9a8d4 100%)',
    metalness: 0.76,
    roughness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    iridescence: 1.0,
    iridescenceIOR: 1.62,
    envMapIntensity: 2.3,
    haloColor: '#c084fc',
    careerExclusive: true,
  },
  {
    id: 'apex_nebula',
    name: 'Apex Nebula',
    cost: 0,
    hex: '#4f46e5',
    swatchGradient: 'linear-gradient(135deg, #00e8ff 0%, #4338ca 45%, #ff3b4e 100%)',
    metalness: 0.9,
    roughness: 0.07,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    iridescence: 1.0,
    iridescenceIOR: 1.7,
    envMapIntensity: 2.45,
    haloColor: '#00e8ff',
    careerExclusive: true,
  },
];

export const RIM_STYLES: RimStyleDef[] = [
  {
    id: 'classic_alloy',
    name: 'Classic Alloy',
    cost: 0,
    swatchColor: '#cbd5e1',
    accentColor: '#f8fafc',
    color: 0xeaf1f8,
    metalness: 0.96,
    roughness: 0.12,
  },
  {
    id: 'gold_mesh',
    name: 'Gold Mesh',
    cost: 5,
    swatchColor: '#d97706',
    accentColor: '#fde047',
    color: 0xf5b82e,
    metalness: 0.95,
    roughness: 0.13,
    emissive: 0x3b2400,
    emissiveIntensity: 0.25,
  },
  {
    id: 'neon_carbon',
    name: 'Neon Carbon',
    cost: 10,
    swatchColor: '#0f172a',
    accentColor: '#00e8ff',
    color: 0x162033,
    metalness: 0.72,
    roughness: 0.22,
    emissive: 0x00e8ff,
    emissiveIntensity: 0.85,
  },
  {
    id: 'crimson_forged',
    name: 'Crimson Forged',
    cost: 14,
    swatchColor: '#27121c',
    accentColor: '#ff3b4e',
    color: 0x261520,
    metalness: 0.82,
    roughness: 0.18,
    emissive: 0xff2a44,
    emissiveIntensity: 0.78,
  },
  // Career Campaign Exclusive VIP Rims
  {
    id: 'platinum_turbine',
    name: 'Platinum Turbine',
    cost: 0,
    swatchColor: '#e2e8f0',
    accentColor: '#38bdf8',
    color: 0xf8fafc,
    metalness: 0.98,
    roughness: 0.08,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.35,
    careerExclusive: true,
  },
  {
    id: 'quantum_halo',
    name: 'Quantum Halo',
    cost: 0,
    swatchColor: '#1e1b4b',
    accentColor: '#a855f7',
    color: 0x1e1b4b,
    metalness: 0.88,
    roughness: 0.14,
    emissive: 0xa855f7,
    emissiveIntensity: 0.9,
    careerExclusive: true,
  },
  {
    id: 'solar_prism',
    name: 'Solar Prism',
    cost: 0,
    swatchColor: '#7c2d12',
    accentColor: '#fbbf24',
    color: 0xfbbf24,
    metalness: 0.96,
    roughness: 0.1,
    emissive: 0xf97316,
    emissiveIntensity: 0.75,
    careerExclusive: true,
  },
];

export const DECAL_STYLES: DecalStyleDef[] = [
  {
    id: 'none',
    name: 'Factory Clean',
    cost: 0,
    description: 'Pure clearcoat finish with no vinyl graphics.',
    previewBadge: 'CLEAN',
    accentHex: '#94a3b8',
  },
  {
    id: 'twin_stripes',
    name: 'Twin Racing Stripes',
    cost: 4,
    description: 'Classic dual center racing stripes across hood & roof.',
    previewBadge: '══',
    accentHex: '#f8fafc',
  },
  {
    id: 'side_bolt',
    name: 'Side Bolt',
    cost: 8,
    description: 'Electric gold lightning streak along both flanks.',
    previewBadge: '⚡',
    accentHex: '#fbbf24',
  },
  {
    id: 'checkered_hood',
    name: 'Checkered Hood',
    cost: 12,
    description: 'Motorsport checkered racing band across hood & roof.',
    previewBadge: '🏁',
    accentHex: '#e2e8f0',
  },
  {
    id: 'quantum_crest',
    name: 'Quantum Crest',
    cost: 16,
    description: 'Luminous cyan-amber portal crest on hood, roof & flanks.',
    previewBadge: '◈',
    accentHex: '#00e8ff',
  },
  // Career Campaign Exclusive VIP Decals
  {
    id: 'vip_crest',
    name: 'VIP Crown Stripe',
    cost: 0,
    description: 'Executive gold-and-white VIP concierge stripe with crown emblem.',
    previewBadge: '👑',
    accentHex: '#fbbf24',
    careerExclusive: true,
  },
  {
    id: 'chrono_grid',
    name: 'Chrono Circuit',
    cost: 0,
    description: 'Luminous cyan temporal circuit traces across hood & doors.',
    previewBadge: '⏱',
    accentHex: '#22d3ee',
    careerExclusive: true,
  },
  {
    id: 'stardust_wave',
    name: 'Stardust Wave',
    cost: 0,
    description: 'Harmonic violet-gold acoustic wave wrap for nocturnal runs.',
    previewBadge: '✦',
    accentHex: '#c084fc',
    careerExclusive: true,
  },
  {
    id: 'imperial_wings',
    name: 'Imperial Wings',
    cost: 0,
    description: 'Sovereign gold-crimson aero wings earned in Master Boss Garages.',
    previewBadge: '⚜',
    accentHex: '#f59e0b',
    careerExclusive: true,
  },
];

export const DEFAULT_PAINT_SHOP: PaintShopSave = {
  unlockedPaints: ['crimson_stock'],
  unlockedRims: ['classic_alloy'],
  unlockedDecals: ['none'],
  equippedPaint: 'crimson_stock',
  equippedRim: 'classic_alloy',
  equippedDecal: 'none',
  applyToFleet: false,
  spentStars: 0,
  licensePlate: { ...DEFAULT_LICENSE_PLATE },
};

export function getPaintFinish(id: string): PaintFinishDef {
  return PAINT_FINISHES.find((p) => p.id === id) ?? PAINT_FINISHES[0];
}

export function getRimStyle(id: string): RimStyleDef {
  return RIM_STYLES.find((r) => r.id === id) ?? RIM_STYLES[0];
}

export function getDecalStyle(id: string): DecalStyleDef {
  return DECAL_STYLES.find((d) => d.id === id) ?? DECAL_STYLES[0];
}

export interface DecalTextureSet {
  topMap: THREE.CanvasTexture;
  sideMap: THREE.CanvasTexture | null;
  emissive: boolean;
}

/**
 * Generates crisp procedural vinyl decal textures (top hood/roof & side flanks)
 * for the selected decal style so they render sharply on 3D car overlays.
 */
export function createDecalTextureSet(
  decalId: string,
  maxAniso = 8
): DecalTextureSet | null {
  if (decalId === 'none') return null;

  const makeTex = (canvas: HTMLCanvasElement): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  };

  if (decalId === 'twin_stripes') {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);

    // Subtle dark pinstripe edge for contrast on light paints
    ctx.fillStyle = 'rgba(10, 15, 28, 0.55)';
    ctx.fillRect(0, 62, 512, 46);
    ctx.fillRect(0, 148, 512, 46);

    // Crisp bright white twin stripes
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 66, 512, 38);
    ctx.fillRect(0, 152, 512, 38);

    // Thin inner accent pinstripes
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 52, 512, 6);
    ctx.fillRect(0, 198, 512, 6);

    return { topMap: makeTex(c), sideMap: null, emissive: false };
  }

  if (decalId === 'side_bolt') {
    // Top hood accent chevron
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);
    tctx.fillStyle = '#fbbf24';
    tctx.beginPath();
    tctx.moveTo(470, 128);
    tctx.lineTo(310, 74);
    tctx.lineTo(350, 128);
    tctx.lineTo(310, 182);
    tctx.closePath();
    tctx.fill();
    tctx.strokeStyle = '#ffffff';
    tctx.lineWidth = 5;
    tctx.stroke();

    // Side lightning bolt
    const sideC = document.createElement('canvas');
    sideC.width = 512;
    sideC.height = 128;
    const sctx = sideC.getContext('2d')!;
    sctx.clearRect(0, 0, 512, 128);

    const grad = sctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#f59e0b');
    grad.addColorStop(0.55, '#fde047');
    grad.addColorStop(1, '#ffffff');

    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.moveTo(26, 76);
    sctx.lineTo(245, 58);
    sctx.lineTo(212, 92);
    sctx.lineTo(486, 44);
    sctx.lineTo(280, 36);
    sctx.lineTo(314, 14);
    sctx.lineTo(95, 52);
    sctx.closePath();
    sctx.fill();

    sctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
    sctx.lineWidth = 4;
    sctx.stroke();

    return { topMap: makeTex(topC), sideMap: makeTex(sideC), emissive: true };
  }

  if (decalId === 'checkered_hood') {
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);

    // Center racing band with crisp motorsport checkerboard
    const cell = 24;
    const yStart = 80;
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < Math.ceil(512 / cell); col++) {
        tctx.fillStyle = (r + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
        tctx.fillRect(col * cell, yStart + r * cell, cell, cell);
      }
    }
    // Red/gold trim borders
    tctx.fillStyle = '#fbbf24';
    tctx.fillRect(0, yStart - 6, 512, 6);
    tctx.fillRect(0, yStart + rows * cell, 512, 6);

    // Side checkered lower band
    const sideC = document.createElement('canvas');
    sideC.width = 512;
    sideC.height = 128;
    const sctx = sideC.getContext('2d')!;
    sctx.clearRect(0, 0, 512, 128);
    const scell = 22;
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < Math.ceil(512 / scell); col++) {
        sctx.fillStyle = (r + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
        sctx.fillRect(col * scell, 44 + r * scell, scell, scell);
      }
    }

    return { topMap: makeTex(topC), sideMap: makeTex(sideC), emissive: false };
  }

  if (decalId === 'quantum_crest') {
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);

    // Glowing cyan + amber quantum twin rails
    const railGrad = tctx.createLinearGradient(0, 0, 512, 0);
    railGrad.addColorStop(0, '#ff8c1a');
    railGrad.addColorStop(0.5, '#00e8ff');
    railGrad.addColorStop(1, '#00f5d4');
    tctx.fillStyle = railGrad;
    tctx.fillRect(0, 90, 512, 10);
    tctx.fillRect(0, 156, 512, 10);

    // Central Quantum Diamond Crest
    tctx.save();
    tctx.translate(280, 128);
    tctx.strokeStyle = '#00e8ff';
    tctx.lineWidth = 8;
    tctx.beginPath();
    tctx.moveTo(64, 0);
    tctx.lineTo(0, -48);
    tctx.lineTo(-64, 0);
    tctx.lineTo(0, 48);
    tctx.closePath();
    tctx.stroke();

    tctx.fillStyle = '#ff9c2a';
    tctx.beginPath();
    tctx.moveTo(28, 0);
    tctx.lineTo(0, -20);
    tctx.lineTo(-28, 0);
    tctx.lineTo(0, 20);
    tctx.closePath();
    tctx.fill();
    tctx.restore();

    // Side quantum pulse line
    const sideC = document.createElement('canvas');
    sideC.width = 512;
    sideC.height = 128;
    const sctx = sideC.getContext('2d')!;
    sctx.clearRect(0, 0, 512, 128);
    const sGrad = sctx.createLinearGradient(0, 0, 512, 0);
    sGrad.addColorStop(0, '#ff8c1a');
    sGrad.addColorStop(0.5, '#00e8ff');
    sGrad.addColorStop(1, '#22ff99');
    sctx.strokeStyle = sGrad;
    sctx.lineWidth = 10;
    sctx.beginPath();
    sctx.moveTo(16, 68);
    sctx.lineTo(180, 68);
    sctx.lineTo(220, 34);
    sctx.lineTo(260, 96);
    sctx.lineTo(300, 68);
    sctx.lineTo(496, 68);
    sctx.stroke();

    return { topMap: makeTex(topC), sideMap: makeTex(sideC), emissive: true };
  }

  if (decalId === 'vip_crest') {
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);
    tctx.fillStyle = '#fbbf24';
    tctx.fillRect(0, 86, 512, 84);
    tctx.fillStyle = '#0f172a';
    tctx.fillRect(0, 96, 512, 64);
    tctx.fillStyle = '#fef08a';
    tctx.fillRect(0, 118, 512, 20);
    // Crown emblem
    tctx.fillStyle = '#fbbf24';
    tctx.beginPath();
    tctx.moveTo(230, 154);
    tctx.lineTo(236, 102);
    tctx.lineTo(256, 128);
    tctx.lineTo(276, 98);
    tctx.lineTo(296, 128);
    tctx.lineTo(316, 102);
    tctx.lineTo(322, 154);
    tctx.closePath();
    tctx.fill();
    return { topMap: makeTex(topC), sideMap: null, emissive: false };
  }

  if (decalId === 'chrono_grid') {
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);
    tctx.strokeStyle = '#22d3ee';
    tctx.lineWidth = 6;
    for (let x = 24; x < 512; x += 64) {
      tctx.beginPath();
      tctx.moveTo(x, 60);
      tctx.lineTo(x + 24, 90);
      tctx.lineTo(x + 24, 166);
      tctx.lineTo(x, 196);
      tctx.stroke();
    }
    tctx.strokeStyle = '#f8fafc';
    tctx.lineWidth = 4;
    tctx.strokeRect(16, 112, 480, 32);
    return { topMap: makeTex(topC), sideMap: null, emissive: true };
  }

  if (decalId === 'stardust_wave') {
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);
    const g = tctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, '#c084fc');
    g.addColorStop(0.5, '#fbbf24');
    g.addColorStop(1, '#38bdf8');
    tctx.strokeStyle = g;
    tctx.lineWidth = 10;
    for (const offset of [-28, 0, 28]) {
      tctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const y = 128 + offset + Math.sin(x * 0.03) * 20;
        if (x === 0) tctx.moveTo(x, y);
        else tctx.lineTo(x, y);
      }
      tctx.stroke();
    }
    return { topMap: makeTex(topC), sideMap: null, emissive: true };
  }

  if (decalId === 'imperial_wings') {
    const topC = document.createElement('canvas');
    topC.width = 512;
    topC.height = 256;
    const tctx = topC.getContext('2d')!;
    tctx.clearRect(0, 0, 512, 256);
    const g = tctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, '#dc2626');
    g.addColorStop(0.5, '#fbbf24');
    g.addColorStop(1, '#fef08a');
    tctx.fillStyle = g;
    tctx.beginPath();
    tctx.moveTo(480, 128);
    tctx.lineTo(240, 44);
    tctx.lineTo(280, 108);
    tctx.lineTo(60, 88);
    tctx.lineTo(120, 128);
    tctx.lineTo(60, 168);
    tctx.lineTo(280, 148);
    tctx.lineTo(240, 212);
    tctx.closePath();
    tctx.fill();
    tctx.strokeStyle = '#ffffff';
    tctx.lineWidth = 4;
    tctx.stroke();
    return { topMap: makeTex(topC), sideMap: null, emissive: true };
  }

  return null;
}

/**
 * Renders a crisp, stamped custom license plate onto a 2D canvas (512x128)
 * with stylized country/region badge, mounting bolts, and embossed lettering.
 */
export function renderLicensePlateCanvas(
  canvas: HTMLCanvasElement,
  config: LicensePlateConfig
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  const badge = getLicensePlateBadge(config.badge);
  const displayText = sanitizeLicensePlateText(config.text) || 'Q-VALET';

  ctx.clearRect(0, 0, w, h);

  // Rounded plate background
  const r = 14;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r);
  ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h);
  ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.clip();

  // Metallic plate gradient fill
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, badge.plateBg);
  bgGrad.addColorStop(1, badge.id === 'QV' ? '#111b33' : badge.id === 'UK' ? '#eab308' : '#e2e8f0');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Left country/region emblem strip
  const bandW = 96;
  ctx.fillStyle = badge.bandBg;
  ctx.fillRect(0, 0, bandW, h);

  // Stylized flag/emblem graphic inside left band
  const fx = 16;
  const fy = 18;
  const fw = 64;
  const fh = 42;
  ctx.save();
  ctx.beginPath();
  ctx.rect(fx, fy, fw, fh);
  ctx.clip();

  if (badge.id === 'US') {
    // Stylized stars & stripes
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#ffffff';
      ctx.fillRect(fx, fy + i * 6, fw, 6);
    }
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(fx, fy, 28, 24);
    ctx.fillStyle = '#ffffff';
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      for (let cIdx = 0; cIdx < 4; cIdx++) {
        ctx.fillRect(fx + 3 + cIdx * 6, fy + 3 + rIdx * 7, 3, 3);
      }
    }
  } else if (badge.id === 'JP') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(fx + fw / 2, fy + fh / 2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.strokeRect(fx, fy, fw, fh);
  } else if (badge.id === 'UK') {
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + fw, fy + fh);
    ctx.moveTo(fx + fw, fy);
    ctx.lineTo(fx, fy + fh);
    ctx.stroke();
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + fw, fy + fh);
    ctx.moveTo(fx + fw, fy);
    ctx.lineTo(fx, fy + fh);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx + fw / 2 - 7, fy, 14, fh);
    ctx.fillRect(fx, fy + fh / 2 - 7, fw, 14);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(fx + fw / 2 - 4, fy, 8, fh);
    ctx.fillRect(fx, fy + fh / 2 - 4, fw, 8);
  } else if (badge.id === 'EU') {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.fillStyle = '#fde047';
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const sx = fx + fw / 2 + Math.cos(ang) * 14;
      const sy = fy + fh / 2 + Math.sin(ang) * 14;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (badge.id === 'DE') {
    ctx.fillStyle = '#111827';
    ctx.fillRect(fx, fy, fw, 14);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(fx, fy + 14, fw, 14);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(fx, fy + 28, fw, 14);
  } else if (badge.id === 'FR') {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(fx, fy, fw / 3, fh);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx + fw / 3, fy, fw / 3, fh);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(fx + (2 * fw) / 3, fy, fw / 3, fh);
  } else if (badge.id === 'CA') {
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(fx, fy, 16, fh);
    ctx.fillRect(fx + fw - 16, fy, 16, fh);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx + 16, fy, fw - 32, fh);
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(fx + fw / 2, fy + 8);
    ctx.lineTo(fx + fw / 2 + 10, fy + 22);
    ctx.lineTo(fx + fw / 2 + 5, fy + 26);
    ctx.lineTo(fx + fw / 2 + 2, fy + 34);
    ctx.lineTo(fx + fw / 2 - 2, fy + 34);
    ctx.lineTo(fx + fw / 2 - 5, fy + 26);
    ctx.lineTo(fx + fw / 2 - 10, fy + 22);
    ctx.closePath();
    ctx.fill();
  } else {
    // Quantum VIP crest
    const qg = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
    qg.addColorStop(0, '#00e8ff');
    qg.addColorStop(0.5, '#a855f7');
    qg.addColorStop(1, '#fbbf24');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(fx, fy, fw, fh);
    ctx.strokeStyle = qg;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(fx + fw / 2, fy + 5);
    ctx.lineTo(fx + fw - 12, fy + fh / 2);
    ctx.lineTo(fx + fw / 2, fy + fh - 5);
    ctx.lineTo(fx + 12, fy + fh / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(fx + fw / 2, fy + fh / 2, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Country code label under flag
  ctx.fillStyle = badge.bandText;
  ctx.font = '700 28px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge.id, bandW / 2, 92);

  // Subtle region header at top center
  const textAreaX = bandW + (w - bandW) / 2;
  ctx.fillStyle = badge.id === 'QV' ? '#fbbf24' : badge.borderColor;
  ctx.font = '700 15px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(badge.regionLabel, textAreaX, 11);

  // Embossed plate text
  const fontSize = displayText.length >= 7 ? 62 : 70;
  ctx.font = `700 ${fontSize}px "Chakra Petch", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle emboss shadow
  ctx.fillStyle = badge.id === 'QV' ? 'rgba(0, 232, 255, 0.35)' : 'rgba(15, 23, 42, 0.22)';
  ctx.fillText(displayText, textAreaX + 2, 76 + 2);

  // Main stamped characters
  ctx.fillStyle = badge.plateText;
  ctx.fillText(displayText, textAreaX, 76);

  // Mounting bolts
  for (const bx of [bandW + 22, w - 22]) {
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.arc(bx, 18, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // Outer metallic rim border
  ctx.strokeStyle = badge.borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, w - 8, h - 8);
  ctx.restore();
}

export function createLicensePlateTexture(
  config: LicensePlateConfig,
  maxAniso = 8
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  renderLicensePlateCanvas(canvas, config);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

