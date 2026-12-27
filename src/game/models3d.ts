import * as THREE from 'three';
import type { EnemyKind, WeaponKind } from '../types/game';
import type { PBRTextureSet } from './pbrTextures';

export interface PlayerAnimState {
  time: number;
  dt: number;
  animPhase: number;
  facing: 1 | -1;
  speedMag: number;
  vy: number;
  grounded: boolean;
  jumpsLeft: number;
  dashTimer: number;
  attackTimer: number;
  shieldActive: boolean;
  nearScroll: boolean;
  collectTimer: number;
  squashY: number;
  heightAboveGround?: number;
  hasWeapon: boolean;
  weaponKind: WeaponKind;
}

export interface WeaponSpriteFrame {
  tex: THREE.CanvasTexture;
  w: number;
  h: number;
  aspect: number;
}

export interface SlicedUmarWeaponsSheet {
  pisau: THREE.CanvasTexture[]; // [idle0, idle1, run0..3, windup, slash]
  pedang: THREE.CanvasTexture[]; // [idle0, idle1, run0..3, windup, slash]
  panah: THREE.CanvasTexture[]; // [idle0, idle1, run0..3, aim]
  pistol: THREE.CanvasTexture[]; // [idle0, idle1, run0..3, aim, shoot]
  arrowProjectile: WeaponSpriteFrame | null;
  uniformW: number;
  uniformH: number;
  scaleRatio: number; // uniformH / idleRefHeight so character body matches umar_sheet.png scale
  allTextures: THREE.CanvasTexture[];
}

export interface PlayerRig {
  root: THREE.Group;
  body: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  scarfSegments: THREE.Mesh[];
  weapons: Record<Exclude<WeaponKind, 'none'>, THREE.Group>;
  setWeapon: (w: WeaponKind) => void;
  setFlash: (on: boolean) => void;
  animate: (state: PlayerAnimState) => void;
  hasCombinedWeaponSheet: () => boolean;
  getArrowProjectile: () => WeaponSpriteFrame | null;
  dispose?: () => void;
}

/** Creates a weathered, dusty desert-brown linen CanvasTexture (looks traveled from a long journey). */
function createWeatheredTunicTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Richer weathered earth-brown camel base (darker & dustier near hem/edges)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0.0, '#b58d63');
  baseGrad.addColorStop(0.45, '#a37a51');
  baseGrad.addColorStop(0.8, '#8c6540');
  baseGrad.addColorStop(1.0, '#735030');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Woven rugged linen crosshatch
  for (let i = 0; i < 256; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(62, 38, 18, 0.14)' : 'rgba(232, 200, 160, 0.07)';
    ctx.fillRect(0, i, 256, 2);
    ctx.fillRect(i, 0, 2, 256);
  }

  // Long-journey vertical cloth creases & dusty wear patches
  const scuffs: Array<[number, number, number, number, string]> = [
    [32, 168, 52, 46, 'rgba(92, 62, 36, 0.24)'],
    [138, 184, 68, 54, 'rgba(78, 51, 28, 0.28)'],
    [82, 42, 44, 38, 'rgba(196, 160, 118, 0.16)'],
    [186, 110, 48, 58, 'rgba(84, 56, 32, 0.22)'],
    [16, 98, 38, 52, 'rgba(182, 145, 102, 0.15)'],
  ];
  scuffs.forEach(([x, y, rx, ry, col]) => {
    const rg = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  });

  // Fine desert dust speckles & stitched travel seams
  for (let i = 0; i < 220; i++) {
    const px = (i * 73) % 256;
    const py = (i * 137 + 29) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(210, 178, 138, 0.16)' : 'rgba(65, 42, 22, 0.18)';
    ctx.fillRect(px, py, (i % 3) + 1, 2);
  }
  ctx.strokeStyle = 'rgba(72, 44, 22, 0.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(0, 236);
  ctx.lineTo(256, 236);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** Creates a calibrated 3-band cel-shading gradient map so skin/hair stay crisp matte without specular glare. */
function createCelGradientTexture(): THREE.DataTexture {
  const colors = new Uint8Array([165, 206, 224]);
  const grad = new THREE.DataTexture(colors, 3, 1, THREE.RedFormat);
  grad.minFilter = THREE.NearestFilter;
  grad.magFilter = THREE.NearestFilter;
  grad.generateMipmaps = false;
  grad.needsUpdate = true;
  return grad;
}

/**
 * Paints crisp, high-contrast (#1A120E) heroic facial details onto a 1024x1024
 * transparent canvas mapped tightly onto the front face shell so brows, eyelids,
 * large dark pupils, nose shadow, and confident smirk never look faded from camera.
 */
function createFaceOverlayTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 1024, 1024);

  // Subtle warm cheek shading (#B0734B translucent so it blends into #D99A6C skin)
  const drawCheekWarmth = (cx: number, cy: number) => {
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 86);
    grad.addColorStop(0, 'rgba(176, 98, 56, 0.30)');
    grad.addColorStop(1, 'rgba(176, 98, 56, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 86, 48, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  drawCheekWarmth(250, 528);
  drawCheekWarmth(774, 528);

  // Sharp, high-contrast heroic almond eyes + bold #1A120E brows
  const drawEye = (cx: number, cy: number, side: 1 | -1) => {
    const innerX = cx + side * 84;
    const outerX = cx - side * 88;

    // 1. Cropped almond sclera path
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(innerX, cy + 12);
    ctx.bezierCurveTo(
      cx + side * 34,
      cy - 40,
      cx - side * 40,
      cy - 44,
      outerX,
      cy - 6
    );
    ctx.bezierCurveTo(
      cx - side * 38,
      cy + 36,
      cx + side * 36,
      cy + 36,
      innerX,
      cy + 12
    );
    ctx.closePath();

    // Pure crisp white sclera
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    // Soft upper-lid drop shadow across top of sclera
    ctx.fillStyle = 'rgba(195, 204, 218, 0.55)';
    ctx.fillRect(cx - 110, cy - 48, 220, 20);

    // 2. Large deep dark iris/pupil (#1A120E) filling ~65% of eye height, tucked under upper lid
    const irisX = cx + side * 8;
    const irisY = cy - 2;
    ctx.beginPath();
    ctx.ellipse(irisX, irisY, 45, 44, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1a120e';
    ctx.fill();

    // Subtle dark slate lower iris sheen (#2E323A) for depth
    ctx.beginPath();
    ctx.ellipse(irisX, irisY + 12, 31, 21, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2e323a';
    ctx.fill();

    // Deep pitch pupil center
    ctx.beginPath();
    ctx.ellipse(irisX, irisY + 2, 23, 24, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#110b08';
    ctx.fill();

    // 3. Single crisp white highlight dot at upper-left of iris
    ctx.beginPath();
    ctx.arc(irisX - 15, irisY - 15, 10.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.restore();

    // 4. Crisp thin warm-dark lower eyelid line (avoids heavy glasses look while keeping sharpness)
    ctx.strokeStyle = 'rgba(72, 34, 18, 0.85)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(innerX - side * 10, cy + 16);
    ctx.quadraticCurveTo(cx, cy + 36, outerX + side * 8, cy + 12);
    ctx.stroke();

    // 5. Bold, thick #1A120E upper eyelid line with crisp outer wing
    ctx.fillStyle = '#1a120e';
    ctx.beginPath();
    ctx.moveTo(innerX + side * 6, cy + 10);
    ctx.bezierCurveTo(
      cx + side * 36,
      cy - 37,
      cx - side * 42,
      cy - 41,
      outerX - side * 14,
      cy - 10
    );
    ctx.quadraticCurveTo(outerX - side * 2, cy - 22, outerX + side * 10, cy - 25);
    ctx.bezierCurveTo(
      cx - side * 34,
      cy - 60,
      cx + side * 44,
      cy - 54,
      innerX + side * 6,
      cy + 10
    );
    ctx.closePath();
    ctx.fill();

    // 6. Thick, determined #1A120E eyebrow dipping subtly inward toward nose bridge
    ctx.fillStyle = '#1a120e';
    ctx.beginPath();
    ctx.moveTo(innerX + side * 12, cy - 52);
    ctx.quadraticCurveTo(cx + side * 16, cy - 80, outerX - side * 12, cy - 68);
    ctx.quadraticCurveTo(outerX - side * 24, cy - 54, outerX - side * 10, cy - 49);
    ctx.quadraticCurveTo(cx + side * 18, cy - 56, innerX + side * 6, cy - 30);
    ctx.closePath();
    ctx.fill();
  };

  drawEye(310, 418, 1);
  drawEye(714, 418, -1);

  // Soft warm under-nose shadow & crisp dark-brown tip contour beneath 3D nose
  ctx.fillStyle = 'rgba(155, 86, 46, 0.48)';
  ctx.beginPath();
  ctx.ellipse(512, 550, 34, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(72, 34, 16, 0.88)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(486, 540);
  ctx.quadraticCurveTo(512, 554, 538, 540);
  ctx.stroke();

  // Wider, high-contrast #1A120E confident smirk rising gently toward right cheek
  ctx.strokeStyle = '#1a120e';
  ctx.lineWidth = 10.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(414, 672);
  ctx.quadraticCurveTo(510, 700, 610, 688);
  ctx.stroke();

  // Subtle corner accent + warm lower-lip shadow
  ctx.strokeStyle = '#3a1a0e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(410, 665);
  ctx.lineTo(417, 678);
  ctx.stroke();

  ctx.fillStyle = 'rgba(158, 92, 54, 0.38)';
  ctx.beginPath();
  ctx.ellipse(510, 728, 42, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Creates a rich woven emerald-green cloth texture (#146B48 -> #0E4A32) with soft fold shading. */
function createEmeraldClothTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#0E4A32');
  grad.addColorStop(0.28, '#146B48');
  grad.addColorStop(0.72, '#146B48');
  grad.addColorStop(1, '#0E4A32');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle woven fabric grain & travel dust flecks
  ctx.fillStyle = 'rgba(10, 48, 32, 0.16)';
  for (let i = 0; i < 128; i += 6) {
    ctx.fillRect(0, i, 128, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
/** Creates a soft radial elliptical shadow texture for grounding Umar's 2D sprite on platforms. */
function createSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(18, 12, 8, 0.52)');
  grad.addColorStop(0.55, 'rgba(18, 12, 8, 0.24)');
  grad.addColorStop(1.0, 'rgba(18, 12, 8, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface SlicedSpriteSheet {
  idleFrames: THREE.CanvasTexture[];
  runFrames: THREE.CanvasTexture[];
  airFrames: THREE.CanvasTexture[];
  uniformW: number;
  uniformH: number;
  allTextures: THREE.CanvasTexture[];
}

/**
 * Automatically slices a 3-row transparent sprite sheet (Idle 4 / Run 8 / Air+Dash 4)
 * via offscreen <canvas> alpha > 15 bounding boxes, normalizing every frame onto a uniform
 * canvas with a locked bottom-center foot anchor so feet stay flush on platforms without jitter.
 */
function sliceUmarSpriteSheet(img: HTMLImageElement): SlicedSpriteSheet | null {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return null;

  srcCtx.drawImage(img, 0, 0, w, h);
  const { data } = srcCtx.getImageData(0, 0, w, h);
  const ALPHA_THRESH = 15;

  // 1) Detect 3 horizontal row bands from non-transparent pixels
  const bands: [number, number][] = [];
  let inBand = false;
  let bandStart = 0;
  for (let y = 0; y < h; y++) {
    let rowHasPixel = false;
    const rowOff = y * w * 4 + 3;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4] > ALPHA_THRESH) {
        rowHasPixel = true;
        break;
      }
    }
    if (!inBand && rowHasPixel) {
      inBand = true;
      bandStart = y;
    } else if (inBand && !rowHasPixel) {
      inBand = false;
      if (y - bandStart >= 30) {
        bands.push([bandStart, y - 1]);
      }
    }
  }
  if (inBand && h - bandStart >= 30) {
    bands.push([bandStart, h - 1]);
  }

  const rows: [number, number][] =
    bands.length === 3
      ? bands
      : [
          [0, Math.floor(h / 3) - 1],
          [Math.floor(h / 3), Math.floor((2 * h) / 3) - 1],
          [Math.floor((2 * h) / 3), h - 1],
        ];

  interface FrameBox {
    row: number;
    x0: number;
    x1: number;
    minY: number;
    maxY: number;
    anchorX: number;
  }

  const rawBoxes: FrameBox[] = [];
  const rowCounts = [0, 0, 0];

  // 2) Scan each row horizontally to detect individual character bounding boxes
  for (let r = 0; r < 3; r++) {
    const [ry0, ry1] = rows[r];
    let inCol = false;
    let colStart = 0;

    const finalizeBox = (x0: number, x1: number) => {
      if (x1 - x0 + 1 < 24) return;
      let minY = ry1;
      let maxY = ry0;
      for (let y = ry0; y <= ry1; y++) {
        const rowOff = y * w * 4 + 3;
        for (let x = x0; x <= x1; x++) {
          if (data[rowOff + x * 4] > ALPHA_THRESH) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY <= minY) return;
      const fh = maxY - minY + 1;
      // Compute horizontal body anchor across torso/hips/legs (excludes billowing upper-left scarf)
      const bodyStartY = minY + Math.floor(fh * 0.45);
      let sumX = 0;
      let count = 0;
      for (let y = bodyStartY; y <= maxY; y++) {
        const rowOff = y * w * 4 + 3;
        for (let x = x0; x <= x1; x++) {
          if (data[rowOff + x * 4] > ALPHA_THRESH) {
            sumX += x;
            count++;
          }
        }
      }
      const anchorX = count > 0 ? Math.round(sumX / count) : Math.round((x0 + x1) * 0.5);
      rawBoxes.push({ row: r, x0, x1, minY, maxY, anchorX });
      rowCounts[r]++;
    };

    for (let x = 0; x < w; x++) {
      let colHasPixel = false;
      for (let y = ry0; y <= ry1; y++) {
        if (data[(y * w + x) * 4 + 3] > ALPHA_THRESH) {
          colHasPixel = true;
          break;
        }
      }
      if (!inCol && colHasPixel) {
        inCol = true;
        colStart = x;
      } else if (inCol && !colHasPixel) {
        inCol = false;
        finalizeBox(colStart, x - 1);
      }
    }
    if (inCol) finalizeBox(colStart, w - 1);
  }

  if (rowCounts[0] === 0 || rowCounts[1] === 0 || rowCounts[2] === 0) {
    return null;
  }

  // 3) Uniform frame dimensions across all frames so scarf/hands/feet never clip & aspect stays locked
  let maxLeft = 0;
  let maxRight = 0;
  let maxHeight = 0;
  for (const b of rawBoxes) {
    maxLeft = Math.max(maxLeft, b.anchorX - b.x0);
    maxRight = Math.max(maxRight, b.x1 - b.anchorX);
    maxHeight = Math.max(maxHeight, b.maxY - b.minY + 1);
  }
  const halfW = Math.max(maxLeft, maxRight) + 8;
  const uniformW = halfW * 2;
  const uniformH = maxHeight + 8;

  const idleFrames: THREE.CanvasTexture[] = [];
  const runFrames: THREE.CanvasTexture[] = [];
  const airFrames: THREE.CanvasTexture[] = [];
  const allTextures: THREE.CanvasTexture[] = [];

  for (const b of rawBoxes) {
    const fw = b.x1 - b.x0 + 1;
    const fh = b.maxY - b.minY + 1;
    const fc = document.createElement('canvas');
    fc.width = uniformW;
    fc.height = uniformH;
    const fctx = fc.getContext('2d');
    if (!fctx) continue;

    // Anchor bottom-most foot pixel flush at bottom edge (uniformH) and anchorX at center (halfW)
    const destX = halfW - (b.anchorX - b.x0);
    const destY = uniformH - fh;
    fctx.drawImage(srcCanvas, b.x0, b.minY, fw, fh, destX, destY, fw, fh);

    const tex = new THREE.CanvasTexture(fc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    allTextures.push(tex);
    if (b.row === 0) idleFrames.push(tex);
    else if (b.row === 1) runFrames.push(tex);
    else airFrames.push(tex);
  }

  return { idleFrames, runFrames, airFrames, uniformW, uniformH, allTextures };
}

/**
 * Slices a 4x8 combined Umar + weapons sprite sheet (pisau, pedang, panah, pistol)
 * using alpha-valley-aware grid detection and bottom-center foot anchoring.
 * Row 2 (panah) Col 7 is extracted separately as the arrow projectile sprite.
 */
function sliceUmarWeaponsSheet(img: HTMLImageElement): SlicedUmarWeaponsSheet | null {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) {
    console.error('[UmarWeaponsSheet] Invalid image dimensions:', w, 'x', h);
    return null;
  }

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) {
    console.error('[UmarWeaponsSheet] Failed to acquire 2D canvas context');
    return null;
  }

  srcCtx.drawImage(img, 0, 0, w, h);
  const { data } = srcCtx.getImageData(0, 0, w, h);
  const ALPHA_THRESH = 15;

  const rowCounts = new Int32Array(h);
  for (let y = 0; y < h; y++) {
    const off = y * w * 4 + 3;
    let c = 0;
    for (let x = 0; x < w; x++) {
      if (data[off + x * 4] > ALPHA_THRESH) c++;
    }
    rowCounts[y] = c;
  }

  const findMinY = (target: number): number => {
    const lo = Math.max(1, Math.floor(target - h * 0.08));
    const hi = Math.min(h - 2, Math.floor(target + h * 0.08));
    let bestY = Math.round(target);
    let bestC = Infinity;
    let bestDist = Infinity;
    for (let y = lo; y <= hi; y++) {
      const c = rowCounts[y];
      const d = Math.abs(y - target);
      if (c < bestC || (c === bestC && d < bestDist)) {
        bestC = c;
        bestY = y;
        bestDist = d;
      }
    }
    return bestY;
  };

  const ys = [0, findMinY(h * 0.25), findMinY(h * 0.5), findMinY(h * 0.75), h];

  interface RawCharCell {
    row: number;
    col: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    anchorX: number;
  }

  const rawCells: RawCharCell[] = [];
  let arrowProjectile: WeaponSpriteFrame | null = null;
  const allTextures: THREE.CanvasTexture[] = [];

  for (let r = 0; r < 4; r++) {
    const ry0 = ys[r];
    const ry1 = ys[r + 1];
    const colCounts = new Int32Array(w);
    for (let x = 0; x < w; x++) {
      let c = 0;
      for (let y = ry0; y < ry1; y++) {
        if (data[(y * w + x) * 4 + 3] > ALPHA_THRESH) c++;
      }
      colCounts[x] = c;
    }

    const findMinX = (target: number): number => {
      const lo = Math.max(1, Math.floor(target - w * 0.045));
      const hi = Math.min(w - 2, Math.floor(target + w * 0.045));
      let bestX = Math.round(target);
      let bestC = Infinity;
      let bestDist = Infinity;
      for (let x = lo; x <= hi; x++) {
        const c = colCounts[x];
        const d = Math.abs(x - target);
        if (c < bestC || (c === bestC && d < bestDist)) {
          bestC = c;
          bestX = x;
          bestDist = d;
        }
      }
      return bestX;
    };

    const xs = [0];
    for (let c = 1; c < 8; c++) xs.push(findMinX((w * c) / 8));
    xs.push(w);

    for (let c = 0; c < 8; c++) {
      const sx = xs[c];
      const ex = xs[c + 1];
      let minX = ex;
      let maxX = sx;
      let minY = ry1;
      let maxY = ry0;
      let count = 0;

      for (let y = ry0; y < ry1; y++) {
        const off = y * w * 4 + 3;
        for (let x = sx; x < ex; x++) {
          if (data[off + x * 4] > ALPHA_THRESH) {
            count++;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (count === 0 || maxX < minX || maxY < minY) {
        console.warn(`[UmarWeaponsSheet] Empty cell at row ${r}, col ${c}`);
        continue;
      }

      // Row 2 (panah) Col 7 is the arrow projectile sprite
      if (r === 2 && c === 7) {
        const pad = 4;
        const cx0 = Math.max(0, minX - pad);
        const cy0 = Math.max(0, minY - pad);
        const cx1 = Math.min(w - 1, maxX + pad);
        const cy1 = Math.min(h - 1, maxY + pad);
        const fw = cx1 - cx0 + 1;
        const fh = cy1 - cy0 + 1;
        const fc = document.createElement('canvas');
        fc.width = fw;
        fc.height = fh;
        const fctx = fc.getContext('2d');
        if (fctx) {
          fctx.drawImage(srcCanvas, cx0, cy0, fw, fh, 0, 0, fw, fh);
          const tex = new THREE.CanvasTexture(fc);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          tex.needsUpdate = true;
          allTextures.push(tex);
          arrowProjectile = { tex, w: fw, h: fh, aspect: fw / Math.max(1, fh) };
        }
        continue;
      }

      // Compute horizontal foot/torso centroid from bottom 45% of pixels so scarf/muzzle flash never shift Umar's stance
      const lowerStart = minY + Math.floor((maxY - minY + 1) * 0.55);
      let sumX = 0;
      let lowerCount = 0;
      for (let y = lowerStart; y <= maxY; y++) {
        const off = y * w * 4 + 3;
        for (let x = minX; x <= maxX; x++) {
          if (data[off + x * 4] > ALPHA_THRESH) {
            sumX += x;
            lowerCount++;
          }
        }
      }
      const anchorX =
        lowerCount > 0 ? Math.round(sumX / lowerCount) : Math.round((minX + maxX) * 0.5);
      rawCells.push({ row: r, col: c, minX, maxX, minY, maxY, anchorX });
    }
  }

  if (rawCells.length === 0) {
    console.error('[UmarWeaponsSheet] No valid character frames detected');
    allTextures.forEach((t) => t.dispose());
    return null;
  }

  // Uniform canvas across all 31 character frames with bottom-center foot anchoring
  let maxLeft = 0;
  let maxRight = 0;
  let maxHeight = 0;
  let idleHeightSum = 0;
  let idleCount = 0;
  for (const cell of rawCells) {
    maxLeft = Math.max(maxLeft, cell.anchorX - cell.minX);
    maxRight = Math.max(maxRight, cell.maxX - cell.anchorX);
    const ch = cell.maxY - cell.minY + 1;
    maxHeight = Math.max(maxHeight, ch);
    if (cell.col === 0 || cell.col === 1) {
      idleHeightSum += ch;
      idleCount++;
    }
  }
  const halfW = Math.max(maxLeft, maxRight) + 8;
  const uniformW = halfW * 2;
  const uniformH = maxHeight + 8;
  const refIdleHeight = idleCount > 0 ? idleHeightSum / idleCount : maxHeight;
  const scaleRatio = uniformH / Math.max(1, refIdleHeight);

  const rows: THREE.CanvasTexture[][] = [[], [], [], []];
  for (const cell of rawCells) {
    const fw = cell.maxX - cell.minX + 1;
    const fh = cell.maxY - cell.minY + 1;
    const fc = document.createElement('canvas');
    fc.width = uniformW;
    fc.height = uniformH;
    const fctx = fc.getContext('2d');
    if (!fctx) continue;

    // Anchor bottom-most foot pixel flush at bottom edge and body centroid at horizontal center
    const destX = halfW - (cell.anchorX - cell.minX);
    const destY = uniformH - fh;
    fctx.drawImage(srcCanvas, cell.minX, cell.minY, fw, fh, destX, destY, fw, fh);

    const tex = new THREE.CanvasTexture(fc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    allTextures.push(tex);
    rows[cell.row][cell.col] = tex;
  }

  // Ensure no sparse holes if an unexpected blank cell occurs
  for (let r = 0; r < 4; r++) {
    rows[r] = rows[r].filter(Boolean);
  }

  if (
    rows[0].length < 2 ||
    rows[1].length < 2 ||
    rows[2].length < 2 ||
    rows[3].length < 2
  ) {
    console.error('[UmarWeaponsSheet] Incomplete weapon rows:', rows.map((r) => r.length));
    allTextures.forEach((t) => t.dispose());
    return null;
  }

  return {
    pisau: rows[0],
    pedang: rows[1],
    panah: rows[2],
    pistol: rows[3],
    arrowProjectile,
    uniformW,
    uniformH,
    scaleRatio,
    allTextures,
  };
}

/**
 * Membangun rig karakter petualang Umar:
 * - Utama: Sprite sheet animasi frame-by-frame (/sprites/umar_sheet.png: 4 Idle, 8 Run, 4 Air/Dash)
 *   dengan deteksi bounding box otomatis, anchor kaki seragam di lantai, flip horizontal arah gerak,
 *   trail hijau zamrud saat dash, dan bayangan elips responsif ketinggian.
 * - Fallback 1: Sprite statis /sprites/umar.png bila /sprites/umar_sheet.png gagal dimuat.
 * - Fallback 2: Model 3D prosedural Umar bila kedua sprite gagal dimuat.
 */
export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();

  // =========================================================
  // 0) SPRITE SHEET ANIMATED UMAR + FALLBACK (/sprites/umar.png -> 3D)
  // =========================================================
  const spriteGroup = new THREE.Group();
  spriteGroup.visible = false;
  root.add(spriteGroup);

  const fallbackGroup = new THREE.Group();
  fallbackGroup.visible = false;
  root.add(fallbackGroup);

  type SpriteMode = 'loading' | 'sheet' | 'single' | 'fallback3d';
  let spriteMode: SpriteMode = 'loading';
  let slicedSheet: SlicedSpriteSheet | null = null;
  let singleSpriteTex: THREE.Texture | null = null;

  const spriteHeight = 3.12;
  let spriteWidth = spriteHeight * (388 / 457);

  // Separate bottom-anchored geometries for centered sheet frames vs single umar.png cutout
  const sheetGeo = new THREE.PlaneGeometry(1, 1);
  sheetGeo.translate(0, 0.5, 0);

  const singleGeo = new THREE.PlaneGeometry(1, 1);
  singleGeo.translate(-0.1, 0.5, 0);

  const spriteMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const spriteMesh = new THREE.Mesh(sheetGeo, spriteMat);
  spriteMesh.position.set(0, 0, 0.02);
  spriteMesh.scale.set(spriteWidth, spriteHeight, 1);
  spriteGroup.add(spriteMesh);

  // Combined 4x8 Umar + weapons sprite sheet (pisau, pedang, panah, pistol)
  let umarWeaponsSheet: SlicedUmarWeaponsSheet | null = null;
  let activeWeaponKind: WeaponKind = 'none';

  const umarWeaponsImg = new Image();
  umarWeaponsImg.crossOrigin = 'anonymous';
  umarWeaponsImg.onload = () => {
    const sliced = sliceUmarWeaponsSheet(umarWeaponsImg);
    if (!sliced) {
      console.error('[UmarWeaponsSheet] Failed to slice /sprites/umar_weapons_sheet.webp');
      return;
    }
    umarWeaponsSheet = sliced;
  };
  umarWeaponsImg.onerror = (err) => {
    console.error('[UmarWeaponsSheet] Failed to load /sprites/umar_weapons_sheet.webp', err);
  };
  umarWeaponsImg.src = '/sprites/umar_weapons_sheet.webp';

  // Soft elliptical ground shadow directly beneath Umar's feet
  const softShadowTex = createSoftShadowTexture();
  const spriteShadowMat = new THREE.MeshBasicMaterial({
    map: softShadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });
  const spriteShadow = new THREE.Mesh(new THREE.CircleGeometry(0.95, 28), spriteShadowMat);
  spriteShadow.rotation.x = -Math.PI / 2;
  spriteShadow.scale.set(1.08, 0.42, 1);
  spriteShadow.position.set(0, 0.026, 0);
  spriteGroup.add(spriteShadow);

  // Pooled transparent emerald afterimage trail meshes for Dash speed feel
  const afterimagePool: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    worldX: number;
    worldY: number;
    life: number;
    maxLife: number;
  }[] = [];
  for (let i = 0; i < 6; i++) {
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      alphaTest: 0.08,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const ghostMesh = new THREE.Mesh(sheetGeo, ghostMat);
    ghostMesh.visible = false;
    spriteGroup.add(ghostMesh);
    afterimagePool.push({
      mesh: ghostMesh,
      mat: ghostMat,
      worldX: 0,
      worldY: 0,
      life: 0,
      maxLife: 0.21,
    });
  }
  let afterimageCursor = 0;
  let afterimageSpawnTimer = 0;

  const activate3DFallback = () => {
    spriteMode = 'fallback3d';
    spriteGroup.visible = false;
    fallbackGroup.visible = true;
  };

  const loadSingleSpriteFallback = () => {
    const texLoader = new THREE.TextureLoader();
    texLoader.load(
      '/sprites/umar.webp',
      (tex) => {
        const img = tex.image as { width?: number; height?: number } | undefined;
        if (!img || !img.width || !img.height) {
          activate3DFallback();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;

        singleSpriteTex = tex;
        spriteWidth = spriteHeight * (img.width / img.height);
        spriteMesh.geometry = singleGeo;
        spriteMat.map = tex;
        spriteMat.needsUpdate = true;
        afterimagePool.forEach((slot) => {
          slot.mesh.geometry = singleGeo;
          slot.mat.map = tex;
          slot.mat.needsUpdate = true;
        });
        spriteMesh.scale.set(spriteWidth, spriteHeight, 1);

        spriteMode = 'single';
        spriteGroup.visible = true;
        fallbackGroup.visible = false;
      },
      undefined,
      () => {
        activate3DFallback();
      }
    );
  };

  // Load primary 3-row transparent sprite sheet (/sprites/umar_sheet.png)
  const sheetImg = new Image();
  sheetImg.crossOrigin = 'anonymous';
  sheetImg.onload = () => {
    const sliced = sliceUmarSpriteSheet(sheetImg);
    if (!sliced) {
      loadSingleSpriteFallback();
      return;
    }
    slicedSheet = sliced;
    spriteWidth = spriteHeight * (sliced.uniformW / sliced.uniformH);
    spriteMesh.geometry = sheetGeo;
    spriteMat.map = sliced.idleFrames[0];
    spriteMat.needsUpdate = true;
    afterimagePool.forEach((slot) => {
      slot.mesh.geometry = sheetGeo;
      slot.mat.map = sliced.idleFrames[0];
      slot.mat.needsUpdate = true;
    });
    spriteMesh.scale.set(spriteWidth, spriteHeight, 1);

    spriteMode = 'sheet';
    spriteGroup.visible = true;
    fallbackGroup.visible = false;
  };
  sheetImg.onerror = () => {
    loadSingleSpriteFallback();
  };
  sheetImg.src = '/sprites/umar_sheet.webp';

  // Fallback 3D procedural rig root
  const scaleGroup = new THREE.Group();
  scaleGroup.scale.setScalar(1.26);
  fallbackGroup.add(scaleGroup);

  const body = new THREE.Group();
  scaleGroup.add(body);

  // Procedural matte & cel-shaded textures
  const tunicTex = createWeatheredTunicTexture();
  const scarfTex = createEmeraldClothTexture();
  const faceOverlayTex = createFaceOverlayTexture();
  const celGradTex = createCelGradientTexture();

  // Matte / stylized PBR materials (low envMapIntensity, high roughness so warm browns stay rich in bright sunlight)
  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0xf4e8d6,
    map: tunicTex,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });
  const tunicFoldMat = new THREE.MeshStandardMaterial({
    color: 0x86613e,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  const innerShirtMat = new THREE.MeshStandardMaterial({
    color: 0x765335,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.05,
  });
  const emeraldScarfMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: scarfTex,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const emeraldBeltMat = new THREE.MeshStandardMaterial({
    color: 0x146b48,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.08,
  });
  const emeraldShadowMat = new THREE.MeshStandardMaterial({
    color: 0x0e4a32,
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });
  const beltLeatherMat = new THREE.MeshStandardMaterial({
    color: 0x563523,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.09,
  });
  const satchelMat = new THREE.MeshStandardMaterial({
    color: 0x623720,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.09,
  });
  const leatherDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3e2212,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.08,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x523b28,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.06,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x4b2b18,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.09,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x2a1a11,
    roughness: 0.97,
    metalness: 0.0,
    envMapIntensity: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9963b,
    roughness: 0.48,
    metalness: 0.55,
    envMapIntensity: 0.3,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5c451,
    roughness: 0.28,
    metalness: 0.85,
    envMapIntensity: 0.55,
  });
  // Cel-shaded matte skin (#D99A6C) + neck/jaw shadow (#B0734B) + hair (#2E211B / #543E32) + brows (#1F1512)
  const skinMat = new THREE.MeshToonMaterial({
    color: 0xd99a6c,
    gradientMap: celGradTex,
  });
  const skinShadowMat = new THREE.MeshToonMaterial({
    color: 0xb0734b,
    gradientMap: celGradTex,
  });
  const skinEdgeMat = new THREE.MeshBasicMaterial({
    color: 0x7c4a2b,
  });
  // Matte textured hair (#2B1E19 base + #3E2B22 upper crown highlight) so beveled crescent curves read clearly
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x2b1e19,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.14,
  });
  const hairCrownMat = new THREE.MeshStandardMaterial({
    color: 0x3e2b22,
    roughness: 0.82,
    metalness: 0.0,
    envMapIntensity: 0.16,
  });
  const emeraldRibbonMat = new THREE.MeshStandardMaterial({
    color: 0x146b48,
    roughness: 0.9,
    metalness: 0.0,
    envMapIntensity: 0.08,
    side: THREE.DoubleSide,
  });
  const emeraldRibbonShadowMat = new THREE.MeshStandardMaterial({
    color: 0x0e4a32,
    roughness: 0.92,
    metalness: 0.0,
    envMapIntensity: 0.06,
    side: THREE.DoubleSide,
  });
  const glowGoldMat = new THREE.MeshStandardMaterial({
    color: 0xfef08a,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.0,
    roughness: 0.3,
    metalness: 0.1,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });

  // Ground contact shadow disc flush at y = 0.025
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.62, 22), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  scaleGroup.add(shadow);

  // =========================================================
  // 1) ARTICULATED LEGS (Earth Brown Pants #523B28 + Dusty Boots #4B2B18)
  // =========================================================
  // Sole sits strictly flush at y = 0.00!
  const makeLeg = (zOffset: number) => {
    const hip = new THREE.Group();
    hip.position.set(0, 0.84, zOffset);

    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.132, 0.4, 12), pantsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    hip.add(thigh);

    const hipCap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), pantsMat);
    hipCap.position.y = -0.02;
    hip.add(hipCap);

    const knee = new THREE.Group();
    knee.position.set(0, -0.38, 0);
    hip.add(knee);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.128, 10, 8), pantsMat);
    knee.add(kneeCap);

    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.11, 0.17, 12), pantsMat);
    calf.position.y = -0.07;
    calf.castShadow = true;
    knee.add(calf);

    const bootTopFlare = new THREE.Mesh(
      new THREE.CylinderGeometry(0.152, 0.118, 0.13, 14),
      bootMat
    );
    bootTopFlare.position.y = -0.155;
    bootTopFlare.castShadow = true;
    knee.add(bootTopFlare);

    const bootRim = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.022, 6, 16), leatherDarkMat);
    bootRim.rotation.x = Math.PI / 2;
    bootRim.position.y = -0.095;
    knee.add(bootRim);

    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.22, 12), bootMat);
    shin.position.y = -0.29;
    shin.castShadow = true;
    knee.add(shin);

    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.114, 0.016, 6, 14), leatherDarkMat);
    strap.rotation.x = Math.PI / 2;
    strap.position.y = -0.28;
    knee.add(strap);

    // Dusty travel-worn lower boot trim + sole flush at y = -0.46
    const bootBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.128, 0.2), bootMat);
    bootBody.position.set(0.06, -0.372, 0);
    bootBody.castShadow = true;
    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), bootMat);
    toeCap.scale.set(1.3, 0.68, 0.98);
    toeCap.position.set(0.195, -0.384, 0);
    toeCap.castShadow = true;
    const heel = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.048, 0.205), soleMat);
    heel.position.set(-0.02, -0.436, 0);
    const frontSole = new THREE.Mesh(new THREE.BoxGeometry(0.255, 0.042, 0.208), soleMat);
    frontSole.position.set(0.15, -0.439, 0);
    const toeSole = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.042, 10), soleMat);
    toeSole.position.set(0.255, -0.439, 0);
    toeSole.scale.set(0.72, 1, 1.01);
    knee.add(bootBody, toeCap, heel, frontSole, toeSole);

    return { hip, knee };
  };

  const legRParts = makeLeg(0.145);
  const legLParts = makeLeg(-0.145);
  const legR = legRParts.hip;
  const legL = legLParts.hip;
  const shinR = legRParts.knee;
  const shinL = legLParts.knee;
  body.add(legL, legR);

  // =========================================================
  // 2) PELVIS & WEATHERED BROWN TUNIC + EMERALD/LEATHER BELTS + SATCHEL
  // =========================================================
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.25, 0.2, 14), pantsMat);
  pelvis.position.y = 0.87;
  pelvis.scale.set(0.86, 1, 1.08);
  body.add(pelvis);

  const skirtPoints = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.365, 0.0),
    new THREE.Vector2(0.355, 0.09),
    new THREE.Vector2(0.325, 0.22),
    new THREE.Vector2(0.285, 0.36),
    new THREE.Vector2(0.255, 0.44),
  ];
  const skirt = new THREE.Mesh(new THREE.LatheGeometry(skirtPoints, 18), tunicMat);
  skirt.position.y = 0.62;
  skirt.scale.set(0.86, 1, 1.08);
  skirt.castShadow = true;
  skirt.receiveShadow = true;
  body.add(skirt);

  const skirtHem = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.022, 6, 22), tunicFoldMat);
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.position.y = 0.63;
  skirtHem.scale.set(0.86, 1.08, 1);
  body.add(skirtHem);

  const frontPlacket = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.36, 0.085), tunicFoldMat);
  frontPlacket.position.set(0.275, 0.82, 0);
  frontPlacket.rotation.z = 0.14;
  body.add(frontPlacket);

  const torsoPoints = [
    new THREE.Vector2(0.245, 0.0),
    new THREE.Vector2(0.262, 0.14),
    new THREE.Vector2(0.295, 0.34),
    new THREE.Vector2(0.315, 0.52),
    new THREE.Vector2(0.285, 0.62),
    new THREE.Vector2(0.14, 0.65),
  ];
  const torso = new THREE.Mesh(new THREE.LatheGeometry(torsoPoints, 18), tunicMat);
  torso.position.y = 1.0;
  torso.scale.set(0.82, 1, 1.1);
  torso.castShadow = true;
  torso.receiveShadow = true;
  body.add(torso);

  // Subtle travel-worn patch on tunic hip/rib for "habis perjalanan jauh" look
  const travelPatch = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.12, 0.12), tunicFoldMat);
  travelPatch.position.set(-0.22, 0.78, 0.18);
  travelPatch.rotation.y = -0.6;
  travelPatch.rotation.z = -0.15;
  body.add(travelPatch);

  // Open V-neck collar at chest revealing deeper brown skin + darker inner shirt overlap
  const vNeck = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 8), innerShirtMat);
  vNeck.rotation.z = Math.PI;
  vNeck.position.set(0.215, 1.5, 0);
  vNeck.scale.set(0.55, 1, 1.18);
  const chestSkin = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.2, 8), skinMat);
  chestSkin.rotation.z = Math.PI;
  chestSkin.position.set(0.228, 1.54, 0);
  chestSkin.scale.set(0.55, 1, 1.05);
  body.add(vNeck, chestSkin);

  const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.22, 0.05), tunicFoldMat);
  lapelR.position.set(0.245, 1.51, 0.058);
  lapelR.rotation.x = 0.35;
  lapelR.rotation.z = -0.2;
  const lapelL = lapelR.clone();
  lapelL.position.z = -0.058;
  lapelL.rotation.x = -0.35;
  body.add(lapelR, lapelL);

  const emeraldSash = new THREE.Mesh(
    new THREE.CylinderGeometry(0.278, 0.292, 0.155, 18),
    emeraldBeltMat
  );
  emeraldSash.position.y = 1.015;
  emeraldSash.scale.set(0.88, 1, 1.11);
  emeraldSash.castShadow = true;
  const sashFoldLower = new THREE.Mesh(
    new THREE.TorusGeometry(0.285, 0.022, 6, 22),
    emeraldShadowMat
  );
  sashFoldLower.rotation.x = Math.PI / 2;
  sashFoldLower.position.y = 0.945;
  sashFoldLower.scale.set(0.88, 1.11, 1);

  const leatherBelt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.286, 0.292, 0.068, 18),
    beltLeatherMat
  );
  leatherBelt.position.y = 1.022;
  leatherBelt.scale.set(0.885, 1, 1.115);
  leatherBelt.castShadow = true;
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.115), brassMat);
  beltBuckle.position.set(0.252, 1.022, 0);
  const beltBuckleInner = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.055, 0.068), leatherDarkMat);
  beltBuckleInner.position.set(0.254, 1.022, 0);
  body.add(emeraldSash, sashFoldLower, leatherBelt, beltBuckle, beltBuckleInner);

  const strapCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 1.59, -0.22),
    new THREE.Vector3(0.255, 1.38, -0.02),
    new THREE.Vector3(0.22, 1.09, 0.24),
    new THREE.Vector3(0.02, 0.99, 0.34),
    new THREE.Vector3(-0.22, 1.12, 0.21),
    new THREE.Vector3(-0.25, 1.4, -0.04),
    new THREE.Vector3(-0.08, 1.59, -0.22),
  ]);
  const crossStrap = new THREE.Mesh(
    new THREE.TubeGeometry(strapCurve, 26, 0.036, 8, true),
    satchelMat
  );
  crossStrap.castShadow = true;
  body.add(crossStrap);

  const satchel = new THREE.Group();
  satchel.position.set(0.04, 0.91, 0.335);
  satchel.rotation.x = 0.08;
  satchel.rotation.z = 0.04;
  const pouchBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.135), satchelMat);
  pouchBody.castShadow = true;
  const pouchTrim = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.036, 0.142), leatherDarkMat);
  pouchTrim.position.y = -0.09;
  const pouchFlap = new THREE.Mesh(new THREE.BoxGeometry(0.256, 0.13, 0.148), leatherDarkMat);
  pouchFlap.position.set(0, 0.052, 0.008);
  const pouchStrapTab = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.026), satchelMat);
  pouchStrapTab.position.set(0, 0.018, 0.082);
  const pouchClasp = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.048, 0.03), brassMat);
  pouchClasp.position.set(0, -0.012, 0.083);
  satchel.add(pouchBody, pouchTrim, pouchFlap, pouchStrapTab, pouchClasp);
  body.add(satchel);

  const farSatchel = satchel.clone();
  farSatchel.position.set(0.02, 0.91, -0.33);
  farSatchel.rotation.y = Math.PI;
  farSatchel.rotation.x = -0.08;
  body.add(farSatchel);

  const shoulderCapR = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), tunicMat);
  shoulderCapR.position.set(0, 1.54, 0.305);
  shoulderCapR.castShadow = true;
  const shoulderCapL = shoulderCapR.clone();
  shoulderCapL.position.z = -0.305;
  body.add(shoulderCapR, shoulderCapL);

  // =========================================================
  // 3) EMERALD SCARF COLLAR + WIDE CLOTH TAIL
  // =========================================================
  // Neck shaded warmer/darker (#B0734B) under jaw/head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.098, 0.114, 0.28, 12), skinShadowMat);
  neck.position.y = 1.72;
  body.add(neck);

  // Positioned cleanly below jawline & chin (top edge at ~1.71, while chin bottom sits at ~1.80)
  const cowlGroup = new THREE.Group();
  cowlGroup.position.set(0, 1.59, 0);
  body.add(cowlGroup);

  const cowlLower = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.082, 12, 24), emeraldScarfMat);
  cowlLower.rotation.x = Math.PI / 2;
  cowlLower.position.y = -0.025;
  cowlLower.scale.set(0.98, 1.15, 1.0);
  cowlLower.castShadow = true;

  const cowlMid = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.068, 12, 24), emeraldBeltMat);
  cowlMid.rotation.x = Math.PI / 2 + 0.1;
  cowlMid.position.set(0.01, 0.032, 0);
  cowlMid.scale.set(0.95, 1.06, 1.0);
  cowlMid.castShadow = true;

  const cowlUpper = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.052, 10, 22), emeraldShadowMat);
  cowlUpper.rotation.x = Math.PI / 2 - 0.08;
  cowlUpper.position.set(0.012, 0.072, 0);
  cowlUpper.scale.set(0.94, 1.02, 1.0);
  cowlUpper.castShadow = true;

  // Front draped V-fold apron cleanly over chest, away from chin/mouth
  const drapeShape = new THREE.Shape();
  drapeShape.moveTo(-0.23, 0.06);
  drapeShape.lineTo(0.23, 0.06);
  drapeShape.quadraticCurveTo(0.15, -0.15, 0.02, -0.19);
  drapeShape.quadraticCurveTo(-0.14, -0.13, -0.23, 0.06);
  const frontDrapeGeo = new THREE.ExtrudeGeometry(drapeShape, {
    depth: 0.075,
    bevelEnabled: true,
    bevelSize: 0.022,
    bevelThickness: 0.022,
    bevelSegments: 3,
  });
  frontDrapeGeo.center();
  const frontDrape = new THREE.Mesh(frontDrapeGeo, emeraldScarfMat);
  frontDrape.rotation.y = Math.PI / 2;
  frontDrape.rotation.x = 0.34;
  frontDrape.position.set(0.215, -0.05, 0);
  frontDrape.castShadow = true;

  const shoulderDrapeL = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), emeraldBeltMat);
  shoulderDrapeL.scale.set(1.22, 0.54, 1.02);
  shoulderDrapeL.position.set(-0.02, -0.04, -0.245);
  const shoulderDrapeR = shoulderDrapeL.clone();
  shoulderDrapeR.position.z = 0.245;

  cowlGroup.add(cowlLower, cowlMid, cowlUpper, frontDrape, shoulderDrapeL, shoulderDrapeR);

  // Smooth flowing emerald cloth ribbons (2 continuous subdivided ribbon planes, NO blocky slabs!)
  const createScarfRibbon = (
    length: number,
    wStart: number,
    wEnd: number,
    segsX: number,
    segsY: number,
    mat: THREE.Material
  ) => {
    const geo = new THREE.PlaneGeometry(length, 1, segsX, segsY);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const baseData: Array<{ u: number; vNorm: number; halfW: number }> = [];
    for (let i = 0; i < pos.count; i++) {
      // PlaneGeometry X runs from -length/2 to +length/2 -> map so u=0 is collar (+0) and u=1 is tail (-length)
      const rawX = pos.getX(i);
      const u = (length * 0.5 - rawX) / length;
      const vNorm = pos.getY(i) * 2; // -1 .. +1 across width
      const taper = THREE.MathUtils.lerp(wStart, wEnd, Math.pow(u, 0.85));
      // Gentle swallowtail notch taper at the very end
      const halfW = taper * 0.5;
      pos.setXYZ(i, -u * length, vNorm * halfW, 0);
      baseData.push({ u, vNorm, halfW });
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    return { mesh, geo, pos, baseData, length };
  };

  const mainScarfRibbon = createScarfRibbon(1.26, 0.34, 0.035, 22, 4, emeraldRibbonMat);
  mainScarfRibbon.mesh.position.set(-0.2, 1.59, 0.02);
  body.add(mainScarfRibbon.mesh);

  const subScarfRibbon = createScarfRibbon(0.98, 0.24, 0.025, 18, 4, emeraldRibbonShadowMat);
  subScarfRibbon.mesh.position.set(-0.22, 1.51, -0.05);
  body.add(subScarfRibbon.mesh);

  const scarfSegments: THREE.Mesh[] = [mainScarfRibbon.mesh, subScarfRibbon.mesh];

  // =========================================================
  // 4) SCULPTED HEAD/JAW, HEROIC FACE SHELL & 3-GROUP SWEPT HAIR (#2B1E19)
  // =========================================================
  const head = new THREE.Group();
  head.position.set(0.03, 2.09, 0);
  body.add(head);

  const headRadius = 0.285;
  const shapeHeadVertex = (pos: THREE.BufferAttribute, outwardOffset = 0) => {
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const ny = v.y / headRadius;
      const nx = v.x / headRadius;

      // Flatten cheeks, subtly lengthen vertical face ratio
      v.x *= 1.02;
      v.y *= 1.08;
      v.z *= 0.87;

      // Taper lower half (y < 0) smoothly into a sharp youthful jawline & slightly pointed chin
      if (ny < 0) {
        const t = Math.min(1, -ny);
        v.z *= 1 - 0.34 * Math.pow(t, 1.3);
        if (nx < 0.1) {
          v.z *= 1 - 0.08 * t;
        }
        if (nx > 0) {
          v.x += 0.042 * Math.pow(t, 1.15) * nx;
          v.y -= 0.024 * Math.pow(t, 1.25);
        }
      }

      if (outwardOffset !== 0) {
        const dir = v.clone().normalize();
        v.addScaledVector(dir, outwardOffset);
      }
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    pos.needsUpdate = true;
  };

  // Sculpted youthful head mesh (#D99A6C)
  const skullGeo = new THREE.SphereGeometry(headRadius, 28, 22);
  shapeHeadVertex(skullGeo.attributes.position as THREE.BufferAttribute, 0);
  skullGeo.computeVertexNormals();
  const skull = new THREE.Mesh(skullGeo, skinMat);
  skull.castShadow = true;
  head.add(skull);

  // Subtle under-jaw warm shadow (#B0734B) separating chin cleanly from neck
  const jawShadow = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 10), skinShadowMat);
  jawShadow.scale.set(1.02, 0.48, 0.78);
  jawShadow.position.set(0.045, -0.268, 0);
  head.add(jawShadow);

  // Matching curved transparent face shell tightly framing eyes, brows, nose & smirk
  const faceGeo = new THREE.SphereGeometry(
    headRadius,
    28,
    22,
    0.69 * Math.PI,
    0.62 * Math.PI,
    0.23 * Math.PI,
    0.62 * Math.PI
  );
  shapeHeadVertex(faceGeo.attributes.position as THREE.BufferAttribute, 0.005);
  faceGeo.computeVertexNormals();
  const faceMat = new THREE.MeshBasicMaterial({
    map: faceOverlayTex,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const faceShell = new THREE.Mesh(faceGeo, faceMat);
  faceShell.renderOrder = 2;
  head.add(faceShell);

  // Clearly visible sculpted ears on both sides
  const makeEar = (zSide: 1 | -1) => {
    const eg = new THREE.Group();
    eg.position.set(-0.024, -0.024, zSide * 0.252);
    eg.rotation.y = zSide * -0.18;
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.078, 12, 10), skinMat);
    outer.scale.set(0.68, 1.15, 0.42);
    outer.castShadow = true;
    const inner = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), skinShadowMat);
    inner.scale.set(0.55, 0.86, 0.34);
    inner.position.set(0.01, -0.005, zSide * 0.014);
    const ridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.014, 0.038, zSide * 0.024),
      new THREE.Vector3(0.018, 0.014, zSide * 0.027),
      new THREE.Vector3(0.007, -0.03, zSide * 0.024),
    ]);
    const innerLine = new THREE.Mesh(
      new THREE.TubeGeometry(ridgeCurve, 8, 0.0055, 5, false),
      skinEdgeMat
    );
    eg.add(outer, inner, innerLine);
    return eg;
  };
  head.add(makeEar(1), makeEar(-1));

  // Subtle adventurer nose tip aligned with painted under-nose shadow
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0.282, -0.048, 0);
  const noseTip = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.058, 8), skinMat);
  noseTip.rotation.z = -Math.PI / 2 - 0.25;
  noseTip.scale.set(0.84, 1, 0.72);
  noseGroup.add(noseTip);
  head.add(noseGroup);

  // =========================================================
  // 4b) SCULPTED 4-AREA CRESCENT HAIR CLUSTERS (#2B1E19 + #3E2B22)
  // =========================================================
  // Area A: Compact inner hair core tucked tightly inside outer sculpted strands (zero flat helmet rim)
  const hairInnerCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.278, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hairMat
  );
  hairInnerCap.scale.set(1.03, 1.05, 0.87);
  hairInnerCap.position.set(-0.045, 0.068, 0);
  hairInnerCap.rotation.z = 0.34;
  hairInnerCap.castShadow = true;
  head.add(hairInnerCap);

  const hairInnerBack = new THREE.Mesh(new THREE.SphereGeometry(0.256, 18, 14), hairMat);
  hairInnerBack.scale.set(1.04, 0.96, 0.83);
  hairInnerBack.position.set(-0.125, 0.032, 0);
  hairInnerBack.castShadow = true;
  head.add(hairInnerBack);

  const hairTufts: { mesh: THREE.Object3D; baseRotZ: number; baseRotX: number; phase: number }[] = [];

  /**
   * Builds a tapered, bevel-extruded crescent/scythe hair strand curving gracefully along +Y
   * from root (x=0) to pointed tip (x=len), avoiding straight-wedge dinosaur cones.
   */
  const createCrescentStrandGeo = (
    len: number,
    rootW: number,
    arcHeight: number,
    tipDrop: number,
    thickness: number
  ) => {
    const s = new THREE.Shape();
    const tipY = arcHeight * 0.55 - tipDrop;
    s.moveTo(0, -rootW * 0.42);
    // Lower concave scythe edge sweeping smoothly up then toward the sharp tip
    s.bezierCurveTo(
      len * 0.35,
      -rootW * 0.12 + arcHeight * 0.48,
      len * 0.72,
      arcHeight * 0.62 - tipDrop * 0.45,
      len,
      tipY
    );
    // Upper convex scythe edge curving full & sleek down to the tip
    s.bezierCurveTo(
      len * 0.68,
      arcHeight * 1.18 + rootW * 0.24,
      len * 0.28,
      rootW * 0.56 + arcHeight * 0.68,
      0,
      rootW * 0.5
    );
    s.closePath();

    const geo = new THREE.ExtrudeGeometry(s, {
      depth: thickness,
      bevelEnabled: true,
      bevelSize: Math.min(0.013, thickness * 0.28),
      bevelThickness: Math.min(0.013, thickness * 0.3),
      bevelSegments: 3,
      curveSegments: 14,
    });
    geo.translate(0, 0, -thickness * 0.5);
    return geo;
  };

  const basisMat = new THREE.Matrix4();
  const basisX = new THREE.Vector3();
  const basisY = new THREE.Vector3();
  const basisZ = new THREE.Vector3();

  const addCrescentStrand = (
    from: [number, number, number],
    to: [number, number, number],
    upHint: [number, number, number],
    rootW: number,
    arcHeight: number,
    tipDrop: number,
    thickness: number,
    mat: THREE.Material,
    twistRad = 0,
    animate = false
  ) => {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    basisX.copy(end).sub(start);
    const len = basisX.length();
    basisX.normalize();

    const hint = new THREE.Vector3(...upHint).normalize();
    basisZ.crossVectors(basisX, hint);
    if (basisZ.lengthSq() < 1e-5) {
      basisZ.set(0, 0, 1);
    } else {
      basisZ.normalize();
    }
    basisY.crossVectors(basisZ, basisX).normalize();
    basisMat.makeBasis(basisX, basisY, basisZ);

    const pivot = new THREE.Group();
    pivot.position.copy(start);
    pivot.quaternion.setFromRotationMatrix(basisMat);
    if (twistRad !== 0) {
      pivot.rotateX(twistRad);
    }

    const mesh = new THREE.Mesh(
      createCrescentStrandGeo(len, rootW, arcHeight, tipDrop, thickness),
      mat
    );
    mesh.castShadow = true;
    pivot.add(mesh);
    head.add(pivot);

    if (animate) {
      hairTufts.push({
        mesh,
        baseRotZ: 0,
        baseRotX: 0,
        phase: start.x * 3.4 + start.z * 5.1,
      });
    }
  };

  // Area B: Front Bangs (4 asymmetric pointed crescent locks parting off-center across forehead & temples)
  addCrescentStrand(
    [0.145, 0.275, 0.025],
    [0.165, 0.072, 0.242],
    [0.82, 0.35, 0.45],
    0.135,
    0.052,
    0.012,
    0.046,
    hairMat,
    0.08
  );
  addCrescentStrand(
    [0.168, 0.272, 0.015],
    [0.282, 0.118, 0.095],
    [0.92, 0.34, 0.18],
    0.105,
    0.036,
    0.008,
    0.042,
    hairCrownMat,
    -0.06
  );
  addCrescentStrand(
    [0.162, 0.282, -0.008],
    [0.272, 0.21, -0.085],
    [0.75, 0.62, -0.22],
    0.088,
    0.046,
    0.005,
    0.038,
    hairCrownMat,
    0.06
  );
  addCrescentStrand(
    [0.145, 0.272, -0.015],
    [0.16, 0.076, -0.238],
    [0.82, 0.35, -0.45],
    0.13,
    0.05,
    0.012,
    0.044,
    hairMat,
    -0.08
  );

  // Area C: Top Crown / Jambul (4 varied-length crescent strands sweeping back-upward like wind-blown layers)
  addCrescentStrand(
    [0.085, 0.258, 0.012],
    [-0.35, 0.375, 0.025],
    [0.18, 0.98, 0.04],
    0.185,
    0.108,
    0.018,
    0.085,
    hairCrownMat,
    0.0,
    true
  );
  addCrescentStrand(
    [0.035, 0.238, 0.082],
    [-0.39, 0.278, 0.145],
    [0.12, 0.96, 0.26],
    0.168,
    0.088,
    0.015,
    0.074,
    hairCrownMat,
    0.14,
    true
  );
  addCrescentStrand(
    [0.035, 0.238, -0.078],
    [-0.37, 0.285, -0.135],
    [0.12, 0.96, -0.26],
    0.165,
    0.084,
    0.015,
    0.072,
    hairMat,
    -0.14,
    true
  );
  addCrescentStrand(
    [0.115, 0.272, 0.042],
    [-0.125, 0.382, 0.088],
    [0.36, 0.92, 0.16],
    0.138,
    0.068,
    0.01,
    0.062,
    hairCrownMat,
    0.08,
    true
  );

  // Area D: Asymmetric Back & Ear-Side Crescent Clusters (varied lengths, angles & widths, zero uniform spikes)
  addCrescentStrand(
    [-0.085, 0.175, 0.028],
    [-0.56, 0.225, 0.068],
    [0.08, 0.98, 0.12],
    0.195,
    0.095,
    0.012,
    0.082,
    hairMat,
    0.05,
    true
  );
  addCrescentStrand(
    [-0.115, 0.095, -0.032],
    [-0.58, 0.108, -0.065],
    [0.04, 0.99, -0.1],
    0.205,
    0.085,
    0.01,
    0.086,
    hairCrownMat,
    -0.06,
    true
  );
  addCrescentStrand(
    [-0.075, 0.075, 0.128],
    [-0.45, 0.042, 0.198],
    [0.04, 0.9, 0.42],
    0.155,
    0.072,
    0.008,
    0.066,
    hairMat,
    0.18,
    true
  );
  addCrescentStrand(
    [-0.115, -0.022, 0.035],
    [-0.44, -0.078, 0.065],
    [0.0, 0.99, 0.12],
    0.155,
    0.058,
    0.0,
    0.072,
    hairMat,
    0.06,
    true
  );
  addCrescentStrand(
    [-0.085, -0.105, 0.092],
    [-0.31, -0.165, 0.115],
    [0.0, 0.96, 0.28],
    0.118,
    0.046,
    0.0,
    0.054,
    hairMat,
    0.12
  );
  addCrescentStrand(
    [-0.085, -0.105, -0.092],
    [-0.3, -0.158, -0.108],
    [0.0, 0.96, -0.28],
    0.115,
    0.044,
    0.0,
    0.054,
    hairMat,
    -0.12
  );

  // Side locks (jambang) curving cleanly in front of visible ears
  addCrescentStrand(
    [0.072, 0.118, 0.218],
    [0.034, -0.076, 0.212],
    [0.24, 0.06, 0.97],
    0.072,
    0.022,
    0.005,
    0.034,
    hairMat
  );
  addCrescentStrand(
    [0.072, 0.118, -0.218],
    [0.034, -0.076, -0.212],
    [0.24, 0.06, -0.97],
    0.072,
    0.022,
    0.005,
    0.034,
    hairMat
  );

  // =========================================================
  // 5) ARTICULATED ARMS (Rolled-up Cream Sleeves #D9C39E + Forearms + Bracers #6B3E26)
  // =========================================================
  const makeArm = (zOffset: number, isRight: boolean) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(0.01, 1.54, zOffset);

    // Rolled cream upper tunic sleeve
    const upperSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.114, 0.106, 0.25, 12),
      tunicMat
    );
    upperSleeve.position.y = -0.12;
    upperSleeve.castShadow = true;
    shoulder.add(upperSleeve);

    // Rolled-up sleeve cuff at elbow
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.036, 8, 16), tunicFoldMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.y = -0.25;
    cuff.castShadow = true;
    shoulder.add(cuff);

    // Elbow pivot -> bare tan forearm + leather wrist bracer (#6B3E26) + hand
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.26, 0);
    shoulder.add(forearm);

    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), skinMat);
    forearm.add(elbowBall);

    const lowerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.068, 0.27, 10), skinMat);
    lowerArm.position.y = -0.135;
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    // Leather wrist bracer (#6B3E26) with wrapped strap bands
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.076, 0.135, 12), satchelMat);
    wrap.position.y = -0.21;
    wrap.castShadow = true;
    const wrapBand1 = new THREE.Mesh(new THREE.TorusGeometry(0.081, 0.012, 6, 12), leatherDarkMat);
    wrapBand1.rotation.x = Math.PI / 2;
    wrapBand1.position.y = -0.165;
    const wrapBand2 = wrapBand1.clone();
    wrapBand2.position.y = -0.245;
    forearm.add(wrap, wrapBand1, wrapBand2);

    // Sculpted fist / hand
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.078, 10, 10), skinMat);
    palm.scale.set(0.95, 1.08, 0.78);
    palm.position.set(0.01, -0.32, 0);
    palm.castShadow = true;
    const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 6), skinMat);
    thumb.scale.set(0.9, 1.4, 0.85);
    thumb.position.set(0.068, -0.295, isRight ? -0.025 : 0.025);
    forearm.add(palm, thumb);

    const collectAura = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), glowGoldMat);
    collectAura.position.set(0.02, -0.32, 0);
    forearm.add(collectAura);

    return { shoulder, forearm };
  };

  const armRParts = makeArm(0.355, true);
  const armLParts = makeArm(-0.355, false);
  const armR = armRParts.shoulder;
  const forearmR = armRParts.forearm;
  const armL = armLParts.shoulder;
  const forearmL = armLParts.forearm;
  body.add(armR, armL);

  // =========================================================
  // 6) SWAPPABLE 3D WEAPONS (Mounted cleanly in Umar's right hand)
  // =========================================================
  const weaponMount = new THREE.Group();
  weaponMount.position.set(0.02, -0.32, 0.02);
  weaponMount.rotation.z = -Math.PI / 2;
  forearmR.add(weaponMount);

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xe5e7eb,
    metalness: 0.94,
    roughness: 0.14,
  });
  const glowEmeraldMat = new THREE.MeshStandardMaterial({
    color: 0x34d399,
    emissive: 0x10b981,
    emissiveIntensity: 1.8,
    roughness: 0.18,
    metalness: 0.3,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x78350f,
    roughness: 0.8,
    metalness: 0.1,
  });

  // 1) Pisau
  const pisau = new THREE.Group();
  const pHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.05, 0.26, 8), woodMat);
  pHilt.rotation.z = Math.PI / 2;
  const pGuard = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.2, 0.095), goldMat);
  pGuard.position.x = 0.13;
  const pBlade = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.58, 4), steelMat);
  pBlade.rotation.z = -Math.PI / 2;
  pBlade.position.x = 0.42;
  pisau.add(pHilt, pGuard, pBlade);

  // 2) Pedang (Golden Scimitar)
  const pedang = new THREE.Group();
  const sHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.34, 8), woodMat);
  sHilt.rotation.z = Math.PI / 2;
  const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.44, 0.15), goldMat);
  sGuard.position.x = 0.17;
  const sBlade = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 0.04), steelMat);
  sBlade.position.set(0.76, 0.04, 0);
  const sTip = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.38, 4), goldMat);
  sTip.rotation.z = -Math.PI / 2;
  sTip.position.set(1.48, 0.05, 0);
  pedang.add(sHilt, sGuard, sBlade, sTip);

  // 3) Panah (Ornate Golden Bow)
  const panah = new THREE.Group();
  const bowArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.045, 8, 22, Math.PI * 0.9),
    goldMat
  );
  bowArc.rotation.z = -Math.PI * 0.45;
  bowArc.position.x = -0.1;
  const bowStr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 4), steelMat);
  bowStr.position.x = 0.05;
  panah.add(bowArc, bowStr);

  // 4) Pistol (Radiant Solar Blaster)
  const pistol = new THREE.Group();
  const gGrip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.3, 0.095), woodMat);
  gGrip.position.y = -0.1;
  gGrip.rotation.z = 0.25;
  const gBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.18, 0.14), goldMat);
  gBarrel.position.set(0.24, 0.06, 0);
  const gCore = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.085, 0.16), glowEmeraldMat);
  gCore.position.set(0.26, 0.08, 0);
  pistol.add(gGrip, gBarrel, gCore);

  const weapons = { pisau, pedang, panah, pistol };
  Object.values(weapons).forEach((w) => {
    w.visible = false;
    weaponMount.add(w);
  });

  const setWeapon = (kind: WeaponKind) => {
    activeWeaponKind = kind;
    Object.entries(weapons).forEach(([k, grp]) => {
      grp.visible = k === kind;
    });
  };

  const setFlash = (on: boolean) => {
    spriteMat.color.setHex(on ? 0xff7070 : 0xffffff);
    tunicMat.emissive.setHex(on ? 0xff4444 : 0x000000);
    tunicMat.emissiveIntensity = on ? 0.9 : 0;
  };

  // Internal animation state (sprite sheet + single fallback + 3D fallback)
  let idleFramePhase = 0;
  let runFramePhase = 0;
  let wasGroundedSprite = true;
  let landPoseTimer = 0;

  let curSpriteY = 0;
  let curLeanZ = 0;
  let curStretchX = 1;
  let curStretchY = 1;

  let curRootRotY = -0.66;
  let curBodyRotZ = 0;
  let curBodyY = 0;
  let curHeadRotZ = 0;
  let curHeadRotY = -0.08;
  let curLegR = 0;
  let curLegL = 0;
  let curShinR = 0;
  let curShinL = 0;
  let curArmR = 0;
  let curArmL = 0;
  let curForearmR = 0.2;
  let curForearmL = 0.2;
  let curSpinOffset = 0;
  let curGlow = 0;

  const animate = (s: PlayerAnimState) => {
    const {
      time,
      dt,
      animPhase,
      facing,
      speedMag,
      vy,
      grounded,
      jumpsLeft,
      dashTimer,
      attackTimer,
      shieldActive,
      nearScroll,
      collectTimer,
      squashY,
      heightAboveGround = 0,
      hasWeapon,
      weaponKind,
    } = s;

    if (spriteMode === 'sheet' && slicedSheet) {
      root.rotation.y = 0;

      const isRunning = grounded && speedMag > 0.6;
      const isDashing = dashTimer > 0;
      const isDoubleJump = !grounded && jumpsLeft === 0 && vy > -1.0;

      if (!wasGroundedSprite && grounded) {
        landPoseTimer = 0.085;
      }
      wasGroundedSprite = grounded;
      if (landPoseTimer > 0) landPoseTimer = Math.max(0, landPoseTimer - dt);

      const effectiveWeapon: WeaponKind =
        hasWeapon && weaponKind !== 'none' ? weaponKind : activeWeaponKind;
      const useCombined =
        umarWeaponsSheet !== null && effectiveWeapon !== 'none';

      let targetTex = slicedSheet.idleFrames[0];
      let renderW = spriteWidth;
      let renderH = spriteHeight;
      let tgtLeanZ = 0;
      let tgtStretchX = 1;
      let tgtStretchY = 1;

      if (useCombined && umarWeaponsSheet) {
        const rowFrames =
          effectiveWeapon === 'pisau'
            ? umarWeaponsSheet.pisau
            : effectiveWeapon === 'pedang'
            ? umarWeaponsSheet.pedang
            : effectiveWeapon === 'panah'
            ? umarWeaponsSheet.panah
            : umarWeaponsSheet.pistol;

        renderH = spriteHeight * umarWeaponsSheet.scaleRatio;
        renderW = renderH * (umarWeaponsSheet.uniformW / umarWeaponsSheet.uniformH);

        // Keep Umar calm in idle pose (cols 0–1) near Tugu AYAT or right after completing an ayat
        const holdAyatIdle =
          (nearScroll || collectTimer > 0) && grounded && speedMag < 0.6 && !isDashing;

        if (holdAyatIdle) {
          idleFramePhase += dt * 4.5;
          targetTex = rowFrames[Math.floor(idleFramePhase) % 2];
          runFramePhase = 0;
        } else if (attackTimer > 0 && rowFrames.length >= 7) {
          const p = Math.max(0, Math.min(1, 1 - attackTimer / 0.22));
          if (effectiveWeapon === 'panah') {
            // Bow holds col 7 (index 6) while aiming/releasing the arrow
            targetTex = rowFrames[6];
          } else {
            // Knife/Sword/Pistol: wind-up/aim (col 7 = idx 6), then slash/muzzle flash (col 8 = idx 7)
            targetTex =
              p < 0.38 || rowFrames.length < 8 ? rowFrames[6] : rowFrames[7];
          }
          tgtLeanZ = -facing * 0.04;
        } else if (isDashing) {
          targetTex = rowFrames[Math.min(5, rowFrames.length - 1)];
          tgtLeanZ = -facing * 0.08;
          tgtStretchX = 1.05;
          tgtStretchY = 0.96;
        } else if (!grounded) {
          if (vy > 3.2) {
            targetTex = rowFrames[Math.min(2, rowFrames.length - 1)];
            tgtStretchY = isDoubleJump ? 1.06 : 1.03;
            tgtStretchX = isDoubleJump ? 0.95 : 0.97;
          } else if (vy >= -3.2) {
            targetTex = rowFrames[Math.min(3, rowFrames.length - 1)];
          } else {
            targetTex = rowFrames[Math.min(4, rowFrames.length - 1)];
          }
        } else if (shieldActive) {
          targetTex = rowFrames[0];
          tgtStretchX = 1.04;
          tgtStretchY = 0.95;
        } else if (isRunning) {
          // Cols 3–6 (indices 2..5): 4-frame armed run cycle (~10–12.5 FPS)
          const runFps = 10.2 + Math.min(2.3, (speedMag / 11.6) * 2.3);
          runFramePhase += dt * runFps;
          const runSpan = Math.min(4, Math.max(1, rowFrames.length - 2));
          targetTex = rowFrames[2 + (Math.floor(runFramePhase) % runSpan)];
          idleFramePhase = 0;
          tgtLeanZ = -facing * 0.035;
        } else {
          // Cols 1–2 (indices 0..1): subtle armed idle (~4.5 FPS)
          idleFramePhase += dt * 4.5;
          targetTex = rowFrames[Math.floor(idleFramePhase) % 2];
          runFramePhase = 0;
        }
      } else {
        // Safe fallback to original weaponless umar_sheet.png
        const { idleFrames, runFrames, airFrames } = slicedSheet;
        targetTex = idleFrames[0];

        if (isDashing) {
          targetTex = airFrames[Math.min(3, airFrames.length - 1)];
          tgtLeanZ = -facing * 0.08;
          tgtStretchX = 1.05;
          tgtStretchY = 0.96;
        } else if (!grounded) {
          if (vy > 3.2) {
            targetTex = airFrames[0];
            tgtStretchY = isDoubleJump ? 1.06 : 1.03;
            tgtStretchX = isDoubleJump ? 0.95 : 0.97;
          } else if (vy >= -3.2) {
            targetTex = airFrames[Math.min(1, airFrames.length - 1)];
          } else {
            targetTex = airFrames[Math.min(2, airFrames.length - 1)];
          }
        } else if (shieldActive) {
          targetTex = idleFrames[0];
          tgtStretchX = 1.04;
          tgtStretchY = 0.95;
        } else if (landPoseTimer > 0 && speedMag < 5.5) {
          targetTex = airFrames[Math.min(2, airFrames.length - 1)];
          idleFramePhase = 0;
        } else if (isRunning) {
          const runFps = 9.8 + Math.min(4.2, (speedMag / 11.6) * 4.2);
          runFramePhase += dt * runFps;
          targetTex = runFrames[Math.floor(runFramePhase) % runFrames.length];
          idleFramePhase = 0;
          tgtLeanZ = -facing * 0.04;
        } else {
          idleFramePhase += dt * 6.0;
          targetTex = idleFrames[Math.floor(idleFramePhase) % idleFrames.length];
          runFramePhase = 0;
        }

        if (attackTimer > 0 && !nearScroll && collectTimer <= 0) {
          tgtLeanZ -= facing * 0.06;
        }
      }

      if (spriteMat.map !== targetTex) {
        spriteMat.map = targetTex;
        spriteMat.needsUpdate = true;
      }

      const sheetLam = 20;
      curLeanZ = THREE.MathUtils.damp(curLeanZ, tgtLeanZ, sheetLam, dt);
      curStretchX = THREE.MathUtils.damp(curStretchX, tgtStretchX, sheetLam, dt);
      curStretchY = THREE.MathUtils.damp(curStretchY, tgtStretchY, sheetLam, dt);

      const safeSquashY = Math.max(0.65, squashY);
      const finalStretchY = curStretchY * safeSquashY;
      const finalStretchX = curStretchX / Math.sqrt(safeSquashY);

      spriteMesh.position.y = 0;
      spriteMesh.rotation.z = curLeanZ;
      spriteMesh.scale.set(facing * renderW * finalStretchX, renderH * finalStretchY, 1);

      // Floor-pinned elliptical shadow scaling naturally with jump height
      if (heightAboveGround > 16) {
        spriteShadow.visible = false;
      } else {
        spriteShadow.visible = true;
        const hScale = Math.max(0.42, 1 - heightAboveGround * 0.11);
        spriteShadow.position.y = -heightAboveGround + 0.026;
        spriteShadow.scale.set(1.06 * hScale, 0.41 * hScale, 1);
        const tgtShadowAlpha = 0.9 * Math.max(0.24, 1 - heightAboveGround * 0.14);
        spriteShadowMat.opacity = THREE.MathUtils.damp(
          spriteShadowMat.opacity,
          tgtShadowAlpha,
          16,
          dt
        );
      }

      // Emerald translucent afterimage trail during Dash (captures exact active Dash frame!)
      if (isDashing) {
        afterimageSpawnTimer -= dt;
        if (afterimageSpawnTimer <= 0) {
          afterimageSpawnTimer = 0.03;
          const slot = afterimagePool[afterimageCursor];
          afterimageCursor = (afterimageCursor + 1) % afterimagePool.length;
          slot.mat.map = targetTex;
          slot.mat.needsUpdate = true;
          slot.worldX = root.position.x - facing * 0.12;
          slot.worldY = root.position.y;
          slot.life = slot.maxLife;
          slot.mesh.rotation.z = spriteMesh.rotation.z;
          slot.mesh.scale.copy(spriteMesh.scale);
          slot.mesh.visible = true;
        }
      } else {
        afterimageSpawnTimer = 0;
      }

      for (let i = 0; i < afterimagePool.length; i++) {
        const slot = afterimagePool[i];
        if (slot.life <= 0) continue;
        slot.life -= dt;
        if (slot.life <= 0) {
          slot.life = 0;
          slot.mesh.visible = false;
        } else {
          const ratio = slot.life / slot.maxLife;
          slot.mat.opacity = 0.54 * ratio * ratio;
          slot.mesh.position.set(
            slot.worldX - root.position.x,
            slot.worldY - root.position.y,
            -0.02 - i * 0.004
          );
        }
      }
      return;
    }

    if (spriteMode === 'single') {
      root.rotation.y = 0;

      const isRunning = grounded && speedMag > 0.6;
      const isDashing = dashTimer > 0;
      const isDoubleJump = !grounded && jumpsLeft === 0 && vy > -1.0;

      let tgtSpriteY = 0;
      let tgtLeanZ = 0;
      let tgtStretchX = 1;
      let tgtStretchY = 1;

      if (shieldActive) {
        tgtSpriteY = -0.03;
        tgtLeanZ = facing * 0.04;
        tgtStretchX = 1.05;
        tgtStretchY = 0.94;
      } else if (isDashing) {
        tgtSpriteY = 0.05;
        tgtLeanZ = -facing * 0.35;
        tgtStretchX = 1.1;
        tgtStretchY = 0.92;
      } else if (!grounded) {
        if (vy > 0.5) {
          tgtStretchY = isDoubleJump ? 1.13 : 1.1;
          tgtStretchX = isDoubleJump ? 0.9 : 0.92;
          tgtLeanZ = facing * (isDoubleJump ? 0.11 : 0.08);
        } else {
          tgtStretchY = 0.98;
          tgtStretchX = 1.02;
          tgtLeanZ = -facing * 0.025;
        }
      } else if (isRunning) {
        const runBounce = Math.abs(Math.sin(animPhase));
        const speedNorm = Math.min(1, speedMag / 11.6);
        tgtSpriteY = runBounce * 0.16 * (0.55 + 0.45 * speedNorm);
        tgtLeanZ = -facing * (0.145 + 0.055 * speedNorm);
        tgtStretchY = 0.94 + runBounce * 0.11;
        tgtStretchX = 1.05 - runBounce * 0.09;
      } else {
        const breathe = Math.sin(time * 2.5);
        tgtSpriteY = Math.max(0, breathe) * 0.015;
        tgtLeanZ = Math.sin(time * 1.4) * 0.022;
        tgtStretchY = 1 + breathe * 0.026;
        tgtStretchX = 1 - breathe * 0.013;
      }

      if (attackTimer > 0) {
        tgtLeanZ -= facing * 0.08;
        tgtStretchX += 0.04;
      }

      const spriteLam = 18;
      curSpriteY = THREE.MathUtils.damp(curSpriteY, tgtSpriteY, spriteLam, dt);
      curLeanZ = THREE.MathUtils.damp(curLeanZ, tgtLeanZ, 16, dt);
      curStretchX = THREE.MathUtils.damp(curStretchX, tgtStretchX, spriteLam, dt);
      curStretchY = THREE.MathUtils.damp(curStretchY, tgtStretchY, spriteLam, dt);

      const safeSquashY = Math.max(0.55, squashY);
      const finalStretchY = curStretchY * safeSquashY;
      const finalStretchX = curStretchX / Math.sqrt(safeSquashY);

      spriteMesh.position.y = curSpriteY;
      spriteMesh.rotation.z = curLeanZ;
      spriteMesh.scale.set(facing * spriteWidth * finalStretchX, spriteHeight * finalStretchY, 1);

      if (heightAboveGround > 16) {
        spriteShadow.visible = false;
      } else {
        spriteShadow.visible = true;
        const hScale = Math.max(0.42, 1 - heightAboveGround * 0.11);
        const stridePulse = isRunning ? 1 - Math.abs(Math.sin(animPhase)) * 0.1 : 1;
        spriteShadow.position.y = -heightAboveGround + 0.026;
        spriteShadow.scale.set(1.1 * hScale * stridePulse, 0.43 * hScale * stridePulse, 1);
        const tgtShadowAlpha = 0.92 * Math.max(0.24, 1 - heightAboveGround * 0.14);
        spriteShadowMat.opacity = THREE.MathUtils.damp(
          spriteShadowMat.opacity,
          tgtShadowAlpha,
          16,
          dt
        );
      }

      if (isDashing) {
        afterimageSpawnTimer -= dt;
        if (afterimageSpawnTimer <= 0) {
          afterimageSpawnTimer = 0.03;
          const slot = afterimagePool[afterimageCursor];
          afterimageCursor = (afterimageCursor + 1) % afterimagePool.length;
          slot.worldX = root.position.x - facing * 0.12;
          slot.worldY = root.position.y + curSpriteY;
          slot.life = slot.maxLife;
          slot.mesh.rotation.z = spriteMesh.rotation.z;
          slot.mesh.scale.copy(spriteMesh.scale);
          slot.mesh.visible = true;
        }
      } else {
        afterimageSpawnTimer = 0;
      }

      for (let i = 0; i < afterimagePool.length; i++) {
        const slot = afterimagePool[i];
        if (slot.life <= 0) continue;
        slot.life -= dt;
        if (slot.life <= 0) {
          slot.life = 0;
          slot.mesh.visible = false;
        } else {
          const ratio = slot.life / slot.maxLife;
          slot.mat.opacity = 0.56 * ratio * ratio;
          slot.mesh.position.set(
            slot.worldX - root.position.x,
            slot.worldY - root.position.y,
            -0.02 - i * 0.004
          );
        }
      }
      return;
    }

    if (spriteMode === 'loading') {
      return;
    }

    // Smooth 3/4 facing angle (~38° body + ~4° extra head turn toward camera = ~42° toward screen)
    // Facing right (+1): -0.66 rad -> faces (+X, +Z)
    // Facing left (-1): -Math.PI + 0.66 rad -> faces (-X, +Z), pivoting cleanly across camera front!
    const tgtRootRotY = facing === 1 ? -0.66 : -Math.PI + 0.66;
    const tgtHeadRotY = facing === 1 ? -0.09 : 0.09;

    const isRunning = grounded && speedMag > 0.6;
    const isDashing = dashTimer > 0;
    const isDoubleJump = !grounded && jumpsLeft === 0 && vy > -1.0;
    const isCollecting = collectTimer > 0 || (nearScroll && grounded && speedMag < 2.2);

    let tgtBodyRotZ = 0;
    let tgtBodyY = 0;
    let tgtHeadRotZ = 0;
    let tgtLegR = 0;
    let tgtLegL = 0;
    let tgtShinR = -0.05;
    let tgtShinL = -0.05;
    let tgtArmR = 0.08;
    let tgtArmL = -0.06;
    let tgtForearmR = hasWeapon ? 1.15 : 0.28;
    let tgtForearmL = 0.26;
    let tgtGlow = 0;

    if (shieldActive) {
      // Tameng (C): Braced protective defensive stance
      tgtBodyRotZ = 0.1;
      tgtBodyY = -0.06;
      tgtHeadRotZ = -0.06;
      tgtLegR = 0.34;
      tgtLegL = -0.32;
      tgtShinR = -0.38;
      tgtShinL = -0.26;
      tgtArmL = 0.85;
      tgtForearmL = 0.72;
      tgtArmR = hasWeapon ? 0.45 : 0.72;
      tgtForearmR = hasWeapon ? 1.0 : 0.82;
    } else if (!grounded) {
      // Jumping & Double Jump pose
      if (vy >= -0.8) {
        tgtBodyRotZ = isDoubleJump ? -0.28 : -0.18;
        tgtHeadRotZ = isDoubleJump ? 0.18 : 0.1;
        tgtLegR = 0.78;
        tgtShinR = -0.94;
        tgtLegL = -0.54;
        tgtShinL = -0.38;
        tgtArmR = isDoubleJump ? 1.15 : 0.88;
        tgtForearmR = hasWeapon ? 0.65 : 0.78;
        tgtArmL = -0.68;
        tgtForearmL = 0.58;
      } else {
        tgtBodyRotZ = -0.08;
        tgtHeadRotZ = -0.05;
        tgtLegR = 0.42;
        tgtShinR = -0.52;
        tgtLegL = -0.24;
        tgtShinL = -0.45;
        tgtArmR = 0.62;
        tgtForearmR = hasWeapon ? 0.85 : 0.46;
        tgtArmL = -0.58;
        tgtForearmL = 0.5;
      }
      if (isDoubleJump) {
        curSpinOffset += dt * 14.0;
        if (curSpinOffset > Math.PI * 2) curSpinOffset = Math.PI * 2;
      } else {
        curSpinOffset = THREE.MathUtils.damp(curSpinOffset, 0, 12, dt);
      }
    } else if (isDashing) {
      tgtBodyRotZ = -0.34;
      tgtBodyY = -0.04;
      tgtHeadRotZ = 0.24;
      tgtLegR = 0.7;
      tgtShinR = -0.8;
      tgtLegL = -0.74;
      tgtShinL = -0.5;
      tgtArmR = hasWeapon ? 0.6 : -0.75;
      tgtForearmR = hasWeapon ? 0.9 : 0.42;
      tgtArmL = -0.82;
      tgtForearmL = 0.52;
      curSpinOffset = THREE.MathUtils.damp(curSpinOffset, 0, 14, dt);
    } else if (isRunning) {
      // Dynamic forward-leaning run stride matching reference image
      const sWave = Math.sin(animPhase);
      const cWave = Math.cos(animPhase);
      tgtBodyRotZ = -0.21;
      tgtBodyY = Math.abs(cWave) * 0.1 - 0.025;
      tgtHeadRotZ = 0.16 + Math.sin(animPhase * 2) * 0.03;

      tgtLegR = sWave * 0.76;
      tgtLegL = -sWave * 0.76;
      tgtShinR = Math.min(-0.1, -Math.max(0, -cWave) * 0.95 - Math.max(0, -sWave) * 0.36);
      tgtShinL = Math.min(-0.1, -Math.max(0, cWave) * 0.95 - Math.max(0, sWave) * 0.36);

      tgtArmL = sWave * 0.7;
      tgtForearmL = 0.68 + Math.max(0, sWave) * 0.38;
      if (hasWeapon) {
        tgtArmR = -sWave * 0.34 + 0.32;
        tgtForearmR = weaponKind === 'pistol' || weaponKind === 'panah' ? 1.2 : 0.9;
      } else {
        tgtArmR = -sWave * 0.7;
        tgtForearmR = 0.68 + Math.max(0, -sWave) * 0.38;
      }
      curSpinOffset = THREE.MathUtils.damp(curSpinOffset, 0, 14, dt);
    } else {
      // Idle confident stance facing 3/4 toward screen
      const breathe = Math.sin(time * 2.5);
      tgtBodyRotZ = 0;
      tgtBodyY = breathe * 0.02;
      tgtHeadRotZ = Math.sin(time * 1.4) * 0.03;
      tgtLegR = 0.08;
      tgtLegL = -0.09;
      tgtShinR = -0.06;
      tgtShinL = -0.05;
      tgtArmR = hasWeapon ? 0.24 + breathe * 0.04 : 0.08 + breathe * 0.035;
      tgtArmL = -0.08 - breathe * 0.035;
      tgtForearmR = hasWeapon ? 1.18 : 0.28 + Math.sin(time * 2.5 + 0.6) * 0.04;
      tgtForearmL = 0.26 - Math.sin(time * 2.5 + 0.6) * 0.04;
      curSpinOffset = THREE.MathUtils.damp(curSpinOffset, 0, 14, dt);
    }

    // Collecting / Reaching toward glowing Ayat scroll
    if (isCollecting) {
      const reachWave = Math.sin(time * 6.5) * 0.06;
      tgtArmR = 1.65 + reachWave;
      tgtForearmR = 0.22;
      tgtHeadRotZ = 0.2;
      tgtGlow = 1.0;
    }

    // Weapon attack override
    if (attackTimer > 0) {
      const isRanged = weaponKind === 'panah' || weaponKind === 'pistol';
      if (isRanged) {
        tgtArmR = 1.38;
        tgtForearmR = 0.19;
      } else {
        const p = Math.min(1, 1 - attackTimer / 0.22);
        tgtArmR = 2.0 - p * 1.4;
        tgtForearmR = 0.35 + p * 0.2;
      }
      tgtBodyRotZ -= 0.1;
    }

    const lam = 16;
    curRootRotY = THREE.MathUtils.damp(curRootRotY, tgtRootRotY, 18, dt);
    curHeadRotY = THREE.MathUtils.damp(curHeadRotY, tgtHeadRotY, 16, dt);
    curBodyRotZ = THREE.MathUtils.damp(curBodyRotZ, tgtBodyRotZ, lam, dt);
    curBodyY = THREE.MathUtils.damp(curBodyY, tgtBodyY, lam, dt);
    curHeadRotZ = THREE.MathUtils.damp(curHeadRotZ, tgtHeadRotZ, lam, dt);
    curLegR = THREE.MathUtils.damp(curLegR, tgtLegR, lam, dt);
    curLegL = THREE.MathUtils.damp(curLegL, tgtLegL, lam, dt);
    curShinR = THREE.MathUtils.damp(curShinR, tgtShinR, lam, dt);
    curShinL = THREE.MathUtils.damp(curShinL, tgtShinL, lam, dt);
    curArmR = THREE.MathUtils.damp(curArmR, tgtArmR, 20, dt);
    curArmL = THREE.MathUtils.damp(curArmL, tgtArmL, 18, dt);
    curForearmR = THREE.MathUtils.damp(curForearmR, tgtForearmR, 20, dt);
    curForearmL = THREE.MathUtils.damp(curForearmL, tgtForearmL, 18, dt);
    curGlow = THREE.MathUtils.damp(curGlow, tgtGlow, 8, dt);

    root.rotation.y = curRootRotY;
    body.position.y = curBodyY;
    body.scale.set(1 / Math.sqrt(squashY), squashY, 1);
    body.rotation.z =
      curBodyRotZ + (curSpinOffset > 0.05 && curSpinOffset < Math.PI * 1.92 ? -curSpinOffset : 0);
    head.rotation.z = curHeadRotZ;
    head.rotation.y = curHeadRotY;

    legR.rotation.z = curLegR;
    legL.rotation.z = curLegL;
    shinR.rotation.z = curShinR;
    shinL.rotation.z = curShinL;

    armR.rotation.z = curArmR;
    armL.rotation.z = curArmL;
    forearmR.rotation.z = curForearmR;
    forearmL.rotation.z = curForearmL;

    glowGoldMat.opacity = curGlow * 0.62;
    glowGoldMat.emissiveIntensity = curGlow * 2.2;

    // Smooth continuous wave-animated emerald scarf ribbons
    const windSpeed = 5.4 + speedMag * 0.92 + (isDashing ? 7.5 : 0);
    const windAmp = 0.06 + Math.min(0.14, speedMag * 0.012) + (!grounded ? 0.07 : 0);
    const jumpArc = grounded ? 0 : Math.max(-0.45, Math.min(0.55, -vy * 0.045));
    const droop = isRunning || isDashing ? 0.08 : 0.28;

    const deformRibbon = (
      ribbon: typeof mainScarfRibbon,
      phaseOffset: number,
      zTwist: number
    ) => {
      const { geo, pos, baseData, length } = ribbon;
      for (let i = 0; i < pos.count; i++) {
        const { u, vNorm, halfW } = baseData[i];
        const curveFactor = Math.pow(u, 1.25);
        const wave = Math.sin(time * windSpeed - u * 4.4 + phaseOffset) * windAmp * curveFactor;
        const yOff = -droop * curveFactor + jumpArc * curveFactor + wave;
        const twist = Math.cos(time * (windSpeed * 0.65) - u * 3.2 + phaseOffset) * 0.22 * u + zTwist;
        const zOff = Math.sin(time * (windSpeed * 0.5) - u * 2.8) * 0.05 * curveFactor;
        pos.setXYZ(
          i,
          -u * length,
          yOff + vNorm * halfW * Math.cos(twist),
          zOff + vNorm * halfW * Math.sin(twist)
        );
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    };

    deformRibbon(mainScarfRibbon, 0.0, 0.35);
    deformRibbon(subScarfRibbon, 1.15, 0.52);

    // Subtle desert wind rustling Umar's swept-back hair
    hairTufts.forEach((t) => {
      const sway =
        Math.sin(time * (3.0 + speedMag * 0.38) + t.phase) *
        (0.02 + Math.min(0.06, speedMag * 0.006));
      t.mesh.rotation.z = t.baseRotZ + sway;
      t.mesh.rotation.x = t.baseRotX + sway * 0.3;
    });
  };

  const dispose = () => {
    sheetGeo.dispose();
    singleGeo.dispose();
    if (umarWeaponsSheet) {
      umarWeaponsSheet.allTextures.forEach((t) => t.dispose());
      umarWeaponsSheet = null;
    }
    if (singleSpriteTex) {
      singleSpriteTex.dispose();
      singleSpriteTex = null;
    }
    if (slicedSheet) {
      slicedSheet.allTextures.forEach((t) => t.dispose());
      slicedSheet = null;
    }
  };

  return {
    root,
    body,
    legL,
    legR,
    armL,
    armR,
    scarfSegments,
    weapons,
    setWeapon,
    setFlash,
    animate,
    hasCombinedWeaponSheet: () => umarWeaponsSheet !== null,
    getArrowProjectile: () => umarWeaponsSheet?.arrowProjectile ?? null,
    dispose,
  };
}

