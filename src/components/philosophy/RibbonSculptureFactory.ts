import * as THREE from 'three';
import type { SculptureKey } from '../../data/philosophy';

export type PrincipleSculptureKey = Exclude<SculptureKey, 'hero'>;

/**
 * Exact material specification mirrored verbatim from the Hero Obsidian Möbius Ribbon
 * (ElectricObsidianSculpture.ts + ElectricObsidianCanvas.tsx).
 */
export const HERO_OBSIDIAN_MATERIAL_CONFIG = {
  color: '#0d071c',
  metalness: 0.92,
  roughness: 0.075,
  clearcoat: 1.0,
  clearcoatRoughness: 0.05,
  reflectivity: 1.0,
  ior: 1.72,
  envMapIntensity: 2.6,
} as const;

export interface RibbonSampleFrame {
  pos: THREE.Vector3;
  widthDir: THREE.Vector3;
  normalDir: THREE.Vector3;
}

export interface SculptedRibbonOptions {
  /** Number of segments along the ribbon length */
  uSegments: number;
  /** Number of cross-section vertices (must be even for Möbius half-twist seam alignment) */
  vSegments?: number;
  /** Half-width of the broad flat ribbon band */
  halfWidth: number;
  /** Half-thickness of the ribbon edge */
  halfThickness: number;
  /** Superellipse exponent (>2 gives flat broad faces with rounded bevelled edges matching Hero Möbius) */
  superPower?: number;
  /** Closed loop (true) or open arc/band with clean flat bevelled end-caps (false) */
  closed: boolean;
  /** Seamless 180° half-twist seam welding for closed Möbius-family loops */
  halfTwist?: boolean;
  /** Optional width scale taper along u in [0, 1] */
  widthScale?: (u: number) => number;
  /** Parametric sampler returning centerline position, width axis, and thickness/normal axis */
  sample: (u: number, outPos: THREE.Vector3, outW: THREE.Vector3, outN: THREE.Vector3) => void;
}

/**
 * Builds a smooth orthonormal (widthDir, normalDir) frame from a curve tangent,
 * reference up vector, and explicit roll angle — completely free of Frenet flips
 * even across inflection points.
 */
function frameFromTangent(
  tangent: THREE.Vector3,
  refUp: THREE.Vector3,
  rollRad: number,
  outW: THREE.Vector3,
  outN: THREE.Vector3
): void {
  const t = _tmpT.copy(tangent).normalize();
  const ref = Math.abs(t.dot(refUp)) > 0.96 ? _altRef : refUp;
  const side = _tmpSide.crossVectors(t, ref).normalize();
  const up = _tmpUp.crossVectors(side, t).normalize();
  const cr = Math.cos(rollRad);
  const sr = Math.sin(rollRad);
  outW.set(
    side.x * cr + up.x * sr,
    side.y * cr + up.y * sr,
    side.z * cr + up.z * sr
  ).normalize();
  outN.set(
    -side.x * sr + up.x * cr,
    -side.y * sr + up.y * cr,
    -side.z * sr + up.z * cr
  ).normalize();
}

const _tmpT = new THREE.Vector3();
const _tmpSide = new THREE.Vector3();
const _tmpUp = new THREE.Vector3();
const _altRef = new THREE.Vector3(1, 0, 0);
const _pPrev = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _pCurr = new THREE.Vector3();
const _wTmp = new THREE.Vector3();
const _nTmp = new THREE.Vector3();
const _crossTmp = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();

/**
 * Builds a watertight, solid, flat bevelled sculpted ribbon BufferGeometry matching
 * the exact superellipse cross-section grammar of the Hero Obsidian Möbius Ribbon.
 * - Closed loops weld seam normals cleanly (supporting optional 180° Möbius half-twist).
 * - Open ribbons seal both ends with razor-clean flat bevelled end-caps facing strictly outward.
 */
