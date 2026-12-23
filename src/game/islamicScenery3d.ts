import * as THREE from 'three';

export type SacredCity = 'Mekah' | 'Madinah';

export interface StageAtmosphere {
  city: SacredCity;
  timeName: string;
  label: string; // e.g. "Mekah · Senja Keemasan"
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogHex: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  groundBase: string;
  groundMortar: string;
  groundAccent: string;
  duneColor: number;
  marbleColor: number;
  archColor: number;
  lanternColor: number;
  ledgeColor: number;
  showStars: boolean;
  showMoon: boolean;
  sunElevation: number; // 0..1
  umbrellaOpen: boolean;
}

interface TimePreset {
  name: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogHex: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  lanternColor: number;
  showStars: boolean;
  showMoon: boolean;
  sunElevation: number;
  umbrellaOpen: boolean;
}

const TIME_PRESETS: TimePreset[] = [
  {
    name: 'Fajar',
    skyTop: '#0f1f3d',
    skyMid: '#2a416b',
    skyHorizon: '#e59a6a',
    fogHex: 0x3b3d5c,
    fogDensity: 0.0085,
    hemiSky: 0xffcda8,
    hemiGround: 0x382d2d,
    sunColor: 0xffb982,
    sunIntensity: 1.95,
    lanternColor: 0xfde68a,
    showStars: true,
    showMoon: true,
    sunElevation: 0.25,
    umbrellaOpen: false,
  },
  {
    name: 'Dhuha',
    skyTop: '#1d4d80',
    skyMid: '#4f86b8',
    skyHorizon: '#f2dfb8',
    fogHex: 0x8ea7bf,
    fogDensity: 0.0072,
    hemiSky: 0xfff5dc,
    hemiGround: 0x6b5640,
    sunColor: 0xfff1c9,
    sunIntensity: 2.35,
    lanternColor: 0xfbbf24,
    showStars: false,
    showMoon: false,
    sunElevation: 0.65,
    umbrellaOpen: true,
  },
  {
    name: 'Dzuhur',
    skyTop: '#1c5a99',
    skyMid: '#68a3d9',
    skyHorizon: '#f7efd8',
    fogHex: 0xaec4d4,
    fogDensity: 0.0068,
    hemiSky: 0xffffff,
    hemiGround: 0x7c6952,
    sunColor: 0xfffbe6,
    sunIntensity: 2.55,
    lanternColor: 0xf5c451,
    showStars: false,
    showMoon: false,
    sunElevation: 0.88,
    umbrellaOpen: true,
  },
  {
    name: 'Ashar',
    skyTop: '#243c6b',
    skyMid: '#7f6e78',
    skyHorizon: '#f2b068',
    fogHex: 0x7d6558,
    fogDensity: 0.008,
    hemiSky: 0xffe0ad,
    hemiGround: 0x523926,
    sunColor: 0xffd085,
    sunIntensity: 2.3,
    lanternColor: 0xfbbf24,
    showStars: false,
    showMoon: false,
    sunElevation: 0.45,
    umbrellaOpen: true,
  },
  {
    name: 'Maghrib',
    skyTop: '#1c1836',
    skyMid: '#692d4a',
    skyHorizon: '#ea7c42',
    fogHex: 0x542c3c,
    fogDensity: 0.0088,
    hemiSky: 0xffa878,
    hemiGround: 0x3b2220,
    sunColor: 0xff9452,
    sunIntensity: 2.05,
    lanternColor: 0xf5c451,
    showStars: true,
    showMoon: true,
    sunElevation: 0.16,
    umbrellaOpen: false,
  },
  {
    name: 'Isya',
    skyTop: '#070d1f',
    skyMid: '#132145',
    skyHorizon: '#2a3d66',
    fogHex: 0x16223d,
    fogDensity: 0.009,
    hemiSky: 0x93c5fd,
    hemiGround: 0x1e2230,
    sunColor: 0xdbeafe,
    sunIntensity: 1.65,
    lanternColor: 0xfde047,
    showStars: true,
    showMoon: true,
    sunElevation: 0.72,
    umbrellaOpen: false,
  },
  {
    name: 'Tahajud',
    skyTop: '#061a1d',
    skyMid: '#0e3638',
    skyHorizon: '#26615c',
    fogHex: 0x123033,
    fogDensity: 0.009,
    hemiSky: 0x8cf0cf,
    hemiGround: 0x182b28,
    sunColor: 0xd1fae5,
    sunIntensity: 1.75,
    lanternColor: 0x34d399,
    showStars: true,
    showMoon: true,
    sunElevation: 0.62,
    umbrellaOpen: false,
  },
];

