import * as THREE from 'three';
import type { SculptureKey } from '../../data/philosophy';
import {
  buildRibbonSculpture,
  HERO_OBSIDIAN_MATERIAL_CONFIG,
  type PrincipleSculptureKey,
} from './RibbonSculptureFactory';

export interface IridescentUniforms {
  [uniform: string]: THREE.IUniform<unknown>;
  uTime: THREE.IUniform<number>;
  uMotion: THREE.IUniform<number>;
  uDeform: THREE.IUniform<number>;
  uDeformFreq: THREE.IUniform<number>;
  uPhase: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uAlphaScale: THREE.IUniform<number>;
  uTranslucency: THREE.IUniform<number>;
  uIridescence: THREE.IUniform<number>;
  uMetallic: THREE.IUniform<number>;
  uPointer: THREE.IUniform<THREE.Vector2>;
  uDeepColor: THREE.IUniform<THREE.Color>;
  uVioletColor: THREE.IUniform<THREE.Color>;
  uMagentaColor: THREE.IUniform<THREE.Color>;
  uLavenderColor: THREE.IUniform<THREE.Color>;
  uPinkAccent: THREE.IUniform<THREE.Color>;
}

/**
 * Shared vertex shader with smooth organic harmonic displacement and
 * analytic finite-difference normal recomputation so highlights genuinely
 * ripple across fluid curves without faceted artifacts.
 */
const VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uDeform;
  uniform float uDeformFreq;
  uniform float uPhase;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying float vWave;

  float dispField(vec3 p, float t) {
    float f = uDeformFreq;
    float a = sin(p.x * f + t * 0.85) * cos(p.y * (f * 0.86) - t * 0.62);
    float b = sin(p.z * (f * 1.12) + t * 0.54) * cos(p.x * (f * 0.74) + t * 0.41);
    float c = cos((p.y + p.z) * (f * 0.92) - t * 0.48);
    return a * 0.48 + b * 0.34 + c * 0.18;
  }

  void main() {
    float t = uTime * 0.46 * uMotion + uPhase;
    vec3 p = position;
    vec3 n = normalize(normal);

    float wave = dispField(p, t);
    vWave = wave;

    if (uDeform > 0.0008) {
      float eps = 0.05;
      float d0 = wave * uDeform;
      float dx = dispField(p + vec3(eps, 0.0, 0.0), t) * uDeform;
      float dy = dispField(p + vec3(0.0, eps, 0.0), t) * uDeform;
      float dz = dispField(p + vec3(0.0, 0.0, eps), t) * uDeform;
      vec3 grad = vec3(dx - d0, dy - d0, dz - d0) / eps;
      // Tangent-plane projection keeps the perturbed normal physically faithful
      vec3 tangGrad = grad - n * dot(grad, n);
      n = normalize(n - tangGrad * 0.85);
      p += normalize(normal) * d0;
    }

    vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * n);
    vWorldNormal = normalize(mat3(modelMatrix) * n);
    vLocalPos = p;
    gl_Position = projectionMatrix * mvPos;
  }
`;

/**
 * Premium Organic Iridescent Fragment Shader:
 * - Thin-film optical interference shifting across Deep Violet, Electric Purple,
 *   Soft Magenta, Lavender, and selective Warm Pink crests.
 * - Procedural dark-studio softbox reflection strips (zero visible environment box,
 *   keeps surrounding OLED #000000 strictly pure black).
 * - Dual clearcoat specular lobes + selective subsurface translucent glow +
 *   crisp dual Fresnel silhouette rim separation.
 */
const FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uPhase;
  uniform float uOpacity;
  uniform float uAlphaScale;
  uniform float uTranslucency;
  uniform float uIridescence;
  uniform float uMetallic;
  uniform vec2 uPointer;
  uniform vec3 uDeepColor;
  uniform vec3 uVioletColor;
  uniform vec3 uMagentaColor;
  uniform vec3 uLavenderColor;
  uniform vec3 uPinkAccent;

  varying vec3 vNormalView;
  varying vec3 vViewPos;
  varying vec3 vLocalPos;
  varying vec3 vWorldNormal;
  varying float vWave;

  // Domain-warped harmonic flow for liquid glass / silk-oil iridescence
  float fluidWarp(vec3 p, float t) {
    vec3 q = p + vec3(
      sin(p.y * 1.9 + t * 0.34),
      cos(p.z * 2.1 - t * 0.28),
      sin(p.x * 1.7 + t * 0.31)
    ) * 0.42;
    float a = sin(q.x * 2.1 + t * 0.4 + cos(q.y * 1.8 - t * 0.3) * 1.15);
    float b = cos(q.z * 2.3 - t * 0.36 + sin(q.x * 1.6 + t * 0.25) * 1.05);
    return (a + b) * 0.25 + 0.5;
  }

  // Thin-film cosine spectral shift biased strictly to our OLED violet-magenta-lavender-pink palette
  vec3 thinFilmPalette(float phase) {
    float p = clamp(phase, 0.0, 1.0);
    vec3 c = mix(uDeepColor, uVioletColor, smoothstep(0.04, 0.36, p));
    c = mix(c, uMagentaColor, smoothstep(0.30, 0.64, p));
    c = mix(c, uLavenderColor, smoothstep(0.56, 0.84, p));
    c = mix(c, uPinkAccent, smoothstep(0.76, 0.98, p) * 0.72);
    return c;
  }

  // Procedural dark-studio softbox reflections along reflection vector R (pure black negative fill between strips)
  vec3 studioReflection(vec3 R, float t) {
    // Primary sweeping curved key softbox (upper-right lavender-white)
    vec3 keyDir = normalize(vec3(0.55 + uPointer.x * 0.28, 0.68 - uPointer.y * 0.2, 0.48));
    float keyBand = smoothstep(0.68, 0.94, dot(R, keyDir));
    float keyCore = smoothstep(0.90, 0.992, dot(R, keyDir));

    // Secondary magenta horizon reflection strip (left-mid side, glides gently with time)
    float drift = sin(t * 0.28) * 0.12;
    vec3 sideDir = normalize(vec3(-0.78, -0.08 + drift, 0.52));
    float sideBand = smoothstep(0.60, 0.92, dot(R, sideDir));

    // Sculptural crescent overhead strip for glossy liquid curvature cue
    float arcStripe = smoothstep(0.74, 0.95, 1.0 - abs(R.y * 0.85 - R.x * 0.35 - 0.38 + drift * 0.5));
    float arcMask = smoothstep(-0.15, 0.55, R.z);

    // Subtle warm rose lower-right bounce strip
    vec3 bounceDir = normalize(vec3(0.68, -0.62, 0.38));
    float bounceBand = smoothstep(0.70, 0.96, dot(R, bounceDir));

    // Crisp dark obsidian valleys preserve high-end glossy contrast
    vec3 refl = uDeepColor * 0.22;
    refl += uLavenderColor * keyBand * 0.78;
    refl += vec3(0.97, 0.94, 1.0) * keyCore * 0.85;
    refl += uMagentaColor * sideBand * 0.62;
    refl += mix(uLavenderColor, uPinkAccent, 0.4) * (arcStripe * arcMask) * 0.36;
    refl += uPinkAccent * bounceBand * 0.38;
    return refl;
  }

  void main() {
    float t = uTime * 0.42 * uMotion + uPhase;
    vec3 N = normalize(vNormalView);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(vViewPos);
    vec3 R = reflect(-V, N);

    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnelBroad = pow(1.0 - ndv, 2.15);
    float fresnelSharp = pow(1.0 - ndv, 4.6);

    // Consistent studio lighting rig for all 10 sculptures
    vec3 Lkey  = normalize(vec3(0.62 + uPointer.x * 0.36, 0.76 - uPointer.y * 0.26, 0.78));
    vec3 Lside = normalize(vec3(-0.84, -0.22, 0.48));
    vec3 Lrim  = normalize(vec3(-0.25, 0.55, -0.78));
    vec3 Lsub  = normalize(vec3(0.28, -0.78, -0.52));

    float diffKey  = max(dot(N, Lkey), 0.0);
    float diffSide = max(dot(N, Lside), 0.0);
    float diffRim  = max(dot(N, Lrim), 0.0);

    // Wrap diffuse slightly for smooth organic sculpting without harsh flat cutoffs
    float wrapKey = clamp((dot(N, Lkey) + 0.35) / 1.35, 0.0, 1.0);

    // Iridescent thin-film phase from viewing angle, liquid flow, subtle wave, and surface orientation
    float flow = fluidWarp(vLocalPos * 1.15 + vWorldNormal * 0.28, t);
    float micro = fluidWarp(vLocalPos * 2.4 - vec3(t * 0.14), -t * 0.32);
    float shift = (1.0 - ndv) * (0.62 * uIridescence)
                + flow * 0.42
                + micro * 0.12
                + (vWave * 0.5 + 0.5) * 0.14
                + (N.y * 0.5 + 0.5) * 0.08;

    // Periodic sheen variation for authentic multi-band soap-film / anodized titanium richness
    float film = fract(shift * 0.85);
    float iridescenceBand = 0.5 + 0.5 * sin((shift * 6.28318) - 1.15);
    vec3 baseCol = mix(
      thinFilmPalette(clamp(film * 0.9 + 0.05, 0.0, 1.0)),
      thinFilmPalette(iridescenceBand),
      0.42
    );

    // Darken deep facing crevices so object reads like dimensional glass/obsidian, never a flat neon ball
    float ambient = 0.18;
    vec3 litBase = baseCol * (ambient + wrapKey * 0.58 + diffSide * 0.28 + diffRim * 0.16);

    // Add violet key light tint & magenta side fill reflection
    litBase += uVioletColor * diffKey * 0.16;
    litBase += uMagentaColor * diffSide * 0.18;

    // Virtual studio softbox reflections modulated by Fresnel + metallic factor
    vec3 envRefl = studioReflection(R, t);
    float reflStrength = mix(0.24, 0.92, fresnelBroad) * (0.65 + uMetallic * 0.55);
    vec3 col = mix(litBase, litBase * 0.58 + envRefl, reflStrength * 0.72);
    col += envRefl * (0.28 + uMetallic * 0.22);

    // Dual clearcoat specular highlights (silky liquid glass glint + soft satin metallic sheen)
    vec3 Hkey  = normalize(Lkey + V);
    vec3 Hside = normalize(Lside + V);
    float specSharp = pow(max(dot(N, Hkey), 0.0), 68.0);
    float specBroad = pow(max(dot(N, Hkey), 0.0), 18.0);
    float specSide  = pow(max(dot(N, Hside), 0.0), 32.0);

    col += mix(uLavenderColor, vec3(0.98, 0.95, 1.0), 0.72) * specSharp * 0.88;
    col += mix(uLavenderColor, uPinkAccent, 0.35) * specBroad * 0.34;
    col += uMagentaColor * specSide * 0.44;

    // Selective subsurface translucent backlight along thinner edges
    float sss = pow(clamp(dot(V, -Lkey + N * 0.48), 0.0, 1.0), 2.8)
              + pow(clamp(dot(V, -Lsub + N * 0.35), 0.0, 1.0), 3.2) * 0.65;
    col += mix(uMagentaColor, uPinkAccent, 0.45) * sss * (0.34 * uTranslucency);

    // Crisp dual Fresnel rim light for unmistakable OLED silhouette separation
    col += uLavenderColor * fresnelBroad * 0.58;
    col += mix(uLavenderColor, uPinkAccent, 0.38) * fresnelSharp * 0.52;

    // Soft tone compression to keep speculars luminous without clipping into flat white blobs
    col = col / (1.0 + col * 0.32);

    // Subtle boost of rich dark-to-light contrast
    col = pow(max(col, vec3(0.0)), vec3(0.96));

    float finalAlpha = clamp(uOpacity * uAlphaScale, 0.0, 1.0);
    gl_FragColor = vec4(col, finalAlpha);
  }
`;

