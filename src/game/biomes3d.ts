import * as THREE from 'three';
import type { EnvBiome } from '../types/game';
import type { PBRTextureSet } from './pbrTextures';

export interface BiomeConfig {
  id: EnvBiome;
  labelId: string;
  cityTag: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogHex: number;
  fogDensity: number;
  hemiSky: number;
  hemiGround: number;
  sunColor: number;
  sunIntensity: number;
  fillColor: number;
  fillIntensity: number;
  sunElevation: number;
  showStars: boolean;
  showMoon: boolean;
  groundTint: number;
  ledgeTint: number;
  bridgeTint: number;
  farGroundColor: number;
  accentHex: number;
  particleColor: number;
  particleSize: number;
  particleDriftY: number; // positive = rise, negative = fall
  particleDriftX: number;
  dustFootColor: number;
  isSlipperyIce: boolean;
  hasWaterPlane: boolean;
  waterColor: number;
  useLavaInGaps: boolean;
}

export interface BuiltBiomeResult {
  group: THREE.Group;
  animatedWater: THREE.Mesh | null;
  weatherPoints: THREE.Points | null;
  skyBackdrop: THREE.Mesh;
}

/**
 * Rotates & thematically maps all 37 Juz 30 stages across the 6 distinct 3D biomes.
 * Ensures players experience every biome early and repeatedly with subtle time-of-day shifts.
 */
export function getEnvBiomeForStage(stage: number): EnvBiome {
  // Thematic highlights first, rotating cleanly through all 6 biomes across 1..37:
  // 1 An-Nas (Desert dusk), 2 Al-Falaq (River dawn), 3 Al-Ikhlas (Lake), 4 Al-Lahab (Canyon w/ lava),
  // 5 An-Nasr (Forest), 6 Al-Kafirun (Ice), then continues cycling with thematic overrides.
  if (stage === 4 || stage === 11 || stage === 37) return 'canyon';
  if (stage === 7 || stage === 17) return 'river';
  if (stage === 19 || stage === 20 || stage === 21) return 'forest';
  if (stage === 29 || stage === 30) return 'ice';
  const order: EnvBiome[] = ['desert', 'river', 'lake', 'canyon', 'forest', 'ice'];
  return order[(stage - 1) % order.length];
}

