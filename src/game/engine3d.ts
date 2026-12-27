import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { sfx } from '../audio/sfx';
import type { AyatCheckpoint } from '../data/juz30';
import { DEFAULT_GAME_CONFIG, type GameConfig } from '../firebase/gameConfigService';
import type {
  EnemyKind,
  GamePhase,
  HudSnapshot,
  SurahStageMeta,
  WeaponKind,
} from '../types/game';
import {
  buildBiomeScenery,
  getBiomeConfig,
  type BiomeConfig,
} from './biomes3d';
import {
  createBoulderMesh,
  createEnemyRig,
  createLavaPitMesh,
  createPedestalMesh,
  createPlayerRig,
  createPortalGateMesh,
  createSawTrapMesh,
  createSpikeTrapMesh,
  disposeEnemySpriteTexCache,
  type EnemyRig,
  type EnemySpriteTexCache,
  type PlayerRig,
} from './models3d';
import {
  createPBRTextureSet,
  disposePBRSet,
  type PBRTextureSet,
} from './pbrTextures';
import {
  GRAPHICS_PRESETS,
  probeDeviceCapabilities,
  type GraphicsPreset,
  type GraphicsQuality,
} from '../utils/graphicsQuality';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onRequestReciteAyat: (checkpointIndex: number) => void;
  onRequestReciteGate: () => void;
  onEnemyDefeated: (kind: EnemyKind) => void;
  onScoreChange: (score: number) => void;
  onGraphicsAutoAdjust?: (quality: GraphicsQuality) => void;
}

interface GroundSpan {
  minX: number;
  maxX: number;
  topY: number;
}

interface Ledge3D {
  x: number;
  y: number;
  w: number;
  depth: number;
  mesh: THREE.Mesh;
}

interface MovingPlatform3D {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  minX: number;
  maxX: number;
  baseY: number;
  ampY: number;
  w: number;
  depth: number;
  speed: number;
  phase: number;
  mesh: THREE.Group;
  glowMat: THREE.MeshStandardMaterial;
}

interface SpikeTrap3D {
  x: number;
  y: number;
  w: number;
  phaseOffset: number;
  retractable: boolean;
  extended: boolean;
  spikes: THREE.Group;
  warnMat: THREE.MeshStandardMaterial;
}

interface SawTrap3D {
  centerX: number;
  centerY: number;
  x: number;
  y: number;
  railLen: number;
  axis: 'h' | 'v';
  speed: number;
  phase: number;
  radius: number;
  blade: THREE.Group;
}

interface LavaPit3D {
  minX: number;
  maxX: number;
  lavaMap: THREE.CanvasTexture;
}

interface BoulderSpawner3D {
  spawnX: number;
  minX: number;
  maxX: number;
  speed: number;
  timer: number;
  interval: number;
}

interface Boulder3D {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  minX: number;
  radius: number;
}

interface Pedestal3D {
  index: number;
  x: number;
  y: number;
  label: string;
  collected: boolean;
  mesh: ReturnType<typeof createPedestalMesh>;
  badge: THREE.Sprite;
}

interface Enemy3D {
  id: number;
  kind: EnemyKind;
  isFlying: boolean;
  requiredTier: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  halfW: number;
  height: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  patrolMinX: number;
  patrolMaxX: number;
  homeY: number;
  state: 'patrol' | 'telegraph' | 'attack' | 'recover';
  stateTimer: number;
  cooldown: number;
  hitFlash: number;
  shootAnimTimer: number;
  animTime: number;
  alive: boolean;
  fireCooldown: number;
  targetX: number;
  targetY: number;
  chasing: boolean;
  rig: EnemyRig;
  statusSprite: THREE.Sprite;
  lastBadgeKey: string;
  dodgeCooldown?: number;
  dodgeTimer?: number;
  dodgeTargetX?: number;
  dodgeTargetY?: number;
  strafeDir?: 1 | -1;
  strafeTimer?: number;
}

interface Projectile3D {
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  fromPlayer: boolean;
  life: number;
  pierce: number;
  gravity?: number;
  spin?: boolean;
  isRock?: boolean;
  isSprite?: boolean;
}

interface Particle3D {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  gravity: number;
  scale0: number;
  isDust?: boolean;
  fadeMat?: THREE.MeshBasicMaterial;
}

interface Slash3D {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

const GRAVITY = 38;
const PLAYER_SPEED = 11.6;
const JUMP_VEL = 16.8;
const DASH_SPEED = 24.5;
const PLAYER_HALF_W = 0.48;
const PLAYER_HEIGHT = 2.25;

function createLabelSprite(
  text: string,
  bgColor: string,
  textColor: string,
  borderColor: string
): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = bgColor;
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(12, 8, 232, 48, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = textColor;
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 33);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.8, 0.7, 1);
  return sprite;
}

function updateEnemySprite(
  sprite: THREE.Sprite,
  locked: boolean,
  requiredTier: number,
  hp: number,
  maxHp: number
): void {
  const mat = sprite.material as THREE.SpriteMaterial;
  const tex = mat.map as THREE.CanvasTexture;
  const canvas = tex.image as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  if (locked) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(16, 10, 224, 44, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#bfdbfe';
    ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`BUTUH AYAT ${requiredTier}`, 128, 33);
  } else {
    const pct = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(24, 18, 208, 28, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pct > 0.45 ? '#ef4444' : '#f97316';
    if (pct > 0) {
      ctx.beginPath();
      ctx.roundRect(30, 24, 196 * pct, 16, 5);
      ctx.fill();
    }
  }
  tex.needsUpdate = true;
}

function disposeObject3D(obj: THREE.Object3D, protectedTextures: Set<THREE.Texture>): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    const mat = mesh.material;
    if (mat) {
      const list = Array.isArray(mat) ? mat : [mat];
      list.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial & {
          map?: THREE.Texture | null;
          normalMap?: THREE.Texture | null;
          roughnessMap?: THREE.Texture | null;
          emissiveMap?: THREE.Texture | null;
        };
        if (sm.map && !protectedTextures.has(sm.map)) sm.map.dispose();
        if (sm.normalMap && !protectedTextures.has(sm.normalMap)) sm.normalMap.dispose();
        if (sm.roughnessMap && !protectedTextures.has(sm.roughnessMap)) sm.roughnessMap.dispose();
        if (sm.emissiveMap && !protectedTextures.has(sm.emissiveMap)) sm.emissiveMap.dispose();
        m.dispose();
      });
    }
  });
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return false;
  }
}

function isFlyingEnemy(kind: EnemyKind): boolean {
  return kind === 'bat' || kind === 'crow' || kind === 'vulture' || kind === 'dragon';
}

export class GameEngine3D {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private worldGroup: THREE.Group;
  private pmrem: THREE.PMREMGenerator | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;
  private graphicsQuality: GraphicsQuality;
  private graphicsPreset: GraphicsPreset;
  private isManualQuality: boolean;
  private currentTexSize: 128 | 256;
  private contextLost = false;
  private isTabHidden = false;
  private fpsSampleSum = 0;
  private fpsSampleCount = 0;
  private fpsWatchCooldown = 3.0;

  // Shared procedural PBR texture library (generated once, reused cleanly across all 37 stages)
  private pbrLib: Record<
    'sandstone' | 'stone' | 'wood' | 'ice' | 'grass' | 'metal' | 'water' | 'lava',
    PBRTextureSet
  >;
  private protectedTextures = new Set<THREE.Texture>();
  private enemySpriteCache: EnemySpriteTexCache = new Map();

  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private playerRig: PlayerRig;
  private shieldGroup: THREE.Group;
  private shieldDomeMat: THREE.MeshBasicMaterial;
  private shieldRing: THREE.Mesh;
  private barrierMesh: THREE.Mesh | null = null;
  private portalMesh: ReturnType<typeof createPortalGateMesh> | null = null;
  private portalSprite: THREE.Sprite | null = null;
  private animatedWater: THREE.Mesh | null = null;
  private weatherPoints: THREE.Points | null = null;
  private biomeCfg: BiomeConfig | null = null;

  private groundSpans: GroundSpan[] = [];
  private ledges: Ledge3D[] = [];
  private movingPlatforms: MovingPlatform3D[] = [];
  private ridingPlatform: MovingPlatform3D | null = null;
  private spikeTraps: SpikeTrap3D[] = [];
  private sawTraps: SawTrap3D[] = [];
  private lavaPits: LavaPit3D[] = [];
  private boulderSpawners: BoulderSpawner3D[] = [];
  private boulders: Boulder3D[] = [];
  private pedestals: Pedestal3D[] = [];
  private enemies: Enemy3D[] = [];
  private projectiles: Projectile3D[] = [];
  private particles: Particle3D[] = [];
  private slashes: Slash3D[] = [];

  private particleGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
  private dustGeo = new THREE.CircleGeometry(0.28, 12);
  private dustTex: THREE.CanvasTexture | null = null;
  private particleMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private projectileMatCache = new Map<string, THREE.MeshStandardMaterial>();
  private rockMatCached: THREE.MeshStandardMaterial | null = null;
  private arrowGeo = new THREE.ConeGeometry(0.12, 0.92, 6);
  private boltGeo = new THREE.SphereGeometry(0.2, 8, 8);
  private emberGeo = new THREE.SphereGeometry(0.32, 10, 10);
  private rockGeo = new THREE.DodecahedronGeometry(0.38, 0);
  private slashGeo = new THREE.RingGeometry(0.55, 1.38, 16, 1, -Math.PI * 0.45, Math.PI * 0.9);
  private weaponSpriteGeo = new THREE.PlaneGeometry(1, 1);

  // Reusable scratch math helpers (zero per-frame allocations)
  private tmpVec = new THREE.Vector3();
  private rafId: number | null = null;
  private timerId: number | null = null;
  private disposed = false;
  private lastTs = 0;
  private hudTimer = 0;
  private hitstopTimer = 0;
  private shakeAmp = 0;
  private worldTime = 0;
  private footDustTimer = 0;
  private stepSfxTimer = 0;
  private lavaEmberTimer = 0;

  // Game state
  private phase: GamePhase = 'TITLE';
  private meta: SurahStageMeta | null = null;
  private checkpoints: AyatCheckpoint[] = [];
  private worldLength = 120;
  private gateX = 112;
  private gateUnlocked = false;
  private stageTimerSec = 0;
  private cityAtmosphere = 'Mekah · Padang Pasir';
  private enemyPowerMult = 1;
  private enemyDmgMult = 1;
  private enemySpeedMult = 1;
  private enemyCdMult = 1;
  private score = 0;
  private defeatedCount = 0;
  private totalEnemiesInStage = 0;
  private ayatCollectedCount = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private armorWarnCooldown = 0;
  private adminInvincible = false;
  private gameConfig: GameConfig = DEFAULT_GAME_CONFIG;

  // Player state
  private player = {
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: 1 as 1 | -1,
    grounded: true,
    jumpsLeft: 2,
    coyoteTimer: 0,
    jumpBuffer: 0,
    hp: 100,
    maxHp: 100,
    invulnTimer: 0,
    hitFlash: 0,
    dashTimer: 0,
    dashCooldown: 0,
    attackTimer: 0,
    attackCooldown: 0,
    weapon: 'none' as WeaponKind,
    weaponLevel: 1,
    weaponTier: 0,
    animPhase: 0,
    squashY: 1,
    lastSafeX: 0,
    lastSafeY: 0,
    shieldEnergy: 100,
    shieldActive: false,
    shieldHitCooldown: 0,
  };
  private collectAnimTimer = 0;

  // Input state
  private keys = new Set<string>();
  private virtualLeft = false;
  private virtualRight = false;
  private virtualShield = false;
  private camX = 3;
  private camY = 5.4;
  private baseCamZ = 14.2;
  private camZ = 14.2;

