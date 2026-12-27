export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface GraphicsPreset {
  id: GraphicsQuality;
  label: string;
  shortDesc: string;
  pixelRatioCap: number;
  textureSize: 128 | 256;
  useNormalMaps: boolean;
  anisotropyCap: number;
  shadows: 'off' | 'basic' | 'soft';
  shadowMapSize: 512 | 1024;
  useEnvironment: boolean;
  usePhysicalMat: boolean;
  weatherCount: number;
  maxParticles: number;
  particleBurstScale: number;
  sceneryStepMult: number;
  farPlaneSegsX: number;
  farPlaneSegsZ: number;
  enableExtraLayers: boolean;
  antialiasOnInit: boolean;
  useWaterNormalScroll: boolean;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  low: {
    id: 'low',
    label: 'Hemat',
    shortDesc: 'RAM/CPU rendah · Paling lancar',
    pixelRatioCap: 1.0,
    textureSize: 128,
    useNormalMaps: false,
    anisotropyCap: 1,
    shadows: 'off',
    shadowMapSize: 512,
    useEnvironment: false,
    usePhysicalMat: false,
    weatherCount: 0,
    maxParticles: 24,
    particleBurstScale: 0.45,
    sceneryStepMult: 1.85,
    farPlaneSegsX: 16,
    farPlaneSegsZ: 6,
    enableExtraLayers: false,
    antialiasOnInit: false,
    useWaterNormalScroll: false,
  },
  medium: {
    id: 'medium',
    label: 'Seimbang',
    shortDesc: 'Optimal untuk HP, tablet & laptop',
    pixelRatioCap: 1.25,
    textureSize: 256,
    useNormalMaps: true,
    anisotropyCap: 2,
    shadows: 'basic',
    shadowMapSize: 512,
    useEnvironment: true,
    usePhysicalMat: false,
    weatherCount: 70,
    maxParticles: 52,
    particleBurstScale: 0.72,
    sceneryStepMult: 1.25,
    farPlaneSegsX: 26,
    farPlaneSegsZ: 8,
    enableExtraLayers: true,
    antialiasOnInit: true,
    useWaterNormalScroll: true,
  },
  high: {
    id: 'high',
    label: 'Tinggi',
    shortDesc: 'Detail penuh & bayangan halus',
    pixelRatioCap: 1.5,
    textureSize: 256,
    useNormalMaps: true,
    anisotropyCap: 8,
    shadows: 'soft',
    shadowMapSize: 1024,
    useEnvironment: true,
    usePhysicalMat: true,
    weatherCount: 160,
    maxParticles: 84,
    particleBurstScale: 1.0,
    sceneryStepMult: 1.0,
    farPlaneSegsX: 36,
    farPlaneSegsZ: 10,
    enableExtraLayers: true,
    antialiasOnInit: true,
    useWaterNormalScroll: true,
  },
};

export const GRAPHICS_ORDER: GraphicsQuality[] = ['low', 'medium', 'high'];

const GRAPHICS_STORAGE_KEY = 'jejak_juz30_graphics_v1';

export interface DeviceCapabilityInfo {
  recommended: GraphicsQuality;
  deviceLabel: string;
  isSoftwareGl: boolean;
  maxTextureSize: number;
}

function isLowEndGpuString(rendererStr: string): boolean {
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mali-400|Mali-450|Mali-T|Mali-G31|Mali-G52|Adreno\s*\(TM\)\s*[234]|Adreno\s*\(TM\)\s*50|PowerVR|SGX|Intel\(R\)\s*HD\s*Graphics\s*[2345]/i.test(
    rendererStr
  );
}

/**
 * Probes WebGL hardware capabilities safely and immediately releases the temporary probe context
 * so low-RAM mobile browsers never hit active WebGL context limits.
 */
export function probeDeviceCapabilities(): DeviceCapabilityInfo {
  let isSoftwareGl = false;
  let gpuStr = '';
  let maxTextureSize = 4096;

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as
        | WebGL2RenderingContext
        | null) ||
      (canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) as
        | WebGLRenderingContext
        | null);
    if (gl) {
      try {
        const param = gl.getParameter(gl.MAX_TEXTURE_SIZE);
        if (typeof param === 'number' && param > 0) {
          maxTextureSize = param;
        }
      } catch {
        // ignore
      }
      try {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        if (dbg) {
          gpuStr = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '');
          isSoftwareGl =
            /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuStr);
        }
      } catch {
        // ignore
      }
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }

  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { deviceMemory?: number }) : null;
  const ua = nav?.userAgent ?? '';
  const mem = typeof nav?.deviceMemory === 'number' ? nav.deviceMemory : undefined;
  const cores = typeof nav?.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : undefined;
  const isPhone = /Android.*Mobile|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isTablet = /iPad|Android(?!.*Mobile)|Tablet/i.test(ua);
  const shortScreen =
    typeof window !== 'undefined'
      ? Math.min(window.innerWidth || 800, window.innerHeight || 600)
      : 800;
  const deviceLabel = isPhone || shortScreen < 540 ? 'HP' : isTablet ? 'Tablet' : 'Laptop/PC';

  // Conservative, realistic auto-selection so low-RAM/CPU devices never lag
  if (isSoftwareGl || maxTextureSize <= 2048 || isLowEndGpuString(gpuStr)) {
    return { recommended: 'low', deviceLabel, isSoftwareGl, maxTextureSize };
  }

  if (mem !== undefined && mem <= 3) {
    return { recommended: 'low', deviceLabel, isSoftwareGl, maxTextureSize };
  }

  if (cores !== undefined && cores <= 2) {
    return { recommended: 'low', deviceLabel, isSoftwareGl, maxTextureSize };
  }

  if (isPhone) {
    if ((mem !== undefined && mem <= 4) || (cores !== undefined && cores <= 4)) {
      return { recommended: 'low', deviceLabel, isSoftwareGl, maxTextureSize };
    }
    return { recommended: 'medium', deviceLabel, isSoftwareGl, maxTextureSize };
  }

  if (isTablet) {
    if ((mem !== undefined && mem <= 4) || (cores !== undefined && cores <= 4)) {
      return { recommended: 'medium', deviceLabel, isSoftwareGl, maxTextureSize };
    }
    return { recommended: 'medium', deviceLabel, isSoftwareGl, maxTextureSize };
  }

  // Laptop / Desktop
  if ((mem !== undefined && mem <= 4) || (cores !== undefined && cores <= 4)) {
    return { recommended: 'medium', deviceLabel, isSoftwareGl, maxTextureSize };
  }

  return { recommended: 'high', deviceLabel, isSoftwareGl, maxTextureSize };
}

export function loadSavedGraphicsQuality(): GraphicsQuality | null {
  try {
    const raw = localStorage.getItem(GRAPHICS_STORAGE_KEY);
    if (raw === 'low' || raw === 'medium' || raw === 'high') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveGraphicsQuality(quality: GraphicsQuality): void {
  try {
    localStorage.setItem(GRAPHICS_STORAGE_KEY, quality);
  } catch {
    // ignore storage errors
  }
}

export function getInitialGraphicsQuality(): {
  quality: GraphicsQuality;
  isManual: boolean;
  info: DeviceCapabilityInfo;
} {
  const info = probeDeviceCapabilities();
  const saved = loadSavedGraphicsQuality();
  if (saved) {
    return { quality: saved, isManual: true, info };
  }
  return { quality: info.recommended, isManual: false, info };
}
