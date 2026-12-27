/**
 * burstStreamRenderer.js
 * Hiệu ứng 3D Three.js cho Đạn Pháo Rồng Trắng (Burst Stream of Destruction / White Lightning):
 *  - Giai đoạn 1 (0.00s – 2.00s): Tụ lực quả cầu plasma trắng-xanh băng (3D Sphere + GLSL FBM)
 *    ngay trên lá Rồng Trắng Mắt Xanh, kèm tia sao chói (artwork flare) và hạt năng lượng hút xoắn vào tâm.
 *  - Giai đoạn 2 (2.00s – 3.10s): Quả cầu nhỏ dần khi xả năng lượng thành đại pháo Tia Sáng Xanh Hủy Diệt
 *    bắn thẳng vào khu vực quái thú đối thủ; ngay khi chạm đích gọi onImpact() để toàn bộ quái thú địch
 *    nổ cùng lúc kèm sóng xung kích xanh-trắng mềm mại.
 */

let cachedThreePromise = null;
async function loadThreeFromImportMap() {
  if (typeof document === 'undefined') return null;
  if (cachedThreePromise) return cachedThreePromise;
  const importMap = document.querySelector('script[type="importmap"]');
  const threeUrl = importMap
    ? JSON.parse(importMap.textContent || '{}').imports?.three
    : null;
  if (!threeUrl) return null;
  cachedThreePromise = import(/* @vite-ignore */ threeUrl).catch((error) => {
    cachedThreePromise = null;
    console.warn('Không tải được Three.js cho Đạn Pháo Rồng Trắng:', error);
    return null;
  });
  return cachedThreePromise;
}

const ORB_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;

  float hash3(vec3 p) {
    return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  }
  float noise3(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash3(i);
    float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
    return mix(
      mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
      mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y),
      f.z
    );
  }

  void main() {
    float disp = (noise3(normal * 3.2 + vec3(uTime * 3.8, -uTime * 2.9, uTime * 2.2)) - 0.5) * (0.14 + 0.16 * uCharge);
    vec3 displaced = position + normal * disp;
    vPos = displaced;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const ORB_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uCharge;
  uniform float uOpacity;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormal), normalize(vViewDir))), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 2.1);
    float n1 = noise(vPos.xy * 4.5 + vec2(uTime * 4.2, -uTime * 3.5));
    float n2 = noise(vPos.yz * 7.5 - vec2(uTime * 6.0, uTime * 4.8));
    float plasma = n1 * 0.6 + n2 * 0.4;

    vec3 deepBlue = vec3(0.08, 0.46, 1.0);
    vec3 electricCyan = vec3(0.42, 0.90, 1.0);
    vec3 pureWhite = vec3(0.97, 0.99, 1.0);

    vec3 col = mix(deepBlue, electricCyan, smoothstep(0.25, 0.78, plasma));
    col = mix(col, pureWhite, pow(ndotv, 1.45) * (0.78 + 0.22 * uCharge) + fresnel * 0.55);
    float alpha = clamp((0.72 + 0.28 * ndotv + fresnel * 0.45) * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(col * (1.25 + 0.55 * uCharge), alpha);
  }
