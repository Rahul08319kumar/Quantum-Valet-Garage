export type PhotoFilterPreset = 'clean' | 'noir' | 'neon_night' | 'warm_sunset';

export interface PhotoModeSettings {
  dofFocus: number;     // 0.0 to 1.0 (screen-space focal plane height / depth focus)
  dofBlur: number;      // 0.0 to 1.0 (blur intensity)
  exposure: number;     // 0.55 to 1.75
  preset: PhotoFilterPreset;
}

export const DEFAULT_PHOTO_SETTINGS: PhotoModeSettings = {
  dofFocus: 0.52,
  dofBlur: 0.25,
  exposure: 1.08,
  preset: 'clean',
};

export interface PhotoPresetMeta {
  id: PhotoFilterPreset;
  label: string;
  shaderIndex: number;
  bloomBoost: number;
}

export const PHOTO_PRESETS: PhotoPresetMeta[] = [
  { id: 'clean', label: 'CLEAN', shaderIndex: 0, bloomBoost: 0 },
  { id: 'noir', label: 'NOIR', shaderIndex: 1, bloomBoost: -0.06 },
  { id: 'neon_night', label: 'NEON NIGHT', shaderIndex: 2, bloomBoost: 0.22 },
  { id: 'warm_sunset', label: 'WARM SUNSET', shaderIndex: 3, bloomBoost: 0.1 },
];

export type PhotoStickerKind =
  | 'valet_pro'
  | 'portal_master'
  | 'quantum_badge'
  | 'three_stars'
  | 'checkered_flag'
  | 'neon_arrow'
  | 'par_clear'
  | 'drift_king';

export interface PhotoStickerDef {
  id: PhotoStickerKind;
  label: string;
  previewText: string;
  accent: string;
  bg: string;
  baseWidth: number;
  baseHeight: number;
}

export interface PlacedSticker {
  uid: string;
  kind: PhotoStickerKind;
  /** Normalized 0..1 viewport coordinates */
  nx: number;
  ny: number;
  scale: number;
  rotationDeg: number;
}

export const PHOTO_STICKERS: PhotoStickerDef[] = [
  {
    id: 'valet_pro',
    label: 'VALET PRO',
    previewText: 'VALET PRO',
    accent: '#00e8ff',
    bg: '#08182e',
    baseWidth: 186,
    baseHeight: 62,
  },
  {
    id: 'portal_master',
    label: 'PORTAL MASTER',
    previewText: 'PORTAL MASTER',
    accent: '#a855f7',
    bg: '#1c0f36',
    baseWidth: 214,
    baseHeight: 64,
  },
  {
    id: 'quantum_badge',
    label: 'QUANTUM VALET',
    previewText: 'QV GARAGE',
    accent: '#ff9c2a',
    bg: '#1f1408',
    baseWidth: 168,
    baseHeight: 168,
  },
  {
    id: 'three_stars',
    label: '3-STAR',
    previewText: '★★★',
    accent: '#fbbf24',
    bg: '#1b1606',
    baseWidth: 176,
    baseHeight: 66,
  },
  {
    id: 'checkered_flag',
    label: 'CHECKERED',
    previewText: '🏁',
    accent: '#f8fafc',
    bg: '#0f172a',
    baseWidth: 136,
    baseHeight: 96,
  },
  {
    id: 'neon_arrow',
    label: 'NEON ARROW',
    previewText: '➔ EXIT',
    accent: '#22ff99',
    bg: '#04241a',
    baseWidth: 164,
    baseHeight: 64,
  },
  {
    id: 'par_clear',
    label: 'PAR CLEAR',
    previewText: 'PAR CLEAR!',
    accent: '#22ff99',
    bg: '#06261d',
    baseWidth: 184,
    baseHeight: 60,
  },
  {
    id: 'drift_king',
    label: 'DRIFT KING',
    previewText: 'DRIFT KING',
    accent: '#ff3b4e',
    bg: '#2a0912',
    baseWidth: 192,
    baseHeight: 62,
  },
];