export interface EnemyAnimState {
  state: 'patrol' | 'telegraph' | 'attack' | 'recover';
  animTime: number;
  dt: number;
  facing: 1 | -1;
  enraged?: boolean;
  hitFlash?: boolean;
  shooting?: boolean;
}

export interface EnemyRig {
  root: THREE.Group;
  body: THREE.Group;
  legs: THREE.Mesh[];
  wings?: THREE.Mesh[];
  segments?: THREE.Mesh[];
  tailPivot?: THREE.Group;
  shieldRing: THREE.Mesh;
  coreMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  setLockedVisual: (locked: boolean) => void;
  setFlash: (on: boolean) => void;
  setTelegraph: (on: boolean) => void;
  animate: (state: EnemyAnimState) => void;
  dispose?: () => void;
}

export interface CachedEnemyTexSheet {
  patrolFrames: THREE.CanvasTexture[];
  attackFrames: THREE.CanvasTexture[];
  uniformW: number;
  uniformH: number;
  allTextures: THREE.CanvasTexture[];
}

export type EnemySpriteTexCache = Map<EnemyKind, CachedEnemyTexSheet>;

export function disposeEnemySpriteTexCache(cache: EnemySpriteTexCache): void {
  cache.forEach((entry) => {
    entry.allTextures.forEach((tex) => tex.dispose());
  });
  cache.clear();
}

