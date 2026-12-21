const DEFAULT_THREE_URL = '/assets/vendor/three/three.module.min.js';

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeInOutCubic(t) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - ((-2 * t + 2) ** 3) / 2;
}

async function loadThreeModule() {
  if (typeof document === 'undefined') return null;
  let threeUrl = DEFAULT_THREE_URL;
  const importMap = document.querySelector('script[type="importmap"]');
  if (importMap) {
    try {
      const parsed = JSON.parse(importMap.textContent || '{}');
      if (parsed?.imports?.three) threeUrl = parsed.imports.three;
    } catch {
      threeUrl = DEFAULT_THREE_URL;
    }
  }
  try {
    return await import(/* @vite-ignore */ threeUrl);
  } catch {
    return null;
  }
}

function createCoinFaceCanvas({ heads }) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.48;

  // Nền kim loại vàng sáng sắc nét giống video/ảnh tham chiếu
  const baseGrad = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.28, r * 0.05, cx, cy, r);
  baseGrad.addColorStop(0, '#fff38a');
  baseGrad.addColorStop(0.5, '#ffd430');
  baseGrad.addColorStop(0.86, '#eab015');
  baseGrad.addColorStop(1, '#c98c08');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, size, size);

  // Đường vát chìm tinh tế ở vòng trong
  ctx.save();
  ctx.strokeStyle = 'rgba(165, 108, 8, 0.34)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  if (!heads) {
    return canvas;
  }

  // Con Mắt Ngàn Năm chuẩn theo ảnh tham chiếu:
  // thanh cánh ngang thanh mảnh vươn sang trái & phải từ con mắt hình hạnh nhân ở giữa,
  // tròng tròn sắc nét + đồng tử đặc, và chữ V viền nhỏ ngay bên dưới.
  ctx.save();
  ctx.translate(cx, cy - size * 0.012);
  const scale = size / 512;
  ctx.scale(scale, scale);

  const ink = '#1a1104';
  const bevel = 'rgba(255, 240, 140, 0.65)';

  const drawEyeEmblem = (strokeColor, fillColor, offsetY, lineWidth) => {
    ctx.save();
    ctx.translate(0, offsetY);
    ctx.strokeStyle = strokeColor;
    ctx.fillStyle = fillColor;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Mí trên + thanh cánh ngang trái/phải
    ctx.beginPath();
    ctx.moveTo(-136, -10);
    ctx.lineTo(-54, -10);
    ctx.bezierCurveTo(-24, -46, 24, -46, 54, -10);
    ctx.lineTo(136, -10);
    ctx.stroke();

    // Mí dưới + thanh cánh ngang trái/phải
    ctx.beginPath();
    ctx.moveTo(-136, 10);
    ctx.lineTo(-54, 10);
    ctx.bezierCurveTo(-24, 46, 24, 46, 54, 10);
    ctx.lineTo(136, 10);
    ctx.stroke();

    // Nắp đầu gọn ở hai bên thanh cánh trái & phải
    ctx.beginPath();
    ctx.moveTo(-136, -10);
    ctx.lineTo(-136, 10);
    ctx.moveTo(136, -10);
    ctx.lineTo(136, 10);
    ctx.stroke();

    // Viền tròng mắt & đồng tử trung tâm
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();

    // Khía chữ V viền nhỏ căn giữa ngay dưới mí mắt dưới
    ctx.beginPath();
    ctx.moveTo(-15, 31);
    ctx.lineTo(0, 52);
    ctx.lineTo(15, 31);
    ctx.stroke();

    ctx.restore();
  };

  drawEyeEmblem(bevel, bevel, 2.5, 10);
  drawEyeEmblem(ink, ink, 0, 8.5);
  ctx.restore();

  return canvas;
}

