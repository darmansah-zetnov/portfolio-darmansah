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

export interface HeroChoreographyState {
  /** Target vertical offset from viewport stage center in % of stage height (0 = centered, negative = above text, positive = passed below text). */
  offsetYVh: number;
  /** Target horizontal offset from viewport center in vw (used for graceful rightward bypass arc on tablet/desktop). */
  offsetXVw: number;
  /** Relative scale multiplier (1.0 in Stage 01 hero). */
  scale: number;
  /** Subtle dimming multiplier while passing behind previously revealed text (1.0 = full brightness). */
  brightness: number;
  /** Coordinated camera azimuth delta in degrees (0 at Stage 01 opening pose). */
  camAzDeltaDeg: number;
  /** Coordinated camera elevation delta in degrees (0 at Stage 01 opening pose). */
  camElDeltaDeg: number;
  /** Coordinated continuous Y-axis turn in radians (0 at Stage 01 opening pose). */
  scrollTurn: number;
  /** Coordinated continuous view-axis depth roll in radians (0 at Stage 01 opening pose). */
  scrollRollZ?: number;
  /** Continuous spatial portal progress (0 = normal choreography, 1 = exited past Möbius aperture into #000000). */
  portalProgress?: number;
}

interface ElectricObsidianCanvasProps {
  /** Single shared continuous choreography target computed directly from real scroll positions of Bands 01–04. */
  choreoRef: React.MutableRefObject<HeroChoreographyState>;
  /** True once the Contents curtain completely occludes the orb so zero pixels remain visible. */
  isOrbHiddenRef: React.MutableRefObject<boolean>;
  /** Direct ±90° (±PI/2) touch/click-drag rotation state with inertia and damping. */
  orbDragRef: React.MutableRefObject<OrbDragState>;
  /** Ref to the orb stage wrapper so screen-space translate3d + visibility animate smoothly in sync. */
  orbContainerRef: React.MutableRefObject<HTMLDivElement | null>;
  /** Ref to the drag hit handle so hit testing tracks the ribbon and turns off when occluded. */
  orbHandleRef: React.MutableRefObject<HTMLDivElement | null>;
  /** True while the hero/preface/contents entry occupies the viewport; pauses WebGL loop when occluded. */
  isVisibleRef: React.MutableRefObject<boolean>;
  /** Called each rendered frame so DOM typography stays strictly locked to the same damped frame loop. */
  onFrame?: () => void;
  /** Called when WebGL is unavailable or context is lost so DOM choreography falls back gracefully. */
  onFallback?: () => void;
}

const MAX_DRAG_ANGLE = Math.PI / 2; // ±90 degrees on both X and Y axes

// Approved initial oblique viewpoint (az=52°, el=4°) matching the default hero perspective
const DEFAULT_CAMERA_AZIMUTH_RAD = THREE.MathUtils.degToRad(52);
const DEFAULT_CAMERA_ELEVATION_RAD = THREE.MathUtils.degToRad(4);
const DEFAULT_CAMERA_TARGET = new THREE.Vector3(0, 0, 0);
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _apertureNormal = new THREE.Vector3();
const _portalDir = new THREE.Vector3();
const _portalRight = new THREE.Vector3();
const _portalUp = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _finalTarget = new THREE.Vector3();
const _qDragX = new THREE.Quaternion();
const _qDragY = new THREE.Quaternion();
const _qRollZ = new THREE.Quaternion();

function smootherstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function setCameraDirection(azRad: number, elRad: number, out: THREE.Vector3): THREE.Vector3 {
  const cosEl = Math.cos(elRad);
  return out.set(cosEl * Math.sin(azRad), Math.sin(elRad), cosEl * Math.cos(azRad)).normalize();
}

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
 * Dedicated WebGL canvas hosting the approved 3D Obsidian Möbius Ribbon.
 * All position, scale, brightness, and camera transitions are driven continuously
 * by the single shared HeroChoreographyState computed from scroll position.
 */
