import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SculptureKey } from '../../data/philosophy';
import { computeAnchorOpacity } from '../../utils/navigation';
import {
  buildPrincipleObject,
  createDarkStudioEnvironment,
  type BuiltPrincipleObject,
} from './PrincipleObject';
import {
  getLayoutProfile,
  getWorldStationPosition,
  type PrincipleSculptureKey,
  type PrinciplesTimelineState,
} from '../../utils/principlesTimeline';

interface Philosophy3DSceneProps {
  activeSculptureKey: SculptureKey;
  anchorRefs: React.MutableRefObject<Partial<Record<SculptureKey, HTMLDivElement | null>>>;
  timelineStateRef?: React.MutableRefObject<PrinciplesTimelineState | null>;
  embedded?: boolean;
  onWebglFallback?: (unavailable: boolean) => void;
}

const SCULPTURE_KEYS: PrincipleSculptureKey[] = [
  'p01',
  'p02',
  'p03',
  'p04',
  'p05',
  'p06',
  'p07',
  'p08',
  'p09',
  'p10',
];

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface SceneSlotState {
  obj: BuiltPrincipleObject;
  opacity: number;
  scale: number;
  posX: number;
  posY: number;
  posZ: number;
  ringPitch: number;
  ringRoll: number;
  planetYaw: number;
  positioned: boolean;
}

/**
 * Single shared full-viewport WebGL canvas (zero scissor clipping, zero extra contexts).
 * Smoothly cross-fades, scales, drifts, and rotates outgoing and incoming iridescent
 * sculptures in perfect lockstep with their full-viewport DOM anchors.
 */