/**
 * Registry of uploaded enemy 2D sprite sheets.
 * Enemies without an entry (or if loading/slicing fails) automatically keep the 3D procedural rig.
 */
const ENEMY_SPRITE_SHEETS: Partial<Record<EnemyKind, string>> = {
  dog: '/sprites/dog_sheet.webp',
  boar: '/sprites/boar_sheet.webp',
  bull: '/sprites/bull_sheet.webp',
  scorpion: '/sprites/scorpion_sheet.webp',
  snake: '/sprites/snake_sheet.webp',
  bat: '/sprites/bat_sheet.webp',
  crow: '/sprites/crow_sheet.webp',
  vulture: '/sprites/vulture_sheet.webp',
  dragon: '/sprites/dragon_sheet.webp',
};

const ENEMY_SPRITE_CONFIG: Record<
  EnemyKind,
  { height: number; anchor: 'bottom' | 'center'; centerY: number }
> = {
  dog: { height: 1.98, anchor: 'bottom', centerY: 0 },
  boar: { height: 2.15, anchor: 'bottom', centerY: 0 },
  bull: { height: 3.05, anchor: 'bottom', centerY: 0 },
  scorpion: { height: 1.75, anchor: 'bottom', centerY: 0 },
  snake: { height: 1.65, anchor: 'bottom', centerY: 0 },
  bat: { height: 1.45, anchor: 'center', centerY: 0.45 },
  crow: { height: 1.55, anchor: 'center', centerY: 0.5 },
  vulture: { height: 2.05, anchor: 'center', centerY: 0.55 },
  dragon: { height: 4.35, anchor: 'center', centerY: 1.85 },
};