export function getStickerDef(kind: PhotoStickerKind): PhotoStickerDef {
  return PHOTO_STICKERS.find((s) => s.id === kind) ?? PHOTO_STICKERS[0];
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Renders a crisp, stylized garage sticker onto any 2D canvas context.
 * Used both for interactive sticker badges and final PNG snapshot compositing.
 */
export function drawStickerOnContext(
  ctx: CanvasRenderingContext2D,
  kind: PhotoStickerKind,
  cx: number,
  cy: number,
  scale: number,
  rotationDeg: number
): void {
  const def = getStickerDef(kind);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((rotationDeg * Math.PI) / 180);
  ctx.scale(scale, scale);

  const w = def.baseWidth;
  const h = def.baseHeight;
  const hw = w / 2;
  const hh = h / 2;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;

  if (kind === 'quantum_badge') {
    // Circular metallic Quantum Valet crest badge
    const r = hw - 6;
    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.7, '#09101d');
    grad.addColorStop(1, '#040812');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#00e8ff';
    ctx.beginPath();
    ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ff9c2a';
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, r - 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#00e8ff';
    ctx.font = '700 13px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('QUANTUM', 0, -24);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px "Chakra Petch", sans-serif';
    ctx.fillText('VALET', 0, 2);

    ctx.fillStyle = '#ff9c2a';
    ctx.font = '700 11px "Chakra Petch", sans-serif';
    ctx.fillText('★ GARAGE PRO ★', 0, 28);
  } else if (kind === 'checkered_flag') {
    // Waving checkered racing banner
    drawRoundedRectPath(ctx, -hw, -hh, w, h, 12);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();

    const cols = 6;
    const rows = 4;
    const pad = 10;
    const cw = (w - pad * 2) / cols;
    const ch = (h - pad * 2) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
        ctx.fillRect(-hw + pad + c * cw, -hh + pad + r * ch, cw, ch);
      }
    }
    // Red accent stripe
    ctx.fillStyle = '#ff3b4e';
    ctx.fillRect(-hw + pad, hh - pad - 5, w - pad * 2, 5);
  } else if (kind === 'neon_arrow') {
    // Glowing neon directional arrow plate
    ctx.beginPath();
    ctx.moveTo(-hw + 8, -hh + 10);
    ctx.lineTo(hw - 36, -hh + 10);
    ctx.lineTo(hw - 36, -hh + 2);
    ctx.lineTo(hw - 4, 0);
    ctx.lineTo(hw - 36, hh - 2);
    ctx.lineTo(hw - 36, hh - 10);
    ctx.lineTo(-hw + 8, hh - 10);
    ctx.closePath();

    ctx.fillStyle = 'rgba(4, 36, 26, 0.92)';
    ctx.fill();
    ctx.shadowColor = '#22ff99';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#22ff99';
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#ecfdf5';
    ctx.font = '700 20px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('EXIT ▶', -12, 1);
  } else if (kind === 'three_stars') {
    drawRoundedRectPath(ctx, -hw, -hh, w, h, 33);
    ctx.fillStyle = 'rgba(20, 16, 6, 0.9)';
    ctx.fill();
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fbbf24';
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#fde047';
    ctx.font = '700 34px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★ ★ ★', 0, 2);
  } else {
    // Sleek neon garage stamp plate (VALET PRO, PORTAL MASTER, PAR CLEAR, DRIFT KING)
    drawRoundedRectPath(ctx, -hw, -hh, w, h, 12);
    ctx.fillStyle = def.bg;
    ctx.fill();

    ctx.shadowColor = def.accent;
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.strokeStyle = def.accent;
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    // Inner corner accent bars
    ctx.fillStyle = def.accent;
    ctx.fillRect(-hw + 8, -hh + 8, 6, h - 16);
    ctx.fillRect(hw - 14, -hh + 8, 6, h - 16);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 20px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.previewText, 0, 1);
  }

  ctx.restore();
}

/**
 * Generates a data URL for a sticker preview button or live DOM sticker element.
 */
const stickerUrlCache = new Map<PhotoStickerKind, string>();

export function getStickerDataUrl(kind: PhotoStickerKind): string {
  const cached = stickerUrlCache.get(kind);
  if (cached) return cached;

  const def = getStickerDef(kind);
  const pad = 22;
  const canvas = document.createElement('canvas');
  canvas.width = def.baseWidth + pad * 2;
  canvas.height = def.baseHeight + pad * 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawStickerOnContext(ctx, kind, canvas.width / 2, canvas.height / 2, 1, 0);
  }
  const url = canvas.toDataURL('image/png');
  stickerUrlCache.set(kind, url);
  return url;
}
