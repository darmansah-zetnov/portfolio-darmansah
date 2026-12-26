import * as THREE from 'three';

export interface ObsidianMobiusRig {
  group: THREE.Group;
  ribbonMesh: THREE.Mesh;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshPhysicalMaterial;
  envMap: THREE.Texture;
  dispose: () => void;
}

/**
 * Generates a high-contrast dark-studio PMREM environment tuned for liquid obsidian
 * (#06060b, metalness 0.92, roughness 0.14, clearcoat 1.0). Combines a deep indigo-violet
 * ambient dome with broad electric-violet (#9333EA), vivid-purple (#A855F7), lavender
 * (#C084FC), and crisp cool-white reflection banks so purple light flows continuously
 * along the twisted edges and inner curve of the Möbius ribbon against pure #000000 OLED.
 */
function createStudioMobiusEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#130b26');

  const panels: Array<{
    pos: [number, number, number];
    size: [number, number];
    color: string;
    intensity: number;
  }> = [
    // Broad front-left cool-white softbox sweeping across the glossy half-twist curve
    { pos: [-4.4, 5.4, 5.6], size: [4.2, 8.6], color: '#F5F5F7', intensity: 4.5 },
    // Elevated silver-white / soft-lavender top-rim strip for the tilted upper arch
    { pos: [0.0, 7.2, 3.8], size: [7.8, 1.8], color: '#F5F3FF', intensity: 5.8 },
    // Crisp high silver ribbon carving liquid mirror streaks across the right fold
    { pos: [2.8, 5.2, 5.4], size: [1.3, 9.5], color: '#FFFFFF', intensity: 5.8 },
    // Wide left electric-violet reflection wall (#9333EA)
    { pos: [-7.2, 0.8, 1.4], size: [8.4, 12.0], color: '#9333EA', intensity: 5.6 },
    // Wide right vivid-purple reflection wall (#A855F7) lighting the left inner bowl
    { pos: [7.4, -0.8, 2.0], size: [8.6, 12.0], color: '#A855F7', intensity: 5.6 },
    // Behind-left intense violet silhouette rim bank
    { pos: [-5.4, 2.4, -4.8], size: [6.4, 11.5], color: '#9333EA', intensity: 6.8 },
    // Behind-right intense purple silhouette rim bank
    { pos: [5.4, -1.2, -4.8], size: [6.4, 11.5], color: '#A855F7', intensity: 6.4 },
    // Overhead soft lavender arc uniting the upper sweep of the loop
    { pos: [0.0, 7.8, -0.2], size: [11.5, 5.2], color: '#C084FC', intensity: 4.8 },
    // Deep violet lower bounce illuminating the underside and inner curve
    { pos: [0.0, -6.8, 3.2], size: [10.4, 5.4], color: '#7C3AED', intensity: 4.1 },
    // Direct front subtle indigo fill keeping the central face sculptural & dimensional
    { pos: [-0.6, 0.2, 8.4], size: [6.2, 6.2], color: '#2E1065', intensity: 2.9 },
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

  const rt = pmrem.fromScene(envScene, 0.025);
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  pmrem.dispose();

  return rt.texture;
}

/**
 * Generates a thick, solid, watertight parametric 3D Möbius ribbon BufferGeometry:
 * - 160 radial segments sweeping a full 2π loop with a seamless 180° (π) half-twist.
 * - Bevelled superellipse cross-section (flat broad faces curving smoothly into
 *   rounded sculptural edges) so specular highlights glide continuously along the twist.
 * - Exact seam-normal welding pairing (u=0, j) with (u=2π, (j + M/2) % M) so the
 *   non-orientable loop has zero visible seam under mirror-gloss clearcoat lighting.
 */
