/**
 * cloneDragonRenderer.js
 * Hiệu ứng 3D Three.js nâng cấp cho Rồng Vô Tính (Clone Dragon):
 *  - Luồng sáng 3 lớp Gaussian (lõi trắng sắc nét + dải xoắn kép ngũ sắc + hào quang mềm, không viền cứng).
 *  - Điểm va chạm & quét mục tiêu dạng tinh thể lóe sao (star flare) + vòng quét năng lượng xoay + sóng xung kích mềm.
 *  - Hạt ánh sáng tròn phát sáng mềm (CanvasTexture, không bao giờ bị ô vuông) bay ngược dọc tia về Rồng Vô Tính.
 *  - Hào quang biến hình bừng sáng mượt mà ngay tại tâm Rồng Vô Tính và gọi onMorphMidpoint() để đổi hình mượt.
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
    console.warn('Không tải được Three.js cho Rồng Vô Tính:', error);
    return null;
  });
  return cachedThreePromise;
}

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
  uniform float uRetract;
  uniform float uOpacity;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  vec3 prismColor(float t) {
    vec3 c1 = vec3(0.32, 0.92, 1.0);   // Electric cyan
    vec3 c2 = vec3(0.68, 0.45, 1.0);   // Mystic violet
    vec3 c3 = vec3(1.0, 0.84, 0.48);   // Prismatic gold
    float s = fract(t);
    if (s < 0.333) return mix(c1, c2, s * 3.0);
    if (s < 0.666) return mix(c2, c3, (s - 0.333) * 3.0);
    return mix(c3, c1, (s - 0.666) * 3.0);
  }

  void main() {
    // vUv.y: 0 = Rồng Vô Tính, 1 = mục tiêu; vUv.x: 0..1 ngang tia
    float x = vUv.x * 2.0 - 1.0;
    float y = vUv.y;

    // Cắt đầu tia tiến tới & thu về mềm mại
    float headMask = smoothstep(uProgress + 0.05, uProgress - 0.08, y);
    float tailMask = smoothstep(uRetract - 0.05, uRetract + 0.12, y);
    float endSoft = smoothstep(0.0, 0.07, y) * smoothstep(1.0, 0.92, y);
    float lengthMask = headMask * tailMask * endSoft;
    if (lengthMask <= 0.001) discard;

    // Nhiễu plasma chảy dọc theo tia
    float n1 = noise(vec2(y * 10.0 - uTime * 7.5, x * 3.0));
    float n2 = noise(vec2(y * 22.0 + uTime * 11.0, x * 5.0 - uTime * 2.0));
    float wobble = (n1 - 0.5) * 0.10 + (n2 - 0.5) * 0.05;

    // Lõi trắng cực sắc + hào quang giữa + hào quang rộng
    float core = exp(-pow((x + wobble * 0.45) * 7.2, 2.0));
    float midGlow = exp(-pow((x + wobble) * 3.3, 2.0)) * (0.72 + 0.35 * n1);
    float outerBloom = exp(-pow(x * 1.85, 2.0)) * 0.42;

    // Hai dải năng lượng xoắn kép (double helix) chạy quanh lõi tia
    float hx1 = sin(y * 20.0 - uTime * 13.0) * 0.28;
    float hx2 = sin(y * 20.0 - uTime * 13.0 + 3.14159) * 0.28;
    float helix1 = exp(-pow((x - hx1) * 14.0, 2.0)) * (0.55 + 0.45 * cos(y * 20.0 - uTime * 13.0));
    float helix2 = exp(-pow((x - hx2) * 14.0, 2.0)) * (0.55 + 0.45 * cos(y * 20.0 - uTime * 13.0 + 3.14159));

    // Lóe sáng đầu tia khi đang bắn tới
    float tipFlare = exp(-pow((y - uProgress) * 14.0, 2.0)) * exp(-pow(x * 3.2, 2.0)) * 1.1;

    vec3 colOuter = prismColor(y * 0.9 - uTime * 0.45);
    vec3 colHelix = prismColor(y * 1.3 + 0.35 - uTime * 0.65);
    vec3 rgb = colOuter * (outerBloom + midGlow * 1.15)
             + colHelix * (helix1 + helix2) * 1.1
             + vec3(0.95, 0.99, 1.0) * (core * 1.65 + tipFlare);

    float alpha = clamp((core * 1.1 + midGlow * 0.78 + outerBloom * 0.55 + (helix1 + helix2) * 0.65 + tipFlare * 0.8) * lengthMask * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(rgb, alpha);
  }
`;

const IMPACT_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const IMPACT_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform float uPulse; // 0..1 tiến trình va chạm
  uniform float uMode;  // 0 = điểm va chạm & quét mục tiêu, 1 = hào quang biến hình trên Rồng Vô Tính
  varying vec2 vUv;

  vec3 prismColor(float t) {
    vec3 c1 = vec3(0.32, 0.92, 1.0);
    vec3 c2 = vec3(0.72, 0.48, 1.0);
    vec3 c3 = vec3(1.0, 0.86, 0.52);
    float s = fract(t);
    if (s < 0.333) return mix(c1, c2, s * 3.0);
    if (s < 0.666) return mix(c2, c3, (s - 0.333) * 3.0);
    return mix(c3, c1, (s - 0.666) * 3.0);
  }

  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float angle = atan(p.y, p.x);
    float edgeFade = smoothstep(1.0, 0.72, r);

    if (uMode < 0.5) {
      // 1. Lõi sao va chạm cực sáng (4 tia chính + 4 tia phụ xoay nhẹ)
      float a1 = angle + uTime * 0.65;
      float star4 = pow(max(0.0, 1.0 - abs(sin(a1 * 2.0)) * 3.4), 3.0) * exp(-r * 3.8);
      float a2 = angle - uTime * 0.45 + 0.7854;
      float starDiag = pow(max(0.0, 1.0 - abs(sin(a2 * 2.0)) * 4.2), 3.5) * exp(-r * 4.8) * 0.7;
      float coreFlash = exp(-r * r * 14.0);
      float softHalo = exp(-r * r * 3.6) * 0.55;

      // 2. Vòng quét tinh thể mảnh (segmented arcane arc) xoay quanh điểm va chạm
      float segMask = smoothstep(0.15, 0.55, sin(angle * 6.0 - uTime * 6.0) * 0.5 + 0.5);
      float scanRing = exp(-pow((r - 0.50) * 26.0, 2.0)) * (0.45 + 0.55 * segMask);
      float innerRing = exp(-pow((r - 0.30) * 32.0, 2.0)) * 0.65;

      // 3. Sóng xung kích lan tỏa mềm (shockwave ripple)
      float waveR = fract(uTime * 1.65) * 0.88 + 0.08;
      float waveFade = (1.0 - waveR) * 0.85;
      float shockwave = exp(-pow((r - waveR) * 18.0, 2.0)) * waveFade;

      vec3 prism = prismColor(angle / 6.28318 + uTime * 0.42);
      vec3 col = prism * (softHalo + scanRing * 1.15 + innerRing * 0.9 + shockwave * 1.05)
               + vec3(0.95, 0.99, 1.0) * (coreFlash * 1.6 + star4 * 1.35 + starDiag * 1.1);

      float alpha = clamp((coreFlash + softHalo * 0.7 + star4 * 0.95 + starDiag * 0.7 + scanRing * 0.85 + innerRing * 0.55 + shockwave * 0.75) * edgeFade * uOpacity, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    } else {
      // Hào quang biến hình trên lá Rồng Vô Tính
      float core = exp(-r * r * 4.2);
      float aSpin = angle - uTime * 2.4;
      float rays = pow(max(0.0, 0.5 + 0.5 * sin(aSpin * 8.0)), 4.0) * exp(-r * 2.4) * 0.85;
      float starCross = pow(max(0.0, 1.0 - abs(sin((angle + uTime * 0.5) * 2.0)) * 3.0), 3.0) * exp(-r * 2.8) * 1.15;
      float swirlRing = exp(-pow((r - (0.48 + 0.08 * sin(uTime * 6.0))) * 14.0, 2.0)) * (0.65 + 0.35 * sin(angle * 5.0 + uTime * 9.0));
      float bloom = exp(-r * r * 2.2) * 0.65;

      vec3 prism = prismColor(r * 0.9 - uTime * 0.6 + angle * 0.16);
      vec3 col = prism * (bloom + rays * 1.1 + swirlRing * 1.25)
               + vec3(1.0, 0.99, 0.97) * (core * 1.7 + starCross * 1.3);

      float alpha = clamp((core * 1.05 + bloom * 0.72 + rays * 0.75 + starCross * 0.9 + swirlRing * 0.8) * edgeFade * uOpacity, 0.0, 1.0);
      gl_FragColor = vec4(col, alpha);
    }
  }
`;

let sharedThree = null;
let sharedCanvas = null;
let sharedRenderer = null;
let sharedScene = null;
let sharedCamera = null;
let sharedBeam = null;
let sharedTargetImpact = null;
let sharedMorphAura = null;
let sharedParticles = null;
let sharedParticleAttrs = null;
let activeRafId = null;

function createSoftGlowSpriteTexture(THREE) {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(220,250,255,0.85)');
  g.addColorStop(0.62, 'rgba(140,210,255,0.28)');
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
    canvas.className = 'duel-clone-dragon-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      zIndex: '1260',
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
    camera.position.z = 200;

    // 1. Luồng sáng ribbon mượt (unit height 0..1 dọc +Y, rộng 72px)
    const beamGeom = new THREE.PlaneGeometry(76, 1, 1, 1);
    beamGeom.translate(0, 0.5, 0);
    const beamMat = new THREE.ShaderMaterial({
      vertexShader: BEAM_VERTEX_SHADER,
      fragmentShader: BEAM_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uRetract: { value: 0 },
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

    // 2. Điểm va chạm & quét tinh thể trên lá bài mục tiêu
    const impactGeom = new THREE.PlaneGeometry(1, 1);
    const impactMat = new THREE.ShaderMaterial({
      vertexShader: IMPACT_VERTEX_SHADER,
      fragmentShader: IMPACT_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPulse: { value: 0 },
        uMode: { value: 0 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const impactMesh = new THREE.Mesh(impactGeom, impactMat);
    impactMesh.visible = false;
    scene.add(impactMesh);

    // 3. Hào quang biến hình trên Rồng Vô Tính
    const morphGeom = new THREE.PlaneGeometry(1, 1);
    const morphMat = new THREE.ShaderMaterial({
      vertexShader: IMPACT_VERTEX_SHADER,
      fragmentShader: IMPACT_FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPulse: { value: 0 },
        uMode: { value: 1 }
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const morphMesh = new THREE.Mesh(morphGeom, morphMat);
    morphMesh.visible = false;
    scene.add(morphMesh);

    // 4. Hạt ánh sáng tròn mềm (CanvasTexture)
    const PARTICLE_COUNT = 68;
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const seeds = new Float32Array(PARTICLE_COUNT * 3);
    const palette = [
      new THREE.Color('#7cf6ff'),
      new THREE.Color('#c792ff'),
      new THREE.Color('#ffe599'),
      new THREE.Color('#ffffff'),
      new THREE.Color('#80ffdb')
    ];
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      seeds[i * 3] = Math.random();
      seeds[i * 3 + 1] = (Math.random() - 0.5) * 2.0;
      seeds[i * 3 + 2] = 0.55 + Math.random() * 0.95;
    }
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const spriteTex = createSoftGlowSpriteTexture(THREE);
    const pMat = new THREE.PointsMaterial({
      size: 16,
      map: spriteTex,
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
    sharedBeam = beamMesh;
    sharedTargetImpact = impactMesh;
    sharedMorphAura = morphMesh;
    sharedParticles = particles;
    sharedParticleAttrs = { positions, seeds, count: PARTICLE_COUNT };
    return true;
  } catch (error) {
    console.warn('Không thể khởi tạo Clone Dragon 3D renderer:', error);
    return false;
  }
}

export async function warmupCloneDragonRenderer() {
  if (!(await ensureSharedContext())) return;
  try {
    sharedBeam.visible = true;
    sharedTargetImpact.visible = true;
    sharedMorphAura.visible = true;
    sharedParticles.visible = true;
    sharedRenderer.render(sharedScene, sharedCamera);
    sharedBeam.visible = false;
    sharedTargetImpact.visible = false;
    sharedMorphAura.visible = false;
    sharedParticles.visible = false;
  } catch {
    // Ignore warmup errors
  }
}

function getElementCenter(el, fallbackX, fallbackY) {
  if (!el) return { x: fallbackX, y: fallbackY, w: 96, h: 136 };
  const rect = el.getBoundingClientRect();
  if (!rect.width || !rect.height) return { x: fallbackX, y: fallbackY, w: 96, h: 136 };
  return {
    x: rect.left + rect.width * 0.5,
    y: rect.top + rect.height * 0.5,
    w: rect.width,
    h: rect.height
  };
}

/**
 * Phát hiệu ứng chiếu tia sáng từ Rồng Vô Tính tới mục tiêu, sau đó biến đổi mượt mà.
 */
