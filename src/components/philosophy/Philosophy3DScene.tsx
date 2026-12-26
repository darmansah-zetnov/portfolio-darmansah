import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { SculptureKey } from '../../data/philosophy';
import { computeAnchorOpacity } from '../../utils/navigation';
import {
  buildPrincipleObject,
  createDarkStudioEnvironment,
  type BuiltPrincipleObject,
} from './PrincipleObject';
import type {
  PrincipleSculptureKey,
  PrinciplesTimelineState,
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

  useEffect(() => {
    activeKeyRef.current = activeSculptureKey;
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
    renderer.toneMappingExposure = 1.12;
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
    const hemiLight = new THREE.HemisphereLight('#3b187c', '#05020c', 0.14);
    rootScene.add(hemiLight);

    const coolEdgeKey = new THREE.DirectionalLight('#F5F3FF', 3.6);
    coolEdgeKey.position.set(-1.6, 6.2, 4.6);
    rootScene.add(coolEdgeKey);

    const rimLeft = new THREE.DirectionalLight('#9333EA', 4.2);
    rimLeft.position.set(-4.2, 1.8, -2.2);
    rootScene.add(rimLeft);

    const rimRight = new THREE.DirectionalLight('#A855F7', 3.9);
    rimRight.position.set(4.2, -1.2, -2.4);
    rootScene.add(rimRight);

    const violetGrazing = new THREE.DirectionalLight('#9333EA', 1.85);
    violetGrazing.position.set(2.8, 0.8, 4.2);
    rootScene.add(violetGrazing);

    const silverLowerRim = new THREE.DirectionalLight('#E9D5FF', 1.15);
    silverLowerRim.position.set(2.6, -3.4, -3.8);
    rootScene.add(silverLowerRim);

    // Pre-allocated color pairs for smooth zero-GC blending toward Semesta's Virtual Reflection Studio
    const _hemiColBase = new THREE.Color('#3b187c');
    const _hemiColSemesta = new THREE.Color('#4C1D95');
    const _keyColBase = new THREE.Color('#F5F3FF');
    const _keyColSemesta = new THREE.Color('#E2E8F0');
    const _rimLColBase = new THREE.Color('#9333EA');
    const _rimLColSemesta = new THREE.Color('#5B21B6');
    const _rimRColBase = new THREE.Color('#A855F7');
    const _rimRColSemesta = new THREE.Color('#7C3AED');
    const _grazingColBase = new THREE.Color('#9333EA');
    const _grazingColSemesta = new THREE.Color('#94A3B8');
    const _lowColBase = new THREE.Color('#E9D5FF');
    const _lowColSemesta = new THREE.Color('#94A3B8');
    let semestaLightMix = 1;

    // Camera distance calibrated for confident sculptural presence with zero clipping
    const fov = 34;
    const cameraZ = 8.4;
    const camera = new THREE.PerspectiveCamera(fov, initialSize.w / initialSize.h, 0.1, 60);
    camera.position.set(0, 0, cameraZ);
    camera.lookAt(0, 0, 0);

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
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    const ro = embedded ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
      onWebglFallback?.(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let elapsed = 0;
    let lastTime = performance.now();
    let frameId = 0;
    let disposed = false;
    let wasStageVisible = false;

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

      // Compute visible world dimensions at z=0 so coordinates map 1:1 to stage space
      const worldHeight = 2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)) * cameraZ;
      const worldWidth = worldHeight * (vw / vh);

      const dampRate = isSoftwareGl ? 8.0 : 5.4;
      const tlState = timelineStateRef?.current;
      const hasTimelineGate = timelineStateRef !== undefined;
      const useTimeline = Boolean(tlState && tlState.active);

      // Strictly hide and clear the entire 3D canvas whenever outside the Ten Principles sequence
      if (hasTimelineGate && !useTimeline) {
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
        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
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
        // Silently pre-warm the upcoming sculpture one principle ahead for stutter-free handoffs
        const nextIdx = tlState.activeIndex + 1;
        if (nextIdx > lastPrewarmedIndex && nextIdx < SCULPTURE_KEYS.length) {
          lastPrewarmedIndex = nextIdx;
          const nextKey = SCULPTURE_KEYS[nextIdx];
          if (!slots.has(nextKey)) {
            ensureSlot(nextKey);
          }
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

      hemiLight.color.lerpColors(_hemiColBase, _hemiColSemesta, semestaLightMix);
      hemiLight.intensity = THREE.MathUtils.lerp(0.14, 0.28, semestaLightMix);
      coolEdgeKey.color.lerpColors(_keyColBase, _keyColSemesta, semestaLightMix);
      coolEdgeKey.intensity = THREE.MathUtils.lerp(3.6, 2.65, semestaLightMix);
      rimLeft.color.lerpColors(_rimLColBase, _rimLColSemesta, semestaLightMix);
      rimLeft.intensity = THREE.MathUtils.lerp(4.2, 3.4, semestaLightMix);
      rimRight.color.lerpColors(_rimRColBase, _rimRColSemesta, semestaLightMix);
      rimRight.intensity = THREE.MathUtils.lerp(3.9, 2.8, semestaLightMix);
      violetGrazing.color.lerpColors(_grazingColBase, _grazingColSemesta, semestaLightMix);
      violetGrazing.intensity = THREE.MathUtils.lerp(1.85, 1.35, semestaLightMix);
      silverLowerRim.color.lerpColors(_lowColBase, _lowColSemesta, semestaLightMix);
      silverLowerRim.intensity = THREE.MathUtils.lerp(1.15, 1.05, semestaLightMix);

      // Gently sweep studio silver key & purple rim lights so metallic reflections glide smoothly
      const idleSweep = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.28) * 0.34;
      coolEdgeKey.position.set(-1.6 + pointer.x * 1.8, 6.2 - pointer.y * 1.2, 4.6);
      rimLeft.position.set(-4.2 + idleSweep, 1.8 + idleSweep * 0.32, -2.2);
      rimRight.position.set(4.2 - idleSweep, -1.2 - idleSweep * 0.28, -2.4);
      violetGrazing.position.set(2.8 - pointer.x * 0.8 + idleSweep * 0.55, 0.8, 4.2);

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

        if (useTimeline && tlState) {
          const cue = tlState.cues[key];
          if (!cue || cue.opacity < 0.005) {
            const existing = slots.get(key);
            if (existing) {
              existing.opacity = THREE.MathUtils.damp(existing.opacity, 0, dampRate * 1.4, dt);
              if (existing.opacity < 0.01) {
                existing.opacity = 0;
                existing.obj.group.visible = false;
              }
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

        // Smooth coordinated opacity fade (exact 1:1 sync during Principle 10's closing dissolve)
        if (useTimeline && closingExit > 0.002 && key === 'p10') {
          slot.opacity = targetOpacity;
        } else {
          slot.opacity = THREE.MathUtils.damp(slot.opacity, targetOpacity, useTimeline ? dampRate * 1.55 : dampRate, dt);
        }
        if (slot.opacity < 0.01 && targetOpacity < 0.01) {
          obj.group.visible = false;
          continue;
        }

        obj.group.visible = true;

        // Convert viewport center to world coordinates at z=0
        const targetWorldX = ((centerX / vw) * 2 - 1) * (worldWidth * 0.5);
        const targetWorldY = -((centerY / vh) * 2 - 1) * (worldHeight * 0.5);

        // Compute target scale proportional to visual stage (exact silhouette-aware fitting for Semesta)
        const minDimPx = Math.min(rectW, rectH);
        const pxToWorld = worldHeight / vh;
        let baseObjectScale: number;
        let fadeScale: number;
        if (obj.mobileWidthFraction && obj.visualSpan) {
          if (obj.verticalSpan) {
            const silhouetteAspect = obj.visualSpan / obj.verticalSpan;

            let targetWidthPx: number;
            let maxWidthPx: number;
            let maxHeightPx: number;

            if (vw < 640) {
              targetWidthPx = vw * obj.mobileWidthFraction;
              maxWidthPx = vw - 24;
              maxHeightPx = Math.min(stageH * 1.22, vh * 0.40);
            } else if (vw < 1024 && vw > vh) {
              targetWidthPx = stageW * 0.86;
              maxWidthPx = vw - 48;
              maxHeightPx = Math.min(vh * 0.64, stageH * 1.12);
            } else if (vw < 1024) {
              targetWidthPx = stageW * (obj.tabletWidthFraction ?? 0.87);
              maxWidthPx = vw - 48;
              maxHeightPx = Math.min(vh * 0.44, stageH * 1.18);
            } else if (vw < 1280) {
              targetWidthPx = stageW * (obj.tabletWidthFraction ?? 0.87);
              maxWidthPx = Math.min(stageW * 0.96, vw - 64);
              maxHeightPx = Math.min(vh * 0.54, stageH * 1.20);
            } else {
              targetWidthPx = Math.min(
                stageW * (obj.desktopWidthFraction ?? 0.86),
                obj.desktopMaxPx ?? 680
              );
              maxWidthPx = Math.min(stageW * 0.96, obj.desktopMaxPx ?? 680);
              maxHeightPx = Math.min(vh * 0.62, stageH * 1.24);
            }

            const fittedWidthPx = Math.min(targetWidthPx, maxWidthPx, maxHeightPx * silhouetteAspect);
            baseObjectScale = (fittedWidthPx * pxToWorld) / obj.visualSpan;
            fadeScale = useTimeline ? 1.0 : 0.6 + slot.opacity * 0.4;
          } else {
            const isMobile = vw < 640;
            const targetWidthPx = isMobile
              ? vw * obj.mobileWidthFraction
              : Math.min(rectW * (obj.desktopScaleBoost ?? 1.16), 540);
            const maxHeightPx = isMobile ? minDimPx * 1.07 : rectH * 1.44;
            const aspectSafePx = Math.min(targetWidthPx, maxHeightPx * (obj.mobileMaxAspect ?? 1.14));
            baseObjectScale = (aspectSafePx * pxToWorld) / obj.visualSpan;
            fadeScale = useTimeline ? 1.0 : 0.6 + slot.opacity * 0.4;
          }
        } else {
          const desiredDiameterWorld = minDimPx * pxToWorld * 0.86;
          baseObjectScale = (desiredDiameterWorld / 2.24) * 1.12; // matches settled visual emphasis
          fadeScale = useTimeline ? 1.0 : 0.6 + slot.opacity * 0.4;
        }
        const targetScale = baseObjectScale * fadeScale * cueScaleMul;
        const targetZ = cueZOffset !== null ? cueZOffset : (slot.opacity - 1) * 1.75;

        // Initialize directly at exact visual center on first reveal (zero horizontal slide-in)
        if (!slot.positioned || (slot.opacity < 0.04 && targetOpacity >= 0.02)) {
          slot.posX = targetWorldX;
          slot.posY = targetWorldY;
          slot.posZ = targetZ;
          slot.scale = targetScale;
          slot.positioned = true;
        } else {
          const posRate = useTimeline ? dampRate * 1.75 : dampRate * 1.4;
          slot.posX = THREE.MathUtils.damp(slot.posX, targetWorldX, posRate, dt);
          slot.posY = THREE.MathUtils.damp(slot.posY, targetWorldY, posRate, dt);
          slot.posZ = THREE.MathUtils.damp(slot.posZ, targetZ, posRate, dt);
          slot.scale = THREE.MathUtils.damp(slot.scale, targetScale, posRate, dt);
        }

        const floatY = obj.lockAxis
          ? 0
          : Math.sin(elapsed * 0.72 + i * 0.85) * obj.floatAmp * motionFlag * baseObjectScale;
        const scrollTilt = useTimeline ? 0 : ((centerY / vh) - 0.5) * 0.42;

        obj.group.position.set(slot.posX, slot.posY + floatY, slot.posZ);
        obj.group.scale.setScalar(slot.scale);

        if (obj.lockAxis) {
          if (key === 'p01') {
            // Expose screen-space bounding sphere for safe non-blocking hit testing
            semestaHit.active = slot.opacity > 0.18;
            semestaHit.cx = centerX;
            semestaHit.cy = centerY;
            semestaHit.radius = Math.max(Math.min(stageW, stageH) * 0.56, 110);

            // Gyroscopic cluster remains centered with calm 9s breathing poise (-1.2deg to +1.2deg)
            const breathTilt =
              Math.sin((elapsed * Math.PI * 2) / 9) * THREE.MathUtils.degToRad(1.2) * motionFlag;
            obj.group.rotation.set(obj.baseRot.x, obj.baseRot.y, obj.baseRot.z + breathTilt);

            // Subtle ambient axial spin on the tiny central core sphere
            if (obj.planetSpinNode) {
              obj.planetSpinNode.rotation.y = elapsed * 0.1 * motionFlag;
            }

            // Smooth scroll-linked viewpoint shift + weighted cursor hover & touch/mouse drag tilt
            if (obj.scrollTiltNode && obj.scrollTiltBase) {
              const hoverPitch = pointer.y * 0.16 * motionFlag;
              const hoverYaw = pointer.x * 0.22 * motionFlag;
              const targetPitch =
                THREE.MathUtils.clamp(cueRotX, -0.14, 0.14) + hoverPitch + semestaInteract.rotX;
              const targetYaw =
                THREE.MathUtils.clamp(cueRotY, -0.36, 0.36) + hoverYaw + semestaInteract.rotY;
              const targetRoll = THREE.MathUtils.clamp(cueRotZ, -0.09, 0.09);
              slot.ringPitch = THREE.MathUtils.damp(slot.ringPitch, targetPitch, dampRate * 1.1, dt);
              slot.planetYaw = THREE.MathUtils.damp(slot.planetYaw, targetYaw, dampRate * 1.1, dt);
              slot.ringRoll = THREE.MathUtils.damp(slot.ringRoll, targetRoll, dampRate * 1.1, dt);
              obj.scrollTiltNode.rotation.set(
                obj.scrollTiltBase.x + slot.ringPitch,
                obj.scrollTiltBase.y + slot.planetYaw,
                obj.scrollTiltBase.z + slot.ringRoll
              );
            }
          } else {
            obj.group.rotation.set(obj.baseRot.x, obj.baseRot.y, obj.baseRot.z);
          }
        } else {
          obj.group.rotation.x =
            obj.baseRot.x +
            elapsed * obj.spinRate.x * motionFlag +
            pointer.y * 0.16 +
            scrollTilt * 0.45 +
            cueRotX;
          obj.group.rotation.y =
            obj.baseRot.y + elapsed * obj.spinRate.y * motionFlag + pointer.x * 0.26 + cueRotY;
          obj.group.rotation.z =
            obj.baseRot.z + Math.sin(elapsed * 0.34 + i) * 0.04 * motionFlag + cueRotZ;
        }

        if (obj.subGroups) {
          for (let s = 0; s < obj.subGroups.length; s++) {
            const sub = obj.subGroups[s];
            sub.node.rotation.x += dt * sub.rateX * motionFlag;
            sub.node.rotation.y += dt * sub.rateY * motionFlag;
            sub.node.rotation.z += dt * sub.rateZ * motionFlag;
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

        // Update MeshPhysicalMaterial opacity cleanly (opaque when settled for crisp depth sorting)
        for (let pm = 0; pm < obj.physicalMaterials.length; pm++) {
          const pMat = obj.physicalMaterials[pm];
          const baseAlpha = (pMat.userData.baseAlpha as number | undefined) ?? 1;
          const alwaysTransparent = Boolean(pMat.userData.alwaysTransparent);
          const baseEmissiveIntensity =
            (pMat.userData.baseEmissiveIntensity as number | undefined) ?? 0;
          const needsTransparency = alwaysTransparent || slot.opacity < 0.995;
          if (pMat.transparent !== needsTransparency) {
            pMat.transparent = needsTransparency;
          }
          pMat.opacity = needsTransparency
            ? THREE.MathUtils.clamp(slot.opacity * baseAlpha, 0, 1)
            : 1;
          if (baseEmissiveIntensity > 0) {
            pMat.emissiveIntensity = baseEmissiveIntensity * slot.opacity;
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

      renderer.render(rootScene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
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