  // Bound event listeners
  private onResizeBound: () => void;
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onBlurBound: () => void;
  private onContextLostBound: (e: Event) => void;
  private onContextRestoredBound: () => void;
  private onVisibilityBound: () => void;

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialQuality?: GraphicsQuality,
    isManualQuality = false
  ) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    const caps = probeDeviceCapabilities();
    this.isSoftwareGl = caps.isSoftwareGl;
    this.graphicsQuality = initialQuality ?? caps.recommended;
    this.graphicsPreset = GRAPHICS_PRESETS[this.graphicsQuality];
    this.isManualQuality = isManualQuality;
    this.currentTexSize = this.graphicsPreset.textureSize;

    const useAA = !this.isSoftwareGl && this.graphicsPreset.antialiasOnInit;
    this.renderer = new THREE.WebGLRenderer({
      antialias: useAA,
      powerPreference: this.graphicsQuality === 'low' ? 'low-power' : 'high-performance',
      alpha: false,
      stencil: false,
    });
    // Also double-check real context in case probe missed software GL
    if (!this.isSoftwareGl) {
      this.isSoftwareGl = detectSoftwareGl(this.renderer.getContext());
    }
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.graphicsPreset.pixelRatioCap)
    );
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsPreset.shadows !== 'off';
    if (this.graphicsPreset.shadows === 'soft') {
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } else if (this.graphicsPreset.shadows === 'basic') {
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
    }

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.container.appendChild(this.renderer.domElement);

    const devAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.maxAnisotropy = Math.max(1, Math.min(this.graphicsPreset.anisotropyCap, devAniso));

    // Pre-generate PBR procedural textures sized for the device's graphics tier
    this.pbrLib = this.createPbrLibrary(this.currentTexSize, this.maxAnisotropy);
    this.registerProtectedPbrTextures();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87ceeb);
    this.scene.fog = new THREE.FogExp2(0xbae6fd, 0.0046);

    if (!this.isSoftwareGl && this.graphicsPreset.useEnvironment) {
      this.ensureEnvironment();
    }

    this.camera = new THREE.PerspectiveCamera(46, width / height, 0.3, 300);
    this.updateCameraFraming(width, height);
    this.camera.position.set(3, 5.4, this.camZ);
    this.camera.lookAt(3, 2.1, 0);

    // Warm, cheerful sunlit 3-point lighting rig with single optimized shadow caster
    this.hemiLight = new THREE.HemisphereLight(0xfffbeb, 0x8f6b3e, 1.25);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff2b2, 2.75);
    this.sunLight.position.set(16, 28, 18);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 82;
    const d = 26;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    if (!this.isSoftwareGl && this.graphicsPreset.shadows !== 'off') {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(
        this.graphicsPreset.shadowMapSize,
        this.graphicsPreset.shadowMapSize
      );
    }
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.fillLight = new THREE.DirectionalLight(0xbae6fd, 0.85);
    this.fillLight.position.set(-14, 12, -12);
    this.scene.add(this.fillLight);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.playerRig = createPlayerRig();
    // 3D golden-cyan armor shield barrier wrapping Umar when shield button is held
    this.shieldGroup = new THREE.Group();
    this.shieldGroup.visible = false;
    this.shieldGroup.position.set(0, 1.4, 0);
    this.shieldGroup.scale.setScalar(1.22);
    this.shieldDomeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1.42, 16, 12), this.shieldDomeMat);
    this.shieldGroup.add(dome);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.6,
      metalness: 0.85,
      roughness: 0.2,
    });
    this.shieldRing = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.06, 8, 22), ringMat);
    this.shieldRing.rotation.y = Math.PI / 2;
    this.shieldGroup.add(this.shieldRing);
    this.playerRig.root.add(this.shieldGroup);
    this.scene.add(this.playerRig.root);

    this.onResizeBound = () => this.handleResize();
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onBlurBound = () => {
      this.keys.clear();
      this.virtualLeft = false;
      this.virtualRight = false;
      this.virtualShield = false;
    };
    this.onContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this.timerId !== null) {
        clearTimeout(this.timerId);
        this.timerId = null;
      }
      this.showToast('Memulihkan grafik...');
    };
    this.onContextRestoredBound = () => {
      this.contextLost = false;
      if (this.sunLight.shadow.map) {
        this.sunLight.shadow.map.dispose();
        this.sunLight.shadow.map = null;
      }
      if (!this.isSoftwareGl && this.graphicsPreset.useEnvironment) {
        this.disposeEnvironment();
        this.ensureEnvironment();
      }
      this.renderer.shadowMap.needsUpdate = true;
      this.refreshMaterialShaders();
      this.lastTs = performance.now();
      this.scheduleNextFrame();
    };
    this.onVisibilityBound = () => {
      this.isTabHidden = document.hidden;
      if (!document.hidden && !this.disposed && !this.contextLost) {
        this.lastTs = performance.now();
      }
    };

    window.addEventListener('resize', this.onResizeBound);
    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLostBound, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestoredBound, false);
    document.addEventListener('visibilitychange', this.onVisibilityBound);
  }

  private createPbrLibrary(texSize: 128 | 256, maxAnisotropy: number) {
    return {
      sandstone: createPBRTextureSet('sandstone', maxAnisotropy, undefined, texSize),
      stone: createPBRTextureSet('stone', maxAnisotropy, undefined, texSize),
      wood: createPBRTextureSet('wood', maxAnisotropy, undefined, texSize),
      ice: createPBRTextureSet('ice', maxAnisotropy, undefined, texSize),
      grass: createPBRTextureSet('grass', maxAnisotropy, undefined, texSize),
      metal: createPBRTextureSet('metal', maxAnisotropy, undefined, texSize),
      water: createPBRTextureSet('water', maxAnisotropy, undefined, texSize),
      lava: createPBRTextureSet('lava', maxAnisotropy, undefined, texSize),
    };
  }

  private registerProtectedPbrTextures(): void {
    this.protectedTextures.clear();
    Object.values(this.pbrLib).forEach((s) => {
      this.protectedTextures.add(s.map);
      this.protectedTextures.add(s.normalMap);
      this.protectedTextures.add(s.roughnessMap);
    });
  }

  private ensureEnvironment(): void {
    if (this.envRT) {
      this.scene.environment = this.envRT.texture;
      return;
    }
    try {
      this.pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envRT = this.pmrem.fromScene(new RoomEnvironment(), 0.04);
      this.scene.environment = this.envRT.texture;
    } catch {
      this.scene.environment = null;
    }
  }

  private disposeEnvironment(): void {
    this.scene.environment = null;
    if (this.envRT) {
      this.envRT.dispose();
      this.envRT = null;
    }
    if (this.pmrem) {
      this.pmrem.dispose();
      this.pmrem = null;
    }
  }

  private refreshMaterialShaders(): void {
    this.scene.traverse((obj) => {
      const mat = (obj as THREE.Mesh).material;
      if (!mat) return;
      const list = Array.isArray(mat) ? mat : [mat];
      for (const m of list) {
        m.needsUpdate = true;
      }
    });
  }

  public getGraphicsQuality(): GraphicsQuality {
    return this.graphicsQuality;
  }

  /**
   * Switches graphics tier (Hemat / Seimbang / Tinggi) live without losing player progress.
   * Re-flags materials and safely disposes old shadow maps to prevent black shader bugs.
   */
  public setGraphicsQuality(quality: GraphicsQuality, isManual = true): void {
    const preset = GRAPHICS_PRESETS[quality];
    this.graphicsQuality = quality;
    this.graphicsPreset = preset;
    this.isManualQuality = isManual;
    this.fpsSampleSum = 0;
    this.fpsSampleCount = 0;
    this.fpsWatchCooldown = 3.5;

    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    this.renderer.setPixelRatio(dpr);
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.renderer.setSize(width, height);

    const shadowsOn = !this.isSoftwareGl && preset.shadows !== 'off';
    this.renderer.shadowMap.enabled = shadowsOn;
    this.sunLight.castShadow = shadowsOn;
    if (shadowsOn) {
      this.renderer.shadowMap.type =
        preset.shadows === 'soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
      if (
        this.sunLight.shadow.mapSize.x !== preset.shadowMapSize ||
        this.sunLight.shadow.mapSize.y !== preset.shadowMapSize
      ) {
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
        this.sunLight.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
      }
      this.renderer.shadowMap.needsUpdate = true;
    } else if (this.sunLight.shadow.map) {
      this.sunLight.shadow.map.dispose();
      this.sunLight.shadow.map = null;
    }

    if (!this.isSoftwareGl && preset.useEnvironment) {
      this.ensureEnvironment();
    } else {
      this.scene.environment = null;
    }

    if (this.weatherPoints) {
      this.weatherPoints.visible = preset.weatherCount > 0;
    }

    // Clamp excess active burst particles right away when switching down to Hemat
    while (this.particles.length > preset.maxParticles) {
      const pt = this.particles.pop();
      if (pt) this.scene.remove(pt.mesh);
    }

    // Update texture anisotropy smoothly
    const devAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.maxAnisotropy = Math.max(1, Math.min(preset.anisotropyCap, devAniso));
    Object.values(this.pbrLib).forEach((s) => {
      s.map.anisotropy = this.maxAnisotropy;
      s.normalMap.anisotropy = this.maxAnisotropy;
      s.roughnessMap.anisotropy = this.maxAnisotropy;
      s.map.needsUpdate = true;
      s.normalMap.needsUpdate = true;
      s.roughnessMap.needsUpdate = true;
    });

    this.refreshMaterialShaders();
  }

  public start(): void {
    this.lastTs = performance.now();
    this.scheduleNextFrame();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.timerId = window.setTimeout(() => this.loop(performance.now()), 33);
    } else {
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }
  }

  private afterDraw(cb: () => void): void {
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext();
      if ('fenceSync' in gl && typeof gl.fenceSync === 'function') {
        const gl2 = gl as WebGL2RenderingContext;
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        if (sync) {
          const poll = () => {
            if (this.disposed) {
              gl2.deleteSync(sync);
              return;
            }
            const status = gl2.clientWaitSync(sync, 0, 0);
            if (status === gl2.TIMEOUT_EXPIRED) {
              this.timerId = window.setTimeout(poll, 8);
            } else {
              gl2.deleteSync(sync);
              cb();
            }
          };
          this.timerId = window.setTimeout(poll, 8);
          return;
        }
      }
      this.timerId = window.setTimeout(cb, 24);
      return;
    }
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase !== 'PLAYING') {
      this.keys.clear();
      this.virtualLeft = false;
      this.virtualRight = false;
      this.virtualShield = false;
      this.player.shieldActive = false;
      this.shieldGroup.visible = false;
    }
    this.emitHud();
  }

  public setVirtualMove(dir: 'left' | 'right', active: boolean): void {
    if (dir === 'left') this.virtualLeft = active;
    else this.virtualRight = active;
  }

  public setVirtualShield(active: boolean): void {
    this.virtualShield = active;
  }

  public setAdminInvincible(enabled: boolean): void {
    this.adminInvincible = enabled;
    if (enabled) {
      this.player.hp = this.player.maxHp;
      this.player.shieldEnergy = 100;
    }
    this.emitHud();
  }

  public setGameConfig(next: GameConfig): void {
    const prevMaxHp = this.player.maxHp;
    this.gameConfig = next;
    const newMaxHp = Math.max(25, Math.round(100 * next.playerHpMult));
    if (newMaxHp !== prevMaxHp && prevMaxHp > 0) {
      const ratio = this.player.hp / prevMaxHp;
      this.player.maxHp = newMaxHp;
      this.player.hp = Math.max(1, Math.min(newMaxHp, Math.round(newMaxHp * ratio)));
      this.emitHud();
    }
  }

  public virtualJump(): void {
    if (this.phase !== 'PLAYING') return;
    sfx.unlock();
    this.player.jumpBuffer = 0.14;
  }

  public virtualDash(): void {
    if (this.phase !== 'PLAYING') return;
    sfx.unlock();
    this.tryDash();
  }

  public virtualAttack(): void {
    if (this.phase !== 'PLAYING') return;
    sfx.unlock();
    this.tryAttack();
  }

  public triggerInteract(): void {
    if (this.phase !== 'PLAYING') return;
    const pedIdx = this.findNearPedestalIndex();
    if (pedIdx !== null) {
      sfx.uiClick();
      this.callbacks.onRequestReciteAyat(pedIdx);
      return;
    }
    if (this.isNearGate() && this.gateUnlocked) {
      sfx.uiClick();
      this.callbacks.onRequestReciteGate();
      return;
    }
    if (this.isNearGate() && !this.gateUnlocked) {
      this.showToast(
        this.ayatCollectedCount < this.pedestals.length
          ? 'Selesaikan Ayat'
          : 'Kalahkan Raja Cyborg!'
      );
    }
  }

  public loadStage(meta: SurahStageMeta, checkpoints: AyatCheckpoint[], resetScore: boolean): void {
    this.meta = meta;
    this.checkpoints = checkpoints;
    if (resetScore) this.score = 0;

    this.ayatCollectedCount = 0;
    this.defeatedCount = 0;
    this.gateUnlocked = false;
    this.stageTimerSec = 0;
    this.toastText = null;
    this.toastTimer = 0;
    this.armorWarnCooldown = 0;

    // Reset player on safe starting platform
    this.player.x = 0;
    this.player.y = 0;
    this.player.lastSafeX = 0;
    this.player.lastSafeY = 0;
    this.player.vx = 0;
    this.player.vy = 0;
    this.player.facing = 1;
    this.player.grounded = true;
    this.player.jumpsLeft = 2;
    const maxHp = Math.max(25, Math.round(100 * this.gameConfig.playerHpMult));
    this.player.hp = maxHp;
    this.player.maxHp = maxHp;
    this.player.invulnTimer = 0;
    this.player.hitFlash = 0;
    this.player.dashTimer = 0;
    this.player.dashCooldown = 0;
    this.player.attackTimer = 0;
    this.player.attackCooldown = 0;
    this.player.weapon = 'none';
    this.player.weaponLevel = 1;
    this.player.weaponTier = 0;
    this.player.squashY = 1;
    this.player.shieldEnergy = 100;
    this.player.shieldActive = false;
    this.player.shieldHitCooldown = 0;
    this.virtualShield = false;
    this.shieldGroup.visible = false;
    this.playerRig.setWeapon('none');
    this.playerRig.setFlash(false);

    this.clearDynamicWorld();
    this.buildStage3D(meta, checkpoints);

    this.camX = 3;
    this.camY = 5.4;
    this.camZ = this.baseCamZ;
    this.phase = 'PLAYING';
    this.toastText = null;
    this.toastTimer = 0;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.emitHud();
  }

  public completeCheckpoint(idx: number): void {
    const ped = this.pedestals[idx];
    if (!ped || ped.collected) {
      this.phase = 'PLAYING';
      this.emitHud();
      return;
    }

    ped.collected = true;
    ped.mesh.setCollected(true);
    ped.badge.visible = false;
    this.ayatCollectedCount += 1;
    this.score += 150;
    this.callbacks.onScoreChange(this.score);

    const count = this.ayatCollectedCount;
    this.player.weaponTier = count;
    let toast = '';
    if (count === 1) {
      this.player.weapon = 'pisau';
      this.player.weaponLevel = 1;
      toast = 'Pisau!';
    } else if (count === 2) {
      this.player.weapon = 'pedang';
      this.player.weaponLevel = 1;
      toast = 'Pedang!';
    } else if (count === 3) {
      this.player.weapon = 'panah';
      this.player.weaponLevel = 1;
      toast = 'Panah!';
    } else if (count === 4) {
      this.player.weapon = 'pistol';
      this.player.weaponLevel = 1;
      toast = 'Pistol!';
    } else {
      this.player.weapon = 'pistol';
      this.player.weaponLevel = count - 3;
      toast = `Pistol Lv.${this.player.weaponLevel}`;
    }

    this.player.attackTimer = 0;
    this.playerRig.setWeapon(this.player.weapon);
    const healAmt = Math.round(this.player.maxHp * (this.gameConfig.healPerAyatPercent / 100));
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + healAmt);
    sfx.weaponUpgrade();

    // Rich golden scroll collection aura burst + Umar reaching celebration pose
    this.collectAnimTimer = 1.1;
    this.spawnBurst(ped.x, ped.y + 2.0, 0, 0x34d399, 24, 9);
    this.spawnBurst(ped.x, ped.y + 2.1, 0, 0xfde047, 20, 11);
    this.spawnBurst(this.player.x, this.player.y + 1.5, 0, 0xfef08a, 18, 8);

    this.updateBarrierPosition();
    this.updateEnemyLocks();

    if (this.ayatCollectedCount >= this.pedestals.length) {
      if (this.hasAliveBoss()) {
        toast = 'Kalahkan Raja Cyborg!';
        sfx.dragonRoar();
      } else {
        this.unlockPortalGate();
        toast = 'Gerbang Terbuka!';
      }
    }

    if (toast) this.showToast(toast);
    this.phase = 'PLAYING';
    this.emitHud();
  }

  private hasAliveBoss(): boolean {
    return this.enemies.some((e) => e.kind === 'dragon' && e.alive);
  }

  private unlockPortalGate(): void {
    if (this.gateUnlocked) return;
    this.gateUnlocked = true;
    this.portalMesh?.setUnlocked(true);
    if (this.portalSprite) {
      this.scene.remove(this.portalSprite);
      disposeObject3D(this.portalSprite, this.protectedTextures);
      this.portalSprite = null;
    }
  }

  public dissolveWeaponForNextStage(): void {
    if (this.player.weapon !== 'none') {
      this.spawnBurst(this.player.x, this.player.y + 1.5, 0, 0xfde047, 28, 10);
      this.spawnBurst(this.player.x, this.player.y + 1.5, 0, 0x6ee7b7, 20, 8);
      sfx.weaponDissolve();
    }
    this.player.weapon = 'none';
    this.player.weaponLevel = 1;
    this.player.weaponTier = 0;
    this.playerRig.setWeapon('none');
    this.emitHud();
  }

  public destroy(): void {
    this.disposed = true;
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    if (this.timerId !== null) clearTimeout(this.timerId);

    window.removeEventListener('resize', this.onResizeBound);
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestoredBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);

    this.clearDynamicWorld();
    disposeEnemySpriteTexCache(this.enemySpriteCache);
    this.playerRig.dispose?.();
    disposeObject3D(this.playerRig.root, this.protectedTextures);
    Object.values(this.pbrLib).forEach((s) => disposePBRSet(s));
    this.protectedTextures.clear();

    this.particleGeo.dispose();
    this.dustGeo.dispose();
    if (this.dustTex) {
      this.dustTex.dispose();
      this.dustTex = null;
    }
    this.particleMatCache.forEach((m) => m.dispose());
    this.particleMatCache.clear();
    this.projectileMatCache.forEach((m) => m.dispose());
    this.projectileMatCache.clear();
    if (this.rockMatCached) {
      this.rockMatCached.dispose();
      this.rockMatCached = null;
    }
    this.arrowGeo.dispose();
    this.boltGeo.dispose();
    this.emberGeo.dispose();
    this.rockGeo.dispose();
    this.slashGeo.dispose();
    this.weaponSpriteGeo.dispose();
    this.disposeEnvironment();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  private clearDynamicWorld(): void {
    this.enemies.forEach((en) => en.rig.dispose?.());
    disposeObject3D(this.worldGroup, this.protectedTextures);
    this.worldGroup.clear();
    if (this.portalSprite) {
      this.scene.remove(this.portalSprite);
      disposeObject3D(this.portalSprite, this.protectedTextures);
      this.portalSprite = null;
    }
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      if (p.isSprite) {
        (p.mesh.material as THREE.Material).dispose();
      }
    }
    for (const s of this.slashes) {
      this.scene.remove(s.mesh);
      (s.mesh.material as THREE.Material).dispose();
    }
    for (const pt of this.particles) {
      this.scene.remove(pt.mesh);
      if (pt.fadeMat) pt.fadeMat.dispose();
    }
    for (const b of this.boulders) {
      this.scene.remove(b.mesh);
      (b.mesh.material as THREE.Material).dispose();
      b.mesh.geometry.dispose();
    }
    this.groundSpans = [];
    this.ledges = [];
    this.movingPlatforms = [];
    this.ridingPlatform = null;
    this.spikeTraps = [];
    this.sawTraps = [];
    this.lavaPits = [];
    this.boulderSpawners = [];
    this.boulders = [];
    this.pedestals = [];
    this.enemies = [];
    this.projectiles = [];
    this.particles = [];
    this.slashes = [];
    this.barrierMesh = null;
    this.portalMesh = null;
    this.animatedWater = null;
    this.weatherPoints = null;
  }

  private makeGroundBlock(
    minX: number,
    maxX: number,
    topY: number,
    mat: THREE.Material,
    trimMat: THREE.Material
  ): void {
    const w = Math.max(0.5, maxX - minX);
    const cx = (minX + maxX) * 0.5;
    const h = 4.2;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 8.8), mat);
    mesh.position.set(cx, topY - h * 0.5, 0);
    mesh.receiveShadow = true;
    this.worldGroup.add(mesh);

    // Subtle front/back edge curbing trim for crisp 3D depth separation
    const trimF = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, 0.28), trimMat);
    trimF.position.set(cx, topY + 0.02, 4.35);
    const trimB = trimF.clone();
    trimB.position.z = -4.35;
    this.worldGroup.add(trimF, trimB);

    this.groundSpans.push({ minX, maxX, topY });
  }

  private makeLedgeBlock(
    cx: number,
    topY: number,
    w: number,
    mat: THREE.Material,
    depth = 4.0
  ): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.55, depth), mat);
    mesh.position.set(cx, topY - 0.275, 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.worldGroup.add(mesh);
    this.ledges.push({ x: cx, y: topY, w, depth, mesh });
  }

  /**
   * Builds a rideable floating stone/brass moving block for crossing long chasms.
   * Glowing hover rails clearly signal to players that the block travels back and forth.
   */
  private makeMovingPlatform(
    minX: number,
    maxX: number,
    baseY: number,
    w: number,
    speed: number,
    phase: number,
    deckMat: THREE.Material,
    ampY = 0.28
  ): void {
    const depth = 4.2;
    const group = new THREE.Group();

    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.58, depth), deckMat);
    deck.position.y = -0.29;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // Brass side rail trim so moving block stands out against any biome
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xd9a441,
      metalness: 0.8,
      roughness: 0.28,
    });
    const railF = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, 0.16, 0.22), railMat);
    railF.position.set(0, -0.06, depth * 0.5);
    const railB = railF.clone();
    railB.position.z = -depth * 0.5;
    group.add(railF, railB);

    // Glowing anti-gravity hover strip underneath
    const glowMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.9,
      roughness: 0.25,
    });
    const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.2, depth * 0.55), glowMat);
    core.position.y = -0.66;
    group.add(core);

    const startX = (minX + maxX) * 0.5 + Math.sin(phase) * ((maxX - minX) * 0.5);
    const startY = baseY + Math.cos(phase * 1.4) * ampY;
    group.position.set(startX, startY, 0);
    this.worldGroup.add(group);

    this.movingPlatforms.push({
      x: startX,
      y: startY,
      prevX: startX,
      prevY: startY,
      minX,
      maxX,
      baseY,
      ampY,
      w,
      depth,
      speed,
      phase,
      mesh: group,
      glowMat,
    });
  }

  private buildStage3D(meta: SurahStageMeta, checkpoints: AyatCheckpoint[]): void {
    const st = Math.max(1, meta.stage);
    const cfg = getBiomeConfig(st, meta.revelation);
    this.biomeCfg = cfg;
    this.cityAtmosphere = cfg.labelId;

    // Smooth gradual difficulty curve: Stage 1 easy/welcoming -> Stage 37 hard/intense
    const tDiff = Math.max(0, Math.min(1, (st - 1) / 36));
    this.enemyPowerMult = +(0.62 + tDiff * 2.18).toFixed(2);
    this.enemyDmgMult = 0.55 + tDiff * 1.45;
    this.enemySpeedMult = 0.72 + tDiff * 0.88;
    this.enemyCdMult = 1.55 - tDiff * 0.98;

    this.scene.background = new THREE.Color(cfg.fogHex);
    this.scene.fog = new THREE.FogExp2(cfg.fogHex, cfg.fogDensity);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunIntensity;
    this.fillLight.color.setHex(cfg.fillColor);
    this.fillLight.intensity = cfg.fillIntensity;

    // Significantly longer epic adventure segments between Ayat checkpoints + boss arena every stage!
    const segLen = 50 + Math.min(14, Math.floor((st - 1) / 3) * 2);
    const bossExtra = 28 + Math.min(10, Math.floor((st - 1) / 5) * 2);
    const count = Math.max(1, checkpoints.length);
    this.worldLength = 14 + count * segLen + bossExtra + 16;
    this.gateX = this.worldLength - 9;

    // Choose biome PBR ground material
    const pbrKey: 'sandstone' | 'stone' | 'wood' | 'ice' | 'grass' =
      cfg.id === 'desert'
        ? 'sandstone'
        : cfg.id === 'ice'
        ? 'ice'
        : cfg.id === 'canyon'
        ? 'stone'
        : cfg.id === 'forest'
        ? 'grass'
        : 'wood';
    // Refresh procedural PBR texture resolution if user changed Hemat <-> Seimbang/Tinggi
    if (this.currentTexSize !== this.graphicsPreset.textureSize) {
      const oldLib = this.pbrLib;
      this.currentTexSize = this.graphicsPreset.textureSize;
      this.pbrLib = this.createPbrLibrary(this.currentTexSize, this.maxAnisotropy);
      this.registerProtectedPbrTextures();
      if (this.rockMatCached) {
        this.rockMatCached.dispose();
        this.rockMatCached = null;
      }
      Object.values(oldLib).forEach((s) => disposePBRSet(s));
    }

    const useNormals = this.graphicsPreset.useNormalMaps;
    const groundPbr = this.pbrLib[pbrKey];
    const groundMat =
      cfg.id === 'ice' && this.graphicsPreset.usePhysicalMat
        ? new THREE.MeshPhysicalMaterial({
            map: groundPbr.map,
            normalMap: useNormals ? groundPbr.normalMap : undefined,
            roughnessMap: useNormals ? groundPbr.roughnessMap : undefined,
            color: cfg.groundTint,
            roughness: 0.14,
            metalness: 0.08,
            clearcoat: 1.0,
            clearcoatRoughness: 0.06,
          })
        : new THREE.MeshStandardMaterial({
            map: groundPbr.map,
            normalMap: useNormals ? groundPbr.normalMap : undefined,
            roughnessMap: useNormals ? groundPbr.roughnessMap : undefined,
            color: cfg.groundTint,
            roughness: cfg.id === 'ice' ? 0.2 : 0.78,
            metalness: cfg.id === 'ice' ? 0.14 : 0.08,
          });
    groundPbr.map.repeat.set(3, 1.5);
    groundPbr.normalMap.repeat.set(3, 1.5);
    groundPbr.roughnessMap.repeat.set(3, 1.5);

    const ledgeMat = new THREE.MeshStandardMaterial({
      map: this.pbrLib.stone.map,
      normalMap: useNormals ? this.pbrLib.stone.normalMap : undefined,
      roughnessMap: useNormals ? this.pbrLib.stone.roughnessMap : undefined,
      color: cfg.ledgeTint,
      roughness: 0.72,
      metalness: 0.12,
    });
    const bridgeMat = new THREE.MeshStandardMaterial({
      map: this.pbrLib.wood.map,
      normalMap: useNormals ? this.pbrLib.wood.normalMap : undefined,
      roughnessMap: useNormals ? this.pbrLib.wood.roughnessMap : undefined,
      color: cfg.bridgeTint,
      roughness: 0.78,
      metalness: 0.08,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: cfg.id === 'ice' ? 0x7dd3fc : cfg.id === 'forest' ? 0x4f783a : 0xd9a441,
      metalness: cfg.id === 'forest' ? 0.1 : 0.78,
      roughness: 0.28,
    });

    // Build 6-biome rich 3D scenery, sky, water & ambient weather tuned to active graphics preset
    const built = buildBiomeScenery(
      this.worldGroup,
      cfg,
      st,
      this.worldLength,
      this.pbrLib,
      this.graphicsPreset
    );
    this.animatedWater = built.animatedWater;
    this.weatherPoints = built.weatherPoints;

    // Starting safe ground leading to AYAT 1
    const firstPx = 9.0;
    this.makeGroundBlock(-6, firstPx + 3.6, 0, groundMat, trimMat);

    // Rich cyborg roster mixing ground & air enemies scaled by stage
    const groundRoster: EnemyKind[] = ['dog', 'boar', 'scorpion', 'snake', 'bull'];
    const airRoster: EnemyKind[] = ['bat', 'crow', 'vulture'];

    checkpoints.forEach((cp, idx) => {
      const px = firstPx + idx * segLen;

      // Pedestal sanctuary platform (safe flat zone for standing & reciting Ayat)
      if (idx >= 1) {
        const segStart = px - segLen + 3.6;
        const segEnd = px - 3.6;
        const span = segEnd - segStart; // ~43–57 units of adventure!

        const pattern = (idx + st) % 3;
        const airChoice = (k: number): EnemyKind => (k % 2 === 0 ? 'crow' : 'vulture');

        if (pattern === 0) {
          // Approach Run -> LONG CHASM (16.5u) with 2 Moving Blocks + Cyborg Bird overhead -> Exit Arena!
          const gapW = 16.5;
          const gapMin = segStart + span * 0.3;
          const gapMax = gapMin + gapW;
          const midX = (gapMin + gapMax) * 0.5;

          this.makeGroundBlock(segStart, gapMin, 0, groundMat, trimMat);
          this.makeGroundBlock(gapMax, px + 3.6, 0, groundMat, trimMat);

          // Optional glowing lava pit spanning the entire long chasm
          if (cfg.useLavaInGaps) {
            const pit = createLavaPitMesh(gapW, this.pbrLib.lava);
            pit.group.position.set(midX, 0, 0);
            this.worldGroup.add(pit.group);
            this.lavaPits.push({ minX: gapMin, maxX: gapMax, lavaMap: pit.lavaMap });
          }

          // Two rideable moving blocks shuttling across the long chasm
          const blockSpd = 1.05 + Math.min(0.55, st * 0.025);
          this.makeMovingPlatform(
            gapMin + 2.5,
            midX - 1.3,
            1.25,
            4.2,
            blockSpd,
            idx * 0.7,
            bridgeMat,
            0.25
          );
          this.makeMovingPlatform(
            midX + 1.3,
            gapMax - 2.5,
            1.85,
            4.2,
            blockSpd,
            idx * 0.7 + Math.PI,
            bridgeMat,
            0.35
          );

          // Retractable spike trap on approach + earlier-tier shooter scout
          this.addSpikeTrap(segStart + (gapMin - segStart) * 0.45, 0, true, idx * 1.1);
          const scoutKind = groundRoster[(idx + st + 2) % groundRoster.length];
          this.spawnEnemy(
            scoutKind,
            gapMin - 3.6,
            idx,
            segStart + 1.2,
            gapMin - 1.4
          );

          // Cyborg Bird patrolling above the long chasm & throwing stones onto players riding the blocks!
          this.spawnEnemy(airChoice(idx + st), midX, idx, gapMin + 0.5, gapMax - 0.5);

          // Exit stretch: buzzsaw + tier-locked ground cyborg guardian (shoots plasma from mouth!)
          this.addSawTrap(gapMax + 5.2, 2.9, 5.2, 'h', 1.9 + st * 0.03, idx);
          const gKind = groundRoster[(idx + st) % groundRoster.length];
          this.spawnEnemy(gKind, gapMax + 10.5, idx, gapMax + 1.5, px - 4.2);
        } else if (pattern === 1) {
          // Elevated Ledge Run + Rolling Boulder -> Wide Chasm (15u) with Moving Block + Bridge + Bird Overhead!
          const gapW = 15.0;
          const cut1 = segStart + span * 0.4;
          const cut2 = cut1 + gapW;
          const midX = (cut1 + cut2) * 0.5;

          this.makeGroundBlock(segStart, cut1, 0, groundMat, trimMat);
          this.makeGroundBlock(cut2, px + 3.6, 0, groundMat, trimMat);

          // Elevated approach stones
          this.makeLedgeBlock(segStart + 5.8, 2.1, 4.4, ledgeMat);
          this.makeLedgeBlock(segStart + 11.4, 3.1, 4.0, ledgeMat);

          // Mid-chasm safe island bridge flanked by 2 rideable moving blocks
          this.makeLedgeBlock(midX, 2.4, 3.4, ledgeMat, 4.0);
          const spd1 = 1.15 + Math.min(0.55, st * 0.025);
          this.makeMovingPlatform(
            cut1 + 2.2,
            midX - 2.6,
            1.35,
            3.8,
            spd1,
            idx * 0.9,
            bridgeMat,
            0.22
          );
          this.makeMovingPlatform(
            midX + 2.6,
            cut2 - 2.2,
            1.55,
            3.8,
            spd1,
            idx * 0.9 + Math.PI * 0.8,
            bridgeMat,
            0.3
          );

          if (cfg.useLavaInGaps) {
            const pit = createLavaPitMesh(gapW, this.pbrLib.lava);
            pit.group.position.set(midX, 0, 0);
            this.worldGroup.add(pit.group);
            this.lavaPits.push({ minX: cut1, maxX: cut2, lavaMap: pit.lavaMap });
          }

          // Spikes under elevated ledge + rolling boulder on exit runway
          this.addSpikeTrap(segStart + 8.6, 0, true, idx * 0.7);
          this.addSawTrap(midX, 4.6, 3.6, 'v', 1.85 + st * 0.03, idx + 2);
          this.boulderSpawners.push({
            spawnX: px - 5.2,
            minX: cut2 + 0.6,
            maxX: px - 4.2,
            speed: 6.2 + Math.min(3.5, st * 0.12),
            timer: 1.4,
            interval: Math.max(3.4, 5.4 - st * 0.06),
          });

          // Ground scout on approach + tier-locked guardian on exit + air cyborg bird above chasm
          const gScout = groundRoster[(idx + st + 3) % groundRoster.length];
          this.spawnEnemy(gScout, segStart + 12.2, idx, segStart + 2.0, cut1 - 1.5);
          const gKind = groundRoster[(idx * 2 + st) % groundRoster.length];
          this.spawnEnemy(gKind, cut2 + 6.5, idx, cut2 + 1.4, px - 4.2);

          // Overhead cyborg bird throwing rocks across the bridge & moving blocks
          this.spawnEnemy(airChoice(idx + st + 1), midX, idx, cut1, cut2);
        } else {
          // Grand Adventure: Approach Run -> LONG DOUBLE-BLOCK CHASM (18u) with TWO Cyborg Birds Overhead!
          const gapW = 18.0;
          const gapStart = segStart + span * 0.28;
          const gapEnd = gapStart + gapW;
          const midX = (gapStart + gapEnd) * 0.5;

          this.makeGroundBlock(segStart, gapStart, 0, groundMat, trimMat);
          this.makeGroundBlock(gapEnd, px + 3.6, 0, groundMat, trimMat);

          // Elevated landing ledge near start & end of grand chasm
          this.makeLedgeBlock(segStart + 5.5, 2.3, 4.0, ledgeMat, 4.0);
          this.makeLedgeBlock(gapEnd + 5.2, 2.5, 4.2, ledgeMat, 4.0);

          if (cfg.useLavaInGaps) {
            const pit = createLavaPitMesh(gapW, this.pbrLib.lava);
            pit.group.position.set(midX, 0, 0);
            this.worldGroup.add(pit.group);
            this.lavaPits.push({ minX: gapStart, maxX: gapEnd, lavaMap: pit.lavaMap });
          }

          // Two sturdy wide moving blocks gliding smoothly across the 18-unit grand chasm
          const spd2 = 1.0 + Math.min(0.55, st * 0.025);
          this.makeMovingPlatform(
            gapStart + 2.6,
            midX - 0.8,
            1.4,
            4.5,
            spd2,
            idx * 0.5,
            bridgeMat,
            0.35
          );
          this.makeMovingPlatform(
            midX + 0.8,
            gapEnd - 2.6,
            1.9,
            4.5,
            spd2,
            idx * 0.5 + Math.PI,
            bridgeMat,
            0.4
          );

          // Retractable spikes on both banks + horizontal saw over exit
          this.addSpikeTrap(gapStart - 3.6, 0, true, idx * 0.9);
          this.addSpikeTrap(gapEnd + 4.4, 0, true, idx * 1.4 + 1.0);
          this.addSawTrap(midX, 3.8, 5.8, 'h', 2.0 + st * 0.03, idx + 1);

          // Ground enemies: scout + tier-locked guardian (both shoot plasma from mouth!)
          const gScout = groundRoster[(idx + st) % groundRoster.length];
          this.spawnEnemy(gScout, segStart + 6.5, idx, segStart + 1.5, gapStart - 1.6);
          const gMain = groundRoster[(idx + st + 1) % groundRoster.length];
          this.spawnEnemy(gMain, gapEnd + 8.5, idx, gapEnd + 1.6, px - 4.2);

          // Two air cyborgs patrolling above the long chasm throwing stones down!
          this.spawnEnemy('crow', gapStart + gapW * 0.3, idx, gapStart + 0.5, midX + 2.0);
          this.spawnEnemy(
            st >= 2 ? 'vulture' : 'bat',
            gapStart + gapW * 0.72,
            idx,
            midX - 2.0,
            gapEnd - 0.5
          );
        }
      }

      // Pedestal mesh (Ayat scroll station)
      const pm = createPedestalMesh();
      pm.group.position.set(px, 0, 0);
      this.worldGroup.add(pm.group);

      const label =
        cp.startAyat === cp.endAyat
          ? `AYAT ${cp.startAyat}`
          : `AYAT ${cp.startAyat}–${cp.endAyat}`;
      const badge = createLabelSprite(label, 'rgba(15, 23, 42, 0.92)', '#fde68a', '#f5c451');
      badge.position.set(px, 3.75, 0);
      this.worldGroup.add(badge);

      this.pedestals.push({
        index: idx,
        x: px,
        y: 0,
        label,
        collected: false,
        mesh: pm,
        badge,
      });
    });

    // Final arena platform leading to Portal Gate
    const lastPedX = firstPx + (checkpoints.length - 1) * segLen;
    this.makeGroundBlock(lastPedX + 3.6, this.gateX + 12, 0, groundMat, trimMat);

    // Stage Boss at the end of EVERY stage guarding the Portal Gate (scales up every stage!)
    const bossX = this.gateX - 12;
    const bossMinX = Math.max(lastPedX + 7, this.gateX - 28);
    this.spawnEnemy('dragon', bossX, checkpoints.length, bossMinX, this.gateX - 3.5);

    this.totalEnemiesInStage = this.enemies.length;

    // Sequential Golden Barrier blocking unmemorized Ayat
    const barGeo = new THREE.PlaneGeometry(7.2, 8.2);
    const barMat = new THREE.MeshBasicMaterial({
      color: 0xf5c451,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.barrierMesh = new THREE.Mesh(barGeo, barMat);
    this.barrierMesh.rotation.y = Math.PI / 2;
    this.barrierMesh.position.set(firstPx + 2.35, 4.1, 0);
    this.worldGroup.add(this.barrierMesh);
    this.updateBarrierPosition();
    this.updateEnemyLocks();

    // Stage Portal Gate
    this.portalMesh = createPortalGateMesh();
    this.portalMesh.group.position.set(this.gateX, 0, 0);
    this.portalMesh.setUnlocked(false);
    this.worldGroup.add(this.portalMesh.group);

    this.portalSprite = createLabelSprite(
      'GERBANG SURAH',
      'rgba(15, 23, 42, 0.92)',
      '#cbd5e1',
      '#64748b'
    );
    this.portalSprite.position.set(this.gateX, 6.4, 0);
    this.scene.add(this.portalSprite);
  }

  private addSpikeTrap(x: number, y: number, retractable: boolean, phaseOffset: number): void {
    const t = createSpikeTrapMesh();
    t.group.position.set(x, y, 0);
    this.worldGroup.add(t.group);
    this.spikeTraps.push({
      x,
      y,
      w: 1.75,
      phaseOffset,
      retractable,
      extended: true,
      spikes: t.spikes,
      warnMat: t.warnMat,
    });
  }

  private addSawTrap(
    cx: number,
    cy: number,
    railLen: number,
    axis: 'h' | 'v',
    speed: number,
    phase: number
  ): void {
    const s = createSawTrapMesh(railLen, axis);
    s.group.position.set(cx, cy, 0);
    this.worldGroup.add(s.group);
    this.sawTraps.push({
      centerX: cx,
      centerY: cy,
      x: cx,
      y: cy,
      railLen,
      axis,
      speed,
      phase,
      radius: 0.78,
      blade: s.blade,
    });
  }

  private spawnEnemy(
    kind: EnemyKind,
    x: number,
    requiredTier: number,
    patrolMinX: number,
    patrolMaxX: number
  ): void {
    const st = this.meta?.stage ?? 1;
    const baseHp =
      kind === 'dragon'
        ? 540
        : kind === 'bull'
        ? 118
        : kind === 'boar'
        ? 76
        : kind === 'scorpion'
        ? 68
        : kind === 'vulture'
        ? 62
        : kind === 'snake'
        ? 52
        : kind === 'crow'
        ? 44
        : kind === 'bat'
        ? 38
        : 44;

    let maxHp: number;
    if (kind === 'dragon') {
      const tDiff = Math.max(0, Math.min(1, (st - 1) / 36));
      const cpFactor = 0.78 + Math.min(1.0, this.checkpoints.length * 0.08);
      maxHp = Math.max(
        20,
        Math.round(
          (240 + tDiff * 2100) *
            cpFactor *
            (this.meta?.hasBoss ? 1.28 : 1) *
            this.gameConfig.enemyHpMult *
            this.gameConfig.dragonShieldMult
        )
      );
    } else {
      maxHp = Math.max(10, Math.round(baseHp * this.enemyPowerMult * this.gameConfig.enemyHpMult));
    }
    const rig = createEnemyRig(kind, this.pbrLib.metal, this.enemySpriteCache);
    const powerScale =
      kind === 'dragon'
        ? 1.04 + Math.min(0.28, (st - 1) * 0.008)
        : 1 + Math.min(0.22, (st - 1) * 0.006);
    rig.root.scale.setScalar(powerScale);
    rig.animate({
      state: 'patrol',
      animTime: 0,
      dt: 0,
      facing: -1,
      enraged: false,
      hitFlash: false,
      shooting: false,
    });

    const flying = isFlyingEnemy(kind);
    const homeY =
      kind === 'dragon'
        ? 0.9
        : kind === 'bat'
        ? 2.8
        : kind === 'crow'
        ? 4.6
        : kind === 'vulture'
        ? 5.6
        : 0;

    rig.root.position.set(x, homeY, 0);
    this.worldGroup.add(rig.root);

    const halfW =
      (kind === 'dragon'
        ? 1.8
        : kind === 'bull'
        ? 1.25
        : kind === 'boar' || kind === 'scorpion'
        ? 1.05
        : kind === 'vulture'
        ? 0.95
        : 0.85) * powerScale;
    const height =
      (kind === 'dragon'
        ? 3.4
        : kind === 'bull'
        ? 2.4
        : kind === 'scorpion' || kind === 'snake'
        ? 1.25
        : flying
        ? 1.15
        : 1.55) * powerScale;

    const statusSprite = createLabelSprite('', 'rgba(0,0,0,0)', '#fff', '#fff');
    statusSprite.position.set(x, homeY + height + 0.9, 0);
    this.worldGroup.add(statusSprite);

    this.enemies.push({
      id: this.enemies.length + 1,
      kind,
      isFlying: flying,
      requiredTier,
      x,
      y: homeY,
      vx: 0,
      vy: 0,
      halfW,
      height,
      hp: maxHp,
      maxHp,
      facing: -1,
      patrolMinX: Math.min(patrolMinX, patrolMaxX),
      patrolMaxX: Math.max(patrolMinX, patrolMaxX),
      homeY,
      state: 'patrol',
      stateTimer: 1.2,
      cooldown: 0.9,
      hitFlash: 0,
      shootAnimTimer: 0,
      animTime: Math.random() * 6,
      alive: true,
      fireCooldown: flying ? 2.0 + Math.random() * 1.1 : 1.7 + Math.random() * 1.2,
      targetX: x,
      targetY: homeY,
      chasing: false,
      rig,
      statusSprite,
      lastBadgeKey: '',
    });
  }

  private updateBarrierPosition(): void {
    if (!this.barrierMesh) return;
    const nextUncollected = this.pedestals.find((p) => !p.collected);
    if (nextUncollected) {
      this.barrierMesh.visible = true;
      this.barrierMesh.position.x = nextUncollected.x + 2.35;
    } else {
      this.barrierMesh.visible = false;
    }
  }

  private getActiveBarrierX(): number | null {
    return this.barrierMesh && this.barrierMesh.visible
      ? this.barrierMesh.position.x
      : null;
  }

  private isBlockedByBarrier(xA: number, xB: number): boolean {
    const bx = this.getActiveBarrierX();
    if (bx === null) return false;
    return (xA <= bx && xB >= bx) || (xB <= bx && xA >= bx);
  }

  private isEnemyLocked(en: Enemy3D): boolean {
    if (en.requiredTier > this.player.weaponTier) return true;
    const bx = this.getActiveBarrierX();
    if (bx !== null && en.x >= bx - en.halfW * 0.5) return true;
    return false;
  }

  private getEnemyLockTier(en: Enemy3D): number {
    return Math.max(en.requiredTier, this.ayatCollectedCount + 1);
  }

  private updateEnemyLocks(): void {
    for (const en of this.enemies) {
      if (!en.alive) continue;
      const locked = this.isEnemyLocked(en);
      const displayTier = this.getEnemyLockTier(en);
      en.rig.setLockedVisual(locked);
      const key = locked ? `L-${displayTier}` : `H-${en.hp}-${en.maxHp}`;
      if (key !== en.lastBadgeKey) {
        en.lastBadgeKey = key;
        updateEnemySprite(en.statusSprite, locked, displayTier, en.hp, en.maxHp);
      }
    }
  }

  private updateCameraFraming(width: number, height: number): void {
    const aspect = width / Math.max(1, height);
    this.camera.aspect = aspect;
    if (aspect < 1.0) {
      this.camera.fov = 62;
      this.baseCamZ = 20.5;
    } else if (aspect < 1.45) {
      this.camera.fov = 52;
      this.baseCamZ = 16.5;
    } else {
      this.camera.fov = 46;
      this.baseCamZ = 14.4;
    }
    this.camZ = this.baseCamZ;
    this.camera.updateProjectionMatrix();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.updateCameraFraming(width, height);
    this.renderer.setSize(width, height);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      if (this.phase === 'PLAYING') e.preventDefault();
    }
    if (this.phase !== 'PLAYING') return;
    sfx.unlock();
    this.keys.add(k);

    if (k === 'w' || k === 'arrowup' || k === ' ') {
      this.player.jumpBuffer = 0.14;
    } else if (k === 'j' || k === 'z' || k === 'f') {
      this.tryAttack();
    } else if (k === 'k' || k === 'shift' || k === 'x') {
      this.tryDash();
    } else if (k === 'e' || k === 'enter') {
      this.triggerInteract();
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.key.toLowerCase());
  }

  private tryDash(): void {
    if (this.player.dashCooldown > 0 || this.player.dashTimer > 0) return;
    this.player.dashTimer = 0.19;
    this.player.dashCooldown = 0.92;
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.25);
    sfx.dash();
    this.spawnBurst(this.player.x, this.player.y + 1.0, 0, 0x34d399, 10, 6);
  }

  private tryAttack(): void {
    if (this.player.attackCooldown > 0) return;
    if (this.player.weapon === 'none') {
      this.showToast('Ayat 1 dulu');
      return;
    }

    const w = this.player.weapon;
    const lv = this.player.weaponLevel;
    const stageBonus = 1 + Math.max(0, (this.meta?.stage ?? 1) - 1) * 0.055;
    const dmgMult = this.gameConfig.playerDamageMult;
    this.player.attackTimer = 0.22;

    if (w === 'pisau') {
      const wc = this.gameConfig.weapons.pisau;
      this.player.attackCooldown = wc.cooldown;
      sfx.pisau();
      this.performMelee(wc.rangeOrSpeed, Math.max(1, Math.round(wc.damage * stageBonus * dmgMult)));
      this.spawnSlash(0xe2e8f0, 1.05);
    } else if (w === 'pedang') {
      const wc = this.gameConfig.weapons.pedang;
      this.player.attackCooldown = wc.cooldown;
      sfx.pedang();
      this.performMelee(wc.rangeOrSpeed, Math.max(1, Math.round(wc.damage * stageBonus * dmgMult)));
      this.spawnSlash(0xfde047, 1.48);
    } else if (w === 'panah') {
      const wc = this.gameConfig.weapons.panah;
      this.player.attackCooldown = wc.cooldown;
      sfx.panah();
      this.spawnProjectile(
        true,
        this.player.facing * wc.rangeOrSpeed,
        0.6,
        Math.max(1, Math.round(wc.damage * stageBonus * dmgMult)),
        0xfbbf24,
        1,
        'arrow'
      );
    } else if (w === 'pistol') {
      const wc = this.gameConfig.weapons.pistol;
      this.player.attackCooldown = Math.max(0.08, wc.cooldown - (lv - 1) * 0.02);
      sfx.pistol();
      const dmg = Math.max(1, Math.round((wc.damage + (lv - 1) * 12) * stageBonus * dmgMult));
      this.spawnProjectile(
        true,
        this.player.facing * wc.rangeOrSpeed,
        0,
        dmg,
        0x34d399,
        1 + Math.floor(lv / 2),
        'bolt'
      );
      this.shakeAmp = Math.max(this.shakeAmp, 0.09);
    }
  }

  private performMelee(range: number, damage: number): void {
    const minX = this.player.facing === 1 ? this.player.x - 0.3 : this.player.x - range;
    const maxX = this.player.facing === 1 ? this.player.x + range : this.player.x + 0.3;

    for (const en of this.enemies) {
      if (!en.alive) continue;
      if (
        en.x + en.halfW >= minX &&
        en.x - en.halfW <= maxX &&
        Math.abs(en.y + en.height * 0.45 - (this.player.y + 1.1)) < 2.8
      ) {
        this.hitEnemy(en, damage);
      }
    }
  }

  private hitEnemy(en: Enemy3D, damage: number): void {
    if (this.isEnemyLocked(en) || this.isBlockedByBarrier(en.x, this.player.x)) {
      sfx.armorDeflect();
      this.spawnBurst(en.x - this.player.facing * en.halfW * 0.6, en.y + en.height * 0.5, 0.4, 0x60a5fa, 12, 7);
      this.shakeAmp = Math.max(this.shakeAmp, 0.14);
      en.hitFlash = 0.08;
      en.rig.setFlash(true);
      if (this.armorWarnCooldown <= 0) {
        this.armorWarnCooldown = 1.1;
        this.showToast(`Butuh Ayat ${this.getEnemyLockTier(en)}`);
      }
      return;
    }

    en.hp = Math.max(0, en.hp - damage);
    en.hitFlash = 0.12;
    en.rig.setFlash(true);
    this.hitstopTimer = 0.03;
    this.shakeAmp = Math.max(this.shakeAmp, en.kind === 'dragon' ? 0.28 : 0.17);
    sfx.hit(en.kind === 'bull' || en.kind === 'dragon');
    this.spawnBurst(en.x, en.y + en.height * 0.5, 0.3, 0xfbbf24, 10, 6);

    if (en.hp <= 0) {
      en.alive = false;
      en.rig.root.visible = false;
      en.statusSprite.visible = false;
      this.defeatedCount += 1;
      const st = Math.max(1, this.meta?.stage ?? 1);
      const pts =
        en.kind === 'dragon'
          ? 600 + st * 40
          : en.kind === 'bull'
          ? 260
          : en.kind === 'scorpion' || en.kind === 'vulture'
          ? 190
          : 130;
      this.score += pts;
      this.callbacks.onScoreChange(this.score);
      this.callbacks.onEnemyDefeated(en.kind);
      sfx.enemyDefeat();
      this.spawnBurst(en.x, en.y + en.height * 0.5, 0, 0xf97316, en.kind === 'dragon' ? 38 : 20, 10);
      this.spawnBurst(en.x, en.y + en.height * 0.5, 0, 0xfde047, 14, 8);
      // Reward every defeated cyborg by refilling Umar's HP to 100% + bonus shield energy!
      this.player.hp = this.player.maxHp;
      this.player.shieldEnergy = Math.min(100, this.player.shieldEnergy + 35);
      this.spawnBurst(this.player.x, this.player.y + 1.25, 0.2, 0x34d399, 18, 7.5);
      this.spawnBurst(this.player.x, this.player.y + 1.35, 0.2, 0xa7f3d0, 12, 6);
      sfx.wordMatch();
      if (en.kind === 'dragon') {
        if (this.ayatCollectedCount >= this.pedestals.length) {
          this.unlockPortalGate();
          sfx.weaponUpgrade();
          this.spawnBurst(this.gateX, 3.0, 0, 0xfde047, 30, 12);
          this.showToast('MasyaAllah! Raja Tumbang! Gerbang Terbuka!');
        } else {
          this.showToast('Luar Biasa! Raja Tumbang!');
        }
      } else {
        this.showToast('Hebat! Darah Penuh!');
      }
    } else {
      this.updateEnemyLocks();
    }
  }

  private damagePlayer(amount: number, knockDir: number, bypassShield = false): void {
    if (this.phase !== 'PLAYING') return;
    if (this.adminInvincible) {
      this.player.hp = this.player.maxHp;
      if (this.player.shieldHitCooldown <= 0) {
        this.player.shieldHitCooldown = 0.28;
        this.spawnBurst(this.player.x, this.player.y + 1.25, 0.3, 0xfde047, 8, 5.5);
        sfx.armorDeflect();
      }
      return;
    }
    if (!bypassShield && this.player.shieldActive) {
      if (this.player.shieldHitCooldown <= 0) {
        this.player.shieldHitCooldown = 0.22;
        this.player.shieldEnergy = Math.max(0, this.player.shieldEnergy - 10);
        this.player.vx = knockDir * 3.0;
        this.shakeAmp = Math.max(this.shakeAmp, 0.12);
        sfx.armorDeflect();
        this.spawnBurst(this.player.x + knockDir * -0.9, this.player.y + 1.25, 0.35, 0x38bdf8, 12, 7);
        this.spawnBurst(this.player.x + knockDir * -0.9, this.player.y + 1.25, 0.35, 0xfde047, 8, 6);
        if (this.player.shieldEnergy <= 1) {
          this.player.shieldActive = false;
          this.shieldGroup.visible = false;
          this.showToast('Tameng Habis!');
        }
      }
      return;
    }
    if (this.player.invulnTimer > 0) return;
    this.player.hp = Math.max(0, this.player.hp - amount);
    this.player.invulnTimer = 0.95;
    this.player.hitFlash = 0.22;
    this.player.vx = knockDir * 8.2;
    this.player.vy = 8.4;
    this.player.grounded = false;
    this.shakeAmp = Math.max(this.shakeAmp, 0.34);
    this.playerRig.setFlash(true);
    sfx.playerHurt();
    this.spawnBurst(this.player.x, this.player.y + 1.2, 0.3, 0xef4444, 14, 7);

    if (this.player.hp <= 0) {
      sfx.gameOver();
      this.phase = 'GAME_OVER';
      this.emitHud();
    }
  }

  private spawnSlash(colorHex: number, scale: number): void {
    if (this.playerRig.hasCombinedWeaponSheet()) return;
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.slashGeo, mat);
    mesh.scale.setScalar(scale);
    mesh.position.set(this.player.x + this.player.facing * 1.1, this.player.y + 1.3, 0.45);
    mesh.rotation.y = this.player.facing === 1 ? 0 : Math.PI;
    this.scene.add(mesh);
    this.slashes.push({ mesh, life: 0.16, maxLife: 0.16 });
  }

  private getProjectileMat(colorHex: number, emissiveHex: number, emissiveIntensity: number): THREE.MeshStandardMaterial {
    const key = `${colorHex}-${emissiveHex}-${emissiveIntensity.toFixed(1)}`;
    let mat = this.projectileMatCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: emissiveHex,
        emissiveIntensity,
        roughness: 0.2,
      });
      this.projectileMatCache.set(key, mat);
    }
    return mat;
  }

  private spawnProjectile(
    fromPlayer: boolean,
    vx: number,
    vy: number,
    damage: number,
    colorHex: number,
    pierce: number,
    kind: 'arrow' | 'bolt' | 'ember'
  ): void {
    const sx = this.player.x + this.player.facing * 0.9;
    const sy = this.player.y + 1.32;
    const spriteFrame =
      fromPlayer && kind === 'arrow' ? this.playerRig.getArrowProjectile() : null;

    if (spriteFrame) {
      const spriteMat = new THREE.MeshBasicMaterial({
        map: spriteFrame.tex,
        transparent: true,
        alphaTest: 0.06,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(this.weaponSpriteGeo, spriteMat);
      const targetW = 1.65;
      const targetH = targetW / spriteFrame.aspect;
      mesh.scale.set(vx >= 0 ? targetW : -targetW, targetH, 1);
      mesh.position.set(sx, sy, 0.09);
      mesh.renderOrder = 45;
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        x: sx,
        y: sy,
        vx,
        vy,
        radius: 0.24,
        damage,
        fromPlayer,
        life: 2.2,
        pierce,
        isSprite: true,
      });
      return;
    }

    const mat = this.getProjectileMat(colorHex, colorHex, 2.2);
    const geo = kind === 'arrow' ? this.arrowGeo : kind === 'ember' ? this.emberGeo : this.boltGeo;
    const mesh = new THREE.Mesh(geo, mat);
    if (kind === 'arrow') {
      mesh.rotation.z = vx >= 0 ? -Math.PI / 2 : Math.PI / 2;
    }
    mesh.position.set(sx, sy, 0);
    this.scene.add(mesh);
    this.projectiles.push({
      mesh,
      x: sx,
      y: sy,
      vx,
      vy,
      radius: kind === 'ember' ? 0.35 : 0.24,
      damage,
      fromPlayer,
      life: 2.2,
      pierce,
    });
  }

  private spawnEnemyEmber(en: Enemy3D): void {
    const st = Math.max(1, this.meta?.stage ?? 1);
    const tDiff = Math.max(0, Math.min(1, (st - 1) / 36));
    const enraged = en.hp < en.maxHp * 0.5;
    const shotCount = enraged
      ? st >= 28
        ? 5
        : st >= 16
        ? 4
        : st >= 8
        ? 3
        : st >= 3
        ? 2
        : 1
      : st >= 24
      ? 3
      : st >= 10
      ? 2
      : 1;
    const dx = this.player.x - en.x;
    const dy = this.player.y + 1.2 - (en.y + 2.2);
    const baseAngle = Math.atan2(dy, dx);
    const spd = 9.0 + tDiff * 10.5 + (enraged ? 1.5 : 0);
    const dmg = Math.max(
      1,
      Math.round((8 + tDiff * 24) * (enraged ? 1.15 : 1) * this.gameConfig.enemyDamageMult)
    );
    const sx = en.x + en.facing * 2.1;
    const sy = en.y + 2.3;
    const spreadStep = 0.17;

    for (let i = 0; i < shotCount; i++) {
      const offset = (i - (shotCount - 1) * 0.5) * spreadStep;
      const angle = baseAngle + offset;
      const mat = this.getProjectileMat(
        enraged ? 0xff2a55 : 0xff6b22,
        enraged ? 0xdc2626 : 0xff4500,
        enraged ? 3.0 : 2.6
      );
      const mesh = new THREE.Mesh(this.emberGeo, mat);
      mesh.position.set(sx, sy, 0);
      this.scene.add(mesh);
      this.projectiles.push({
        mesh,
        x: sx,
        y: sy,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        radius: enraged ? 0.44 : 0.4,
        damage: dmg,
        fromPlayer: false,
        life: 3.4,
        pierce: 1,
      });
    }
    en.shootAnimTimer = 0.45;
    sfx.dragonRoar();
  }

  /** Ground cyborg fires a distinct glowing plasma/venom shot directly from its mouth */
  private spawnGroundMouthShot(en: Enemy3D): void {
    en.shootAnimTimer = 0.24;
    const colorHex =
      en.kind === 'scorpion'
        ? 0x22c55e
        : en.kind === 'snake'
        ? 0x84cc16
        : en.kind === 'bull'
        ? 0xef4444
        : en.kind === 'boar'
        ? 0xf97316
        : 0xf43f5e;
    const isHeavy = en.kind === 'bull';
    const isVenom = en.kind === 'scorpion';
    const spd =
      (en.kind === 'snake' ? 12.8 : en.kind === 'dog' ? 11.8 : isHeavy ? 10.4 : 11.2) *
      Math.min(1.4, this.enemySpeedMult);
    const sx = en.x + en.facing * (en.halfW + 0.25);
    const sy = en.y + (en.kind === 'snake' ? 0.62 : en.kind === 'scorpion' ? 0.8 : en.height * 0.58);

    const mat = this.getProjectileMat(colorHex, colorHex, 2.5);
    const mesh = new THREE.Mesh(isHeavy ? this.emberGeo : this.boltGeo, mat);
    if (!isHeavy) mesh.scale.set(1.25, 0.9, 0.9);
    mesh.position.set(sx, sy, 0);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      x: sx,
      y: sy,
      vx: en.facing * spd,
      vy: isVenom ? 2.6 : Math.max(-2.2, Math.min(2.2, (this.player.y + 1.0 - sy) * 0.35)),
      radius: isHeavy ? 0.34 : 0.24,
      damage: Math.max(
        1,
        Math.round((isHeavy ? 14 : 10) * this.enemyDmgMult * this.gameConfig.enemyDamageMult)
      ),
      fromPlayer: false,
      life: 2.5,
      pierce: 1,
      gravity: isVenom ? 9.5 : 0,
    });

    this.spawnBurst(sx, sy, 0, colorHex, 6, 4.5);
    sfx.enemyShot();
  }

  /** Air cyborg drops/throws a spinning textured stone rock down toward Umar */
  private spawnAirRockDrop(en: Enemy3D): void {
    const sx = en.x;
    const sy = en.y - 0.35;
    const dx = this.player.x - sx;
    const vx = Math.max(-5.2, Math.min(5.2, dx * 0.85));

    if (!this.rockMatCached) {
      this.rockMatCached = new THREE.MeshStandardMaterial({
        map: this.pbrLib.stone.map,
        normalMap: this.graphicsPreset.useNormalMaps ? this.pbrLib.stone.normalMap : undefined,
        roughnessMap: this.graphicsPreset.useNormalMaps ? this.pbrLib.stone.roughnessMap : undefined,
        color: 0xa8a29e,
        roughness: 0.88,
        metalness: 0.08,
      });
    }
    const mesh = new THREE.Mesh(this.rockGeo, this.rockMatCached);
    mesh.castShadow = this.graphicsPreset.shadows !== 'off';
    mesh.position.set(sx, sy, 0);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      x: sx,
      y: sy,
      vx,
      vy: -1.4,
      radius: 0.4,
      damage: Math.max(
        1,
        Math.round((en.kind === 'vulture' ? 14 : 11) * this.enemyDmgMult * this.gameConfig.enemyDamageMult)
      ),
      fromPlayer: false,
      life: 3.4,
      pierce: 1,
      gravity: 23,
      spin: true,
      isRock: true,
    });

    this.spawnBurst(sx, sy, 0, 0xd6d3d1, 5, 3.2);
    sfx.rockDrop();
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed: number
  ): void {
    const maxP = this.graphicsPreset.maxParticles;
    if (this.particles.length >= maxP) return;
    const scaledCount = Math.max(1, Math.round(count * this.graphicsPreset.particleBurstScale));
    const spawnCount = Math.min(scaledCount, maxP - this.particles.length);
    let mat = this.particleMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.particleMatCache.set(colorHex, mat);
    }
    for (let i = 0; i < spawnCount; i++) {
      const m = new THREE.Mesh(this.particleGeo, mat);
      const scale0 = 0.55 + Math.random() * 0.9;
      m.scale.setScalar(scale0);
      m.position.set(x, y, z);
      this.scene.add(m);
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.75) * speed;
      this.particles.push({
        mesh: m,
        vx: Math.cos(ang) * spd,
        vy: Math.abs(Math.sin(ang)) * spd + 1.8,
        vz: (Math.random() - 0.5) * spd * 0.8,
        life: 0.35 + Math.random() * 0.35,
        maxLife: 0.7,
        gravity: 15,
        scale0,
      });
    }
  }

  private getSoftDustTexture(): THREE.CanvasTexture {
    if (this.dustTex) return this.dustTex;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 3, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.5, 'rgba(255, 255, 255, 0.38)');
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    this.dustTex = new THREE.CanvasTexture(c);
    this.dustTex.colorSpace = THREE.SRGBColorSpace;
    return this.dustTex;
  }

  /** Spawns soft fading desert sand dust puffs beneath Umar's boots. */
  private spawnDustPuffs(
    x: number,
    y: number,
    colorHex: number,
    count: number,
    vxMin: number,
    vxMax: number,
    vyMin: number,
    vyMax: number,
    baseScale = 0.85
  ): void {
    const maxP = this.graphicsPreset.maxParticles;
    if (this.particles.length >= maxP) return;
    const scaledCount = Math.max(1, Math.round(count * this.graphicsPreset.particleBurstScale));
    const spawnCount = Math.min(scaledCount, maxP - this.particles.length);
    const dustMap = this.getSoftDustTexture();

    for (let i = 0; i < spawnCount; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: dustMap,
        color: colorHex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const m = new THREE.Mesh(this.dustGeo, mat);
      const scale0 = baseScale * (0.78 + Math.random() * 0.45);
      m.scale.setScalar(scale0);
      m.position.set(x + (Math.random() - 0.5) * 0.22, y + Math.random() * 0.08, 0.06 + Math.random() * 0.06);
      this.scene.add(m);
      const maxLife = 0.32 + Math.random() * 0.16;
      this.particles.push({
        mesh: m,
        vx: vxMin + Math.random() * (vxMax - vxMin),
        vy: vyMin + Math.random() * (vyMax - vyMin),
        vz: (Math.random() - 0.5) * 0.5,
        life: maxLife,
        maxLife,
        gravity: 1.6,
        scale0,
        isDust: true,
        fadeMat: mat,
      });
    }
  }

  private showToast(text: string): void {
    this.toastText = text;
    this.toastTimer = 1.4;
  }

  private findNearPedestalIndex(): number | null {
    for (const ped of this.pedestals) {
      if (!ped.collected && Math.abs(this.player.x - ped.x) < 2.4) {
        return ped.index;
      }
    }
    return null;
  }

  private isNearGate(): boolean {
    return Math.abs(this.player.x - this.gateX) < 3.2;
  }

  private loop(ts: number): void {
    if (this.disposed || this.contextLost) return;
    if (this.isTabHidden) {
      this.lastTs = ts;
      this.scheduleNextFrame();
      return;
    }
    const rawDt = (ts - this.lastTs) / 1000;
    this.lastTs = ts;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    // Automatic FPS safety guard for non-manual users so weak devices never stay stuck lagging
    if (
      !this.isSoftwareGl &&
      !this.isManualQuality &&
      this.phase === 'PLAYING' &&
      this.graphicsQuality !== 'low'
    ) {
      if (this.fpsWatchCooldown > 0) {
        this.fpsWatchCooldown -= dt;
      } else {
        this.fpsSampleSum += rawDt;
        this.fpsSampleCount += 1;
        if (this.fpsSampleSum >= 3.0 && this.fpsSampleCount >= 18) {
          const avgFps = this.fpsSampleCount / this.fpsSampleSum;
          this.fpsSampleSum = 0;
          this.fpsSampleCount = 0;
          if (avgFps < 23) {
            const nextTier: GraphicsQuality = this.graphicsQuality === 'high' ? 'medium' : 'low';
            this.setGraphicsQuality(nextTier, false);
            this.callbacks.onGraphicsAutoAdjust?.(nextTier);
            this.showToast(`Grafik: ${GRAPHICS_PRESETS[nextTier].label}`);
          } else {
            this.fpsWatchCooldown = 4.0;
          }
        }
      }
    }

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else if (this.phase === 'PLAYING') {
      this.worldTime += dt;
      this.stageTimerSec += dt;
      this.updateSimulation(dt);
    } else {
      this.worldTime += dt * 0.6;
      this.updateIdleVisuals(dt);
    }

    try {
      this.renderer.render(this.scene, this.camera);
    } catch {
      // Guard transient driver render errors without crashing game loop
    }

    this.hudTimer += dt;
    if (this.hudTimer >= 0.09) {
      this.hudTimer = 0;
      this.emitHud();
    }

    this.afterDraw(() => this.loop(performance.now()));
  }

  private updateEnvironmentAnimations(dt: number): void {
    // Animate reflective river/lake water ripple scroll
    if (this.animatedWater) {
      const mat = this.animatedWater.material as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.offset.x += dt * 0.06;
        mat.map.offset.y += dt * 0.025;
      }
      if (this.graphicsPreset.useWaterNormalScroll && mat.normalMap) {
        mat.normalMap.offset.x -= dt * 0.045;
      }
    }
    // Animate glowing magma lava pits
    for (const pit of this.lavaPits) {
      pit.lavaMap.offset.x += dt * 0.08;
      pit.lavaMap.offset.y += dt * 0.03;
    }
    // Drift biome weather particles (skipped in Hemat mode)
    if (this.weatherPoints && this.weatherPoints.visible && this.biomeCfg) {
      const pos = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      const dy = this.biomeCfg.particleDriftY * dt;
      const dx = this.biomeCfg.particleDriftX * dt;
      for (let i = 0; i < pos.count; i++) {
        let nx = pos.getX(i) + dx;
        let ny = pos.getY(i) + dy;
        if (ny < -1.5) ny = 13.5;
        if (ny > 14) ny = -1;
        if (nx < -12) nx = this.worldLength + 18;
        if (nx > this.worldLength + 20) nx = -10;
        pos.setXY(i, nx, ny);
      }
      pos.needsUpdate = true;
    }
  }

  private updateIdleVisuals(dt: number): void {
    this.updateEnvironmentAnimations(dt);
    const targetCamX =
      this.phase === 'TITLE' ? 5 + Math.sin(this.worldTime * 0.25) * 4 : this.player.x + 2;
    this.camX = THREE.MathUtils.damp(this.camX, targetCamX, 3.0, dt);
    this.camera.position.set(this.camX, 5.4, this.camZ);
    this.camera.lookAt(this.camX, 2.1, 0);

    for (const ped of this.pedestals) {
      ped.mesh.scroll.rotation.y += dt * 1.4;
      ped.mesh.halo.rotation.z += dt * 1.1;
      ped.mesh.scroll.position.y = 1.95 + Math.sin(this.worldTime * 2.5 + ped.index) * 0.16;
    }
    if (this.portalMesh && this.gateUnlocked) {
      this.portalMesh.ring.rotation.x += dt * 2.2;
    }

    // Keep Umar breathing & scarf fluttering gracefully in idle/title/recitation backdrops (3/4 camera-facing)
    this.playerRig.root.position.set(this.player.x, this.player.y, 0);
    this.playerRig.animate({
      time: this.worldTime,
      dt,
      animPhase: this.player.animPhase,
      facing: this.player.facing,
      speedMag: 0,
      vy: 0,
      grounded: true,
      jumpsLeft: 2,
      dashTimer: 0,
      attackTimer: 0,
      shieldActive: false,
      nearScroll: this.findNearPedestalIndex() !== null && this.phase === 'RECITE_AYAT',
      collectTimer: 0,
      squashY: 1,
      hasWeapon: this.player.weapon !== 'none',
      weaponKind: this.player.weapon,
    });
  }

  private updateSimulation(dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastText = null;
    }
    if (this.armorWarnCooldown > 0) this.armorWarnCooldown -= dt;

    this.updateEnvironmentAnimations(dt);

    // 0) Update rideable moving blocks over long chasms BEFORE player physics
    for (const plat of this.movingPlatforms) {
      plat.prevX = plat.x;
      plat.prevY = plat.y;
      const midX = (plat.minX + plat.maxX) * 0.5;
      const halfSpan = (plat.maxX - plat.minX) * 0.5;
      plat.x = midX + Math.sin(this.worldTime * plat.speed + plat.phase) * halfSpan;
      plat.y = plat.baseY + Math.cos(this.worldTime * plat.speed * 1.4 + plat.phase) * plat.ampY;
      plat.mesh.position.set(plat.x, plat.y, 0);
      plat.glowMat.emissiveIntensity = 1.65 + Math.sin(this.worldTime * 5 + plat.phase) * 0.35;
    }

    // Carry player smoothly with whichever moving block they are standing on
    if (this.ridingPlatform) {
      this.player.x += this.ridingPlatform.x - this.ridingPlatform.prevX;
      this.player.y += this.ridingPlatform.y - this.ridingPlatform.prevY;
    }

    // 1) Player movement (with subtle slick momentum on Ice biome)
    const left = this.keys.has('a') || this.keys.has('arrowleft') || this.virtualLeft;
    const right = this.keys.has('d') || this.keys.has('arrowright') || this.virtualRight;
    const moveDir = (right ? 1 : 0) - (left ? 1 : 0);
    const isIce = Boolean(this.biomeCfg?.isSlipperyIce);

    if (this.player.dashTimer > 0) {
      this.player.dashTimer -= dt;
      this.player.vx = this.player.facing * DASH_SPEED;
    } else if (this.player.hitFlash < 0.08) {
      if (moveDir !== 0) {
        this.player.facing = moveDir as 1 | -1;
        this.player.vx = THREE.MathUtils.damp(
          this.player.vx,
          moveDir * PLAYER_SPEED,
          isIce ? 7 : 16,
          dt
        );
      } else {
        this.player.vx = THREE.MathUtils.damp(this.player.vx, 0, isIce ? 4.2 : 18, dt);
      }
    }

    if (this.player.dashCooldown > 0) this.player.dashCooldown -= dt;
    if (this.player.attackCooldown > 0) this.player.attackCooldown -= dt;
    if (this.player.attackTimer > 0) this.player.attackTimer -= dt;
    if (this.player.invulnTimer > 0) this.player.invulnTimer -= dt;
    if (this.player.shieldHitCooldown > 0) this.player.shieldHitCooldown -= dt;
    if (this.player.hitFlash > 0) {
      this.player.hitFlash -= dt;
      if (this.player.hitFlash <= 0) this.playerRig.setFlash(false);
    }

    // Update Shield / Armor energy & 3D glowing dome animation
    const shieldKeyHeld =
      this.virtualShield || this.keys.has('c') || this.keys.has('l') || this.keys.has('q');
    if (shieldKeyHeld && this.player.shieldEnergy > 2) {
      this.player.shieldActive = true;
      this.player.shieldEnergy = Math.max(0, this.player.shieldEnergy - dt * 18);
      if (this.player.shieldEnergy <= 0.5) {
        this.player.shieldActive = false;
      }
    } else {
      this.player.shieldActive = false;
      this.player.shieldEnergy = Math.min(100, this.player.shieldEnergy + dt * 36);
    }
    this.shieldGroup.visible = this.player.shieldActive;
    if (this.player.shieldActive) {
      this.shieldDomeMat.opacity = 0.2 + Math.sin(this.worldTime * 11) * 0.08;
      this.shieldRing.rotation.z += dt * 4.5;
      this.shieldRing.rotation.x += dt * 2.2;
    }

    // Coyote time & jump buffer (supports crisp double-jump over chasms!)
    if (this.player.grounded) {
      this.player.coyoteTimer = 0.12;
      this.player.jumpsLeft = 2;
    } else {
      this.player.coyoteTimer = Math.max(0, this.player.coyoteTimer - dt);
    }
    if (this.player.jumpBuffer > 0) {
      this.player.jumpBuffer -= dt;
      if (this.player.coyoteTimer > 0 || this.player.jumpsLeft > 0) {
        this.player.vy = this.player.coyoteTimer > 0 ? JUMP_VEL : JUMP_VEL * 0.9;
        this.player.grounded = false;
        this.player.coyoteTimer = 0;
        this.player.jumpsLeft = Math.max(0, this.player.jumpsLeft - 1);
        this.player.jumpBuffer = 0;
        this.player.squashY = 1.24;
        sfx.jump();
        this.spawnBurst(this.player.x, this.player.y + 0.1, 0, this.biomeCfg?.dustFootColor ?? 0xfde68a, 6, 3.5);
      }
    }

    // Gravity & position integration
    const prevY = this.player.y;
    this.player.vy -= GRAVITY * dt;
    this.player.x += this.player.vx * dt;
    this.player.y += this.player.vy * dt;

    // Moving platform top collisions (checked first so player rides seamlessly!)
    const wasGrounded = this.player.grounded;
    const preLandVy = this.player.vy;
    let landed = false;
    let nextRiding: MovingPlatform3D | null = null;
    if (this.player.vy <= 0.25) {
      for (const plat of this.movingPlatforms) {
        if (Math.abs(this.player.x - plat.x) <= plat.w * 0.5 + PLAYER_HALF_W * 0.72) {
          if (prevY >= plat.prevY - 0.3 && this.player.y <= plat.y + 0.16) {
            this.player.y = plat.y;
            this.player.vy = 0;
            landed = true;
            nextRiding = plat;
            break;
          }
        }
      }
    }

    // Ledge top collisions
    if (!landed && this.player.vy <= 0) {
      for (const l of this.ledges) {
        if (Math.abs(this.player.x - l.x) <= l.w * 0.5 + PLAYER_HALF_W * 0.65) {
          if (prevY >= l.y - 0.18 && this.player.y <= l.y) {
            this.player.y = l.y;
            this.player.vy = 0;
            landed = true;
            break;
          }
        }
      }
    }

    // Segmented ground spans (gaps act as real chasms!)
    if (!landed && this.player.vy <= 0) {
      for (const span of this.groundSpans) {
        if (this.player.x >= span.minX - 0.25 && this.player.x <= span.maxX + 0.25) {
          if (prevY >= span.topY - 0.24 && this.player.y <= span.topY) {
            this.player.y = span.topY;
            this.player.vy = 0;
            landed = true;
            // Record safe respawn spot away from edges
            if (this.player.x > span.minX + 1.0 && this.player.x < span.maxX - 1.0) {
              this.player.lastSafeX = this.player.x;
              this.player.lastSafeY = span.topY;
            }
            break;
          }
        }
      }
    }

    // Universal landing squash & left-right soft sand dust spray across all platforms
    if (!wasGrounded && landed && preLandVy < -2.0) {
      this.player.squashY = THREE.MathUtils.clamp(
        0.89 - Math.min(0.17, Math.abs(preLandVy) * 0.009),
        0.72,
        0.89
      );
      const dustCol = this.biomeCfg?.dustFootColor ?? 0xf3dfb2;
      this.spawnDustPuffs(this.player.x - 0.18, this.player.y + 0.08, dustCol, 3, -4.0, -1.6, 0.5, 1.7, 1.05);
      this.spawnDustPuffs(this.player.x + 0.18, this.player.y + 0.08, dustCol, 3, 1.6, 4.0, 0.5, 1.7, 1.05);
    }

    this.player.grounded = landed;
    this.ridingPlatform = nextRiding;

    // Falling into chasm / lava / water pit -> damage & safe respawn
    if (this.player.y < -2.3) {
      const inLava = this.lavaPits.some(
        (p) => this.player.x >= p.minX - 0.5 && this.player.x <= p.maxX + 0.5
      );
      this.spawnBurst(
        this.player.x,
        -1.6,
        0,
        inLava ? 0xff5511 : 0x7dd3fc,
        18,
        8
      );
      this.player.x = this.player.lastSafeX;
      this.player.y = this.player.lastSafeY + 1.2;
      this.player.vx = 0;
      this.player.vy = 0;
      this.ridingPlatform = null;
      const tDiffFall = Math.max(0, Math.min(1, ((this.meta?.stage ?? 1) - 1) / 36));
      this.damagePlayer(
        Math.round((inLava ? 10 : 7) + tDiffFall * (inLava ? 16 : 12)),
        -1,
        true
      );
    }

    // Clamp world bounds + strict Golden Barrier for unmemorized Ayat
    this.player.x = Math.max(-4, Math.min(this.gateX + 1.5, this.player.x));
    const nextUncollected = this.pedestals.find((p) => !p.collected);
    if (nextUncollected) {
      const limitX = nextUncollected.x + 1.85;
      if (this.player.x > limitX) {
        this.player.x = limitX;
        this.player.vx = Math.min(0, this.player.vx);
      }
    }

    // Stride-synced soft sand puffs & step SFX when running
    const speedMag = Math.abs(this.player.vx);
    if (this.footDustTimer > 0) this.footDustTimer -= dt;
    if (this.player.grounded && speedMag > 3.5) {
      this.stepSfxTimer -= dt;
      if (this.stepSfxTimer <= 0) {
        this.stepSfxTimer = 0.25;
        sfx.step();
      }
    } else {
      this.stepSfxTimer = 0.05;
    }

    // Rising lava ember sparks above magma pits near camera
    this.lavaEmberTimer -= dt;
    if (this.lavaEmberTimer <= 0) {
      this.lavaEmberTimer = 0.28;
      for (const pit of this.lavaPits) {
        if (Math.abs((pit.minX + pit.maxX) * 0.5 - this.player.x) < 28) {
          const ex = pit.minX + Math.random() * (pit.maxX - pit.minX);
          this.spawnBurst(ex, -1.8, (Math.random() - 0.5) * 3, 0xff9a3c, 1, 3.2);
        }
      }
    }

    // 2) Dynamic Traps: Retractable Spikes, Buzzsaws, Rolling Boulders
    for (const trap of this.spikeTraps) {
      if (trap.retractable) {
        const cycle = (this.worldTime * 0.85 + trap.phaseOffset) % 3.2;
        if (cycle < 1.35) {
          // Retracted safely below plate
          trap.spikes.position.y = THREE.MathUtils.damp(trap.spikes.position.y, -0.78, 12, dt);
          trap.warnMat.emissiveIntensity = 0.15;
          trap.extended = false;
        } else if (cycle < 1.85) {
          // Warning glow before thrusting up
          trap.spikes.position.y = THREE.MathUtils.damp(trap.spikes.position.y, -0.45, 14, dt);
          trap.warnMat.emissiveIntensity = 2.2;
          trap.extended = false;
        } else {
          // Fully extended dangerous spikes!
          trap.spikes.position.y = THREE.MathUtils.damp(trap.spikes.position.y, 0, 22, dt);
          trap.warnMat.emissiveIntensity = 0.85;
          trap.extended = true;
        }
      }
      if (
        trap.extended &&
        Math.abs(this.player.x - trap.x) < trap.w * 0.45 &&
        this.player.y < trap.y + 0.78
      ) {
        const tDiffSpike = Math.max(0, Math.min(1, ((this.meta?.stage ?? 1) - 1) / 36));
        this.damagePlayer(Math.round(7 + tDiffSpike * 13), this.player.x < trap.x ? -1 : 1);
      }
    }

    for (const saw of this.sawTraps) {
      saw.blade.rotation.z -= dt * 11;
      const offset = Math.sin(this.worldTime * saw.speed + saw.phase) * (saw.railLen * 0.46);
      if (saw.axis === 'h') {
        saw.x = saw.centerX + offset;
        saw.y = saw.centerY;
        saw.blade.position.set(offset, 0, 0);
      } else {
        saw.x = saw.centerX;
        saw.y = saw.centerY + offset;
        saw.blade.position.set(0, offset, 0);
      }
      if (
        Math.hypot(this.player.x - saw.x, this.player.y + 1.0 - saw.y) <
        saw.radius + PLAYER_HALF_W * 0.7
      ) {
        const tDiffSaw = Math.max(0, Math.min(1, ((this.meta?.stage ?? 1) - 1) / 36));
        this.damagePlayer(Math.round(8 + tDiffSaw * 14), this.player.x < saw.x ? -1 : 1);
      }
    }

    for (const sp of this.boulderSpawners) {
      if (this.player.x > sp.minX - 18 && this.player.x < sp.maxX + 6) {
        sp.timer -= dt;
        if (sp.timer <= 0) {
          sp.timer = sp.interval;
          const mesh = createBoulderMesh(this.pbrLib.stone);
          mesh.position.set(sp.spawnX, 0.82, 0);
          this.scene.add(mesh);
          this.boulders.push({
            mesh,
            x: sp.spawnX,
            y: 0.82,
            vx: -sp.speed,
            vy: 0,
            minX: sp.minX,
            radius: 0.82,
          });
        }
      }
    }

    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      b.x += b.vx * dt;
      b.mesh.position.set(b.x, b.y, 0);
      b.mesh.rotation.z += dt * 5.8;

      if (
        Math.hypot(this.player.x - b.x, this.player.y + 0.9 - b.y) <
        b.radius + PLAYER_HALF_W * 0.75
      ) {
        const tDiffBoulder = Math.max(0, Math.min(1, ((this.meta?.stage ?? 1) - 1) / 36));
        this.damagePlayer(Math.round(7 + tDiffBoulder * 14), -1);
      }
      if (b.x < b.minX - 1.5) {
        this.spawnBurst(b.x, 0.5, 0, 0x9c8f7d, 10, 5);
        this.scene.remove(b.mesh);
        (b.mesh.material as THREE.Material).dispose();
        b.mesh.geometry.dispose();
        this.boulders.splice(i, 1);
      }
    }

    // 3) Animate Umar rig (bouncy run, idle breathe, jump stretch, dash trail & footstep sand puffs)
    if (this.collectAnimTimer > 0) this.collectAnimTimer = Math.max(0, this.collectAnimTimer - dt);
    this.player.squashY = THREE.MathUtils.damp(this.player.squashY, 1, 13, dt);
    const prevStepCycle = Math.floor(this.player.animPhase / Math.PI);
    this.player.animPhase += dt * (speedMag > 0.6 ? 14.5 : 2.6);
    const nextStepCycle = Math.floor(this.player.animPhase / Math.PI);
    if (
      this.player.grounded &&
      speedMag > 2.4 &&
      nextStepCycle !== prevStepCycle &&
      this.footDustTimer <= 0
    ) {
      this.footDustTimer = 0.11;
      const dustCol = this.biomeCfg?.dustFootColor ?? 0xf3dfb2;
      const backDir = -this.player.facing;
      this.spawnDustPuffs(
        this.player.x + backDir * 0.3,
        this.player.y + 0.1,
        dustCol,
        2,
        backDir * 1.4,
        backDir * 3.0,
        0.5,
        1.3,
        0.82
      );
    }

    // Compute exact surface elevation beneath Umar so his floor shadow stays grounded & scales with jump height
    let surfaceY = -999;
    const px = this.player.x;
    const py = this.player.y;
    for (const span of this.groundSpans) {
      if (px >= span.minX - 0.25 && px <= span.maxX + 0.25 && span.topY <= py + 0.25) {
        if (span.topY > surfaceY) surfaceY = span.topY;
      }
    }
    for (const l of this.ledges) {
      if (px >= l.x - l.w * 0.5 - 0.3 && px <= l.x + l.w * 0.5 + 0.3 && l.y <= py + 0.25) {
        if (l.y > surfaceY) surfaceY = l.y;
      }
    }
    for (const plat of this.movingPlatforms) {
      if (
        px >= plat.x - plat.w * 0.5 - 0.3 &&
        px <= plat.x + plat.w * 0.5 + 0.3 &&
        plat.y <= py + 0.25
      ) {
        if (plat.y > surfaceY) surfaceY = plat.y;
      }
    }
    const heightAboveGround = surfaceY > -900 ? Math.max(0, py - surfaceY) : 99;

    this.playerRig.root.position.set(this.player.x, this.player.y, 0);
    this.playerRig.animate({
      time: this.worldTime,
      dt,
      animPhase: this.player.animPhase,
      facing: this.player.facing,
      speedMag,
      vy: this.player.vy,
      grounded: this.player.grounded,
      jumpsLeft: this.player.jumpsLeft,
      dashTimer: this.player.dashTimer,
      attackTimer: this.player.attackTimer,
      shieldActive: this.player.shieldActive,
      nearScroll: this.findNearPedestalIndex() !== null,
      collectTimer: this.collectAnimTimer,
      squashY: this.player.squashY,
      heightAboveGround,
      hasWeapon: this.player.weapon !== 'none',
      weaponKind: this.player.weapon,
    });

    this.playerRig.root.visible =
      this.player.invulnTimer <= 0 || Math.floor(this.player.invulnTimer * 18) % 2 === 0;

    // 4) Pedestals, barrier & gate animations
    for (const ped of this.pedestals) {
      ped.mesh.scroll.rotation.y += dt * 1.6;
      ped.mesh.halo.rotation.z += dt * 1.25;
      ped.mesh.scroll.position.y = 1.95 + Math.sin(this.worldTime * 2.8 + ped.index) * 0.16;
    }
    if (this.barrierMesh && this.barrierMesh.visible) {
      const m = this.barrierMesh.material as THREE.MeshBasicMaterial;
      m.opacity = 0.22 + Math.sin(this.worldTime * 4) * 0.08;
    }
    if (this.portalMesh && this.gateUnlocked) {
      this.portalMesh.ring.rotation.x += dt * 2.5;
    }

    // 5) Ground & Air Cyborg Enemies AI + Lifelike Procedural Animation
    for (const en of this.enemies) {
      if (!en.alive) continue;
      en.animTime += dt;
      if (en.hitFlash > 0) {
        en.hitFlash -= dt;
        if (en.hitFlash <= 0) en.rig.setFlash(false);
      }
      if (en.shootAnimTimer > 0) {
        en.shootAnimTimer = Math.max(0, en.shootAnimTimer - dt);
      }

      const dx = this.player.x - en.x;
      const dist = Math.abs(dx);
      const blockedByBarrier = this.isBlockedByBarrier(en.x, this.player.x);
      const canEngagePlayer = !blockedByBarrier && !this.isEnemyLocked(en);

      if (en.kind === 'dragon') {
        const st = Math.max(1, this.meta?.stage ?? 1);
        const tDiff = Math.max(0, Math.min(1, (st - 1) / 36));
        const enraged = en.hp < en.maxHp * 0.5;
        en.facing = dx >= 0 ? 1 : -1;
        if (en.rig.wings) {
          const flap = Math.sin(en.animTime * (enraged ? 9.5 : 6.8)) * 0.45;
          en.rig.wings[0].rotation.x = flap;
          en.rig.wings[1].rotation.x = -flap;
        }
        if (en.cooldown > 0) en.cooldown -= dt;
        en.fireCooldown -= dt;
        en.dodgeCooldown = Math.max(0, (en.dodgeCooldown ?? 0) - dt);
        en.strafeTimer = (en.strafeTimer ?? 0) - dt;
        if (en.strafeTimer <= 0) {
          en.strafeDir = (en.strafeDir ?? 1) === 1 ? -1 : 1;
          en.strafeTimer = enraged
            ? 0.65 + Math.random() * 0.55
            : 0.95 + Math.random() * 0.7;
        }

        if (!canEngagePlayer) {
          en.y = en.homeY + Math.sin(en.animTime * 2.4) * 0.42;
          en.rig.setTelegraph(false);
        } else if (en.state === 'patrol') {
          // Detect incoming player projectiles or close-range attacks for reactive forward/backward dodge
          const incomingShot = this.projectiles.find(
            (p) =>
              p.fromPlayer &&
              Math.abs(p.x - en.x) < 7.8 &&
              Math.sign(en.x - p.x) === Math.sign(p.vx || dx) &&
              Math.abs(p.y - (en.y + en.height * 0.5)) < 3.4
          );
          const closePlayerAttack = this.player.attackTimer > 0 && dist < 8.5;
          const bossSpd = (4.6 + tDiff * 5.2) * (enraged ? 1.28 : 1);

          if ((incomingShot || closePlayerAttack) && (en.dodgeCooldown ?? 0) <= 0) {
            // Choose backward retreat if player is close or arena room favors pulling back; otherwise lunge forward
            const awayDir: 1 | -1 = dx >= 0 ? -1 : 1;
            const roomBack =
              awayDir === 1 ? en.patrolMaxX - en.x : en.x - en.patrolMinX;
            const roomFwd =
              awayDir === -1 ? en.patrolMaxX - en.x : en.x - en.patrolMinX;
            const preferRetreat = dist < 7.5 || (Math.random() < 0.62 && roomBack > 3.2);
            const dodgeDir: 1 | -1 =
              preferRetreat && roomBack > 2.2
                ? awayDir
                : roomFwd > 2.2
                ? (awayDir === 1 ? -1 : 1)
                : awayDir;
            const dodgeDist = enraged ? 4.8 : 3.9;
            en.dodgeTargetX = Math.max(
              en.patrolMinX,
              Math.min(en.patrolMaxX, en.x + dodgeDir * dodgeDist)
            );
            const dodgeUp = incomingShot
              ? incomingShot.y <= en.y + en.height * 0.5
                ? 1.55
                : -1.1
              : 1.0;
            en.dodgeTargetY = Math.max(1.2, Math.min(en.homeY + 2.6, en.y + dodgeUp));
            en.dodgeTimer = 0.28;
            en.dodgeCooldown = enraged
              ? Math.max(1.25, 1.8 - tDiff * 0.45)
              : Math.max(1.6, 2.35 - tDiff * 0.55);
            this.spawnBurst(
              en.x,
              en.y + en.height * 0.45,
              0.15,
              enraged ? 0xf43f5e : 0xf97316,
              8,
              5.5
            );
          }

          if ((en.dodgeTimer ?? 0) > 0) {
            en.dodgeTimer = Math.max(0, (en.dodgeTimer ?? 0) - dt);
            en.x = THREE.MathUtils.damp(en.x, en.dodgeTargetX ?? en.x, 11.5, dt);
            en.y = THREE.MathUtils.damp(en.y, en.dodgeTargetY ?? en.y, 11.5, dt);
            en.x = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, en.x));
          } else {
            // Active forward & backward weaving pressure inside boss arena
            const weaveDist =
              (en.strafeDir ?? 1) === 1
                ? enraged
                  ? 4.6
                  : 5.4
                : enraged
                ? 9.6
                : 10.6;
            const preferredX = Math.max(
              en.patrolMinX,
              Math.min(en.patrolMaxX, this.player.x + (this.player.x < en.x ? weaveDist : -weaveDist))
            );
            if (Math.abs(preferredX - en.x) > 0.45) {
              en.x += Math.sign(preferredX - en.x) * bossSpd * dt;
              en.x = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, en.x));
            }
            const bobAmp = enraged ? 1.05 : 0.72;
            const targetHoverY =
              en.homeY +
              Math.sin(en.animTime * (enraged ? 4.4 : 3.2)) * bobAmp +
              ((en.strafeDir ?? 1) === 1 ? -0.35 : 0.55);
            en.y = THREE.MathUtils.damp(en.y, Math.max(1.2, targetHoverY), 5.6, dt);
          }

          if (dist < 28 && en.fireCooldown <= 0) {
            const baseFireCd = 2.25 - tDiff * 1.35;
            en.fireCooldown = enraged
              ? Math.max(0.68, baseFireCd * 0.72)
              : Math.max(0.88, baseFireCd);
            this.spawnEnemyEmber(en);
          }
          if (dist < 22 && en.cooldown <= 0) {
            en.state = 'telegraph';
            en.stateTimer = Math.max(0.32, 0.55 - tDiff * 0.22);
            en.targetX = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, this.player.x));
            en.targetY = Math.max(0.9, this.player.y + 0.55);
            sfx.dragonRoar();
            en.rig.setTelegraph(true);
          } else {
            en.rig.setTelegraph(en.fireCooldown < 0.5);
          }
        } else if (en.state === 'telegraph') {
          // Coil backward and rise briefly before lunging forward
          const awayDir: 1 | -1 = dx >= 0 ? -1 : 1;
          const pullBackX = Math.max(
            en.patrolMinX,
            Math.min(en.patrolMaxX, en.x + awayDir * 2.2)
          );
          en.x = THREE.MathUtils.damp(en.x, pullBackX, 4.2, dt);
          en.y = THREE.MathUtils.damp(en.y, en.homeY + 1.85, 5.5, dt);
          en.stateTimer -= dt;
          en.rig.setTelegraph(true);
          if (en.stateTimer <= 0) {
            en.state = 'attack';
            en.stateTimer = enraged ? 0.58 : 0.64;
            en.targetX = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, this.player.x));
            en.targetY = Math.max(0.85, this.player.y + 0.5);
            en.rig.setTelegraph(false);
          }
        } else if (en.state === 'attack') {
          // Aggressive forward lunge dive toward player position
          const chargeDamp = enraged ? 8.8 : 6.8;
          en.x = THREE.MathUtils.damp(en.x, en.targetX, chargeDamp, dt);
          en.y = THREE.MathUtils.damp(en.y, en.targetY, chargeDamp, dt);
          en.x = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, en.x));
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'recover';
            en.stateTimer = enraged ? 0.52 : 0.62;
            const awayDir: 1 | -1 = dx >= 0 ? -1 : 1;
            en.targetX = Math.max(
              en.patrolMinX,
              Math.min(en.patrolMaxX, this.player.x + awayDir * (enraged ? 8.2 : 9.4))
            );
          }
        } else {
          // Retreat backward & ascend out of counter-attack range before weaving back in
          en.x = THREE.MathUtils.damp(en.x, en.targetX, enraged ? 5.6 : 4.4, dt);
          en.x = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, en.x));
          en.y = THREE.MathUtils.damp(en.y, en.homeY + 0.85, 5.2, dt);
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'patrol';
            en.strafeDir = 1; // Advance again on next wave
            en.strafeTimer = 0.85 + Math.random() * 0.55;
            const chargeCd = 3.8 - tDiff * 1.9;
            en.cooldown = enraged
              ? Math.max(1.3, chargeCd * 0.72)
              : Math.max(1.75, chargeCd);
          }
        }
      } else if (en.isFlying) {
        // Air cyborg AI: stay within original patrol zone [patrolMinX, patrolMaxX] (no endless chase)
        en.chasing = false;
        if (en.rig.wings) {
          const flapSpd = en.kind === 'bat' ? 14 : en.kind === 'crow' ? 11 : 6.5;
          const flap = Math.sin(en.animTime * flapSpd) * 0.5;
          en.rig.wings[0].rotation.x = flap;
          en.rig.wings[1].rotation.x = -flap;
        }
        if (en.state === 'patrol') {
          const spd = (en.kind === 'crow' ? 4.8 : 3.4) * this.enemySpeedMult;
          en.x += en.facing * spd * dt;
          if (en.x >= en.patrolMaxX) en.facing = -1;
          if (en.x <= en.patrolMinX) en.facing = 1;
          en.y = en.homeY + Math.sin(en.animTime * (en.kind === 'bat' ? 4.5 : 2.4)) * 0.7;

          if (
            canEngagePlayer &&
            (en.kind === 'crow' || en.kind === 'vulture') &&
            dist < 9.5 &&
            en.cooldown <= 0 &&
            this.player.x >= en.patrolMinX - 2 &&
            this.player.x <= en.patrolMaxX + 2
          ) {
            en.state = 'telegraph';
            en.stateTimer = 0.45;
            en.facing = dx >= 0 ? 1 : -1;
            en.targetX = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, this.player.x));
            en.targetY = Math.max(0.95, this.player.y + 0.9);
            en.rig.setTelegraph(true);
          }
        } else if (en.state === 'telegraph') {
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'attack';
            en.stateTimer = 0.55;
            en.rig.setTelegraph(false);
          }
        } else if (en.state === 'attack') {
          en.x = THREE.MathUtils.damp(en.x, en.targetX, 6.2, dt);
          en.y = THREE.MathUtils.damp(en.y, en.targetY, 6.2, dt);
          en.x = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, en.x));
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'recover';
            en.stateTimer = 0.6;
          }
        } else {
          en.y = THREE.MathUtils.damp(en.y, en.homeY, 4.2, dt);
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'patrol';
            en.cooldown = 1.9 * this.enemyCdMult;
          }
        }
        if (en.cooldown > 0) en.cooldown -= dt;

        // Air cyborgs throw stone rocks down only when barrier is cleared, unlocked & nearby
        en.fireCooldown -= dt;
        if (canEngagePlayer && dist < 13.5 && en.y > this.player.y + 1.1 && en.fireCooldown <= 0) {
          en.fireCooldown = Math.max(1.6, (en.kind === 'vulture' ? 2.5 : 3.2) * this.enemyCdMult);
          en.facing = dx >= 0 ? 1 : -1;
          this.spawnAirRockDrop(en);
        }
      } else {
        // Ground cyborg AI (dog, boar, bull, scorpion, snake)
        if (en.state === 'patrol') {
          const baseSpd =
            en.kind === 'dog'
              ? 3.8
              : en.kind === 'snake'
              ? 3.4
              : en.kind === 'boar'
              ? 2.8
              : en.kind === 'scorpion'
              ? 2.3
              : 2.2;
          en.x += en.facing * baseSpd * this.enemySpeedMult * dt;
          if (en.x >= en.patrolMaxX) en.facing = -1;
          if (en.x <= en.patrolMinX) en.facing = 1;
          if (
            canEngagePlayer &&
            dist < 7.2 &&
            Math.abs(this.player.y - en.y) < 2.2 &&
            en.cooldown <= 0
          ) {
            en.state = 'telegraph';
            en.stateTimer = Math.max(0.3, 0.48 * this.enemyCdMult);
            en.facing = dx >= 0 ? 1 : -1;
            en.rig.setTelegraph(true);
          }
        } else if (en.state === 'telegraph') {
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'attack';
            en.stateTimer = 0.36;
            en.rig.setTelegraph(false);
          }
        } else if (en.state === 'attack') {
          const lunge =
            (en.kind === 'dog' ? 10.2 : en.kind === 'boar' ? 8.8 : en.kind === 'snake' ? 8.2 : 7.2) *
            this.enemySpeedMult;
          en.x += en.facing * lunge * dt;
          en.x = Math.max(en.patrolMinX, Math.min(en.patrolMaxX, en.x));
          en.stateTimer -= dt;
          if (en.stateTimer <= 0) {
            en.state = 'patrol';
            en.cooldown = Math.max(0.65, 1.35 * this.enemyCdMult);
          }
        }
        if (en.cooldown > 0) en.cooldown -= dt;

        // Ground cyborgs fire glowing energy/venom shots only when barrier is cleared & unlocked
        en.fireCooldown -= dt;
        if (
          canEngagePlayer &&
          dist < 17.5 &&
          dist > 2.2 &&
          Math.abs(this.player.y - en.y) < 5.5 &&
          en.fireCooldown <= 0
        ) {
          en.facing = dx >= 0 ? 1 : -1;
          en.fireCooldown = Math.max(
            1.6,
            (en.kind === 'snake' ? 2.3 : en.kind === 'bull' ? 3.2 : 2.8) * this.enemyCdMult
          );
          this.spawnGroundMouthShot(en);
        }

        // Articulated ground animations
        en.rig.legs.forEach((leg, i) => {
          leg.rotation.z =
            Math.sin(en.animTime * 9.5 * this.enemySpeedMult + (i % 2 === 0 ? 0 : Math.PI)) * 0.4;
        });
        if (en.rig.tailPivot) {
          en.rig.tailPivot.rotation.z =
            en.state === 'attack'
              ? -0.78
              : Math.sin(en.animTime * 4.5) * 0.16;
        }
        if (en.rig.segments) {
          en.rig.segments.forEach((seg, i) => {
            if (i > 0) {
              seg.position.y = 0.34 + Math.sin(en.animTime * 9 - i * 0.9) * 0.08;
              seg.position.z = Math.cos(en.animTime * 9 - i * 0.9) * 0.14;
            }
          });
        }
      }

      en.rig.root.position.set(en.x, en.y, 0);
      en.rig.animate({
        state: en.state,
        animTime: en.animTime,
        dt,
        facing: en.facing,
        enraged: en.kind === 'dragon' && en.hp < en.maxHp * 0.5,
        hitFlash: en.hitFlash > 0,
        shooting: en.shootAnimTimer > 0,
      });
      en.rig.shieldRing.rotation.y += dt * 1.9;
      en.statusSprite.position.set(en.x, en.y + en.height + 0.85, 0);

      // Contact damage check
      if (
        Math.abs(this.player.x - en.x) < en.halfW + PLAYER_HALF_W * 0.7 &&
        Math.abs(this.player.y + PLAYER_HEIGHT * 0.45 - (en.y + en.height * 0.45)) <
          en.height * 0.58 + 0.35
      ) {
        const baseDmg =
          en.kind === 'dragon'
            ? 20
            : en.kind === 'bull'
            ? 16
            : en.kind === 'scorpion'
            ? 15
            : 12;
        this.damagePlayer(
          Math.max(1, Math.round(baseDmg * this.enemyDmgMult * this.gameConfig.enemyDamageMult)),
          this.player.x < en.x ? -1 : 1
        );
      }
    }

    // 6) Projectiles update (player arrows/bolts, ground mouth shots, & air falling rocks)
    const activeBarrierX = this.getActiveBarrierX();
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const prevX = p.x;
      p.life -= dt;
      if (p.gravity) p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.mesh.position.set(p.x, p.y, p.isSprite ? 0.09 : 0);
      if (p.spin) {
        p.mesh.rotation.z += dt * 7.5;
        p.mesh.rotation.x += dt * 4.2;
      }

      let remove = p.life <= 0 || p.y < -1.8 || p.y > 16;

      // Neither player nor enemy projectiles can pass through an active ayat barrier
      if (!remove && activeBarrierX !== null) {
        const hitBarrier =
          (prevX <= activeBarrierX + p.radius && p.x >= activeBarrierX - p.radius) ||
          (prevX >= activeBarrierX - p.radius && p.x <= activeBarrierX + p.radius);
        if (hitBarrier) {
          this.spawnBurst(
            activeBarrierX,
            p.y,
            0,
            p.fromPlayer ? 0xfde047 : p.isRock ? 0xa8a29e : 0x38bdf8,
            6,
            4.2
          );
          if (p.fromPlayer) {
            sfx.armorDeflect();
            if (this.armorWarnCooldown <= 0) {
              this.armorWarnCooldown = 1.1;
              this.showToast(`Butuh Ayat ${this.ayatCollectedCount + 1}`);
            }
          }
          remove = true;
        }
      }

      // Dropped rocks shatter when hitting solid ground or moving blocks
      if (!remove && p.isRock) {
        const hitGround =
          p.y <= 0.25 &&
          this.groundSpans.some((s) => p.x >= s.minX && p.x <= s.maxX);
        const hitPlat = this.movingPlatforms.some(
          (pl) => Math.abs(p.x - pl.x) < pl.w * 0.5 && p.y <= pl.y + 0.2 && p.y >= pl.y - 0.6
        );
        if (hitGround || hitPlat) {
          this.spawnBurst(p.x, Math.max(0.2, p.y), 0, 0xa8a29e, 8, 5.2);
          remove = true;
        }
      }

      if (!remove && p.fromPlayer) {
        for (const en of this.enemies) {
          if (!en.alive) continue;
          if (
            Math.abs(p.x - en.x) < en.halfW + p.radius &&
            Math.abs(p.y - (en.y + en.height * 0.5)) < en.height * 0.7 + p.radius
          ) {
            const lockedBeforeHit = this.isEnemyLocked(en);
            this.hitEnemy(en, p.damage);
            p.pierce -= 1;
            if (lockedBeforeHit || p.pierce <= 0) {
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && !p.fromPlayer) {
        if (
          Math.abs(p.x - this.player.x) < PLAYER_HALF_W + p.radius &&
          Math.abs(p.y - (this.player.y + 1.1)) < 1.2 + p.radius
        ) {
          this.damagePlayer(p.damage, p.vx >= 0 ? 1 : -1);
          if (p.isRock) {
            this.spawnBurst(p.x, p.y, 0, 0xa8a29e, 10, 6);
          }
          remove = true;
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        if (p.isSprite) {
          (p.mesh.material as THREE.Material).dispose();
        }
        this.projectiles.splice(i, 1);
      }
    }

    // 7) Slash arcs & burst particles
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      const ratio = Math.max(0, s.life / s.maxLife);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = ratio;
      s.mesh.scale.multiplyScalar(1 + dt * 2.2);
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.slashes.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      pt.vy -= pt.gravity * dt;
      pt.mesh.position.x += pt.vx * dt;
      pt.mesh.position.y += pt.vy * dt;
      pt.mesh.position.z += pt.vz * dt;
      const ratio = Math.max(0, pt.life / pt.maxLife);
      if (pt.isDust && pt.fadeMat) {
        pt.mesh.scale.setScalar(pt.scale0 * (0.85 + (1 - ratio) * 0.75));
        pt.fadeMat.opacity = 0.6 * ratio;
      } else {
        pt.mesh.scale.setScalar(pt.scale0 * ratio);
      }
      if (pt.life <= 0) {
        this.scene.remove(pt.mesh);
        if (pt.fadeMat) pt.fadeMat.dispose();
        this.particles.splice(i, 1);
      }
    }

    // 8) Smooth cinematic follow camera with dynamic depth zoom
    const lookAhead = this.player.facing * 2.8;
    const targetX = Math.max(2, Math.min(this.gateX - 1.5, this.player.x + lookAhead));
    const targetY = 5.3 + Math.max(-0.4, this.player.y * 0.4);
    const targetZ = this.baseCamZ + Math.min(1.6, speedMag * 0.09);

    this.camX = THREE.MathUtils.damp(this.camX, targetX, 6.2, dt);
    this.camY = THREE.MathUtils.damp(this.camY, targetY, 5.2, dt);
    this.camZ = THREE.MathUtils.damp(this.camZ, targetZ, 3.8, dt);

    const shakeX = (Math.random() - 0.5) * this.shakeAmp;
    const shakeY = (Math.random() - 0.5) * this.shakeAmp;
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 14, dt);

    this.camera.position.set(this.camX + shakeX, this.camY + shakeY, this.camZ);
    this.tmpVec.set(this.camX, Math.max(1.8, this.player.y * 0.45 + 1.85), 0);
    this.camera.lookAt(this.tmpVec);

    // Keep tight directional shadow frustum anchored around Umar
    if (!this.isSoftwareGl) {
      this.sunLight.position.set(this.player.x + 16, 26, 18);
      this.sunLight.target.position.set(this.player.x, 0, 0);
    }
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.kind === 'dragon');
    const bossActive = !!boss && boss.alive && this.ayatCollectedCount >= this.pedestals.length;
    const meta = this.meta;
    const nearPedestalIndex = this.findNearPedestalIndex();
    const nearGate = this.isNearGate();
    const progressRatio = Math.max(0, Math.min(1, this.player.x / Math.max(1, this.gateX)));

    this.callbacks.onHudUpdate({
      phase: this.phase,
      stage: meta?.stage ?? 1,
      surahName: meta?.nameLatin ?? 'An-Nas',
      surahArabic: meta?.nameArabic ?? 'النَّاس',
      surahNumber: meta?.surahNumber ?? 114,
      hp: Math.round(this.player.hp),
      maxHp: this.player.maxHp,
      weapon: this.player.weapon,
      weaponLevel: this.player.weaponLevel,
      weaponTier: this.player.weaponTier,
      ayatCollected: this.ayatCollectedCount,
      ayatTotal: this.pedestals.length,
      defeatedCount: this.defeatedCount,
      totalEnemiesInStage: this.totalEnemiesInStage,
      score: this.score,
      nearPedestalIndex,
      nearGate,
      gateUnlocked: this.gateUnlocked,
      bossHp: bossActive ? Math.round(boss!.hp) : 0,
      bossMaxHp: bossActive ? boss!.maxHp : 0,
      bossName: bossActive
        ? meta?.hasBoss
          ? 'Raja Naga Cyborg'
          : `Raja Cyborg St.${meta?.stage ?? 1}`
        : '',
      toastText: this.toastText,
      muted: sfx.isMuted(),
      stageTimerSec: Math.floor(this.stageTimerSec),
      progressRatio,
      cityAtmosphere: this.cityAtmosphere,
      enemyPowerMult: this.enemyPowerMult,
      shieldActive: this.player.shieldActive,
      shieldEnergy: Math.round(this.player.shieldEnergy),
    });
  }
}
