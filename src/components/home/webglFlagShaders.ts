import type { ThemeMode } from '../../context/ThemeContext';

/**
 * GLSL ES 3.00 vertex shader for an ultra-subtle, calm silk/paper micro-undulation.
 * `uAmplitude` rests at 0.009 and caps at 0.022 during swipe/drag with 0.04 inertial damping.
 */
export const FLAG_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAmplitude;
  uniform float uVelocity;
  uniform float uWaveActive;

  out vec2 vUv;
  out vec3 vWorldPosition;
  out float vWaveZ;

  void main() {
    vUv = uv;

    // Single gentle, calm diagonal breathing curve so edges stay composed inside the L-brackets
    float wave = sin(uv.x * 1.4 + uv.y * 1.0 - uTime * 0.65);
    float dispZ = wave * uAmplitude * uWaveActive;

    // Barely perceptible inertial lean coupled to swipe/drag velocity
    float velocityLean = (uv.x - 0.5) * uVelocity * 0.008 * uWaveActive;

    vec3 displaced = position;
    displaced.z += dispZ + velocityLean;

    vec4 worldPosition = modelMatrix * vec4(displaced, 1.0);
    vWorldPosition = worldPosition.xyz;
    vWaveZ = dispZ;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/**
 * GLSL ES 3.00 fragment shader using real-time 3D surface normals (dFdx/dFdy)
 * for an ultra-soft, diffuse matte-satin gallery paper reflection (`specular * 0.035`).
 * Zero harsh white bands or artificial sheen streaks.
 */
export const FLAG_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform sampler2D uTexture;
  uniform float uOpacity;
  uniform float uWaveActive;

  in vec2 vUv;
  in vec3 vWorldPosition;
  in float vWaveZ;

  out vec4 fragColor;

  vec3 linearToSrgb(vec3 lin) {
    vec3 c = max(lin, vec3(0.0));
    vec3 lo = c * 12.92;
    vec3 hi = 1.055 * pow(max(c, vec3(0.000001)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), c));
  }

  void main() {
    vec4 texel = texture(uTexture, vUv);

    // Real-time 3D surface normal from displaced vertex world position
    vec3 normal = normalize(cross(dFdx(vWorldPosition), dFdy(vWorldPosition)));
    if (normal.z < 0.0) {
      normal = -normal;
    }

    // Soft top-left gallery light
    vec3 lightDir = normalize(vec3(-0.35, 0.55, 1.0));
    vec3 viewDir = normalize(cameraPosition - vWorldPosition);
    vec3 halfVec = normalize(lightDir + viewDir);

    // Gentle matte-satin tonal depth along the cloth curve
    float diffuse = max(dot(normal, lightDir), 0.0);
    float flatDiffuse = max(lightDir.z, 0.0);
    float tonalShade = 1.0 + clamp((diffuse - flatDiffuse) * 0.65, -0.045, 0.025) * uWaveActive;

    // Ultra-subtle, diffuse satin surface reflection (specular * 0.035)
    float specular = pow(max(dot(normal, halfVec), 0.0001), 16.0);
    float satinSheen = specular * 0.035 * uWaveActive;

    vec3 linearRgb = texel.rgb * tonalShade + vec3(satinSheen);

    fragColor = vec4(linearToSrgb(linearRgb), texel.a * uOpacity);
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
 * so it receives the exact same Three.js GLSL flag-wave distortion and specular sheen as the
 * certificate image slides.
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
    grad.addColorStop(0, '#F9FAFC');
    grad.addColorStop(0.54, '#F2F4F8');
    grad.addColorStop(1, '#E8ECF2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }

  const padX = width * 0.055;
  const padY = width * 0.052;
  const fontFamily = '"Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';

  // Eyebrow status
  ctx.fillStyle = useDarkDoc ? '#F5F6FA' : '#1A1E26';
  ctx.font = `600 ${width * 0.0325}px ${fontFamily}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${width * 0.0016}px`;
  }
  ctx.fillText('CYBERSECURITY LEARNING IN PROGRESS', padX, padY);

  // Main display title
  ctx.fillStyle = useDarkDoc ? '#F5F6FA' : '#111318';
  ctx.font = `300 ${width * 0.086}px ${fontFamily}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-width * 0.0036}px`;
  }
  const titleY = padY + width * 0.044;
  ctx.fillText('ENGINEERING', padX, titleY);

  // Tagline
  ctx.fillStyle = useDarkDoc ? '#C9CDD8' : '#3B4250';
  ctx.font = `400 ${width * 0.0255}px ${fontFamily}`;
  if ('letterSpacing' in ctx) {
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${-width * 0.00015}px`;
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
    ctx.fillStyle = useDarkDoc ? '#E4E7EE' : '#262B35';
    ctx.font = `600 ${width * 0.0245}px ${fontFamily}`;
    if ('letterSpacing' in ctx) {
      (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${width * 0.0017}px`;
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