// Slight warm/cool marble ground palettes so every single stage looks distinct
const MAKKAH_GROUND_PALETTES = [
  { base: '#dfd5c3', mortar: '#8d7f6c', accent: '#d9a441', dune: 0x7a5738, marble: 0xefe7d8, arch: 0xd4c3a3, ledge: 0xa68960 },
  { base: '#d9cbb4', mortar: '#7b6851', accent: '#f5c451', dune: 0x8c633b, marble: 0xe6dac5, arch: 0xc9b491, ledge: 0x96754e },
  { base: '#cfc4b2', mortar: '#6e6050', accent: '#e7be62', dune: 0x6e4f34, marble: 0xe3d8c6, arch: 0xbba88c, ledge: 0x8c704f },
  { base: '#e5dac7', mortar: '#96846d', accent: '#c99330', dune: 0x966e46, marble: 0xf4ede0, arch: 0xdac8aa, ledge: 0xb09062 },
];

const MADINAH_GROUND_PALETTES = [
  { base: '#d9e3dc', mortar: '#6f8778', accent: '#10b981', dune: 0x4b6356, marble: 0xeaf2ec, arch: 0xc5d6cb, ledge: 0x5c8570 },
  { base: '#e4dfd2', mortar: '#7f7d6e', accent: '#34d399', dune: 0x69705b, marble: 0xf0ece1, arch: 0xd1cbb9, ledge: 0x698f79 },
  { base: '#d2ddd9', mortar: '#5d736e', accent: '#f5c451', dune: 0x3f5b55, marble: 0xe4efeb, arch: 0xb8ccc5, ledge: 0x4e7a6d },
  { base: '#e8e2d3', mortar: '#8f846b', accent: '#059669', dune: 0x76684f, marble: 0xf5f0e6, arch: 0xd9cfb8, ledge: 0x6c8a6e },
];

/**
 * Computes a visually unique Makkah or Madinah atmosphere for every single stage 1..37.
 */