interface SlicedEnemyCanvasSheet {
  patrolCanvases: HTMLCanvasElement[];
  attackCanvases: HTMLCanvasElement[];
  uniformW: number;
  uniformH: number;
}

const enemyCanvasSheetCache = new Map<EnemyKind, Promise<SlicedEnemyCanvasSheet | null>>();

/**
 * Automatically slices a 2-row transparent enemy sprite sheet via offscreen <canvas>
 * using 2D connected components (alpha > 15) so closely packed frames or sparks never bleed
 * across neighbors, normalizing every frame onto a uniform canvas anchored bottom-center (ground)
 * or center-centroid (air & dragon).
 */
function sliceEnemySpriteSheet(
  img: HTMLImageElement,
  anchor: 'bottom' | 'center'
): SlicedEnemyCanvasSheet | null {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext('2d');
  if (!srcCtx) return null;

  srcCtx.drawImage(img, 0, 0, w, h);
  const imgData = srcCtx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const ALPHA_THRESH = 15;

  // 1) Detect horizontal row bands
  const bands: [number, number][] = [];
  let inBand = false;
  let bandStart = 0;
  for (let y = 0; y < h; y++) {
    let rowHasPixel = false;
    const rowOff = y * w * 4 + 3;
    for (let x = 0; x < w; x++) {
      if (data[rowOff + x * 4] > ALPHA_THRESH) {
        rowHasPixel = true;
        break;
      }
    }
    if (!inBand && rowHasPixel) {
      inBand = true;
      bandStart = y;
    } else if (inBand && !rowHasPixel) {
      inBand = false;
      if (y - bandStart >= 24) bands.push([bandStart, y - 1]);
    }
  }
  if (inBand && h - bandStart >= 24) bands.push([bandStart, h - 1]);

  const rows: [number, number][] =
    bands.length >= 2
      ? [bands[0], bands[1]]
      : [
          [0, Math.floor(h * 0.5) - 1],
          [Math.floor(h * 0.5), h - 1],
        ];

  interface RowComponent {
    id: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    count: number;
    cx: number;
    cy: number;
  }

  interface FrameGroup {
    row: number;
    ry0: number;
    rh: number;
    labelMap: Int32Array;
    compIds: Set<number>;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    anchorX: number;
    anchorY: number;
  }

  const allGroups: FrameGroup[] = [];
  const rowCounts = [0, 0];

  // 2) Run 2D connected components per row & attach sparks/embers to nearest major body
  for (let r = 0; r < 2; r++) {
    const [ry0, ry1] = rows[r];
    const rh = ry1 - ry0 + 1;
    if (rh <= 0) continue;

    const labelMap = new Int32Array(w * rh);
    const queue = new Int32Array(w * rh);
    const comps: RowComponent[] = [];
    let nextId = 1;

    for (let y = ry0; y <= ry1; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y - ry0) * w + x;
        if (labelMap[idx] !== 0 || data[(y * w + x) * 4 + 3] <= ALPHA_THRESH) continue;

        const id = nextId++;
        labelMap[idx] = id;
        let qHead = 0;
        let qTail = 0;
        queue[qTail++] = idx;

        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;
        let count = 0;
        let sumX = 0;
        let sumY = 0;

        while (qHead < qTail) {
          const cur = queue[qHead++];
          const cx = cur % w;
          const cy = ry0 + Math.floor(cur / w);
          count++;
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          if (cx > 0) {
            const n = cur - 1;
            if (labelMap[n] === 0 && data[(cy * w + cx - 1) * 4 + 3] > ALPHA_THRESH) {
              labelMap[n] = id;
              queue[qTail++] = n;
            }
          }
          if (cx + 1 < w) {
            const n = cur + 1;
            if (labelMap[n] === 0 && data[(cy * w + cx + 1) * 4 + 3] > ALPHA_THRESH) {
              labelMap[n] = id;
              queue[qTail++] = n;
            }
          }
          if (cy > ry0) {
            const n = cur - w;
            if (labelMap[n] === 0 && data[((cy - 1) * w + cx) * 4 + 3] > ALPHA_THRESH) {
              labelMap[n] = id;
              queue[qTail++] = n;
            }
          }
          if (cy < ry1) {
            const n = cur + w;
            if (labelMap[n] === 0 && data[((cy + 1) * w + cx) * 4 + 3] > ALPHA_THRESH) {
              labelMap[n] = id;
              queue[qTail++] = n;
            }
          }
        }

        comps.push({
          id,
          minX,
          maxX,
          minY,
          maxY,
          count,
          cx: sumX / count,
          cy: sumY / count,
        });
      }
    }

    if (comps.length === 0) continue;
    let maxCount = 0;
    for (const c of comps) {
      if (c.count > maxCount) maxCount = c.count;
    }
    const majorThresh = Math.max(1200, maxCount * 0.12);
    const majors = comps
      .filter((c) => c.count >= majorThresh)
      .sort((a, b) => a.cx - b.cx);
    if (majors.length === 0) continue;

    const groups: FrameGroup[] = majors.map((m) => ({
      row: r,
      ry0,
      rh,
      labelMap,
      compIds: new Set<number>([m.id]),
      minX: m.minX,
      maxX: m.maxX,
      minY: m.minY,
      maxY: m.maxY,
      anchorX: Math.round(m.cx),
      anchorY: anchor === 'bottom' ? m.maxY : Math.round(m.cy),
    }));

    // Assign small detached sparks/embers to nearest major body component
    for (const c of comps) {
      if (c.count >= majorThresh) continue;
      let bestIdx = 0;
      let bestScore = Infinity;
      for (let i = 0; i < majors.length; i++) {
        const m = majors[i];
        const dxBox = c.cx < m.minX ? m.minX - c.cx : c.cx > m.maxX ? c.cx - m.maxX : 0;
        const dyBox = c.cy < m.minY ? m.minY - c.cy : c.cy > m.maxY ? c.cy - m.maxY : 0;
        const boxDist = Math.hypot(dxBox, dyBox);
        const cenDist = Math.hypot(c.cx - m.cx, c.cy - m.cy) * 0.001;
        const score = boxDist + cenDist;
        if (score < bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      const g = groups[bestIdx];
      g.compIds.add(c.id);
      if (c.minX < g.minX) g.minX = c.minX;
      if (c.maxX > g.maxX) g.maxX = c.maxX;
      if (c.minY < g.minY) g.minY = c.minY;
      if (c.maxY > g.maxY) g.maxY = c.maxY;
      if (anchor === 'bottom' && c.maxY > g.anchorY) g.anchorY = c.maxY;
    }

    rowCounts[r] = groups.length;
    allGroups.push(...groups);
  }

  if (rowCounts[0] === 0 || rowCounts[1] === 0) return null;

  // 3) Compute uniform canvas dimensions preserving anchor alignment across every frame
  let maxLeft = 0;
  let maxRight = 0;
  let maxAbove = 0;
  let maxBelow = 0;
  for (const g of allGroups) {
    maxLeft = Math.max(maxLeft, g.anchorX - g.minX);
    maxRight = Math.max(maxRight, g.maxX - g.anchorX);
    maxAbove = Math.max(maxAbove, g.anchorY - g.minY);
    maxBelow = Math.max(maxBelow, g.maxY - g.anchorY);
  }

  const halfW = Math.max(maxLeft, maxRight) + 8;
  const uniformW = halfW * 2;
  const halfH = anchor === 'center' ? Math.max(maxAbove, maxBelow) + 8 : 0;
  const uniformH = anchor === 'bottom' ? maxAbove + maxBelow + 12 : halfH * 2;

  const patrolCanvases: HTMLCanvasElement[] = [];
  const attackCanvases: HTMLCanvasElement[] = [];

  for (const g of allGroups) {
    const fc = document.createElement('canvas');
    fc.width = uniformW;
    fc.height = uniformH;
    const fctx = fc.getContext('2d');
    if (!fctx) continue;

    const outImg = fctx.createImageData(uniformW, uniformH);
    const out = outImg.data;
    const destAnchorX = halfW;
    const destAnchorY = anchor === 'bottom' ? uniformH - 1 : halfH;

    for (let y = g.minY; y <= g.maxY; y++) {
      const dy = destAnchorY + (y - g.anchorY);
      if (dy < 0 || dy >= uniformH) continue;
      const rowLabelBase = (y - g.ry0) * w;
      const srcRowBase = y * w * 4;
      const dstRowBase = dy * uniformW * 4;
      for (let x = g.minX; x <= g.maxX; x++) {
        const compId = g.labelMap[rowLabelBase + x];
        if (!g.compIds.has(compId)) continue;
        const dx = destAnchorX + (x - g.anchorX);
        if (dx < 0 || dx >= uniformW) continue;
        const sOff = srcRowBase + x * 4;
        const dOff = dstRowBase + dx * 4;
        out[dOff] = data[sOff];
        out[dOff + 1] = data[sOff + 1];
        out[dOff + 2] = data[sOff + 2];
        out[dOff + 3] = data[sOff + 3];
      }
    }

    fctx.putImageData(outImg, 0, 0);
    if (g.row === 0) patrolCanvases.push(fc);
    else attackCanvases.push(fc);
  }

  if (patrolCanvases.length === 0 || attackCanvases.length === 0) return null;
  return { patrolCanvases, attackCanvases, uniformW, uniformH };
}