`;

const FLARE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FLARE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uIntensity;
  uniform float uMode; // 0 = charging starburst around orb, 1 = impact shockwave on opp field
  varying vec2 vUv;

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float angle = atan(p.y, p.x);
    float edgeFade = smoothstep(1.0, 0.65, r);

    if (uMode < 0.5) {
      // Artwork White Lightning starburst: chùm tia sáng trắng-xanh tỏa quanh quả cầu đang tụ
      float rays1 = pow(max(0.0, 0.5 + 0.5 * sin(angle * 12.0 - uTime * 3.2)), 5.0) * exp(-r * 2.2);
      float rays2 = pow(max(0.0, 0.5 + 0.5 * sin(angle * 7.0 + uTime * 4.6)), 6.0) * exp(-r * 2.6) * 0.75;
      float star4 = pow(max(0.0, 1.0 - abs(sin((angle + uTime * 0.35) * 2.0)) * 3.8), 3.0) * exp(-r * 2.3) * 1.1;
      float coreBloom = exp(-r * r * 3.4);
      float outerHalo = exp(-r * r * 1.8) * 0.48;

      vec3 col = vec3(0.24, 0.76, 1.0) * (outerHalo + (rays1 + rays2) * 1.2)
               + vec3(0.95, 0.99, 1.0) * (coreBloom * 1.35 + star4 * 1.25);
      float alpha = clamp((coreBloom * 0.95 + outerHalo * 0.6 + (rays1 + rays2) * 0.85 + star4 * 0.85) * edgeFade * uOpacity * (0.75 + 0.45 * uIntensity), 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    } else {
      // Sóng xung kích xanh-trắng mềm mại khi đại pháo chạm sân địch
      float waveR = clamp(uIntensity, 0.0, 1.0) * 0.92;
      float wave = exp(-pow((r - waveR) * 10.5, 2.0)) * (1.0 - waveR * 0.72);
      float innerWave = exp(-pow((r - waveR * 0.65) * 14.0, 2.0)) * (1.0 - waveR * 0.82) * 0.7;
      float coreFlash = exp(-r * r * (3.0 + waveR * 5.0)) * (1.0 - waveR * 0.65);
      float rays = pow(max(0.0, 0.5 + 0.5 * sin(angle * 10.0 + uTime * 4.0)), 4.0) * exp(-r * 2.1) * (1.0 - waveR * 0.75);

      vec3 col = vec3(0.20, 0.72, 1.0) * (wave * 1.35 + innerWave * 1.1 + rays * 1.0)
               + vec3(0.96, 0.99, 1.0) * (coreFlash * 1.65 + wave * 0.55);
      float alpha = clamp((wave * 0.95 + innerWave * 0.6 + coreFlash * 1.0 + rays * 0.65) * edgeFade * uOpacity, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    }
  }
`;

const BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float x = vUv.x * 2.0 - 1.0;
    float y = vUv.y;

    float headMask = smoothstep(uProgress + 0.06, uProgress - 0.09, y);
    float tailSoft = smoothstep(0.0, 0.06, y) * smoothstep(1.0, 0.90, y);
    float lenMask = headMask * tailSoft;
    if (lenMask <= 0.001) discard;

    // Tia lớn hơn và rực hơn theo kiểu đại pháo White Lightning
    float n1 = noise(vec2(y * 9.0 - uTime * 15.0, x * 3.5));
    float n2 = noise(vec2(y * 22.0 - uTime * 24.0, x * 6.0));
    float turb = (n1 - 0.5) * 0.14 + (n2 - 0.5) * 0.07;

    float core = exp(-pow((x + turb * 0.4) * 5.2, 2.0));
    float plasmaSheath = exp(-pow((x + turb) * 2.55, 2.0)) * (0.76 + 0.34 * n1);
    float outerAura = exp(-pow(x * 1.45, 2.0)) * 0.48;

    // Dải xoắn sét trắng-xanh cuộn quanh đại pháo
    float hx1 = sin(y * 16.0 - uTime * 22.0) * 0.36;
    float hx2 = sin(y * 16.0 - uTime * 22.0 + 3.14159) * 0.36;
    float helix1 = exp(-pow((x - hx1) * 11.5, 2.0)) * (0.55 + 0.45 * cos(y * 16.0 - uTime * 22.0));
    float helix2 = exp(-pow((x - hx2) * 11.5, 2.0)) * (0.55 + 0.45 * cos(y * 16.0 - uTime * 22.0 + 3.14159));

    // Vòng nén năng lượng lướt dọc theo thân tia
    float pulseRing = exp(-pow(fract(y * 3.0 - uTime * 4.5) - 0.5, 2.0) * 26.0) * exp(-pow(x * 2.2, 2.0)) * 0.55;
    float tipFlash = exp(-pow((y - uProgress) * 11.0, 2.0)) * exp(-pow(x * 2.2, 2.0)) * 1.35;

    vec3 deepCyan = vec3(0.14, 0.62, 1.0);
    vec3 iceBlue = vec3(0.50, 0.92, 1.0);
    vec3 whiteCore = vec3(0.97, 0.99, 1.0);

    vec3 rgb = deepCyan * (outerAura + plasmaSheath * 1.2)
             + iceBlue * (helix1 + helix2 + pulseRing) * 1.25
             + whiteCore * (core * 1.75 + tipFlash);

    float alpha = clamp((core * 1.15 + plasmaSheath * 0.85 + outerAura * 0.55 + (helix1 + helix2) * 0.7 + pulseRing * 0.6 + tipFlash * 0.9) * lenMask * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(rgb, alpha);
  }