export function buildSculptedRibbonGeometry(opts: SculptedRibbonOptions): THREE.BufferGeometry {
  const uSegs = opts.uSegments;
  const vSegs = opts.vSegments ?? 32;
  const superPower = opts.superPower ?? 3.4;
  const exponent = 2.0 / superPower;
  const halfTwist = Boolean(opts.closed && opts.halfTwist);

  // Precompute symmetric rounded-bevel flat ribbon cross-section
  const crossSection: Array<[number, number]> = [];
  for (let j = 0; j < vSegs; j += 1) {
    const theta = (j / vSegs) * Math.PI * 2;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const a = Math.sign(ct) * Math.pow(Math.abs(ct), exponent) * opts.halfWidth;
    const b = Math.sign(st) * Math.pow(Math.abs(st), exponent) * opts.halfThickness;
    crossSection.push([a, b]);
  }

  const stride = vSegs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Record exact frames for start/end caps and right-handedness check
  const ringCenters: THREE.Vector3[] = [];
  const ringTangents: THREE.Vector3[] = [];
  const ringFrames: Array<{ w: THREE.Vector3; n: THREE.Vector3 }> = [];

  const du = opts.closed ? 1 / uSegs : 1 / Math.max(uSegs * 4, 256);

  for (let i = 0; i <= uSegs; i += 1) {
    const u = i / uSegs;
    opts.sample(u, _pCurr, _wTmp, _nTmp);
    ringCenters.push(_pCurr.clone());

    const u0 = opts.closed ? (u - du + 1) % 1 : Math.max(0, u - du);
    const u1 = opts.closed ? (u + du) % 1 : Math.min(1, u + du);
    opts.sample(u0, _pPrev, _crossTmp, _e1);
    opts.sample(u1, _pNext, _crossTmp, _e1);
    const tang = _pNext.clone().sub(_pPrev).normalize();
    ringTangents.push(tang);

    // Guarantee strictly right-handed frame (W × N · T > 0) so triangle winding is always outward
    const wVec = _wTmp.clone().normalize();
    const nVec = _nTmp.clone().normalize();
    // Gram-Schmidt orthogonalize N against W and T
    wVec.addScaledVector(tang, -wVec.dot(tang)).normalize();
    nVec.crossVectors(tang, wVec).normalize();
    ringFrames.push({ w: wVec, n: nVec });
  }

  for (let i = 0; i <= uSegs; i += 1) {
    const u = i / uSegs;
    const c = ringCenters[i];
    const { w, n } = ringFrames[i];
    const wScale = opts.widthScale ? opts.widthScale(u) : 1;

    for (let j = 0; j <= vSegs; j += 1) {
      const [aRaw, b] = crossSection[j % vSegs];
      const a = aRaw * wScale;
      positions.push(
        c.x + a * w.x + b * n.x,
        c.y + a * w.y + b * n.y,
        c.z + a * w.z + b * n.z
      );
      uvs.push(u, j / vSegs);
    }
  }

  // Strictly outward-facing quad winding: (p01 - p00) × (p10 - p00) points outward
  for (let i = 0; i < uSegs; i += 1) {
    for (let j = 0; j < vSegs; j += 1) {
      const p00 = i * stride + j;
      const p10 = (i + 1) * stride + j;
      const p01 = p00 + 1;
      const p11 = p10 + 1;
      indices.push(p00, p01, p10);
      indices.push(p10, p01, p11);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();

  // Weld cross-section seam normals (j=0 <-> j=vSegs) along every ring
  for (let i = 0; i <= uSegs; i += 1) {
    const iStart = i * stride;
    const iEnd = iStart + vSegs;
    nA.fromBufferAttribute(norm, iStart);
    nB.fromBufferAttribute(norm, iEnd);
    nA.add(nB).normalize();
    norm.setXYZ(iStart, nA.x, nA.y, nA.z);
    norm.setXYZ(iEnd, nA.x, nA.y, nA.z);
  }

  if (opts.closed) {
    // Weld loop closure seam normals (supporting 180° Möbius half-twist pairing)
    const offset = halfTwist ? vSegs / 2 : 0;
    for (let j = 0; j < vSegs; j += 1) {
      const idxStart = j;
      const idxEnd = uSegs * stride + ((j + offset) % vSegs);
      nA.fromBufferAttribute(norm, idxStart);
      nB.fromBufferAttribute(norm, idxEnd);
      nA.add(nB).normalize();
      norm.setXYZ(idxStart, nA.x, nA.y, nA.z);
      norm.setXYZ(idxEnd, nA.x, nA.y, nA.z);
    }
    for (const i of [0, uSegs]) {
      const iStart = i * stride;
      const iEnd = iStart + vSegs;
      norm.setXYZ(iEnd, norm.getX(iStart), norm.getY(iStart), norm.getZ(iStart));
    }
  } else {
    // Append crisp, flat bevelled architectural end-caps with dedicated sharp planar normals
    const capPos: number[] = [];
    const capNorm: number[] = [];
    const capUv: number[] = [];
    const capIdx: number[] = [];
    const baseVertCount = positions.length / 3;

    const addFlatEndCap = (ringIdx: number, outwardDir: THREE.Vector3) => {
      const c = ringCenters[ringIdx];
      const outN = outwardDir.clone().normalize();
      const centerIdx = baseVertCount + capPos.length / 3;
      capPos.push(c.x, c.y, c.z);
      capNorm.push(outN.x, outN.y, outN.z);
      capUv.push(0.5, 0.5);

      const ringStartIdx = baseVertCount + capPos.length / 3;
      const { w, n } = ringFrames[ringIdx];
      const uVal = ringIdx / uSegs;
      const wScale = opts.widthScale ? opts.widthScale(uVal) : 1;

      for (let j = 0; j < vSegs; j += 1) {
        const [aRaw, b] = crossSection[j];
        const a = aRaw * wScale;
        capPos.push(
          c.x + a * w.x + b * n.x,
          c.y + a * w.y + b * n.y,
          c.z + a * w.z + b * n.z
        );
        capNorm.push(outN.x, outN.y, outN.z);
        capUv.push(0.5 + aRaw / (opts.halfWidth * 2), 0.5 + b / (opts.halfThickness * 2));
      }

      const v0 = new THREE.Vector3();
      const v1 = new THREE.Vector3();
      for (let j = 0; j < vSegs; j += 1) {
        const iA = ringStartIdx + j;
        const iB = ringStartIdx + ((j + 1) % vSegs);
        const oA = (iA - baseVertCount) * 3;
        const oB = (iB - baseVertCount) * 3;
        v0.set(capPos[oA] - c.x, capPos[oA + 1] - c.y, capPos[oA + 2] - c.z);
        v1.set(capPos[oB] - c.x, capPos[oB + 1] - c.y, capPos[oB + 2] - c.z);
        _e1.crossVectors(v0, v1);
        if (_e1.dot(outN) >= 0) {
          capIdx.push(centerIdx, iA, iB);
        } else {
          capIdx.push(centerIdx, iB, iA);
        }
      }
    };

    addFlatEndCap(0, ringTangents[0].clone().negate());
    addFlatEndCap(uSegs, ringTangents[uSegs]);

    const mergedPos = new Float32Array(positions.length + capPos.length);
    mergedPos.set(positions, 0);
    mergedPos.set(capPos, positions.length);

    const mergedNorm = new Float32Array(norm.array.length + capNorm.length);
    mergedNorm.set(norm.array as Float32Array, 0);
    mergedNorm.set(capNorm, norm.array.length);

    const mergedUv = new Float32Array(uvs.length + capUv.length);
    mergedUv.set(uvs, 0);
    mergedUv.set(capUv, uvs.length);

    const mergedIdx = [...indices, ...capIdx];
    geo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(mergedUv, 2));
    geo.setIndex(mergedIdx);
  }

  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/** Smooth C2 quintic smootherstep helper */
function smooth01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}

/** Helper to sample a smooth arc/loop in XY plane */
function sampleCircularArc(
  radius: number,
  startAngle: number,
  sweepAngle: number,
  rollFn: (u: number) => number,
  u: number,
  outPos: THREE.Vector3,
  outW: THREE.Vector3,
  outN: THREE.Vector3
): void {
  const ang = startAngle + u * sweepAngle;
  outPos.set(Math.cos(ang) * radius, Math.sin(ang) * radius, 0);
  const tang = _e2.set(-Math.sin(ang) * sweepAngle, Math.cos(ang) * sweepAngle, 0).normalize();
  frameFromTangent(tang, new THREE.Vector3(0, 0, 1), rollFn(u), outW, outN);
}

const Z_UP = new THREE.Vector3(0, 0, 1);
const Y_UP = new THREE.Vector3(0, 1, 0);

/**
 * Generates an open or closed ribbon directly from a smooth CatmullRomCurve3 using
 * explicit reference-up + smooth roll angle (zero Frenet twist flips).
 */
function buildCurveRibbon(
  curve: THREE.CatmullRomCurve3,
  refUp: THREE.Vector3,
  opts: {
    uSegments: number;
    vSegments?: number;
    halfWidth: number;
    halfThickness: number;
    superPower?: number;
    closed: boolean;
    halfTwist?: boolean;
    rollFn?: (u: number) => number;
    widthScale?: (u: number) => number;
  }
): THREE.BufferGeometry {
  const rollFn = opts.rollFn ?? (() => 0);
  return buildSculptedRibbonGeometry({
    uSegments: opts.uSegments,
    vSegments: opts.vSegments,
    halfWidth: opts.halfWidth,
    halfThickness: opts.halfThickness,
    superPower: opts.superPower ?? 3.4,
    closed: opts.closed,
    halfTwist: opts.halfTwist,
    widthScale: opts.widthScale,
    sample: (u, outPos, outW, outN) => {
      const clampedU = opts.closed ? u % 1 : Math.max(0, Math.min(1, u));
      curve.getPoint(clampedU, outPos);
      curve.getTangent(clampedU, _e2);
      frameFromTangent(_e2, refUp, rollFn(u), outW, outN);
    },
  });
}

export interface BuiltRibbonSculpture {
  group: THREE.Group;
  geometries: THREE.BufferGeometry[];
  subGroups: Array<{ node: THREE.Object3D; rateX: number; rateY: number; rateZ: number }>;
  baseRot: { x: number; y: number; z: number };
  spinRate: { x: number; y: number; z: number };
  floatAmp: number;
  scrollTiltNode: THREE.Object3D;
  scrollTiltBase: { x: number; y: number; z: number };
  visualSpan: number;
  verticalSpan: number;
  depthSpan: number;
  opticalScale: number;
  mobileWidthFraction: number;
  mobileMaxAspect: number;
  tabletWidthFraction: number;
  desktopWidthFraction: number;
  desktopMaxPx: number;
  desktopScaleBoost: number;
}

/**
 * Restrained one-time optical perceived-size correction factors per sculpture (01–10)
 * calibrated from measured vertex-projected bounding boxes and silhouette fill ratios.
 * Preserves aspect ratio, geometry, orientation, and animation scale untouched.
 */
const OPTICAL_PERCEIVED_SCALE: Record<PrincipleSculptureKey, number> = {
  p01: 0.92, // Dense intersecting double orbits (fill 0.532, aspect 1.02)
  p02: 1.08, // Horizontal S-wave (fill 0.394, aspect 1.89)
  p03: 0.97, // Open 270° crescent arc (fill 0.319, aspect 0.95)
  p04: 0.97, // Ascending helical spiral (fill 0.318, aspect 1.06)
  p05: 1.12, // Wide folded horizontal ribbon (fill 0.445, aspect 2.21)
  p06: 0.96, // Two mirrored curved ribbons (fill 0.411, aspect 0.93)
  p07: 1.01, // Tall rounded-square loop frame (fill 0.320, aspect 0.87)
  p08: 1.06, // Three thin radial arcs framing open space (fill 0.176, aspect 1.03)
  p09: 1.05, // Horizontal loop + resolved line (fill 0.503, aspect 1.93)
  p10: 1.02, // Horizontal infinity ribbon (fill 0.486, aspect 1.68)
};

/**
 * Constructs one semantic sculpted flat obsidian ribbon sculpture for Principles 01–10.
 * Every single geometry uses the exact same flat bevelled superellipse ribbon grammar
 * as the Hero Obsidian Möbius Ribbon (zero round tubular pipes).
 */
export function buildRibbonSculpture(
  key: PrincipleSculptureKey,
  material: THREE.MeshPhysicalMaterial
): BuiltRibbonSculpture {
  const group = new THREE.Group();
  const pivot = new THREE.Group();
  group.add(pivot);

  const geometries: THREE.BufferGeometry[] = [];
  const subGroups: BuiltRibbonSculpture['subGroups'] = [];

  let baseTilt = { x: -0.32, y: 0.24, z: -0.08 };
  let spinRate = { x: 0.012, y: 0.075, z: 0.008 };
  let floatAmp = 0.048;

  switch (key) {
    case 'p01': {
      // 01 — Semesta (Universe): Two wide, intersecting concentric orbital ribbons
      // tilted at contrasting 3/4 angles.
      const outerGeo = buildSculptedRibbonGeometry({
        uSegments: 168,
        vSegments: 32,
        halfWidth: 0.27,
        halfThickness: 0.032,
        superPower: 3.4,
        closed: true,
        sample: (u, outPos, outW, outN) => {
          sampleCircularArc(1.12, 0, Math.PI * 2, () => Math.PI * 0.5, u, outPos, outW, outN);
        },
      });
      const innerGeo = buildSculptedRibbonGeometry({
        uSegments: 168,
        vSegments: 32,
        halfWidth: 0.25,
        halfThickness: 0.032,
        superPower: 3.4,
        closed: true,
        sample: (u, outPos, outW, outN) => {
          sampleCircularArc(1.03, 0, Math.PI * 2, () => Math.PI * 0.5, u, outPos, outW, outN);
        },
      });
      geometries.push(outerGeo, innerGeo);

      const orbitA = new THREE.Mesh(outerGeo, material);
      orbitA.rotation.set(0.72, 0.38, -0.32);
      pivot.add(orbitA);

      const orbitB = new THREE.Mesh(innerGeo, material);
      orbitB.rotation.set(-0.62, -0.44, 0.78);
      pivot.add(orbitB);

      subGroups.push(
        { node: orbitA, rateX: 0.018, rateY: 0.095, rateZ: -0.012 },
        { node: orbitB, rateX: -0.022, rateY: -0.072, rateZ: 0.016 }
      );

      baseTilt = { x: -0.18, y: 0.16, z: -0.06 };
      spinRate = { x: 0.0, y: 0.045, z: 0.0 };
      floatAmp = 0.046;
      break;
    }

    case 'p02': {
      // 02 — Kehidupan (Life): A single broad, fluid S-wave ribbon shifting gracefully
      // in tilt from left to right.
      const pts: THREE.Vector3[] = [];
      const steps = 48;
      for (let i = 0; i <= steps; i += 1) {
        const u = i / steps;
        const s = u * 2 - 1; // -1..1
        const x = s * 1.32;
        const y = Math.sin(s * Math.PI * 0.88) * 0.58;
        const z = Math.sin(u * Math.PI * 2 - Math.PI * 0.5) * 0.34;
        pts.push(new THREE.Vector3(x, y, z));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const geo = buildCurveRibbon(curve, Z_UP, {
        uSegments: 168,
        vSegments: 32,
        halfWidth: 0.36,
        halfThickness: 0.036,
        superPower: 3.4,
        closed: false,
        rollFn: (u) => -0.82 + smooth01(u) * 1.64,
      });
      geo.center();
      geometries.push(geo);

      const mesh = new THREE.Mesh(geo, material);
      pivot.add(mesh);
      subGroups.push({ node: mesh, rateX: 0.0, rateY: 0.0, rateZ: 0.0 });

      baseTilt = { x: -0.22, y: 0.24, z: -0.08 };
      spinRate = { x: 0.014, y: 0.068, z: 0.008 };
      floatAmp = 0.05;
      break;
    }

    case 'p03': {
      // 03 — Kefanaan (Impermanence): An incomplete, open 270-degree crescent ribbon arc
      // with clean cut ends symbolizing finite time.
      const startAngle = Math.PI * 0.42;
      const sweepAngle = Math.PI * 1.5; // Exact 270°
      const arcGeo = buildSculptedRibbonGeometry({
        uSegments: 156,
        vSegments: 32,
        halfWidth: 0.33,
        halfThickness: 0.034,
        superPower: 3.4,
        closed: false,
        sample: (u, outPos, outW, outN) => {
          sampleCircularArc(
            1.05,
            startAngle,
            sweepAngle,
            (t) => Math.PI * 0.5 + (t - 0.5) * 0.35,
            u,
            outPos,
            outW,
            outN
          );
        },
      });
      geometries.push(arcGeo);

      const mesh = new THREE.Mesh(arcGeo, material);
      pivot.add(mesh);

      baseTilt = { x: -0.52, y: 0.28, z: -0.14 };
      spinRate = { x: 0.012, y: 0.062, z: 0.012 };
      floatAmp = 0.048;
      break;
    }

    case 'p04': {
      // 04 — Harapan (Hope): A smooth, upward-ascending 1.5-turn helical ribbon spiral.
      const pts: THREE.Vector3[] = [];
      const steps = 96;
      const turns = 1.5;
      for (let i = 0; i <= steps; i += 1) {
        const u = i / steps;
        const theta = u * Math.PI * 2 * turns - Math.PI * 0.25;
        const radius = 1.0 - u * 0.26; // Gently tapers upward in aspiration
        const y = (u - 0.5) * 2.02;
        pts.push(new THREE.Vector3(Math.cos(theta) * radius, y, Math.sin(theta) * radius));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      const geo = buildCurveRibbon(curve, Y_UP, {
        uSegments: 196,
        vSegments: 32,
        halfWidth: 0.24,
        halfThickness: 0.03,
        superPower: 3.4,
        closed: false,
        rollFn: () => 0.16,
      });
      geo.center();
      geometries.push(geo);

      const mesh = new THREE.Mesh(geo, material);
      pivot.add(mesh);
      subGroups.push({ node: mesh, rateX: 0, rateY: 0.085, rateZ: 0 });

      baseTilt = { x: 0.24, y: -0.18, z: -0.06 };
      spinRate = { x: 0.0, y: 0.035, z: 0.0 };
      floatAmp = 0.05;
      break;
    }

    case 'p05': {
      // 05 — Keteguhan (Perseverance): A sculpted ribbon with a single decisive fold
      // in the center that continues forward steadily.
      const pts: THREE.Vector3[] = [
        new THREE.Vector3(-1.38, -0.34, 0.28),
        new THREE.Vector3(-0.78, -0.14, 0.14),
        new THREE.Vector3(-0.18, 0.08, -0.02),
        // Decisive central folded switchback / crest
        new THREE.Vector3(0.18, 0.22, -0.18),
        new THREE.Vector3(0.02, 0.58, 0.04),
        new THREE.Vector3(-0.22, 0.24, 0.28),
        // Steady resolute continuation forward
        new THREE.Vector3(0.28, 0.18, 0.16),
        new THREE.Vector3(0.84, 0.28, -0.06),
        new THREE.Vector3(1.4, 0.4, -0.26),
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.45);
      const geo = buildCurveRibbon(curve, Z_UP, {
        uSegments: 200,
        vSegments: 32,
        halfWidth: 0.3,
        halfThickness: 0.034,
        superPower: 3.4,
        closed: false,
        rollFn: (u) => {
          // Smooth crisp bank through the central fold then settles flat moving forward
          const foldBank = Math.sin(smooth01(Math.max(0, Math.min(1, (u - 0.22) / 0.56))) * Math.PI);
          return -0.35 + foldBank * 1.15;
        },
      });
      geo.center();
      geometries.push(geo);

      const mesh = new THREE.Mesh(geo, material);
      pivot.add(mesh);

      baseTilt = { x: -0.28, y: 0.34, z: -0.1 };
      spinRate = { x: 0.012, y: 0.058, z: 0.008 };
      floatAmp = 0.046;
      break;
    }

    case 'p06': {
      // 06 — Manusia (Humanity): Two harmonious, mirrored curved ribbons facing each other
      // with balanced negative space between them.
      const makeHalfCurve = (sign: 1 | -1) => {
        const pts: THREE.Vector3[] = [];
        const steps = 40;
        for (let i = 0; i <= steps; i += 1) {
          const u = i / steps;
          const s = u * 2 - 1; // -1..1
          const arch = Math.cos(s * Math.PI * 0.5);
          // Mirrored facing curves framing a balanced central lens of negative space
          const x = sign * (0.34 + (1 - arch) * 0.62);
          const y = s * 1.06;
          const z = sign * Math.sin(s * Math.PI) * 0.22;
          pts.push(new THREE.Vector3(x, y, z));
        }
        return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
      };

      const leftGeo = buildCurveRibbon(makeHalfCurve(-1), Z_UP, {
        uSegments: 140,
        vSegments: 32,
        halfWidth: 0.29,
        halfThickness: 0.032,
        superPower: 3.4,
        closed: false,
        rollFn: (u) => -0.68 + Math.sin(u * Math.PI) * 0.32,
      });
      const rightGeo = buildCurveRibbon(makeHalfCurve(1), Z_UP, {
        uSegments: 140,
        vSegments: 32,
        halfWidth: 0.29,
        halfThickness: 0.032,
        superPower: 3.4,
        closed: false,
        rollFn: (u) => 0.68 - Math.sin(u * Math.PI) * 0.32,
      });
      geometries.push(leftGeo, rightGeo);

      const leftMesh = new THREE.Mesh(leftGeo, material);
      const rightMesh = new THREE.Mesh(rightGeo, material);
      pivot.add(leftMesh, rightMesh);

      baseTilt = { x: -0.22, y: 0.26, z: -0.06 };
      spinRate = { x: 0.012, y: 0.068, z: 0.008 };
      floatAmp = 0.048;
      break;
    }

    case 'p07': {
      // 07 — Tanggung Jawab (Responsibility): A solid, architectural rounded-square
      // closed ribbon frame tilted at a 3/4 perspective.
      const halfSpan = 0.98;
      const cornerN = 5.4; // Crisp architectural rounded square (superellipse)
      const frameGeo = buildSculptedRibbonGeometry({
        uSegments: 196,
        vSegments: 32,
        halfWidth: 0.27,
        halfThickness: 0.036,
        superPower: 3.6,
        closed: true,
        sample: (u, outPos, outW, outN) => {
          const theta = u * Math.PI * 2;
          const ct = Math.cos(theta);
          const st = Math.sin(theta);
          const p = 2 / cornerN;
          const x = Math.sign(ct) * Math.pow(Math.abs(ct), p) * halfSpan;
          const y = Math.sign(st) * Math.pow(Math.abs(st), p) * halfSpan;
          outPos.set(x, y, 0);
          // Numerical tangent for crisp corner normal
          const eps = 0.001;
          const t1 = (u + eps) * Math.PI * 2;
          const c1 = Math.cos(t1);
          const s1 = Math.sin(t1);
          const x1 = Math.sign(c1) * Math.pow(Math.abs(c1), p) * halfSpan;
          const y1 = Math.sign(s1) * Math.pow(Math.abs(s1), p) * halfSpan;
          const tang = _e2.set(x1 - x, y1 - y, 0).normalize();
          frameFromTangent(tang, Z_UP, Math.PI * 0.5, outW, outN);
        },
      });
      geometries.push(frameGeo);

      const mesh = new THREE.Mesh(frameGeo, material);
      pivot.add(mesh);

      baseTilt = { x: -0.44, y: 0.58, z: -0.14 };
      spinRate = { x: 0.01, y: 0.056, z: 0.006 };
      floatAmp = 0.044;
      break;
    }

    case 'p08': {
      // 08 — Kebijaksanaan (Wisdom): Three thin, balanced ribbon arcs framing a clear
      // central focal point.
      const arcSweep = THREE.MathUtils.degToRad(90);
      const radius = 1.02;
      const tiltOffsets = [
        { x: 0.16, y: -0.08, z: 0 },
        { x: -0.12, y: 0.16, z: (Math.PI * 2) / 3 },
        { x: 0.08, y: 0.14, z: (Math.PI * 4) / 3 },
      ];
      const arcGeo = buildSculptedRibbonGeometry({
        uSegments: 84,
        vSegments: 28,
        halfWidth: 0.145,
        halfThickness: 0.025,
        superPower: 3.4,
        closed: false,
        sample: (u, outPos, outW, outN) => {
          sampleCircularArc(radius, -arcSweep * 0.5, arcSweep, () => Math.PI * 0.5, u, outPos, outW, outN);
        },
      });
      geometries.push(arcGeo);

      const arcsPivot = new THREE.Group();
      tiltOffsets.forEach((rot) => {
        const arcMesh = new THREE.Mesh(arcGeo, material);
        arcMesh.rotation.set(rot.x, rot.y, rot.z);
        arcsPivot.add(arcMesh);
      });
      pivot.add(arcsPivot);
      subGroups.push({
        node: arcsPivot,
        rateX: 0,
        rateY: 0,
        rateZ: 0.055,
      });

      baseTilt = { x: -0.34, y: 0.24, z: -0.12 };
      spinRate = { x: 0.01, y: 0.048, z: 0.0 };
      floatAmp = 0.046;
      break;
    }

    case 'p09': {
      // 09 — Pemecahan Masalah (Problem Solving): A single looped ribbon curve that cleanly
      // unwinds into a straight, resolved path.
      const pts: THREE.Vector3[] = [
        // Entry approaching loop from lower-left
        new THREE.Vector3(-1.38, -0.34, 0.22),
        new THREE.Vector3(-0.78, -0.26, 0.26),
        // Clean single sculptural over-under loop
        new THREE.Vector3(-0.22, -0.12, 0.26),
        new THREE.Vector3(-0.08, 0.42, 0.12),
        new THREE.Vector3(-0.48, 0.72, -0.1),
        new THREE.Vector3(-0.84, 0.36, -0.24),
        new THREE.Vector3(-0.42, -0.18, -0.22),
        // Smooth unwinding transition into resolved straight horizontal trajectory
        new THREE.Vector3(0.24, -0.18, -0.08),
        new THREE.Vector3(0.84, -0.12, 0.0),
        new THREE.Vector3(1.42, -0.1, 0.04),
      ];
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);
      const geo = buildCurveRibbon(curve, Z_UP, {
        uSegments: 210,
        vSegments: 32,
        halfWidth: 0.25,
        halfThickness: 0.031,
        superPower: 3.4,
        closed: false,
        rollFn: (u) => {
          // Slight expressive tilt through the loop, settling crisp & horizontal on the resolved path
          const unwind = 1 - smooth01(Math.max(0, Math.min(1, (u - 0.58) / 0.36)));
          return Math.sin(u * Math.PI * 2.2) * 0.42 * unwind;
        },
      });
      geo.center();
      geometries.push(geo);

      const mesh = new THREE.Mesh(geo, material);
      pivot.add(mesh);

      baseTilt = { x: -0.32, y: 0.26, z: -0.06 };
      spinRate = { x: 0.012, y: 0.06, z: 0.008 };
      floatAmp = 0.048;
      break;
    }

    case 'p10': {
      // 10 — Warisan (Legacy): A sculpted horizontal figure-eight (∞) infinity ribbon
      // with a seamless 180° Möbius half-twist, echoing the Hero Möbius strip to close the arc.
      const geo = buildSculptedRibbonGeometry({
        uSegments: 204,
        vSegments: 32,
        halfWidth: 0.27,
        halfThickness: 0.034,
        superPower: 3.4,
        closed: true,
        halfTwist: true,
        sample: (u, outPos, outW, outN) => {
          const t = u * Math.PI * 2;
          const denom = 1 + 0.24 * Math.sin(t) * Math.sin(t);
          const x = (1.32 * Math.cos(t)) / denom;
          const y = (0.76 * Math.sin(t) * Math.cos(t)) / denom * 1.42;
          // Gentle over-under crossing in Z prevents self-intersection at the center
          const z = Math.sin(t) * 0.26;
          outPos.set(x, y, z);

          const eps = 0.002;
          const t1 = t + eps * Math.PI * 2;
          const d1 = 1 + 0.24 * Math.sin(t1) * Math.sin(t1);
          const x1 = (1.32 * Math.cos(t1)) / d1;
          const y1 = (0.76 * Math.sin(t1) * Math.cos(t1)) / d1 * 1.42;
          const z1 = Math.sin(t1) * 0.26;
          const tang = _e2.set(x1 - x, y1 - y, z1 - z).normalize();

          // Seamless 180° half-twist across the full 2π infinity loop (matches Hero Möbius)
          frameFromTangent(tang, Z_UP, t * 0.5 + 0.35, outW, outN);
        },
      });
      geo.center();
      geometries.push(geo);

      const mesh = new THREE.Mesh(geo, material);
      pivot.add(mesh);

      baseTilt = { x: -0.42, y: 0.26, z: -0.1 };
      spinRate = { x: 0.012, y: 0.068, z: 0.008 };
      floatAmp = 0.048;
      break;
    }
  }

  pivot.rotation.set(baseTilt.x, baseTilt.y, baseTilt.z);
  pivot.updateMatrixWorld(true);

  // Strict one-time Box3 normalization (exact vertex extents in rotated space)
  // so every sculpture (01–10) shares identical uniform maxDim = 2.84 with zero variation
  // between wide shapes (10 Infinity) and compact shapes (04, 05, 09).
  for (let i = 0; i < geometries.length; i++) {
    const g = geometries[i];
    g.computeBoundingBox();
    g.computeBoundingSphere();
  }

  const vtxBox = new THREE.Box3();
  const _vtx = new THREE.Vector3();
  pivot.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const posAttr = child.geometry.attributes.position;
      if (posAttr) {
        for (let i = 0; i < posAttr.count; i++) {
          _vtx.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld);
          vtxBox.expandByPoint(_vtx);
        }
      } else {
        vtxBox.expandByObject(child);
      }
    }
  });

  const boxSize = new THREE.Vector3();
  vtxBox.getSize(boxSize);
  const maxDim = Math.max(boxSize.x, boxSize.y, boxSize.z, 1e-4);
  const TARGET_WORLD_SIZE = 2.84;
  const normScale = TARGET_WORLD_SIZE / maxDim;
  pivot.scale.setScalar(normScale);
  pivot.updateMatrixWorld(true);

  // Recompute TRUE front-facing projected silhouette extents (fov=34, camZ=8.4)
  // after one-time maxDim normalization so portrait & horizontal sculptures
  // share accurate X/Y visual bounds without distorting aspect ratio.
  const REF_CAM_Z = 8.4;
  let minProjX = Infinity;
  let maxProjX = -Infinity;
  let minProjY = Infinity;
  let maxProjY = -Infinity;
  pivot.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      const posAttr = child.geometry.attributes.position;
      if (posAttr) {
        for (let i = 0; i < posAttr.count; i++) {
          _vtx.fromBufferAttribute(posAttr, i).applyMatrix4(child.matrixWorld);
          const persp = REF_CAM_Z / Math.max(REF_CAM_Z - _vtx.z, 0.5);
          const px = _vtx.x * persp;
          const py = _vtx.y * persp;
          if (px < minProjX) minProjX = px;
          if (px > maxProjX) maxProjX = px;
          if (py < minProjY) minProjY = py;
          if (py > maxProjY) maxProjY = py;
        }
      }
    }
  });

  const trueVisualWidth =
    Number.isFinite(minProjX) && maxProjX > minProjX
      ? maxProjX - minProjX
      : Math.max(boxSize.x * normScale, 1.0);
  const trueVisualHeight =
    Number.isFinite(minProjY) && maxProjY > minProjY
      ? maxProjY - minProjY
      : Math.max(boxSize.y * normScale, 1.0);
  const trueDepth = Math.max(boxSize.z * normScale, 0.5);
  const opticalScale = OPTICAL_PERCEIVED_SCALE[key] ?? 1.0;

  return {
    group,
    geometries,
    subGroups,
    baseRot: { x: 0, y: 0, z: 0 },
    spinRate,
    floatAmp,
    scrollTiltNode: pivot,
    scrollTiltBase: baseTilt,
    visualSpan: trueVisualWidth,
    verticalSpan: trueVisualHeight,
    depthSpan: trueDepth,
    opticalScale,
    mobileWidthFraction: 0.72,
    mobileMaxAspect: 1.0,
    tabletWidthFraction: 0.62,
    desktopWidthFraction: 0.65,
    desktopMaxPx: 560,
    desktopScaleBoost: 1.0,
  };
}