function loadEnemyCanvasSheet(kind: EnemyKind): Promise<SlicedEnemyCanvasSheet | null> {
  const url = ENEMY_SPRITE_SHEETS[kind];
  if (!url) return Promise.resolve(null);

  const cached = enemyCanvasSheetCache.get(kind);
  if (cached) return cached;

  const anchor = ENEMY_SPRITE_CONFIG[kind].anchor;
  const promise = new Promise<SlicedEnemyCanvasSheet | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        resolve(sliceEnemySpriteSheet(img, anchor));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

  enemyCanvasSheetCache.set(kind, promise);
  return promise;
}

/**
 * Builds articulated mechanical-organic 3D cyborg animals (ground + air + final boss)
 * and upgrades supported kinds seamlessly to animated 2D sprite sheets with safe 3D fallback.
 */
export function createEnemyRig(
  kind: EnemyKind,
  metalPbr?: PBRTextureSet,
  texCache?: EnemySpriteTexCache
): EnemyRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const baseColor =
    kind === 'dog'
      ? 0x334155
      : kind === 'boar'
      ? 0x3f3a36
      : kind === 'bull'
      ? 0x262120
      : kind === 'scorpion'
      ? 0x2a1f36
      : kind === 'snake'
      ? 0x16382c
      : kind === 'bat'
      ? 0x1f2433
      : kind === 'crow'
      ? 0x111827
      : kind === 'vulture'
      ? 0x3a2c24
      : 0x381d12;

  const neonColor =
    kind === 'scorpion'
      ? 0x34d399
      : kind === 'snake'
      ? 0x22d3ee
      : kind === 'bat'
      ? 0xc084fc
      : kind === 'crow'
      ? 0xf43f5e
      : kind === 'vulture'
      ? 0xfbbf24
      : 0xf97316;

  const armorMat = new THREE.MeshStandardMaterial({
    color: baseColor,
    map: metalPbr?.map,
    normalMap: metalPbr?.normalMap,
    roughnessMap: metalPbr?.roughnessMap,
    metalness: 0.78,
    roughness: 0.34,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    metalness: 0.86,
    roughness: 0.24,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.82,
    roughness: 0.38,
  });
  const coreMat = new THREE.MeshStandardMaterial({
    color: neonColor,
    emissive: neonColor,
    emissiveIntensity: 1.75,
    roughness: 0.18,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    roughness: 0.3,
    metalness: 0.32,
  });

  // Glowing tier-lock barrier ring ("BUTUH AYAT X")
  const shieldRingMat = new THREE.MeshBasicMaterial({
    color: 0x60a5fa,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const shieldRadius =
    kind === 'dragon'
      ? 2.5
      : kind === 'bull'
      ? 1.75
      : kind === 'boar' || kind === 'scorpion' || kind === 'vulture'
      ? 1.4
      : 1.1;
  const shieldRing = new THREE.Mesh(
    new THREE.TorusGeometry(shieldRadius, 0.07, 8, 28),
    shieldRingMat
  );
  shieldRing.position.y =
    kind === 'dragon' ? 1.6 : kind === 'bull' ? 1.2 : kind === 'bat' || kind === 'crow' || kind === 'vulture' ? 0.45 : 0.78;
  shieldRing.visible = false;
  root.add(shieldRing);

  const legs: THREE.Mesh[] = [];
  let wings: THREE.Mesh[] | undefined;
  let segments: THREE.Mesh[] | undefined;
  let tailPivot: THREE.Group | undefined;

  if (kind === 'dog') {
    // Cyber-Hound (Anjing Cyborg)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 0.66), armorMat);
    torso.position.y = 0.78;
    torso.castShadow = true;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.72), brassMat);
    chest.position.set(0.45, 0.82, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.46, 0.52), armorMat);
    head.position.set(0.86, 1.06, 0);
    head.castShadow = true;
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.56), coreMat);
    visor.position.set(1.14, 1.1, 0);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 4), brassMat);
    earL.position.set(0.76, 1.44, 0.16);
    const earR = earL.clone();
    earR.position.z = -0.16;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.72, 6), coreMat);
    tail.position.set(-0.92, 1.12, 0);
    tail.rotation.z = 0.55;
    body.add(torso, chest, head, visor, earL, earR, tail);

    for (const [x, z] of [[0.48, 0.25], [0.48, -0.25], [-0.48, 0.25], [-0.48, -0.25]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.64, 0.18), darkIronMat);
      l.position.set(x, 0.32, z);
      l.castShadow = true;
      body.add(l);
      legs.push(l);
    }
  } else if (kind === 'boar') {
    // Cyber-Boar (Babi/Celeng Cyborg)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.94, 1.0, 1.05), armorMat);
    torso.position.y = 0.96;
    torso.castShadow = true;
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.74, 1.12), brassMat);
    saddle.position.set(0.28, 1.08, 0);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.46, 0.7), darkIronMat);
    snout.position.set(1.1, 0.85, 0);
    const tuskL = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.58, 6), ivoryMat);
    tuskL.rotation.z = -0.95;
    tuskL.position.set(1.28, 0.88, 0.3);
    const tuskR = tuskL.clone();
    tuskR.position.z = -0.3;
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 1.12), coreMat);
    eye.position.set(0.9, 1.2, 0);
    const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.36, 8), coreMat);
    vent.position.set(-0.35, 1.62, 0);
    body.add(torso, saddle, snout, tuskL, tuskR, eye, vent);

    for (const [x, z] of [[0.62, 0.38], [0.62, -0.38], [-0.62, 0.38], [-0.62, -0.38]]) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.64, 0.26), darkIronMat);
      l.position.set(x, 0.32, z);
      l.castShadow = true;
      body.add(l);
      legs.push(l);
    }
  } else if (kind === 'bull') {
    // Cyber-Bull (Banteng Cyborg)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.38, 1.38, 1.34), armorMat);
    torso.position.y = 1.38;
    torso.castShadow = true;
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.5, 1.48), brassMat);
    chest.position.set(0.62, 1.5, 0);
    chest.castShadow = true;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.84, 0.94), darkIronMat);
    head.position.set(1.44, 1.56, 0);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 1.0), coreMat);
    eye.position.set(1.72, 1.66, 0);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.98, 8), ivoryMat);
    hornL.rotation.set(0.4, 0, -0.55);
    hornL.position.set(1.52, 2.24, 0.56);
    const hornR = hornL.clone();
    hornR.rotation.x = -0.4;
    hornR.position.z = -0.56;
    const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 10), coreMat);
    coreOrb.position.set(1.2, 1.38, 0);
    body.add(torso, chest, head, eye, hornL, hornR, coreOrb);

    for (const [x, z] of [[0.76, 0.48], [0.76, -0.48], [-0.78, 0.48], [-0.78, -0.48]]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.86, 8), darkIronMat);
      l.position.set(x, 0.43, z);
      l.castShadow = true;
      body.add(l);
      legs.push(l);
    }
  } else if (kind === 'scorpion') {
    // Cyber-Scorpion (Kalajengking Cyborg — sabetan ekor beracun!)
    const thorax = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.55, 0.98), armorMat);
    thorax.position.y = 0.52;
    thorax.castShadow = true;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.22, 1.04), brassMat);
    plate.position.set(0.1, 0.82, 0);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.62), coreMat);
    eyes.position.set(0.88, 0.66, 0);
    body.add(thorax, plate, eyes);

    // Dual front mechanical pincers
    for (const side of [1, -1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.18, 0.18), darkIronMat);
      arm.position.set(1.05, 0.48, side * 0.48);
      arm.rotation.y = side * -0.25;
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.55, 5), brassMat);
      claw.rotation.z = -Math.PI / 2;
      claw.position.set(1.5, 0.48, side * 0.56);
      body.add(arm, claw);
    }

    // Articulated segmented stinging tail curving over the back
    tailPivot = new THREE.Group();
    tailPivot.position.set(-0.78, 0.62, 0);
    const tailOffsets: Array<[number, number, number]> = [
      [-0.28, 0.35, 0.35],
      [-0.45, 0.82, 0.75],
      [-0.25, 1.28, 1.25],
      [0.24, 1.56, 1.85],
    ];
    tailOffsets.forEach(([tx, ty, rot], i) => {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.38, 0.32 - i * 0.03), armorMat);
      seg.position.set(tx, ty, 0);
      seg.rotation.z = rot;
      seg.castShadow = true;
      tailPivot!.add(seg);
    });
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.62, 6), coreMat);
    stinger.position.set(0.68, 1.58, 0);
    stinger.rotation.z = -Math.PI / 2 - 0.35;
    tailPivot.add(stinger);
    body.add(tailPivot);

    // 6 mechanical legs
    for (const x of [-0.55, 0, 0.55]) {
      for (const z of [0.58, -0.58]) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.52, 0.12), darkIronMat);
        l.position.set(x, 0.24, z);
        l.rotation.x = z > 0 ? -0.35 : 0.35;
        body.add(l);
        legs.push(l);
      }
    }
  } else if (kind === 'snake') {
    // Cyber-Snake (Ular Cyborg merayap bergelombang!)
    segments = [];
    for (let i = 0; i < 6; i++) {
      const r = i === 0 ? 0.42 : 0.32 - i * 0.03;
      const seg = new THREE.Mesh(
        i === 0 ? new THREE.BoxGeometry(0.76, 0.52, 0.72) : new THREE.SphereGeometry(r, 10, 8),
        i % 2 === 0 ? armorMat : darkIronMat
      );
      seg.position.set(0.8 - i * 0.48, i === 0 ? 0.56 : 0.34, 0);
      seg.castShadow = true;
      body.add(seg);
      segments.push(seg);
    }
    // Cobra hood + neon eyes + glowing tongue fangs attached near head segment
    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.68, 0.96), brassMat);
    hood.position.set(0.55, 0.58, 0);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.78), coreMat);
    eye.position.set(1.06, 0.66, 0);
    const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.28, 4), coreMat);
    fangL.rotation.z = -Math.PI;
    fangL.position.set(1.16, 0.34, 0.14);
    const fangR = fangL.clone();
    fangR.position.z = -0.14;
    body.add(hood, eye, fangL, fangR);
  } else if (kind === 'bat') {
    // Cyber-Bat (Kelelawar Cyborg — terbang zig-zag rendah)
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), armorMat);
    torso.scale.set(1.2, 0.85, 0.85);
    torso.position.y = 0.42;
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.46), coreMat);
    eye.position.set(0.38, 0.48, 0);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.36, 4), brassMat);
    earL.position.set(0.22, 0.85, 0.16);
    const earR = earL.clone();
    earR.position.z = -0.16;
    body.add(torso, eye, earL, earR);

    const wGeoL = new THREE.BoxGeometry(0.75, 0.08, 1.35);
    wGeoL.translate(0, 0, 0.68);
    const wingL = new THREE.Mesh(wGeoL, darkIronMat);
    wingL.position.set(-0.05, 0.48, 0.22);
    const wGeoR = new THREE.BoxGeometry(0.75, 0.08, 1.35);
    wGeoR.translate(0, 0, -0.68);
    const wingR = new THREE.Mesh(wGeoR, darkIronMat);
    wingR.position.set(-0.05, 0.48, -0.22);
    body.add(wingL, wingR);
    wings = [wingL, wingR];
  } else if (kind === 'crow') {
    // Cyber-Crow (Burung Gagak Cyborg — menukik cepat!)
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.38, 1.35, 6), armorMat);
    torso.rotation.z = -Math.PI / 2;
    torso.position.y = 0.45;
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 4), brassMat);
    beak.rotation.z = -Math.PI / 2;
    beak.position.set(0.92, 0.48, 0);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.42), coreMat);
    eye.position.set(0.56, 0.56, 0);
    body.add(torso, beak, eye);

    const wGeoL = new THREE.BoxGeometry(0.6, 0.07, 1.65);
    wGeoL.translate(0, 0, 0.82);
    const wingL = new THREE.Mesh(wGeoL, darkIronMat);
    wingL.position.set(0.05, 0.52, 0.2);
    const wGeoR = new THREE.BoxGeometry(0.6, 0.07, 1.65);
    wGeoR.translate(0, 0, -0.82);
    const wingR = new THREE.Mesh(wGeoR, darkIronMat);
    wingR.position.set(0.05, 0.52, -0.2);
    body.add(wingL, wingR);
    wings = [wingL, wingR];
  } else if (kind === 'vulture') {
    // Cyber-Vulture (Burung Pemakan Bangkai Cyborg — mengintai & menyerang!)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.68, 0.78), armorMat);
    torso.position.y = 0.5;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.44, 0.34, 8), brassMat);
    collar.position.set(0.65, 0.62, 0);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), darkIronMat);
    head.position.set(0.95, 0.68, 0);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.5, 5), ivoryMat);
    beak.rotation.z = -Math.PI / 2 - 0.3;
    beak.position.set(1.28, 0.58, 0);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.48), coreMat);
    eye.position.set(1.06, 0.74, 0);
    body.add(torso, collar, head, beak, eye);

    const wGeoL = new THREE.BoxGeometry(1.15, 0.1, 2.25);
    wGeoL.translate(0, 0, 1.12);
    const wingL = new THREE.Mesh(wGeoL, darkIronMat);
    wingL.position.set(-0.08, 0.66, 0.32);
    const wGeoR = new THREE.BoxGeometry(1.15, 0.1, 2.25);
    wGeoR.translate(0, 0, -1.12);
    const wingR = new THREE.Mesh(wGeoR, darkIronMat);
    wingR.position.set(-0.08, 0.66, -0.32);
    body.add(wingL, wingR);
    wings = [wingL, wingR];
  } else {
    // Colossal Cyber-Dragon Boss (Raja Naga Cyborg!)
    const torso = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 1.65), armorMat);
    torso.position.y = 1.6;
    torso.castShadow = true;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.58, 14, 12), coreMat);
    core.position.set(0.95, 1.55, 0);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.4, 8), brassMat);
    neck.rotation.z = -0.55;
    neck.position.set(1.75, 2.35, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.92, 1.05), darkIronMat);
    head.position.set(2.45, 2.85, 0);
    head.castShadow = true;
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.34, 0.9), brassMat);
    jaw.position.set(2.55, 2.3, 0);
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.2, 1.12), coreMat);
    eye.position.set(2.85, 3.0, 0);
    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.15, 6), ivoryMat);
    hornL.rotation.z = 0.65;
    hornL.position.set(2.1, 3.6, 0.4);
    const hornR = hornL.clone();
    hornR.position.z = -0.4;
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.38, 2.8, 6), brassMat);
    tail.rotation.z = Math.PI / 2 + 0.2;
    tail.position.set(-2.7, 1.5, 0);
    body.add(torso, core, neck, head, jaw, eye, hornL, hornR, tail);

    const wingGeo = new THREE.BoxGeometry(2.6, 0.14, 3.2);
    wingGeo.translate(0, 0, 1.6);
    const wingL = new THREE.Mesh(wingGeo, brassMat);
    wingL.position.set(-0.2, 2.1, 0.72);
    wingL.castShadow = true;
    const wingGeoR = new THREE.BoxGeometry(2.6, 0.14, 3.2);
    wingGeoR.translate(0, 0, -1.6);
    const wingR = new THREE.Mesh(wingGeoR, brassMat);
    wingR.position.set(-0.2, 2.1, -0.72);
    wingR.castShadow = true;
    body.add(wingL, wingR);
    wings = [wingL, wingR];
  }

  // =========================================================
  // UNIVERSAL 2D SPRITE SHEET OVERLAY (gradual replacement per EnemyKind)
  // =========================================================
  const spriteCfg = ENEMY_SPRITE_CONFIG[kind];
  const spriteGroup = new THREE.Group();
  spriteGroup.visible = false;
  root.add(spriteGroup);

  const spriteGeo = new THREE.PlaneGeometry(1, 1);
  if (spriteCfg.anchor === 'bottom') {
    spriteGeo.translate(0, 0.5, 0);
  }

  const flashUniform = { value: 0 };
  const spriteMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  spriteMat.onBeforeCompile = (shader) => {
    shader.uniforms.uHitFlash = flashUniform;
    shader.fragmentShader = shader.fragmentShader
      .replace('uniform float opacity;', 'uniform float opacity;\nuniform float uHitFlash;')
      .replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\ngl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0), uHitFlash);'
      );
  };
  spriteMat.customProgramCacheKey = () => 'enemy-sprite-hitflash-v1';

  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  spriteMesh.position.set(0, spriteCfg.centerY, 0);
  spriteGroup.add(spriteMesh);

  let ownedShadowTex: THREE.CanvasTexture | null = null;
  if (spriteCfg.anchor === 'bottom') {
    ownedShadowTex = createSoftShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: ownedShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    const shadowMesh = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), shadowMat);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.scale.set(1.2, 0.42, 1);
    shadowMesh.position.set(0, 0.024, 0);
    spriteGroup.add(shadowMesh);
  }

  let spriteActive = false;
  let disposed = false;
  let spriteWidth = spriteCfg.height;
  const spriteHeight = spriteCfg.height;
  let activeTexSheet: CachedEnemyTexSheet | null = null;
  let ownedTextures: THREE.CanvasTexture[] = [];
  let lastAppliedMap: THREE.Texture | null = null;
  let curFacing: 1 | -1 = -1;

  const applyTexSheet = (sheet: CachedEnemyTexSheet) => {
    if (disposed) return;
    activeTexSheet = sheet;
    spriteWidth = spriteHeight * (sheet.uniformW / sheet.uniformH);
    spriteMesh.scale.set(curFacing * spriteWidth, spriteHeight, 1);
    const firstTex = sheet.patrolFrames[0];
    spriteMat.map = firstTex;
    spriteMat.needsUpdate = true;
    lastAppliedMap = firstTex;
    spriteActive = true;
    spriteGroup.visible = true;
    body.visible = false;
    root.rotation.y = 0;
  };

  if (ENEMY_SPRITE_SHEETS[kind]) {
    const existingCached = texCache?.get(kind);
    if (existingCached) {
      applyTexSheet(existingCached);
    } else {
      loadEnemyCanvasSheet(kind).then((sliced) => {
        if (!sliced || disposed) return;
        const cachedEntry = texCache?.get(kind);
        if (cachedEntry) {
          applyTexSheet(cachedEntry);
          return;
        }
        const toTex = (canvas: HTMLCanvasElement) => {
          const t = new THREE.CanvasTexture(canvas);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 8;
          t.needsUpdate = true;
          return t;
        };
        const patrolFrames = sliced.patrolCanvases.map(toTex);
        const attackFrames = sliced.attackCanvases.map(toTex);
        const entry: CachedEnemyTexSheet = {
          patrolFrames,
          attackFrames,
          uniformW: sliced.uniformW,
          uniformH: sliced.uniformH,
          allTextures: [...patrolFrames, ...attackFrames],
        };
        if (texCache) {
          texCache.set(kind, entry);
        } else {
          ownedTextures = entry.allTextures;
        }
        applyTexSheet(entry);
      });
    }
  }

  return {
    root,
    body,
    legs,
    wings,
    segments,
    tailPivot,
    shieldRing,
    coreMat,
    armorMat,
    setLockedVisual: (locked: boolean) => {
      shieldRing.visible = locked;
    },
    setFlash: (on: boolean) => {
      armorMat.emissive.setHex(on ? 0xffffff : 0x000000);
      armorMat.emissiveIntensity = on ? 0.9 : 0;
      flashUniform.value = on ? 0.85 : 0;
    },
    setTelegraph: (on: boolean) => {
      coreMat.emissiveIntensity = on ? 3.8 : 1.75;
      coreMat.color.setHex(on ? 0xfef08a : neonColor);
      if (on) {
        spriteMat.color.setRGB(1.25, 1.06, 0.78);
      } else {
        spriteMat.color.setRGB(1, 1, 1);
      }
    },
    animate: ({ state, animTime, facing, enraged, hitFlash, shooting }: EnemyAnimState) => {
      curFacing = facing;
      if (spriteActive && activeTexSheet) {
        root.rotation.y = 0;
        spriteMesh.scale.set(facing * spriteWidth, spriteHeight, 1);

        const pFrames = activeTexSheet.patrolFrames;
        const aFrames = activeTexSheet.attackFrames;
        let nextTex: THREE.CanvasTexture;

        if (kind === 'dragon') {
          // Dragon Row 1 (attackFrames): 0=telegraph/roar, 1=fire breath, 2=attack lunge, 3=recover/hit
          if (hitFlash && aFrames.length >= 4) {
            nextTex = aFrames[3];
          } else if (state === 'attack' && aFrames.length >= 3) {
            nextTex = aFrames[2];
          } else if (state === 'telegraph' && aFrames.length >= 1) {
            nextTex = aFrames[0];
          } else if (shooting && aFrames.length >= 2) {
            nextTex = aFrames[1];
          } else if (state === 'recover' && aFrames.length >= 4) {
            nextTex = aFrames[3];
          } else {
            const fps = enraged ? 9.5 : 7.0;
            nextTex = pFrames[Math.floor(animTime * fps) % pFrames.length];
          }
        } else {
          // Standard enemy Row 1 (attackFrames): 0=telegraph/fire, 1=attack lunge
          if ((state === 'telegraph' || shooting) && aFrames.length >= 1) {
            nextTex = aFrames[0];
          } else if (state === 'attack') {
            nextTex = aFrames[Math.min(1, aFrames.length - 1)];
          } else if (state === 'recover') {
            nextTex = pFrames[0];
          } else {
            nextTex = pFrames[Math.floor(animTime * 8.5) % pFrames.length];
          }
        }

        if (nextTex !== lastAppliedMap) {
          spriteMat.map = nextTex;
          lastAppliedMap = nextTex;
        }
        return;
      }

      // Fallback 3D procedural orientation
      root.rotation.y = facing === 1 ? 0 : Math.PI;
    },
    dispose: () => {
      disposed = true;
      if (texCache) {
        // Prevent clearDynamicWorld's disposeObject3D from disposing shared cached CanvasTextures
        spriteMat.map = null;
      } else {
        ownedTextures.forEach((t) => t.dispose());
        ownedTextures = [];
        spriteMat.map = null;
      }
      if (ownedShadowTex) {
        ownedShadowTex.dispose();
        ownedShadowTex = null;
      }
    },
  };
}

