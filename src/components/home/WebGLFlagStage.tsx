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
  renderEngineeringEditorialCanvas,
} from './webglFlagShaders';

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
  /** Imperatively syncs all 4 slide transforms and focus weights at 60fps without React re-renders. */
  syncPanelPoses: (poses: readonly WebGLPanelPose[], dragVelocityNorm?: number) => void;
  /** Injects an inertial spring surge boosting uWaveStrength toward 0.055 before decaying smoothly back to 0.014. */
  boostWave: (intensity?: number, direction?: number) => void;
}

interface WebGLFlagStageProps {
  items: readonly AchievementItem[];
  panelWidthPx: number;
  stageHeightPx: number;
  theme: ThemeMode;
  visible: boolean;
  onWebGLStatusChange?: (readyByIndex: boolean[], available: boolean) => void;
  onVelocityChange?: (velocityNorm: number) => void;
}

const CARD_ASPECT = 1414 / 1000;
const FOV_DEG = 35;
const HALF_TAN = Math.tan(((FOV_DEG * 0.5) * Math.PI) / 180);

const REST_AMPLITUDE = 0.009;
const MAX_AMPLITUDE = 0.022;
const WAVE_SEGMENTS = 48;
/** Exact 1:1 card projection so WebGL matches L-bracket width while padded canvas provides >=6% internal margin. */
const CAMERA_MARGIN_SCALE = 1.0;

