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
    renderer.toneMappingExposure = 1.04;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initialSize.w, initialSize.h, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    container.appendChild(renderer.domElement);

    const rootScene = new THREE.Scene();

    // Invisible dark-studio reflection environment (keeps visible background strictly #000000)
    const studioEnvMap = createDarkStudioEnvironment(renderer);
    rootScene.environment = studioEnvMap;

    // Studio-inspired chiaroscuro lighting rig for dark dichroic obsidian-iridescent sculptures
    const hemiLight = new THREE.HemisphereLight('#421e96', '#060110', 0.18);
    rootScene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#efe6ff', 1.55);
    keyLight.position.set(4.5, 5.2, 4.8);
    rootScene.add(keyLight);

    const sideLight = new THREE.DirectionalLight('#c832f5', 1.65);
    sideLight.position.set(-5.2, 0.8, 2.6);
    rootScene.add(sideLight);

    const rimLight = new THREE.DirectionalLight('#b98aff', 2.65);
    rimLight.position.set(-1.4, 3.8, -5.4);
    rootScene.add(rimLight);

    const bounceLight = new THREE.DirectionalLight('#ff8b38', 0.92);
    bounceLight.position.set(3.4, -4.4, 2.2);
    rootScene.add(bounceLight);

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
        const obj = buildPrincipleObject(key);
        obj.group.visible = false;
        rootScene.add(obj.group);
        slot = {
          obj,
          opacity: 0,
          scale: 0.9,
          posX: 0,
          posY: 0,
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
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointer.targetX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      pointer.targetY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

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

      // Gently breathe studio key light angle with pointer for live curved reflections
      keyLight.position.set(4.5 + pointer.x * 2.2, 5.2 - pointer.y * 1.4, 4.8);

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
              maxHeightPx = Math.min(stageH * 0.96, vh * 0.34);
            } else if (vw < 1024 && vw > vh) {
              targetWidthPx = stageW * 0.80;
              maxWidthPx = vw - 48;
              maxHeightPx = Math.min(vh * 0.50, stageH * 0.96);
            } else if (vw < 1024) {
              targetWidthPx = stageW * (obj.tabletWidthFraction ?? 0.87);
              maxWidthPx = vw - 48;
              maxHeightPx = Math.min(vh * 0.38, stageH * 0.96);
            } else if (vw < 1280) {
              targetWidthPx = stageW * (obj.tabletWidthFraction ?? 0.87);
              maxWidthPx = Math.min(stageW * 0.92, vw - 64);
              maxHeightPx = Math.min(vh * 0.45, stageH * 0.96);
            } else {
              targetWidthPx = Math.min(
                stageW * (obj.desktopWidthFraction ?? 0.86),
                obj.desktopMaxPx ?? 680
              );
              maxWidthPx = Math.min(stageW * 0.90, obj.desktopMaxPx ?? 680);
              maxHeightPx = Math.min(vh * 0.48, stageH * 0.96);
            }

            const fittedWidthPx = Math.min(targetWidthPx, maxWidthPx, maxHeightPx * silhouetteAspect);
            baseObjectScale = (fittedWidthPx * pxToWorld) / obj.visualSpan;
            fadeScale = 0.86 + slot.opacity * 0.14;
          } else {
            const isMobile = vw < 640;
            const targetWidthPx = isMobile
              ? vw * obj.mobileWidthFraction
              : Math.min(rectW * (obj.desktopScaleBoost ?? 1.16), 540);
            const maxHeightPx = isMobile ? minDimPx * 1.07 : rectH * 1.44;
            const aspectSafePx = Math.min(targetWidthPx, maxHeightPx * (obj.mobileMaxAspect ?? 1.14));
            baseObjectScale = (aspectSafePx * pxToWorld) / obj.visualSpan;
            fadeScale = 0.86 + slot.opacity * 0.14;
          }
        } else {
          const desiredDiameterWorld = minDimPx * pxToWorld * 0.86;
          baseObjectScale = desiredDiameterWorld / 2.24; // normalized around ~2.24 unit object span
          fadeScale = 0.88 + slot.opacity * 0.26; // settles at ~1.14x confident visual emphasis
        }
        const targetScale = baseObjectScale * fadeScale * cueScaleMul;

        // Initialize position immediately on first reveal so objects never drift across text
        if (!slot.positioned || (slot.opacity < 0.04 && targetOpacity >= 0.02)) {
          slot.posX = targetWorldX;
          slot.posY = targetWorldY;
          slot.scale = targetScale;
          slot.positioned = true;
        } else {
          const posRate = useTimeline ? dampRate * 1.75 : dampRate * 1.4;
          slot.posX = THREE.MathUtils.damp(slot.posX, targetWorldX, posRate, dt);
          slot.posY = THREE.MathUtils.damp(slot.posY, targetWorldY, posRate, dt);
          slot.scale = THREE.MathUtils.damp(slot.scale, targetScale, posRate, dt);
        }

        const floatY = obj.lockAxis
          ? 0
          : Math.sin(elapsed * 0.78 + i * 0.85) * obj.floatAmp * motionFlag * baseObjectScale;
        const scrollTilt = useTimeline ? 0 : ((centerY / vh) - 0.5) * 0.42;
        const targetZ = cueZOffset !== null ? cueZOffset : (slot.opacity - 1) * 1.1;

        obj.group.position.set(slot.posX, slot.posY + floatY, targetZ);
        obj.group.scale.setScalar(slot.scale);

        if (obj.lockAxis) {
          if (key === 'p01') {
            // Subtle calm 9s axial breathing tilt (-1.5deg to +1.5deg) for Semesta only
            const breathTilt =
              Math.sin((elapsed * Math.PI * 2) / 9) * THREE.MathUtils.degToRad(1.5) * motionFlag;
            obj.group.rotation.set(obj.baseRot.x, obj.baseRot.y, obj.baseRot.z + breathTilt);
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

        // Update MeshPhysicalMaterial opacity (preserve strictly opaque materials untouched)
        for (let pm = 0; pm < obj.physicalMaterials.length; pm++) {
          const pMat = obj.physicalMaterials[pm];
          if (pMat.transparent) {
            pMat.opacity = slot.opacity;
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
      window.removeEventListener('pointermove', onPointerMove);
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