export function createPedestalMesh(): {
  group: THREE.Group;
  scroll: THREE.Group;
  beam: THREE.Mesh;
  halo: THREE.Mesh;
  setCollected: (done: boolean) => void;
} {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x4b3523, roughness: 0.85 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.9,
    roughness: 0.22,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.38, 1.75), stoneMat);
  base.position.y = 0.19;
  base.receiveShadow = true;
  base.castShadow = true;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.78, 8), goldMat);
  col.position.y = 0.72;
  col.castShadow = true;
  group.add(base, col);

  const scroll = new THREE.Group();
  scroll.position.y = 1.95;
  const parchMat = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.65,
    roughness: 0.45,
  });
  const sheet = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.75, 0.13), parchMat);
  const rodTop = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.18, 8), goldMat);
  rodTop.rotation.z = Math.PI / 2;
  rodTop.position.y = 0.4;
  const rodBot = rodTop.clone();
  rodBot.position.y = -0.4;
  scroll.add(sheet, rodTop, rodBot);
  group.add(scroll);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.045, 8, 28), haloMat);
  halo.position.y = 1.95;
  group.add(halo);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.95, 13, 16, 1, true), beamMat);
  beam.position.y = 6.5;
  group.add(beam);

  const setCollected = (done: boolean) => {
    parchMat.color.setHex(done ? 0x6ee7b7 : 0xfef3c7);
    parchMat.emissive.setHex(done ? 0x10b981 : 0xf59e0b);
    beamMat.color.setHex(done ? 0x34d399 : 0xfde047);
    haloMat.color.setHex(done ? 0x34d399 : 0xfde047);
    beamMat.opacity = done ? 0.08 : 0.18;
  };

  return { group, scroll, beam, halo, setCollected };
}

