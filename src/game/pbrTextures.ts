import * as THREE from 'three';

/**
 * Set tekstur PBR prosedural (color/albedo sRGB, normal linear, roughness linear).
 */
export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

export type PBRMaterialKey =
  | 'sandstone'
  | 'stone'
  | 'wood'
  | 'ice'
  | 'grass'
  | 'metal'
  | 'water'
  | 'lava';

/** Deterministic pseudo-random helper so textures look crisp & consistent. */
function hash2(x: number, y: number, seed = 13): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Converts a grayscale height canvas into a tangent-space normal map CanvasTexture
 * using a fast Sobel gradient filter (linear color space).
 */
function buildNormalFromHeight(
  heightData: Float32Array,
  size: number,
  strength: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const at = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((nx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((ny / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((nz / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildRoughnessFromData(
  roughData: Float32Array,
  size: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(roughData[i] * 255)));
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function finalizeColorTex(canvas: HTMLCanvasElement, maxAnisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates seamless procedural PBR texture sets (color + normal + roughness)
 * tuned for crisp real-time 60 FPS rendering with zero external file dependencies.
 */
export function createPBRTextureSet(
  kind: PBRMaterialKey,
  maxAnisotropy: number,
  palette?: { base?: string; mortar?: string; accent?: string },
  texSize: 128 | 256 = 256
): PBRTextureSet {
  const baseSize = 256;
  const size = texSize === 128 ? 128 : 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (size !== baseSize) {
    ctx.scale(size / baseSize, size / baseSize);
  }
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);

  if (kind === 'sandstone') {
    const base = palette?.base ?? '#dccbb0';
    const mortar = palette?.mortar ?? '#7b6851';
    const accent = palette?.accent ?? '#d9a441';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, baseSize, baseSize);

    // Warm mineral speckles & wind ripples
    for (let y = 0; y < size; y++) {
      const ripple = Math.sin(y * 0.14) * 0.08;
      for (let x = 0; x < size; x++) {
        const n = hash2(x * 0.35, y * 0.35, 3);
        const h = 0.55 + ripple + (n - 0.5) * 0.18;
        height[y * size + x] = h;
        rough[y * size + x] = 0.72 + (n - 0.5) * 0.2;
      }
    }
    for (let i = 0; i < 900; i++) {
      const x = hash2(i, 1, 7) * size;
      const y = hash2(i, 2, 7) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,244,218,0.12)' : 'rgba(52,32,12,0.12)';
      ctx.fillRect(x, y, 2 + (i % 4), 2 + (i % 3));
    }

    // Carved sandstone ashlar seams (imprinted into height & roughness)
    ctx.strokeStyle = mortar;
    ctx.lineWidth = 4;
    for (let by = 0; by < baseSize; by += 64) {
      ctx.beginPath();
      ctx.moveTo(0, by);
      ctx.lineTo(baseSize, by);
      ctx.stroke();
      const offset = (by / 64) % 2 === 0 ? 0 : 64;
      for (let bx = offset; bx < baseSize; bx += 128) {
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx, by + 64);
        ctx.stroke();
        const sbx = Math.floor((bx * size) / baseSize);
        const sby = Math.floor((by * size) / baseSize);
        const stepH = Math.floor((64 * size) / baseSize);
        for (let dy = 0; dy < stepH; dy++) {
          for (let t = -2; t <= 2; t++) {
            const px = ((sbx + t) % size + size) % size;
            const py = (sby + dy) % size;
            height[py * size + px] = 0.18;
            rough[py * size + px] = 0.94;
          }
        }
      }
      const sby = Math.floor((by * size) / baseSize);
      for (let t = -2; t <= 2; t++) {
        const py = ((sby + t) % size + size) % size;
        for (let x = 0; x < size; x++) {
          height[py * size + x] = 0.18;
          rough[py * size + x] = 0.94;
        }
      }
    }

    // Subtle geometric gold Islamic inlay diamond
    ctx.strokeStyle = accent;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(128, 92);
    ctx.lineTo(164, 128);
    ctx.lineTo(128, 164);
    ctx.lineTo(92, 128);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;

    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 2.2, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  if (kind === 'stone') {
    const base = palette?.base ?? '#5e5a55';
    const mortar = palette?.mortar ?? '#332f2b';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const strata = Math.sin(y * 0.08 + Math.sin(y * 0.025) * 3) * 0.22;
      for (let x = 0; x < size; x++) {
        const g1 = hash2(Math.floor(x / 6), Math.floor(y / 6), 19);
        const g2 = hash2(x, y, 29);
        const h = 0.5 + strata + (g1 - 0.5) * 0.28 + (g2 - 0.5) * 0.12;
        height[y * size + x] = h;
        rough[y * size + x] = 0.78 + (1 - h) * 0.18;
      }
    }
    // Layered geological bands
    for (let y = 0; y < size; y += 20) {
      ctx.fillStyle = y % 40 === 0 ? 'rgba(20,16,12,0.16)' : 'rgba(220,210,195,0.09)';
      ctx.fillRect(0, y, size, 6 + (y % 7));
    }
    // Natural fractures & rock seams
    ctx.strokeStyle = mortar;
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 14; i++) {
      let cx = hash2(i, 3, 41) * size;
      let cy = hash2(i, 4, 41) * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 5; s++) {
        cx += (hash2(i, s + 5, 43) - 0.5) * 44;
        cy += hash2(i, s + 11, 47) * 26;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 3.0, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  if (kind === 'wood') {
    const base = palette?.base ?? '#7a4f2d';
    const plankSeam = palette?.mortar ?? '#3a2212';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, baseSize, baseSize);

    const plankH = 32;
    for (let py = 0; py < baseSize; py += plankH) {
      const shade = ((py / plankH) % 3) * 0.06 - 0.06;
      ctx.fillStyle = shade > 0 ? `rgba(255,220,180,${shade})` : `rgba(20,10,5,${-shade})`;
      ctx.fillRect(0, py, baseSize, plankH);

      // Wood grain lines
      ctx.strokeStyle = 'rgba(42,24,10,0.28)';
      ctx.lineWidth = 1.2;
      for (let g = 4; g < plankH; g += 5) {
        ctx.beginPath();
        ctx.moveTo(0, py + g);
        for (let x = 0; x <= baseSize; x += 32) {
          const wave = Math.sin(x * 0.04 + g + py) * 1.8;
          ctx.lineTo(x, py + g + wave);
        }
        ctx.stroke();
      }
      // Plank seam
      ctx.fillStyle = plankSeam;
      ctx.fillRect(0, py, baseSize, 3);
      // Nail rivets
      ctx.fillStyle = '#2b2420';
      const jointX = (py / plankH) % 2 === 0 ? 48 : 176;
      ctx.fillRect(jointX - 1, py, 2, plankH);
      ctx.beginPath();
      ctx.arc(jointX - 10, py + 10, 2.2, 0, Math.PI * 2);
      ctx.arc(jointX - 10, py + plankH - 10, 2.2, 0, Math.PI * 2);
      ctx.arc(jointX + 10, py + 10, 2.2, 0, Math.PI * 2);
      ctx.arc(jointX + 10, py + plankH - 10, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const sPlankH = Math.max(8, Math.floor((plankH * size) / baseSize));
    for (let y = 0; y < size; y++) {
      const seam = y % sPlankH < 2 ? 0.12 : 0.6;
      for (let x = 0; x < size; x++) {
        const grain = Math.sin(y * 0.75 + Math.sin(x * 0.05) * 2) * 0.1;
        height[y * size + x] = seam + grain;
        rough[y * size + x] = seam < 0.2 ? 0.96 : 0.7 + grain * 0.4;
      }
    }
    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 2.5, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  if (kind === 'ice') {
    const base = palette?.base ?? '#a8d8f0';
    const crack = palette?.mortar ?? '#e0f4ff';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Translucent frost pockets
    for (let i = 0; i < 40; i++) {
      const x = hash2(i, 1, 88) * size;
      const y = hash2(i, 2, 88) * size;
      const r = 14 + (i % 5) * 10;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(255,255,255,0.42)' : 'rgba(56,130,190,0.28)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sharp crystalline crack lines
    ctx.strokeStyle = crack;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.75;
    for (let i = 0; i < 12; i++) {
      let cx = hash2(i, 1, 91) * size;
      let cy = hash2(i, 2, 91) * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (hash2(i, s + 3, 93) - 0.5) * 60;
        cy += (hash2(i, s + 7, 97) - 0.5) * 60;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = Math.sin(x * 0.06 + y * 0.04) * 0.14 + (hash2(x * 0.5, y * 0.5, 99) - 0.5) * 0.1;
        height[y * size + x] = 0.65 + n;
        rough[y * size + x] = 0.08 + Math.max(0, n) * 0.65;
      }
    }
    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 1.8, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  if (kind === 'grass') {
    const base = palette?.base ?? '#386636';
    const soil = palette?.mortar ?? '#4a3520';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1400; i++) {
      const x = hash2(i, 1, 55) * size;
      const y = hash2(i, 2, 55) * size;
      const r = 1 + (i % 4);
      ctx.fillStyle =
        i % 9 === 0
          ? soil
          : i % 3 === 0
          ? 'rgba(134, 198, 92, 0.35)'
          : 'rgba(22, 52, 24, 0.35)';
      ctx.fillRect(x, y, r, 2 + (i % 5));
    }

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const n = hash2(x, y, 57);
        const tuft = Math.sin(x * 0.25) * Math.cos(y * 0.25) * 0.12;
        height[y * size + x] = 0.5 + tuft + (n - 0.5) * 0.35;
        rough[y * size + x] = 0.8 + (n - 0.5) * 0.18;
      }
    }
    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 2.1, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  if (kind === 'metal') {
    const base = palette?.base ?? '#374151';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, baseSize, baseSize);

    // Brushed metallic horizontal streaks
    for (let y = 0; y < baseSize; y++) {
      const streak = (hash2(0, y, 101) - 0.5) * 18;
      ctx.fillStyle = streak > 0 ? `rgba(255,255,255,${streak / 255})` : `rgba(0,0,0,${-streak / 255})`;
      ctx.fillRect(0, y, baseSize, 1);
    }

    // Armor panel seams & corner rivets
    ctx.strokeStyle = 'rgba(10,14,20,0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, baseSize - 8, baseSize - 8);
    ctx.beginPath();
    ctx.moveTo(0, 128);
    ctx.lineTo(baseSize, 128);
    ctx.moveTo(128, 0);
    ctx.lineTo(128, baseSize);
    ctx.stroke();

    const rivets = [
      [18, 18], [112, 18], [144, 18], [238, 18],
      [18, 112], [112, 112], [144, 112], [238, 112],
      [18, 144], [112, 144], [144, 144], [238, 144],
      [18, 238], [112, 238], [144, 238], [238, 238],
    ];
    for (const [rx, ry] of rivets) {
      ctx.fillStyle = 'rgba(220,230,245,0.45)';
      ctx.beginPath();
      ctx.arc(rx, ry, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    const half = Math.floor(size / 2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const seam = x < 3 || x > size - 4 || y < 3 || y > size - 4 || Math.abs(x - half) < 2 || Math.abs(y - half) < 2;
        const brush = (hash2(0, y, 103) - 0.5) * 0.08;
        height[y * size + x] = seam ? 0.15 : 0.65 + brush;
        rough[y * size + x] = seam ? 0.85 : 0.28 + Math.abs(brush) * 1.4;
      }
    }
    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 2.0, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  if (kind === 'water') {
    const base = palette?.base ?? '#1b6fa3';
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);

    // Caustic shimmering wave highlights
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const w1 = Math.sin((x / size) * Math.PI * 6 + Math.cos((y / size) * Math.PI * 4) * 1.4);
        const w2 = Math.cos((y / size) * Math.PI * 8 + Math.sin((x / size) * Math.PI * 6) * 1.1);
        const wave = (w1 + w2) * 0.25 + 0.5;
        height[y * size + x] = wave;
        rough[y * size + x] = 0.06 + (1 - wave) * 0.14;
      }
    }
    for (let i = 0; i < 120; i++) {
      const x = hash2(i, 1, 201) * size;
      const y = hash2(i, 2, 201) * size;
      ctx.fillStyle = 'rgba(220,248,255,0.22)';
      ctx.beginPath();
      ctx.ellipse(x, y, 16 + (i % 12), 2.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return {
      map: finalizeColorTex(canvas, maxAnisotropy),
      normalMap: buildNormalFromHeight(height, size, 1.5, maxAnisotropy),
      roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
    };
  }

  // kind === 'lava'
  ctx.fillStyle = '#240b06';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 55; i++) {
    const x = hash2(i, 1, 301) * size;
    const y = hash2(i, 2, 301) * size;
    const r = 18 + (i % 6) * 10;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, i % 3 === 0 ? 'rgba(255,235,110,0.95)' : 'rgba(255,105,22,0.9)');
    g.addColorStop(0.55, 'rgba(210,48,10,0.65)');
    g.addColorStop(1, 'rgba(30,8,4,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const flow = Math.sin(x * 0.08 + Math.cos(y * 0.08) * 2) * 0.25 + 0.5;
      height[y * size + x] = flow;
      rough[y * size + x] = 0.2 + flow * 0.55;
    }
  }
  return {
    map: finalizeColorTex(canvas, maxAnisotropy),
    normalMap: buildNormalFromHeight(height, size, 1.6, maxAnisotropy),
    roughnessMap: buildRoughnessFromData(rough, size, maxAnisotropy),
  };
}

/** Disposes a complete PBR texture set cleanly. */
export function disposePBRSet(set: PBRTextureSet): void {
  set.map.dispose();
  set.normalMap.dispose();
  set.roughnessMap.dispose();
}