export function Philosophy3DScene({
  activeSculptureKey,
  anchorRefs,
  timelineStateRef,
  embedded = false,
  onWebglFallback,
}: Philosophy3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [fallback, setFallback] = useState(false);
  const activeKeyRef = useRef<SculptureKey>(activeSculptureKey);
  const wakeRef = useRef<() => void>(() => {});

  useEffect(() => {
    activeKeyRef.current = activeSculptureKey;
    wakeRef.current();
  }, [activeSculptureKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
        stencil: false,
      });
    } catch {
      setFallback(true);
      onWebglFallback?.(true);
      return;
    }

    const getViewportSize = () => {
      if (embedded) {
        const w = Math.max(container.clientWidth || window.innerWidth, 1);
        const h = Math.max(container.clientHeight || window.innerHeight, 1);
        return { w, h };
      }
      return {
        w: Math.max(window.innerWidth, 1),
        h: Math.max(window.innerHeight, 1),
      };
    };

    const initialSize = getViewportSize();
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialSize.w, initialSize.h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const rootScene = new THREE.Scene();

    // High-contrast dark-studio PMREM environment tuned for Luxury Metallic Purple Chrome
    const studioEnvMap = createDarkStudioEnvironment(renderer);
    rootScene.environment = studioEnvMap;

    // Cinematic studio lighting rig aligned with the hero Obsidian Möbius Ribbon:
    // rich electric-purple & vivid-purple rims paired with crisp silver-chrome edge key highlights.
    // Subtle deep-violet ambient floor (#3b0764) keeping inner curves legible on pure #000000 OLED
    const ambientFloor = new THREE.AmbientLight('#3b0764', 0.38);
    rootScene.add(ambientFloor);

    const hemiLight = new THREE.HemisphereLight('#3b187c', '#05020c', 0.0);
    rootScene.add(hemiLight);

    // Cool silver-white edge key reduced 30% so purple stays rich and saturated
    const coolEdgeKey = new THREE.DirectionalLight('#F5F3FF', 2.94);
    coolEdgeKey.position.set(-1.6, 6.2, 4.6);
    rootScene.add(coolEdgeKey);

    // Saturated electric violet-purple rim lights (#9333EA / #8B5CF6)
    const rimLeft = new THREE.DirectionalLight('#9333EA', 8.2);
    rimLeft.position.set(-4.2, 1.8, -2.2);
    rootScene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight('#8B5CF6', 7.8);
    rimRight.position.set(4.2, -1.2, -2.4);
    rootScene.add(rimRight);

    // Primary Saturated Electric-Purple Front Key pair (#8B5CF6 & #9333EA, intensity 4.8)
    // aimed directly at the default resting front-facing angle of every sculpture (01–10)
    const frontPurpleKey = new THREE.DirectionalLight('#8B5CF6', 4.8);
    frontPurpleKey.position.set(-1.3, 2.4, 6.2);
    rootScene.add(frontPurpleKey);

    const violetGrazing = new THREE.DirectionalLight('#9333EA', 4.8);
    violetGrazing.position.set(1.5, 1.8, 6.0);
    rootScene.add(violetGrazing);

    // Focused cool silver-white (#F8FAFC) key/rim lights reduced 30%
    const silverKeyTopRight = new THREE.DirectionalLight('#F8FAFC', 3.61);
    silverKeyTopRight.position.set(4.8, 5.2, 2.4);
    rootScene.add(silverKeyTopRight);

    const silverRimFrontLeft = new THREE.DirectionalLight('#F8FAFC', 2.66);
    silverRimFrontLeft.position.set(-4.8, 2.6, 4.2);
    rootScene.add(silverRimFrontLeft);

    // Dedicated "pop-out-of-screen" Electric Violet Back-Rim light (#9333EA, intensity 4.8)
    // locked directly behind the active sculpture at z = -2.8 to carve a razor-sharp silhouette
    const backRimLight = new THREE.PointLight('#9333EA', 4.8, 18, 0.35);
    backRimLight.position.set(0, 0, -2.8);
    rootScene.add(backRimLight);

    // Animated orbiting silver key light (#F1F5F9, reduced 30%) anchored front-top of active sculpture
    const orbitSilverKey = new THREE.PointLight('#F1F5F9', 1.68, 24, 0.25);
    orbitSilverKey.position.set(1.8, 2.4, 4.8);
    rootScene.add(orbitSilverKey);

    // Dynamic orbiting saturated electric-purple rim PointLights with subtle ±15% idle drift
    const orbitRimViolet = new THREE.PointLight('#8B5CF6', 2.6, 22, 0.25);
    orbitRimViolet.position.set(-3.8, 2.2, -2.0);
    rootScene.add(orbitRimViolet);

    const orbitRimLavender = new THREE.PointLight('#9333EA', 2.1, 22, 0.25);
    orbitRimLavender.position.set(3.8, -1.8, -1.8);
    rootScene.add(orbitRimLavender);

    const silverLowerRim = new THREE.DirectionalLight('#E9D5FF', 0.0);
    silverLowerRim.position.set(2.6, -3.4, -3.8);
    rootScene.add(silverLowerRim);

    // Unified lighting rig across all ten principles (01–10):
    // saturated electric-purple (#9333EA / #8B5CF6) with restrained cool-silver edges (#F5F3FF).
    const _hemiColBase = new THREE.Color('#000000');
    const _hemiColSemesta = new THREE.Color('#000000');
    const _keyColBase = new THREE.Color('#F5F3FF');
    const _keyColSemesta = new THREE.Color('#F5F3FF');
    const _rimLColBase = new THREE.Color('#9333EA');
    const _rimLColSemesta = new THREE.Color('#9333EA');
    const _rimRColBase = new THREE.Color('#8B5CF6');
    const _rimRColSemesta = new THREE.Color('#8B5CF6');
    const _grazingColBase = new THREE.Color('#9333EA');
    const _grazingColSemesta = new THREE.Color('#9333EA');
    const _lowColBase = new THREE.Color('#000000');
    const _lowColSemesta = new THREE.Color('#000000');
    let semestaLightMix = 1;

    // Camera distance calibrated for confident sculptural presence with zero clipping
    const fov = 34;
    const baseCameraZ = 8.4;
    const computeResponsiveCameraZ = (w: number, h: number) => {
      const aspect = Math.max(w / Math.max(h, 1), 0.35);
      // Gently pull back only on ultra-narrow viewports so scaled sculptures never clip side edges
      const narrowPull = aspect < 0.5 ? (0.5 - aspect) * 3.8 : 0;
      return baseCameraZ + narrowPull;
    };
    let activeCameraZ = computeResponsiveCameraZ(initialSize.w, initialSize.h);
    const camera = new THREE.PerspectiveCamera(fov, initialSize.w / initialSize.h, 0.1, 260);
    camera.position.set(0, 0, activeCameraZ);
    camera.lookAt(0, 0, 0);

    // Pre-allocated camera choreography state (zero GC allocations per frame)
    const camState = { x: 0, y: 0, z: 0, lookX: 0, lookY: 0, rollZ: 0 };
    const worldCam = {
      initialized: false,
      posX: 0,
      posY: 0,
      posZ: activeCameraZ,
      lookX: 0,
      lookY: 0,
      lookZ: 0,
      rollZ: 0,
    };
    const _camLookTarget = new THREE.Vector3();
    const _projVec = new THREE.Vector3();

    const slots = new Map<SculptureKey, SceneSlotState>();

    const ensureSlot = (key: SculptureKey): SceneSlotState => {
      let slot = slots.get(key);
      if (!slot) {
        const obj = buildPrincipleObject(key, renderer);
        obj.group.visible = false;
        rootScene.add(obj.group);
        slot = {
          obj,
          opacity: 0,
          scale: 0.6,
          posX: 0,
          posY: 0,
          posZ: -1.75,
          ringPitch: 0,
          ringRoll: 0,
          planetYaw: 0,
          positioned: false,
        };
        slots.set(key, slot);
      }
      return slot;
    };

    // Pre-warm Semesta slot for crisp transition from Contents into Principle 01
    ensureSlot('p01');
    let lastPrewarmedIndex = 0;

    // Computes untransformed layout midpoint between "The Universe of Possibilities"
    // and "REFLECTION" inside 01 Semesta so the torus knot sits dead-center on mobile/tablet portrait.
    const measureOffsetTopWithin = (el: HTMLElement, ancestor: HTMLElement): number => {
      let top = 0;
      let cur: HTMLElement | null = el;
      while (cur && cur !== ancestor) {
        top += cur.offsetTop;
        const parent = cur.offsetParent as HTMLElement | null;
        if (parent && parent !== ancestor && ancestor.contains(parent)) {
          cur = parent;
        } else {
          break;
        }
      }
      return top;
    };

    const portraitGapCache = new Map<
      SculptureKey,
      { centerY: number; gapHeight: number; stageWidth: number } | null
    >();
    let lastGapLang = typeof document !== 'undefined' ? document.documentElement.lang : 'en';
    let lastGapVw = initialSize.w;
    let lastGapVh = initialSize.h;
    const clearPortraitGapCache = () => {
      portraitGapCache.clear();
    };

    const measurePrinciplePortraitGap = (
      sculptureKey: SculptureKey
    ): { centerY: number; gapHeight: number; stageWidth: number } | null => {
      const currentLang = typeof document !== 'undefined' ? document.documentElement.lang : 'en';
      if (currentLang !== lastGapLang) {
        lastGapLang = currentLang;
        portraitGapCache.clear();
      }
      if (portraitGapCache.has(sculptureKey)) {
        return portraitGapCache.get(sculptureKey) ?? null;
      }

      const principleId = `p-${sculptureKey.slice(1)}`;
      const article = document.querySelector<HTMLElement>(`[data-principle-id="${principleId}"]`);
      if (!article) return null;

      // Prefer the explicit flexible 3D Visual Stage container (untransformed layout box)
      const stageEl = article.querySelector<HTMLElement>('[data-visual-stage]');
      if (stageEl && stageEl.offsetHeight >= 60 && stageEl.offsetWidth > 0) {
        const top = measureOffsetTopWithin(stageEl, article);
        const measured = {
          centerY: top + stageEl.offsetHeight * 0.5,
          gapHeight: stageEl.offsetHeight,
          stageWidth: stageEl.offsetWidth,
        };
        portraitGapCache.set(sculptureKey, measured);
        return measured;
      }

      // Fallback: untransformed span between Heading Area bottom and Reflection Area top
      const headingEl =
        article.querySelector<HTMLElement>('[data-heading-area]') ??
        article.querySelector<HTMLElement>('p.philosophy-subtitle');
      const reflectionEl = article.querySelector<HTMLElement>('[data-reflection-block]');
      if (!headingEl || !reflectionEl) return null;
      const headingBottom = measureOffsetTopWithin(headingEl, article) + headingEl.offsetHeight;
      const reflectionTop = measureOffsetTopWithin(reflectionEl, article);
      const gapHeight = reflectionTop - headingBottom;
      if (gapHeight < 80) return null;
      const measured = {
        centerY: headingBottom + gapHeight * 0.5,
        gapHeight,
        stageWidth: Math.max(reflectionEl.offsetWidth, article.offsetWidth - 48),
      };
      portraitGapCache.set(sculptureKey, measured);
      return measured;
    };

    const pointer = { targetX: 0, targetY: 0, x: 0, y: 0 };

    // Non-blocking interactive hover/drag & touch-drag state exclusively for 01 Semesta.
    // All listeners use { passive: true } and NEVER call preventDefault() so native vertical
    // scrolling and text selection remain 100% smooth and unblocked on every device.
    const semestaHit = { active: false, cx: 0, cy: 0, radius: 140 };
    const semestaInteract = {
      dragging: false,
      pointerId: -1,
      isTouch: false,
      startX: 0,
      startY: 0,
      lastX: 0,
      lastY: 0,
      targetRotX: 0,
      targetRotY: 0,
      rotX: 0,
      rotY: 0,
      velX: 0,
      velY: 0,
      lastMoveTime: 0,
      verticalScrollLocked: false,
    };
    const MAX_INTERACT_ANGLE = THREE.MathUtils.degToRad(68);

    const isInsideSemestaHit = (clientX: number, clientY: number): boolean => {
      if (!semestaHit.active) return false;
      const dx = clientX - semestaHit.cx;
      const dy = clientY - semestaHit.cy;
      return dx * dx + dy * dy <= semestaHit.radius * semestaHit.radius;
    };

    const getStageClientCoords = (clientX: number, clientY: number) => {
      const r = container.getBoundingClientRect();
      return { x: clientX - r.left, y: clientY - r.top };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (prefersReducedMotion || e.pointerType !== 'mouse' || e.button !== 0) return;
      if (e.target instanceof Element && e.target.closest('a, button, input, select, textarea')) return;
      const pt = getStageClientCoords(e.clientX, e.clientY);
      if (!isInsideSemestaHit(pt.x, pt.y)) return;
      semestaInteract.dragging = true;
      semestaInteract.isTouch = false;
      semestaInteract.pointerId = e.pointerId;
      semestaInteract.startX = e.clientX;
      semestaInteract.startY = e.clientY;
      semestaInteract.lastX = e.clientX;
      semestaInteract.lastY = e.clientY;
      semestaInteract.velX = 0;
      semestaInteract.velY = 0;
      semestaInteract.lastMoveTime = performance.now();
      semestaInteract.verticalScrollLocked = false;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer.targetX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointer.targetY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;

      if (semestaInteract.dragging && !semestaInteract.isTouch && e.pointerId === semestaInteract.pointerId) {
        const now = performance.now();
        const dtMs = Math.max(now - semestaInteract.lastMoveTime, 8);
        const dx = e.clientX - semestaInteract.lastX;
        const dy = e.clientY - semestaInteract.lastY;
        semestaInteract.lastX = e.clientX;
        semestaInteract.lastY = e.clientY;
        semestaInteract.lastMoveTime = now;

        const dYaw = dx * 0.0082;
        const dPitch = dy * 0.0068;
        semestaInteract.targetRotY = THREE.MathUtils.clamp(
          semestaInteract.targetRotY + dYaw,
          -MAX_INTERACT_ANGLE,
          MAX_INTERACT_ANGLE
        );
        semestaInteract.targetRotX = THREE.MathUtils.clamp(
          semestaInteract.targetRotX + dPitch,
          -MAX_INTERACT_ANGLE,
          MAX_INTERACT_ANGLE
        );
        semestaInteract.velY = THREE.MathUtils.clamp((dYaw / dtMs) * 1000, -3.2, 3.2);
        semestaInteract.velX = THREE.MathUtils.clamp((dPitch / dtMs) * 1000, -2.6, 2.6);
      }
    };

    const endPointerDrag = () => {
      if (!semestaInteract.isTouch) {
        semestaInteract.dragging = false;
        semestaInteract.pointerId = -1;
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (prefersReducedMotion || e.touches.length !== 1) return;
      if (e.target instanceof Element && e.target.closest('a, button, input, select, textarea')) return;
      const t = e.touches[0];
      const pt = getStageClientCoords(t.clientX, t.clientY);
      if (!isInsideSemestaHit(pt.x, pt.y)) return;
      semestaInteract.dragging = true;
      semestaInteract.isTouch = true;
      semestaInteract.startX = t.clientX;
      semestaInteract.startY = t.clientY;
      semestaInteract.lastX = t.clientX;
      semestaInteract.lastY = t.clientY;
      semestaInteract.velX = 0;
      semestaInteract.velY = 0;
      semestaInteract.lastMoveTime = performance.now();
      semestaInteract.verticalScrollLocked = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!semestaInteract.dragging || !semestaInteract.isTouch || e.touches.length !== 1) return;
      if (semestaInteract.verticalScrollLocked) return;

      const t = e.touches[0];
      const totalDx = Math.abs(t.clientX - semestaInteract.startX);
      const totalDy = Math.abs(t.clientY - semestaInteract.startY);

      // Yield immediately to native vertical scrolling so mobile swipe-down never lags or locks
      if (totalDy > 10 && totalDy > totalDx * 1.15) {
        semestaInteract.verticalScrollLocked = true;
        semestaInteract.dragging = false;
        semestaInteract.isTouch = false;
        return;
      }

      const now = performance.now();
      const dtMs = Math.max(now - semestaInteract.lastMoveTime, 8);
      const dx = t.clientX - semestaInteract.lastX;
      const dy = t.clientY - semestaInteract.lastY;
      semestaInteract.lastX = t.clientX;
      semestaInteract.lastY = t.clientY;
      semestaInteract.lastMoveTime = now;

      const dYaw = dx * 0.0092;
      const dPitch = dy * 0.0046;
      semestaInteract.targetRotY = THREE.MathUtils.clamp(
        semestaInteract.targetRotY + dYaw,
        -MAX_INTERACT_ANGLE,
        MAX_INTERACT_ANGLE
      );
      semestaInteract.targetRotX = THREE.MathUtils.clamp(
        semestaInteract.targetRotX + dPitch,
        -MAX_INTERACT_ANGLE,
        MAX_INTERACT_ANGLE
      );
      semestaInteract.velY = THREE.MathUtils.clamp((dYaw / dtMs) * 1000, -2.8, 2.8);
      semestaInteract.velX = THREE.MathUtils.clamp((dPitch / dtMs) * 1000, -1.8, 1.8);
    };

    const endTouchDrag = () => {
      if (semestaInteract.isTouch) {
        semestaInteract.dragging = false;
        semestaInteract.isTouch = false;
        semestaInteract.verticalScrollLocked = false;
      }
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', endPointerDrag, { passive: true });
    window.addEventListener('pointercancel', endPointerDrag, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', endTouchDrag, { passive: true });
    window.addEventListener('touchcancel', endTouchDrag, { passive: true });

    const onResize = () => {
      const { w, h } = getViewportSize();
      camera.aspect = w / h;
      activeCameraZ = computeResponsiveCameraZ(w, h);
      if (!worldCam.initialized) {
        camera.position.z = activeCameraZ;
      }
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      if (w !== lastGapVw || h !== lastGapVh) {
        lastGapVw = w;
        lastGapVh = h;
        clearPortraitGapCache();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    const ro = embedded ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      if (disposed) return;
      setFallback(true);
      onWebglFallback?.(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let elapsed = 0;
    let lastTime = performance.now();
    let frameId = 0;
    let disposed = false;
    let wasStageVisible = false;
    let isDemandIdle = false;
    let wakeRenderLoop = () => {};

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 7);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 7);
    };

    // Helper: guarantee complete visibility and material state reset on every handoff
    const resetObjectMaterials = (targetObj: BuiltPrincipleObject) => {
      for (let pm = 0; pm < targetObj.physicalMaterials.length; pm++) {
        const pMat = targetObj.physicalMaterials[pm];
        const baseEnv = (pMat.userData.baseEnvMapIntensity as number | undefined) ?? 2.6;
        pMat.transparent = false;
        pMat.opacity = 0;
        pMat.emissiveIntensity = 0;
        pMat.envMapIntensity = baseEnv;
      }
      for (let sm = 0; sm < targetObj.shaderMaterials.length; sm++) {
        targetObj.shaderMaterials[sm].uniforms.uOpacity.value = 0;
      }
      for (let pu = 0; pu < targetObj.physicalUniforms.length; pu++) {
        targetObj.physicalUniforms[pu].uOpacity.value = 0;
      }
      for (let m = 0; m < targetObj.extraMaterials.length; m++) {
        const mat = targetObj.extraMaterials[m];
        if ('opacity' in mat) {
          mat.transparent = true;
          mat.opacity = 0;
        }
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const motionFlag = prefersReducedMotion ? 0 : 1;
      if (!prefersReducedMotion && !document.hidden) {
        elapsed += dt;
      }

      pointer.x = THREE.MathUtils.damp(pointer.x, pointer.targetX, 3.0, dt);
      pointer.y = THREE.MathUtils.damp(pointer.y, pointer.targetY, 3.0, dt);

      const { w: vw, h: vh } = getViewportSize();
      if (vw !== lastGapVw || vh !== lastGapVh) {
        lastGapVw = vw;
        lastGapVh = vh;
        clearPortraitGapCache();
      }

      // Compute visible world dimensions at z=0 so coordinates map 1:1 to stage space
      const worldHeight = 2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * activeCameraZ;
      const worldWidth = worldHeight * (vw / vh);

      const dampRate = isSoftwareGl ? 8.0 : 5.4;
      const tlState = timelineStateRef?.current;
      const hasTimelineGate = timelineStateRef !== undefined;
      const useTimeline = Boolean(tlState && tlState.active);
      const useWorldMode = Boolean(useTimeline && tlState?.worldMode && tlState?.cameraPose);

      // Demand-mode pause when tab is hidden or outside the Ten Principles sequence
      // (switches back to "always" frameloop immediately on scroll/visibility wake).
      if (document.hidden && !isSoftwareGl) {
        isDemandIdle = true;
        return;
      }

      if (hasTimelineGate && !useTimeline) {
        worldCam.initialized = false;
        semestaHit.active = false;
        semestaInteract.dragging = false;
        semestaInteract.isTouch = false;
        semestaInteract.velX = 0;
        semestaInteract.velY = 0;
        semestaInteract.targetRotX = 0;
        semestaInteract.targetRotY = 0;
        semestaInteract.rotX = 0;
        semestaInteract.rotY = 0;
        if (wasStageVisible) {
          slots.forEach((slot) => {
            slot.opacity = 0;
            slot.positioned = false;
            slot.obj.group.visible = false;
            resetObjectMaterials(slot.obj);
          });
          renderer.clear();
          wasStageVisible = false;
        }
        if (container.style.visibility !== 'hidden') {
          container.style.opacity = '0';
          container.style.visibility = 'hidden';
          container.style.filter = 'none';
          container.style.willChange = 'auto';
        }
        if (!isSoftwareGl) {
          isDemandIdle = true;
          return;
        }
        afterDraw(tick);
        return;
      }

      if (hasTimelineGate && useTimeline && !wasStageVisible) {
        wasStageVisible = true;
        container.style.visibility = 'visible';
      }

      const closingExit = useTimeline
        ? THREE.MathUtils.clamp(tlState?.closingExit ?? 0, 0, 1)
        : 0;
      if (hasTimelineGate && useTimeline) {
        if (closingExit > 0.002) {
          const blurPx = closingExit * 12;
          const stageOpacity = Math.max(0, 1 - closingExit);
          container.style.opacity = stageOpacity.toFixed(3);
          container.style.filter = blurPx < 0.08 ? 'none' : `blur(${blurPx.toFixed(2)}px)`;
          container.style.willChange = 'filter, opacity';
        } else {
          if (container.style.opacity !== '1') {
            container.style.opacity = '1';
          }
          if (container.style.filter !== 'none' && container.style.filter !== '') {
            container.style.filter = 'none';
          }
          if (container.style.willChange !== 'auto') {
            container.style.willChange = 'auto';
          }
        }
      }

      if (useTimeline && tlState) {
        // Pre-warm two upcoming stations along the 3D corridor so approaching sculptures never pop in
        const maxWarm = Math.min(tlState.activeIndex + (useWorldMode ? 2 : 1), SCULPTURE_KEYS.length - 1);
        for (let wi = Math.max(0, lastPrewarmedIndex + 1); wi <= maxWarm; wi += 1) {
          const nextKey = SCULPTURE_KEYS[wi];
          if (!slots.has(nextKey)) {
            ensureSlot(nextKey);
          }
          lastPrewarmedIndex = wi;
        }
      }

      // Smoothly dial ambient/front lights down exclusively while 01 Semesta is active
      // so dark liquid-chrome shadows merge sharply into pure #000000 (zero pink wash).
      const targetSemestaMix = useTimeline && tlState ? (tlState.activeIndex === 0 ? 1 : 0) : activeKeyRef.current === 'p01' ? 1 : 0;
      semestaLightMix = THREE.MathUtils.damp(semestaLightMix, targetSemestaMix, 5.2, dt);

      // Update damped interactive inertia & graceful spring-back for 01 Semesta
      if (!semestaHit.active || prefersReducedMotion) {
        semestaInteract.dragging = false;
        semestaInteract.isTouch = false;
        semestaInteract.velX = 0;
        semestaInteract.velY = 0;
        semestaInteract.targetRotX = THREE.MathUtils.damp(semestaInteract.targetRotX, 0, 2.4, dt);
        semestaInteract.targetRotY = THREE.MathUtils.damp(semestaInteract.targetRotY, 0, 2.4, dt);
      } else if (!semestaInteract.dragging) {
        semestaInteract.targetRotX = THREE.MathUtils.clamp(
          semestaInteract.targetRotX + semestaInteract.velX * dt,
          -MAX_INTERACT_ANGLE,
          MAX_INTERACT_ANGLE
        );
        semestaInteract.targetRotY = THREE.MathUtils.clamp(
          semestaInteract.targetRotY + semestaInteract.velY * dt,
          -MAX_INTERACT_ANGLE,
          MAX_INTERACT_ANGLE
        );
        const velDecay = Math.exp(-4.8 * dt);
        semestaInteract.velX *= velDecay;
        semestaInteract.velY *= velDecay;
        // Soft spring return toward neutral poise when released
        semestaInteract.targetRotX = THREE.MathUtils.damp(semestaInteract.targetRotX, 0, 1.15, dt);
        semestaInteract.targetRotY = THREE.MathUtils.damp(semestaInteract.targetRotY, 0, 1.15, dt);
      }
      const interactDamp = isSoftwareGl ? 7.5 : semestaInteract.dragging ? 8.2 : 4.2;
      semestaInteract.rotX = THREE.MathUtils.damp(semestaInteract.rotX, semestaInteract.targetRotX, interactDamp, dt);
      semestaInteract.rotY = THREE.MathUtils.damp(semestaInteract.rotY, semestaInteract.targetRotY, interactDamp, dt);
      semestaHit.active = false;

      // Slow continuous orbital drift (0.45 rad/s) & subtle ±8% luminous pulse
      const orbitSin = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.45);
      const orbitCos = prefersReducedMotion ? 0 : Math.cos(elapsed * 0.45);
      const pulseA = prefersReducedMotion ? 1 : 1 + 0.08 * Math.sin(elapsed * 0.9);
      const pulseB = prefersReducedMotion ? 1 : 1 + 0.08 * Math.cos(elapsed * 0.72);

      ambientFloor.intensity = 0.38;
      hemiLight.color.lerpColors(_hemiColBase, _hemiColSemesta, semestaLightMix);
      hemiLight.intensity = 0.0;
      coolEdgeKey.color.lerpColors(_keyColBase, _keyColSemesta, semestaLightMix);
      coolEdgeKey.intensity = 2.94 * pulseB;
      rimLeft.color.lerpColors(_rimLColBase, _rimLColSemesta, semestaLightMix);
      rimLeft.intensity = 8.2 * pulseA;
      rimRight.color.lerpColors(_rimRColBase, _rimRColSemesta, semestaLightMix);
      rimRight.intensity = 7.8 * pulseB;
      frontPurpleKey.intensity = 4.8 * pulseA;
      violetGrazing.color.set('#9333EA');
      violetGrazing.intensity = 4.8 * pulseB;
      silverKeyTopRight.intensity = 3.61 * pulseB;
      silverRimFrontLeft.intensity = 2.66 * pulseA;
      orbitRimViolet.intensity = 2.6 * pulseA;
      orbitRimLavender.intensity = 2.1 * pulseB;
      orbitSilverKey.intensity = 1.68 * pulseB;
      backRimLight.intensity = 4.8 * pulseA;
      silverLowerRim.color.lerpColors(_lowColBase, _lowColSemesta, semestaLightMix);
      silverLowerRim.intensity = 0.0;

      // True continuous camera pose vs legacy offset camera
      let rigOriginX = 0;
      let rigOriginY = 0;
      let rigOriginZ = 0;

      if (useWorldMode && tlState?.cameraPose) {
        const pose = tlState.cameraPose;
        if (!worldCam.initialized || pose.inSwitchGap || pose.inEntrance) {
          // Zero secondary WebGL lag during Directional Zoom-In Arrival & dark clearance reset
          // so camera and sculpture stop instantaneously wherever scrolling stops.
          worldCam.initialized = true;
          worldCam.posX = pose.posX;
          worldCam.posY = pose.posY;
          worldCam.posZ = pose.posZ;
          worldCam.lookX = pose.lookX;
          worldCam.lookY = pose.lookY;
          worldCam.lookZ = pose.lookZ;
          worldCam.rollZ = pose.rollZ;
        } else {
          // Preserve exact existing damping for Reading State & approved comet-like exit flight
          const wDamp = prefersReducedMotion ? 30 : isSoftwareGl ? 24 : 20;
          worldCam.posX = THREE.MathUtils.damp(worldCam.posX, pose.posX, wDamp, dt);
          worldCam.posY = THREE.MathUtils.damp(worldCam.posY, pose.posY, wDamp, dt);
          worldCam.posZ = THREE.MathUtils.damp(worldCam.posZ, pose.posZ, wDamp, dt);
          worldCam.lookX = THREE.MathUtils.damp(worldCam.lookX, pose.lookX, wDamp, dt);
          worldCam.lookY = THREE.MathUtils.damp(worldCam.lookY, pose.lookY, wDamp, dt);
          worldCam.lookZ = THREE.MathUtils.damp(worldCam.lookZ, pose.lookZ, wDamp, dt);
          worldCam.rollZ = THREE.MathUtils.damp(worldCam.rollZ, pose.rollZ, wDamp, dt);
        }

        camera.position.set(worldCam.posX, worldCam.posY, worldCam.posZ);
        _camLookTarget.set(worldCam.lookX, worldCam.lookY, worldCam.lookZ);
        camera.lookAt(_camLookTarget);
        if (Math.abs(worldCam.rollZ) > 0.0001) {
          camera.rotateZ(worldCam.rollZ);
        }
        // Keep studio lighting rig centered on the active sculpture's true world position
        // (including distant entrance offset) so incoming metallic chrome shines identically.
        if (pose.activeIndex !== null) {
          const activeStation = getWorldStationPosition(
            pose.activeIndex,
            getLayoutProfile(vw, vh)
          );
          rigOriginX = activeStation.x + pose.objOffsetX;
          rigOriginY = activeStation.y + pose.objOffsetY;
          rigOriginZ = activeStation.z + pose.objOffsetZ;
        } else {
          rigOriginX = worldCam.lookX;
          rigOriginY = worldCam.lookY;
          rigOriginZ = worldCam.lookZ;
        }
      } else {
        worldCam.initialized = false;
        const camCue = !prefersReducedMotion && useTimeline && tlState ? tlState.camera : undefined;
        const targetCamX = camCue ? camCue.offsetX : 0;
        const targetCamY = camCue ? camCue.offsetY : 0;
        const targetCamZ = camCue ? camCue.offsetZ : 0;
        const targetLookX = camCue ? camCue.lookOffsetX : 0;
        const targetLookY = camCue ? camCue.lookOffsetY : 0;
        const targetRollZ = camCue ? camCue.rollZ : 0;
        const camDamp = isSoftwareGl ? 10.0 : useTimeline ? 7.2 : 5.0;

        camState.x = THREE.MathUtils.damp(camState.x, targetCamX, camDamp, dt);
        camState.y = THREE.MathUtils.damp(camState.y, targetCamY, camDamp, dt);
        camState.z = THREE.MathUtils.damp(camState.z, targetCamZ, camDamp, dt);
        camState.lookX = THREE.MathUtils.damp(camState.lookX, targetLookX, camDamp, dt);
        camState.lookY = THREE.MathUtils.damp(camState.lookY, targetLookY, camDamp, dt);
        camState.rollZ = THREE.MathUtils.damp(camState.rollZ, targetRollZ, camDamp, dt);

        camera.position.set(camState.x, camState.y, activeCameraZ + camState.z);
        _camLookTarget.set(camState.lookX, camState.lookY, 0);
        camera.lookAt(_camLookTarget);
        if (Math.abs(camState.rollZ) > 0.0001) {
          camera.rotateZ(camState.rollZ);
        }
      }

      // Translate approved studio lighting rig relative to active world focal plane so
      // every station from z=0 to z=-180 receives identical metallic purple chrome reflections
      coolEdgeKey.position.set(
        rigOriginX - 1.6 + pointer.x * 0.9 + orbitSin * 0.24,
        rigOriginY + 6.2 - pointer.y * 0.65 + orbitCos * 0.55,
        rigOriginZ + 4.6
      );
      rimLeft.position.set(
        rigOriginX - 4.2 + orbitSin * 0.63,
        rigOriginY + 1.8 + orbitCos * 0.27,
        rigOriginZ - 2.2 + orbitSin * 0.33
      );
      rimRight.position.set(
        rigOriginX + 4.2 - orbitSin * 0.63,
        rigOriginY - 1.2 - orbitCos * 0.18,
        rigOriginZ - 2.4 - orbitSin * 0.36
      );
      frontPurpleKey.position.set(
        rigOriginX - 1.3 + pointer.x * 0.55 + orbitSin * 0.2,
        rigOriginY + 2.4 - pointer.y * 0.35 + orbitCos * 0.36,
        rigOriginZ + 6.2
      );
      violetGrazing.position.set(
        rigOriginX + 1.5 - pointer.x * 0.48 - orbitCos * 0.22,
        rigOriginY + 1.8 - pointer.y * 0.3 + orbitSin * 0.27,
        rigOriginZ + 6.0
      );
      silverKeyTopRight.position.set(
        rigOriginX + 4.8 - pointer.x * 0.7 + orbitCos * 0.68,
        rigOriginY + 5.2 - pointer.y * 0.55 + orbitSin * 0.65,
        rigOriginZ + 2.4
      );
      silverRimFrontLeft.position.set(
        rigOriginX - 4.8 + pointer.x * 0.7 - orbitCos * 0.68,
        rigOriginY + 2.6 + pointer.y * 0.4 - orbitSin * 0.39,
        rigOriginZ + 4.2
      );
      orbitRimViolet.position.set(
        rigOriginX - 3.8 + orbitSin * 0.57,
        rigOriginY + 2.2 + orbitCos * 0.33,
        rigOriginZ - 2.0 + orbitSin * 0.3
      );
      orbitRimLavender.position.set(
        rigOriginX + 3.8 - orbitCos * 0.57,
        rigOriginY - 1.8 - orbitSin * 0.27,
        rigOriginZ - 1.8 - orbitCos * 0.27
      );

      let activeLightX = rigOriginX;
      let activeLightY = rigOriginY;
      let activeLightZ = rigOriginZ;
      let foundActiveLightAnchor = false;

      const layoutProfile = getLayoutProfile(vw, vh);

      // In legacy timeline mode, lock exclusively to ONE single active cue key
      let activeTimelineCueKey: PrincipleSculptureKey | null = null;
      if (useTimeline && !useWorldMode && tlState) {
        const candidateKey = SCULPTURE_KEYS[tlState.activeIndex];
        const candidateCue = candidateKey ? tlState.cues[candidateKey] : undefined;
        if (candidateKey && candidateCue && candidateCue.opacity > 0.001) {
          activeTimelineCueKey = candidateKey;
        }
      }

      for (let i = 0; i < SCULPTURE_KEYS.length; i++) {
        const key = SCULPTURE_KEYS[i];
        let centerX: number;
        let centerY: number;
        let stageW: number;
        let stageH: number;
        let rectW: number;
        let rectH: number;
        let targetOpacity: number;
        let cueScaleMul = 1;
        let cueRotX = 0;
        let cueRotY = 0;
        let cueRotZ = 0;
        let cueZOffset: number | null = null;
        let worldModeStation: { x: number; y: number; z: number } | null = null;

        if (useWorldMode && tlState?.cameraPose) {
          const pose = tlState.cameraPose;
          // STRICT SINGLE FOCAL OBJECT ISOLATION:
          // Never render upcoming or previous principle models waiting behind the active sculpture.
          if (pose.activeIndex !== i) {
            const existing = slots.get(key);
            if (existing && (existing.obj.group.visible || existing.opacity > 0 || existing.positioned)) {
              existing.opacity = 0;
              existing.positioned = false;
              existing.ringPitch = 0;
              existing.planetYaw = 0;
              existing.ringRoll = 0;
              existing.obj.group.visible = false;
              resetObjectMaterials(existing.obj);
            }
            continue;
          }

          const stationPos = getWorldStationPosition(i, layoutProfile);
          const worldX = stationPos.x + pose.objOffsetX;
          const worldY = stationPos.y + pose.objOffsetY;
          const worldZ = stationPos.z + pose.objOffsetZ;
          const dxC = worldX - camera.position.x;
          const dyC = worldY - camera.position.y;
          const dzC = worldZ - camera.position.z;
          const distToCam = Math.sqrt(dxC * dxC + dyC * dyC + dzC * dzC);
          const behindCamera = worldZ > camera.position.z + 2.5;
          if (behindCamera) {
            const existing = slots.get(key);
            if (existing && existing.obj.group.visible) {
              existing.opacity = 0;
              existing.positioned = false;
              existing.obj.group.visible = false;
              resetObjectMaterials(existing.obj);
            }
            continue;
          }

          // Full material opacity during Directional Zoom-In Arrival (zero fade-in trick!);
          // preserve the exact close-pass near guard on the existing comet-like exit.
          const nearGuard = pose.inEntrance
            ? 1.0
            : THREE.MathUtils.clamp((distToCam - 1.2) / 1.4, 0, 1);
          targetOpacity = nearGuard;

          centerX = vw * 0.5;
          centerY = vh * 0.5;
          const isDesk = layoutProfile.isDesktop;
          const isLand = layoutProfile.isLandscapePhone;
          stageW = isDesk ? Math.min(vw, 1280) * 0.42 : isLand ? vw * 0.44 : vw * 0.9;
          stageH = isDesk ? Math.max(560, vh * 0.62) : isLand ? vh * 0.68 : Math.min(vh * 0.36, 360);
          rectW = stageW;
          rectH = stageH;
          worldModeStation = { x: worldX, y: worldY, z: worldZ };
        } else if (useTimeline && tlState) {
          const cue = key === activeTimelineCueKey ? tlState.cues[key] : undefined;
          if (!cue || cue.opacity <= 0.001) {
            // Sequential Cinematic Depth Handoff: strictly zero visibility & zero damping tail
            // for every non-active sculpture so two models can NEVER render simultaneously.
            const existing = slots.get(key);
            if (existing && (existing.obj.group.visible || existing.opacity > 0 || existing.positioned)) {
              existing.opacity = 0;
              existing.positioned = false;
              existing.ringPitch = 0;
              existing.planetYaw = 0;
              existing.ringRoll = 0;
              existing.obj.group.visible = false;
              resetObjectMaterials(existing.obj);
            }
            continue;
          }
          centerX = cue.centerXFrac * vw;
          centerY = cue.centerYFrac * vh;
          stageW = cue.stageWidthFrac * vw;
          stageH = cue.stageHeightFrac * vh;
          rectW = stageW;
          rectH = stageH;
          targetOpacity = cue.opacity;
          cueScaleMul = cue.scaleMul;
          cueRotX = cue.rotOffsetX;
          cueRotY = cue.rotOffsetY;
          cueRotZ = cue.rotOffsetZ;
          cueZOffset = cue.zOffset;
        } else {
          const anchor = anchorRefs.current[key];
          if (!anchor) {
            const existing = slots.get(key);
            if (existing) {
              existing.opacity = 0;
              existing.obj.group.visible = false;
            }
            continue;
          }

          const rect = anchor.getBoundingClientRect();
          centerX = rect.left + rect.width * 0.5;
          centerY = rect.top + rect.height * 0.5;
          rectW = rect.width;
          rectH = rect.height;
          const stageRect = anchor.parentElement?.getBoundingClientRect() ?? rect;
          stageW = Math.max(stageRect.width, rect.width);
          stageH = Math.max(stageRect.height, rect.height);
          targetOpacity = computeAnchorOpacity(centerY, vh);
        }

        const existingSlot = slots.get(key);
        if (!existingSlot && targetOpacity < 0.02) {
          continue;
        }

        const slot = ensureSlot(key);
        const { obj } = slot;

        // In world/timeline mode, derive opacity directly from distance/scroll progress (zero async tail).
        if (useTimeline) {
          slot.opacity = targetOpacity;
        } else {
          slot.opacity = THREE.MathUtils.damp(slot.opacity, targetOpacity, dampRate, dt);
        }
        if (slot.opacity <= 0.001) {
          slot.opacity = 0;
          slot.positioned = false;
          obj.group.visible = false;
          resetObjectMaterials(obj);
          continue;
        }

        obj.group.visible = true;

        // Exact midpoint centering between subtitle and REFLECTION on portrait mobile/tablet for all 10 principles
        const isPortraitLayout = vw <= 1024 && !(vw > vh && vh < 600);
        const semestaGap = isPortraitLayout ? measurePrinciplePortraitGap(key) : null;
        if (semestaGap && !useWorldMode) {
          const portraitDriftY = useTimeline && tlState?.cues[key]
            ? (tlState.cues[key]!.centerYFrac - 0.42) * vh
            : 0;
          centerY = semestaGap.centerY + portraitDriftY;
        }

        // Convert viewport center to world coordinates at z=0 (or keep exact fixed world station in worldMode!)
        const targetWorldX = worldModeStation
          ? worldModeStation.x
          : ((centerX / vw) * 2 - 1) * (worldWidth * 0.5);
        const pxToWorld = worldHeight / vh;
        const portraitGapOffsetY =
          worldModeStation && semestaGap ? (0.42 * vh - semestaGap.centerY) * pxToWorld : 0;
        const targetWorldY = worldModeStation
          ? worldModeStation.y + portraitGapOffsetY
          : -((centerY / vh) * 2 - 1) * (worldHeight * 0.5);

        // Unified perceived-size framing calibrated once per object — in worldMode,
        // ALL perceived growth/shrink as you travel comes purely from PerspectiveCamera distance!
        const minDimPx = Math.min(rectW, rectH);
        let baseObjectScale: number;
        let fadeScale: number;
        let renderedSpanPx = 300;
        if (obj.mobileWidthFraction && obj.visualSpan) {
          const opt = obj.opticalScale ?? 1.0;
          const VISUAL_SCALE_BOOST = 1.08;
          if (obj.verticalSpan) {
            let canonicalW: number;
            let canonicalH: number;
            let maxWidthPx: number;
            let safeHeightPx: number;

            if (vw < 768) {
              const contentW = semestaGap ? semestaGap.stageWidth : Math.max(vw - 40, 260);
              canonicalW = contentW * 0.72 * opt * VISUAL_SCALE_BOOST;
              canonicalH = contentW * 0.72 * opt * VISUAL_SCALE_BOOST;
              maxWidthPx = contentW * 0.94;
              safeHeightPx = semestaGap
                ? Math.min(semestaGap.gapHeight * 0.9, Math.max(semestaGap.gapHeight - 16, 72))
                : Math.min(vh * 0.39, 324);
            } else if (vw <= 1024 && vw > vh && vh < 600) {
              const baseSize = Math.min(vw * 0.32, vh * 0.64) * VISUAL_SCALE_BOOST;
              canonicalW = baseSize * opt;
              canonicalH = baseSize * opt;
              maxWidthPx = vw * 0.44;
              safeHeightPx = Math.min(vh * 0.72, stageH * 0.96);
            } else if (vw <= 1024) {
              const contentW = semestaGap ? semestaGap.stageWidth : Math.max(vw - 80, 480);
              canonicalW = contentW * 0.62 * opt * VISUAL_SCALE_BOOST;
              canonicalH = contentW * 0.62 * opt * VISUAL_SCALE_BOOST;
              maxWidthPx = contentW * 0.84;
              safeHeightPx = semestaGap
                ? Math.min(semestaGap.gapHeight * 0.9, Math.max(semestaGap.gapHeight - 24, 120))
                : Math.min(vh * 0.47, 454);
            } else {
              const desktopZoneH = Math.max(560, vh * 0.62);
              const baseSize = Math.min(stageW * 0.68, desktopZoneH * 0.68) * VISUAL_SCALE_BOOST;
              canonicalW = baseSize * opt;
              canonicalH = baseSize * opt;
              maxWidthPx = stageW * 0.94;
              safeHeightPx = Math.min(desktopZoneH * 1.04, vh * 0.82);
            }

            const fitW = Math.min(canonicalW, maxWidthPx) / obj.visualSpan;
            const fitH = Math.min(canonicalH, safeHeightPx) / obj.verticalSpan;
            const fittedScaleWorld = Math.min(fitW, fitH) * pxToWorld;
            baseObjectScale = fittedScaleWorld;
            renderedSpanPx = Math.max(obj.visualSpan, obj.verticalSpan) * fittedScaleWorld / pxToWorld;
            fadeScale = useTimeline ? 1.0 : 0.6 + slot.opacity * 0.4;
          } else {
            const isMobile = vw < 768;
            const contentW = semestaGap ? semestaGap.stageWidth : vw - (isMobile ? 40 : 80);
            const targetWorldSpan = isMobile
              ? contentW * 0.72 * opt * VISUAL_SCALE_BOOST * pxToWorld
              : vw <= 1024
                ? contentW * 0.62 * opt * VISUAL_SCALE_BOOST * pxToWorld
                : stageW * pxToWorld * 0.65 * opt * VISUAL_SCALE_BOOST;
            const maxHeightPx = isMobile
              ? semestaGap
                ? Math.min(semestaGap.gapHeight * 0.9, Math.max(semestaGap.gapHeight - 16, 72))
                : 302
              : vw <= 1024
                ? semestaGap
                  ? Math.min(semestaGap.gapHeight * 0.9, Math.max(semestaGap.gapHeight - 24, 120))
                  : 410
                : Math.max(560, vh * 0.62) * 1.04;
            const safeSpan = Math.min(targetWorldSpan, maxHeightPx * pxToWorld * (obj.mobileMaxAspect ?? 1.14));
            baseObjectScale = safeSpan / obj.visualSpan;
            renderedSpanPx = safeSpan / pxToWorld;
            fadeScale = useTimeline ? 1.0 : 0.6 + slot.opacity * 0.4;
          }
        } else {
          const isMobile = vw < 768;
          const desiredDiameterWorld = minDimPx * pxToWorld * (isMobile ? 0.68 : vw <= 1024 ? 0.68 : 0.65);
          baseObjectScale = desiredDiameterWorld / 2.24;
          renderedSpanPx = desiredDiameterWorld / pxToWorld;
          fadeScale = useTimeline ? 1.0 : 0.6 + slot.opacity * 0.4;
        }

        const targetScale = worldModeStation ? baseObjectScale : baseObjectScale * fadeScale * cueScaleMul;
        const targetZ = worldModeStation
          ? worldModeStation.z
          : cueZOffset !== null
            ? cueZOffset
            : (slot.opacity - 1) * 1.75;

        if (useTimeline || !slot.positioned || (slot.opacity < 0.04 && targetOpacity >= 0.02)) {
          if (!slot.positioned && useTimeline && obj.scrollTiltNode && obj.scrollTiltBase) {
            slot.ringPitch = THREE.MathUtils.clamp(cueRotX, -0.14, 0.14);
            slot.planetYaw = THREE.MathUtils.clamp(cueRotY, -0.36, 0.36);
            slot.ringRoll = THREE.MathUtils.clamp(cueRotZ, -0.09, 0.09);
            if (i === 0) {
              semestaInteract.rotX = 0;
              semestaInteract.rotY = 0;
              semestaInteract.targetRotX = 0;
              semestaInteract.targetRotY = 0;
              semestaInteract.velX = 0;
              semestaInteract.velY = 0;
            }
          }
          slot.posX = targetWorldX;
          slot.posY = targetWorldY;
          slot.posZ = targetZ;
          slot.scale = targetScale;
          slot.positioned = true;
        } else {
          const posRate = dampRate * 1.4;
          slot.posX = THREE.MathUtils.damp(slot.posX, targetWorldX, posRate, dt);
          slot.posY = THREE.MathUtils.damp(slot.posY, targetWorldY, posRate, dt);
          slot.posZ = THREE.MathUtils.damp(slot.posZ, targetZ, posRate, dt);
          slot.scale = THREE.MathUtils.damp(slot.scale, targetScale, posRate, dt);
        }

        // Pause ambient sway & idle spin strictly during Directional Zoom-In Arrival
        // so travel rotation settles crisply to the exact resting orientation when scroll stops.
        const activePose = useWorldMode && tlState?.cameraPose ? tlState.cameraPose : null;
        const inEntrance = Boolean(activePose?.inEntrance);
        const entranceCalm = inEntrance ? 0 : 1;
        const entryRotX = inEntrance ? activePose!.objRotX : 0;
        const entryRotY = inEntrance ? activePose!.objRotY : 0;
        const entryRotZ = inEntrance ? activePose!.objRotZ : 0;

        // Calm, slow zero-G floating motion shared across all 10 sculpted ribbons
        const floatY =
          Math.sin(elapsed * 0.64 + i * 0.78) *
          (obj.floatAmp || 0.046) *
          motionFlag *
          baseObjectScale *
          entranceCalm;
        const scrollTilt = useTimeline ? 0 : ((centerY / vh) - 0.5) * 0.42;

        obj.group.position.set(slot.posX, slot.posY + floatY, slot.posZ);
        obj.group.scale.setScalar(slot.scale);

        if (worldModeStation) {
          activeLightX = slot.posX;
          activeLightY = slot.posY + floatY;
          activeLightZ = slot.posZ;
          foundActiveLightAnchor = true;
        }

        if (obj.lockAxis) {
          const isPrimaryActive =
            useTimeline && tlState
              ? tlState.activeIndex === i
              : key === activeKeyRef.current;

          if (isPrimaryActive && slot.opacity > 0.16) {
            // Project actual 3D world position to screen coords so drag hit-testing matches real camera perspective
            if (worldModeStation) {
              _projVec.set(slot.posX, slot.posY + floatY, slot.posZ).project(camera);
              semestaHit.cx = (_projVec.x * 0.5 + 0.5) * vw;
              semestaHit.cy = (-_projVec.y * 0.5 + 0.5) * vh;
            } else {
              semestaHit.cx = centerX;
              semestaHit.cy = centerY;
            }
            semestaHit.active = true;
            semestaHit.radius = Math.max(renderedSpanPx * 0.56, 130);
            activeLightX = slot.posX;
            activeLightY = slot.posY + floatY;
            activeLightZ = slot.posZ;
            foundActiveLightAnchor = true;
          }

          // Calm 9s breathing poise tilt + subtle floating micro-tilt for living 3D suspension
          const breathTilt =
            Math.sin((elapsed * Math.PI * 2) / 9 + i * 0.65) *
            THREE.MathUtils.degToRad(1.9) *
            motionFlag *
            entranceCalm;
          const microPitch = Math.sin(elapsed * 0.52 + i * 0.9) * 0.028 * motionFlag * entranceCalm;
          obj.group.rotation.set(
            obj.baseRot.x + breathTilt * 0.45 + microPitch + entryRotX,
            obj.baseRot.y + Math.sin(elapsed * 0.24 + i * 0.5) * 0.11 * motionFlag * entranceCalm + entryRotY,
            obj.baseRot.z + breathTilt + entryRotZ
          );

          // Smooth scroll-linked viewpoint shift + hover parallax + inertial touch/mouse drag rotation
          if (obj.scrollTiltNode && obj.scrollTiltBase) {
            const hoverPitch = pointer.y * 0.16 * motionFlag * entranceCalm;
            const hoverYaw = pointer.x * 0.22 * motionFlag * entranceCalm;
            const dragPitch = isPrimaryActive && !inEntrance ? semestaInteract.rotX : 0;
            const dragYaw = isPrimaryActive && !inEntrance ? semestaInteract.rotY : 0;
            const targetPitch =
              THREE.MathUtils.clamp(cueRotX, -0.14, 0.14) + hoverPitch + dragPitch;
            const targetYaw =
              THREE.MathUtils.clamp(cueRotY, -0.36, 0.36) + hoverYaw + dragYaw;
            const targetRoll = THREE.MathUtils.clamp(cueRotZ, -0.09, 0.09);
            slot.ringPitch = THREE.MathUtils.damp(slot.ringPitch, targetPitch, dampRate * 1.15, dt);
            slot.planetYaw = THREE.MathUtils.damp(slot.planetYaw, targetYaw, dampRate * 1.15, dt);
            slot.ringRoll = THREE.MathUtils.damp(slot.ringRoll, targetRoll, dampRate * 1.15, dt);
            obj.scrollTiltNode.rotation.set(
              obj.scrollTiltBase.x + slot.ringPitch,
              obj.scrollTiltBase.y + slot.planetYaw,
              obj.scrollTiltBase.z + slot.ringRoll
            );
          }
        } else {
          obj.group.rotation.x =
            obj.baseRot.x +
            elapsed * obj.spinRate.x * motionFlag * entranceCalm +
            pointer.y * 0.16 * entranceCalm +
            scrollTilt * 0.45 +
            cueRotX +
            entryRotX;
          obj.group.rotation.y =
            obj.baseRot.y +
            elapsed * obj.spinRate.y * motionFlag * entranceCalm +
            pointer.x * 0.26 * entranceCalm +
            cueRotY +
            entryRotY;
          obj.group.rotation.z =
            obj.baseRot.z +
            Math.sin(elapsed * 0.34 + i) * 0.04 * motionFlag * entranceCalm +
            cueRotZ +
            entryRotZ;
        }

        if (obj.subGroups) {
          for (let s = 0; s < obj.subGroups.length; s++) {
            const sub = obj.subGroups[s];
            sub.node.rotation.x += dt * sub.rateX * motionFlag * entranceCalm;
            sub.node.rotation.y += dt * sub.rateY * motionFlag * entranceCalm;
            sub.node.rotation.z += dt * sub.rateZ * motionFlag * entranceCalm;
          }
        }

        // Update GLSL uniforms across every custom shader material in this sculpture
        for (let sm = 0; sm < obj.shaderMaterials.length; sm++) {
          const mat = obj.shaderMaterials[sm];
          const u = mat.uniforms;
          u.uTime.value = elapsed;
          u.uMotion.value = motionFlag;
          u.uOpacity.value = slot.opacity;
          u.uPointer.value.set(pointer.x, pointer.y);
        }

        // Update MeshPhysicalMaterial opacity, controlled reflection dimming & emissive sync
        for (let pm = 0; pm < obj.physicalMaterials.length; pm++) {
          const pMat = obj.physicalMaterials[pm];
          const baseAlpha = (pMat.userData.baseAlpha as number | undefined) ?? 1;
          const alwaysTransparent = Boolean(pMat.userData.alwaysTransparent);
          const baseEmissiveIntensity =
            (pMat.userData.baseEmissiveIntensity as number | undefined) ?? 0;
          const baseEnvMapIntensity =
            (pMat.userData.baseEnvMapIntensity as number | undefined) ?? 2.6;
          const needsTransparency = alwaysTransparent || slot.opacity < 0.995;
          if (pMat.transparent !== needsTransparency) {
            pMat.transparent = needsTransparency;
          }
          pMat.opacity = needsTransparency
            ? THREE.MathUtils.clamp(slot.opacity * baseAlpha, 0, 1)
            : 1;
          // Restrained reflection dimming during Phase A exit & gradual emergence during Phase C
          pMat.envMapIntensity = baseEnvMapIntensity * THREE.MathUtils.lerp(0.72, 1.0, slot.opacity);
          if (baseEmissiveIntensity > 0) {
            const emissivePulse = prefersReducedMotion
              ? 1
              : 1 + 0.08 * Math.sin(elapsed * 0.9 + i * 0.65);
            pMat.emissiveIntensity = baseEmissiveIntensity * slot.opacity * emissivePulse;
          }
        }
        for (let pu = 0; pu < obj.physicalUniforms.length; pu++) {
          const u = obj.physicalUniforms[pu];
          u.uTime.value = elapsed;
          u.uMotion.value = motionFlag;
          u.uOpacity.value = slot.opacity;
          u.uPointer.value.set(pointer.x, pointer.y);
        }

        for (let m = 0; m < obj.extraMaterials.length; m++) {
          const mat = obj.extraMaterials[m];
          if ('opacity' in mat) {
            mat.transparent = true;
            mat.opacity = slot.opacity * (mat instanceof THREE.LineBasicMaterial ? 0.44 : 1);
          }
        }
      }

      // Anchor dedicated Electric Violet Back-Rim light (-2.8 behind) and orbiting silver key
      // directly relative to the active sculpture's real world-space position
      if (foundActiveLightAnchor) {
        backRimLight.position.set(activeLightX, activeLightY, activeLightZ - 2.8);
        orbitSilverKey.position.set(
          activeLightX + 1.8 + orbitSin * 0.27 + pointer.x * 0.55,
          activeLightY + 2.4 + orbitCos * 0.36 - pointer.y * 0.4,
          activeLightZ + 4.8
        );
      } else {
        backRimLight.position.set(rigOriginX, rigOriginY, rigOriginZ - 2.8);
        orbitSilverKey.position.set(
          rigOriginX + 1.8 + orbitSin * 0.27,
          rigOriginY + 2.4 + orbitCos * 0.36,
          rigOriginZ + 4.8
        );
      }

      renderer.render(rootScene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    wakeRenderLoop = () => {
      if (disposed || !isDemandIdle || document.hidden) return;
      isDemandIdle = false;
      lastTime = performance.now();
      frameId = requestAnimationFrame(tick);
    };
    wakeRef.current = wakeRenderLoop;
    window.addEventListener('scroll', wakeRenderLoop, { passive: true });
    window.addEventListener('resize', wakeRenderLoop, { passive: true });
    document.addEventListener('visibilitychange', wakeRenderLoop);

    tick();

    return () => {
      disposed = true;
      wakeRef.current = () => {};
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('scroll', wakeRenderLoop);
      window.removeEventListener('resize', wakeRenderLoop);
      document.removeEventListener('visibilitychange', wakeRenderLoop);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endPointerDrag);
      window.removeEventListener('pointercancel', endPointerDrag);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', endTouchDrag);
      window.removeEventListener('touchcancel', endTouchDrag);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      ro?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      slots.forEach(({ obj }) => {
        obj.geometries.forEach((g) => g.dispose());
        obj.shaderMaterials.forEach((m) => m.dispose());
        obj.physicalMaterials.forEach((m) => m.dispose());
        obj.textures.forEach((t) => t.dispose());
        obj.extraMaterials.forEach((m) => m.dispose());
      });
      slots.clear();
      studioEnvMap.dispose();
      renderer.dispose();
      try {
        renderer.forceContextLoss?.();
      } catch {
        // Ignore if context was already released by browser
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [anchorRefs, embedded, onWebglFallback, timelineStateRef]);

  if (fallback) {
    return null;
  }

  const gatedInitialStyle = timelineStateRef
    ? { opacity: 0, visibility: 'hidden' as const }
    : undefined;

  return (
    <div
      ref={containerRef}
      data-testid="philosophy-shared-canvas"
      data-active-sculpture={activeSculptureKey}
      style={gatedInitialStyle}
      className={
        embedded
          ? 'pointer-events-none absolute inset-0 z-0'
          : 'pointer-events-none fixed inset-0 z-[1]'
      }
    />
  );
}