export interface BuiltPrincipleObject {
  key: SculptureKey;
  group: THREE.Group;
  /** Primary shader material (kept for backwards compatibility) */
  material: THREE.ShaderMaterial | THREE.MeshPhysicalMaterial;
  /** All shader materials belonging to this sculpture so uniforms stay perfectly synced */
  shaderMaterials: THREE.ShaderMaterial[];
  /** Physical PBR materials (used by redesigned master sculpture system) */
  physicalMaterials: THREE.MeshPhysicalMaterial[];
  /** Uniform handles injected via onBeforeCompile on physical materials */
  physicalUniforms: {
    uTime: THREE.IUniform<number>;
    uMotion: THREE.IUniform<number>;
    uPointer: THREE.IUniform<THREE.Vector2>;
    uOpacity: THREE.IUniform<number>;
  }[];
  /** Procedural textures owned by this sculpture for clean disposal */
  textures: THREE.Texture[];
  /** Non-shader materials (if any) */
  extraMaterials: THREE.Material[];
  geometries: THREE.BufferGeometry[];
  baseRot: { x: number; y: number; z: number };
  spinRate: { x: number; y: number; z: number };
  floatAmp: number;
  /** Optional mobile viewport width target (e.g. 0.82 = 82% of smartphone width) */
  mobileWidthFraction?: number;
  /** Optional width-to-height sculptural aspect ratio for mobile framing clamp */
  mobileMaxAspect?: number;
  /** Optional visual span override for accurate framing calculation (screen-X width) */
  visualSpan?: number;
  /** Optional vertical silhouette span for aspect-accurate camera fitting (screen-Y height) */
  verticalSpan?: number;
  /** World-space Z depth after normalization for perspective headroom */
  depthSpan?: number;
  /** Restrained one-time optical perceived-size correction factor (0.94–1.08) */
  opticalScale?: number;
  /** Optional tablet visual-stage width target (e.g. 0.81 = 81% of stage width) */
  tabletWidthFraction?: number;
  /** Optional desktop visual-stage width target (e.g. 0.90 = 90% of stage column) */
  desktopWidthFraction?: number;
  /** Optional maximum pixel width cap on large/ultrawide desktop monitors */
  desktopMaxPx?: number;
  /** Optional desktop scale emphasis multiplier */
  desktopScaleBoost?: number;
  /** Keep group orientation strictly locked to baseRot (no float, wobble, or scroll tilt) */
  lockAxis?: boolean;
  /** Optional inner planet sphere pivot (Semesta) for smooth axial rotation with scroll */
  planetSpinNode?: THREE.Object3D;
  /** Optional inner pivot (e.g. Semesta planetary ring) that receives subtle scroll-driven tilt */
  scrollTiltNode?: THREE.Object3D;
  scrollTiltBase?: { x: number; y: number; z: number };
  subGroups?: { node: THREE.Object3D; rateX: number; rateY: number; rateZ: number }[];
}

/**
 * Generates the exact dark-studio PMREM reflection environment mirrored verbatim
 * from the Hero Obsidian Möbius Ribbon (ElectricObsidianSculpture.ts → createStudioMobiusEnv)
 * so all ten Principles (01–10) share 100% consistent electric-purple (#9333EA, #A855F7)
 * and crisp cool-silver reflections against pure OLED #000000.
 */
export function createDarkStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#0c051a');

  // Custom procedural studio lightformer rig tuned for deep royal electric-purple chrome:
  // silver-white strips reduced 30% so highlights gleam crisp without washing out purple,
  // paired with saturated #9333EA & #8B5CF6 studio banks.
  const panels: Array<{
    pos: [number, number, number];
    size: [number, number];
    color: string;
    intensity: number;
  }> = [
    // Overhead cool-silver light strip 1 (-30%)
    { pos: [-2.6, 7.6, 2.8], size: [12.5, 1.3], color: '#F8FAFC', intensity: 4.48 },
    // Overhead cool-silver light strip 2 (-30%)
    { pos: [2.6, 7.4, -1.8], size: [12.5, 1.2], color: '#F8FAFC', intensity: 4.2 },
    // Saturated electric-violet side panel left (#9333EA)
    { pos: [-7.4, 0.6, 1.6], size: [7.0, 12.2], color: '#9333EA', intensity: 7.8 },
    // Saturated electric-violet side panel right (#8B5CF6)
    { pos: [7.4, -0.4, 1.6], size: [7.0, 12.2], color: '#8B5CF6', intensity: 8.0 },
    // Crisp high-silver grazing strip for razor-sharp edge gleam (-30%)
    { pos: [3.4, 5.0, 4.8], size: [1.1, 8.6], color: '#F1F5F9', intensity: 4.06 },
    // Rear saturated electric-violet rim banks separating silhouettes from pure #000000
    { pos: [-5.2, 2.0, -5.0], size: [5.8, 11.4], color: '#9333EA', intensity: 7.2 },
    { pos: [5.2, -1.2, -5.0], size: [5.8, 11.4], color: '#8B5CF6', intensity: 7.0 },
    // Deep violet underside bounce preventing dead-black inner folds
    { pos: [0.0, -7.2, 2.8], size: [11.0, 5.0], color: '#6D28D9', intensity: 4.2 },
    // Broad Front-Top saturated electric-purple panel (#9333EA) with narrow silver accent (-30%)
    // so resting front faces glow rich royal purple rather than washed-out lavender-silver.
    { pos: [0.0, 2.4, 7.2], size: [11.6, 5.6], color: '#9333EA', intensity: 5.6 },
    { pos: [0.0, 2.9, 7.0], size: [9.4, 1.1], color: '#F8FAFC', intensity: 3.08 },
    { pos: [0.0, -0.4, 8.2], size: [9.6, 5.0], color: '#8B5CF6', intensity: 4.6 },
  ];

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    disposableGeos.push(g);
    disposableMats.push(m);
  }

  // Tighter blur (0.016) sharpens specular edge reflections across the obsidian-violet ribbons
  const envTex = pmrem.fromScene(envScene, 0.016).texture;

  disposableGeos.forEach((g) => g.dispose());
  disposableMats.forEach((m) => m.dispose());
  pmrem.dispose();

  return envTex;
}