export function getBiomeConfig(
  stage: number,
  revelation: 'Makkiyah' | 'Madaniyah'
): BiomeConfig {
  const id = getEnvBiomeForStage(stage);
  const nightShift = stage % 5 === 0 || stage === 29;
  const cityTag = revelation === 'Madaniyah' || stage % 2 === 0 ? 'Madinah' : 'Mekah';

  switch (id) {
    case 'desert':
      return {
        id,
        labelId: `${cityTag} · Padang Pasir`,
        cityTag,
        skyTop: nightShift ? '#101d3b' : '#1e4b7a',
        skyMid: nightShift ? '#3d3354' : '#c98e5b',
        skyHorizon: nightShift ? '#d68245' : '#f5d7a3',
        fogHex: nightShift ? 0x4b3536 : 0xcfa97b,
        fogDensity: 0.0082,
        hemiSky: nightShift ? 0xffc699 : 0xfff2d2,
        hemiGround: 0x6b4b2a,
        sunColor: nightShift ? 0xffa863 : 0xffe4b3,
        sunIntensity: nightShift ? 2.1 : 2.55,
        fillColor: 0x7aa9d6,
        fillIntensity: 0.55,
        sunElevation: nightShift ? 0.2 : 0.62,
        showStars: nightShift,
        showMoon: nightShift,
        groundTint: 0xe6d4b3,
        ledgeTint: 0xb89668,
        bridgeTint: 0x8f663a,
        farGroundColor: 0xc99c68,
        accentHex: 0xf5c451,
        particleColor: 0xf6d39b,
        particleSize: 0.22,
        particleDriftY: -0.25,
        particleDriftX: -2.2,
        dustFootColor: 0xe6c18a,
        isSlipperyIce: false,
        hasWaterPlane: false,
        waterColor: 0x1b6fa3,
        useLavaInGaps: stage >= 6 && stage % 2 === 0,
      };

    case 'river':
      return {
        id,
        labelId: 'Aliran Sungai',
        cityTag,
        skyTop: '#164c7d',
        skyMid: '#5293c4',
        skyHorizon: '#d7eef0',
        fogHex: 0x8ab8c7,
        fogDensity: 0.0074,
        hemiSky: 0xeaf8ff,
        hemiGround: 0x3b593c,
        sunColor: 0xfff6dd,
        sunIntensity: 2.35,
        fillColor: 0x8ed1e8,
        fillIntensity: 0.65,
        sunElevation: 0.72,
        showStars: false,
        showMoon: false,
        groundTint: 0x6a9958,
        ledgeTint: 0x7a7d76,
        bridgeTint: 0x8c5a32,
        farGroundColor: 0x3c6943,
        accentHex: 0x38bdf8,
        particleColor: 0xdcf5ff,
        particleSize: 0.24,
        particleDriftY: 0.35,
        particleDriftX: 0.8,
        dustFootColor: 0x8ab37a,
        isSlipperyIce: false,
        hasWaterPlane: true,
        waterColor: 0x1b83ad,
        useLavaInGaps: false,
      };

    case 'lake':
      return {
        id,
        labelId: 'Tepi Danau',
        cityTag,
        skyTop: nightShift ? '#0c2340' : '#1b476e',
        skyMid: nightShift ? '#27597a' : '#6b9ab8',
        skyHorizon: nightShift ? '#5da9c4' : '#f4dfd0',
        fogHex: nightShift ? 0x264e66 : 0x99b8c7,
        fogDensity: 0.0072,
        hemiSky: nightShift ? 0xa3d8f0 : 0xffeedc,
        hemiGround: 0x2f4d5e,
        sunColor: nightShift ? 0xd0efff : 0xffe6c2,
        sunIntensity: nightShift ? 1.9 : 2.3,
        fillColor: 0x60b4d8,
        fillIntensity: 0.68,
        sunElevation: 0.42,
        showStars: nightShift,
        showMoon: nightShift,
        groundTint: 0x9c7248,
        ledgeTint: 0x8a9194,
        bridgeTint: 0x7d512d,
        farGroundColor: 0x245670,
        accentHex: 0x7dd3fc,
        particleColor: 0xbae6fd,
        particleSize: 0.2,
        particleDriftY: 0.22,
        particleDriftX: 0.4,
        dustFootColor: 0xb8d4e0,
        isSlipperyIce: false,
        hasWaterPlane: true,
        waterColor: 0x14658c,
        useLavaInGaps: false,
      };

    case 'canyon':
      return {
        id,
        labelId: stage === 37 ? 'Mekah · Ngarai Naga' : 'Ngarai Bebatuan',
        cityTag,
        skyTop: stage === 37 ? '#180912' : '#2e1d29',
        skyMid: stage === 37 ? '#5c1f24' : '#804132',
        skyHorizon: stage === 37 ? '#e8732e' : '#e08e4a',
        fogHex: stage === 37 ? 0x421c1d : 0x5c372a,
        fogDensity: 0.0085,
        hemiSky: 0xffba85,
        hemiGround: 0x3b1f18,
        sunColor: 0xff9f59,
        sunIntensity: 2.35,
        fillColor: 0x9c5a44,
        fillIntensity: 0.55,
        sunElevation: 0.26,
        showStars: stage === 37 || nightShift,
        showMoon: stage === 37 || nightShift,
        groundTint: 0x8c6d5a,
        ledgeTint: 0x705344,
        bridgeTint: 0x5c4236,
        farGroundColor: 0x4d3024,
        accentHex: 0xf97316,
        particleColor: 0xff9d5c,
        particleSize: 0.2,
        particleDriftY: 1.2,
        particleDriftX: 0.5,
        dustFootColor: 0xb8805a,
        isSlipperyIce: false,
        hasWaterPlane: false,
        waterColor: 0x331105,
        useLavaInGaps: true,
      };

    case 'forest':
      return {
        id,
        labelId: 'Hutan Lebat',
        cityTag,
        skyTop: '#163829',
        skyMid: '#376e4e',
        skyHorizon: '#c5e0a8',
        fogHex: 0x3d6346,
        fogDensity: 0.0094,
        hemiSky: 0xd9f5b8,
        hemiGround: 0x26381e,
        sunColor: 0xfff0b3,
        sunIntensity: 2.25,
        fillColor: 0x62a86f,
        fillIntensity: 0.6,
        sunElevation: 0.55,
        showStars: false,
        showMoon: false,
        groundTint: 0x4c783e,
        ledgeTint: 0x695035,
        bridgeTint: 0x6b4528,
        farGroundColor: 0x274728,
        accentHex: 0x86efac,
        particleColor: 0xd4e157,
        particleSize: 0.26,
        particleDriftY: -0.9,
        particleDriftX: -0.8,
        dustFootColor: 0x7ba358,
        isSlipperyIce: false,
        hasWaterPlane: false,
        waterColor: 0x1b6fa3,
        useLavaInGaps: false,
      };

    case 'ice':
      return {
        id,
        labelId: 'Es Beku',
        cityTag,
        skyTop: '#0d2642',
        skyMid: '#2a5f8a',
        skyHorizon: '#c7ecff',
        fogHex: 0x7db3cf,
        fogDensity: 0.0085,
        hemiSky: 0xe6f7ff,
        hemiGround: 0x38617a,
        sunColor: 0xdcf4ff,
        sunIntensity: 2.45,
        fillColor: 0x7dd3fc,
        fillIntensity: 0.72,
        sunElevation: 0.52,
        showStars: nightShift,
        showMoon: nightShift,
        groundTint: 0xc2e9fc,
        ledgeTint: 0x8fd2f0,
        bridgeTint: 0x6cb8db,
        farGroundColor: 0x689ebb,
        accentHex: 0x38bdf8,
        particleColor: 0xffffff,
        particleSize: 0.24,
        particleDriftY: -1.9,
        particleDriftX: -0.9,
        dustFootColor: 0xe0f6ff,
        isSlipperyIce: true,
        hasWaterPlane: true,
        waterColor: 0x1d4e70,
        useLavaInGaps: false,
      };
  }
}

