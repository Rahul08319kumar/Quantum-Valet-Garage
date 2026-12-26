import * as THREE from 'three';

/**
 * High-definition procedural PBR texture and studio reflection environment generators
 * for Quantum Valet Garage (crisp 8K-style photorealistic-toy PBR look).
 */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Builds a custom high-contrast architectural parking-garage studio environment
 * baked into a PMREM cubemap. Gives car paint, windshields, chrome rims, and
 * the satin-epoxy floor crisp linear overhead LED reflections.
 */
export function buildGarageStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b1322);

  // Dark concrete studio enclosure shell
  const wallMat = new THREE.MeshBasicMaterial({ color: 0x131e33, side: THREE.BackSide });
  const room = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 28), wallMat);
  room.position.y = 4;
  envScene.add(room);

  // Warm-white overhead architectural linear LED softboxes (creates razor-sharp car roof & hood highlights)
  const warmLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 3.3, 3.1) });
  const coolLightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 3.1, 3.8) });
  const cyanAccentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 2.2, 2.8) });
  const amberAccentMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.3, 0.35) });

  const stripGeo = new THREE.PlaneGeometry(14, 1.15);
  for (let i = -2; i <= 2; i++) {
    const strip = new THREE.Mesh(stripGeo, i % 2 === 0 ? warmLightMat : coolLightMat);
    strip.position.set(0, 11.4, i * 4.4);
    strip.rotation.x = Math.PI / 2;
    envScene.add(strip);
  }

  // Secondary cross-lightboxes for crisp diagonal bevel glints
  const sideBoxGeo = new THREE.PlaneGeometry(12, 2.4);
  const leftBox = new THREE.Mesh(sideBoxGeo, coolLightMat);
  leftBox.position.set(-13.2, 6.2, 0);
  leftBox.rotation.y = Math.PI / 2;
  envScene.add(leftBox);

  const backBox = new THREE.Mesh(sideBoxGeo, warmLightMat);
  backBox.position.set(0, 6.8, -13.2);
  envScene.add(backBox);

  // Subtle architectural neon wall accent bands (cyan left, amber right)
  const accentGeo = new THREE.PlaneGeometry(18, 0.55);
  const cyanBar = new THREE.Mesh(accentGeo, cyanAccentMat);
  cyanBar.position.set(-13.4, 2.4, 0);
  cyanBar.rotation.y = Math.PI / 2;
  envScene.add(cyanBar);

  const amberBar = new THREE.Mesh(accentGeo, amberAccentMat);
  amberBar.position.set(13.4, 2.4, 0);
  amberBar.rotation.y = -Math.PI / 2;
  envScene.add(amberBar);

  // Dark floor bounce card so lower flanks of cars have crisp dark-to-light contrast
  const floorBounce = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 28),
    new THREE.MeshBasicMaterial({ color: 0x09101c })
  );
  floorBounce.rotation.x = -Math.PI / 2;
  floorBounce.position.y = -3.8;
  envScene.add(floorBounce);

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envTex = pmrem.fromScene(envScene, 0.025).texture;
  pmrem.dispose();

  // Clean up temporary geometries/materials
  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = obj as THREE.Mesh;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  });

  return envTex;
}

/**
 * Generates a fine automotive metallic-flake micro-normal map (tileable)
 * for photorealistic clearcoat metallic paint sparkle.
 */