function buildSculptedMobiusGeometry(): THREE.BufferGeometry {
  const majorRadius = 1.65;
  const halfWidth = 0.78; // +20% wider sculptural band matching 07:48 reference
  const halfThickness = 0.05; // +25% fuller cross-sectional thickness (~0.10 total)
  const uSegments = 160;
  const vSegments = 36; // Must be even so half-twist seam aligns exact vertex-to-vertex
  const superPower = 3.4; // Fuller rounded bevel rims catching crisp silver-purple specular highlights
  const exponent = 2.0 / superPower;

  // Precompute symmetric rounded-bevel cross-section (a = across width, b = across thickness)
  const crossSection: Array<[number, number]> = [];
  for (let j = 0; j < vSegments; j += 1) {
    const theta = (j / vSegments) * Math.PI * 2;
    const ct = Math.cos(theta);
    const st = Math.sin(theta);
    const a = Math.sign(ct) * Math.pow(Math.abs(ct), exponent) * halfWidth;
    const b = Math.sign(st) * Math.pow(Math.abs(st), exponent) * halfThickness;
    crossSection.push([a, b]);
  }

  const stride = vSegments + 1;
  const positions: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= uSegments; i += 1) {
    const u = (i / uSegments) * Math.PI * 2;
    const cu = Math.cos(u);
    const su = Math.sin(u);
    const halfU = u * 0.5;
    const ch = Math.cos(halfU);
    const sh = Math.sin(halfU);

    // Centerline in XZ plane
    const cx = majorRadius * cu;
    const cz = majorRadius * su;

    // Local orthonormal frame rotating by 180° (π) across the 2π loop
    // Width axis w = cos(u/2) * e_r + sin(u/2) * e_y
    const wx = ch * cu;
    const wy = sh;
    const wz = ch * su;

    // Thickness axis n = -sin(u/2) * e_r + cos(u/2) * e_y
    const nx = -sh * cu;
    const ny = ch;
    const nz = -sh * su;

    for (let j = 0; j <= vSegments; j += 1) {
      const [a, b] = crossSection[j % vSegments];
      positions.push(
        cx + a * wx + b * nx,
        a * wy + b * ny,
        cz + a * wz + b * nz
      );
    }
  }

  // Verified outward-facing winding: (p01 - p00) × (p10 - p00) points strictly outward
  for (let i = 0; i < uSegments; i += 1) {
    for (let j = 0; j < vSegments; j += 1) {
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
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld cross-section seam normals (j=0 and j=vSegments) along every radial ring
  const norm = geo.attributes.normal as THREE.BufferAttribute;
  const nA = new THREE.Vector3();
  const nB = new THREE.Vector3();

  for (let i = 0; i <= uSegments; i += 1) {
    const iStart = i * stride;
    const iEnd = iStart + vSegments;
    nA.fromBufferAttribute(norm, iStart);
    nB.fromBufferAttribute(norm, iEnd);
    nA.add(nB).normalize();
    norm.setXYZ(iStart, nA.x, nA.y, nA.z);
    norm.setXYZ(iEnd, nA.x, nA.y, nA.z);
  }

  // Weld the non-orientable Möbius seam normals (i=0, j) <-> (i=uSegments, (j + vSegments/2) % vSegments)
  const halfV = vSegments / 2;
  for (let j = 0; j < vSegments; j += 1) {
    const idxStart = j;
    const idxEnd = uSegments * stride + ((j + halfV) % vSegments);
    nA.fromBufferAttribute(norm, idxStart);
    nB.fromBufferAttribute(norm, idxEnd);
    nA.add(nB).normalize();
    norm.setXYZ(idxStart, nA.x, nA.y, nA.z);
    norm.setXYZ(idxEnd, nA.x, nA.y, nA.z);
  }

  // Keep duplicated end-column normals synchronized after loop seam weld
  for (const i of [0, uSegments]) {
    const iStart = i * stride;
    const iEnd = iStart + vSegments;
    norm.setXYZ(iEnd, norm.getX(iStart), norm.getY(iStart), norm.getZ(iStart));
  }

  norm.needsUpdate = true;

  // Rotate loop upright into the XY plane so it faces the camera wide-open
  // with the signature half-twist positioned cleanly on the front-lower curve
  geo.rotateX(Math.PI / 2);

  geo.computeBoundingSphere();
  geo.computeBoundingBox();

  return geo;
}

/**
 * Builds the thick, sculpted solid 3D Obsidian Möbius Ribbon:
 * - Watertight bevelled parametric ribbon (160 radial segments, seamless half-twist).
 * - Dark liquid-obsidian MeshPhysicalMaterial (#06060b, metalness 0.92, roughness 0.14,
 *   clearcoat 1.0, clearcoatRoughness 0.06) catching electric-purple studio reflections.
 */
export function buildObsidianMobiusRibbon(
  renderer: THREE.WebGLRenderer
): ObsidianMobiusRig {
  const group = new THREE.Group();
  group.name = 'obsidian-mobius-ribbon-group';

  const envMap = createStudioMobiusEnv(renderer);
  const geometry = buildSculptedMobiusGeometry();
  const material = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#06060b'),
    metalness: 0.92,
    roughness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    ior: 1.72,
    flatShading: false,
    envMap,
    envMapIntensity: 1.85,
    transparent: false,
    depthWrite: true,
    wireframe: false,
    side: THREE.FrontSide,
  });

  const ribbonMesh = new THREE.Mesh(geometry, material);
  ribbonMesh.name = 'obsidian-mobius-ribbon';
  // Tilted 33° backward oval perspective matching the 07:48 reference screenshot,
  // with the pinched Möbius fold cleanly framed on the right side (3 o'clock)
  ribbonMesh.rotation.set(-0.58, 0.28, -0.35);
  ribbonMesh.scale.setScalar(1.15);
  group.add(ribbonMesh);

  const dispose = () => {
    geometry.dispose();
    material.dispose();
    envMap.dispose();
  };

  return { group, ribbonMesh, geometry, material, envMap, dispose };
}
