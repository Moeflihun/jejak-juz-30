import * as THREE from 'three';
import type { EnvBiome } from '../types/game';
import { GRAPHICS_PRESETS, type GraphicsPreset } from '../utils/graphicsQuality';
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
  const goldenHour = stage % 5 === 0 || stage === 29;
  const cityTag = revelation === 'Madaniyah' || stage % 2 === 0 ? 'Madinah' : 'Mekah';

  switch (id) {
    case 'desert':
      return {
        id,
        labelId: `${cityTag} · Padang Pasir`,
        cityTag,
        skyTop: goldenHour ? '#2563eb' : '#0284c7',
        skyMid: goldenHour ? '#f59e0b' : '#60a5fa',
        skyHorizon: goldenHour ? '#fef08a' : '#fef3c7',
        fogHex: goldenHour ? 0xf7d89c : 0xefdcb3,
        fogDensity: 0.0046,
        hemiSky: goldenHour ? 0xfff3c4 : 0xfffbeb,
        hemiGround: 0x8f6b3e,
        sunColor: goldenHour ? 0xffd166 : 0xfff2b2,
        sunIntensity: goldenHour ? 2.55 : 2.8,
        fillColor: 0x93c5fd,
        fillIntensity: 0.85,
        sunElevation: goldenHour ? 0.36 : 0.68,
        showStars: false,
        showMoon: false,
        groundTint: 0xf4e3be,
        ledgeTint: 0xd9b37c,
        bridgeTint: 0xb07c45,
        farGroundColor: 0xdfba7f,
        accentHex: 0xfacc15,
        particleColor: 0xfde68a,
        particleSize: 0.24,
        particleDriftY: 0.15,
        particleDriftX: -1.5,
        dustFootColor: 0xf5d9a4,
        isSlipperyIce: false,
        hasWaterPlane: false,
        waterColor: 0x0ea5e9,
        useLavaInGaps: stage >= 10 && stage % 2 === 0,
      };

    case 'river':
      return {
        id,
        labelId: 'Aliran Sungai',
        cityTag,
        skyTop: '#0284c7',
        skyMid: '#38bdf8',
        skyHorizon: '#e0f7fa',
        fogHex: 0xb9e6f5,
        fogDensity: 0.0044,
        hemiSky: 0xf0fcff,
        hemiGround: 0x4d7c4f,
        sunColor: 0xfff9db,
        sunIntensity: 2.7,
        fillColor: 0x7dd3fc,
        fillIntensity: 0.88,
        sunElevation: 0.74,
        showStars: false,
        showMoon: false,
        groundTint: 0x78b863,
        ledgeTint: 0x94a3b8,
        bridgeTint: 0xa66d3f,
        farGroundColor: 0x529457,
        accentHex: 0x38bdf8,
        particleColor: 0xe0f2fe,
        particleSize: 0.24,
        particleDriftY: 0.42,
        particleDriftX: 0.7,
        dustFootColor: 0xa7d996,
        isSlipperyIce: false,
        hasWaterPlane: true,
        waterColor: 0x0ea5e9,
        useLavaInGaps: false,
      };

    case 'lake':
      return {
        id,
        labelId: 'Tepi Danau',
        cityTag,
        skyTop: goldenHour ? '#1d4ed8' : '#0369a1',
        skyMid: goldenHour ? '#60a5fa' : '#38bdf8',
        skyHorizon: goldenHour ? '#fde68a' : '#ffedd5',
        fogHex: goldenHour ? 0xcde4fa : 0xbfe0f5,
        fogDensity: 0.0044,
        hemiSky: goldenHour ? 0xfff6db : 0xf0f9ff,
        hemiGround: 0x447082,
        sunColor: goldenHour ? 0xffe08a : 0xfff0c7,
        sunIntensity: goldenHour ? 2.5 : 2.65,
        fillColor: 0x7dd3fc,
        fillIntensity: 0.9,
        sunElevation: goldenHour ? 0.42 : 0.56,
        showStars: false,
        showMoon: false,
        groundTint: 0xb99062,
        ledgeTint: 0xa5b4be,
        bridgeTint: 0x9c6a3c,
        farGroundColor: 0x3e88a6,
        accentHex: 0x7dd3fc,
        particleColor: 0xe0f2fe,
        particleSize: 0.22,
        particleDriftY: 0.28,
        particleDriftX: 0.4,
        dustFootColor: 0xcbe6f2,
        isSlipperyIce: false,
        hasWaterPlane: true,
        waterColor: 0x0284c7,
        useLavaInGaps: false,
      };

    case 'canyon':
      return {
        id,
        labelId: stage === 37 ? 'Mekah · Ngarai Naga' : 'Ngarai Bebatuan',
        cityTag,
        skyTop: stage === 37 ? '#7c2d12' : '#0e7490',
        skyMid: stage === 37 ? '#ea580c' : '#fb923c',
        skyHorizon: stage === 37 ? '#fde68a' : '#fef08a',
        fogHex: stage === 37 ? 0xd9915d : 0xdba47c,
        fogDensity: 0.0048,
        hemiSky: 0xffe7b8,
        hemiGround: 0x7c4a35,
        sunColor: 0xffcf70,
        sunIntensity: 2.65,
        fillColor: 0xfdba74,
        fillIntensity: 0.82,
        sunElevation: 0.42,
        showStars: false,
        showMoon: false,
        groundTint: 0xc49576,
        ledgeTint: 0xa8765c,
        bridgeTint: 0x8d5c46,
        farGroundColor: 0x9e674d,
        accentHex: 0xfb923c,
        particleColor: 0xfde047,
        particleSize: 0.22,
        particleDriftY: 0.9,
        particleDriftX: 0.5,
        dustFootColor: 0xe8b48c,
        isSlipperyIce: false,
        hasWaterPlane: false,
        waterColor: 0x7c2d12,
        useLavaInGaps: true,
      };

    case 'forest':
      return {
        id,
        labelId: 'Hutan Lebat',
        cityTag,
        skyTop: '#15803d',
        skyMid: '#4ade80',
        skyHorizon: '#fef9c3',
        fogHex: 0x9be0a8,
        fogDensity: 0.0048,
        hemiSky: 0xf0fdf4,
        hemiGround: 0x456b34,
        sunColor: 0xfff3a3,
        sunIntensity: 2.6,
        fillColor: 0x86efac,
        fillIntensity: 0.85,
        sunElevation: 0.62,
        showStars: false,
        showMoon: false,
        groundTint: 0x6ca853,
        ledgeTint: 0x96724c,
        bridgeTint: 0x96633b,
        farGroundColor: 0x4d8a49,
        accentHex: 0x4ade80,
        particleColor: 0xfef08a,
        particleSize: 0.26,
        particleDriftY: -0.65,
        particleDriftX: -0.6,
        dustFootColor: 0xa3d47d,
        isSlipperyIce: false,
        hasWaterPlane: false,
        waterColor: 0x0ea5e9,
        useLavaInGaps: false,
      };

    case 'ice':
      return {
        id,
        labelId: 'Es Beku',
        cityTag,
        skyTop: '#0284c7',
        skyMid: '#7dd3fc',
        skyHorizon: '#f0f9ff',
        fogHex: 0xc4ecff,
        fogDensity: 0.0045,
        hemiSky: 0xf8fafc,
        hemiGround: 0x5c8ead,
        sunColor: 0xf0f9ff,
        sunIntensity: 2.75,
        fillColor: 0xbae6fd,
        fillIntensity: 0.92,
        sunElevation: 0.58,
        showStars: false,
        showMoon: false,
        groundTint: 0xd8f3ff,
        ledgeTint: 0xa8e0fa,
        bridgeTint: 0x7cc8ed,
        farGroundColor: 0x8bc2e0,
        accentHex: 0x38bdf8,
        particleColor: 0xffffff,
        particleSize: 0.24,
        particleDriftY: -1.4,
        particleDriftX: -0.7,
        dustFootColor: 0xf0f9ff,
        isSlipperyIce: true,
        hasWaterPlane: true,
        waterColor: 0x0284c7,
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
  pbr: Record<'sandstone' | 'stone' | 'wood' | 'ice' | 'grass' | 'water' | 'lava', PBRTextureSet>,
  preset: GraphicsPreset = GRAPHICS_PRESETS.medium
): BuiltBiomeResult {
  const group = new THREE.Group();
  const useNormals = preset.useNormalMaps;
  const stepMult = preset.sceneryStepMult;
  const step = (base: number) => Math.max(base, Math.round(base * stepMult));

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
    new THREE.PlaneGeometry(worldLength + 260, 220, preset.farPlaneSegsX, preset.farPlaneSegsZ),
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
    let waterNormal: THREE.CanvasTexture | null = null;
    if (useNormals) {
      waterNormal = pbr.water.normalMap.clone();
      waterNormal.needsUpdate = true;
      waterNormal.repeat.set((worldLength + 120) / 14, 10);
    }

    const waterMat = preset.usePhysicalMat
      ? new THREE.MeshPhysicalMaterial({
          color: cfg.waterColor,
          map: waterMap,
          normalMap: waterNormal ?? undefined,
          normalScale: new THREE.Vector2(0.55, 0.55),
          roughness: cfg.id === 'ice' ? 0.14 : 0.1,
          metalness: 0.25,
          clearcoat: 0.9,
          clearcoatRoughness: 0.08,
          transparent: true,
          opacity: 0.9,
        })
      : new THREE.MeshStandardMaterial({
          color: cfg.waterColor,
          map: waterMap,
          normalMap: waterNormal ?? undefined,
          normalScale: new THREE.Vector2(0.45, 0.45),
          roughness: cfg.id === 'ice' ? 0.2 : 0.16,
          metalness: 0.22,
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

  // Shared biome materials (skipping normal/roughness maps in Hemat mode for fast mobile shading)
  const stoneMat = new THREE.MeshStandardMaterial({
    map: pbr.stone.map,
    normalMap: useNormals ? pbr.stone.normalMap : undefined,
    roughnessMap: useNormals ? pbr.stone.roughnessMap : undefined,
    color: cfg.id === 'canyon' ? 0x9c6248 : 0x7c766e,
    roughness: 0.88,
    metalness: 0.06,
  });
  const sandMat = new THREE.MeshStandardMaterial({
    map: pbr.sandstone.map,
    normalMap: useNormals ? pbr.sandstone.normalMap : undefined,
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
  });
  const leafLightMat = new THREE.MeshStandardMaterial({
    color: cfg.id === 'forest' ? 0x3b8f46 : 0x34824f,
    roughness: 0.72,
  });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: cfg.accentHex,
    emissive: cfg.accentHex,
    emissiveIntensity: 1.8,
  });

  // 4) Biome-specific 3D Background Architecture & Nature (density tuned to device quality)
  if (cfg.id === 'desert') {
    const duneStep = step(24);
    for (let x = -30; x < worldLength + 50; x += duneStep) {
      const h = 10 + (Math.abs(x * 7 + stage * 5) % 11);
      const dune = new THREE.Mesh(new THREE.ConeGeometry(22, h, 8), sandMat);
      dune.scale.set(1.5, 0.7, 0.9);
      dune.position.set(x, h * 0.22 - 4, -52 - ((Math.abs(x) * 3) % 18));
      group.add(dune);
    }
    const centerX = worldLength * 0.45;
    const minaretPositions = preset.enableExtraLayers
      ? [18, centerX - 18, centerX + 20, worldLength - 12]
      : [18, worldLength - 12];
    for (const mx of minaretPositions) {
      const min = createMinaretSilhouette(sandMat, goldMat, lanternMat, 22 + ((mx * 3) % 6));
      min.position.set(mx, -2, -26 - (mx % 5));
      group.add(min);
    }
    const archStep = step(18);
    for (let x = 0; x < worldLength + 18; x += archStep) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.2, 1.4), sandMat);
      col.position.set(x, 4.1, -9.8);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.6, 2.0), goldMat);
      cap.position.set(x, 8.3, -9.8);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.52, 6, 14, Math.PI), sandMat);
      arch.position.set(x + 9, 6.2, -9.8);
      group.add(col, cap, arch);
      if (preset.enableExtraLayers && x % 36 === 0) {
        const palm = createDatePalm(trunkMat, leafDarkMat, 1.15);
        palm.position.set(x + 8, -2, -16);
        group.add(palm);
      }
    }
  } else if (cfg.id === 'river') {
    const bankMat = new THREE.MeshStandardMaterial({
      map: pbr.grass.map,
      normalMap: useNormals ? pbr.grass.normalMap : undefined,
      color: 0x4c8248,
      roughness: 0.88,
    });
    for (let x = -25; x < worldLength + 45; x += step(26)) {
      const h = 11 + (Math.abs(x * 11 + stage * 3) % 10);
      const hill = new THREE.Mesh(new THREE.ConeGeometry(24, h, 8), bankMat);
      hill.position.set(x, h * 0.25 - 4.5, -50 - (Math.abs(x) % 14));
      group.add(hill);
    }
    for (let x = -4; x < worldLength + 20; x += step(14)) {
      const tree = createLushTree(trunkMat, leafDarkMat, leafLightMat, 0.9 + ((x * 7) % 4) * 0.12);
      tree.position.set(x, -2.1, -13 - (Math.abs(x) % 8));
      group.add(tree);
      if (preset.enableExtraLayers) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + (x % 3) * 0.4, 0), stoneMat);
        rock.scale.set(1.4, 0.72, 1.0);
        rock.position.set(x + 5, -1.9, -6.5 - (x % 3));
        group.add(rock);
      }
    }
    for (let x = 6; x < worldLength + 12; x += step(16)) {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.8, 6.5, 6), trunkMat);
      pier.position.set(x, -3.2, -4.6);
      const postLamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lanternMat);
      postLamp.position.set(x, 2.2, -4.6);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 2.2, 6), trunkMat);
      post.position.set(x, 1.1, -4.6);
      group.add(pier, post, postLamp);
    }
  } else if (cfg.id === 'lake') {
    for (let x = -35; x < worldLength + 50; x += step(30)) {
      const h = 16 + (Math.abs(x * 13 + stage * 7) % 14);
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(24, h, 7), stoneMat);
      mtn.position.set(x, h * 0.34 - 4.5, -58 - (Math.abs(x) % 16));
      group.add(mtn);
    }
    for (let x = 2; x < worldLength + 18; x += step(15)) {
      const dockPile = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 6.0, 6), trunkMat);
      dockPile.position.set(x, -1.6, -4.9);
      const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), lanternMat);
      lantern.position.set(x, 1.75, -4.9);
      group.add(dockPile, lantern);
      if (preset.enableExtraLayers && x % 30 === 2) {
        const isle = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 5.2, 2.2, 8), stoneMat);
        isle.position.set(x + 8, -2.0, -20 - (x % 9));
        const palm = createDatePalm(trunkMat, leafDarkMat, 0.92);
        palm.position.set(x + 8, -1.0, -20 - (x % 9));
        group.add(isle, palm);
      }
    }
  } else if (cfg.id === 'canyon') {
    for (let x = -28; x < worldLength + 46; x += step(20)) {
      const h = 20 + (Math.abs(x * 17 + stage * 9) % 18);
      const cliff = new THREE.Mesh(new THREE.BoxGeometry(11 + (x % 5), h, 9), stoneMat);
      cliff.position.set(x, h * 0.36 - 5, -24 - (Math.abs(x) % 14));
      const spire = new THREE.Mesh(new THREE.ConeGeometry(6.2, h * 0.5, 6), stoneMat);
      spire.position.set(x + 4, h * 0.65, -24 - (Math.abs(x) % 14));
      group.add(cliff, spire);
    }
    if (preset.enableExtraLayers) {
      for (let x = 14; x < worldLength + 12; x += step(28)) {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(11, 1.65, 6, 14, Math.PI), stoneMat);
        arch.position.set(x, 4.5, -13);
        group.add(arch);
      }
    }
    if (stage === 37) {
      for (const mx of [worldLength * 0.5, worldLength - 10]) {
        const min = createMinaretSilhouette(stoneMat, goldMat, lanternMat, 28);
        min.position.set(mx, -2, -28);
        group.add(min);
      }
    }
  } else if (cfg.id === 'forest') {
    const vineMat = new THREE.MeshStandardMaterial({
      color: 0x2f7d3a,
      roughness: 0.85,
    });
    for (let x = -12; x < worldLength + 26; x += step(11)) {
      const scale = 1.05 + (Math.abs(x * 5 + stage) % 5) * 0.14;
      const tree = createLushTree(trunkMat, leafDarkMat, leafLightMat, scale);
      tree.position.set(x, -2.0, -10.5 - (Math.abs(x) % 9));
      group.add(tree);

      if (preset.enableExtraLayers && x % 22 === 0) {
        const backTree = createLushTree(trunkMat, leafDarkMat, leafDarkMat, scale * 1.55);
        backTree.position.set(x + 5, -2.5, -26 - (Math.abs(x) % 12));
        group.add(backTree);
      }
      if (preset.enableExtraLayers && x % 22 === 11) {
        const vine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.5, 5), vineMat);
        vine.position.set(x, 7.2, -6.5);
        group.add(vine);
      }
    }
  } else if (cfg.id === 'ice') {
    const iceMat = preset.usePhysicalMat
      ? new THREE.MeshPhysicalMaterial({
          map: pbr.ice.map,
          normalMap: useNormals ? pbr.ice.normalMap : undefined,
          roughnessMap: useNormals ? pbr.ice.roughnessMap : undefined,
          color: 0xaee3fc,
          roughness: 0.16,
          metalness: 0.15,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        })
      : new THREE.MeshStandardMaterial({
          map: pbr.ice.map,
          normalMap: useNormals ? pbr.ice.normalMap : undefined,
          roughnessMap: useNormals ? pbr.ice.roughnessMap : undefined,
          color: 0xaee3fc,
          roughness: 0.22,
          metalness: 0.16,
        });
    const iceGlowMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.2,
    });
    for (let x = -28; x < worldLength + 50; x += step(22)) {
      const h = 15 + (Math.abs(x * 11 + stage * 7) % 15);
      const spire = createIceCrystalSpire(iceMat, iceGlowMat, h);
      spire.position.set(x, -3.5, -20 - (Math.abs(x) % 24));
      group.add(spire);
    }
    for (let x = -4; x < worldLength + 18; x += step(18)) {
      const lanternPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 5.2, 6), iceMat);
      lanternPillar.position.set(x, 2.6, -6.2);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), lanternMat);
      crystal.position.set(x, 5.6, -6.2);
      group.add(lanternPillar, crystal);
    }
  }

  // 5) Biome Weather Particles (disabled in Hemat mode to eliminate per-frame GPU buffer upload)
  let weatherPoints: THREE.Points | null = null;
  const pCount = preset.weatherCount;
  if (pCount > 0) {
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
    weatherPoints = new THREE.Points(pGeo, pMat);
    group.add(weatherPoints);
  }

  worldGroup.add(group);
  return { group, animatedWater, weatherPoints, skyBackdrop };
}