function createSkyBackdropTexture(cfg: BiomeConfig, stage: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, cfg.skyTop);
  grad.addColorStop(0.55, cfg.skyMid);
  grad.addColorStop(1, cfg.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  if (cfg.showStars) {
    for (let i = 0; i < 110; i++) {
      const sx = ((i * 73 + stage * 31) % 508) + 2;
      const sy = ((i * 41 + stage * 17) % 135) + 4;
      const r = i % 5 === 0 ? 1.8 : 0.9;
      ctx.fillStyle = `rgba(255, 248, 224, ${0.4 + (i % 6) * 0.09})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft horizon cloud bands
  ctx.fillStyle = cfg.id === 'ice' ? 'rgba(230,248,255,0.16)' : 'rgba(255,235,205,0.11)';
  for (let i = 0; i < 8; i++) {
    const cx = (i * 88 + stage * 37) % 512;
    const cy = 135 + (i % 3) * 24;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 74, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dappled forest sun rays painted onto upper sky for lush forest atmosphere
  if (cfg.id === 'forest') {
    ctx.fillStyle = 'rgba(255, 245, 190, 0.12)';
    for (let i = 0; i < 5; i++) {
      const rx = 60 + i * 100;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 36, 0);
      ctx.lineTo(rx - 30, 256);
      ctx.lineTo(rx - 80, 256);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMinaretSilhouette(
  stoneMat: THREE.Material,
  goldMat: THREE.Material,
  lanternMat: THREE.Material,
  height: number
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, height * 0.28, 3.2), stoneMat);
  base.position.y = height * 0.14;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.35, height * 0.56, 10), stoneMat);
  shaft.position.y = height * 0.54;
  const balc = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.3, 0.55, 10), goldMat);
  balc.position.y = height * 0.62;
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.8, 8), lanternMat);
  lamp.position.y = height * 0.85;
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.2, 8), goldMat);
  cone.position.y = height * 0.99;
  g.add(base, shaft, balc, lamp, cone);
  return g;
}

function createDatePalm(trunkMat: THREE.Material, leafMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.44, 6.2, 7), trunkMat);
  trunk.position.y = 3.1;
  trunk.rotation.z = 0.08;
  g.add(trunk);
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 3.3, 4), leafMat);
    frond.position.set(Math.cos(angle) * 1.2 - 0.22, 6.0, Math.sin(angle) * 1.2);
    frond.rotation.z = -Math.PI * 0.37;
    frond.rotation.y = -angle;
    g.add(frond);
  }
  g.scale.setScalar(scale);
  return g;
}

function createLushTree(trunkMat: THREE.Material, leafDarkMat: THREE.Material, leafLightMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.58, 5.4, 8), trunkMat);
  trunk.position.y = 2.7;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.4, 1), leafDarkMat);
  c1.position.set(0, 6.2, 0);
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.75, 1), leafLightMat);
  c2.position.set(1.2, 7.2, 0.4);
  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.65, 1), leafLightMat);
  c3.position.set(-1.1, 6.8, -0.5);
  g.add(c1, c2, c3);
  g.scale.setScalar(scale);
  return g;
}

function createIceCrystalSpire(iceMat: THREE.Material, coreMat: THREE.Material, height: number): THREE.Group {
  const g = new THREE.Group();
  const main = new THREE.Mesh(new THREE.ConeGeometry(2.2, height, 6), iceMat);
  main.position.y = height * 0.48;
  const sideL = new THREE.Mesh(new THREE.ConeGeometry(1.1, height * 0.58, 5), coreMat);
  sideL.position.set(-1.5, height * 0.25, 0.5);
  sideL.rotation.z = 0.28;
  const sideR = new THREE.Mesh(new THREE.ConeGeometry(1.25, height * 0.65, 5), coreMat);
  sideR.position.set(1.6, height * 0.28, -0.4);
  sideR.rotation.z = -0.25;
  g.add(main, sideL, sideR);
  return g;
}

/**
 * Builds the rich, full-depth 3D scenery for one of the 6 biomes across the entire stage length.
 */
export function buildBiomeScenery(
  worldGroup: THREE.Group,
  cfg: BiomeConfig,
  stage: number,
  worldLength: number,
  pbr: Record<'sandstone' | 'stone' | 'wood' | 'ice' | 'grass' | 'water' | 'lava', PBRTextureSet>
): BuiltBiomeResult {
  const group = new THREE.Group();

  // 1) Painted gradient sky backdrop wall
  const skyTex = createSkyBackdropTexture(cfg, stage);
  const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false });
  const skyBackdrop = new THREE.Mesh(new THREE.PlaneGeometry(worldLength + 260, 145), skyMat);
  skyBackdrop.position.set(worldLength * 0.5, 42, -96);
  group.add(skyBackdrop);

  // Celestial orb (glowing crescent moon or sun disc)
  const orbX = worldLength * 0.4 + ((stage * 13) % 40);
  const orbY = 18 + cfg.sunElevation * 28;
  if (cfg.showMoon) {
    const moon = new THREE.Mesh(
      new THREE.TorusGeometry(3.6, 0.82, 10, 28, Math.PI * 1.4),
      new THREE.MeshBasicMaterial({ color: 0xfef3c7, fog: false })
    );
    moon.position.set(orbX, orbY, -88);
    moon.rotation.z = Math.PI * 0.28;
    group.add(moon);
  } else {
    const sunDisc = new THREE.Mesh(
      new THREE.CircleGeometry(4.8, 24),
      new THREE.MeshBasicMaterial({ color: cfg.sunColor, fog: false })
    );
    sunDisc.position.set(orbX, orbY, -88);
    group.add(sunDisc);
  }

  // 2) Extended distant horizon floor/basin
  const farMat = new THREE.MeshStandardMaterial({
    color: cfg.farGroundColor,
    roughness: 0.94,
    metalness: 0.04,
  });
  const farPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(worldLength + 260, 220, 36, 10),
    farMat
  );
  farPlane.rotation.x = -Math.PI / 2;
  farPlane.position.set(worldLength * 0.5, -5.8, -28);
  const posAttr = farPlane.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    if (Math.abs(vy + 28) > 16) {
      const wave = Math.sin(vx * 0.04) * 4.2 + Math.cos(vy * 0.065 + vx * 0.025) * 3.0;
      posAttr.setZ(i, Math.max(-0.5, wave + (Math.abs(vy + 28) - 16) * 0.14));
    }
  }
  farPlane.geometry.computeVertexNormals();
  group.add(farPlane);

  // 3) Animated reflective water plane for River & Lake & Frozen Lake edge
  let animatedWater: THREE.Mesh | null = null;
  if (cfg.hasWaterPlane) {
    const waterMap = pbr.water.map.clone();
    waterMap.needsUpdate = true;
    waterMap.repeat.set((worldLength + 120) / 14, 10);
    const waterNormal = pbr.water.normalMap.clone();
    waterNormal.needsUpdate = true;
    waterNormal.repeat.set((worldLength + 120) / 14, 10);

    const waterMat = new THREE.MeshPhysicalMaterial({
      color: cfg.waterColor,
      map: waterMap,
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: cfg.id === 'ice' ? 0.14 : 0.1,
      metalness: 0.25,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.9,
    });
    animatedWater = new THREE.Mesh(
      new THREE.PlaneGeometry(worldLength + 200, 120),
      waterMat
    );
    animatedWater.rotation.x = -Math.PI / 2;
    animatedWater.position.set(worldLength * 0.5, -2.15, -22);
    group.add(animatedWater);
  }

  // Shared biome materials
  const stoneMat = new THREE.MeshStandardMaterial({
    map: pbr.stone.map,
    normalMap: pbr.stone.normalMap,
    roughnessMap: pbr.stone.roughnessMap,
    color: cfg.id === 'canyon' ? 0x9c6248 : 0x7c766e,
    roughness: 0.88,
    metalness: 0.06,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    map: pbr.sandstone.map,
    normalMap: pbr.sandstone.normalMap,
    color: 0xe6cda6,
    roughness: 0.82,
    metalness: 0.05,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a441,
    metalness: 0.88,
    roughness: 0.24,
  });
  const trunkMat = new THREE.MeshStandardMaterial({
    map: pbr.wood.map,
    color: 0x6b4528,
    roughness: 0.9,
  });
  const leafDarkMat = new THREE.MeshStandardMaterial({
    color: cfg.id === 'forest' ? 0x1e5c31 : 0x266e43,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });
  const leafLightMat = new THREE.MeshStandardMaterial({
    color: cfg.id === 'forest' ? 0x3b8f46 : 0x34824f,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: cfg.accentHex,
    emissive: cfg.accentHex,
    emissiveIntensity: 1.8,
  });

  // 4) Biome-specific 3D Background Architecture & Nature
  if (cfg.id === 'desert') {
    // Rolling golden sand dunes
    for (let x = -30; x < worldLength + 50; x += 24) {
      const h = 10 + (Math.abs(x * 7 + stage * 5) % 11);
      const dune = new THREE.Mesh(new THREE.ConeGeometry(22, h, 8), sandMat);
      dune.scale.set(1.5, 0.7, 0.9);
      dune.position.set(x, h * 0.22 - 4, -52 - ((Math.abs(x) * 3) % 18));
      group.add(dune);
    }
    // Sacred Islamic arches & distant minarets honoring Juz 30 heritage
    const centerX = worldLength * 0.45;
    for (const mx of [18, centerX - 18, centerX + 20, worldLength - 12]) {
      const min = createMinaretSilhouette(sandMat, goldMat, lanternMat, 22 + ((mx * 3) % 6));
      min.position.set(mx, -2, -26 - (mx % 5));
      group.add(min);
    }
    for (let x = 0; x < worldLength + 18; x += 18) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 1.4), sandMat);
      col.position.set(x, 4.1, -9.8);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 2.0), goldMat);
      cap.position.set(x, 8.3, -9.8);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.52, 7, 16, Math.PI), sandMat);
      arch.position.set(x + 9, 6.2, -9.8);
      group.add(col, cap, arch);
      if (x % 36 === 0) {
        const palm = createDatePalm(trunkMat, leafDarkMat, 1.15);
        palm.position.set(x + 8, -2, -16);
        group.add(palm);
      }
    }
  } else if (cfg.id === 'river') {
    // Lush misty hills & willow/cypress trees flanking a sparkling river
    const bankMat = new THREE.MeshStandardMaterial({
      map: pbr.grass.map,
      normalMap: pbr.grass.normalMap,
      color: 0x4c8248,
      roughness: 0.88,
    });
    for (let x = -25; x < worldLength + 45; x += 26) {
      const h = 11 + (Math.abs(x * 11 + stage * 3) % 10);
      const hill = new THREE.Mesh(new THREE.ConeGeometry(24, h, 8), bankMat);
      hill.position.set(x, h * 0.25 - 4.5, -50 - (Math.abs(x) % 14));
      group.add(hill);
    }
    for (let x = -4; x < worldLength + 20; x += 14) {
      const tree = createLushTree(trunkMat, leafDarkMat, leafLightMat, 0.9 + ((x * 7) % 4) * 0.12);
      tree.position.set(x, -2.1, -13 - (Math.abs(x) % 8));
      group.add(tree);
      // Rounded river boulders along water bank
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + (x % 3) * 0.4, 1), stoneMat);
      rock.scale.set(1.4, 0.72, 1.0);
      rock.position.set(x + 5, -1.9, -6.5 - (x % 3));
      group.add(rock);
    }
    // Bridge support piers into river
    for (let x = 6; x < worldLength + 12; x += 16) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 6.5, 8), trunkMat);
      pier.position.set(x, -3.2, -4.6);
      const postLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lanternMat);
      postLamp.position.set(x, 2.2, -4.6);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), trunkMat);
      post.position.set(x, 1.1, -4.6);
      group.add(pier, post, postLamp);
    }
  } else if (cfg.id === 'lake') {
    // Distant misty mountains + wooden pier lanterns + shoreline reeds
    for (let x = -35; x < worldLength + 50; x += 30) {
      const h = 16 + (Math.abs(x * 13 + stage * 7) % 14);
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(24, h, 7), stoneMat);
      mtn.position.set(x, h * 0.34 - 4.5, -58 - (Math.abs(x) % 16));
      group.add(mtn);
    }
    for (let x = 2; x < worldLength + 18; x += 15) {
      const dockPile = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 6.0, 8), trunkMat);
      dockPile.position.set(x, -1.6, -4.9);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lanternMat);
      lantern.position.set(x, 1.75, -4.9);
      group.add(dockPile, lantern);
      // Small rocky islets out on the shimmering lake
      if (x % 30 === 2) {
        const isle = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, 2.2, 9), stoneMat);
        isle.position.set(x + 8, -2.0, -20 - (x % 9));
        const palm = createDatePalm(trunkMat, leafDarkMat, 0.92);
        palm.position.set(x + 8, -1.0, -20 - (x % 9));
        group.add(isle, palm);
      }
    }
  } else if (cfg.id === 'canyon') {
    // Towering stratified rock spires & natural stone archways framing the chasm
    for (let x = -28; x < worldLength + 46; x += 20) {
      const h = 20 + (Math.abs(x * 17 + stage * 9) % 18);
      const cliff = new THREE.Mesh(new THREE.BoxGeometry(11 + (x % 5), h, 9), stoneMat);
      cliff.position.set(x, h * 0.36 - 5, -24 - (Math.abs(x) % 14));
      const spire = new THREE.Mesh(new THREE.ConeGeometry(6.2, h * 0.5, 6), stoneMat);
      spire.position.set(x + 4, h * 0.65, -24 - (Math.abs(x) % 14));
      group.add(cliff, spire);
    }
    // Natural carved stone bridge arches spanning behind the player path
    for (let x = 14; x < worldLength + 12; x += 28) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(11, 1.65, 8, 18, Math.PI), stoneMat);
      arch.position.set(x, 4.5, -13);
      group.add(arch);
    }
    if (stage === 37) {
      // Dramatic twin citadel minarets for the Raja Naga Cyborg finale
      for (const mx of [worldLength * 0.5, worldLength - 10]) {
        const min = createMinaretSilhouette(stoneMat, goldMat, lanternMat, 28);
        min.position.set(mx, -2, -28);
        group.add(min);
      }
    }
  } else if (cfg.id === 'forest') {
    // Dense layered canopy trunks & hanging vines creating a sunlit jungle corridor
    const vineMat = new THREE.MeshStandardMaterial({
      color: 0x2f7d3a,
      roughness: 0.85,
    });
    for (let x = -12; x < worldLength + 26; x += 11) {
      const scale = 1.05 + (Math.abs(x * 5 + stage) % 5) * 0.14;
      const tree = createLushTree(trunkMat, leafDarkMat, leafLightMat, scale);
      tree.position.set(x, -2.0, -10.5 - (Math.abs(x) % 9));
      group.add(tree);

      // Far dense forest silhouette layer
      if (x % 22 === 0) {
        const backTree = createLushTree(trunkMat, leafDarkMat, leafDarkMat, scale * 1.55);
        backTree.position.set(x + 5, -2.5, -26 - (Math.abs(x) % 12));
        group.add(backTree);
      }
      // Hanging canopy vines in background
      if (x % 22 === 11) {
        const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.5, 5), vineMat);
        vine.position.set(x, 7.2, -6.5);
        group.add(vine);
      }
    }
  } else if (cfg.id === 'ice') {
    // Gleaming crystal ice spires & snow-capped peaks
    const iceMat = new THREE.MeshPhysicalMaterial({
      map: pbr.ice.map,
      normalMap: pbr.ice.normalMap,
      roughnessMap: pbr.ice.roughnessMap,
      color: 0xaee3fc,
      roughness: 0.16,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const iceGlowMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.2,
    });
    for (let x = -28; x < worldLength + 50; x += 22) {
      const h = 15 + (Math.abs(x * 11 + stage * 7) % 15);
      const spire = createIceCrystalSpire(iceMat, iceGlowMat, h);
      spire.position.set(x, -3.5, -20 - (Math.abs(x) % 24));
      group.add(spire);
    }
    for (let x = -4; x < worldLength + 18; x += 18) {
      const lanternPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 5.2, 6), iceMat);
      lanternPillar.position.set(x, 2.6, -6.2);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), lanternMat);
      crystal.position.set(x, 5.6, -6.2);
      group.add(lanternPillar, crystal);
    }
  }

  // 5) Biome Weather Particles (snow, leaves, sandstorm, embers, mist)
  const pCount = 190;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = -10 + Math.random() * (worldLength + 30);
    pPos[i * 3 + 1] = Math.random() * 14 - 0.5;
    pPos[i * 3 + 2] = -6 + Math.random() * 11;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: cfg.particleColor,
    size: cfg.particleSize,
    transparent: true,
    opacity: cfg.id === 'ice' ? 0.85 : 0.65,
    depthWrite: false,
  });
  const weatherPoints = new THREE.Points(pGeo, pMat);
  group.add(weatherPoints);

  worldGroup.add(group);
  return { group, animatedWater, weatherPoints, skyBackdrop };
}
