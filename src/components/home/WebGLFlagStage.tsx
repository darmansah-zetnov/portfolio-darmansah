import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import * as THREE from 'three';
import type { AchievementItem } from '../../data/achievements';
import type { ThemeMode } from '../../context/ThemeContext';
import {
  FLAG_FRAGMENT_SHADER,
  FLAG_VERTEX_SHADER,
  MARQUEE_WORD_FRAGMENT_SHADER,
  MARQUEE_WORD_VERTEX_SHADER,
  renderBackgroundMarqueeCanvas,
  renderEngineeringEditorialCanvas,
} from './webglFlagShaders';
import { computeMonochromeFocus } from '../../audio/types';
import {
  computeEditorialCanvasDimensions,
  computeOptimalRendererPixelRatio,
  roundToEvenPx,
  snapToDevicePixel,
} from '../../utils/certificateRendering';
import {
  computeVelocityTiltRad,
  stepWaveInertiaPendulum,
} from '../../utils/carouselPhysics';
import { subscribePageLifecycle } from '../../utils/pageLifecycle';

export interface WebGLPanelPose {
  /** Exact horizontal pixel offset from carousel center. */
  xPx: number;
  /** Optional vertical pixel offset from stage center (desktop vertical conveyor). */
  yPx?: number;
  /** Optional world-Z depth push in CSS px equivalent (desktop vertical conveyor). */
  zOffsetPx?: number;
  /** Optional Three.js X-axis tilt in radians (desktop vertical conveyor). */
  rotateXRad?: number;
  /** Optional Three.js Z-axis skew in radians (desktop vertical conveyor). */
  rotateZRad?: number;
  /** Circular signed distance from active focus index (0 = center, ±1 = adjacent preview). */
  circularOffset: number;
  /** Scale factor (1.0 at center, 0.88 on adjacent previews). */
  scale: number;
  /** Opacity (1.0 at center, 0.45 on adjacent previews). */
  opacity: number;
  /** Integer stacking order matching DOM layers. */
  zIndex: number;
}

export interface WebGLFlagStageHandle {
  /** Imperatively syncs all slide poses & kinetic velocity without React re-renders. */
  syncPanelPoses: (poses: readonly WebGLPanelPose[], dragVelocityNorm?: number) => void;
  /** Imperatively syncs continuous carousel progress for 3D curved background marquee parallax. */
  syncContinuousProgress?: (continuousProgress: number) => void;
  /** Injects an inertial impulse so programmatic transitions flex the paper sheets organically. */
  boostWave: (intensity?: number, direction?: number) => void;
  /** Marks active drag/momentum/transition state for the 3D curved-paper stage. */
  setMotionActive: (active: boolean) => void;
}

interface WebGLFlagStageProps {
  items: readonly AchievementItem[];
  panelWidthPx: number;
  stageHeightPx: number;
  theme: ThemeMode;
  visible: boolean;
  /** Enables idle breathing wave & kinetic response only after preloader curtain finishes. */
  idleEnabled?: boolean;
  /** Horizontal (mobile <1024px) or full-viewport vertical 3D conveyor (desktop >=1024px). */
  layoutMode?: 'horizontal' | 'vertical';
  /** Optional words rendered on the curved 3D optical-blur ribbon behind desktop conveyor cards. */
  backgroundWords?: readonly string[];
  initialActiveIndex?: number;
  onWebGLStatusChange?: (readyByIndex: boolean[], available: boolean) => void;
  onVelocityChange?: (velocityNorm: number) => void;
}

const BASE_CARD_ASPECT = 1414 / 1000;
const FOV_DEG = 35;
const VERTICAL_FOV_DEG = 50;
const HALF_TAN = Math.tan(((FOV_DEG * 0.5) * Math.PI) / 180);
const VERTICAL_HALF_TAN = Math.tan(((VERTICAL_FOV_DEG * 0.5) * Math.PI) / 180);

/** Subtle ~5.5% inset leaving clean ~8-10px breathing room inside the stationary corner brackets. */
const FLOATING_CARD_SCALE = 0.945;

const IDLE_AMPLITUDE = 0.006;
const MAX_AMPLITUDE = 0.018;
const REST_SOFTNESS = 0.0;
const IDLE_CHROMA = 0.0014;
const MAX_CHROMA = 0.0030;
const SEGMENTS_X = 48;
const SEGMENTS_Y = 32;
const CAMERA_MARGIN_SCALE = 1.0;
const VELOCITY_DAMPING = 0.09;
const VEL_SPRING_STIFFNESS = 56;
const VEL_SPRING_DAMPING_RATIO = 0.78;
const VEL_SPRING_DAMPING = 2 * VEL_SPRING_DAMPING_RATIO * Math.sqrt(VEL_SPRING_STIFFNESS);
const DRAG_PHASE_SPEED = 2.8;

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererStr = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
  } catch {
    return true;
  }
}

function getItemAspect(item: AchievementItem): number {
  if (item.plateKind === 'editorial-engineering') {
    return BASE_CARD_ASPECT;
  }
  if (item.naturalWidth && item.naturalHeight && item.naturalHeight > 0) {
    return item.naturalWidth / item.naturalHeight;
  }
  if (item.aspectRatio && Number.isFinite(item.aspectRatio) && item.aspectRatio > 0.2) {
    return item.aspectRatio;
  }
  return BASE_CARD_ASPECT;
}

function isPowerOfTwo(value: number): boolean {
  return value > 0 && (value & (value - 1)) === 0;
}

