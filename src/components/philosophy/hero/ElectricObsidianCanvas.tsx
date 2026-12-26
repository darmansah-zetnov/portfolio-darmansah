import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildObsidianMobiusRibbon } from './ElectricObsidianSculpture';

export interface OrbDragState {
  rotX: number;
  rotY: number;
  velX: number;
  velY: number;
  dragging: boolean;
}

interface ElectricObsidianCanvasProps {
  /** Normalized 0..1 scroll progress ref spanning Hero top (0.0) to Preface end (1.0) for typography. */
  progressRef: React.MutableRefObject<number>;
  /** Extended orb downward parallax target in vh (0vh at top -> 58vh Preface end -> 88vh past Contents top). */
  orbTravelVhRef: React.MutableRefObject<number>;
  /** True once the Contents curtain completely occludes the orb so zero pixels remain visible. */
  isOrbHiddenRef: React.MutableRefObject<boolean>;
  /** Direct ±90° (±PI/2) touch/click-drag rotation state with inertia and damping. */
  orbDragRef: React.MutableRefObject<OrbDragState>;
  /** Ref to the orb stage wrapper so scroll translateY + visibility animate smoothly in sync. */
  orbContainerRef: React.MutableRefObject<HTMLDivElement | null>;
  /** Ref to the circular drag handle so hit testing turns off automatically when orb is occluded. */
  orbHandleRef: React.MutableRefObject<HTMLDivElement | null>;
  /** True while the hero/preface/contents entry occupies the viewport; pauses WebGL loop when occluded. */
  isVisibleRef: React.MutableRefObject<boolean>;
  /** Called each rendered frame with the exact damped scroll progress driving the 3D scene. */
  onProgressFrame?: (smoothedProgress: number) => void;
  /** Called when WebGL is unavailable or context is lost so DOM choreography falls back gracefully. */
  onFallback?: () => void;
}

const MAX_DRAG_ANGLE = Math.PI / 2; // ±90 degrees on both X and Y axes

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

/** Sleek obsidian Möbius loop SVG fallback (pure #000000 ground) */
function StaticObsidianFallback() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-[#000000]" aria-hidden="true">
      <svg viewBox="0 0 360 260" className="h-auto w-[82vw] max-w-[460px]">
        <defs>
          <linearGradient id="obsidianMobiusGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#9333EA" stopOpacity="0.88" />
            <stop offset="32%" stopColor="#0D0B16" />
            <stop offset="68%" stopColor="#A855F7" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#F5F5F7" stopOpacity="0.55" />
          </linearGradient>
        </defs>
        <ellipse
          cx="180"
          cy="130"
          rx="132"
          ry="72"
          fill="none"
          stroke="url(#obsidianMobiusGrad)"
          strokeWidth="36"
          transform="rotate(-18 180 130)"
        />
      </svg>
    </div>
  );
}

/**
 * Dedicated WebGL canvas hosting the ultra-smooth Liquid Obsidian sphere
 * (SphereGeometry(1.4, 128, 128) + MeshPhysicalMaterial, zero vertex noise).
 * - Pure #000000 OLED transparent clear (zero fog, zero ambient haze).
 * - Two electric purple rim lights (#9333EA, #A855F7) + one soft top key light.
 * - Gentle ±3% liquid-drop sine breathing on scale.x / scale.y.
 * - Direct ±90° touch/click-drag rotation with inertial damping.
 * - Scroll-driven lifecycle: translateY downward, scale 1.0 -> 0.15, opacity 1.0 -> 0.0
 *   from top of Hero (0.0) to end of Preface (1.0), reversing seamlessly on scroll up.
 */
