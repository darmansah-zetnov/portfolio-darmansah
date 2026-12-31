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
} from './webglFlagShaders';
import { computeMonochromeFocus } from '../../audio/types';
import {
  computeOptimalRendererPixelRatio,
  roundToEvenPx,
  snapToDevicePixel,
} from '../../utils/certificateRendering';
import { subscribePageLifecycle } from '../../utils/pageLifecycle';

export interface WebGLPanelPose {
  /** Exact horizontal pixel offset from carousel center. */
  xPx: number;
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
  /** Injects an inertial spring surge for the kinetic specular sheen during transitions. */
  boostWave: (intensity?: number, direction?: number) => void;
  /**
   * Engages the subtle translucent WebGL kinetic sheen strictly during active drag/transition.
   * Certificate documents themselves are always rendered by native HTML <img> and vector SVG
   * elements in CertificatePlate so typography, logos, QR codes, and signatures never blur,
   * ghost, or warp.
   */
  setMotionActive: (active: boolean) => void;
}

interface WebGLFlagStageProps {
  items: readonly AchievementItem[];
  panelWidthPx: number;
  stageHeightPx: number;
  theme: ThemeMode;
  visible: boolean;
  initialActiveIndex?: number;
  onWebGLStatusChange?: (readyByIndex: boolean[], available: boolean) => void;
  onVelocityChange?: (velocityNorm: number) => void;
}

const CARD_ASPECT = 1414 / 1000;
const FOV_DEG = 35;
const HALF_TAN = Math.tan(((FOV_DEG * 0.5) * Math.PI) / 180);

const REST_AMPLITUDE = 0.0;
const MAX_AMPLITUDE = 0.022;
const WAVE_SEGMENTS = 24;
const CAMERA_MARGIN_SCALE = 1.0;
const VELOCITY_DAMPING = 0.055;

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