export function createPortalGateMesh(): {
  group: THREE.Group;
  veil: THREE.Mesh;
  ring: THREE.Mesh;
  setUnlocked: (open: boolean) => void;
} {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x33271f, roughness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf5c451,
    metalness: 0.9,
    roughness: 0.22,
  });

  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.2, 1.4), stoneMat);
  pillarL.position.set(0, 2.6, 2.1);
  pillarL.castShadow = true;
  const pillarR = pillarL.clone();
  pillarR.position.z = -2.1;
  const archTop = new THREE.Mesh(
    new THREE.TorusGeometry(2.1, 0.48, 10, 24, Math.PI),
    brassMat
  );
  archTop.rotation.y = Math.PI / 2;
  archTop.position.set(0, 4.9, 0);
  group.add(pillarL, pillarR, archTop);

  const veilMat = new THREE.MeshBasicMaterial({
    color: 0x111827,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const veil = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.2), veilMat);
  veil.rotation.y = Math.PI / 2;
  veil.position.y = 2.6;
  group.add(veil);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.1, 8, 28), ringMat);
  ring.rotation.y = Math.PI / 2;
  ring.position.set(0.05, 2.6, 0);
  ring.visible = false;
  group.add(ring);

  const setUnlocked = (open: boolean) => {
    veilMat.color.setHex(open ? 0x10b981 : 0x111827);
    veilMat.opacity = open ? 0.55 : 0.78;
    ring.visible = open;
  };

  return { group, veil, ring, setUnlocked };
}

/** Retractable steel/stone spike trap inside an armored base plate. */
export function createSpikeTrapMesh(): {
  group: THREE.Group;
  spikes: THREE.Group;
  warnMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.82, roughness: 0.38 });
  const warnMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    emissive: 0xea580c,
    emissiveIntensity: 0.5,
    metalness: 0.88,
    roughness: 0.2,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.16, 2.6), baseMat);
  plate.position.y = 0.08;
  group.add(plate);

  const spikes = new THREE.Group();
  for (let x = -0.55; x <= 0.55; x += 0.55) {
    for (let z = -0.75; z <= 0.75; z += 0.75) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.88, 6), warnMat);
      cone.position.set(x, 0.44, z);
      cone.castShadow = true;
      spikes.add(cone);
    }
  }
  group.add(spikes);
  return { group, spikes, warnMat };
}

/** Spinning mechanical buzzsaw trap running on a steel rail. */
export function createSawTrapMesh(
  railLen: number,
  axis: 'h' | 'v'
): {
  group: THREE.Group;
  blade: THREE.Group;
} {
  const group = new THREE.Group();
  const railMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, metalness: 0.8, roughness: 0.42 });
  const rail =
    axis === 'h'
      ? new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.18, 0.26), railMat)
      : new THREE.Mesh(new THREE.BoxGeometry(0.18, railLen, 0.26), railMat);
  rail.position.z = -0.25;
  group.add(rail);

  const blade = new THREE.Group();
  const discMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.94, roughness: 0.18 });
  const hubMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.5,
  });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 16), discMat);
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  blade.add(disc);

  // Saw teeth around perimeter
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), discMat);
    tooth.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0);
    tooth.rotation.z = a - Math.PI / 2;
    blade.add(tooth);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 10), hubMat);
  hub.rotation.x = Math.PI / 2;
  blade.add(hub);

  group.add(blade);
  return { group, blade };
}

/** Glowing molten lava pit spanning below a platforming chasm. */
export function createLavaPitMesh(
  width: number,
  lavaPbr: PBRTextureSet
): {
  group: THREE.Group;
  lavaMap: THREE.CanvasTexture;
} {
  const group = new THREE.Group();
  const lavaMap = lavaPbr.map.clone();
  lavaMap.needsUpdate = true;
  lavaMap.repeat.set(Math.max(1, width / 4), 1.6);

  const lavaMat = new THREE.MeshStandardMaterial({
    map: lavaMap,
    emissive: 0xff5511,
    emissiveMap: lavaMap,
    emissiveIntensity: 1.65,
    roughness: 0.4,
    metalness: 0.05,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width + 0.8, 9.2), lavaMat);
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -2.0;
  group.add(plane);

  // Dark basalt rim blocks framing pit edge
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.92 });
  const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.2, 9.2), rimMat);
  rimL.position.set(-width * 0.5 - 0.1, -1.1, 0);
  const rimR = rimL.clone();
  rimR.position.x = width * 0.5 + 0.1;
  group.add(rimL, rimR);

  return { group, lavaMap };
}

/** Sculpted rolling stone boulder hazard. */
export function createBoulderMesh(stonePbr?: PBRTextureSet): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({
    map: stonePbr?.map,
    normalMap: stonePbr?.normalMap,
    roughnessMap: stonePbr?.roughnessMap,
    color: 0x7c7268,
    roughness: 0.86,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.82, 1), mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