function getTextureDimensions(texture: THREE.Texture): { width: number; height: number } {
  const img = texture.image as
    | { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number }
    | null
    | undefined;
  const width = Math.round(img?.naturalWidth || img?.width || 0);
  const height = Math.round(img?.naturalHeight || img?.height || 0);
  return { width, height };
}

function configureSharpTexture(texture: THREE.Texture, maxAnisotropy: number) {
  const { width, height } = getTextureDimensions(texture);
  const useMipmaps = isPowerOfTwo(width) && isPowerOfTwo(height);

  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.generateMipmaps = useMipmaps;
  texture.minFilter = useMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = Math.max(1, maxAnisotropy);
  texture.needsUpdate = true;
}

function eagerUploadTexture(
  renderer: THREE.WebGLRenderer,
  texture: THREE.Texture,
  isLost: boolean
) {
  if (isLost) return;
  try {
    renderer.initTexture(texture);
  } catch {
    // Gracefully skip eager upload if driver reports transient context issue
  }
}

export const WebGLFlagStage = forwardRef<WebGLFlagStageHandle, WebGLFlagStageProps>(
  function WebGLFlagStage(
    {
      items,
      panelWidthPx,
      stageHeightPx,
      theme,
      visible,
      idleEnabled = true,
      layoutMode = 'horizontal',
      backgroundWords,
      initialActiveIndex = 0,
      onWebGLStatusChange,
      onVelocityChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const itemsRef = useRef(items);
    itemsRef.current = items;

    const backgroundWordsRef = useRef<readonly string[]>(backgroundWords ?? []);
    backgroundWordsRef.current = backgroundWords ?? [];
    const marqueeProgressRef = useRef<number>(initialActiveIndex);
    const marqueeMatRef = useRef<THREE.ShaderMaterial | null>(null);

    const themeRef = useRef<ThemeMode>(theme);
    themeRef.current = theme;

    const evenStageHeightPx = roundToEvenPx(stageHeightPx);
    const dimsRef = useRef({ panelWidthPx, stageHeightPx: evenStageHeightPx });
    dimsRef.current = { panelWidthPx, stageHeightPx: evenStageHeightPx };

    const visibleRef = useRef(visible);
    visibleRef.current = visible;

    const idleEnabledRef = useRef(idleEnabled);
    idleEnabledRef.current = idleEnabled;
    const idleBlendRef = useRef(idleEnabled ? 1 : 0);

    const layoutModeRef = useRef<'horizontal' | 'vertical'>(layoutMode);
    layoutModeRef.current = layoutMode;

    const onStatusRef = useRef(onWebGLStatusChange);
    onStatusRef.current = onWebGLStatusChange;

    const onVelocityRef = useRef(onVelocityChange);
    onVelocityRef.current = onVelocityChange;

    const posesRef = useRef<WebGLPanelPose[]>(
      items.map((_, idx) => {
        const safeInitial = Math.max(0, Math.min(items.length - 1, Math.round(initialActiveIndex)));
        const isInitial = idx === safeInitial;
        const offset = idx - safeInitial;
        return {
          xPx: isInitial ? 0 : offset > 0 ? panelWidthPx : -panelWidthPx,
          circularOffset: isInitial ? 0 : offset > 0 ? 1 : -1,
          scale: isInitial ? 1 : 0.88,
          opacity: isInitial ? 1 : 0.45,
          zIndex: isInitial ? 100 : 68,
        };
      })
    );

    const motionRef = useRef({
      active: false,
      dirty: true,
      amplitude: idleEnabled ? IDLE_AMPLITUDE : 0,
      velocity: 0,
      velSpringVel: 0,
      targetVelocity: 0,
      waveInertia: 0,
      waveInertiaVel: 0,
      tiltRad: 0,
      dragPhase: 0,
      lastSignalMs: 0,
    });

    const materialsRef = useRef<THREE.ShaderMaterial[]>([]);
    const readyByIndexRef = useRef<boolean[]>(items.map(() => false));
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const availableRef = useRef(false);
    const isSoftwareGlRef = useRef(false);
    const maxAnisotropyRef = useRef(1);
    const editorialTexturesRef = useRef<Map<number, THREE.CanvasTexture>>(new Map());
    const editorialGenTokenRef = useRef(0);
    const syncSizeFnRef = useRef<(() => void) | null>(null);
    const wakeLoopFnRef = useRef<(() => void) | null>(null);
    const emitStatusRef = useRef<((available: boolean) => void) | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        syncPanelPoses(poses, dragVelocityNorm = 0) {
          const target = posesRef.current;
          for (let i = 0; i < poses.length; i += 1) {
            const next = poses[i];
            const prev = target[i];
            if (prev) {
              prev.xPx = next.xPx;
              prev.yPx = next.yPx ?? 0;
              prev.zOffsetPx = next.zOffsetPx ?? 0;
              prev.rotateXRad = next.rotateXRad ?? 0;
              prev.rotateZRad = next.rotateZRad ?? 0;
              prev.circularOffset = next.circularOffset;
              prev.scale = next.scale;
              prev.opacity = next.opacity;
              prev.zIndex = next.zIndex;
            } else {
              target[i] = { ...next };
            }
          }

          const m = motionRef.current;
          m.dirty = true;
          if (!idleEnabledRef.current) {
            m.velocity = 0;
            m.velSpringVel = 0;
            m.targetVelocity = 0;
            wakeLoopFnRef.current?.();
            return;
          }
          const clampedVel = Math.max(-1.0, Math.min(1.0, dragVelocityNorm));
          if (Math.abs(clampedVel) > 0.002) {
            m.targetVelocity = clampedVel;
            // Gentle blend avoids hard step discontinuities while preserving crisp finger response
            m.velocity = m.velocity + (clampedVel - m.velocity) * 0.28;
            m.lastSignalMs = performance.now();
          } else {
            m.targetVelocity = 0;
          }
          wakeLoopFnRef.current?.();
        },
        syncContinuousProgress(continuousProgress: number) {
          marqueeProgressRef.current = continuousProgress;
          motionRef.current.dirty = true;
        },
        boostWave(intensity = 1, direction = 1) {
          if (!idleEnabledRef.current) return;
          const m = motionRef.current;
          const clamped = Math.max(0.15, Math.min(1.0, intensity));
          const dir = direction === 0 ? 1 : Math.sign(direction);
          const impulse = dir * clamped * 0.88;
          if (Math.abs(impulse) > Math.abs(m.velocity)) {
            m.velocity = m.velocity * 0.42 + impulse * 0.58;
            m.velSpringVel *= 0.5;
          }
          if (Math.abs(impulse) > Math.abs(m.waveInertia)) {
            m.waveInertia = m.waveInertia * 0.5 + impulse * 0.5;
          }
          m.targetVelocity = 0;
          m.lastSignalMs = performance.now();
          m.dirty = true;
          wakeLoopFnRef.current?.();
        },
        setMotionActive(active: boolean) {
          const m = motionRef.current;
          if (m.active === active) return;
          m.active = active;
          m.dirty = true;
          if (!active) {
            m.targetVelocity = 0;
          }
          wakeLoopFnRef.current?.();
        },
      }),
      []
    );

    useEffect(() => {
      const container = mountRef.current;
      if (!container || typeof window === 'undefined') return;

      const isSoftwareGl = detectSoftwareGl();
      isSoftwareGlRef.current = isSoftwareGl;
      let renderer: THREE.WebGLRenderer;

      try {
        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: !isSoftwareGl,
          preserveDrawingBuffer: false,
          powerPreference: 'high-performance',
          premultipliedAlpha: false,
        });
      } catch {
        availableRef.current = false;
        onStatusRef.current?.(itemsRef.current.map(() => false), false);
        return;
      }

      const computeCurrentPixelRatio = () =>
        computeOptimalRendererPixelRatio({
          devicePixelRatio: window.devicePixelRatio || 1,
          isSoftwareGl,
          isMobile: window.innerWidth < 768,
        });

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.autoClear = true;
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(computeCurrentPixelRatio());

      const canvas = renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.border = '0';
      canvas.style.outline = 'none';
      canvas.style.boxShadow = 'none';
      canvas.style.background = 'transparent';
      canvas.style.pointerEvents = 'none';
      canvas.style.opacity = '0';
      canvas.style.visibility = 'hidden';
      canvas.setAttribute('aria-hidden', 'true');
      container.innerHTML = '';
      container.appendChild(canvas);

      rendererRef.current = renderer;
      availableRef.current = true;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 40);

      const geometry = new THREE.PlaneGeometry(BASE_CARD_ASPECT, 1.0, SEGMENTS_X, SEGMENTS_Y);
      const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      maxAnisotropyRef.current = maxAnisotropy;
      const maxTextureSize = renderer.capabilities.maxTextureSize || 2048;

      const currentItems = itemsRef.current;
      const itemAspects = currentItems.map(getItemAspect);
      const readyByIndex = currentItems.map(() => false);
      readyByIndexRef.current = readyByIndex;

      const materials: THREE.ShaderMaterial[] = [];
      const meshes: THREE.Mesh[] = [];
      const loadedTextures: THREE.Texture[] = [];
      const editorialTextures = editorialTexturesRef.current;
      editorialTextures.clear();

      // 1x1 transparent placeholder so GLSL sampler2D is always bound safely before load completes
      const placeholderData = new Uint8Array([0, 0, 0, 0]);
      const placeholderTex = new THREE.DataTexture(placeholderData, 1, 1, THREE.RGBAFormat);
      placeholderTex.colorSpace = THREE.SRGBColorSpace;
      placeholderTex.needsUpdate = true;

      const emitStatus = (available: boolean) => {
        onStatusRef.current?.([...readyByIndexRef.current], available);
      };
      emitStatusRef.current = emitStatus;

      const safeInitial = Math.max(0, Math.min(currentItems.length - 1, Math.round(initialActiveIndex)));
      for (let i = 0; i < currentItems.length; i += 1) {
        const isInitial = i === safeInitial;
        const mat = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: FLAG_VERTEX_SHADER,
          fragmentShader: FLAG_FRAGMENT_SHADER,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            uMap: { value: placeholderTex },
            uTime: { value: 0 },
            uAmplitude: { value: idleEnabledRef.current ? IDLE_AMPLITUDE : 0 },
            uVelocity: { value: 0 },
            uDragPhase: { value: 0 },
            uWaveActive: { value: idleEnabledRef.current ? 1 : 0 },
            uVerticalMode: { value: layoutModeRef.current === 'vertical' ? 1 : 0 },
            uOpacity: { value: isInitial ? 1 : 0 },
            uFocus: { value: isInitial ? 1 : 0 },
            uChroma: { value: idleEnabledRef.current ? IDLE_CHROMA : 0 },
            uSoftness: { value: REST_SOFTNESS },
          },
        });
        const mesh = new THREE.Mesh(geometry, mat);
        mesh.frustumCulled = false;
        mesh.visible = false;
        scene.add(mesh);
        materials.push(mat);
        meshes.push(mesh);
      }

      materialsRef.current = materials;

      // Dedicated 3D curved horizontal background typography ribbon (desktop vertical conveyor only)
      const marqueeWords = backgroundWordsRef.current;
      const shouldMountMarquee = layoutModeRef.current === 'vertical' && marqueeWords.length > 0;
      const marqueeWordCount = Math.max(1, marqueeWords.length);
      let marqueeGeo: THREE.PlaneGeometry | null = null;
      let marqueeMat: THREE.ShaderMaterial | null = null;
      let marqueeMesh: THREE.Mesh | null = null;
      let marqueeTex: THREE.CanvasTexture | null = null;

      if (shouldMountMarquee) {
        marqueeGeo = new THREE.PlaneGeometry(1.0, 1.0, 48, 8);
        marqueeMat = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: MARQUEE_WORD_VERTEX_SHADER,
          fragmentShader: MARQUEE_WORD_FRAGMENT_SHADER,
          transparent: true,
          blending: THREE.CustomBlending,
          blendEquation: THREE.AddEquation,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendEquationAlpha: THREE.AddEquation,
          blendSrcAlpha: THREE.OneFactor,
          blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            uMap: { value: placeholderTex },
            uOffsetU: { value: (marqueeProgressRef.current + 0.5) / marqueeWordCount - 0.5 },
            uTileScaleU: { value: 1.38 / marqueeWordCount },
            uVelocity: { value: 0 },
            uTime: { value: 0 },
            uBaseOpacity: { value: themeRef.current === 'light' ? 0.22 : 0.30 },
            uIsLight: { value: themeRef.current === 'light' ? 1 : 0 },
          },
        });
        marqueeMesh = new THREE.Mesh(marqueeGeo, marqueeMat);
        marqueeMesh.frustumCulled = false;
        marqueeMesh.renderOrder = -100;
        marqueeMesh.visible = false;
        scene.add(marqueeMesh);
        marqueeMatRef.current = marqueeMat;
      }

      let disposed = false;
      let contextLost = false;
      let shadersCompiled = false;
      let dprMediaQuery: MediaQueryList | null = null;

      const tryWarmupShaders = () => {
        if (disposed || contextLost || shadersCompiled || isSoftwareGl) return;
        if (!readyByIndexRef.current.every(Boolean)) return;
        shadersCompiled = true;
        try {
          renderer.compile(scene, camera);
        } catch {
          // Non-fatal; shaders will compile on draw if compile fails
        }
      };

      // Load certificate image textures & build initial editorial canvas texture
      const loader = new THREE.TextureLoader();
      loader.setCrossOrigin('anonymous');

      const loadEditorialForTheme = async (targetTheme: ThemeMode, token: number) => {
        const dprCap = isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 1);
        const texMax = isSoftwareGl || window.innerWidth < 768 ? Math.min(2048, maxTextureSize) : maxTextureSize;
        const dims = computeEditorialCanvasDimensions(1414, 1000, dprCap, texMax);
        const renderedCanvas = await renderEngineeringEditorialCanvas(targetTheme, dims.width, dims.height);
        if (disposed || token !== editorialGenTokenRef.current) return;

        const nextTex = new THREE.CanvasTexture(renderedCanvas);
        configureSharpTexture(nextTex, maxAnisotropy);
        eagerUploadTexture(renderer, nextTex, contextLost);

        for (let i = 0; i < currentItems.length; i += 1) {
          if (currentItems[i].plateKind !== 'editorial-engineering') continue;
          const prevTex = editorialTextures.get(i);
          materials[i].uniforms.uMap.value = nextTex;
          editorialTextures.set(i, nextTex);
          readyByIndexRef.current[i] = true;
          if (prevTex && prevTex !== nextTex) {
            prevTex.dispose();
          }
        }
        tryWarmupShaders();
        motionRef.current.dirty = true;
        emitStatus(availableRef.current && !contextLost);
        wakeLoopFnRef.current?.();
      };

      const hasEditorial = currentItems.some((item) => item.plateKind === 'editorial-engineering');
      if (hasEditorial) {
        const token = ++editorialGenTokenRef.current;
        void loadEditorialForTheme(themeRef.current, token);
      }

      if (shouldMountMarquee && marqueeMat && marqueeMesh) {
        const initMarqueeTexture = async () => {
          if (typeof document !== 'undefined' && document.fonts?.ready) {
            try {
              await document.fonts.ready;
            } catch {
              // Proceed with fallback font metrics
            }
          }
          if (disposed || !marqueeMat || !marqueeMesh) return;
          const safeMaxTex = Math.min(4096, maxTextureSize);
          const slotW = Math.max(512, Math.floor(safeMaxTex / marqueeWordCount));
          const marqueeCanvas = renderBackgroundMarqueeCanvas(marqueeWords, slotW, 280);
          const nextMarqueeTex = new THREE.CanvasTexture(marqueeCanvas);
          nextMarqueeTex.wrapS = THREE.RepeatWrapping;
          nextMarqueeTex.wrapT = THREE.ClampToEdgeWrapping;
          nextMarqueeTex.generateMipmaps = false;
          nextMarqueeTex.minFilter = THREE.LinearFilter;
          nextMarqueeTex.magFilter = THREE.LinearFilter;
          nextMarqueeTex.needsUpdate = true;
          eagerUploadTexture(renderer, nextMarqueeTex, contextLost);
          if (marqueeTex && marqueeTex !== nextMarqueeTex) {
            marqueeTex.dispose();
          }
          marqueeTex = nextMarqueeTex;
          marqueeMat.uniforms.uMap.value = nextMarqueeTex;
          marqueeMesh.visible = true;
          motionRef.current.dirty = true;
          wakeLoopFnRef.current?.();
        };
        void initMarqueeTexture();
      }

      currentItems.forEach((item, idx) => {
        if (item.plateKind === 'editorial-engineering' || !item.imageSrc) return;
        loader.load(
          item.imageSrc,
          (texture) => {
            if (disposed) {
              texture.dispose();
              return;
            }
            configureSharpTexture(texture, maxAnisotropy);
            eagerUploadTexture(renderer, texture, contextLost);
            loadedTextures.push(texture);
            materials[idx].uniforms.uMap.value = texture;
            readyByIndexRef.current[idx] = true;
            tryWarmupShaders();
            motionRef.current.dirty = true;
            emitStatus(availableRef.current && !contextLost);
            wakeLoopFnRef.current?.();
          },
          undefined,
          () => {
            if (disposed) return;
            readyByIndexRef.current[idx] = false;
            emitStatus(availableRef.current && !contextLost);
          }
        );
      });

      const updateContainerDiagnostics = (isDrawing: boolean) => {
        container.setAttribute('data-webgl-role', 'curved-paper-stage');
        container.setAttribute('data-webgl-active', isDrawing ? 'true' : 'false');
        container.setAttribute('data-webgl-dpr', String(renderer.getPixelRatio()));
        container.setAttribute('data-webgl-buffer', `${canvas.width}x${canvas.height}`);
        container.setAttribute('data-webgl-segments', `${SEGMENTS_X}x${SEGMENTS_Y}`);
        container.setAttribute('data-webgl-max-anisotropy', String(maxAnisotropy));
      };

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        if (disposed) return;
        contextLost = true;
        availableRef.current = false;
        canvas.style.opacity = '0';
        canvas.style.visibility = 'hidden';
        updateContainerDiagnostics(false);
        emitStatus(false);
      };

      const handleContextRestored = () => {
        if (disposed) return;
        contextLost = false;
        shadersCompiled = false;
        availableRef.current = true;
        motionRef.current.amplitude = IDLE_AMPLITUDE;
        motionRef.current.velocity = 0;
        motionRef.current.velSpringVel = 0;
        motionRef.current.targetVelocity = 0;
        motionRef.current.waveInertia = 0;
        motionRef.current.waveInertiaVel = 0;
        motionRef.current.tiltRad = 0;
        motionRef.current.dirty = true;
        syncSizeFnRef.current?.();
        emitStatus(true);
        wakeLoopFnRef.current?.();
      };

      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const syncSize = () => {
        if (disposed || !container) return;
        const dpr = computeCurrentPixelRatio();
        if (renderer.getPixelRatio() !== dpr) {
          renderer.setPixelRatio(dpr);
        }

        const rect = container.getBoundingClientRect();
        const stageW = Math.max(1, Math.round(rect.width || window.innerWidth));
        const stageH = Math.max(1, Math.round(rect.height || dimsRef.current.stageHeightPx));
        const baseCardH = Math.max(1, dimsRef.current.panelWidthPx / BASE_CARD_ASPECT);
        const isVert = layoutModeRef.current === 'vertical';
        const activeFov = isVert ? VERTICAL_FOV_DEG : FOV_DEG;
        const activeHalfTan = isVert ? VERTICAL_HALF_TAN : HALF_TAN;

        renderer.setSize(stageW, stageH, false);
        camera.fov = activeFov;
        camera.aspect = stageW / stageH;

        const visibleWorldH = (stageH / baseCardH) * CAMERA_MARGIN_SCALE;
        const camZ = visibleWorldH / (2 * activeHalfTan);
        camera.position.set(0, 0, camZ);
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();

        // Scale the curved marquee plane cleanly behind the vertical conveyor belt
        if (marqueeMesh) {
          const marqueeZ = -1.65;
          const distToCam = camZ - marqueeZ;
          const visibleHAtZ = 2 * distToCam * activeHalfTan;
          const visibleWAtZ = visibleHAtZ * camera.aspect;
          marqueeMesh.position.set(0, 0, marqueeZ);
          marqueeMesh.scale.set(visibleWAtZ * 1.12, visibleHAtZ * 0.42, 1);
        }

        motionRef.current.dirty = true;
        wakeLoopFnRef.current?.();
      };

      const onDprChange = () => {
        syncSize();
        watchDprChanges();
      };

      const watchDprChanges = () => {
        if (typeof window.matchMedia !== 'function') return;
        dprMediaQuery?.removeEventListener('change', onDprChange);
        dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
        dprMediaQuery.addEventListener('change', onDprChange);
      };

      syncSizeFnRef.current = syncSize;
      syncSize();
      watchDprChanges();
      emitStatus(true);

      const resizeObserver =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
      resizeObserver?.observe(container);
      window.addEventListener('orientationchange', syncSize, { passive: true });

      let frameId = 0;
      let timeoutId = 0;
      let loopScheduled = false;
      let lastTime = performance.now();
      let elapsedTime = 0;
      let lastReportedVel = -1;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync !== 'function') {
          timeoutId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      };

      const scheduleNext = () => {
        if (disposed || loopScheduled) return;
        loopScheduled = true;
        if (isSoftwareGl) {
          afterDraw(() => {
            loopScheduled = false;
            if (!disposed) tick(performance.now());
          });
        } else {
          frameId = window.requestAnimationFrame((now) => {
            loopScheduled = false;
            tick(now);
          });
        }
      };

      const tick = (now: number) => {
        if (disposed) return;

        // Strictly clamp deltaTime <= 0.033s to prevent first-frame velocity spikes
        const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        const m = motionRef.current;
        const allowMotion = idleEnabledRef.current;

        if (!allowMotion) {
          m.velocity = 0;
          m.velSpringVel = 0;
          m.targetVelocity = 0;
          m.waveInertia = 0;
          m.waveInertiaVel = 0;
          m.dragPhase = 0;
          m.tiltRad = 0;
          m.amplitude = 0;
          idleBlendRef.current = 0;
          elapsedTime = 0;
        } else {
          idleBlendRef.current = Math.min(1, idleBlendRef.current + dt / 0.55);

          const keep = Math.pow(1 - VELOCITY_DAMPING, dt * 60);
          if (now - m.lastSignalMs > 55) {
            m.targetVelocity *= keep;
          }
          // Soft damped spring (2 substeps for frame-rate stability) returns velocity to 0 organically
          const subDt = dt * 0.5;
          for (let s = 0; s < 2; s += 1) {
            const springForce =
              (m.targetVelocity - m.velocity) * VEL_SPRING_STIFFNESS -
              m.velSpringVel * VEL_SPRING_DAMPING;
            m.velSpringVel += springForce * subDt;
            m.velocity += m.velSpringVel * subDt;
          }
          if (
            Math.abs(m.velocity) < 0.0008 &&
            Math.abs(m.velSpringVel) < 0.002 &&
            Math.abs(m.targetVelocity) < 0.0008
          ) {
            m.velocity = 0;
            m.velSpringVel = 0;
            m.targetVelocity = 0;
          }
        }

        const velNorm = allowMotion
          ? Math.min(1, Math.max(Math.abs(m.velocity), Math.abs(m.waveInertia) * 0.65))
          : 0;
        if (Math.abs(velNorm - lastReportedVel) > 0.002 || (velNorm === 0 && lastReportedVel !== 0)) {
          lastReportedVel = velNorm;
          onVelocityRef.current?.(velNorm);
        }

        if (allowMotion) {
          // Decoupled bottom-edge wave inertia pendulum provides natural ~300ms follow-through sway
          const waveNext = stepWaveInertiaPendulum(
            m.waveInertia,
            m.waveInertiaVel,
            m.velocity,
            dt
          );
          m.waveInertia = waveNext.waveInertia;
          m.waveInertiaVel = waveNext.waveInertiaVel;

          // Subtle Z-axis velocity tilt (max ±1.5°) tracks card speed and settles strictly upright
          const targetTilt = computeVelocityTiltRad(m.velocity);
          const tiltAlpha = 1 - Math.exp(-12.5 * dt);
          m.tiltRad += (targetTilt - m.tiltRad) * tiltAlpha;
          if (Math.abs(m.tiltRad) < 0.00012 && Math.abs(targetTilt) < 0.00012) {
            m.tiltRad = 0;
          }
        }

        const anyReady = readyByIndexRef.current.some(Boolean);
        const canDraw = !contextLost && visibleRef.current && !isHidden && anyReady;

        if (!canDraw) {
          canvas.style.opacity = '0';
          canvas.style.visibility = 'hidden';
          updateContainerDiagnostics(false);
          m.dirty = false;
          return;
        }

        // Advance continuous idle breathing wave and lagging bottom-hem drag phase only once active
        const idleBlend = idleBlendRef.current;
        if (allowMotion) {
          elapsedTime += dt;
          m.dragPhase += m.waveInertia * dt * DRAG_PHASE_SPEED;
        }

        const effectiveWaveVel = allowMotion ? Math.max(-1, Math.min(1, m.waveInertia)) : 0;
        const effectiveAbsWaveVel = Math.abs(effectiveWaveVel);
        const chroma = allowMotion
          ? Math.min(
              MAX_CHROMA,
              (IDLE_CHROMA +
                Math.pow(Math.min(1, effectiveAbsWaveVel), 1.1) * (MAX_CHROMA - IDLE_CHROMA)) *
                idleBlend
            )
          : 0;
        m.amplitude = allowMotion
          ? (IDLE_AMPLITUDE + effectiveAbsWaveVel * (MAX_AMPLITUDE - IDLE_AMPLITUDE)) * idleBlend
          : 0;

        const dpr = renderer.getPixelRatio();
        const baseCardH = Math.max(1, dimsRef.current.panelWidthPx / BASE_CARD_ASPECT);
        const pxToWorld = CAMERA_MARGIN_SCALE / baseCardH;
        const poses = posesRef.current;

        for (let i = 0; i < meshes.length; i += 1) {
          const mesh = meshes[i];
          const mat = materials[i];
          const pose = poses[i];

          if (!readyByIndexRef.current[i] || !pose || pose.opacity <= 0.01) {
            mesh.visible = false;
            continue;
          }

          // Scale visual mesh ~5.5% smaller inside stationary viewfinder brackets so wavy edges float cleanly
          const isVertical = layoutModeRef.current === 'vertical';
          const itemAspect = itemAspects[i] || BASE_CARD_ASPECT;
          const heightScale = BASE_CARD_ASPECT / itemAspect;
          const finalScale = pose.scale * FLOATING_CARD_SCALE;
          const isFullyAtRest =
            !allowMotion ||
            (Math.abs(m.velocity) < 0.002 &&
              effectiveAbsWaveVel < 0.002 &&
              Math.abs(m.tiltRad) < 0.0002);
          const snappedX = isFullyAtRest ? snapToDevicePixel(pose.xPx, dpr) : pose.xPx;
          // Three.js +Y is up; DOM CSS +Y is down, so negate yPx cleanly
          const rawY = pose.yPx ?? 0;
          const snappedY = isFullyAtRest ? snapToDevicePixel(rawY, dpr) : rawY;
          const worldZ = (pose.zOffsetPx ?? 0) * pxToWorld + pose.zIndex * 0.0005;

          mesh.visible = true;
          mesh.position.set(snappedX * pxToWorld, -snappedY * pxToWorld, worldZ);
          mesh.scale.set(finalScale, finalScale * heightScale, 1);
          mesh.rotation.x = pose.rotateXRad ?? 0;
          mesh.rotation.z = isVertical
            ? (pose.rotateZRad ?? 0) + m.tiltRad * 0.45
            : m.tiltRad;
          mesh.renderOrder = pose.zIndex;

          const absD = Math.abs(pose.circularOffset);
          // Keep all visible slides (center + peeking prev/next edges) curving organically in 3D
          const spatialWeight = allowMotion
            ? Math.min(
                1,
                0.66 + 0.34 * Math.exp(-absD * absD * 2.4) + 0.22 * Math.exp(-(absD - 1) * (absD - 1) * 1.8)
              ) * idleBlend
            : 0;
          const focus = computeMonochromeFocus(pose.circularOffset).focus;

          mat.uniforms.uTime.value = elapsedTime + i * 0.9;
          mat.uniforms.uAmplitude.value = m.amplitude;
          mat.uniforms.uVelocity.value = effectiveWaveVel;
          mat.uniforms.uDragPhase.value = m.dragPhase;
          mat.uniforms.uWaveActive.value = spatialWeight;
          mat.uniforms.uVerticalMode.value = isVertical ? 1 : 0;
          mat.uniforms.uOpacity.value = pose.opacity;
          mat.uniforms.uFocus.value = focus;
          mat.uniforms.uChroma.value = chroma;
          mat.uniforms.uSoftness.value = REST_SOFTNESS;
        }

        // Sync giant curved background typography ribbon 1:1 with continuous carousel progress
        if (marqueeMat && marqueeMesh && marqueeTex) {
          const wrappedProg =
            ((marqueeProgressRef.current % marqueeWordCount) + marqueeWordCount) % marqueeWordCount;
          marqueeMat.uniforms.uOffsetU.value = (wrappedProg + 0.5) / marqueeWordCount - 0.5;
          marqueeMat.uniforms.uVelocity.value = effectiveWaveVel;
          marqueeMat.uniforms.uTime.value = elapsedTime;
          marqueeMat.uniforms.uIsLight.value = themeRef.current === 'light' ? 1 : 0;
          marqueeMat.uniforms.uBaseOpacity.value = themeRef.current === 'light' ? 0.22 : 0.30;
          marqueeMesh.visible = true;
        }

        try {
          renderer.clear(true, true, false);
          renderer.render(scene, camera);
        } catch {
          contextLost = true;
          availableRef.current = false;
          m.active = false;
          m.amplitude = IDLE_AMPLITUDE;
          canvas.style.opacity = '0';
          canvas.style.visibility = 'hidden';
          updateContainerDiagnostics(false);
          emitStatus(false);
          return;
        }

        canvas.style.visibility = 'visible';
        canvas.style.opacity = '1';
        updateContainerDiagnostics(true);
        m.dirty = false;

        // Keep breathing continuously while visible (pauses cleanly on tab hide or unmount)
        scheduleNext();
      };

      const stopScheduledLoop = () => {
        if (frameId !== 0) {
          window.cancelAnimationFrame(frameId);
          frameId = 0;
        }
        if (timeoutId !== 0) {
          window.clearTimeout(timeoutId);
          timeoutId = 0;
        }
        loopScheduled = false;
      };

      wakeLoopFnRef.current = () => {
        if (disposed || loopScheduled) return;
        lastTime = performance.now();
        scheduleNext();
      };

      const unsubscribeLifecycle = subscribePageLifecycle({
        listenFocus: true,
        onHide: () => {
          stopScheduledLoop();
          const m = motionRef.current;
          m.amplitude = IDLE_AMPLITUDE;
          m.velocity = 0;
          m.velSpringVel = 0;
          m.targetVelocity = 0;
          m.waveInertia = 0;
          m.waveInertiaVel = 0;
          m.tiltRad = 0;
          updateContainerDiagnostics(false);
        },
        onResume: () => {
          if (disposed) return;
          lastTime = performance.now();
          motionRef.current.dirty = true;
          syncSize();
          if (!contextLost && visibleRef.current) {
            wakeLoopFnRef.current?.();
          }
        },
      });

      updateContainerDiagnostics(false);
      wakeLoopFnRef.current();

      return () => {
        disposed = true;
        editorialGenTokenRef.current += 1;
        unsubscribeLifecycle();
        stopScheduledLoop();
        resizeObserver?.disconnect();
        dprMediaQuery?.removeEventListener('change', onDprChange);
        window.removeEventListener('orientationchange', syncSize);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);

        loadedTextures.forEach((tex) => tex.dispose());
        editorialTextures.forEach((tex) => tex.dispose());
        editorialTextures.clear();
        marqueeTex?.dispose();
        marqueeMat?.dispose();
        marqueeGeo?.dispose();
        placeholderTex.dispose();
        materials.forEach((mat) => mat.dispose());
        geometry.dispose();
        renderer.dispose();
        try {
          renderer.forceContextLoss();
        } catch {
          // Ignore if browser already released the context
        }

        rendererRef.current = null;
        materialsRef.current = [];
        marqueeMatRef.current = null;
        syncSizeFnRef.current = null;
        wakeLoopFnRef.current = null;
        emitStatusRef.current = null;

        motionRef.current.active = false;
        motionRef.current.amplitude = IDLE_AMPLITUDE;
        motionRef.current.velocity = 0;
        motionRef.current.velSpringVel = 0;
        motionRef.current.targetVelocity = 0;
        motionRef.current.waveInertia = 0;
        motionRef.current.waveInertiaVel = 0;
        motionRef.current.tiltRad = 0;
        availableRef.current = false;
        onStatusRef.current?.(currentItems.map(() => false), false);
      };
    }, []);

    // Regenerate the procedural Engineering editorial plate texture cleanly when Light/Dark theme toggles
    useEffect(() => {
      if (marqueeMatRef.current) {
        marqueeMatRef.current.uniforms.uIsLight.value = theme === 'light' ? 1 : 0;
        marqueeMatRef.current.uniforms.uBaseOpacity.value = theme === 'light' ? 0.22 : 0.30;
        motionRef.current.dirty = true;
        wakeLoopFnRef.current?.();
      }
      if (typeof window === 'undefined') return;
      const renderer = rendererRef.current;
      const materials = materialsRef.current;
      const currentItems = itemsRef.current;
      if (!renderer || materials.length === 0 || !availableRef.current) return;
      if (!currentItems.some((item) => item.plateKind === 'editorial-engineering')) return;

      const token = ++editorialGenTokenRef.current;
      const isSoftwareGl = isSoftwareGlRef.current;
      const dprCap = isSoftwareGl ? 1 : Math.min(2, window.devicePixelRatio || 1);
      const maxTextureSize = renderer.capabilities.maxTextureSize || 2048;
      const texMax = isSoftwareGl || window.innerWidth < 768 ? Math.min(2048, maxTextureSize) : maxTextureSize;
      const dims = computeEditorialCanvasDimensions(1414, 1000, dprCap, texMax);
      let cancelled = false;

      void renderEngineeringEditorialCanvas(theme, dims.width, dims.height).then((renderedCanvas) => {
        if (cancelled || token !== editorialGenTokenRef.current || !rendererRef.current) return;
        const nextTex = new THREE.CanvasTexture(renderedCanvas);
        configureSharpTexture(nextTex, maxAnisotropyRef.current);
        eagerUploadTexture(renderer, nextTex, false);

        for (let i = 0; i < currentItems.length; i += 1) {
          if (currentItems[i].plateKind !== 'editorial-engineering') continue;
          const prevTex = editorialTexturesRef.current.get(i);
          materials[i].uniforms.uMap.value = nextTex;
          editorialTexturesRef.current.set(i, nextTex);
          readyByIndexRef.current[i] = true;
          if (prevTex && prevTex !== nextTex) {
            prevTex.dispose();
          }
        }
        motionRef.current.dirty = true;
        emitStatusRef.current?.(availableRef.current);
        wakeLoopFnRef.current?.();
      });

      return () => {
        cancelled = true;
      };
    }, [theme]);

    useEffect(() => {
      motionRef.current.dirty = true;
      if (!visible) {
        motionRef.current.active = false;
        motionRef.current.amplitude = 0;
        motionRef.current.velocity = 0;
        motionRef.current.velSpringVel = 0;
        motionRef.current.targetVelocity = 0;
        motionRef.current.waveInertia = 0;
        motionRef.current.waveInertiaVel = 0;
        motionRef.current.dragPhase = 0;
        motionRef.current.tiltRad = 0;
        idleBlendRef.current = 0;
      }
      wakeLoopFnRef.current?.();
    }, [visible]);

    useEffect(() => {
      const m = motionRef.current;
      m.dirty = true;
      if (!idleEnabled) {
        m.active = false;
        m.amplitude = 0;
        m.velocity = 0;
        m.velSpringVel = 0;
        m.targetVelocity = 0;
        m.waveInertia = 0;
        m.waveInertiaVel = 0;
        m.dragPhase = 0;
        m.tiltRad = 0;
        idleBlendRef.current = 0;
      } else {
        m.lastSignalMs = performance.now();
      }
      wakeLoopFnRef.current?.();
    }, [idleEnabled]);

    useEffect(() => {
      syncSizeFnRef.current?.();
    }, [panelWidthPx, evenStageHeightPx, layoutMode]);

    const isVertical = layoutMode === 'vertical';
    return (
      <div
        ref={mountRef}
        aria-hidden="true"
        data-testid="webgl-flag-stage"
        data-layout-mode={layoutMode}
        className={
          isVertical
            ? 'pointer-events-none fixed inset-0 z-[10] border-0 bg-transparent shadow-none outline-none'
            : 'pointer-events-none absolute left-0 right-0 top-1/2 z-[102] -translate-y-1/2 border-0 bg-transparent shadow-none outline-none'
        }
        style={isVertical ? { height: '100dvh', width: '100vw' } : { height: `${evenStageHeightPx}px` }}
      />
    );
  }
);