export function getStageAtmosphere(
  stage: number,
  revelation: 'Makkiyah' | 'Madaniyah'
): StageAtmosphere {
  // Alternate gracefully between Makkah & Madinah across the 37 stages
  // while honoring Madaniyah surahs (An-Nasr, Az-Zalzalah, Al-Bayyinah) as Madinah.
  const city: SacredCity =
    revelation === 'Madaniyah'
      ? 'Madinah'
      : stage % 2 === 0
      ? 'Madinah'
      : 'Mekah';

  // Unique time-of-day cycling offset by stage number
  const presetIdx = ((stage - 1) * 2 + (city === 'Madinah' ? 1 : 0)) % TIME_PRESETS.length;
  const preset = TIME_PRESETS[presetIdx];

  const palettes = city === 'Mekah' ? MAKKAH_GROUND_PALETTES : MADINAH_GROUND_PALETTES;
  const pal = palettes[(stage - 1) % palettes.length];

  // Subtle per-stage lantern accent shift so even reused times feel fresh
  const lanternShift = [preset.lanternColor, 0xf5c451, 0x34d399, 0xfde68a, 0xfbbf24];
  const lanternColor = lanternShift[(stage + presetIdx) % lanternShift.length];

  // Final stage 37 uses dramatic golden-crimson Makkah twilight
  if (stage === 37) {
    return {
      city: 'Mekah',
      timeName: 'Senja Agung',
      label: 'Mekah · Senja Agung',
      skyTop: '#160d1c',
      skyMid: '#4f1e2e',
      skyHorizon: '#e07a38',
      fogHex: 0x3b1c24,
      fogDensity: 0.0085,
      hemiSky: 0xffb380,
      hemiGround: 0x2b1714,
      sunColor: 0xffa65c,
      sunIntensity: 2.3,
      groundBase: '#d8c5a8',
      groundMortar: '#6a4835',
      groundAccent: '#f5c451',
      duneColor: 0x543225,
      marbleColor: 0xe6d4bc,
      archColor: 0xb88f65,
      lanternColor: 0xf97316,
      ledgeColor: 0x7d4c32,
      showStars: true,
      showMoon: true,
      sunElevation: 0.22,
      umbrellaOpen: false,
    };
  }

  return {
    city,
    timeName: preset.name,
    label: `${city} · ${preset.name}`,
    skyTop: preset.skyTop,
    skyMid: preset.skyMid,
    skyHorizon: preset.skyHorizon,
    fogHex: preset.fogHex,
    fogDensity: preset.fogDensity,
    hemiSky: preset.hemiSky,
    hemiGround: preset.hemiGround,
    sunColor: preset.sunColor,
    sunIntensity: preset.sunIntensity,
    groundBase: pal.base,
    groundMortar: pal.mortar,
    groundAccent: pal.accent,
    duneColor: pal.dune,
    marbleColor: pal.marble,
    archColor: pal.arch,
    lanternColor,
    ledgeColor: pal.ledge,
    showStars: preset.showStars,
    showMoon: preset.showMoon,
    sunElevation: preset.sunElevation,
    umbrellaOpen: preset.umbrellaOpen,
  };
}