interface LuxuryChromeOptions {
  baseColor?: string;
  metalness?: number;
  roughness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  ior?: number;
  envMapIntensity?: number;
  emissive?: string;
  emissiveIntensity?: number;
  side?: THREE.Side;
  depthWrite?: boolean;
  baseAlpha?: number;
  alwaysTransparent?: boolean;
  roughnessMap?: THREE.Texture;
}

/**
 * Shared Luxury Metallic Purple Chrome PBR material factory for Principles 01–10.
 * Mirrors the hero Obsidian Möbius Ribbon finish: deep obsidian metal base,
 * high metalness, razor-sharp clearcoat highlights, and rich electric-purple /
 * silver-chrome studio reflections via the dedicated dark-studio PMREM env map.
 */
function createLuxuryPurpleChromeMaterial(
  opts: LuxuryChromeOptions = {}
): THREE.MeshPhysicalMaterial {
  const baseAlpha = opts.baseAlpha ?? 1;
  const alwaysTransparent = opts.alwaysTransparent ?? false;
  const baseEmissiveIntensity = opts.emissiveIntensity ?? 0;

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(opts.baseColor ?? '#25093e'),
    metalness: opts.metalness ?? 0.9,
    roughness: opts.roughness ?? 0.15,
    roughnessMap: opts.roughnessMap ?? null,
    transmission: 0,
    clearcoat: opts.clearcoat ?? 1.0,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.055,
    reflectivity: 1.0,
    ior: opts.ior ?? 1.72,
    flatShading: false,
    envMapIntensity: opts.envMapIntensity ?? 2.02,
    emissive: new THREE.Color(opts.emissive ?? '#160426'),
    emissiveIntensity: baseEmissiveIntensity,
    transparent: alwaysTransparent,
    opacity: baseAlpha,
    depthWrite: opts.depthWrite ?? true,
    wireframe: false,
    side: opts.side ?? THREE.FrontSide,
  });

  mat.userData.baseAlpha = baseAlpha;
  mat.userData.alwaysTransparent = alwaysTransparent;
  mat.userData.baseEmissiveIntensity = baseEmissiveIntensity;
  return mat;
}

/**
 * Seamless periodic linear roughness map for Semesta's rotating lenticular disk.
 * Subtle smooth azimuthal modulation lets crisp electric-purple & silver-chrome
 * specular bands glide continuously as the disk orbits without stripes or noise.
 */
function createDiskOrbitalRoughnessTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 16;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(width, height);
    const d = img.data;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const theta = (x / width) * Math.PI * 2;
        // Two smooth broad sheen waves around circumference (0.48..0.98 * material.roughness)
        const lobe = 0.5 + 0.5 * Math.cos(theta * 2 + 0.4);
        const fine = 0.5 + 0.5 * Math.sin(theta - 0.8);
        const factor = 0.52 + lobe * 0.28 + fine * 0.16;
        const val = Math.round(Math.max(105, Math.min(250, factor * 255)));
        const idx = (y * width + x) * 4;
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Virtual Reflection Studio baked via PMREMGenerator specifically for "01 Semesta".
 * Tuned for restrained editorial obsidian metal: deep #090212 / #1E0536 shadow void,
 * muted dark royal-purple (#581C87) curve accents, and thin razor-sharp cool-silver
 * (#CBD5E1) rim strips — zero neon saturation or oily smear.
 */
function createSemestaLiquidChromeEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#090212');

  const panels: Array<{
    pos: [number, number, number];
    size: [number, number];
    color: string;
    intensity: number;
  }> = [
    // Thin crisp upper-left cool-silver rim ribbon carving sharp bevel edges
    { pos: [-4.6, 5.8, 4.8], size: [1.05, 9.6], color: '#CBD5E1', intensity: 5.4 },
    // Narrow elevated cool-silver crown hairline across top arch
    { pos: [0.2, 7.6, 3.2], size: [7.6, 0.72], color: '#CBD5E1', intensity: 5.2 },
    // Razor-thin high silver edge accent tracing the right twist
    { pos: [3.2, 4.8, 5.2], size: [0.68, 9.2], color: '#CBD5E1', intensity: 6.0 },
    // Subtle dark-obsidian side fill preserving rich #1E0536 metallic depth
    { pos: [-6.8, 0.4, 2.2], size: [6.4, 9.0], color: '#1E0536', intensity: 2.8 },
    // Restrained left dark royal-purple curve accent (#581C87)
    { pos: [-7.2, 1.4, -1.2], size: [5.0, 9.5], color: '#581C87', intensity: 3.1 },
    // Restrained right dark royal-purple curve accent (#581C87)
    { pos: [7.2, -0.8, 1.0], size: [5.2, 9.6], color: '#581C87', intensity: 2.9 },
    // Behind-left sculpted royal-purple silhouette rim bank
    { pos: [-5.2, 2.2, -5.2], size: [4.2, 10.4], color: '#581C87', intensity: 3.8 },
    // Behind-right deep obsidian-violet silhouette rim bank
    { pos: [5.2, -1.4, -5.2], size: [4.0, 10.0], color: '#3B0764', intensity: 3.4 },
    // Subtle cool-silver lower-right counter-edge glint (thin, clean)
    { pos: [4.2, -5.2, -3.4], size: [0.65, 6.8], color: '#CBD5E1', intensity: 3.6 },
    // Deep shadow underside bounce anchoring dark curves cleanly into #090212
    { pos: [0.0, -7.2, 1.8], size: [9.0, 4.4], color: '#1E0536', intensity: 1.9 },
    // Very faint front obsidian fill keeping flat ribbon planes subtly readable
    { pos: [-0.4, 0.2, 8.6], size: [5.2, 5.2], color: '#1E0536', intensity: 1.25 },
  ];

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    geos.push(g);
    mats.push(m);
  }

  // Tight PMREM blur (0.02) preserves sharp hairline silver rim reflections without oily bleed
  const envTex = pmrem.fromScene(envScene, 0.02).texture;

  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
  pmrem.dispose();

  return envTex;
}

/**
 * Generates a subtle seamless procedural micro-roughness texture (linear space)
 * so glossy obsidian crests smoothly transition into satin sculpted valleys.
 */
function createOrganicRoughnessTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        const flow =
          Math.sin(u * 2 + Math.cos(v * 3) * 0.8) * 0.35 +
          Math.cos(v * 4 - Math.sin(u * 3) * 0.7) * 0.25 +
          Math.sin((u + v) * 5) * 0.12;
        // Subtle roughness band (values around 0.25..0.68 of material.roughness)
        const val = Math.round(Math.max(42, Math.min(205, 118 + flow * 68)));
        const idx = (y * size + x) * 4;
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Master Object 01 — Semesta: "SOLID FACETED POLYHEDRON"
 * Strictly ONE closed, watertight, completely solid, opaque beveled icosahedron
 * sculpture floating directly on pure OLED #000000.
 * Zero hollow interiors, zero wireframes, zero transparency, zero glass shells,
 * zero extra ornaments, zero vertex deformation during animation.
 *
 * Geometry construction:
 * - Regular icosahedron (12 vertices, 30 edges, 20 flat equilateral faces)
 * - Exact coplanar face inset (`insetRatio = 0.042`) produces 20 razor-flat main
 *   triangular facets, 30 machined flat edge bevel quads, and 12 pentagonal corner
 *   chamfer caps — mathematically closed manifold (`V=60, E=120, F=62, V-E+F=2`)
 *   with verified outward normals on every single triangle.
 *
 * Material:
 * - Opaque iridescent metallic `MeshPhysicalMaterial`
 *   (`transparent: false, opacity: 1, wireframe: false, transmission: 0, depthWrite: true`)
 * - Dominant Electric Purple (#7027E8), Deep Violet shadows (#3510A8),
 *   Magenta (#C13CEB), Amber Orange (#FF873B), Pearl White (#FFF8FF) via PBR studio reflections.
 */
function createSolidBeveledIcosahedronGeometry(
  radius = 1.0,
  insetRatio = 0.042
): THREE.BufferGeometry {
  const phi = (1 + Math.sqrt(5)) / 2;

  // 12 canonical icosahedron vertices normalized to unit sphere * radius
  const rawVerts: [number, number, number][] = [
    [-1, phi, 0],
    [1, phi, 0],
    [-1, -phi, 0],
    [1, -phi, 0],
    [0, -1, phi],
    [0, 1, phi],
    [0, -1, -phi],
    [0, 1, -phi],
    [phi, 0, -1],
    [phi, 0, 1],
    [-phi, 0, -1],
    [-phi, 0, 1],
  ];
  const verts = rawVerts.map(([x, y, z]) => new THREE.Vector3(x, y, z).normalize().multiplyScalar(radius));

  // 20 canonical icosahedron triangular faces (CCW outward winding)
  const rawFaces: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];

  // Ensure every base face has strictly outward normal
  const triA = new THREE.Vector3();
  const triB = new THREE.Vector3();
  const triC = new THREE.Vector3();
  const edge1 = new THREE.Vector3();
  const edge2 = new THREE.Vector3();
  const nTmp = new THREE.Vector3();
  const centerTmp = new THREE.Vector3();

  const faces: [number, number, number][] = rawFaces.map(([i0, i1, i2]) => {
    triA.copy(verts[i0]);
    triB.copy(verts[i1]);
    triC.copy(verts[i2]);
    edge1.subVectors(triB, triA);
    edge2.subVectors(triC, triA);
    nTmp.crossVectors(edge1, edge2);
    centerTmp.copy(triA).add(triB).add(triC).multiplyScalar(1 / 3);
    if (nTmp.dot(centerTmp) < 0) return [i0, i2, i1];
    return [i0, i1, i2];
  });

  // Compute coplanar inset corner vertices for each face -> exact flat faces + watertight bevels
  const scale = 1 - insetRatio;
  const faceCorners: THREE.Vector3[][] = [];
  const edgeMap = new Map<string, { f: number; u: number; v: number; qu: THREE.Vector3; qv: THREE.Vector3 }[]>();
  const vertAdj: THREE.Vector3[][] = verts.map(() => []);

  const edgeKey = (a: number, b: number) => (a < b ? `${a}_${b}` : `${b}_${a}`);

  for (let f = 0; f < faces.length; f++) {
    const [i0, i1, i2] = faces[f];
    const v0 = verts[i0];
    const v1 = verts[i1];
    const v2 = verts[i2];
    const centroid = new THREE.Vector3().add(v0).add(v1).add(v2).multiplyScalar(1 / 3);

    const q0 = centroid.clone().addScaledVector(v0.clone().sub(centroid), scale);
    const q1 = centroid.clone().addScaledVector(v1.clone().sub(centroid), scale);
    const q2 = centroid.clone().addScaledVector(v2.clone().sub(centroid), scale);

    faceCorners.push([q0, q1, q2]);
    vertAdj[i0].push(q0);
    vertAdj[i1].push(q1);
    vertAdj[i2].push(q2);

    const pairs: [number, number, THREE.Vector3, THREE.Vector3][] = [
      [i0, i1, q0, q1],
      [i1, i2, q1, q2],
      [i2, i0, q2, q0],
    ];
    for (const [u, v, qu, qv] of pairs) {
      const k = edgeKey(u, v);
      let list = edgeMap.get(k);
      if (!list) {
        list = [];
        edgeMap.set(k, list);
      }
      list.push({ f, u, v, qu, qv });
    }
  }

  // Precompute flat outward normals of all 20 main faces so edge bevels smoothly interpolate
  // between adjacent planes while every main triangular face stays razor-flat & crisp!
  const faceNormals: THREE.Vector3[] = faceCorners.map(([q0, q1, q2]) => {
    edge1.subVectors(q1, q0);
    edge2.subVectors(q2, q0);
    const fn = new THREE.Vector3().crossVectors(edge1, edge2).normalize();
    centerTmp.copy(q0).add(q1).add(q2).multiplyScalar(1 / 3);
    if (fn.dot(centerTmp) < 0) fn.negate();
    return fn;
  });

  // Push outward-verified triangles with custom normals
  const positions: number[] = [];
  const normals: number[] = [];
  const pushTriWithNormals = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    n0: THREE.Vector3,
    n1: THREE.Vector3,
    n2: THREE.Vector3
  ) => {
    edge1.subVectors(p1, p0);
    edge2.subVectors(p2, p0);
    nTmp.crossVectors(edge1, edge2).normalize();
    centerTmp.copy(p0).add(p1).add(p2).multiplyScalar(1 / 3);

    if (nTmp.dot(centerTmp) < 0) {
      positions.push(p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p1.x, p1.y, p1.z);
      normals.push(n0.x, n0.y, n0.z, n2.x, n2.y, n2.z, n1.x, n1.y, n1.z);
    } else {
      positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
      normals.push(n0.x, n0.y, n0.z, n1.x, n1.y, n1.z, n2.x, n2.y, n2.z);
    }
  };

  // 1. All 20 large flat equilateral main triangular faces (subtle 8% center-normal polish
  //    gives velvety metallic softbox gradients across each face while staying unmistakably planar!)
  for (let f = 0; f < faceCorners.length; f++) {
    const [q0, q1, q2] = faceCorners[f];
    const fn = faceNormals[f];
    const n0 = fn.clone().lerp(q0.clone().normalize(), 0.14).normalize();
    const n1 = fn.clone().lerp(q1.clone().normalize(), 0.14).normalize();
    const n2 = fn.clone().lerp(q2.clone().normalize(), 0.14).normalize();
    pushTriWithNormals(q0, q1, q2, n0, n1, n2);
  }

  // 2. All 30 machined bevel quads with smooth cross-edge normals catching razor pearl-white glints!
  edgeMap.forEach((sides) => {
    if (sides.length !== 2) return;
    const s1 = sides[0];
    const s2 = sides[1];
    const s2MatchU = s2.u === s1.u ? s2.qu : s2.qv;
    const s2MatchV = s2.v === s1.v ? s2.qv : s2.qu;

    const fn1 = faceNormals[s1.f];
    const fn2 = faceNormals[s2.f];
    const edgeMidN = fn1.clone().add(fn2).normalize();
    // Smoothly round the machined chamfer from face 1 normal across to face 2 normal
    const n1u = fn1.clone().lerp(edgeMidN, 0.58).normalize();
    const n1v = fn1.clone().lerp(edgeMidN, 0.58).normalize();
    const n2u = fn2.clone().lerp(edgeMidN, 0.58).normalize();
    const n2v = fn2.clone().lerp(edgeMidN, 0.58).normalize();

    pushTriWithNormals(s1.qv, s1.qu, s2MatchU, n1v, n1u, n2u);
    pushTriWithNormals(s1.qv, s2MatchU, s2MatchV, n1v, n2u, n2v);
  });

  // 3. All 12 closed pentagonal corner chamfer caps with smooth radial cap normals
  const upRef = new THREE.Vector3();
  const tangU = new THREE.Vector3();
  const tangV = new THREE.Vector3();
  for (let vi = 0; vi < verts.length; vi++) {
    const ring = vertAdj[vi];
    if (ring.length < 3) continue;
    const capCenter = new THREE.Vector3();
    for (const p of ring) capCenter.add(p);
    capCenter.multiplyScalar(1 / ring.length);

    const outN = capCenter.clone().normalize();
    upRef.set(Math.abs(outN.y) < 0.9 ? 0 : 1, Math.abs(outN.y) < 0.9 ? 1 : 0, 0);
    tangU.crossVectors(upRef, outN).normalize();
    tangV.crossVectors(outN, tangU).normalize();

    const ordered = ring
      .map((p) => {
        const d = p.clone().sub(capCenter);
        return { p, angle: Math.atan2(d.dot(tangV), d.dot(tangU)) };
      })
      .sort((a, b) => a.angle - b.angle);

    for (let k = 0; k < ordered.length; k++) {
      const pA = ordered[k].p;
      const pB = ordered[(k + 1) % ordered.length].p;
      const nA = pA.clone().normalize().lerp(outN, 0.55).normalize();
      const nB = pB.clone().normalize().lerp(outN, 0.55).normalize();
      pushTriWithNormals(capCenter, pA, pB, outN, nA, nB);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Creates a sleek, closed, solid 3D annular accretion disk with a tapered lenticular
 * cross-section lying in the local XY plane (spin axis = local +Z).
 * Replaces rigid TorusGeometry with a sculpted wide black-hole disk silhouette:
 * gently rounded inner shoulder near the event horizon tapering to a refined outer rim.
 */
function createAccretionDiskGeometry(
  innerR: number,
  outerR: number,
  radialSteps = 32,
  tubularSegments = 160
): THREE.LatheGeometry {
  const profile: THREE.Vector2[] = [];
  const halfThickAt = (u: number): number => {
    // u in [0, 1]: 0 at inner edge, 1 at outer tip.
    // Architectural solid chrome planetary ring with a rounded inner bevel shoulder,
    // sleek solid lenticular body, and thin sculpted outer chamfered bevel fillet
    // engineered to catch a refined purple-silver (#E9D5FF / #9333EA) rim light on #000000.
    if (u <= 0.0001 || u >= 0.9999) return 0.0;
    const innerBevel = Math.pow(Math.sin(Math.min(u / 0.14, 1.0) * Math.PI * 0.5), 0.72);
    const bodyTaper = 0.044 + 0.056 * Math.pow(Math.max(1.0 - u, 0.0), 1.08);
    // Subtle outer bevel fillet lip near u in [0.84..0.99] so rim highlights trace a razor-clean edge
    const outerFillet =
      u > 0.84
        ? Math.sqrt(Math.max(1.0 - Math.pow((u - 0.84) / 0.16, 2), 0.0))
        : 1.0;
    const rimCrown = 0.011 * Math.exp(-Math.pow((u - 0.91) / 0.055, 2));
    return Math.max((bodyTaper * innerBevel + rimCrown) * outerFillet, 0.0);
  };

  // Wind bottom surface outward (inner -> outer) then top surface inward (outer -> inner)
  // so LatheGeometry produces strictly outward-facing normals with zero φ=0/2π seam.
  for (let i = 0; i <= radialSteps; i++) {
    const u = i / radialSteps;
    const r = innerR + (outerR - innerR) * u;
    const y = -halfThickAt(u);
    profile.push(new THREE.Vector2(r, y));
  }
  for (let i = radialSteps - 1; i >= 0; i--) {
    const u = i / radialSteps;
    const r = innerR + (outerR - innerR) * u;
    const y = halfThickAt(u);
    profile.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(profile, tubularSegments);

  // Weld φ=0 / φ=2π seam normals seamlessly so metallic chrome reflections never glitch
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const ringVertCount = profile.length;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  for (let rIdx = 0; rIdx < ringVertCount; rIdx++) {
    const i0 = rIdx;
    const i1 = tubularSegments * ringVertCount + rIdx;
    nA.fromBufferAttribute(norm, i0);
    nB.fromBufferAttribute(norm, i1);
    nA.add(nB).normalize();
    norm.setXYZ(i0, nA.x, nA.y, nA.z);
    norm.setXYZ(i1, nA.x, nA.y, nA.z);
  }
  norm.needsUpdate = true;

  // Rotate from XZ (around +Y) into XY plane so spin axis is strictly local +Z
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Strictly opaque GLSL3 material family for Semesta — Realistic Black Hole 3D.
 * Keeps `transparent: false`, `opacity: 1`, `wireframe: false`, `depthWrite: true`, `side: THREE.FrontSide`.
 *
 * Palette (pure #000000 OLED black void, NO stars/galaxy/nebula):
 * - Near-Black Event Horizon (#030107 -> #10051F) — deep mysterious solid center
 * - Electric Purple (#7B22FF) — dominant accretion disk body & photon halo
 * - Deep Violet (#3510A8) — rich outer shadow falloff & inner curvature depth
 * - Magenta (#E12CFA) — luminous secondary reflections & heated inner bands
 * - Amber Orange (#FF8C32) — restrained soft diffuse warm accent (NO sharp lines/veins!)
 * - Lavender (#D8B8FF) — controlled luminous photon-ring & inner crest highlights
 */
const LIVING_BH_VERTEX_SHADER = /* glsl */ `
  out vec3 vNormalView;
  out vec3 vNormalObj;
  out vec3 vViewPos;
  out vec3 vObjPos;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vObjPos = position;
    vNormalObj = normalize(normal);
    vNormalView = normalize(normalMatrix * normal);

    gl_Position = projectionMatrix * mvPos;
  }
`;

const LIVING_BH_CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uOpacity;
  uniform vec2 uPointer;

  in vec3 vNormalView;
  in vec3 vNormalObj;
  in vec3 vViewPos;
  in vec3 vObjPos;

  out vec4 fragColor;

  vec3 huePreserve(vec3 c) {
    float m = max(max(c.r, c.g), c.b);
    if (m <= 0.0001) return c;
    float comp = m / (1.0 + m * 0.28);
    return c * (comp / m);
  }

  void main() {
    // Seamless 10.5-second harmonic cycle for unmistakably fluid surface motion
    const float TAU = 6.2831853;
    float cycle = uTime * (TAU / 10.5) * uMotion;
    float t = uTime * 0.24 * uMotion;

    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);

    float ndv = clamp(dot(N, V), 0.0, 1.0);
    // Clean circular rim profiles framing the polished spherical silhouette
    float outerRim   = pow(1.0 - ndv, 3.3);
    float photonRing = pow(1.0 - ndv, 6.2);
    float hairline   = pow(1.0 - ndv, 11.5);

    // Approved vivid surface palette
    vec3 cDeepBlack = vec3(0.031, 0.012, 0.059); // #08030F — dominant obsidian base
    vec3 cDeepViol  = vec3(0.329, 0.063, 0.780); // #5410C7 — rich saturated violet
    vec3 cElecPurp  = vec3(0.545, 0.153, 1.000); // #8B27FF — vivid Electric Purple
    vec3 cMagenta   = vec3(0.898, 0.176, 1.000); // #E52DFF — clearly visible Magenta
    vec3 cLavender  = vec3(0.741, 0.545, 1.000); // #BD8BFF — subtle lavender transition
    vec3 cWhiteSpec = vec3(0.965, 0.955, 1.000); // restrained curved studio reflection

    // Rotate surface coordinates slightly to align flow naturally with the tilted orbital disk
    vec3 p = normalize(vNormalObj);
    float cRoll = cos(-0.34);
    float sRoll = sin(-0.34);
    vec3 q = vec3(p.x * cRoll - p.y * sRoll, p.x * sRoll + p.y * cRoll, p.z);

    // Continuous 3D spherical-surface waves (zero UV seam, 2-3 broad sweeping color regions)
    float warpX = 0.42 * sin(q.y * 2.2 - q.z * 1.4 + cycle);
    float warpY = 0.36 * cos(q.x * 2.1 + q.z * 1.6 - cycle);

    // Region 1: Broad Electric Purple ribbon gliding diagonally across the visible hemisphere
    float wavePurple = 0.5 + 0.5 * sin(q.x * 2.35 + q.y * 1.75 + warpX - cycle);
    float regionPurple = smoothstep(0.46, 0.90, wavePurple);

    // Region 2: Saturated Magenta iridescent stream sweeping along the counter-diagonal
    float waveMagenta = 0.5 + 0.5 * cos(q.x * 1.95 - q.y * 2.45 + q.z * 1.35 + warpY + cycle);
    float regionMagenta = smoothstep(0.56, 0.94, waveMagenta);

    // Region 3: Smooth Deep Violet under-flow bridging dark obsidian & luminous crests
    float waveViolet = 0.5 + 0.5 * sin(q.y * 2.1 + q.z * 2.2 - cycle + warpX * 0.6);
    float regionViolet = smoothstep(0.34, 0.86, waveViolet);

    // Gentle curvature depth so moving colors stay clearly visible across the front face too
    float hemiDepth = mix(0.64, 1.0, pow(1.0 - ndv, 1.05));

    vec3 col = cDeepBlack;
    col = mix(col, cDeepViol * 0.82, regionViolet * hemiDepth * 0.58);
    col = mix(col, cElecPurp, regionPurple * hemiDepth * 0.84);
    col = mix(col, cMagenta, regionMagenta * hemiDepth * 0.80);

    // Subtle Lavender shimmer where Electric Purple and Magenta streams meet
    float crestOverlap = regionPurple * regionMagenta;
    col = mix(col, cLavender, smoothstep(0.32, 0.92, crestOverlap) * hemiDepth * 0.42);

    // Subtle spherical directional shading preserves dense polished 3D volume
    vec3 Lkey = normalize(vec3(0.46 + uPointer.x * 0.22, 0.68 - uPointer.y * 0.16, 0.62));
    float bodyShade = mix(0.76, 1.08, pow(max(dot(N, Lkey), 0.0), 0.85));
    col *= bodyShade;

    // Align subtle photon-ring collar perpendicular to the tilted accretion disk (roll = +0.34 rad)
    vec2 diskNormalScreen = normalize(vec2(-sin(0.34), cos(0.34)));
    float poleWeight = abs(dot(normalize(N.xy + vec2(0.0001)), diskNormalScreen));
    float lensBias = mix(0.62, 1.32, smoothstep(0.12, 0.90, poleWeight));

    float rimAng = atan(N.y, N.x);
    float waveMag = 0.5 + 0.5 * sin(rimAng * 2.0 - t * 0.95);
    float pointerBias = 0.5 + 0.5 * dot(normalize(N.xy + vec2(0.0001)), normalize(vec2(0.45 + uPointer.x * 0.4, 0.65 - uPointer.y * 0.3)));

    vec3 rimCol = mix(cDeepViol, cElecPurp, 0.50 + 0.42 * clamp(lensBias - 0.3, 0.0, 1.0));
    rimCol = mix(rimCol, cMagenta, waveMag * 0.56);

    col += rimCol * outerRim * 0.58 * lensBias;
    col += mix(cElecPurp, cMagenta, 0.46 * waveMag + 0.22 * pointerBias) * photonRing * 0.92 * lensBias;
    col += mix(cMagenta, cLavender, 0.72) * hairline * 1.15 * lensBias;

    // Restrained elongated curved studio reflection arc along upper sphere curvature (NO central dot)
    vec3 R = reflect(-V, N);
    float arcDist = abs(R.y * 0.92 - R.x * 0.30 - 0.78);
    float stripThin = exp(-arcDist * arcDist * 88.0);
    float stripSpan = smoothstep(0.02, 0.42, R.z)
                    * smoothstep(-0.68, -0.08, R.x)
                    * smoothstep(0.76, 0.16, R.x);
    float rimWrap = smoothstep(0.12, 0.56, 1.0 - ndv);
    float curvedHighlight = stripThin * stripSpan * (0.35 + 0.65 * rimWrap);

    col += mix(cLavender, cWhiteSpec, 0.74) * curvedHighlight * 0.46;

    // Keep Electric Purple & Magenta vivid through ACES tone mapping
    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, 1.14);
    col = huePreserve(col);
    col = clamp(col, 0.0, 1.0);

    // Strictly opaque solid spherical event horizon (zero spillover outside silhouette)
    fragColor = vec4(col, 1.0);
  }
`;

const LIVING_BH_RING_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uMotion;
  uniform float uOpacity;
  uniform vec2 uPointer;

  in vec3 vNormalView;
  in vec3 vNormalObj;
  in vec3 vViewPos;
  in vec3 vObjPos;

  out vec4 fragColor;

  vec3 huePreserve(vec3 c) {
    float m = max(max(c.r, c.g), c.b);
    if (m <= 0.0001) return c;
    float comp = m / (1.0 + m * 0.26);
    return c * (comp / m);
  }

  void main() {
    // Clean, sharp, glossy accretion disk rotated physically by diskMesh (+0.50 rad/s, ~12.57s cycle).
    // Locked to vObjPos so there is zero counter-rotation, zero radial drift, and zero noise blur.
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewPos);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.1);

    // Exact approved palette (Electric Purple dominant, Magenta reflection, Deep Violet & Near-Black depth)
    vec3 cNearBlack = vec3(0.063, 0.020, 0.122); // #10051F — natural shadow depth
    vec3 cDeepViol  = vec3(0.208, 0.063, 0.659); // #3510A8 — outer dimensional depth
    vec3 cElecPurp  = vec3(0.482, 0.133, 1.000); // #7B22FF — dominant unified disk color
    vec3 cMagenta   = vec3(0.882, 0.173, 0.980); // #E12CFA — luminous flowing reflection
    vec3 cLavender  = vec3(0.847, 0.722, 1.000); // #D8B8FF — restrained inner & specular highlights

    // Monotonic radial coordinate (strictly for crisp inner/outer body gradient — zero stripes)
    float r = length(vObjPos.xy);
    float radialFrac = clamp((r - 0.62) / 0.94, 0.0, 1.0);

    // Smooth single-lobe angular variation locked to rotating disk mesh (travels LEFT -> RIGHT across front)
    float theta = atan(vObjPos.y, vObjPos.x);
    float singleLobe = 0.5 + 0.5 * sin(theta);
    float highlight  = smoothstep(0.10, 0.92, singleLobe);
    float softCrest  = pow(highlight, 1.9);

    float innerGlow = pow(1.0 - radialFrac, 2.35);
    float outerFade = smoothstep(1.0, 0.50, radialFrac);

    // Unified sharp Electric Purple body deepening cleanly into Deep Violet near the outer edge
    vec3 diskCol = mix(
      cElecPurp,
      cDeepViol,
      clamp(smoothstep(0.36, 0.96, radialFrac) * 0.78 + (1.0 - highlight) * 0.28, 0.0, 1.0)
    );

    // Smooth flowing Magenta reflection integrated into the inner collar & moving highlight crest
    float magAmt = innerGlow * 0.34 + softCrest * 0.36 * outerFade;
    diskCol = mix(diskCol, cMagenta, clamp(magAmt, 0.0, 0.70));

    // Restrained crisp Lavender shimmer along the heated inner edge & peak crest
    float lavAmt = innerGlow * (0.28 + 0.20 * softCrest) + softCrest * 0.12 * outerFade;
    diskCol = mix(diskCol, cLavender, clamp(lavAmt, 0.0, 0.54));

    // Directional studio lighting for crisp glossy 3D form (no blurry surface noise)
    vec3 Lkey  = normalize(vec3(0.46 + uPointer.x * 0.22, 0.70 - uPointer.y * 0.16, 0.56));
    vec3 Lside = normalize(vec3(-0.74, 0.20, 0.64));
    float dKey  = max(dot(N, Lkey), 0.0);
    float dSide = max(dot(N, Lside), 0.0);

    float lightCurve = 0.54 + 0.42 * pow(dKey, 1.15) + 0.18 * pow(dSide, 1.25);
    float flowBrightness = 0.48 + 0.46 * highlight + 0.14 * softCrest;
    vec3 col = diskCol * flowBrightness * lightCurve;

    // Sharp glossy specular reflections defining the three-dimensional lenticular disk surface
    vec3 Hkey  = normalize(Lkey + V);
    vec3 Hside = normalize(Lside + V);
    float specBroad = pow(max(dot(N, Hkey), 0.0), 28.0);
    float specTight = pow(max(dot(N, Hkey), 0.0), 76.0);
    float specSide  = pow(max(dot(N, Hside), 0.0), 36.0);

    vec3 cWhiteSpec = vec3(0.970, 0.955, 1.000);
    float specCrisp = pow(max(dot(N, Hkey), 0.0), 140.0);
    float specGlint = pow(max(dot(N, Hside), 0.0), 112.0);

    col += mix(cMagenta, cLavender, 0.54) * specBroad * (0.12 + 0.24 * softCrest) * outerFade;
    col += cLavender * specTight * (0.16 + 0.20 * innerGlow);
    col += cElecPurp * specSide * 0.22 * outerFade;
    col += cWhiteSpec * specCrisp * (0.28 + 0.36 * softCrest) * outerFade;
    col += cWhiteSpec * specGlint * (0.15 + 0.18 * innerGlow) * outerFade;

    // Crisp inner rim collar separates the disk clearly from the dark event horizon
    col += mix(cMagenta, cLavender, 0.52) * pow(1.0 - radialFrac, 3.8) * (0.22 + 0.22 * highlight);

    // Clean Fresnel edge highlight along the sleek disk silhouette
    vec3 rimCol = mix(cElecPurp, cMagenta, 0.42 * highlight);
    rimCol = mix(rimCol, cLavender, innerGlow * 0.44 + softCrest * 0.12);
    col += rimCol * fresnel * 0.44 * (0.45 + 0.55 * outerFade);

    // Natural near-black shadow depth on the receding trough side (helps moving orbit arcs read clearly)
    col = mix(cNearBlack * 0.48, col, mix(0.56, 1.0, highlight));

    // Clean, sharp outer boundary taper (zero blurred noise breakup)
    float edgeDarken = smoothstep(0.995, 0.72, radialFrac);
    col = mix(cDeepViol * 0.26, col, mix(0.36, 1.0, edgeDarken));
    col *= smoothstep(1.015, 0.89, radialFrac);

    float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(luma), col, 1.18);
    col = huePreserve(col);
    col = clamp(col, 0.0, 1.0);

    // Strictly opaque solid 3D accretion disk
    fragColor = vec4(col, 1.0);
  }
`;

function createLivingBlackHoleCoreMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uOpacity: { value: 1 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: LIVING_BH_VERTEX_SHADER,
    fragmentShader: LIVING_BH_CORE_FRAGMENT_SHADER,
    transparent: false,
    opacity: 1,
    wireframe: false,
    depthWrite: true,
    side: THREE.FrontSide,
    glslVersion: THREE.GLSL3,
  });
}

function createLivingOrbitalRingMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uOpacity: { value: 1 },
      uPointer: { value: new THREE.Vector2(0, 0) },
    },
    vertexShader: LIVING_BH_VERTEX_SHADER,
    fragmentShader: LIVING_BH_RING_FRAGMENT_SHADER,
    transparent: false,
    opacity: 1,
    wireframe: false,
    depthWrite: true,
    side: THREE.FrontSide,
    glslVersion: THREE.GLSL3,
  });
}



interface MaterialSpec {
  deep: string;
  violet: string;
  magenta: string;
  lavender: string;
  pink: string;
  deform: number;
  deformFreq?: number;
  phase: number;
  alphaScale?: number;
  translucency?: number;
  iridescence?: number;
  metallic?: number;
  doubleSide?: boolean;
  depthWrite?: boolean;
}

const PALETTES: Record<SculptureKey, MaterialSpec> = {
  hero: {
    deep: '#110433', violet: '#5E24E6', magenta: '#C83CEB', lavender: '#D6B8FF', pink: '#F4A6D4',
    deform: 0.022, deformFreq: 2.3, phase: 0.4, translucency: 0.72, iridescence: 1.0, metallic: 0.85,
  },
  // 01 — Semesta (MASTER QUALITY REFERENCE)
  p01: {
    deep: '#120538', violet: '#6424EB', magenta: '#C83CEB', lavender: '#DAC0FF', pink: '#F5A8CE',
    deform: 0.032, deformFreq: 2.15, phase: 1.1, translucency: 0.82, iridescence: 1.08, metallic: 0.9,
  },
  // 02 — Kehidupan
  p02: {
    deep: '#15063C', violet: '#6C28EE', magenta: '#C53CEB', lavender: '#D3B4FF', pink: '#F09FD8',
    deform: 0.02, deformFreq: 2.4, phase: 2.2, translucency: 0.78, iridescence: 1.05, metallic: 0.86,
  },
  // 03 — Kefanaan
  p03: {
    deep: '#100530', violet: '#5522CE', magenta: '#B43CEB', lavender: '#D0B2FA', pink: '#ECA3D2',
    deform: 0.014, deformFreq: 2.6, phase: 3.1, translucency: 0.85, iridescence: 0.98, metallic: 0.82,
  },
  // 04 — Harapan
  p04: {
    deep: '#16063E', violet: '#7027E8', magenta: '#CB40EA', lavender: '#DFC7FF', pink: '#F7AED6',
    deform: 0.016, deformFreq: 2.5, phase: 3.9, translucency: 0.95, iridescence: 1.12, metallic: 0.84,
  },
  // 05 — Keteguhan
  p05: {
    deep: '#120534', violet: '#5D23DA', magenta: '#BC3CEB', lavender: '#D4B6FD', pink: '#F1A6D0',
    deform: 0.015, deformFreq: 2.2, phase: 4.6, translucency: 0.72, iridescence: 1.02, metallic: 0.92,
  },
  // 06 — Manusia
  p06: {
    deep: '#110431', violet: '#5422CC', magenta: '#B83CEB', lavender: '#D2B4FA', pink: '#F0A4CE',
    deform: 0.02, deformFreq: 2.4, phase: 5.4, translucency: 0.80, iridescence: 1.04, metallic: 0.88,
  },
  // 07 — Tanggung Jawab
  p07: {
    deep: '#14063A', violet: '#6826E6', magenta: '#C43CEB', lavender: '#D7B9FF', pink: '#F2A3CE',
    deform: 0.014, deformFreq: 2.35, phase: 6.2, translucency: 0.76, iridescence: 1.05, metallic: 0.90,
  },
  // 08 — Kebijaksanaan
  p08: {
    deep: '#120636', violet: '#5E24E2', magenta: '#BF3CEB', lavender: '#DCC4FF', pink: '#F2A8D8',
    deform: 0.018, deformFreq: 2.1, phase: 7.0, translucency: 1.1, iridescence: 1.15, metallic: 0.82,
  },
  // 09 — Pemecahan Masalah
  p09: {
    deep: '#15063A', violet: '#6626E4', magenta: '#C83CEB', lavender: '#D9BCFF', pink: '#F5ACC8',
    deform: 0.012, deformFreq: 2.6, phase: 7.8, translucency: 0.78, iridescence: 1.08, metallic: 0.94,
  },
  // 10 — Warisan
  p10: {
    deep: '#120534', violet: '#6025DF', magenta: '#C43CEB', lavender: '#DECAFF', pink: '#F5B0DB',
    deform: 0.016, deformFreq: 2.3, phase: 8.6, translucency: 0.92, iridescence: 1.1, metallic: 0.86,
  },
};

function createIridescentMaterial(spec: MaterialSpec): THREE.ShaderMaterial {
  const uniforms: IridescentUniforms = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uDeform: { value: spec.deform },
    uDeformFreq: { value: spec.deformFreq ?? 2.3 },
    uPhase: { value: spec.phase },
    uOpacity: { value: 1 },
    uAlphaScale: { value: spec.alphaScale ?? 1 },
    uTranslucency: { value: spec.translucency ?? 0.8 },
    uIridescence: { value: spec.iridescence ?? 1.0 },
    uMetallic: { value: spec.metallic ?? 0.86 },
    uPointer: { value: new THREE.Vector2(0, 0) },
    uDeepColor: { value: new THREE.Color(spec.deep) },
    uVioletColor: { value: new THREE.Color(spec.violet) },
    uMagentaColor: { value: new THREE.Color(spec.magenta) },
    uLavenderColor: { value: new THREE.Color(spec.lavender) },
    uPinkAccent: { value: new THREE.Color(spec.pink) },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    side: spec.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: spec.depthWrite ?? true,
  });
}

/**
 * Generates a tapered organic tube geometry along a CatmullRomCurve3 so ends
 * gracefully swell and taper instead of ending in blunt pipe cuts.
 */
function createTaperedTubeGeometry(
  curve: THREE.CatmullRomCurve3,
  tubularSegments: number,
  radialSegments: number,
  radiusFn: (u: number, angle: number) => number,
  closed = false
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegments, closed);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    const P = curve.getPointAt(closed ? u % 1 : u);
    const N = frames.normals[i];
    const B = frames.binormals[i];

    for (let j = 0; j <= radialSegments; j++) {
      const v = j / radialSegments;
      const theta = v * Math.PI * 2;
      const r = Math.max(radiusFn(u, theta), 0.002);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const x = P.x + r * (cosT * N.x + sinT * B.x);
      const y = P.y + r * (cosT * N.y + sinT * B.y);
      const z = P.z + r * (cosT * N.z + sinT * B.z);
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = i * (radialSegments + 1) + j;
      const b = (i + 1) * (radialSegments + 1) + j;
      const c = (i + 1) * (radialSegments + 1) + (j + 1);
      const d = i * (radialSegments + 1) + (j + 1);
      // Outward-facing CCW winding so front walls render solidly with proper Fresnel & lighting
      indices.push(a, d, b, b, d, c);
    }
  }

  // Seal open ends with slightly domed pole caps so tapered tips never show black pinholes
  if (!closed) {
    const startP = curve.getPointAt(0);
    const startT = frames.tangents[0];
    const startCapLen = Math.min(radiusFn(0, 0) * 0.55, 0.035);
    const startCapIdx = positions.length / 3;
    positions.push(
      startP.x - startT.x * startCapLen,
      startP.y - startT.y * startCapLen,
      startP.z - startT.z * startCapLen
    );
    uvs.push(0, 0.5);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(startCapIdx, j, j + 1);
    }

    const endP = curve.getPointAt(1);
    const endT = frames.tangents[tubularSegments];
    const endCapLen = Math.min(radiusFn(1, 0) * 0.55, 0.035);
    const endCapIdx = positions.length / 3;
    positions.push(
      endP.x + endT.x * endCapLen,
      endP.y + endT.y * endCapLen,
      endP.z + endT.z * endCapLen
    );
    uvs.push(1, 0.5);
    const endRingOffset = tubularSegments * (radialSegments + 1);
    for (let j = 0; j < radialSegments; j++) {
      indices.push(endCapIdx, endRingOffset + j + 1, endRingOffset + j);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Stitch vertex normals seamlessly across radial wrap (j=0 == j=radialSegments)
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const i0 = i * (radialSegments + 1);
    const i1 = i0 + radialSegments;
    nA.fromBufferAttribute(norm, i0);
    nB.fromBufferAttribute(norm, i1);
    nA.add(nB).normalize();
    norm.setXYZ(i0, nA.x, nA.y, nA.z);
    norm.setXYZ(i1, nA.x, nA.y, nA.z);
  }
  if (closed) {
    for (let j = 0; j <= radialSegments; j++) {
      const i0 = j;
      const i1 = tubularSegments * (radialSegments + 1) + j;
      nA.fromBufferAttribute(norm, i0);
      nB.fromBufferAttribute(norm, i1);
      nA.add(nB).normalize();
      norm.setXYZ(i0, nA.x, nA.y, nA.z);
      norm.setXYZ(i1, nA.x, nA.y, nA.z);
    }
  }
  return geo;
}

