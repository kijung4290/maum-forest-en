import * as THREE from 'three';

let cachedBumpTex: THREE.CanvasTexture | null = null;
let cachedRoughTex: THREE.CanvasTexture | null = null;

/** Deterministic pseudo-random helper so clay textures look consistent and organic */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Procedural tileable Paper Clay bump texture:
 * combines soft hand-molded undulations, subtle thumb-press contours,
 * and fine fibrous paper-clay matte pulp grain.
 */
export function getClayBumpTexture(): THREE.CanvasTexture {
  if (cachedBumpTex) return cachedBumpTex;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base neutral mid-gray
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // 1. Soft organic hand-kneaded clay dimples & ridges
  for (let i = 0; i < 65; i++) {
    const cx = hash2(i, 1.3) * size;
    const cy = hash2(i, 4.7) * size;
    const r = 16 + hash2(i, 9.1) * 34;
    const light = hash2(i, 12.4) > 0.5;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, light ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.16)');
    grad.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Subtle hand-smoothed clay strokes (gentle fingerprint / modeling tool marks)
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 42; i++) {
    const x = hash2(i, 21.1) * size;
    const y = hash2(i, 25.9) * size;
    const rad = 10 + hash2(i, 29.2) * 20;
    const a0 = hash2(i, 31.7) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.09)';
    ctx.beginPath();
    ctx.arc(x, y, rad, a0, a0 + 1.15);
    ctx.stroke();
  }

  // 3. Fine chalky paper-clay fiber grain
  const img = ctx.getImageData(0, 0, size, size);
  const data = img.data;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const grain = (hash2(x * 0.9, y * 0.9) - 0.5) * 24;
      const v = Math.max(0, Math.min(255, data[idx] + grain));
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  cachedBumpTex = tex;
  return tex;
}

/**
 * Procedural chalky matte roughness map for paper clay (0.86 ~ 0.99 roughness).
 */
export function getClayRoughnessTexture(): THREE.CanvasTexture {
  if (cachedRoughTex) return cachedRoughTex;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n = hash2(x * 1.7, y * 1.7);
      // Keep values high (224..252) -> very matte chalky paper-clay finish
      const v = Math.round(224 + n * 28);
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  cachedRoughTex = tex;
  return tex;
}

/** Gently soften vivid digital colors into warm gouache-on-paper-clay pigment */
export function toPaperClayColor(hex: string | number, chalkMix = 0.14): THREE.Color {
  const c = new THREE.Color(hex);
  const chalk = new THREE.Color('#F7F1E5');
  c.lerp(chalk, chalkMix);
  return c;
}

export interface ClayMaterialOptions {
  roughness?: number;
  metalness?: number;
  bumpScale?: number;
  chalkMix?: number;
  transparent?: boolean;
  opacity?: number;
  emissive?: string | number;
  emissiveIntensity?: number;
  useClayTexture?: boolean;
}

/**
 * Create a tactile matte Paper Clay Three.js material with soft powdery sheen
 * and subtle hand-molded surface micro-relief.
 */
export function createPaperClayMaterial(
  color: string | number,
  opts: ClayMaterialOptions = {}
): THREE.MeshPhysicalMaterial {
  const useTex = opts.useClayTexture ?? true;
  const chalkMix = opts.chalkMix ?? 0.12;
  const baseColor = chalkMix > 0 ? toPaperClayColor(color, chalkMix) : new THREE.Color(color);

  return new THREE.MeshPhysicalMaterial({
    color: baseColor,
    roughness: opts.roughness ?? 0.94,
    metalness: opts.metalness ?? 0.0,
    bumpMap: useTex ? getClayBumpTexture() : null,
    bumpScale: opts.bumpScale ?? 0.032,
    roughnessMap: useTex ? getClayRoughnessTexture() : null,
    sheen: 0.34,
    sheenRoughness: 0.92,
    sheenColor: new THREE.Color('#FFF8EC'),
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    emissive: opts.emissive !== undefined ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}