function createSkyBackdropTexture(atmo: StageAtmosphere, stage: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, atmo.skyTop);
  grad.addColorStop(0.55, atmo.skyMid);
  grad.addColorStop(1, atmo.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  // Twinkling starfield on dawn/dusk/night stages
  if (atmo.showStars) {
    for (let i = 0; i < 85; i++) {
      const sx = ((i * 73 + stage * 31) % 508) + 2;
      const sy = ((i * 41 + stage * 17) % 130) + 4;
      const r = (i % 5 === 0 ? 1.8 : 0.9);
      ctx.fillStyle = `rgba(255, 248, 220, ${0.35 + (i % 7) * 0.08})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Subtle warm clouds horizon glow
  ctx.fillStyle = 'rgba(255, 232, 185, 0.08)';
  for (let i = 0; i < 6; i++) {
    const cx = ((i * 110 + stage * 47) % 512);
    const cy = 155 + (i % 3) * 22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrescentFinial(goldMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.09 * scale, 0.8 * scale, 6), goldMat);
  stem.position.y = 0.4 * scale;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.18 * scale, 8, 8), goldMat);
  orb.position.y = 0.92 * scale;
  const hilal = new THREE.Mesh(
    new THREE.TorusGeometry(0.32 * scale, 0.06 * scale, 6, 16, Math.PI * 1.45),
    goldMat
  );
  hilal.position.y = 1.38 * scale;
  hilal.rotation.z = Math.PI * 0.25;
  g.add(stem, orb, hilal);
  return g;
}

function createMinaret(
  marbleMat: THREE.Material,
  goldMat: THREE.Material,
  lanternMat: THREE.Material,
  height: number,
  radius: number
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.5, height * 0.25, radius * 2.5), marbleMat);
  base.position.y = height * 0.125;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius, height * 0.58, 10), marbleMat);
  shaft.position.y = height * 0.52;
  const balc1 = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.15, radius * 1.05, 0.55, 10), goldMat);
  balc1.position.y = height * 0.52;
  const balc2 = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.02, radius * 0.95, 0.48, 10), goldMat);
  balc2.position.y = height * 0.78;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, height * 0.12, 8), lanternMat);
  lamp.position.y = height * 0.86;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.65, height * 0.14, 10), goldMat);
  cap.position.y = height * 0.97;
  const finial = createCrescentFinial(goldMat, radius * 0.9);
  finial.position.y = height * 1.04;
  g.add(base, shaft, balc1, balc2, lamp, cap, finial);
  return g;
}

function createKabahSanctuary(marbleMat: THREE.Material, goldMat: THREE.Material): THREE.Group {
  const g = new THREE.Group();

  // White marble courtyard dais rings (Mataf inspiration)
  const dais1 = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 12.2, 0.6, 28), marbleMat);
  dais1.position.y = 0.3;
  const ringGold = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.12, 6, 36), goldMat);
  ringGold.rotation.x = Math.PI / 2;
  ringGold.position.y = 0.62;

  // Stylized Ka'bah monument (black kiswah stone + gleaming golden hizam band)
  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x151518,
    roughness: 0.72,
    metalness: 0.15,
  });
  const cube = new THREE.Mesh(new THREE.BoxGeometry(7.2, 8.6, 7.2), blackMat);
  cube.position.y = 4.9;
  const band = new THREE.Mesh(new THREE.BoxGeometry(7.36, 0.95, 7.36), goldMat);
  band.position.y = 7.3;
  const lowerTrim = new THREE.Mesh(new THREE.BoxGeometry(7.32, 0.25, 7.32), goldMat);
  lowerTrim.position.y = 1.0;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 0.22), goldMat);
  door.position.set(1.2, 3.3, 3.65);

  g.add(dais1, ringGold, cube, band, lowerTrim, door);
  return g;
}

function createGreenDomeMosque(
  marbleMat: THREE.Material,
  goldMat: THREE.Material,
  lanternMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const greenDomeMat = new THREE.MeshStandardMaterial({
    color: 0x0f7a53,
    roughness: 0.3,
    metalness: 0.38,
    emissive: 0x064e3b,
    emissiveIntensity: 0.28,
  });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(19, 6.8, 9), marbleMat);
  wall.position.y = 3.4;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.65, 9.6), goldMat);
  cornice.position.y = 7.0;

  // Iconic Green Dome of Masjid Nabawi
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(4.3, 4.5, 2.0, 20), marbleMat);
  drum.position.y = 8.1;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(4.25, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    greenDomeMat
  );
  dome.position.y = 8.9;
  const finial = createCrescentFinial(goldMat, 1.35);
  finial.position.y = 13.0;

  // Arched glowing colonnade windows
  for (let x = -7.2; x <= 7.2; x += 2.4) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.9, 0.25), lanternMat);
    win.position.set(x, 3.1, 4.56);
    g.add(win);
  }

  g.add(wall, cornice, drum, dome, finial);
  return g;
}

function createNabawiUmbrella(
  marbleMat: THREE.Material,
  goldMat: THREE.Material,
  open: boolean
): THREE.Group {
  const g = new THREE.Group();
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xf7f2e8,
    roughness: 0.65,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 7.6, 8), marbleMat);
  pole.position.y = 3.8;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.5, 8), goldMat);
  collar.position.y = 6.9;
  g.add(pole, collar);

  if (open) {
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(4.2, 1.5, 4), canopyMat);
    canopy.rotation.x = Math.PI;
    canopy.rotation.y = Math.PI / 4;
    canopy.position.y = 8.1;
    const rim = new THREE.Mesh(new THREE.BoxGeometry(5.85, 0.14, 5.85), goldMat);
    rim.position.y = 7.42;
    g.add(canopy, rim);
  } else {
    const folded = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 3.4, 8), canopyMat);
    folded.position.y = 7.2;
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.8, 8), goldMat);
    tip.position.y = 9.25;
    g.add(folded, tip);
  }
  return g;
}

function createDatePalm(): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x1e6f46,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, 6.2, 7), trunkMat);
  trunk.position.y = 3.1;
  trunk.rotation.z = 0.06;
  g.add(trunk);

  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.2, 4), leafMat);
    frond.position.set(Math.cos(angle) * 1.15 - 0.18, 6.05, Math.sin(angle) * 1.15);
    frond.rotation.z = -Math.PI * 0.36;
    frond.rotation.y = -angle;
    g.add(frond);
  }
  return g;
}

function createIslamicArchColumn(
  marbleMat: THREE.Material,
  goldMat: THREE.Material,
  lanternMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const col = new THREE.Mesh(new THREE.BoxGeometry(0.92, 6.8, 0.92), marbleMat);
  col.position.y = 3.4;
  col.castShadow = true;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.6, 1.25), goldMat);
  plinth.position.y = 0.3;
  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.55, 1.38), goldMat);
  cap.position.y = 6.95;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.2), goldMat);
  arm.position.set(0, 6.1, 0.65);
  const fanous = new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), lanternMat);
  fanous.position.set(0, 5.65, 1.05);
  g.add(col, plinth, cap, arm, fanous);
  return g;
}

/**
 * Builds the entire distinctive 3D Makkah or Madinah background environment for a stage.
 */
export function buildIslamicScenery(
  worldGroup: THREE.Group,
  atmo: StageAtmosphere,
  stage: number,
  worldLength: number
): THREE.Group {
  const group = new THREE.Group();

  const marbleMat = new THREE.MeshStandardMaterial({
    color: atmo.marbleColor,
    roughness: 0.62,
    metalness: 0.14,
  });
  const archMat = new THREE.MeshStandardMaterial({
    color: atmo.archColor,
    roughness: 0.72,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.88,
    roughness: 0.24,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: atmo.lanternColor,
    emissive: atmo.lanternColor,
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });

  // 1) Wide painted gradient sky backdrop wall following far behind the horizon
  const skyTex = createSkyBackdropTexture(atmo, stage);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false });
  const skyWall = new THREE.Mesh(new THREE.PlaneGeometry(420, 120), skyMat);
  skyWall.position.set(worldLength * 0.5, 36, -86);
  group.add(skyWall);

  // Celestial orb: glowing golden Crescent Moon (hilal) or Desert Sun
  const sunX = worldLength * 0.35 + ((stage * 11) % 36);
  const sunY = 16 + atmo.sunElevation * 26;
  if (atmo.showMoon) {
    const moonMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false });
    const moon = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.75, 10, 28, Math.PI * 1.4), moonMat);
    moon.position.set(sunX, sunY, -78);
    moon.rotation.z = Math.PI * 0.28;
    group.add(moon);
  } else {
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 24),
      new THREE.MeshBasicMaterial({ color: atmo.sunColor, fog: false })
    );
    sunDisc.position.set(sunX, sunY, -78);
    group.add(sunDisc);
  }

  // 2) Hijaz mountain / desert dune silhouette backdrop
  const ridgeMat = new THREE.MeshStandardMaterial({
    color: atmo.duneColor,
    roughness: 0.96,
    metalness: 0.0,
  });
  for (let x = -45; x < worldLength + 75; x += 28) {
    const peakH = 11 + ((Math.abs(x * 13 + stage * 7) % 14));
    const ridge = new THREE.Mesh(new THREE.ConeGeometry(18 + (x % 5), peakH, 6), ridgeMat);
    ridge.position.set(x, peakH * 0.38 - 1.5, -56 - ((Math.abs(x) * 3) % 14));
    group.add(ridge);
  }

  // 3) Grand Islamic City Landmarks (Mekah vs Madinah!)
  if (atmo.city === 'Mekah') {
    // Stylized Masjidil Haram Courtyard & Ka'bah Monument centerpiece
    const kabah = createKabahSanctuary(marbleMat, goldMat);
    const kabahX = worldLength * 0.44 + ((stage % 3) - 1) * 8;
    kabah.position.set(kabahX, -0.5, -24);
    group.add(kabah);

    // Tall Makkah Clock Tower landmark silhouette far behind
    const towerX = kabahX + 18;
    const towerBase = new THREE.Mesh(new THREE.BoxGeometry(8.5, 34, 7), archMat);
    towerBase.position.set(towerX, 16, -42);
    const clockFace = new THREE.Mesh(
      new THREE.CircleGeometry(2.7, 20),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: true })
    );
    clockFace.position.set(towerX, 27, -38.3);
    const towerSpire = new THREE.Mesh(new THREE.ConeGeometry(3.2, 11, 8), goldMat);
    towerSpire.position.set(towerX, 38.5, -42);
    const towerHilal = createCrescentFinial(goldMat, 2.0);
    towerHilal.position.set(towerX, 44, -42);
    group.add(towerBase, clockFace, towerSpire, towerHilal);

    // Masjidil Haram arched colonnade wall behind causeway
    for (let x = -12; x < worldLength + 24; x += 14) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.5, 2.2), archMat);
      pillar.position.set(x, 4.75, -13.5);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6.3, 0.55, 8, 18, Math.PI), marbleMat);
      arch.position.set(x + 7, 6.2, -13.5);
      const topCornice = new THREE.Mesh(new THREE.BoxGeometry(14.4, 0.7, 2.5), goldMat);
      topCornice.position.set(x + 7, 12.8, -13.5);
      group.add(pillar, arch, topCornice);
    }

    // Twin Makkah Minarets framing the sanctuary
    const minPositions = [kabahX - 18, kabahX + 12, worldLength - 4];
    minPositions.forEach((mx, i) => {
      const minaret = createMinaret(marbleMat, goldMat, lanternMat, 22 + (i % 2) * 5, 1.35);
      minaret.position.set(mx, -0.5, -21 - (i % 2) * 4);
      group.add(minaret);
    });
  } else {
    // Madinah: Iconic Masjid Nabawi Green Dome & Courtyard Umbrellas!
    const nabawi = createGreenDomeMosque(marbleMat, goldMat, lanternMat);
    const centerX = worldLength * 0.45 + ((stage % 3) - 1) * 7;
    nabawi.position.set(centerX, -0.5, -26);
    group.add(nabawi);

    // Giant iconic shading umbrellas lining the courtyard
    for (let x = -6; x < worldLength + 20; x += 14) {
      const umb = createNabawiUmbrella(marbleMat, goldMat, atmo.umbrellaOpen);
      umb.position.set(x, -0.4, -12.5);
      group.add(umb);
    }

    // Serene oasis date palm trees framing both sides
    for (let x = -2; x < worldLength + 18; x += 16) {
      const palm = createDatePalm();
      palm.position.set(x + 6, -0.5, -16 - (Math.abs(x) % 5));
      group.add(palm);
    }

    // Slender white-and-gold Nabawi Minarets
    const minPositions = [centerX - 16, centerX + 16, 4, worldLength - 2];
    minPositions.forEach((mx, i) => {
      const minaret = createMinaret(marbleMat, goldMat, lanternMat, 24 + (i % 2) * 4, 1.1);
      minaret.position.set(mx, -0.5, -22 - (i % 2) * 3);
      group.add(minaret);
    });
  }

  // 4) Foreground-back marble pillars with glowing fanous lanterns
  for (let x = 2; x < worldLength + 12; x += 12) {
    const colBack = createIslamicArchColumn(marbleMat, goldMat, lanternMat);
    colBack.position.set(x, 0, -5.8);
    group.add(colBack);
  }

  worldGroup.add(group);
  return group;
}