/**
 * Gently deforms a sphere into a sculpted asymmetric organic form with
 * analytic seamless normals (zero UV seam crease lines).
 */
function orbDisplacement(n: THREE.Vector3, seed: number): number {
  return (
    Math.sin(n.x * 2.7 + seed) * Math.cos(n.y * 2.3 - seed * 0.6) * 0.088 +
    Math.sin(n.z * 3.1 + seed * 1.3) * 0.048 +
    Math.cos((n.x + n.z) * 2.0 - seed * 0.4) * 0.036
  );
}

function createOrganicOrbGeometry(radius: number, segW: number, segH: number, seed: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, segW, segH);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const p0 = new THREE.Vector3();
  const t1 = new THREE.Vector3();
  const t2 = new THREE.Vector3();
  const q1 = new THREE.Vector3();
  const q2 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3(1, 0, 0);
  const eps = 0.015;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.copy(v).normalize();
    const r0 = radius * (1 + orbDisplacement(n, seed));
    p0.copy(n).multiplyScalar(r0);
    pos.setXYZ(i, p0.x, p0.y, p0.z);

    // Compute smooth tangent-basis analytic normal directly from displacement field (seam-free!)
    t1.crossVectors(Math.abs(n.y) < 0.9 ? up : right, n).normalize();
    t2.crossVectors(n, t1).normalize();
    q1.copy(n).addScaledVector(t1, eps).normalize();
    q2.copy(n).addScaledVector(t2, eps).normalize();
    q1.multiplyScalar(radius * (1 + orbDisplacement(q1, seed))).sub(p0);
    q2.multiplyScalar(radius * (1 + orbDisplacement(q2, seed))).sub(p0);
    t1.crossVectors(q1, q2).normalize();
    norm.setXYZ(i, t1.x, t1.y, t1.z);
  }
  return geo;
}