/** Slow, smooth per-frame exponential damping factor (0.04 decay at 60Hz). */
const VELOCITY_DAMPING = 0.04;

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
    { items, panelWidthPx, stageHeightPx, theme, visible, onWebGLStatusChange, onVelocityChange },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const itemsRef = useRef(items);
    itemsRef.current = items;

    const dimsRef = useRef({ panelWidthPx, stageHeightPx });
    dimsRef.current = { panelWidthPx, stageHeightPx };

    const visibleRef = useRef(visible);
    visibleRef.current = visible;

    const onStatusRef = useRef(onWebGLStatusChange);
    onStatusRef.current = onWebGLStatusChange;

    const onVelocityRef = useRef(onVelocityChange);
    onVelocityRef.current = onVelocityChange;

    // Imperative state mutated by carousel drag / timeline dial / animation loop (zero React re-renders)
    const posesRef = useRef<WebGLPanelPose[]>(
      items.map((_, idx) => ({
        xPx: idx === 0 ? 0 : idx === 1 ? panelWidthPx : -panelWidthPx,
        circularOffset: idx === 0 ? 0 : idx === 1 ? 1 : -1,
        scale: idx === 0 ? 1 : 0.88,
        opacity: idx === 0 ? 1 : 0.45,
        zIndex: idx === 0 ? 100 : 68,
      }))
    );

    const motionRef = useRef({
      amplitude: REST_AMPLITUDE,
      velocity: 0,
      targetVelocity: 0,
      lastDragSignalMs: 0,
    });

    const materialsRef = useRef<THREE.ShaderMaterial[]>([]);
    const meshesRef = useRef<THREE.Mesh[]>([]);
    const readyFlagsRef = useRef<boolean[]>(items.map(() => false));
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const availableRef = useRef(false);
    const syncSizeFnRef = useRef<(() => void) | null>(null);
    const texturesRef = useRef<(THREE.Texture | null)[]>(items.map(() => null));

    const emitStatus = (available: boolean) => {
      onStatusRef.current?.([...readyFlagsRef.current], available);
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
        },
        boostWave(intensity = 1, direction = 1) {
          const m = motionRef.current;
          const clamped = Math.max(0.15, Math.min(1.0, intensity));
          const dir = direction === 0 ? 1 : Math.sign(direction);
          // Smoothly kick velocity so uAmplitude lifts gracefully toward 0.026 before decaying with 0.06 damping
          const impulse = dir * clamped * 0.92;
          if (Math.abs(impulse) > Math.abs(m.velocity)) {
            m.velocity = m.velocity * 0.35 + impulse * 0.65;
          }
          m.targetVelocity = 0;
        },
      }),
      []
    );

    // Mount single persistent WebGLRenderer, shared PlaneGeometry(width, height, 36, 36), and ShaderMaterials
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
          premultipliedAlpha: true,
        });
      } catch {
        availableRef.current = false;
        emitStatus(false);
        return;
      }

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setClearColor(0x000000, 0);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

      const canvas = renderer.domElement;
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.border = '0';
      canvas.style.outline = 'none';
      canvas.style.boxShadow = 'none';
      canvas.style.background = 'transparent';
      canvas.style.pointerEvents = 'none';
      canvas.setAttribute('aria-hidden', 'true');
      container.innerHTML = '';
      container.appendChild(canvas);

      rendererRef.current = renderer;
      availableRef.current = true;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(FOV_DEG, 1, 0.1, 40);
      cameraRef.current = camera;

      // Shared lightweight PlaneGeometry(width, height, 48, 48)
      const geometry = new THREE.PlaneGeometry(CARD_ASPECT, 1.0, WAVE_SEGMENTS, WAVE_SEGMENTS);
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

      const fallbackPixel = new Uint8Array([0, 0, 0, 0]);
      const emptyTex = new THREE.DataTexture(fallbackPixel, 1, 1);
      emptyTex.needsUpdate = true;

      const currentItems = itemsRef.current;
      const materials: THREE.ShaderMaterial[] = [];
      const meshes: THREE.Mesh[] = [];

      for (let i = 0; i < currentItems.length; i += 1) {
        const mat = new THREE.ShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: FLAG_VERTEX_SHADER,
          fragmentShader: FLAG_FRAGMENT_SHADER,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          uniforms: {
            uTexture: { value: emptyTex },
            uTime: { value: 0 },
            uAmplitude: { value: REST_AMPLITUDE },
            uVelocity: { value: 0 },
            uWaveActive: { value: i === 0 ? 1 : 0 },
            uOpacity: { value: i === 0 ? 1 : 0.45 },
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
      readyFlagsRef.current = currentItems.map(() => false);

      let disposed = false;
      let contextLost = false;

      const handleContextLost = (event: Event) => {
        event.preventDefault();
        contextLost = true;
        availableRef.current = false;
        emitStatus(false);
      };

      const handleContextRestored = () => {
        contextLost = false;
        availableRef.current = true;
        emitStatus(true);
      };

      canvas.addEventListener('webglcontextlost', handleContextLost);
      canvas.addEventListener('webglcontextrestored', handleContextRestored);

      const syncSize = () => {
        if (disposed || !container) return;
        const rect = container.getBoundingClientRect();
        const stageW = Math.max(1, Math.round(rect.width || window.innerWidth));
        const stageH = Math.max(1, Math.round(rect.height || dimsRef.current.stageHeightPx));
        const cardH = Math.max(1, dimsRef.current.panelWidthPx / CARD_ASPECT);

        renderer.setSize(stageW, stageH, false);
        camera.aspect = stageW / stageH;

        // Exact 1:1 pixel-to-world projection; canvas height/width padding supplies >=6% internal margin
        const visibleWorldH = (stageH / cardH) * CAMERA_MARGIN_SCALE;
        camera.position.set(0, 0, visibleWorldH / (2 * HALF_TAN));
        camera.lookAt(0, 0, 0);
        camera.updateProjectionMatrix();
      };

      syncSizeFnRef.current = syncSize;
      syncSize();

      const resizeObserver =
        typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
      resizeObserver?.observe(container);

      // Load certificate image textures (engineering plate is rendered by the theme effect)
      const loader = new THREE.TextureLoader();
      currentItems.forEach((item, idx) => {
        if (item.plateKind !== 'certificate' || !item.imageSrc) return;
        loader.load(
          item.imageSrc,
          (tex) => {
            if (disposed) {
              tex.dispose();
              return;
            }
            tex.colorSpace = THREE.SRGBColorSpace;
            tex.wrapS = THREE.ClampToEdgeWrapping;
            tex.wrapT = THREE.ClampToEdgeWrapping;
            tex.minFilter = THREE.LinearMipmapLinearFilter;
            tex.magFilter = THREE.LinearFilter;
            tex.anisotropy = maxAnisotropy;
            tex.needsUpdate = true;

            const prev = texturesRef.current[idx];
            if (prev && prev !== emptyTex) prev.dispose();
            texturesRef.current[idx] = tex;

            const mat = materialsRef.current[idx];
            if (mat) {
              mat.uniforms.uTexture.value = tex;
            }
            readyFlagsRef.current[idx] = true;
            emitStatus(availableRef.current);
          },
          undefined,
          () => {
            readyFlagsRef.current[idx] = false;
            emitStatus(availableRef.current);
          }
        );
      });

      if (!isSoftwareGl) {
        try {
          renderer.compile(scene, camera);
        } catch {
          // Safe to proceed even if pre-compile is unsupported
        }
      }

      // Animation loop with exact software-WebGL pacing (afterDraw fenceSync)
      let frameId = 0;
      let timeoutId = 0;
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

      const tick = (now: number) => {
        if (disposed) return;

        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const isHidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';

        if (!contextLost && visibleRef.current && !isHidden) {
          elapsedTime += dt;

          // Frame-rate-independent 0.06 exponential damping coupling uVelocity -> uAmplitude (0.007 .. 0.026)
          const m = motionRef.current;
          const keep = Math.pow(1 - VELOCITY_DAMPING, dt * 60);
          const blend = 1 - keep;

          if (now - m.lastDragSignalMs > 50) {
            m.targetVelocity *= keep;
          }
          m.velocity = m.targetVelocity + (m.velocity - m.targetVelocity) * keep;
          if (Math.abs(m.velocity) < 0.0005 && Math.abs(m.targetVelocity) < 0.0005) {
            m.velocity = 0;
          }

          const velNorm = Math.min(1, Math.abs(m.velocity));
          const targetAmp = REST_AMPLITUDE + velNorm * (MAX_AMPLITUDE - REST_AMPLITUDE);
          m.amplitude += (targetAmp - m.amplitude) * blend;

          if (Math.abs(velNorm - lastReportedVel) > 0.002 || (velNorm === 0 && lastReportedVel !== 0)) {
            lastReportedVel = velNorm;
            onVelocityRef.current?.(velNorm);
          }

          const cardH = Math.max(1, dimsRef.current.panelWidthPx / CARD_ASPECT);
          const pxToWorld = CAMERA_MARGIN_SCALE / cardH;
          const poses = posesRef.current;

          for (let i = 0; i < meshes.length; i += 1) {
            const mesh = meshes[i];
            const mat = materials[i];
            const pose = poses[i];
            const hasTex = readyFlagsRef.current[i];

            if (!pose || !hasTex || pose.opacity <= 0.01) {
              mesh.visible = false;
              continue;
            }

            mesh.visible = true;
            mesh.position.set(pose.xPx * pxToWorld, 0, pose.zIndex * 0.0005);
            mesh.scale.set(pose.scale, pose.scale, 1);
            mesh.renderOrder = pose.zIndex;

            // Active center card receives calm breathing curve & soft matte-satin sheen;
            // side preview cards stay flat and poised.
            const absD = Math.abs(pose.circularOffset);
            const waveFocus = Math.exp(-absD * absD * 4.6);

            mat.uniforms.uTime.value = elapsedTime;
            mat.uniforms.uAmplitude.value = m.amplitude;
            mat.uniforms.uVelocity.value = m.velocity;
            mat.uniforms.uWaveActive.value = waveFocus;
            mat.uniforms.uOpacity.value = pose.opacity;
          }

          renderer.render(scene, camera);
        }

        if (isSoftwareGl) {
          afterDraw(() => {
            if (!disposed) tick(performance.now());
          });
        } else {
          frameId = window.requestAnimationFrame(tick);
        }
      };

      frameId = window.requestAnimationFrame(tick);

      return () => {
        disposed = true;
        window.cancelAnimationFrame(frameId);
        window.clearTimeout(timeoutId);
        resizeObserver?.disconnect();
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);

        texturesRef.current.forEach((tex) => {
          if (tex && tex !== emptyTex) tex.dispose();
        });
        texturesRef.current = itemsRef.current.map(() => null);
        emptyTex.dispose();

        materials.forEach((mat) => mat.dispose());
        geometry.dispose();
        renderer.dispose();
        rendererRef.current = null;
        cameraRef.current = null;
        materialsRef.current = [];
        meshesRef.current = [];
        syncSizeFnRef.current = null;
      };
    }, []);

    // Keep camera & viewport matched when card width or stage height changes
    useEffect(() => {
      syncSizeFnRef.current?.();
    }, [panelWidthPx, stageHeightPx]);

    // Render/update the Engineering editorial plate CanvasTexture whenever theme changes
    useEffect(() => {
      const engIdx = itemsRef.current.findIndex(
        (item) => item.plateKind === 'editorial-engineering'
      );
      if (engIdx < 0) return;

      let cancelled = false;

      void renderEngineeringEditorialCanvas(theme, 1414, 1000).then((engCanvas) => {
        if (cancelled) return;
        const renderer = rendererRef.current;
        const mat = materialsRef.current[engIdx];
        if (!renderer || !mat) return;

        const tex = new THREE.CanvasTexture(engCanvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.ClampToEdgeWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
        tex.needsUpdate = true;

        const prev = texturesRef.current[engIdx];
        if (prev) prev.dispose();
        texturesRef.current[engIdx] = tex;
        mat.uniforms.uTexture.value = tex;

        readyFlagsRef.current[engIdx] = true;
        emitStatus(availableRef.current);
      });

      return () => {
        cancelled = true;
      };
    }, [theme]);

    return (
      <div
        ref={mountRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 top-1/2 z-[105] -translate-y-1/2 border-0 bg-transparent shadow-none outline-none"
        style={{ height: `${stageHeightPx}px` }}
      />
    );
  }
);