export function ElectricObsidianCanvas({
  progressRef,
  orbTravelVhRef,
  isOrbHiddenRef,
  orbDragRef,
  orbContainerRef,
  orbHandleRef,
  isVisibleRef,
  onProgressFrame,
  onFallback,
}: ElectricObsidianCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onProgressFrameRef = useRef(onProgressFrame);
  const onFallbackRef = useRef(onFallback);
  const [fallback, setFallback] = useState(false);

  onProgressFrameRef.current = onProgressFrame;
  onFallbackRef.current = onFallback;

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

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
      onFallbackRef.current?.();
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );

    const getContainerSize = () => {
      const r = mount.getBoundingClientRect();
      return {
        w: Math.max(Math.round(r.width), 1),
        h: Math.max(Math.round(r.height), 1),
      };
    };

    const { w: initW, h: initH } = getContainerSize();
    renderer.setSize(initW, initH, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.setAttribute('aria-hidden', 'true');
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const fov = 36;
    const camera = new THREE.PerspectiveCamera(fov, initW / initH, 0.1, 45);

    const computeFittedCamZ = (w: number, h: number) => {
      const aspect = Math.max(w / Math.max(h, 1), 0.35);
      const halfTan = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
      // Frame the wide upright 1.15x Möbius loop prominently dead-center (~84% width on mobile, ~58% height on desktop)
      const fitHeightZ = 2.65 / (halfTan * 0.58);
      const fitWidthZ = 2.65 / (halfTan * aspect * 0.84);
      return Math.max(fitHeightZ, fitWidthZ, 12.2);
    };

    let baseCamZ = computeFittedCamZ(initW, initH);
    camera.position.set(0, 0, baseCamZ);
    camera.lookAt(0, 0, 0);

    // Build thick, solid, bevelled 3D Obsidian Möbius Ribbon (160 radial segments)
    const rig = buildObsidianMobiusRibbon(renderer);
    scene.add(rig.group);

    // Sharp studio light rig: electric violet & vivid purple rims + cool-white edge highlight
    const baseRimLeft = 42;
    const baseRimRight = 38;
    const baseCoolEdge = 3.8;
    const baseVioletGrazing = 20;
    const baseEnvIntensity = 1.85;

    const rimLeft = new THREE.PointLight('#9333EA', baseRimLeft, 24, 1.35);
    rimLeft.position.set(-4.2, 1.8, -2.2);
    scene.add(rimLeft);

    const rimRight = new THREE.PointLight('#A855F7', baseRimRight, 24, 1.35);
    rimRight.position.set(4.2, -1.2, -2.4);
    scene.add(rimRight);

    const violetGrazing = new THREE.PointLight('#9333EA', baseVioletGrazing, 18, 1.5);
    violetGrazing.position.set(2.8, 0.8, 4.2);
    scene.add(violetGrazing);

    const coolEdgeLight = new THREE.DirectionalLight('#F5F5F7', baseCoolEdge);
    coolEdgeLight.position.set(-3.4, 5.2, 4.4);
    scene.add(coolEdgeLight);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      const { w, h } = getContainerSize();
      camera.aspect = w / h;
      baseCamZ = computeFittedCamZ(w, h);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
      renderer.setSize(w, h, false);
    };

    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(mount);
    window.addEventListener('orientationchange', onResize);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setFallback(true);
      onFallbackRef.current?.();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    // Smooth damped animation state
    let smoothedProgress = progressRef.current;
    let smoothedTravelVh = orbTravelVhRef.current;
    let currentRotX = 0;
    let currentRotY = 0;
    let elapsed = 0;
    let lastTime = performance.now();
    let frameId = 0;
    let disposed = false;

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

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      // Pause WebGL cost while hero/preface orb is fully occluded behind Contents or tab hidden
      if (!isVisibleRef.current || isOrbHiddenRef.current || document.hidden) {
        if (orbContainerRef.current && isOrbHiddenRef.current) {
          orbContainerRef.current.style.visibility = 'hidden';
        }
        if (orbHandleRef.current && isOrbHiddenRef.current) {
          orbHandleRef.current.style.pointerEvents = 'none';
        }
        frameId = window.setTimeout(tick, 140);
        return;
      }

      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      // Single shared damped scroll progress (0.0 Hero top -> 1.0 Preface end) for typography
      const rawProgress = Math.max(0, Math.min(1, progressRef.current));
      const pDamp = prefersReducedMotion ? 10 : isSoftwareGl ? 6.8 : 4.2;
      smoothedProgress = THREE.MathUtils.damp(smoothedProgress, rawProgress, pDamp, dt);
      onProgressFrameRef.current?.(smoothedProgress);

      // Extended damped downward parallax (0vh -> 58vh Preface end -> 88vh past Contents.offsetTop + 300px)
      const targetTravelVh = Math.max(0, Math.min(88, orbTravelVhRef.current));
      smoothedTravelVh = THREE.MathUtils.damp(smoothedTravelVh, targetTravelVh, pDamp, dt);

      // Update ±90° drag inertia and gently settle back toward center when released
      const drag = orbDragRef.current;
      if (!drag.dragging) {
        drag.rotX += drag.velX * dt;
        drag.rotY += drag.velY * dt;
        const velDecay = Math.exp(-5.0 * dt);
        drag.velX *= velDecay;
        drag.velY *= velDecay;

        // Clamp strictly within ±90 degrees on both axes
        drag.rotX = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotX));
        drag.rotY = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotY));

        // Gentle spring return toward resting center
        drag.rotX = THREE.MathUtils.damp(drag.rotX, 0, 1.35, dt);
        drag.rotY = THREE.MathUtils.damp(drag.rotY, 0, 1.35, dt);
      }

      const targetRotX = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotX));
      const targetRotY = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotY));
      const rotDamp = isSoftwareGl ? 9.0 : 6.2;
      currentRotX = THREE.MathUtils.damp(currentRotX, targetRotX, rotDamp, dt);
      currentRotY = THREE.MathUtils.damp(currentRotY, targetRotY, rotDamp, dt);

      // Lock exact 07:48 reference orientation at rest (zero ambient rotation drift)
      // User can still freely rotate ±90° via touch/drag with spring return, and scroll turns smoothly
      const scrollTurn = smoothedProgress * 0.85;
      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.62) * 0.045;
      rig.group.position.set(0, floatY, 0);
      rig.group.rotation.set(currentRotX, currentRotY + scrollTurn, 0);

      // Exact bold reference scale (1.15) & full opacity
      rig.group.scale.setScalar(1.0);
      rig.ribbonMesh.scale.setScalar(1.15);

      // Continuous downward parallax trajectory (0vh resting -> +88vh) behind solid #000000 Contents
      const containerEl = orbContainerRef.current;
      const hidden = isOrbHiddenRef.current;
      if (containerEl) {
        containerEl.style.transform = `translate3d(0, ${smoothedTravelVh.toFixed(2)}vh, 0)`;
        containerEl.style.opacity = '1';
        containerEl.style.visibility = hidden ? 'hidden' : 'visible';
      }

      const handleEl = orbHandleRef.current;
      if (handleEl) {
        handleEl.style.pointerEvents = hidden ? 'none' : 'auto';
      }

      // Soften ribbon brightness by 25% when passing behind the Preface paragraphs for crisp legibility
      const dimT = THREE.MathUtils.smoothstep(smoothedProgress, 0.18, 0.48);
      const dimFactor = 1.0 - 0.25 * dimT;
      rimLeft.intensity = baseRimLeft * dimFactor;
      rimRight.intensity = baseRimRight * dimFactor;
      violetGrazing.intensity = baseVioletGrazing * dimFactor;
      coolEdgeLight.intensity = baseCoolEdge * dimFactor;
      rig.material.envMapIntensity = baseEnvIntensity * dimFactor;

      // Locked hero specular positions at rest (subtle sweep only during scroll)
      rimLeft.position.set(
        -4.2 + Math.sin(smoothedProgress * Math.PI) * 0.45,
        1.8,
        -2.2
      );
      rimRight.position.set(
        4.2 - Math.sin(smoothedProgress * Math.PI) * 0.45,
        -1.2,
        -2.4
      );
      violetGrazing.position.set(
        2.8 - Math.sin(smoothedProgress * Math.PI) * 1.3,
        0.8,
        4.2
      );

      camera.position.set(0, 0, baseCamZ);
      camera.lookAt(0, 0, 0);

      renderer.render(scene, camera);
      scheduleNext();
    };

    scheduleNext();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('orientationchange', onResize);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      rig.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [progressRef, orbDragRef, orbContainerRef, orbHandleRef, isVisibleRef]);

  if (fallback) {
    return <StaticObsidianFallback />;
  }

  return (
    <div
      ref={mountRef}
      data-testid="obsidian-mobius-ribbon"
      className="h-full w-full"
    />
  );
}
