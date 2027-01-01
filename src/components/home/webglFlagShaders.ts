import type { ThemeMode } from '../../context/ThemeContext';

/**
 * GLSL ES 3.00 vertex shader for top-anchored, bottom-weighted hanging sheet physics:
 * - Top edge (uv.y = 1.0) remains strictly straight, anchored, and parallel to upper brackets
 * - Displacement increases smoothly toward the bottom (uv.y = 0.0) via pow(1.0 - uv.y, 1.8)
 *   so the lower half and bottom corners sway organically at rest and trail smoothly on drag
 * - Real-time analytical finite-difference surface normals track every bottom fold smoothly
 */
export const FLAG_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uVelocity;
  uniform float uDragPhase;
  uniform float uWaveActive;

  out vec2 vUv;
  out vec3 vWorldPosition;
  out vec3 vNormalWorld;
  out float vBottomWeight;
  out float vDispZ;

  vec3 computeDisplacedLocal(vec2 sampleUv, out float outBottomWeight) {
    float centeredX = (sampleUv.x - 0.5) * 2.0; // -1..1
    float absX = abs(centeredX);
    float clampedVel = clamp(uVelocity, -1.0, 1.0);
    float absVel = abs(clampedVel);
    float motion = clamp(uWaveActive, 0.0, 1.0);

    // Top-anchored weighting: strictly 0.0 at top edge (uv.y = 1.0), 1.0 at bottom edge (uv.y = 0.0)
    float bottomWeight = pow(clamp(1.0 - sampleUv.y, 0.0, 1.0), 1.8);
    outBottomWeight = bottomWeight;

    // 1. Gentle continuous idle breeze wave weighted strictly toward the free bottom edge
    // Adding uDragPhase shifts wave crests opposite swipe direction (uVelocity < 0 -> phase drops -> crest moves +X right)
    float idleWaveZ =
      (sin(sampleUv.x * 4.2 + uTime * 1.05 + uDragPhase * 0.85) * 0.018 +
       cos(sampleUv.x * 2.1 - uTime * 0.72 + uDragPhase * 0.45) * 0.012 +
       sin(uTime * 0.85 + sampleUv.y * 2.4) * 0.008) * bottomWeight * motion;

    // Subtle organic bottom-corner ripple curl
    float cornerFactor = smoothstep(0.38, 1.0, absX);
    float idleCornerZ = sin(uTime * 0.92 + centeredX * 1.6 + uDragPhase * 0.75) * 0.014 * cornerFactor * bottomWeight * motion;

    // 2. Dynamic velocity-driven lag & billowing fold on the free bottom half
    float dragBillowZ = -sin(sampleUv.x * 3.14159265) * absVel * 0.064 * bottomWeight * motion;
    float dragRippleZ = sin(sampleUv.x * 3.8 + uTime * 1.35 + uDragPhase * 2.1) * uAmplitude * 1.55 * bottomWeight * motion;
    float dragTiltZ = centeredX * (-clampedVel * 0.040) * bottomWeight * motion;

    // Natural horizontal trailing lag & slight vertical hem lift opposite swipe direction
    float hemLagX = -clampedVel * 0.032 * bottomWeight * motion;
    float hemWaveX = sin(sampleUv.x * 3.14159265 + uTime * 0.9 + uDragPhase * 0.65) * 0.006 * bottomWeight * motion;
    float hemLiftY = (absVel * 0.016 * motion + 0.004 * (0.5 + 0.5 * sin(sampleUv.x * 4.2 + uTime * 1.05 + uDragPhase * 0.85))) * bottomWeight;

    vec3 basePos = vec3(
      (sampleUv.x - 0.5) * 1.414,
      (sampleUv.y - 0.5) * 1.0,
      0.0
    );
    basePos.x += hemLagX + hemWaveX;
    basePos.y += hemLiftY;
    basePos.z += idleWaveZ + idleCornerZ + dragBillowZ + dragRippleZ + dragTiltZ;
    return basePos;
  }

  void main() {
    vUv = uv;

    float bottomWeight = 0.0;
    vec3 displaced = computeDisplacedLocal(uv, bottomWeight);

    // Exact smooth finite-difference surface normal following the top-anchored wave folds
    float eps = 0.008;
    float dummyW = 0.0;
    vec3 posR = computeDisplacedLocal(vec2(min(1.0, uv.x + eps), uv.y), dummyW);
    vec3 posL = computeDisplacedLocal(vec2(max(0.0, uv.x - eps), uv.y), dummyW);
    vec3 posU = computeDisplacedLocal(vec2(uv.x, min(1.0, uv.y + eps)), dummyW);
    vec3 posD = computeDisplacedLocal(vec2(uv.x, max(0.0, uv.y - eps)), dummyW);

    vec3 tangent = normalize(posR - posL);
    vec3 bitangent = normalize(posU - posD);
    vec3 localNormal = normalize(cross(tangent, bitangent));
    if (localNormal.z < 0.0) {
      localNormal = -localNormal;
    }

    vec3 finalLocal = position + (displaced - vec3((uv.x - 0.5) * 1.414, (uv.y - 0.5) * 1.0, 0.0));
    vec4 worldPosition = modelMatrix * vec4(finalLocal, 1.0);

    vWorldPosition = worldPosition.xyz;
    vNormalWorld = normalize(mat3(modelMatrix) * localNormal);
    vBottomWeight = bottomWeight;
    vDispZ = displaced.z;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/**
 * GLSL ES 3.00 fragment shader synchronized with top-anchored bottom-weighted folds:
 * - Soft directional studio key light (top-left) illuminates convex bottom ridges and
 *   casts delicate neutral fold shadows in concave troughs receding away from light
 * - Dynamic satin specular sheen follows surface slope & horizontal drag velocity
 * - Adaptive glare-free clamping keeps dark and white certificate ink crisp & legible
 * - Clean bright borders with razor-thin (1-2px) edge RGB chromatic aberration
 * - Pure monochrome grayscale transition for flanking neighbor previews
 * - Accurate linear-to-sRGB IEC 61966-2-1 output matching SRGBColorSpace textures
 */
export const FLAG_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uWaveActive;
  uniform float uFocus;
  uniform float uVelocity;
  uniform float uChroma;
  uniform float uSoftness;

  in vec2 vUv;
  in vec3 vWorldPosition;
  in vec3 vNormalWorld;
  in float vBottomWeight;
  in float vDispZ;

  out vec4 fragColor;

  vec3 linearToSrgb(vec3 linear) {
    vec3 clamped = clamp(linear, 0.0, 1.0);
    vec3 low = clamped * 12.92;
    vec3 high = 1.055 * pow(clamped, vec3(1.0 / 2.4)) - 0.055;
    return mix(low, high, step(vec3(0.0031308), clamped));
  }

  vec3 sampleCrisp(sampler2D tex, vec2 uv) {
    return texture(tex, clamp(uv, vec2(0.0005), vec2(0.9995))).rgb;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float absX = abs(centered.x);
    float absY = abs(centered.y);
    float focusClamped = clamp(uFocus, 0.0, 1.0);
    float clampedVel = clamp(uVelocity, -1.0, 1.0);
    float absVel = abs(clampedVel);

    // Restrict RGB dispersion strictly to the very outer paper rim (1-2px clean optical fringe)
    float rimMaskX = smoothstep(0.78, 1.0, absX);
    float rimMaskY = smoothstep(0.82, 1.0, absY);
    float rimMask = clamp(max(rimMaskX, rimMaskY * 0.85), 0.0, 1.0);

    float velDirSign = clampedVel >= 0.0 ? 1.0 : -1.0;
    float chromaAmt = clamp((uChroma * (0.55 + 0.45 * absVel * uWaveActive)) * rimMask, 0.0, 0.0032);
    vec2 caOffset = vec2(chromaAmt * (absVel > 0.02 ? velDirSign : sign(centered.x + 0.0001)), 0.0);

    vec3 baseColor;
    if (chromaAmt > 0.00015) {
      float r = sampleCrisp(uMap, vUv + caOffset).r;
      float g = sampleCrisp(uMap, vUv).g;
      float b = sampleCrisp(uMap, vUv - caOffset).b;
      baseColor = vec3(r, g, b);
    } else {
      baseColor = sampleCrisp(uMap, vUv);
    }

    // Pure monochrome grayscale transition for flanking neighbor previews
    float luma = dot(baseColor, vec3(0.2126, 0.7152, 0.0722));
    vec3 color = mix(vec3(luma), baseColor, focusClamped);

    // --- 3D Studio Directional Lighting & Bottom-Fold Satin Sheen ---
    vec3 normal = normalize(vNormalWorld);
    if (normal.z < 0.0) normal = -normal;

    // Soft studio key light from top-left, subtly shifting angle as the hanging card swings
    vec3 keyLightDir = normalize(vec3(-0.42 + clampedVel * 0.22, 0.58, 0.84));
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    vec3 halfVec = normalize(keyLightDir + viewDir);

    // Relative slope keeps the flat anchored top edge strictly at neutral 1.0 brightness
    float flatNdl = dot(vec3(0.0, 0.0, 1.0), keyLightDir);
    float slopeDelta = dot(normal, keyLightDir) - flatNdl;

    float foldHighlight = clamp(slopeDelta, 0.0, 1.0) * 0.28;
    float foldShadow = clamp(-slopeDelta, 0.0, 1.0) * 0.22;
    float troughOcclusion = clamp(vDispZ * 1.65, -0.055, 0.032) * (0.2 + 0.8 * vBottomWeight);

    float diffuseScale = clamp(1.0 + foldHighlight - foldShadow + troughOcclusion, 0.86, 1.11);
    color *= diffuseScale;

    // Curved satin specular lobe riding naturally over the moving lower folds
    float normalSpec = pow(max(dot(normal, halfVec), 0.0001), 18.0);
    float baseFlatSpec = pow(max(dot(vec3(0.0, 0.0, 1.0), halfVec), 0.0001), 18.0);
    float curvedSpec = max(0.0, normalSpec - baseFlatSpec * 0.82);

    // Soft diagonal satin light ribbon moving gently across the lower hanging surface
    float sweepCenter = 0.5 + sin(uTime * 0.42) * 0.28 - clampedVel * 0.46;
    float diagCoord = vUv.x * 0.78 + (1.0 - vUv.y) * 0.22;
    float satinBand = exp(-pow((diagCoord - sweepCenter) / 0.26, 2.0));
    float satinStrength = (0.010 + absVel * 0.044 * uWaveActive) * satinBand * (0.25 + 0.75 * vBottomWeight);

    // Adaptive luminance guard prevents glare on white paper and milky lift on dark cards
    float paperLuma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    float glareGuard = mix(0.62, 0.84, 1.0 - paperLuma * 0.55);
    float foldSpecLift = curvedSpec * (0.085 + absVel * 0.115) * (0.2 + 0.8 * vBottomWeight);
    float totalSheen = clamp((foldSpecLift + satinStrength) * glareGuard, 0.0, 0.105);

    color += vec3(totalSheen) * (1.0 - color * 0.36);

    // Clean micro anti-aliased border (crisp bright edges, zero dark halo)
    float aaX = smoothstep(0.0, 0.0025, vUv.x) * smoothstep(1.0, 0.9975, vUv.x);
    float aaY = smoothstep(0.0, 0.0025, vUv.y) * smoothstep(1.0, 0.9975, vUv.y);
    float alpha = uOpacity * aaX * aaY;

    fragColor = vec4(linearToSrgb(color), alpha);
  }
`;

interface EngineeringCanvasLogo {
  srcLightBg: string;
  srcDarkBg: string;
  heightRatio: number;
  heightDarkRatio?: number;
}

const ENGINEERING_CERT_LOGOS: readonly EngineeringCanvasLogo[] = [
  { srcLightBg: '/assets/logos/isc2.svg', srcDarkBg: '/assets/logos/isc2-light.svg', heightRatio: 0.064 },
  { srcLightBg: '/assets/logos/comptia.svg', srcDarkBg: '/assets/logos/comptia.svg', heightRatio: 0.047 },
  { srcLightBg: '/assets/logos/cisco.svg', srcDarkBg: '/assets/logos/cisco.svg', heightRatio: 0.086 },
  { srcLightBg: '/assets/logos/ceh-emblem.png', srcDarkBg: '/assets/logos/ceh-emblem.png', heightRatio: 0.11 },
];

const ENGINEERING_ECO_LOGOS: readonly EngineeringCanvasLogo[] = [
  {
    srcLightBg: '/assets/logos/hackthebox.png',
    srcDarkBg: '/assets/logos/hackthebox-light.svg',
    heightRatio: 0.044,
    heightDarkRatio: 0.041,
  },
  { srcLightBg: '/assets/logos/tryhackme-full.svg', srcDarkBg: '/assets/logos/tryhackme-light.svg', heightRatio: 0.096 },
  { srcLightBg: '/assets/logos/linux.svg', srcDarkBg: '/assets/logos/linux.svg', heightRatio: 0.088 },
  { srcLightBg: '/assets/logos/kali-linux.svg?v=2', srcDarkBg: '/assets/logos/kali-linux.svg?v=2', heightRatio: 0.102 },
  { srcLightBg: '/assets/logos/parrot-os.svg', srcDarkBg: '/assets/logos/parrot-os-light.svg', heightRatio: 0.047 },
];

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let curY = y;

  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, curY);
  }
}

/**
 * Renders the Engineering editorial document plate onto a crisp high-DPI same-origin canvas
 * so it receives the exact same Three.js GLSL top-anchored hanging sheet physics and satin lighting
 * as the certificate image slides.
 */
export async function renderEngineeringEditorialCanvas(
  theme: ThemeMode,
  width = 1414,
  height = 1000
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system font metrics
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const useDarkDoc = theme === 'light';

  // Zero border stroke so the floating plate sits cleanly on the pure #000000 OLED background
  if (useDarkDoc) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);
  } else {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#F2F2F2');
    grad.addColorStop(0.54, '#EDEDED');
    grad.addColorStop(1, '#E5E5E5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const padX = width * 0.055;
  const padY = width * 0.052;
  const monoFont = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const sansFont = '"Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const displayFont = sansFont;
  const bodyFont = sansFont;

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Eyebrow status
  ctx.fillStyle = useDarkDoc ? '#F2F2F2' : '#111111';
  ctx.font = `500 ${width * 0.025}px ${monoFont}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${width * 0.0014}px`;
  }
  ctx.fillText('CYBERSECURITY LEARNING IN PROGRESS', padX, padY);

  // Main display title
  ctx.fillStyle = useDarkDoc ? '#F2F2F2' : '#080808';
  ctx.font = `500 ${width * 0.078}px ${displayFont}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-width * 0.0023}px`;
  }
  const titleY = padY + width * 0.044;
  ctx.fillText('ENGINEERING', padX, titleY);

  // Tagline
  ctx.fillStyle = useDarkDoc ? '#A3A3A3' : '#454545';
  ctx.font = `400 ${width * 0.0255}px ${bodyFont}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-width * 0.0001}px`;
  }
  drawWrappedText(
    ctx,
    'Building technical foundations through systems thinking and problem solving.',
    padX,
    titleY + width * 0.105,
    width * 0.54,
    width * 0.0352
  );

  // Load both logo rows in parallel
  const [certImgs, ecoImgs] = await Promise.all([
    Promise.all(
      ENGINEERING_CERT_LOGOS.map((logo) => loadImage(useDarkDoc ? logo.srcDarkBg : logo.srcLightBg))
    ),
    Promise.all(
      ENGINEERING_ECO_LOGOS.map((logo) => loadImage(useDarkDoc ? logo.srcDarkBg : logo.srcLightBg))
    ),
  ]);

  const drawLogoRow = (
    label: string,
    rowTopY: number,
    rowHeight: number,
    logos: readonly EngineeringCanvasLogo[],
    imgs: (HTMLImageElement | null)[],
    gap: number
  ) => {
    ctx.fillStyle = useDarkDoc ? '#E5E5E5' : '#262626';
    ctx.font = `500 ${width * 0.0215}px ${monoFont}`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${width * 0.0014}px`;
    }
    ctx.fillText(label, padX, rowTopY);

    let cursorX = padX;
    const stripY = rowTopY + width * 0.0405;
    for (let i = 0; i < logos.length; i += 1) {
      const img = imgs[i];
      if (!img) continue;
      const ratio = useDarkDoc
        ? logos[i].heightDarkRatio ?? logos[i].heightRatio
        : logos[i].heightRatio;
      const drawH = width * ratio;
      const natRatio = img.naturalWidth > 0 && img.naturalHeight > 0
        ? img.naturalWidth / img.naturalHeight
        : 2;
      const drawW = drawH * natRatio;
      const drawY = stripY + (rowHeight - drawH) * 0.5;
      ctx.drawImage(img, cursorX, drawY, drawW, drawH);
      cursorX += drawW + gap;
    }
  };

  const ecoRowH = width * 0.108;
  const certRowH = width * 0.11;
  const ecoTopY = height - padY - ecoRowH - width * 0.0405;
  const certTopY = ecoTopY - width * 0.034 - certRowH - width * 0.0405;

  drawLogoRow('CERTIFICATION GOALS', certTopY, certRowH, ENGINEERING_CERT_LOGOS, certImgs, width * 0.042);
  drawLogoRow('LEARNING ECOSYSTEM', ecoTopY, ecoRowH, ENGINEERING_ECO_LOGOS, ecoImgs, width * 0.022);

  return canvas;
}