export function ElectricObsidianCanvas({
  choreoRef,
  isOrbHiddenRef,
  orbDragRef,
  orbContainerRef,
  orbHandleRef,
  isVisibleRef,
  onFrame,
  onFallback,
}: ElectricObsidianCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onFrameRef = useRef(onFrame);
  const onFallbackRef = useRef(onFallback);
  const [fallback, setFallback] = useState(false);

  onFrameRef.current = onFrame;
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
        stencil: false,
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
      // Responsive framing for the approved oblique viewpoint (~84% W on mobile, ~48% H on tablet/desktop)
      const fitHeightZ = 2.55 / (halfTan * 0.58);
      const fitWidthZ = 2.55 / (halfTan * aspect * 0.84);
      return Math.max(fitHeightZ, fitWidthZ, 12.2);
    };

    let baseCamDist = computeFittedCamZ(initW, initH);
    setCameraDirection(DEFAULT_CAMERA_AZIMUTH_RAD, DEFAULT_CAMERA_ELEVATION_RAD, _camDir);
    camera.position.copy(_camDir).multiplyScalar(baseCamDist);
    camera.lookAt(DEFAULT_CAMERA_TARGET);

    // Build approved 3D Obsidian Möbius Ribbon (untouched geometry, material, reflections)
    const rig = buildObsidianMobiusRibbon(renderer);
    scene.add(rig.group);

    // Approved studio light rig
    const baseRimLeft = 42;
    const baseRimRight = 40;
    const baseCoolEdge = 4.2;
    const baseVioletGrazing = 22;
    const baseEnvIntensity = 1.9;

    const rimLeft = new THREE.PointLight('#9333EA', baseRimLeft, 24, 1.35);
    rimLeft.position.set(-4.2, 1.8, -2.2);
    scene.add(rimLeft);

    const rimRight = new THREE.PointLight('#A855F7', baseRimRight, 24, 1.35);
    rimRight.position.set(4.2, -1.2, -2.4);
    scene.add(rimRight);

    const violetGrazing = new THREE.PointLight('#9333EA', baseVioletGrazing, 18, 1.5);
    violetGrazing.position.set(2.8, 0.8, 4.2);
    scene.add(violetGrazing);

    const coolEdgeLight = new THREE.DirectionalLight('#F5F3FF', baseCoolEdge);
    coolEdgeLight.position.set(-1.6, 6.2, 4.6);
    scene.add(coolEdgeLight);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onResize = () => {
      const { w, h } = getContainerSize();
      camera.aspect = w / h;
      baseCamDist = computeFittedCamZ(w, h);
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

    // Smooth damped state initialized exactly to the opening hero pose
    let smOffsetYVh = choreoRef.current.offsetYVh;
    let smOffsetXVw = choreoRef.current.offsetXVw;
    let smScale = choreoRef.current.scale;
    let smBrightness = choreoRef.current.brightness;
    let smAzDelta = choreoRef.current.camAzDeltaDeg;
    let smElDelta = choreoRef.current.camElDeltaDeg;
    let smScrollTurn = choreoRef.current.scrollTurn;
    let smScrollRollZ = choreoRef.current.scrollRollZ ?? 0;
    let smPortal = choreoRef.current.portalProgress ?? 0;
    let currentRotX = 0;
    let currentRotY = 0;
    let idleMix = 1;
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

      // Pause WebGL cost while occluded behind Contents or tab hidden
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

      onFrameRef.current?.();

      const target = choreoRef.current;
      const dampLambda = prefersReducedMotion ? 16 : isSoftwareGl ? 9.5 : 6.4;

      smOffsetYVh = THREE.MathUtils.damp(smOffsetYVh, target.offsetYVh, dampLambda, dt);
      smOffsetXVw = THREE.MathUtils.damp(smOffsetXVw, target.offsetXVw, dampLambda, dt);
      smScale = THREE.MathUtils.damp(smScale, target.scale, dampLambda, dt);
      smBrightness = THREE.MathUtils.damp(smBrightness, target.brightness, dampLambda, dt);
      smAzDelta = THREE.MathUtils.damp(smAzDelta, target.camAzDeltaDeg, dampLambda, dt);
      smElDelta = THREE.MathUtils.damp(smElDelta, target.camElDeltaDeg, dampLambda, dt);
      smScrollTurn = THREE.MathUtils.damp(smScrollTurn, target.scrollTurn, dampLambda, dt);
      smScrollRollZ = THREE.MathUtils.damp(smScrollRollZ, target.scrollRollZ ?? 0, dampLambda, dt);
      smPortal = THREE.MathUtils.damp(
        smPortal,
        target.portalProgress ?? 0,
        prefersReducedMotion ? 18 : isSoftwareGl ? 12 : 11,
        dt
      );
      if (smPortal < 0.0005 && (target.portalProgress ?? 0) === 0) {
        smPortal = 0;
      }

      const isMobileNarrow = camera.aspect < 0.72;
      // Align camera early onto the true aperture normal while approaching
      const portalAlignT = prefersReducedMotion
        ? 0
        : smootherstep01((smPortal - 0.02) / 0.36);
      // Full uninterrupted dolly through the opening and well behind the ring edges
      const portalDollyT = prefersReducedMotion
        ? 0
        : smootherstep01((smPortal - 0.05) / 0.85);
      // Hold full chrome luminance during the entire fly-through; only hand off to OLED #000000 once past the ring
      const portalFadeT = prefersReducedMotion
        ? smootherstep01((smPortal - 0.25) / 0.65)
        : smootherstep01((smPortal - 0.88) / 0.12);

      // ±90° drag inertia with smooth spring settle back to the active stage orientation
      // (auto-settles to 0 as portal alignment engages so aperture path stays safely clear)
      const drag = orbDragRef.current;
      if (!drag.dragging) {
        drag.rotX += drag.velX * dt;
        drag.rotY += drag.velY * dt;
        const velDecay = Math.exp(-5.0 * dt);
        drag.velX *= velDecay;
        drag.velY *= velDecay;

        drag.rotX = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotX));
        drag.rotY = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotY));

        const settleRate = 1.35 + portalAlignT * 4.5;
        drag.rotX = THREE.MathUtils.damp(drag.rotX, 0, settleRate, dt);
        drag.rotY = THREE.MathUtils.damp(drag.rotY, 0, settleRate, dt);
      }

      const dragScale = 1 - portalAlignT * 0.96;
      const targetRotX = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotX * dragScale));
      const targetRotY = Math.max(-MAX_DRAG_ANGLE, Math.min(MAX_DRAG_ANGLE, drag.rotY * dragScale));
      const rotDamp = isSoftwareGl ? 9.0 : 6.2;
      currentRotX = THREE.MathUtils.damp(currentRotX, targetRotX, rotDamp, dt);
      currentRotY = THREE.MathUtils.damp(currentRotY, targetRotY, rotDamp, dt);

      // Smoothly pause idle motion while dragging or entering the Möbius aperture
      const targetIdleMix = prefersReducedMotion || drag.dragging ? 0 : 1 - portalAlignT * 0.92;
      idleMix = THREE.MathUtils.damp(idleMix, targetIdleMix, 3.2, dt);

      const camAzRad = DEFAULT_CAMERA_AZIMUTH_RAD + THREE.MathUtils.degToRad(smAzDelta);
      const camElRad = DEFAULT_CAMERA_ELEVATION_RAD + THREE.MathUtils.degToRad(smElDelta);
      setCameraDirection(camAzRad, camElRad, _camDir);
      _camRight.crossVectors(WORLD_UP, _camDir).normalize();

      // Restrained exhibition-grade idle breathing (never spinning or wobbling aggressively)
      const idleRotY = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.14 * idleMix;
      const idleRotX = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.16 + 0.8) * 0.055 * idleMix;
      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.48) * 0.032 * idleMix;

      rig.group.position.set(0, floatY, 0);
      _qDragX.setFromAxisAngle(_camRight, currentRotX + idleRotX);
      _qDragY.setFromAxisAngle(WORLD_UP, currentRotY + idleRotY + smScrollTurn);
      _qRollZ.setFromAxisAngle(_camDir, prefersReducedMotion ? 0 : smScrollRollZ);
      rig.group.quaternion.copy(_qRollZ).multiply(_qDragX).multiply(_qDragY);

      // Native DPR WebGL scaling
      rig.group.scale.setScalar(smScale);
      rig.ribbonMesh.scale.setScalar(1.15);

      // Translate container continuously across the viewport between docking stations
      const containerEl = orbContainerRef.current;
      const hidden = isOrbHiddenRef.current;
      const outOpacity = Math.max(0, 1 - portalFadeT);
      if (containerEl) {
        containerEl.style.transform = `translate3d(${smOffsetXVw.toFixed(2)}vw, ${smOffsetYVh.toFixed(2)}%, 0)`;
        containerEl.style.opacity = outOpacity.toFixed(3);
        containerEl.style.visibility = hidden || outOpacity <= 0.002 ? 'hidden' : 'visible';
      }

      const handleEl = orbHandleRef.current;
      if (handleEl) {
        handleEl.style.transform = `scale(${smScale.toFixed(3)})`;
        handleEl.style.pointerEvents = hidden || smPortal > 0.1 ? 'none' : 'auto';
      }

      // Smooth brightness dip while passing behind text; keep full chrome richness through the aperture
      const effBrightness = smBrightness * outOpacity;
      rimLeft.intensity = baseRimLeft * effBrightness;
      rimRight.intensity = baseRimRight * effBrightness;
      violetGrazing.intensity = baseVioletGrazing * effBrightness;
      coolEdgeLight.intensity = baseCoolEdge * effBrightness;
      rig.material.envMapIntensity = baseEnvIntensity * effBrightness;

      // Subtle continuous reflection & light evolution (scrollTurn + restrained idle shimmer)
      const turnSin = Math.sin(smScrollTurn * Math.PI);
      const idleSweep = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.28) * 0.36 * idleMix;
      rimLeft.position.set(-4.2 + turnSin * 0.4 + idleSweep, 1.8 + idleSweep * 0.35, -2.2);
      rimRight.position.set(4.2 - turnSin * 0.4 - idleSweep, -1.2 - idleSweep * 0.3, -2.4);
      violetGrazing.position.set(2.8 - turnSin * 1.1 + idleSweep * 0.6, 0.8, 4.2);

      if (smPortal <= 0.001 || prefersReducedMotion) {
        camera.position.copy(_camDir).multiplyScalar(baseCamDist);
        camera.lookAt(DEFAULT_CAMERA_TARGET);
      } else {
        // Compute exact world-space normal of the Möbius loop's open central hole
        rig.group.updateMatrixWorld(true);
        _apertureNormal
          .set(0, 0, 1)
          .applyQuaternion(rig.ribbonMesh.quaternion)
          .applyQuaternion(rig.group.quaternion)
          .normalize();
        if (_apertureNormal.dot(_camDir) < 0) {
          _apertureNormal.negate();
        }

        // Smoothly align viewing vector onto the true aperture normal
        _portalDir.copy(_camDir).lerp(_apertureNormal, portalAlignT).normalize();

        // Authored organic S-curve approach (decays strictly to dead-center before entering the throat)
        const sNorm = Math.min(portalDollyT / 0.68, 1);
        const swayEnv = Math.sin(sNorm * Math.PI);
        const swayDecay = 1 - smootherstep01((portalDollyT - 0.32) / 0.28);
        const swayAmpX = (isMobileNarrow ? 0.24 : 0.44) * swayDecay;
        const swayAmpY = (isMobileNarrow ? 0.09 : 0.16) * swayDecay;
        const swayX = Math.sin(sNorm * Math.PI * 2) * swayAmpX * swayEnv;
        const swayY = swayEnv * swayAmpY;

        _portalRight.crossVectors(WORLD_UP, _portalDir).normalize();
        _portalUp.crossVectors(_portalDir, _portalRight).normalize();

        // Physical fly-through: baseCamDist -> 0 (center of hole) -> -4.8 (chrome passes edges behind lens)
        const passT = Math.pow(portalDollyT, 1.24);
        const camDist = THREE.MathUtils.lerp(baseCamDist, -4.8, passT);

        camera.position
          .copy(_portalDir)
          .multiplyScalar(camDist)
          .addScaledVector(_portalRight, swayX)
          .addScaledVector(_portalUp, swayY);

        // Look straight ahead along the exit axis so crossing camDist = 0 has zero flip/singularity
        _lookTarget.copy(_portalDir).multiplyScalar(-8.0);
        const lookBlend = smootherstep01((smPortal - 0.16) / 0.3);
        _finalTarget.lerpVectors(DEFAULT_CAMERA_TARGET, _lookTarget, lookBlend);
        camera.lookAt(_finalTarget);
      }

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
  }, [choreoRef, isOrbHiddenRef, orbDragRef, orbContainerRef, orbHandleRef, isVisibleRef]);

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