function createSunburstTexture(THREE) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;
  const outer = size * 0.49;

  // Vầng sáng vàng dịu ở lõi
  const core = ctx.createRadialGradient(cx, cy, size * 0.08, cx, cy, outer);
  core.addColorStop(0, 'rgba(255, 244, 155, 0.95)');
  core.addColorStop(0.38, 'rgba(255, 212, 66, 0.55)');
  core.addColorStop(0.75, 'rgba(245, 178, 22, 0.14)');
  core.addColorStop(1, 'rgba(245, 178, 22, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // 10 tia sáng mặt trời vàng sắc nét tỏa ra ngoài
  const rayCount = 10;
  for (let i = 0; i < rayCount; i += 1) {
    const angle = (i / rayCount) * Math.PI * 2 - Math.PI / 2;
    const spread = 0.14;
    const grad = ctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, outer);
    grad.addColorStop(0, 'rgba(255, 236, 128, 0.85)');
    grad.addColorStop(0.6, 'rgba(255, 206, 56, 0.42)');
    grad.addColorStop(1, 'rgba(255, 196, 30, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(angle - spread) * outer, cy + Math.sin(angle - spread) * outer);
    ctx.lineTo(cx + Math.cos(angle + spread) * outer, cy + Math.sin(angle + spread) * outer);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace || undefined;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export async function playTimeWizardCoinToss(board, { heads = true, sourceZone = null } = {}) {
  if (typeof document === 'undefined' || !board) return;
  const reduceMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const rect = board.getBoundingClientRect();
  const width = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
  const height = Math.max(240, Math.round(rect.height || window.innerHeight || 720));

  const overlay = document.createElement('div');
  overlay.className = 'duel-coin-toss-overlay';
  Object.assign(overlay.style, {
    position: 'absolute',
    inset: '0',
    pointerEvents: 'none',
    zIndex: '72',
    overflow: 'hidden'
  });
  board.appendChild(overlay);

  const THREE = await loadThreeModule();
  if (!THREE) {
    overlay.remove();
    return;
  }

  let renderer = null;
  const disposables = [];

  try {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0.15, 7.6);
    camera.lookAt(0, 0, 0);

    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    Object.assign(renderer.domElement.style, {
      width: '100%',
      height: '100%',
      display: 'block'
    });
    overlay.appendChild(renderer.domElement);

    // Ánh sáng studio mạnh để màu vàng luôn rực rỡ (không bị tối/xỉn khi không có envMap)
    const hemiLight = new THREE.HemisphereLight(0xfffbe0, 0xd4961a, 1.45);
    scene.add(hemiLight);

    const ambientLight = new THREE.AmbientLight(0xfff4cc, 1.1);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xfffbe8, 1.65);
    keyLight.position.set(2.2, 3.6, 5.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffd24c, 0.9);
    rimLight.position.set(-2.8, -1.5, 3.5);
    scene.add(rimLight);

    // Tính vị trí lệch ban đầu từ ô của Time Wizard nếu có
    let startX = 0;
    let startY = -0.55;
    if (sourceZone) {
      const sRect = sourceZone.getBoundingClientRect();
      const nx = ((sRect.left + sRect.width / 2 - rect.left) / width) * 2 - 1;
      const ny = -(((sRect.top + sRect.height / 2 - rect.top) / height) * 2 - 1);
      startX = nx * 2.1;
      startY = ny * 1.4;
    }

    // Mặt phẳng tia sáng mặt trời phía sau đồng xu khi lật ngửa (kích thước khớp đồng xu bằng chiều rộng lá bài)
    const sunburstTex = createSunburstTexture(THREE);
    let raysMesh = null;
    if (sunburstTex) {
      disposables.push(sunburstTex);
      const raysGeo = new THREE.PlaneGeometry(1.5, 1.5);
      const raysMat = new THREE.MeshBasicMaterial({
        map: sunburstTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      raysMesh = new THREE.Mesh(raysGeo, raysMat);
      raysMesh.position.set(0, 0.04, -0.25);
      scene.add(raysMesh);
      disposables.push(raysGeo, raysMat);
    }

    // Tạo nhóm Đồng Xu Vàng 3D (tỉ lệ ~1 chiều rộng lá bài như trong video tham chiếu)
    const coinGroup = new THREE.Group();
    const coinRadius = 0.34;
    const coinThickness = 0.075;

    const goldMaterial = new THREE.MeshStandardMaterial({
      color: 0xffd738,
      metalness: 0.25,
      roughness: 0.28,
      emissive: 0x5c4200,
      emissiveIntensity: 0.24
    });
    disposables.push(goldMaterial);

    const bodyGeo = new THREE.CylinderGeometry(coinRadius, coinRadius, coinThickness, 72);
    bodyGeo.rotateX(Math.PI / 2);
    const bodyMesh = new THREE.Mesh(bodyGeo, goldMaterial);
    coinGroup.add(bodyMesh);
    disposables.push(bodyGeo);

    // Viền ngoài nổi điêu khắc trên cả hai mặt
    const rimGeo = new THREE.TorusGeometry(coinRadius * 0.92, 0.032, 20, 72);
    const frontRim = new THREE.Mesh(rimGeo, goldMaterial);
    frontRim.position.z = coinThickness * 0.5;
    const backRim = new THREE.Mesh(rimGeo, goldMaterial);
    backRim.position.z = -coinThickness * 0.5;
    coinGroup.add(frontRim, backRim);
    disposables.push(rimGeo);

    // Mặt trước (+Z): họa tiết Con Mắt Ngàn Năm
    const headsCanvas = createCoinFaceCanvas({ heads: true });
    const headsTex = new THREE.CanvasTexture(headsCanvas);
    headsTex.colorSpace = THREE.SRGBColorSpace || undefined;
    headsTex.anisotropy = 4;
    const headsMat = new THREE.MeshStandardMaterial({
      map: headsTex,
      metalness: 0.18,
      roughness: 0.34,
      emissive: 0x4a3400,
      emissiveIntensity: 0.22
    });
    const faceGeo = new THREE.CircleGeometry(coinRadius * 0.9, 72);
    const headsFace = new THREE.Mesh(faceGeo, headsMat);
    headsFace.position.z = coinThickness * 0.5 + 0.003;
    coinGroup.add(headsFace);
    disposables.push(headsTex, headsMat, faceGeo);

    // Mặt sau (-Z): bề mặt vàng trơn láng hoàn toàn
    const tailsCanvas = createCoinFaceCanvas({ heads: false });
    const tailsTex = new THREE.CanvasTexture(tailsCanvas);
    tailsTex.colorSpace = THREE.SRGBColorSpace || undefined;
    tailsTex.anisotropy = 4;
    const tailsMat = new THREE.MeshStandardMaterial({
      map: tailsTex,
      metalness: 0.2,
      roughness: 0.3,
      emissive: 0x4a3400,
      emissiveIntensity: 0.22
    });
    const tailsFace = new THREE.Mesh(faceGeo, tailsMat);
    tailsFace.rotation.y = Math.PI;
    tailsFace.position.z = -(coinThickness * 0.5 + 0.003);
    coinGroup.add(tailsFace);
    disposables.push(tailsTex, tailsMat);

    scene.add(coinGroup);

    const tossDuration = reduceMotion ? 120 : 900;
    const revealDuration = reduceMotion ? 360 : 750;
    const fadeDuration = reduceMotion ? 120 : 200;
    const totalDuration = tossDuration + revealDuration + fadeDuration;
    const targetFlipX = (heads ? 6 : 5) * Math.PI * 2 + (heads ? 0 : Math.PI);
    const targetY = 0.04;

    await new Promise((resolve) => {
      const startTime = performance.now();
      let rafId = 0;

      const tick = (now) => {
        const elapsed = now - startTime;
        if (elapsed >= totalDuration) {
          resolve();
          return;
        }

        if (elapsed < tossDuration) {
          const t = clamp01(elapsed / tossDuration);
          const eased = easeOutCubic(t);
          const arcY = Math.sin(t * Math.PI) * 0.8;
          coinGroup.position.x = startX * (1 - eased);
          coinGroup.position.y = startY * (1 - eased) + targetY * eased + arcY;
          coinGroup.position.z = Math.sin(t * Math.PI) * 0.5;
          coinGroup.rotation.x = targetFlipX * easeInOutCubic(t);
          coinGroup.rotation.y = Math.sin(t * Math.PI * 2) * 0.2 * (1 - t);
          coinGroup.rotation.z = Math.sin(t * Math.PI) * 0.12 * (1 - t);
          const scale = 0.72 + 0.28 * eased;
          coinGroup.scale.setScalar(scale);
          if (raysMesh) raysMesh.material.opacity = 0;
        } else if (elapsed < tossDuration + revealDuration) {
          const rt = clamp01((elapsed - tossDuration) / revealDuration);
          coinGroup.position.set(0, targetY, 0);
          coinGroup.rotation.set(heads ? 0 : Math.PI, 0, 0);
          const settleScale = 1 + Math.sin(rt * Math.PI) * 0.05;
          coinGroup.scale.setScalar(settleScale);

          if (raysMesh) {
            const rayFadeIn = clamp01(rt / 0.22);
            const rayPulse = 0.84 + 0.16 * Math.sin(rt * Math.PI * 4);
            raysMesh.material.opacity = (heads ? 0.92 : 0.45) * rayFadeIn * rayPulse;
            raysMesh.rotation.z = rt * 0.24;
            raysMesh.scale.setScalar(0.92 + 0.12 * easeOutCubic(rt));
          }
        } else {
          const ft = clamp01((elapsed - tossDuration - revealDuration) / fadeDuration);
          const fadeOut = 1 - easeOutCubic(ft);
          coinGroup.position.set(0, targetY, 0);
          coinGroup.rotation.set(heads ? 0 : Math.PI, 0, 0);
          coinGroup.scale.setScalar(Math.max(0.01, fadeOut));
          if (raysMesh) {
            raysMesh.material.opacity *= fadeOut;
          }
        }

        renderer.render(scene, camera);
        rafId = window.requestAnimationFrame(tick);
      };

      rafId = window.requestAnimationFrame(tick);
      overlay.dataset.rafId = String(rafId);
    });
  } finally {
    if (overlay.dataset.rafId) {
      window.cancelAnimationFrame(Number(overlay.dataset.rafId));
    }
    for (const item of disposables) {
      item.dispose?.();
    }
    if (renderer) {
      renderer.forceContextLoss?.();
      renderer.dispose();
    }
    overlay.remove();
  }
}