`;

let sharedThree = null;
let sharedCanvas = null;
let sharedRenderer = null;
let sharedScene = null;
let sharedCamera = null;
let sharedOrb = null;
let sharedChargeFlare = null;
let sharedBeam = null;
let sharedImpactWave = null;
let sharedParticles = null;
let sharedParticleAttrs = null;
let activeRafId = null;

function createGlowParticleTexture(THREE) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(185,240,255,0.88)');
  g.addColorStop(0.62, 'rgba(64,175,255,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

async function ensureSharedContext() {
  if (sharedRenderer && sharedCanvas && document.body.contains(sharedCanvas)) {
    return true;
  }
  const THREE = sharedThree || await loadThreeFromImportMap();
  if (!THREE) return false;
  sharedThree = THREE;
  try {
    const canvas = document.createElement('canvas');
    canvas.className = 'duel-burst-stream-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      zIndex: '1265',
      pointerEvents: 'none',
      display: 'none'
    });
    document.body.appendChild(canvas);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(
      0,
      window.innerWidth,
      window.innerHeight,
      0,
      -500,
      500
    );
    camera.position.z = 220;

    // 1. 3D White Lightning Plasma Orb (SphereGeometry)
    const orbGeom = new THREE.SphereGeometry(1, 28, 28);
    const orbMat = new THREE.ShaderMaterial({
      vertexShader: ORB_VERTEX_SHADER,
      fragmentShader: ORB_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uCharge: { value: 0 },
        uOpacity: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const orbMesh = new THREE.Mesh(orbGeom, orbMat);
    orbMesh.visible = false;
    scene.add(orbMesh);

    // 2. Charging Starburst Flare behind/around Orb
    const flareMat = new THREE.ShaderMaterial({
      vertexShader: FLARE_VERTEX_SHADER,
      fragmentShader: FLARE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uIntensity: { value: 0 },
        uMode: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const chargeFlare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flareMat);
    chargeFlare.visible = false;
    scene.add(chargeFlare);

    // 3. Giant White Lightning Beam (unit height 0..1 along +Y, wide 168px)
    const beamGeom = new THREE.PlaneGeometry(168, 1, 1, 1);
    beamGeom.translate(0, 0.5, 0);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uOpacity: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    const beamMesh = new THREE.Mesh(beamGeom, beamMat);
    beamMesh.visible = false;
    scene.add(beamMesh);

    // 4. Soft Volumetric Blue-White Impact Shockwave
    const impactMat = new THREE.ShaderMaterial({
      vertexShader: FLARE_VERTEX_SHADER,
      fragmentShader: FLARE_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uIntensity: { value: 0 },
        uMode: { value: 1 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const impactWave = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), impactMat);
    impactWave.visible = false;
    scene.add(impactWave);

    // 5. Circular Glowing Ice-Blue & White Energy Particles
    const COUNT = 84;
    const positions = new Float32Array(COUNT * 3);
    const colors = new Float32Array(COUNT * 3);
    const seeds = new Float32Array(COUNT * 4);
    const palette = [
      new THREE.Color('#ffffff'),
      new THREE.Color('#b8f2ff'),
      new THREE.Color('#4dd4ff'),
      new THREE.Color('#1d8bff')
    ];
    for (let i = 0; i < COUNT; i += 1) {
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      seeds[i * 4] = Math.random();
      seeds[i * 4 + 1] = Math.random() * Math.PI * 2;
      seeds[i * 4 + 2] = 0.65 + Math.random() * 0.95;
      seeds[i * 4 + 3] = (Math.random() - 0.5) * 2.0;
    }
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 18,
      map: createGlowParticleTexture(THREE),
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const particles = new THREE.Points(pGeom, pMat);
    particles.visible = false;
    scene.add(particles);

    sharedCanvas = canvas;
    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    sharedOrb = orbMesh;
    sharedChargeFlare = chargeFlare;
    sharedBeam = beamMesh;
    sharedImpactWave = impactWave;
    sharedParticles = particles;
    sharedParticleAttrs = { positions, seeds, count: COUNT };
    return true;
  } catch (error) {
    console.warn('Không thể khởi tạo Burst Stream 3D renderer:', error);
    return false;
  }
}

export async function warmupBurstStreamRenderer() {
  if (!(await ensureSharedContext())) return;
  try {
    sharedOrb.visible = true;
    sharedChargeFlare.visible = true;
    sharedBeam.visible = true;
    sharedImpactWave.visible = true;
    sharedParticles.visible = true;
    sharedRenderer.render(sharedScene, sharedCamera);
    sharedOrb.visible = false;
    sharedChargeFlare.visible = false;
    sharedBeam.visible = false;
    sharedImpactWave.visible = false;
    sharedParticles.visible = false;
  } catch {
    // Ignore warmup errors
  }
}

function getCenter(el, fallbackX, fallbackY) {
  if (!el) return { x: fallbackX, y: fallbackY, w: 100, h: 140 };
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return { x: fallbackX, y: fallbackY, w: 100, h: 140 };
  return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5, w: r.width, h: r.height };
}

/**
 * Phát hiệu ứng 3D Tia Sáng Xanh Hủy Diệt (Burst Stream of Destruction):
 *  - 0.00s -> 2.00s: Tụ lực 2 giây trên đầu lá Rồng Trắng Mắt Xanh.
 *  - 2.00s -> 3.10s: Quả cầu thu nhỏ dần khi bắn đại pháo thẳng vào sân quái thú địch, gọi onImpact() khi chạm đích.
 */
export async function playBurstStreamMotion({
  blueEyesZoneEl,
  targetAreaEl,
  onImpact = null
} = {}) {
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !(await ensureSharedContext())) {
    onImpact?.();
    return;
  }

  if (activeRafId) {
    window.cancelAnimationFrame(activeRafId);
    activeRafId = null;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  sharedRenderer.setSize(vw, vh, false);
  sharedCamera.left = 0;
  sharedCamera.right = vw;
  sharedCamera.top = vh;
  sharedCamera.bottom = 0;
  sharedCamera.updateProjectionMatrix();

  const src = getCenter(blueEyesZoneEl, vw * 0.5, vh * 0.64);
  const dst = getCenter(targetAreaEl, vw * 0.5, vh * 0.34);

  const sx = src.x;
  const sy = vh - src.y;
  const dx = dst.x;
  const dy = vh - dst.y;
  const vx = dx - sx;
  const vy = dy - sy;
  const dist = Math.max(40, Math.hypot(vx, vy));
  const angle = Math.atan2(vy, vx) - Math.PI / 2;
  const perpX = -vy / dist;
  const perpY = vx / dist;

  const orbMaxRadius = Math.max(40, Math.min(62, Math.min(vw, vh) * 0.075));
  const flareMaxSize = orbMaxRadius * 6.4;
  const impactMaxSize = Math.min(vw * 0.82, Math.max(420, Math.min(vw, vh) * 0.74));

  sharedOrb.position.set(sx, sy, 40);
  sharedChargeFlare.position.set(sx, sy, 30);
  sharedBeam.position.set(sx, sy, 26);
  sharedBeam.rotation.set(0, 0, angle);
  sharedImpactWave.position.set(dx, dy, 34);

  sharedOrb.visible = true;
  sharedChargeFlare.visible = true;
  sharedBeam.visible = true;
  sharedImpactWave.visible = true;
  sharedParticles.visible = true;
  sharedCanvas.style.display = 'block';

  const CHARGE_MS = 1200;
  const FIRE_MS = 1000;
  const TOTAL_MS = CHARGE_MS + FIRE_MS;
  const IMPACT_AT_MS = CHARGE_MS + 140;

  let impactFired = false;
  const startTime = performance.now();

  return new Promise((resolve) => {
    const tick = (now) => {
      const elapsed = now - startTime;
      const sec = elapsed / 1000;

      if (elapsed <= CHARGE_MS) {
        // Phase 1: Tụ lực 2 giây trên đầu lá Rồng Trắng Mắt Xanh
        const cT = Math.max(0, Math.min(1, elapsed / CHARGE_MS));
        const eased = 1 - Math.pow(1 - cT, 2.3);
        const pulse = 1 + Math.sin(sec * (10 + cT * 18)) * (0.04 + 0.05 * cT);
        const radius = orbMaxRadius * (0.14 + 0.86 * eased) * pulse;

        sharedOrb.scale.set(radius, radius, radius);
        sharedOrb.rotation.set(sec * 1.4, sec * 2.3, sec * 0.9);
        sharedOrb.material.uniforms.uTime.value = sec;
        sharedOrb.material.uniforms.uCharge.value = cT;
        sharedOrb.material.uniforms.uOpacity.value = Math.min(1, cT * 5.0);

        const fSize = flareMaxSize * (0.28 + 0.72 * eased) * (0.94 + 0.08 * Math.sin(sec * 14));
        sharedChargeFlare.scale.set(fSize, fSize, 1);
        sharedChargeFlare.material.uniforms.uTime.value = sec;
        sharedChargeFlare.material.uniforms.uOpacity.value = Math.min(0.95, cT * 3.0);
        sharedChargeFlare.material.uniforms.uIntensity.value = cT;

        sharedBeam.material.uniforms.uOpacity.value = 0;
        sharedImpactWave.material.uniforms.uOpacity.value = 0;

        // Hạt ánh sáng xanh-trắng hút xoắn từ ngoài vào tâm quả cầu
        const { positions, seeds, count } = sharedParticleAttrs;
        for (let i = 0; i < count; i += 1) {
          const s0 = seeds[i * 4];
          const s1 = seeds[i * 4 + 1];
          const s2 = seeds[i * 4 + 2];
          const phase = ((sec * (0.95 + cT * 0.75) * s2 + s0) % 1);
          const inv = 1 - phase;
          const r = orbMaxRadius * (0.55 + inv * (2.6 + 1.4 * cT));
          const a = s1 + phase * 3.8 + sec * 1.2;
          positions[i * 3] = sx + Math.cos(a) * r;
          positions[i * 3 + 1] = sy + Math.sin(a) * r;
          positions[i * 3 + 2] = 48;
        }
        sharedParticles.geometry.attributes.position.needsUpdate = true;
        sharedParticles.material.opacity = Math.min(0.95, cT * 3.5);
      } else {
        // Phase 2: Quả cầu thu nhỏ dần khi bắn đại pháo Tia Sáng Xanh Hủy Diệt
        const fElapsed = elapsed - CHARGE_MS;
        const fT = Math.max(0, Math.min(1, fElapsed / FIRE_MS));

        // Quả cầu thu nhỏ dần liền mạch trong 0.55s đầu khi xả năng lượng ra tia
        const shrinkT = Math.min(1, fT / 0.58);
        const orbScale = orbMaxRadius * Math.max(0.01, Math.pow(1 - shrinkT, 1.35));
        sharedOrb.scale.set(orbScale, orbScale, orbScale);
        sharedOrb.rotation.set(sec * 2.6, sec * 4.2, sec * 1.6);
        sharedOrb.material.uniforms.uTime.value = sec;
        sharedOrb.material.uniforms.uCharge.value = 1;
        sharedOrb.material.uniforms.uOpacity.value = Math.max(0, 1 - shrinkT);

        const flareFade = Math.max(0, 1 - fT / 0.52);
        const fSize = flareMaxSize * (1.15 - 0.55 * shrinkT);
        sharedChargeFlare.scale.set(fSize, fSize, 1);
        sharedChargeFlare.material.uniforms.uTime.value = sec;
        sharedChargeFlare.material.uniforms.uOpacity.value = flareFade;
        sharedChargeFlare.material.uniforms.uIntensity.value = 1.2;

        // Tia đại pháo bắn vút tới sân địch (0 -> 0.14), gầm rực (0.14 -> 0.65), tan mượt (0.65 -> 1.0)
        const shootT = Math.min(1, fT / 0.14);
        const beamProg = 1 - Math.pow(1 - shootT, 3);
        const beamOp = fT < 0.62 ? 1.0 : Math.max(0, 1 - (fT - 0.62) / 0.38);
        const beamWidthScale = fT < 0.14
          ? 0.75 + 0.45 * shootT
          : fT < 0.62
            ? 1.15 + 0.12 * Math.sin(sec * 28)
            : Math.max(0.15, 1.15 * (1 - (fT - 0.62) / 0.38));
        sharedBeam.scale.set(beamWidthScale, dist * 1.08, 1);
        sharedBeam.material.uniforms.uTime.value = sec;
        sharedBeam.material.uniforms.uProgress.value = beamProg;
        sharedBeam.material.uniforms.uOpacity.value = beamOp;

        if (!impactFired && elapsed >= IMPACT_AT_MS) {
          impactFired = true;
          onImpact?.();
        }

        // Sóng xung kích xanh-trắng mềm mại trên khu vực quái thú đối thủ
        if (elapsed >= IMPACT_AT_MS) {
          const impT = Math.min(1, (elapsed - IMPACT_AT_MS) / (TOTAL_MS - IMPACT_AT_MS));
          const impOp = impT < 0.15 ? impT / 0.15 : Math.max(0, 1 - Math.pow((impT - 0.15) / 0.85, 1.35));
          sharedImpactWave.scale.set(impactMaxSize, impactMaxSize * 0.72, 1);
          sharedImpactWave.material.uniforms.uTime.value = sec;
          sharedImpactWave.material.uniforms.uIntensity.value = impT;
          sharedImpactWave.material.uniforms.uOpacity.value = impOp;
        }

        // Hạt năng lượng bắn tung dọc tia & nổ tỏa tại khu vực va chạm
        const { positions, seeds, count } = sharedParticleAttrs;
        for (let i = 0; i < count; i += 1) {
          const s0 = seeds[i * 4];
          const s1 = seeds[i * 4 + 1];
          const s2 = seeds[i * 4 + 2];
          const s3 = seeds[i * 4 + 3];
          if (i % 2 === 0) {
            const u = ((fT * 2.6 * s2 + s0) % 1);
            const spread = 46 * s3;
            positions[i * 3] = sx + vx * u + perpX * spread;
            positions[i * 3 + 1] = sy + vy * u + perpY * spread;
            positions[i * 3 + 2] = 44;
          } else {
            const burstR = fT * impactMaxSize * 0.48 * s2;
            positions[i * 3] = dx + Math.cos(s1) * burstR;
            positions[i * 3 + 1] = dy + Math.sin(s1) * burstR * 0.65;
            positions[i * 3 + 2] = 46;
          }
        }
        sharedParticles.geometry.attributes.position.needsUpdate = true;
        sharedParticles.material.opacity = fT < 0.62 ? 0.96 : Math.max(0, 1 - (fT - 0.62) / 0.38);
      }

      sharedRenderer.render(sharedScene, sharedCamera);

      if (elapsed < TOTAL_MS) {
        activeRafId = window.requestAnimationFrame(tick);
      } else {
        activeRafId = null;
        sharedOrb.visible = false;
        sharedChargeFlare.visible = false;
        sharedBeam.visible = false;
        sharedImpactWave.visible = false;
        sharedParticles.visible = false;
        sharedCanvas.style.display = 'none';
        resolve();
      }
    };

    activeRafId = window.requestAnimationFrame(tick);
  });
}
