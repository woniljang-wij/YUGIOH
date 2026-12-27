/**
 * cardShatter3dRenderer.js
 * Hiệu ứng nổ 3D chính lá bài thật nứt vỡ thành 48 mảnh đa giác 3D (Three.js + GPU Vertex Shader):
 *  - Chụp trực tiếp hình lá bài thật trên bàn đấu (kể cả bài ngửa, bài úp, hay quái thú nằm ngang Thế Thủ).
 *  - Cắt thành 48 mảnh tam giác góc cạnh giữ nguyên UV lá bài thật, lóe vết nứt sáng rực và bung vỡ theo 3 trục (X, Y, Z).
 *  - Hỗ trợ cả nổ 1 lá lẫn nổ đồng loạt 5–10 lá trong cùng 1 WebGL pass mượt 60fps.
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
    console.warn('Không tải được Three.js cho hiệu ứng nổ 3D lá bài:', error);
    return null;
  });
  return cachedThreePromise;
}

const FRACTURE_VS = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  attribute vec3 aCentroid;
  attribute vec3 aVel;
  attribute vec3 aRotVel;
  attribute vec3 aBary;
  varying vec2 vUv;
  varying vec3 vBary;
  varying float vHeat;
  varying vec3 vNormal;

  mat3 rotXYZ(vec3 r) {
    float cx = cos(r.x), sx = sin(r.x);
    float cy = cos(r.y), sy = sin(r.y);
    float cz = cos(r.z), sz = sin(r.z);
    mat3 rx = mat3(1.0, 0.0, 0.0,  0.0, cx, -sx,  0.0, sx, cx);
    mat3 ry = mat3(cy, 0.0, sy,    0.0, 1.0, 0.0, -sy, 0.0, cy);
    mat3 rz = mat3(cz, -sz, 0.0,   sz, cz, 0.0,   0.0, 0.0, 1.0);
    return rz * ry * rx;
  }

  void main() {
    vUv = uv;
    vBary = aBary;

    float crackPhase = smoothstep(0.0, 0.055, uTime);
    float flyT = max(0.0, uTime - 0.035);
    float easeOut = 1.0 - pow(1.0 - uProgress, 2.35);

    vec3 local = position - aCentroid;
    float scale = uProgress < 0.60 ? 1.0 : max(0.02, 1.0 - (uProgress - 0.60) / 0.40);
    mat3 R = rotXYZ(aRotVel * flyT);
    vec3 rotated = R * (local * scale);

    // Nổ tung tỏa tròn rộng 360° từ đúng tâm lá bài
    vec3 disp = aVel * easeOut * 1.12;

    vec3 finalPos = aCentroid + rotated + disp;
    vNormal = normalize(R * vec3(0.0, 0.0, 1.0));
    vHeat = crackPhase;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);
  }
`;

const FRACTURE_FS = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uProgress;
  varying vec2 vUv;
  varying vec3 vBary;
  varying float vHeat;
  varying vec3 vNormal;

  void main() {
    float edgeDist = min(min(vBary.x, vBary.y), vBary.z);
    float crackGlow = smoothstep(0.16, 0.0, edgeDist);
    float innerRim = smoothstep(0.06, 0.0, edgeDist);

    // Phản xạ ánh sáng lấp lánh bling-bling khi mảnh bài xoay 3 trục
    vec3 n = normalize(vNormal);
    vec3 light1 = normalize(vec3(0.45, 0.65, 0.85));
    vec3 light2 = normalize(vec3(-0.6, -0.3, 0.75));
    float spec1 = pow(max(0.0, abs(dot(n, light1))), 5.0) * 0.95;
    float spec2 = pow(max(0.0, abs(dot(n, light2))), 7.0) * 0.65;
    float shimmer = 0.85 + 0.35 * sin(uTime * 28.0 + vUv.x * 18.0 + vUv.y * 14.0);

    vec3 cardCol;
    if (gl_FrontFacing) {
      cardCol = texture2D(uMap, vUv).rgb * 1.28 + vec3(0.08, 0.06, 0.02);
    } else {
      // Mặt sau ánh vàng kim rực rỡ thay vì nâu tối
      cardCol = mix(vec3(0.85, 0.58, 0.16), vec3(1.0, 0.92, 0.62), clamp(abs(n.z), 0.0, 1.0));
    }

    float initialFlash = exp(-uProgress * 7.0) * 1.35;
    vec3 hotEdge = mix(vec3(1.0, 0.76, 0.22), vec3(1.0, 0.99, 0.90), innerRim);
    vec3 rgb = cardCol
             + hotEdge * (crackGlow * (1.25 + initialFlash) * vHeat * shimmer)
             + vec3(1.0, 0.96, 0.84) * ((spec1 + spec2) * shimmer + initialFlash * 0.85);

    float alpha = uProgress < 0.56 ? 1.0 : max(0.0, 1.0 - (uProgress - 0.56) / 0.44);
    gl_FragColor = vec4(rgb, alpha);
  }
`;

const SHOCKWAVE_VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHOCKWAVE_FS = /* glsl */ `
  uniform float uT;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    if (r > 1.0) discard;
    float angle = atan(p.y, p.x);
    float edgeFade = smoothstep(1.0, 0.68, r);

    // 2 vòng sóng xung kích vàng-trắng sáng chói
    float waveR = 0.06 + uT * 0.90;
    float ring1 = exp(-pow((r - waveR) * 15.0, 2.0)) * (1.0 - uT * 0.72);
    float ring2 = exp(-pow((r - waveR * 0.68) * 18.0, 2.0)) * (1.0 - uT * 0.82) * 0.75;

    // Lóe sao 4 cánh + 8 cánh bling-bling cực sáng ở tâm vụ nổ
    float star4 = pow(max(0.0, 1.0 - abs(sin((angle + uT * 0.4) * 2.0)) * 3.2), 3.0) * exp(-r * 2.4) * max(0.0, 1.0 - uT * 1.45);
    float star8 = pow(max(0.0, 0.5 + 0.5 * sin(angle * 8.0 - uT * 3.0)), 5.0) * exp(-r * 2.2) * max(0.0, 1.0 - uT * 1.35);
    float coreFlash = exp(-r * r * (3.2 + uT * 7.5)) * max(0.0, 1.0 - uT * 1.55);

    vec3 gold = vec3(1.0, 0.86, 0.36);
    vec3 warmGold = vec3(1.0, 0.66, 0.18);
    vec3 pureWhite = vec3(1.0, 0.99, 0.95);

    vec3 col = mix(warmGold, gold, clamp(1.0 - r * 0.8, 0.0, 1.0)) * (ring1 * 1.55 + ring2 * 1.25 + star8 * 1.35)
             + pureWhite * (coreFlash * 2.1 + star4 * 1.85 + ring1 * 0.65);
    float alpha = clamp((ring1 * 1.05 + ring2 * 0.7 + coreFlash * 1.25 + star4 * 1.1 + star8 * 0.95) * edgeFade * uOpacity, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

let sharedThree = null;
let sharedCanvas = null;
let sharedRenderer = null;
let sharedScene = null;
let sharedCamera = null;
let sharedSparkPoints = null;
let sharedSparkPos = null;
let sharedSparkCol = null;
let sharedShockwaves = [];

const MAX_SPARKS = 420;
const MAX_WAVES = 12;

function createSparkTexture(THREE) {
  const size = 96;
  const half = size / 2;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  // Quầng sáng tròn mềm
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.22, 'rgba(255,244,185,0.92)');
  g.addColorStop(0.55, 'rgba(255,190,60,0.32)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  // Tia sao kim cương 4 cánh bling-bling sắc nét
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.beginPath();
  ctx.moveTo(half, 2);
  ctx.quadraticCurveTo(half + 4, half - 4, size - 2, half);
  ctx.quadraticCurveTo(half + 4, half + 4, half, size - 2);
  ctx.quadraticCurveTo(half - 4, half + 4, 2, half);
  ctx.quadraticCurveTo(half - 4, half - 4, half, 2);
  ctx.closePath();
  ctx.fill();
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
    canvas.className = 'duel-shatter-3d-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    Object.assign(canvas.style, {
      position: 'fixed',
      inset: '0',
      width: 'calc(100 * var(--vw, 1vw))',
      height: 'calc(100 * var(--vh, 1vh))',
      zIndex: '1245',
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
      -window.innerWidth / 2,
      window.innerWidth / 2,
      window.innerHeight / 2,
      -window.innerHeight / 2,
      -1000,
      1000
    );
    camera.position.set(0, 0, 500);
    camera.lookAt(0, 0, 0);

    const sparkPos = new Float32Array(MAX_SPARKS * 3);
    const sparkCol = new Float32Array(MAX_SPARKS * 3);
    const sparkGeom = new THREE.BufferGeometry();
    sparkGeom.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    sparkGeom.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
    const sparkPoints = new THREE.Points(sparkGeom, new THREE.PointsMaterial({
      size: 13,
      sizeAttenuation: false,
      map: createSparkTexture(THREE),
      vertexColors: true,
      transparent: true,
      opacity: 1,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      depthWrite: false
    }));
    sparkPoints.renderOrder = 3;
    sparkPoints.visible = false;
    sparkGeom.setDrawRange(0, 0);
    scene.add(sparkPoints);

    const shockwaves = [];
    const waveGeom = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < MAX_WAVES; i += 1) {
      const m = new THREE.Mesh(
        waveGeom,
        new THREE.ShaderMaterial({
          vertexShader: SHOCKWAVE_VS,
          fragmentShader: SHOCKWAVE_FS,
          uniforms: { uT: { value: 0 }, uOpacity: { value: 0 } },
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      m.renderOrder = 2;
      m.visible = false;
      scene.add(m);
      shockwaves.push(m);
    }

    sharedCanvas = canvas;
    sharedRenderer = renderer;
    sharedScene = scene;
    sharedCamera = camera;
    sharedSparkPoints = sparkPoints;
    sharedSparkPos = sparkPos;
    sharedSparkCol = sparkCol;
    sharedShockwaves = shockwaves;
    return true;
  } catch (error) {
    console.warn('Không thể khởi tạo Card Shatter 3D renderer:', error);
    return false;
  }
}

export async function warmupCardShatter3dRenderer() {
  if (!(await ensureSharedContext()) || !sharedThree) return;
  try {
    const THREE = sharedThree;
    // Biên dịch sẵn cả 2 shader (Shockwave + Fracture) để lần nổ đầu tiên chạy tức thì 0ms
    const dummyGeom = buildFracturedCardGeometry(THREE, 10, 10, 1, 1);
    const dummyCanvas = document.createElement('canvas');
    dummyCanvas.width = 4;
    dummyCanvas.height = 4;
    const dummyTex = new THREE.CanvasTexture(dummyCanvas);
    const dummyMat = new THREE.ShaderMaterial({
      vertexShader: FRACTURE_VS,
      fragmentShader: FRACTURE_FS,
      uniforms: {
        uTime: { value: 0.1 },
        uProgress: { value: 0.1 },
        uMap: { value: dummyTex }
      },
      transparent: true,
      side: THREE.DoubleSide
    });
    const dummyMesh = new THREE.Mesh(dummyGeom, dummyMat);
    sharedScene.add(dummyMesh);
    sharedShockwaves[0].visible = true;
    sharedRenderer.render(sharedScene, sharedCamera);
    sharedShockwaves[0].visible = false;
    sharedScene.remove(dummyMesh);
    dummyGeom.dispose();
    dummyTex.dispose();
    dummyMat.dispose();
    sharedRenderer.clear();
  } catch {
    // Ignore warmup errors
  }
}

function drawCardBack(ctx, w, h) {
  ctx.fillStyle = '#c89d66';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#8b512c';
  ctx.fillRect(8, 8, w - 16, h - 16);
  ctx.strokeStyle = '#3a1e0d';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.fillStyle = '#484848';
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, w * 0.24, h * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1f1f1f';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function captureElementCardTexture(THREE, visualEl, bounds) {
  const isHorizontal = bounds.width > bounds.height * 1.08;
  const cw = isHorizontal ? 312 : 216;
  const ch = isHorizontal ? 216 : 312;
  const c = document.createElement('canvas');
  c.width = cw;
  c.height = ch;
  const ctx = c.getContext('2d');

  const isFaceDown = Boolean(
    visualEl.classList?.contains('card--back')
    || visualEl.classList?.contains('duel-field-monster--face-down')
    || visualEl.querySelector?.('.card--back')
  );

  const drawUpright = (w, h) => {
    if (isFaceDown) {
      drawCardBack(ctx, w, h);
      return;
    }

    const cat = String(
      visualEl.getAttribute?.('data-card-category')
      || visualEl.closest?.('[data-card-category]')?.getAttribute('data-card-category')
      || (visualEl.classList?.contains('card--spell') ? 'spell' : '')
      || (visualEl.classList?.contains('card--trap') ? 'trap' : '')
    ).toLowerCase();

    const bgColor = cat === 'spell'
      ? '#166654'
      : cat === 'trap'
        ? '#7d2a5c'
        : cat === 'fusion'
          ? '#4f3078'
          : '#2b2116';
    const borderColor = cat === 'spell'
      ? '#4ee0b8'
      : cat === 'trap'
        ? '#e879b9'
        : '#d9b24c';

    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);

    // Tìm ảnh artwork thật của lá bài trong DOM
    const imgs = Array.from(visualEl.querySelectorAll?.('img') || []);
    const artImg = imgs.find((im) => im.complete && im.naturalWidth > 0) || null;
    if (artImg) {
      const pad = 8;
      const artTop = 10;
      const artW = w - pad * 2;
      const artH = Math.round(h * 0.72);
      const scale = Math.max(artW / artImg.naturalWidth, artH / artImg.naturalHeight);
      const dw = artImg.naturalWidth * scale;
      const dh = artImg.naturalHeight * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(pad, artTop, artW, artH);
      ctx.clip();
      ctx.drawImage(artImg, pad + (artW - dw) / 2, artTop + (artH - dh) / 2, dw, dh);
      ctx.restore();
    }

    // Vẽ thanh tên / chỉ số phía dưới cho giống thẻ bài thật trên sân
    const statEls = visualEl.querySelectorAll?.('.duel-field-monster__stat-val, .card-face__stat-val');
    if (statEls && statEls.length >= 2) {
      ctx.fillStyle = 'rgba(10, 14, 24, 0.85)';
      ctx.fillRect(8, Math.round(h * 0.78), w - 16, Math.round(h * 0.18));
      ctx.fillStyle = '#fff3c4';
      ctx.font = 'bold 17px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`ATK ${statEls[0].textContent || ''} / DEF ${statEls[1].textContent || ''}`, w / 2, Math.round(h * 0.90), w - 22);
    } else {
      const nameEl = visualEl.querySelector?.('.card-face__name, .duel-field-monster__name');
      const label = nameEl?.textContent?.trim() || (cat === 'spell' ? 'Bài Phép' : cat === 'trap' ? 'Bài Bẫy' : '');
      if (label) {
        ctx.fillStyle = 'rgba(10, 14, 24, 0.75)';
        ctx.fillRect(8, Math.round(h * 0.79), w - 16, Math.round(h * 0.16));
        ctx.fillStyle = '#fff6d1';
        ctx.font = 'bold 17px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w / 2, Math.round(h * 0.90), w - 22);
      }
    }

    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
  };

  if (isHorizontal) {
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.rotate(-Math.PI / 2);
    drawUpright(ch, cw);
    ctx.restore();
  } else {
    drawUpright(cw, ch);
  }

  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function buildFracturedCardGeometry(THREE, width, height, cols = 4, rows = 6) {
  const pts = [];
  for (let r = 0; r <= rows; r += 1) {
    const rowPts = [];
    for (let c = 0; c <= cols; c += 1) {
      let u = c / cols;
      let v = r / rows;
      if (c > 0 && c < cols) u += (Math.random() - 0.5) * (0.58 / cols);
      if (r > 0 && r < rows) v += (Math.random() - 0.5) * (0.58 / rows);
      rowPts.push([u, v]);
    }
    pts.push(rowPts);
  }

  const triangles = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const p00 = pts[r][c];
      const p10 = pts[r][c + 1];
      const p01 = pts[r + 1][c];
      const p11 = pts[r + 1][c + 1];
      if ((r + c) % 2 === 0) {
        triangles.push([p00, p10, p11]);
        triangles.push([p00, p11, p01]);
      } else {
        triangles.push([p00, p10, p01]);
        triangles.push([p10, p11, p01]);
      }
    }
  }

  const vertCount = triangles.length * 3;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const centroids = new Float32Array(vertCount * 3);
  const vels = new Float32Array(vertCount * 3);
  const rotVels = new Float32Array(vertCount * 3);
  const barys = new Float32Array(vertCount * 3);

  const cardScale = Math.max(56, Math.max(width, height));
  let vi = 0;
  for (let t = 0; t < triangles.length; t += 1) {
    const tri = triangles[t];
    const coords = tri.map(([u, v]) => [
      (u - 0.5) * width,
      (v - 0.5) * height,
      0
    ]);
    const cx = (coords[0][0] + coords[1][0] + coords[2][0]) / 3;
    const cy = (coords[0][1] + coords[1][1] + coords[2][1]) / 3;
    const dirAngle = Math.atan2(cy, cx) + (Math.random() - 0.5) * 0.35;
    const distNorm = Math.hypot(cx, cy) / Math.max(1, Math.hypot(width * 0.5, height * 0.5));
    const spd = cardScale * (0.9 + distNorm * 1.25 + Math.random() * 0.45);
    const vx = Math.cos(dirAngle) * spd;
    const vy = Math.sin(dirAngle) * spd;
    const vz = 0;
    const rvx = (Math.random() - 0.5) * 14;
    const rvy = (Math.random() - 0.5) * 14;
    const rvz = (Math.random() - 0.5) * 11;

    for (let k = 0; k < 3; k += 1) {
      positions[vi * 3] = coords[k][0];
      positions[vi * 3 + 1] = coords[k][1];
      positions[vi * 3 + 2] = 0;
      uvs[vi * 2] = tri[k][0];
      uvs[vi * 2 + 1] = tri[k][1];
      centroids[vi * 3] = cx;
      centroids[vi * 3 + 1] = cy;
      centroids[vi * 3 + 2] = 0;
      vels[vi * 3] = vx;
      vels[vi * 3 + 1] = vy;
      vels[vi * 3 + 2] = vz;
      rotVels[vi * 3] = rvx;
      rotVels[vi * 3 + 1] = rvy;
      rotVels[vi * 3 + 2] = rvz;
      barys[vi * 3] = k === 0 ? 1 : 0;
      barys[vi * 3 + 1] = k === 1 ? 1 : 0;
      barys[vi * 3 + 2] = k === 2 ? 1 : 0;
      vi += 1;
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setAttribute('aCentroid', new THREE.BufferAttribute(centroids, 3));
  geom.setAttribute('aVel', new THREE.BufferAttribute(vels, 3));
  geom.setAttribute('aRotVel', new THREE.BufferAttribute(rotVels, 3));
  geom.setAttribute('aBary', new THREE.BufferAttribute(barys, 3));
  return geom;
}

/**
 * Phát hiệu ứng nổ 3D chính lá bài thật vỡ mảnh cho 1 lá hoặc đồng loạt nhiều lá.
 */
export async function playCardShatter3dMotion(targets = [], duration = 880) {
  if (!targets.length) return;
  const ready = await ensureSharedContext();
  if (!ready || !sharedThree) {
    targets.forEach((target) => {
      const visual = target?.querySelector?.('.duel-field-monster, .card') || target;
      if (visual) visual.style.visibility = 'hidden';
    });
    return;
  }

  const THREE = sharedThree;
  const zoom = window.__desktopZoomFactor || 1;
  sharedCanvas.style.display = 'block';
  const canvasRect = sharedCanvas.getBoundingClientRect();
  const vw = canvasRect.width || ((window.innerWidth || 1280) / zoom);
  const vh = canvasRect.height || ((window.innerHeight || 720) / zoom);
  const canvasCenterX = canvasRect.left + vw / 2;
  const canvasCenterY = canvasRect.top + vh / 2;
  sharedRenderer.setSize(Math.round(vw), Math.round(vh), false);
  sharedCamera.left = -vw / 2;
  sharedCamera.right = vw / 2;
  sharedCamera.top = vh / 2;
  sharedCamera.bottom = -vh / 2;
  sharedCamera.updateProjectionMatrix();

  const sparkPalette = [
    new THREE.Color('#ffffff'),
    new THREE.Color('#fff9db'),
    new THREE.Color('#ffe066'),
    new THREE.Color('#ffbe3b'),
    new THREE.Color('#b8f4ff')
  ];

  const batchMeshes = [];
  const waveData = [];
  const sparkData = [];
  const hiddenVisuals = [];
  const isLargeBatch = targets.length > 3;
  const gridCols = isLargeBatch ? 3 : 4;
  const gridRows = isLargeBatch ? 5 : 6;
  const sparksPerCard = isLargeBatch ? 34 : 68;

  let maxCardSize = 0;
  targets.forEach((target, idx) => {
    const visual = target?.querySelector?.('.duel-field-monster, .card') || target;
    if (!visual) return;
    const bounds = visual.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const cardSize = Math.max(bounds.width, bounds.height);
    if (cardSize > maxCardSize) maxCardSize = cardSize;

    const tex = captureElementCardTexture(THREE, visual, bounds);
    const originalOpacity = visual.style.opacity;
    hiddenVisuals.push({ visual, originalOpacity });

    const cx = (bounds.left + bounds.width / 2) - canvasCenterX;
    const cy = canvasCenterY - (bounds.top + bounds.height / 2);

    const geom = buildFracturedCardGeometry(THREE, bounds.width, bounds.height, gridCols, gridRows);
    const mat = new THREE.ShaderMaterial({
      vertexShader: FRACTURE_VS,
      fragmentShader: FRACTURE_FS,
      uniforms: {
        uTime: { value: 0 },
        uProgress: { value: 0 },
        uMap: { value: tex }
      },
      transparent: true,
      side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.set(cx, cy, 0);
    mesh.renderOrder = 1;
    sharedScene.add(mesh);
    batchMeshes.push(mesh);

    if (idx < sharedShockwaves.length) {
      const sw = sharedShockwaves[idx];
      sw.position.set(cx, cy, 0);
      const sz = cardSize * 3.45;
      sw.scale.set(sz, sz, 1);
      sw.visible = true;
      waveData.push(sw);
    }

    for (let i = 0; i < sparksPerCard && sparkData.length < MAX_SPARKS; i += 1) {
      const a = (i / sparksPerCard) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = cardSize * (1.25 + Math.random() * 1.95);
      const col = sparkPalette[i % sparkPalette.length];
      const si = sparkData.length;
      sharedSparkCol[si * 3] = col.r;
      sharedSparkCol[si * 3 + 1] = col.g;
      sharedSparkCol[si * 3 + 2] = col.b;
      sparkData.push({
        x: cx + (Math.random() - 0.5) * bounds.width * 0.38,
        y: cy + (Math.random() - 0.5) * bounds.height * 0.38,
        z: 0,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        vz: 0,
        twinklePhase: Math.random() * Math.PI * 2,
        baseR: col.r,
        baseG: col.g,
        baseB: col.b
      });
    }
  });

  if (!batchMeshes.length) {
    sharedCanvas.style.display = 'none';
    return;
  }

  // Co giãn kích thước hạt bling tỉ lệ chuẩn theo kích thước thật của lá bài trên sân (nhỏ gọn, sắc nét)
  sharedSparkPoints.material.size = Math.max(9, Math.min(16, maxCardSize * 0.135));

  // Ghi tọa độ khung hình đầu tiên của hạt sáng trước khi render (không bao giờ để sót hạt ở tâm 0,0)
  for (let i = 0; i < sparkData.length; i += 1) {
    const sp = sparkData[i];
    sharedSparkPos[i * 3] = sp.x;
    sharedSparkPos[i * 3 + 1] = sp.y;
    sharedSparkPos[i * 3 + 2] = sp.z;
  }
  sharedSparkPoints.geometry.attributes.position.needsUpdate = true;
  sharedSparkPoints.geometry.attributes.color.needsUpdate = true;
  sharedSparkPoints.geometry.setDrawRange(0, sparkData.length);
  sharedSparkPoints.visible = sparkData.length > 0;
  for (let i = waveData.length; i < sharedShockwaves.length; i += 1) {
    sharedShockwaves[i].visible = false;
  }

  const startTime = performance.now();

  const renderFrame = (now) => {
    const elapsed = Math.max(0, now - startTime);
    const t = Math.max(0, Math.min(1, elapsed / duration));
    const sec = elapsed / 1000;
    const drag = Math.exp(-sec * 1.45);

    for (let i = 0; i < batchMeshes.length; i += 1) {
      batchMeshes[i].material.uniforms.uTime.value = sec;
      batchMeshes[i].material.uniforms.uProgress.value = t;
    }

    const sparkEase = 1 - Math.pow(1 - t, 2.2);
    for (let i = 0; i < sparkData.length; i += 1) {
      const sp = sparkData[i];
      sharedSparkPos[i * 3] = sp.x + sp.vx * sparkEase * 0.92;
      sharedSparkPos[i * 3 + 1] = sp.y + sp.vy * sparkEase * 0.92;
      sharedSparkPos[i * 3 + 2] = 0;
      const tw = 0.55 + 0.45 * Math.sin(sec * 26 + sp.twinklePhase);
      sharedSparkCol[i * 3] = sp.baseR * tw;
      sharedSparkCol[i * 3 + 1] = sp.baseG * tw;
      sharedSparkCol[i * 3 + 2] = sp.baseB * tw;
    }
    sharedSparkPoints.geometry.attributes.position.needsUpdate = true;
    sharedSparkPoints.geometry.attributes.color.needsUpdate = true;
    sharedSparkPoints.material.opacity = t < 0.48 ? 1 : Math.max(0, 1 - (t - 0.48) / 0.52);

    const wT = Math.min(1, t / 0.64);
    const wOp = wT < 1 ? (1 - Math.pow(wT, 1.45)) : 0;
    for (let i = 0; i < waveData.length; i += 1) {
      waveData[i].material.uniforms.uT.value = wT;
      waveData[i].material.uniforms.uOpacity.value = wOp;
    }

    sharedRenderer.render(sharedScene, sharedCamera);
    return t;
  };

  // Render khung hình 0 NGAY LẬP TỨC cùng lúc ẩn lá bài gốc -> không bao giờ có khung trống hay chấm đen giữa bàn!
  renderFrame(startTime);
  hiddenVisuals.forEach(({ visual }) => {
    visual.style.visibility = 'hidden';
  });

  return new Promise((resolve) => {
    const tick = (now) => {
      const t = renderFrame(now);
      if (t < 1) {
        window.requestAnimationFrame(tick);
      } else {
        batchMeshes.forEach((m) => {
          sharedScene.remove(m);
          m.geometry.dispose();
          m.material.uniforms.uMap.value.dispose();
          m.material.dispose();
        });
        waveData.forEach((w) => {
          w.visible = false;
        });
        sharedSparkPoints.visible = false;
        sharedSparkPoints.geometry.setDrawRange(0, 0);
        sharedRenderer.clear();
        sharedCanvas.style.display = 'none';
        hiddenVisuals.forEach(({ visual, originalOpacity }) => {
          visual.style.visibility = 'hidden';
          visual.style.opacity = originalOpacity;
        });
        resolve();
      }
    };

    window.requestAnimationFrame(tick);
  });
}