/**
 * Creates a sculpted curved organic petal / shell membrane.
 */
function createOrganicPetalGeometry(
  length: number,
  width: number,
  curl: number,
  cupDepth: number,
  segU = 28,
  segV = 14
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segU; i++) {
    const u = i / segU; // base -> tip
    const profile = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const y = u * length;
    const zCurve = Math.sin(u * Math.PI * 0.78) * curl + Math.pow(u, 2.2) * curl * 0.45;
    for (let j = 0; j <= segV; j++) {
      const v = j / segV;
      const side = (v - 0.5) * 2; // -1..1
      const x = side * width * profile * 0.5;
      const cup = (1 - side * side) * cupDepth * profile;
      const z = zCurve - cup;
      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * (segV + 1) + j;
      const b = a + segV + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds one distinct premium organic iridescent sculpture for Hero or Principles 01-10.
 * Master reference: "01 — Semesta". All ten share one cohesive OLED material identity.
 */
export function buildPrincipleObject(
  key: SculptureKey,
  _renderer?: THREE.WebGLRenderer
): BuiltPrincipleObject {
  // Principles 01–10 share the exact sculpted flat bevelled ribbon grammar and
  // dark obsidian titanium MeshPhysicalMaterial of the Hero Möbius Ribbon.
  if (key !== 'hero') {
    const sharedMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(HERO_OBSIDIAN_MATERIAL_CONFIG.color),
      metalness: HERO_OBSIDIAN_MATERIAL_CONFIG.metalness,
      roughness: HERO_OBSIDIAN_MATERIAL_CONFIG.roughness,
      clearcoat: HERO_OBSIDIAN_MATERIAL_CONFIG.clearcoat,
      clearcoatRoughness: HERO_OBSIDIAN_MATERIAL_CONFIG.clearcoatRoughness,
      reflectivity: HERO_OBSIDIAN_MATERIAL_CONFIG.reflectivity,
      ior: HERO_OBSIDIAN_MATERIAL_CONFIG.ior,
      flatShading: false,
      envMapIntensity: HERO_OBSIDIAN_MATERIAL_CONFIG.envMapIntensity,
      emissive: new THREE.Color('#2E1065'),
      emissiveIntensity: 0.08,
      transparent: false,
      opacity: 1,
      depthWrite: true,
      wireframe: false,
      side: THREE.FrontSide,
    });
    sharedMat.userData.baseAlpha = 1;
    sharedMat.userData.alwaysTransparent = false;
    sharedMat.userData.baseEmissiveIntensity = 0.08;
    sharedMat.userData.baseEnvMapIntensity = HERO_OBSIDIAN_MATERIAL_CONFIG.envMapIntensity;

    const built = buildRibbonSculpture(key as PrincipleSculptureKey, sharedMat);
    built.group.rotation.set(built.baseRot.x, built.baseRot.y, built.baseRot.z);

    return {
      key,
      group: built.group,
      material: sharedMat,
      shaderMaterials: [],
      physicalMaterials: [sharedMat],
      physicalUniforms: [],
      textures: [],
      extraMaterials: [],
      geometries: built.geometries,
      baseRot: built.baseRot,
      spinRate: built.spinRate,
      floatAmp: built.floatAmp,
      mobileWidthFraction: built.mobileWidthFraction,
      mobileMaxAspect: built.mobileMaxAspect,
      visualSpan: built.visualSpan,
      verticalSpan: built.verticalSpan,
      depthSpan: built.depthSpan,
      opticalScale: built.opticalScale,
      tabletWidthFraction: built.tabletWidthFraction,
      desktopWidthFraction: built.desktopWidthFraction,
      desktopMaxPx: built.desktopMaxPx,
      desktopScaleBoost: built.desktopScaleBoost,
      lockAxis: true,
      scrollTiltNode: built.scrollTiltNode,
      scrollTiltBase: built.scrollTiltBase,
      subGroups: built.subGroups.length > 0 ? built.subGroups : undefined,
    };
  }

  const spec = PALETTES[key];
  const material = createIridescentMaterial(spec);
  const shaderMaterials: THREE.ShaderMaterial[] = [material];
  const physicalMaterials: THREE.MeshPhysicalMaterial[] = [];
  const physicalUniforms: BuiltPrincipleObject['physicalUniforms'] = [];
  const textures: THREE.Texture[] = [];
  const extraMaterials: THREE.Material[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const group = new THREE.Group();
  const subGroups: { node: THREE.Object3D; rateX: number; rateY: number; rateZ: number }[] = [];
  let mobileWidthFraction: number | undefined;
  let mobileMaxAspect: number | undefined;
  let visualSpan: number | undefined;
  let verticalSpan: number | undefined;
  let tabletWidthFraction: number | undefined;
  let desktopWidthFraction: number | undefined;
  let desktopMaxPx: number | undefined;
  let desktopScaleBoost: number | undefined;
  let lockAxis: boolean | undefined;
  let planetSpinNode: THREE.Object3D | undefined;
  let scrollTiltNode: THREE.Object3D | undefined;
  let scrollTiltBase: { x: number; y: number; z: number } | undefined;

  const registerMat = (overrides: Partial<MaterialSpec>): THREE.ShaderMaterial => {
    const m = createIridescentMaterial({ ...spec, ...overrides });
    shaderMaterials.push(m);
    return m;
  };

  const registerChrome = (opts: LuxuryChromeOptions = {}): THREE.MeshPhysicalMaterial => {
    const m = createLuxuryPurpleChromeMaterial(opts);
    physicalMaterials.push(m);
    return m;
  };

  // Principles 01–10 use the unified Luxury Metallic Purple Chrome PBR pipeline
  if (key !== 'hero') {
    shaderMaterials.length = 0;
    material.dispose();
  }

  let baseRot = { x: 0.24, y: 0.36, z: 0.0 };
  let spinRate = { x: 0.04, y: 0.14, z: 0.02 };
  let floatAmp = 0.075;

  switch (key) {
    case 'hero': {
      // Sculpted organic trefoil ribbon with subtle variable fluid swell
      const pts: THREE.Vector3[] = [];
      const steps = 96;
      for (let i = 0; i < steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const x = (Math.sin(t) + 2 * Math.sin(2 * t)) * 0.32;
        const y = (Math.cos(t) - 2 * Math.cos(2 * t)) * 0.32;
        const z = -Math.sin(3 * t) * 0.36;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const knotCurve = new THREE.CatmullRomCurve3(pts, true);
      const knotGeo = createTaperedTubeGeometry(
        knotCurve,
        156,
        24,
        (u) => 0.19 + 0.045 * Math.sin(u * Math.PI * 6),
        true
      );
      geometries.push(knotGeo);
      group.add(new THREE.Mesh(knotGeo, material));

      // Delicate orbiting luminous pearl satellite echoing the collection language
      const haloPts: THREE.Vector3[] = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        haloPts.push(new THREE.Vector3(Math.cos(a) * 1.12, Math.sin(a * 2) * 0.18, Math.sin(a) * 1.12));
      }
      const haloCurve = new THREE.CatmullRomCurve3(haloPts, true);
      const haloGeo = createTaperedTubeGeometry(
        haloCurve,
        112,
        12,
        (u) => 0.016 + 0.014 * (0.5 + 0.5 * Math.sin(u * Math.PI * 2)),
        true
      );
      const haloMat = registerMat({ phase: 1.5, translucency: 1.0, iridescence: 1.18 });
      geometries.push(haloGeo);
      const haloMesh = new THREE.Mesh(haloGeo, haloMat);
      haloMesh.rotation.set(0.58, 0.25, -0.32);
      group.add(haloMesh);
      subGroups.push({ node: haloMesh, rateX: 0.03, rateY: -0.15, rateZ: 0.05 });

      baseRot = { x: 0.34, y: 0.24, z: -0.18 };
      spinRate = { x: 0.045, y: 0.12, z: 0.025 };
      break;
    }

  }

  group.rotation.set(baseRot.x, baseRot.y, baseRot.z);

  return {
    key,
    group,
    material: physicalMaterials[0] ?? material,
    shaderMaterials,
    physicalMaterials,
    physicalUniforms,
    textures,
    extraMaterials,
    geometries,
    baseRot,
    spinRate,
    floatAmp,
    mobileWidthFraction,
    mobileMaxAspect,
    visualSpan,
    verticalSpan,
    tabletWidthFraction,
    desktopWidthFraction,
    desktopMaxPx,
    desktopScaleBoost,
    lockAxis,
    planetSpinNode,
    scrollTiltNode,
    scrollTiltBase,
    subGroups: subGroups.length > 0 ? subGroups : undefined,
  };
}