export async function playCloneDragonMorphMotion({
  sourceEl,
  targetEl,
  onMorphMidpoint = null,
  durationMs = 2100
} = {}) {
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !(await ensureSharedContext())) {
    onMorphMidpoint?.();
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

  const src = getElementCenter(sourceEl, vw * 0.5, vh * 0.62);
  const dst = getElementCenter(targetEl, vw * 0.5, vh * 0.34);

  const sx = src.x;
  const sy = vh - src.y;
  const dx = dst.x;
  const dy = vh - dst.y;
  const vx = dx - sx;
  const vy = dy - sy;
  const dist = Math.max(24, Math.hypot(vx, vy));
  const angle = Math.atan2(vy, vx) - Math.PI / 2;
  const perpX = -vy / dist;
  const perpY = vx / dist;

  sharedBeam.position.set(sx, sy, 20);
  sharedBeam.rotation.set(0, 0, angle);
  sharedBeam.scale.set(1, dist, 1);
  sharedBeam.visible = true;

  const impactSize = Math.max(dst.w, dst.h) * 1.95;
  sharedTargetImpact.position.set(dx, dy, 28);
  sharedTargetImpact.scale.set(impactSize, impactSize, 1);
  sharedTargetImpact.visible = true;

  const auraBase = Math.max(src.w, src.h) * 2.1;
  sharedMorphAura.position.set(sx, sy, 35);
  sharedMorphAura.scale.set(auraBase, auraBase, 1);
  sharedMorphAura.visible = true;

  sharedParticles.visible = true;
  sharedCanvas.style.display = 'block';

  const sourceCardVisual = sourceEl?.querySelector('.duel-field-monster, .card') || sourceEl;
  const prevTransition = sourceCardVisual ? sourceCardVisual.style.transition : '';
  const prevFilter = sourceCardVisual ? sourceCardVisual.style.filter : '';

  let midpointFired = false;
  const startTime = performance.now();

  return new Promise((resolve) => {
    const tick = (now) => {
      const elapsed = now - startTime;
      const t = Math.max(0, Math.min(1, elapsed / durationMs));
      const sec = elapsed / 1000;

      // Phase 1: Tia sáng bắn vút tới (0 -> 0.16), giữ quét (0.16 -> 0.46), thu gọn về nguồn (0.46 -> 0.60)
      const extendT = Math.min(1, t / 0.16);
      const beamProgress = t < 0.46
        ? 1 - Math.pow(1 - extendT, 3)
        : Math.max(0, 1 - (t - 0.46) / 0.14);
      const beamOpacity = t < 0.05
        ? t / 0.05
        : t < 0.48
          ? 0.98
          : Math.max(0, 1 - (t - 0.48) / 0.13);
      sharedBeam.material.uniforms.uTime.value = sec;
      sharedBeam.material.uniforms.uProgress.value = beamProgress;
      sharedBeam.material.uniforms.uRetract.value = 0;
      sharedBeam.material.uniforms.uOpacity.value = beamOpacity;
      sharedBeam.scale.set(0.9 + 0.18 * Math.sin(sec * 14), dist, 1);

      // Điểm va chạm & quét tinh thể trên lá bài mục tiêu (bùng mạnh ngay khi tia chạm t=0.13)
      let impactOpacity = 0;
      let impactScale = 0.45;
      if (t >= 0.12 && t <= 0.56) {
        if (t < 0.21) {
          const p = (t - 0.12) / 0.09;
          impactOpacity = p;
          impactScale = 0.45 + 0.65 * (1 - Math.pow(1 - p, 3));
        } else if (t < 0.44) {
          impactOpacity = 1.0;
          impactScale = 1.05 + 0.08 * Math.sin(sec * 10);
        } else {
          const p = (t - 0.44) / 0.12;
          impactOpacity = Math.max(0, 1 - p);
          impactScale = 1.05 - 0.25 * p;
        }
      }
      sharedTargetImpact.material.uniforms.uTime.value = sec;
      sharedTargetImpact.material.uniforms.uOpacity.value = impactOpacity;
      sharedTargetImpact.material.uniforms.uPulse.value = Math.max(0, Math.min(1, (t - 0.12) / 0.44));
      sharedTargetImpact.scale.set(impactSize * impactScale, impactSize * impactScale, 1);

      // Phase 2: Hào quang biến hình trên Rồng Vô Tính (0.42 -> 1.00, đỉnh sáng đổi hình tại t=0.68)
      let morphOpacity = 0;
      let morphScale = 0.6;
      if (t >= 0.42) {
        const mt = (t - 0.42) / 0.58;
        if (mt < 0.45) {
          const p = mt / 0.45;
          morphOpacity = Math.pow(p, 1.3);
          morphScale = 0.55 + 0.72 * p;
        } else {
          const p = (mt - 0.45) / 0.55;
          morphOpacity = Math.max(0, 1 - Math.pow(p, 1.2));
          morphScale = 1.27 - 0.32 * p;
        }
      }
      sharedMorphAura.material.uniforms.uTime.value = sec;
      sharedMorphAura.material.uniforms.uOpacity.value = morphOpacity;
      sharedMorphAura.scale.set(auraBase * morphScale, auraBase * morphScale, 1);

      if (sourceCardVisual) {
        if (t >= 0.45 && t < 0.68) {
          const p = (t - 0.45) / 0.23;
          sourceCardVisual.style.transition = 'none';
          sourceCardVisual.style.filter = `brightness(${1 + p * 2.2}) saturate(${1 + p * 0.85})`;
        } else if (t >= 0.68) {
          const p = Math.min(1, (t - 0.68) / 0.29);
          sourceCardVisual.style.transition = 'none';
          sourceCardVisual.style.filter = `brightness(${3.2 - p * 2.2}) saturate(${1.85 - p * 0.85})`;
        }
      }

      if (!midpointFired && t >= 0.68) {
        midpointFired = true;
        onMorphMidpoint?.();
      }

      // Hạt ánh sáng tròn mềm: bay ngược từ mục tiêu về Rồng Vô Tính, rồi tỏa sáng quanh Rồng Vô Tính
      const { positions, seeds, count } = sharedParticleAttrs;
      for (let i = 0; i < count; i += 1) {
        const s0 = seeds[i * 3];
        const s1 = seeds[i * 3 + 1];
        const s2 = seeds[i * 3 + 2];
        if (t < 0.56) {
          const flowU = ((1 - ((sec * 1.45 * s2 + s0) % 1)) + 1) % 1;
          const swirl = Math.sin(flowU * 10 + sec * 8 + s0 * 6.28) * 18 * s1;
          const envelope = Math.sin(flowU * Math.PI);
          positions[i * 3] = sx + vx * flowU + perpX * swirl * envelope;
          positions[i * 3 + 1] = sy + vy * flowU + perpY * swirl * envelope;
          positions[i * 3 + 2] = 32;
        } else {
          const mt = (t - 0.56) / 0.44;
          const orbAngle = s0 * Math.PI * 2 + sec * 4.8 * s2;
          const rad = (12 + mt * 86) * (0.45 + Math.abs(s1) * 0.7);
          positions[i * 3] = sx + Math.cos(orbAngle) * rad;
          positions[i * 3 + 1] = sy + Math.sin(orbAngle) * rad;
          positions[i * 3 + 2] = 42;
        }
      }
      sharedParticles.geometry.attributes.position.needsUpdate = true;
      sharedParticles.material.opacity = t < 0.14
        ? t / 0.14
        : t < 0.78
          ? 0.95
          : Math.max(0, (1 - t) / 0.22);

      sharedRenderer.render(sharedScene, sharedCamera);

      if (t < 1) {
        activeRafId = window.requestAnimationFrame(tick);
      } else {
        activeRafId = null;
        sharedBeam.visible = false;
        sharedTargetImpact.visible = false;
        sharedMorphAura.visible = false;
        sharedParticles.visible = false;
        sharedCanvas.style.display = 'none';
        if (sourceCardVisual) {
          sourceCardVisual.style.transition = prevTransition;
          sourceCardVisual.style.filter = prevFilter;
        }
        resolve();
      }
    };

    activeRafId = window.requestAnimationFrame(tick);
  });
}