export const WebGLFlagStage = forwardRef<WebGLFlagStageHandle, WebGLFlagStageProps>(
  function WebGLFlagStage(
    {
      items,
      panelWidthPx,
      stageHeightPx,
      theme: _theme,
      visible,
      initialActiveIndex = 0,
      onWebGLStatusChange,
      onVelocityChange,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const itemsRef = useRef(items);
    itemsRef.current = items;

    const evenStageHeightPx = roundToEvenPx(stageHeightPx);
    const dimsRef = useRef({ panelWidthPx, stageHeightPx: evenStageHeightPx });
    dimsRef.current = { panelWidthPx, stageHeightPx: evenStageHeightPx };

    const visibleRef = useRef(visible);
    visibleRef.current = visible;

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
      overlayAlpha: 0,
      amplitude: REST_AMPLITUDE,
      velocity: 0,
      targetVelocity: 0,
      lastDragSignalMs: 0,
    });

    const materialsRef = useRef<THREE.ShaderMaterial[]>([]);
    const meshesRef = useRef<THREE.Mesh[]>([]);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const availableRef = useRef(false);
    const syncSizeFnRef = useRef<(() => void) | null>(null);
    const wakeLoopFnRef = useRef<(() => void) | null>(null);

    const emitStatus = (available: boolean) => {
      onStatusRef.current?.(
        itemsRef.current.map(() => available),
        available
      );
    };

    useImperativeHandle(
      ref,
      () => ({
        syncPanelPoses(poses, dragVelocityNorm = 0) {
          posesRef.current = poses.map((p) => ({ ...p }));
          const m = motionRef.current;
          if (Math.abs(dragVelocityNorm) > 0.004) {
            const clampedVel = Math.max(-1.0, Math.min(1.0, dragVelocityNorm));
            m.targetVelocity = clampedVel;
            m.velocity = m.velocity * 0.5 + clampedVel * 0.5;
            m.lastDragSignalMs = performance.now();
          }
          if (m.active || m.overlayAlpha > 0.002) {
            wakeLoopFnRef.current?.();
          }
        },
        boostWave(intensity = 1, direction = 1) {
          const m = motionRef.current;
          const clamped = Math.max(0.15, Math.min(1.0, intensity));
          const dir = direction === 0 ? 1 : Math.sign(direction);
          const impulse = dir * clamped * 0.92;
          if (Math.abs(impulse) > Math.abs(m.velocity)) {
            m.velocity = m.velocity * 0.35 + impulse * 0.65;
          }
          m.targetVelocity = 0;
          wakeLoopFnRef.current?.();
        },
        setMotionActive(active: boolean) {
          const m = motionRef.current;
          if (m.active === active) return;
          m.active = active;
          if (!active) {
            m.overlayAlpha = 0;
            m.amplitude = REST_AMPLITUDE;
            m.velocity = 0;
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
      let renderer: THREE.WebGLRenderer;

      try {
        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          premultipliedAlpha: false,
        });
      } catch {
        availableRef.current = false;
        emitStatus(false);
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
      emitStatus(true);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 40);
      cameraRef.current = camera;

      const geometry = new THREE.PlaneGeometry(CARD_ASPECT, 1.0, WAVE_SEGMENTS, WAVE_SEGMENTS);
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

      const currentItems = itemsRef.current;
      const materials: THREE.ShaderMaterial[] = [];
      const meshes: THREE.Mesh[] = [];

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
            uTime: { value: 0 },
            uAmplitude: { value: REST_AMPLITUDE },
            uVelocity: { value: 0 },
            uWaveActive: { value: 0 },
            uOpacity: { value: isInitial ? 1 : 0 },
            uFocus: { value: isInitial ? 1 : 0 },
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
      meshesRef.current = meshes;

      let disposed = false;
      let contextLost = false;
      let dprMediaQuery: MediaQueryList | null = null;

      const updateContainerDiagnostics = (isActiveDrawing: boolean) => {
        container.setAttribute('data-webgl-role', 'kinetic-sheen-only');
        container.setAttribute('data-webgl-active', isActiveDrawing ? 'true' : 'false');
        container.setAttribute('data-webgl-dpr', String(renderer.getPixelRatio()));
        container.setAttribute('data-webgl-buffer', `${canvas.width}x${canvas.height}`);
        container.setAttribute('data-webgl-max-anisotropy', String(maxAnisotropy));
      };

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        availableRef.current = false;
        canvas.style.opacity = '0';
        canvas.style.visibility = 'hidden';
        emitStatus(false);
      };

      const handleContextRestored = () => {
        contextLost = false;
        availableRef.current = true;
        motionRef.current.overlayAlpha = 0;
        motionRef.current.amplitude = REST_AMPLITUDE;
        motionRef.current.velocity = 0;
        motionRef.current.targetVelocity = 0;
        syncSizeFnRef.current?.();
        emitStatus(true);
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
        const cardH = Math.max(1, dimsRef.current.panelWidthPx / CARD_ASPECT);

        renderer.setSize(stageW, stageH, false);
        camera.aspect = stageW / stageH;

        const visibleWorldH = (stageH / cardH) * CAMERA_MARGIN_SCALE;
        camera.position.set(0, 0, visibleWorldH / (2 * HALF_TAN));
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();

        updateContainerDiagnostics(motionRef.current.active && motionRef.current.overlayAlpha > 0.004);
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

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
        const m = motionRef.current;

        const keep = Math.pow(1 - VELOCITY_DAMPING, dt * 60);

        if (now - m.lastDragSignalMs > 50) {
          m.targetVelocity *= keep;
        }
        m.velocity = m.targetVelocity + (m.velocity - m.targetVelocity) * keep;
        if (Math.abs(m.velocity) < 0.0005 && Math.abs(m.targetVelocity) < 0.0005) {
          m.velocity = 0;
        }

        const velNorm = Math.min(1, Math.abs(m.velocity));
        if (Math.abs(velNorm - lastReportedVel) > 0.002 || (velNorm === 0 && lastReportedVel !== 0)) {
          lastReportedVel = velNorm;
          onVelocityRef.current?.(velNorm);
        }

        const shouldDrawSheen =
          !contextLost && visibleRef.current && !isHidden && m.active && velNorm > 0.02;

        if (shouldDrawSheen) {
          const velRamp = Math.max(0, Math.min(1, (velNorm - 0.04) / 0.25));
          m.overlayAlpha = velRamp * velRamp * (3 - 2 * velRamp);
          m.amplitude = REST_AMPLITUDE + velNorm * (MAX_AMPLITUDE - REST_AMPLITUDE);
          elapsedTime += dt;
          const dpr = renderer.getPixelRatio();
          const cardH = Math.max(1, dimsRef.current.panelWidthPx / CARD_ASPECT);
          const pxToWorld = CAMERA_MARGIN_SCALE / cardH;
          const poses = posesRef.current;

          for (let i = 0; i < meshes.length; i += 1) {
            const mesh = meshes[i];
            const mat = materials[i];
            const pose = poses[i];

            if (!pose || pose.opacity <= 0.01) {
              mesh.visible = false;
              continue;
            }

            const snappedX = snapToDevicePixel(pose.xPx, dpr);
            mesh.visible = true;
            mesh.position.set(snappedX * pxToWorld, 0, pose.zIndex * 0.0005);
            mesh.scale.set(pose.scale, pose.scale, 1);
            mesh.renderOrder = pose.zIndex;

            const absD = Math.abs(pose.circularOffset);
            const waveFocus = Math.exp(-absD * absD * 4.6);
            const nextFocus = computeMonochromeFocus(pose.circularOffset).focus;

            mat.uniforms.uTime.value = elapsedTime;
            mat.uniforms.uAmplitude.value = m.amplitude;
            mat.uniforms.uVelocity.value = m.velocity;
            mat.uniforms.uWaveActive.value = waveFocus;
            mat.uniforms.uOpacity.value = pose.opacity * m.overlayAlpha;
            mat.uniforms.uFocus.value = nextFocus;
          }

          try {
            renderer.render(scene, camera);
          } catch {
            contextLost = true;
            availableRef.current = false;
            m.active = false;
            m.overlayAlpha = 0;
            m.amplitude = 0;
            canvas.style.opacity = '0';
            canvas.style.visibility = 'hidden';
            updateContainerDiagnostics(false);
            emitStatus(false);
            return;
          }
          canvas.style.visibility = 'visible';
          canvas.style.opacity = '1';
          updateContainerDiagnostics(true);
          scheduleNext();
        } else {
          m.overlayAlpha = 0;
          m.amplitude = 0;
          if (!contextLost) {
            try {
              renderer.clear();
            } catch {
              contextLost = true;
              availableRef.current = false;
              emitStatus(false);
            }
          }
          canvas.style.opacity = '0';
          canvas.style.visibility = 'hidden';
          updateContainerDiagnostics(false);
        }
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
          m.overlayAlpha = 0;
          m.amplitude = REST_AMPLITUDE;
          m.velocity = 0;
          m.targetVelocity = 0;
          canvas.style.opacity = '0';
          canvas.style.visibility = 'hidden';
          updateContainerDiagnostics(false);
        },
        onResume: () => {
          if (disposed) return;
          lastTime = performance.now();
          syncSize();
          if (!contextLost && motionRef.current.active) {
            wakeLoopFnRef.current?.();
          }
        },
      });

      updateContainerDiagnostics(false);

      return () => {
        disposed = true;
        unsubscribeLifecycle();
        stopScheduledLoop();
        resizeObserver?.disconnect();
        dprMediaQuery?.removeEventListener('change', onDprChange);
        window.removeEventListener('orientationchange', syncSize);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);

        materials.forEach((mat) => mat.dispose());
        geometry.dispose();
        renderer.dispose();
        rendererRef.current = null;
        cameraRef.current = null;
        materialsRef.current = [];
        meshesRef.current = [];
        syncSizeFnRef.current = null;
        wakeLoopFnRef.current = null;

        motionRef.current.active = false;
        motionRef.current.overlayAlpha = 0;
        motionRef.current.amplitude = REST_AMPLITUDE;
        motionRef.current.velocity = 0;
        motionRef.current.targetVelocity = 0;
        availableRef.current = false;
        emitStatus(false);
      };
    }, []);

    useEffect(() => {
      if (!visible) {
        motionRef.current.active = false;
        motionRef.current.overlayAlpha = 0;
        motionRef.current.amplitude = REST_AMPLITUDE;
        motionRef.current.velocity = 0;
        motionRef.current.targetVelocity = 0;
        wakeLoopFnRef.current?.();
      }
    }, [visible]);

    useEffect(() => {
      syncSizeFnRef.current?.();
    }, [panelWidthPx, evenStageHeightPx]);

    return (
      <div
        ref={mountRef}
        aria-hidden="true"
        data-testid="webgl-flag-stage"
        className="pointer-events-none absolute left-0 right-0 top-1/2 z-[105] -translate-y-1/2 border-0 bg-transparent shadow-none outline-none"
        style={{ height: `${evenStageHeightPx}px` }}
      />
    );
  }
);
