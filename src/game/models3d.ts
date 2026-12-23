import * as THREE from 'three';
import type { EnemyKind, WeaponKind } from '../types/game';
import type { PBRTextureSet } from './pbrTextures';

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
}

/**
 * Membangun model 3D karakter Umar multi-part dengan material PBR berlapis
 * (kain jubah, sabuk zamrud, kulit, logam emas senjata, dan selendang dinamis).
 */
export function createPlayerRig(): PlayerRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const tunicMat = new THREE.MeshStandardMaterial({
    color: 0xf2e7cf,
    roughness: 0.86,
    metalness: 0.04,
  });
  const tunicTrimMat = new THREE.MeshStandardMaterial({
    color: 0x164e3f,
    roughness: 0.65,
    metalness: 0.12,
  });
  const emeraldMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.56,
    metalness: 0.12,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf5c451,
    roughness: 0.22,
    metalness: 0.92,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xd49d72,
    roughness: 0.72,
    metalness: 0.0,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.82,
    metalness: 0.04,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x452b1a,
    roughness: 0.68,
    metalness: 0.12,
  });

  // Ground contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.68, 20), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);

  // Articulated legs with leather boots & shin guards
  const makeLeg = (zOffset: number) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.8, zOffset);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.38, 10), tunicTrimMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.38, 10), leatherMat);
    shin.position.y = -0.46;
    shin.castShadow = true;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.22), leatherMat);
    foot.position.set(0.08, -0.7, 0);
    foot.castShadow = true;
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.24), goldMat);
    buckle.position.set(0.04, -0.42, 0);
    leg.add(thigh, shin, foot, buckle);
    return leg;
  };
  const legL = makeLeg(0.2);
  const legR = makeLeg(-0.2);
  body.add(legL, legR);

  // Sculpted torso tunic + lower skirt hem
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.48, 0.4, 12), tunicMat);
  skirt.position.y = 0.84;
  skirt.castShadow = true;
  const skirtHem = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.032, 6, 20), goldMat);
  skirtHem.rotation.x = Math.PI / 2;
  skirtHem.position.y = 0.66;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.78, 12), tunicMat);
  torso.position.y = 1.32;
  torso.castShadow = true;
  const vest = new THREE.Mesh(new THREE.CylinderGeometry(0.375, 0.39, 0.48, 12), tunicTrimMat);
  vest.position.y = 1.38;
  vest.castShadow = true;
  body.add(skirt, skirtHem, torso, vest);

  // Shoulders rounded caps
  const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), tunicTrimMat);
  shoulderL.position.set(0, 1.62, -0.42);
  const shoulderR = shoulderL.clone();
  shoulderR.position.z = 0.42;
  body.add(shoulderL, shoulderR);

  // Emerald waist sash + ornate gold buckle
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.2, 12), emeraldMat);
  sash.position.y = 0.99;
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.2, 0.22), goldMat);
  buckle.position.set(0.38, 0.99, 0);
  body.add(sash, buckle);

  // Scarf collar & layered emerald head wrap
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 10, 18), emeraldMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.72;
  body.add(collar);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 14), skinMat);
  head.position.y = 2.04;
  head.castShadow = true;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.312, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.set(-0.02, 2.08, 0);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 18), emeraldMat);
  band.rotation.x = Math.PI / 2;
  band.position.y = 2.15;
  const bandGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), goldMat);
  bandGem.position.set(0.3, 2.15, 0);
  body.add(head, hair, band, bandGem);

  // Expressive eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
  eyeL.position.set(0.27, 2.05, 0.105);
  const eyeR = eyeL.clone();
  eyeR.position.z = -0.105;
  body.add(eyeL, eyeR);

  // Flowing emerald scarf tail segments with gold tassel at end
  const scarfSegments: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const isTip = i === 5;
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(0.26 - i * 0.015, 0.11 - i * 0.008, 0.22 - i * 0.02),
      isTip ? goldMat : emeraldMat
    );
    seg.position.set(-0.34 - i * 0.22, 1.66 - i * 0.04, 0);
    seg.castShadow = true;
    body.add(seg);
    scarfSegments.push(seg);
  }

  // Right weapon arm pivot
  const armR = new THREE.Group();
  armR.position.set(0.06, 1.6, 0.44);
  const sleeveR = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.56, 10), tunicMat);
  sleeveR.rotation.z = Math.PI / 2.2;
  sleeveR.position.set(0.24, -0.08, 0);
  sleeveR.castShadow = true;
  const bracerR = new THREE.Mesh(new THREE.CylinderGeometry(0.108, 0.105, 0.22, 10), leatherMat);
  bracerR.rotation.z = Math.PI / 2.2;
  bracerR.position.set(0.38, -0.1, 0);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
  handR.position.set(0.54, -0.12, 0);
  armR.add(sleeveR, bracerR, handR);
  body.add(armR);

  // Left balance arm pivot (swings dynamically with running & jumping!)
  const armL = new THREE.Group();
  armL.position.set(0.02, 1.6, -0.44);
  const sleeveL = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.52, 10), tunicMat);
  sleeveL.position.set(0, -0.26, 0);
  sleeveL.castShadow = true;
  const bracerL = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.1, 0.2, 10), leatherMat);
  bracerL.position.set(0, -0.36, 0);
  const handL = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 10), skinMat);
  handL.position.set(0, -0.5, 0);
  armL.add(sleeveL, bracerL, handL);
  body.add(armL);

  // Swappable 3D Weapons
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
  pisau.position.set(0.58, -0.12, 0);
  const pHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.28, 8), woodMat);
  pHilt.rotation.z = Math.PI / 2;
  const pGuard = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.1), goldMat);
  pGuard.position.x = 0.14;
  const pBlade = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.6, 4), steelMat);
  pBlade.rotation.z = -Math.PI / 2;
  pBlade.position.x = 0.44;
  pisau.add(pHilt, pGuard, pBlade);

  // 2) Pedang (Golden Scimitar)
  const pedang = new THREE.Group();
  pedang.position.set(0.58, -0.12, 0);
  const sHilt = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.36, 8), woodMat);
  sHilt.rotation.z = Math.PI / 2;
  const sGuard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.48, 0.16), goldMat);
  sGuard.position.x = 0.18;
  const sBlade = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.15, 0.04), steelMat);
  sBlade.position.set(0.8, 0.04, 0);
  const sTip = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.4, 4), goldMat);
  sTip.rotation.z = -Math.PI / 2;
  sTip.position.set(1.56, 0.05, 0);
  pedang.add(sHilt, sGuard, sBlade, sTip);

  // 3) Panah (Ornate Golden Bow)
  const panah = new THREE.Group();
  panah.position.set(0.58, -0.05, 0);
  const bowArc = new THREE.Mesh(
    new THREE.TorusGeometry(0.64, 0.048, 8, 22, Math.PI * 0.9),
    goldMat
  );
  bowArc.rotation.z = -Math.PI * 0.45;
  bowArc.position.x = -0.12;
  const bowStr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.22, 4), steelMat);
  bowStr.position.x = 0.04;
  panah.add(bowArc, bowStr);

  // 4) Pistol (Radiant Solar Blaster)
  const pistol = new THREE.Group();
  pistol.position.set(0.56, -0.1, 0);
  const gGrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.1), woodMat);
  gGrip.position.y = -0.12;
  gGrip.rotation.z = 0.25;
  const gBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.19, 0.15), goldMat);
  gBarrel.position.set(0.26, 0.06, 0);
  const gCore = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.17), glowEmeraldMat);
  gCore.position.set(0.28, 0.08, 0);
  pistol.add(gGrip, gBarrel, gCore);

  const weapons = { pisau, pedang, panah, pistol };
  Object.values(weapons).forEach((w) => {
    w.visible = false;
    armR.add(w);
  });

  const setWeapon = (kind: WeaponKind) => {
    Object.entries(weapons).forEach(([k, grp]) => {
      grp.visible = k === kind;
    });
  };

  const setFlash = (on: boolean) => {
    tunicMat.emissive.setHex(on ? 0xff4444 : 0x000000);
    tunicMat.emissiveIntensity = on ? 0.9 : 0;
  };

  return { root, body, legL, legR, armL, armR, scarfSegments, weapons, setWeapon, setFlash };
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
}

/**
 * Builds articulated mechanical-organic 3D cyborg animals (ground + air + final boss)
 * with machined PBR metal armor plates and glowing neon eyes/joints.
 */
export function createEnemyRig(kind: EnemyKind, metalPbr?: PBRTextureSet): EnemyRig {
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
    },
    setTelegraph: (on: boolean) => {
      coreMat.emissiveIntensity = on ? 3.8 : 1.75;
      coreMat.color.setHex(on ? 0xfef08a : neonColor);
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