export function createMetallicFlakeNormalMap(maxAniso: number): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const rand = mulberry32(90210);

  for (let i = 0; i < size * size; i++) {
    // Subtle random micro-facet tilt for metallic flake glints
    const isFlake = rand() > 0.72;
    const spread = isFlake ? 34 : 8;
    const nx = 128 + Math.round((rand() - 0.5) * spread);
    const ny = 128 + Math.round((rand() - 0.5) * spread);
    const nz = isFlake ? 242 : 253;

    const idx = i * 4;
    data[idx] = Math.max(0, Math.min(255, nx));
    data[idx + 1] = Math.max(0, Math.min(255, ny));
    data[idx + 2] = nz;
    data[idx + 3] = 255;
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a brushed stainless steel / machined alloy normal map.
 */
export function createBrushedMetalNormalMap(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(4242);

  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const shade = 128 + Math.round((rand() - 0.5) * 26);
    ctx.fillStyle = `rgb(128, ${shade}, 252)`;
    ctx.fillRect(0, y, size, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates a matte vulcanized rubber tire tread normal map.
 */
export function createTireTreadNormalMap(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = mulberry32(7731);

  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, size, size);

  // Micro rubber grain
  for (let i = 0; i < 1800; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = 128 + Math.round((rand() - 0.5) * 28);
    ctx.fillStyle = `rgb(${v}, ${v}, 248)`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Diagonal tread grooves
  ctx.strokeStyle = 'rgb(96, 152, 232)';
  ctx.lineWidth = 6;
  for (let x = -size; x < size * 2; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + size * 0.4, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates vertical ribbed aluminum panel normal + roughness maps for delivery trucks.
 */
export function createCargoPanelMaps(maxAniso: number): {
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;

  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, size, size);

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(98, 98, 98)';
  rCtx.fillRect(0, 0, size, size);

  const step = 32;
  for (let x = 0; x < size; x += step) {
    // Beveled panel seam normal
    nCtx.fillStyle = 'rgb(92, 128, 240)';
    nCtx.fillRect(x, 0, 2, size);
    nCtx.fillStyle = 'rgb(164, 128, 240)';
    nCtx.fillRect(x + 2, 0, 2, size);

    // Slightly rougher inside seams
    rCtx.fillStyle = 'rgb(175, 175, 175)';
    rCtx.fillRect(x, 0, 4, size);

    // Subtle rivet dots
    for (let y = 16; y < size; y += 64) {
      nCtx.fillStyle = 'rgb(152, 152, 245)';
      nCtx.beginPath();
      nCtx.arc(x + 8, y, 2.2, 0, Math.PI * 2);
      nCtx.fill();
    }
  }

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 2);
  normalMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 2);
  roughnessMap.anisotropy = maxAniso;

  return { normalMap, roughnessMap };
}

/**
 * Generates crisp yellow-and-black industrial hazard safety stripes.
 */
export function createHazardStripeTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f5b818';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#141923';
  const stripeW = 48;
  for (let i = -size; i < size * 2; i += stripeW * 2) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + stripeW, 0);
    ctx.lineTo(i + stripeW - size, size);
    ctx.lineTo(i - size, size);
    ctx.closePath();
    ctx.fill();
  }

  // Subtle scuff micro-texture
  const rand = mulberry32(1919);
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(rand() * size, rand() * size, 4 + rand() * 14, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates a high-definition 2048x2048 PBR epoxy-concrete garage floor texture set
 * (albedo + parking lines, roughness with tire wear & oil-sheen patches, and expansion-joint normal map).
 */
export function createGarageDeckPBRMaps(
  gridSize: number,
  exitRow: number,
  maxAniso: number
): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 2048;
  const texPx = 1024;
  const cell = size / gridSize;
  const rand = mulberry32(202600 + gridSize * 31 + exitRow * 7);

  // 1. Albedo Canvas (Epoxy-sealed architectural dark slate concrete + subtle wear + crisp bay lines)
  const aCanvas = document.createElement('canvas');
  aCanvas.width = texPx;
  aCanvas.height = texPx;
  const aCtx = aCanvas.getContext('2d')!;
  aCtx.scale(0.5, 0.5);

  // Base architectural satin epoxy-concrete tone
  const bgGrad = aCtx.createRadialGradient(size * 0.5, size * 0.5, size * 0.08, size * 0.5, size * 0.5, size * 0.72);
  bgGrad.addColorStop(0, '#364154');
  bgGrad.addColorStop(0.65, '#2b3547');
  bgGrad.addColorStop(1, '#222b3b');
  aCtx.fillStyle = bgGrad;
  aCtx.fillRect(0, 0, size, size);

  // 2. Roughness Canvas (Lower = glossier epoxy reflections, Higher = matte tire wear / concrete grain)
  const rCanvas = document.createElement('canvas');
  rCanvas.width = texPx;
  rCanvas.height = texPx;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.scale(0.5, 0.5);
  rCtx.fillStyle = 'rgb(112, 112, 112)'; // ~0.44 base satin-epoxy roughness
  rCtx.fillRect(0, 0, size, size);

  // 3. Normal Canvas (Fine concrete micro-grain + recessed expansion joint grooves)
  const nCanvas = document.createElement('canvas');
  nCanvas.width = texPx;
  nCanvas.height = texPx;
  const nCtx = nCanvas.getContext('2d')!;
  nCtx.scale(0.5, 0.5);
  nCtx.fillStyle = 'rgb(128, 128, 255)';
  nCtx.fillRect(0, 0, size, size);

  // Subtle epoxy trowel blotches & glossy micro-sheen variation
  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 55 + rand() * 190;

    const aG = aCtx.createRadialGradient(x, y, 4, x, y, rad);
    const light = rand() > 0.5;
    aG.addColorStop(0, light ? 'rgba(130, 152, 185, 0.045)' : 'rgba(10, 16, 28, 0.06)');
    aG.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = aG;
    aCtx.beginPath();
    aCtx.arc(x, y, rad, 0, Math.PI * 2);
    aCtx.fill();

    // Matching glossy / satin variation in roughness
    const rVal = light ? 74 : 152;
    const rG = rCtx.createRadialGradient(x, y, 6, x, y, rad);
    rG.addColorStop(0, `rgba(${rVal}, ${rVal}, ${rVal}, 0.38)`);
    rG.addColorStop(1, 'rgba(112, 112, 112, 0)');
    rCtx.fillStyle = rG;
    rCtx.beginPath();
    rCtx.arc(x, y, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Fine aggregate micro-speckle for crisp close-up concrete realism
  for (let i = 0; i < 4500; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const s = 1.5 + rand() * 2.4;
    const bright = rand() > 0.48;
    aCtx.fillStyle = bright ? 'rgba(205, 220, 240, 0.06)' : 'rgba(8, 12, 22, 0.09)';
    aCtx.fillRect(x, y, s, s);

    if (i % 2 === 0) {
      const nx = 128 + Math.round((rand() - 0.5) * 30);
      const ny = 128 + Math.round((rand() - 0.5) * 30);
      nCtx.fillStyle = `rgb(${nx}, ${ny}, 248)`;
      nCtx.fillRect(x, y, s, s);
    }
  }

  // Subtle tire wear tracks along lane centers (darker matte rubber scuffs in roughness + faint albedo)
  for (let lane = 0; lane < gridSize; lane++) {
    const center = (lane + 0.5) * cell;
    for (const trackOff of [-cell * 0.24, cell * 0.24]) {
      // Horizontal lane tracks
      aCtx.fillStyle = 'rgba(12, 17, 26, 0.11)';
      aCtx.fillRect(16, center + trackOff - 14, size - 32, 28);
      rCtx.fillStyle = 'rgba(178, 178, 178, 0.28)';
      rCtx.fillRect(16, center + trackOff - 14, size - 32, 28);

      // Vertical lane tracks
      aCtx.fillStyle = 'rgba(12, 17, 26, 0.09)';
      aCtx.fillRect(center + trackOff - 14, 16, 28, size - 32);
      rCtx.fillStyle = 'rgba(172, 172, 172, 0.22)';
      rCtx.fillRect(center + trackOff - 14, 16, 28, size - 32);
    }
  }

  // Subtle oil-sheen glossy micro-spots (extra low roughness for crisp portal/headlight reflections)
  for (let i = 0; i < 18; i++) {
    const ox = (0.12 + rand() * 0.76) * size;
    const oy = (0.12 + rand() * 0.76) * size;
    const orad = 24 + rand() * 48;
    const rGrad = rCtx.createRadialGradient(ox, oy, 2, ox, oy, orad);
    rGrad.addColorStop(0, 'rgba(38, 38, 38, 0.55)');
    rGrad.addColorStop(1, 'rgba(112, 112, 112, 0)');
    rCtx.fillStyle = rGrad;
    rCtx.beginPath();
    rCtx.arc(ox, oy, orad, 0, Math.PI * 2);
    rCtx.fill();

    const aGrad = aCtx.createRadialGradient(ox, oy, 2, ox, oy, orad);
    aGrad.addColorStop(0, 'rgba(15, 22, 36, 0.14)');
    aGrad.addColorStop(1, 'rgba(0,0,0,0)');
    aCtx.fillStyle = aGrad;
    aCtx.beginPath();
    aCtx.arc(ox, oy, orad, 0, Math.PI * 2);
    aCtx.fill();
  }

  // Subtle red-tinted exit lane epoxy coating
  aCtx.fillStyle = 'rgba(232, 36, 54, 0.14)';
  aCtx.fillRect(0, exitRow * cell, size, cell);

  // Subtle diagonal hazard chevrons on the rightmost exit threshold cell
  aCtx.save();
  aCtx.beginPath();
  aCtx.rect(size - cell * 0.34, exitRow * cell + 14, cell * 0.3, cell - 28);
  aCtx.clip();
  aCtx.fillStyle = 'rgba(34, 255, 153, 0.22)';
  for (let y = exitRow * cell - cell; y < (exitRow + 2) * cell; y += 36) {
    aCtx.beginPath();
    aCtx.moveTo(size - cell * 0.34, y);
    aCtx.lineTo(size, y - 48);
    aCtx.lineTo(size, y - 30);
    aCtx.lineTo(size - cell * 0.34, y + 18);
    aCtx.closePath();
    aCtx.fill();
  }
  aCtx.restore();

  // Dashed warm-gold center guide line on exit lane
  aCtx.strokeStyle = 'rgba(255, 218, 128, 0.44)';
  aCtx.lineWidth = 7;
  aCtx.setLineDash([34, 28]);
  aCtx.beginPath();
  aCtx.moveTo(28, (exitRow + 0.5) * cell);
  aCtx.lineTo(size - 28, (exitRow + 0.5) * cell);
  aCtx.stroke();
  aCtx.setLineDash([]);

  // Recessed concrete expansion joint seams + crisp painted parking bay lines
  for (let i = 1; i < gridSize; i++) {
    const pos = Math.round(i * cell);

    // Subtle dark groove in albedo
    aCtx.fillStyle = 'rgba(8, 12, 20, 0.42)';
    aCtx.fillRect(pos - 3, 12, 6, size - 24);
    aCtx.fillRect(12, pos - 3, size - 24, 6);

    // Normal map bevel along expansion joints
    nCtx.fillStyle = 'rgb(74, 128, 232)';
    nCtx.fillRect(pos - 3, 12, 3, size - 24);
    nCtx.fillStyle = 'rgb(182, 128, 232)';
    nCtx.fillRect(pos, 12, 3, size - 24);

    nCtx.fillStyle = 'rgb(128, 74, 232)';
    nCtx.fillRect(12, pos - 3, size - 24, 3);
    nCtx.fillStyle = 'rgb(128, 182, 232)';
    nCtx.fillRect(12, pos, size - 24, 3);

    // Painted crisp white-slate thermoplastic parking lines (slightly glossier paint in roughness!)
    aCtx.strokeStyle = 'rgba(226, 236, 248, 0.34)';
    aCtx.lineWidth = 5;
    aCtx.beginPath();
    aCtx.moveTo(pos, 16);
    aCtx.lineTo(pos, size - 16);
    aCtx.stroke();

    aCtx.beginPath();
    aCtx.moveTo(16, pos);
    aCtx.lineTo(size - 16, pos);
    aCtx.stroke();

    rCtx.strokeStyle = 'rgba(72, 72, 72, 0.65)';
    rCtx.lineWidth = 6;
    rCtx.beginPath();
    rCtx.moveTo(pos, 16);
    rCtx.lineTo(pos, size - 16);
    rCtx.moveTo(16, pos);
    rCtx.lineTo(size - 16, pos);
    rCtx.stroke();
  }

  // Crisp precision intersection markers
  aCtx.fillStyle = 'rgba(248, 250, 252, 0.56)';
  for (let r = 1; r < gridSize; r++) {
    for (let c = 1; c < gridSize; c++) {
      const cx = c * cell;
      const cy = r * cell;
      aCtx.fillRect(cx - 10, cy - 2, 20, 4);
      aCtx.fillRect(cx - 2, cy - 10, 4, 20);
    }
  }

  // Crisp outer safety border stripe
  aCtx.strokeStyle = 'rgba(241, 245, 249, 0.62)';
  aCtx.lineWidth = 14;
  aCtx.strokeRect(10, 10, size - 20, size - 20);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = maxAniso;

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.anisotropy = maxAniso;

  return { map, roughnessMap, normalMap };
}

/**
 * Generates a tileable architectural subterranean concrete slab grid for the surrounding sub-floor.
 */
export function createSubFloorGridTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  aCtx.fillStyle = '#0a1220';
  aCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(8881);
  for (let i = 0; i < 2400; i++) {
    aCtx.fillStyle = rand() > 0.5 ? 'rgba(148, 163, 184, 0.025)' : 'rgba(2, 6, 14, 0.06)';
    aCtx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  // Subtle architectural concrete slab seams
  aCtx.strokeStyle = 'rgba(56, 189, 248, 0.065)';
  aCtx.lineWidth = 2;
  aCtx.strokeRect(1, 1, size - 2, size - 2);
  aCtx.strokeStyle = 'rgba(148, 163, 184, 0.04)';
  aCtx.beginPath();
  aCtx.moveTo(size / 2, 0);
  aCtx.lineTo(size / 2, size);
  aCtx.moveTo(0, size / 2);
  aCtx.lineTo(size, size / 2);
  aCtx.stroke();

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = 'rgb(162, 162, 162)';
  rCtx.fillRect(0, 0, size, size);
  rCtx.strokeStyle = 'rgb(210, 210, 210)';
  rCtx.lineWidth = 4;
  rCtx.strokeRect(2, 2, size - 4, size - 4);

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(22, 22);
  roughnessMap.anisotropy = maxAniso;

  return { map, roughnessMap };
}
