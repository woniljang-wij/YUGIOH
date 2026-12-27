const TAU = Math.PI * 2;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

async function loadThreeFromImportMap() {
  if (typeof document === 'undefined') return null;
  const importMap = document.querySelector('script[type="importmap"]');
  const threeUrl = importMap
    ? JSON.parse(importMap.textContent || '{}').imports?.three
    : null;
  if (!threeUrl) return null;
  try {
    return await import(/* @vite-ignore */ threeUrl);
  } catch (error) {
    console.warn('Không tải được Three.js cho tia sáng xanh Rồng Trắng Mắt Xanh Thể Rắn:', error);
    return null;
  }
}

function createRadialGlowTexture(THREE, inner, mid, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, mid);
  g.addColorStop(0.75, outer);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRingWaveTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 24, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.62, 'rgba(68, 198, 255, 0.16)');
  g.addColorStop(0.78, 'rgba(185, 242, 255, 0.92)');
  g.addColorStop(0.9, 'rgba(24, 128, 255, 0.55)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbonGeometry(THREE, points, width) {
  const segCount = points.length - 1;
  const positions = new Float32Array(points.length * 2 * 3);
  const indices = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    // Đầu trên & chân tia mảnh nhẹ để tạo cảm giác tia năng lượng sắc bén
    const taper = i === points.length - 1 ? 0.55 : 1;
    const half = width * 0.5 * taper;
    const base = i * 6;
    positions[base] = p.x + nx * half;
    positions[base + 1] = p.y + ny * half;
    positions[base + 2] = 0;
    positions[base + 3] = p.x - nx * half;
    positions[base + 4] = p.y - ny * half;
    positions[base + 5] = 0;
    if (i < segCount) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  return geo;
}

function generateBoltPoints(startX, startY, endX, endY, segments, jitter, seed) {
  const pts = [];
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const edgeDamp = Math.sin(t * Math.PI);
    const offset = i === 0 || i === segments
      ? 0
      : Math.sin(seed * 7.13 + i * 3.91) * jitter * edgeDamp;
    pts.push({
      x: startX + (endX - startX) * t + offset,
      y: startY + (endY - startY) * t
    });
  }
  return pts;
}

export async function playSolidDragonBlueBeamMotion(targetZoneEl) {
  if (typeof window === 'undefined' || !targetZoneEl) return;
  const rect = targetZoneEl.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) return;

  const viewW = Math.max(320, window.innerWidth || 1280);
  const viewH = Math.max(320, window.innerHeight || 720);
  const targetX = rect.left + rect.width * 0.5;
  const targetY = rect.top + rect.height * 0.5;
  const cardScale = Math.max(rect.width, rect.height, 84);

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    await new Promise((r) => window.setTimeout(r, 360));
    return;
  }

  const overlay = document.createElement('div');
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '1260',
    pointerEvents: 'none'
  });
  document.body.appendChild(overlay);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    overlay.remove();
    return;
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(viewW, viewH);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  overlay.appendChild(renderer.domElement);

  // OrthographicCamera khớp 1:1 pixel màn hình (gốc tọa độ trên-trái -> y hướng xuống đổi dấu)
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, viewW, 0, -viewH, -100, 100);
  camera.position.z = 20;

  const disposables = [];
  const track = (x) => {
    disposables.push(x);
    return x;
  };

  // Tọa độ trong không gian OrthographicCamera (y âm hướng xuống)
  const tx = targetX;
  const ty = -targetY;
  const topY = 20;

  const glowMatOuter = track(new THREE.MeshBasicMaterial({
    color: 0x1b8dff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const glowMatMid = track(new THREE.MeshBasicMaterial({
    color: 0x62e2ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const coreMat = track(new THREE.MeshBasicMaterial({
    color: 0xf0fbff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const branchMat = track(new THREE.MeshBasicMaterial({
    color: 0x74e8ff,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));

  const boltGroup = new THREE.Group();
  scene.add(boltGroup);
  let dynamicGeos = [];
  const rebuildBolts = (strikeFrac, seed) => {
    dynamicGeos.forEach((g) => g.dispose());
    dynamicGeos = [];
    while (boltGroup.children.length) boltGroup.remove(boltGroup.children[0]);

    const curEndY = topY + (ty - topY) * strikeFrac;
    const pts = generateBoltPoints(tx, topY, tx, curEndY, 14, 22, seed);

    const gOuter = buildRibbonGeometry(THREE, pts, 34);
    const gMid = buildRibbonGeometry(THREE, pts, 16);
    const gCore = buildRibbonGeometry(THREE, pts, 6.5);
    dynamicGeos.push(gOuter, gMid, gCore);
    boltGroup.add(new THREE.Mesh(gOuter, glowMatOuter));
    boltGroup.add(new THREE.Mesh(gMid, glowMatMid));
    boltGroup.add(new THREE.Mesh(gCore, coreMat));

    // 2 nhánh sét xanh dương phụ tỏa dọc hai bên
    if (strikeFrac > 0.35) {
      [-1, 1].forEach((dir, bIdx) => {
        const startIdx = Math.min(pts.length - 2, 5 + bIdx * 3);
        const p0 = pts[startIdx];
        const bPts = generateBoltPoints(
          p0.x,
          p0.y,
          p0.x + dir * (48 + bIdx * 18),
          Math.max(ty, p0.y - 120),
          6,
          14,
          seed + bIdx * 3.7
        );
        const gB = buildRibbonGeometry(THREE, bPts, 5.5);
        dynamicGeos.push(gB);
        boltGroup.add(new THREE.Mesh(gB, branchMat));
      });
    }
  };

  // Quầng sáng xanh dương + vòng sóng xung kích + tia lửa điện tại đúng lá bài mục tiêu
  const impactTex = track(createRadialGlowTexture(
    THREE,
    'rgba(255, 255, 255, 1)',
    'rgba(96, 224, 255, 0.92)',
    'rgba(20, 118, 255, 0.35)'
  ));
  const waveTex = track(createRingWaveTexture(THREE));

  const impactMat = track(new THREE.SpriteMaterial({
    map: impactTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const impactSprite = new THREE.Sprite(impactMat);
  impactSprite.position.set(tx, ty, 2);
  scene.add(impactSprite);

  const waveMat = track(new THREE.SpriteMaterial({
    map: waveTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const waveSprite = new THREE.Sprite(waveMat);
  waveSprite.position.set(tx, ty, 1.5);
  scene.add(waveSprite);

  const sparks = [];
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * TAU + (i % 3) * 0.14;
    const dist = cardScale * (0.72 + (i % 4) * 0.24);
    const mat = track(new THREE.SpriteMaterial({
      map: impactTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    }));
    const sp = new THREE.Sprite(mat);
    sp.position.set(tx, ty, 3);
    scene.add(sp);
    sparks.push({
      sp,
      mat,
      dx: Math.cos(a) * dist,
      dy: Math.sin(a) * dist,
      sz: 12 + (i % 3) * 7
    });
  }

  const DURATION_MS = 780;
  let lastJitterStep = -1;

  await new Promise((resolve) => {
    const startTime = performance.now();
    const tick = (now) => {
      const elapsed = now - startTime;
      const p = clamp01(elapsed / DURATION_MS);

      // 0..140ms: Tia sáng giật tốc độ cao từ đỉnh xuống đúng lá bài
      const strikeFrac = clamp01(elapsed / 130);
      const jitterStep = Math.floor(elapsed / 42);
      if (jitterStep !== lastJitterStep) {
        lastJitterStep = jitterStep;
        rebuildBolts(strikeFrac, jitterStep + 1.2);
      }

      // Độ sáng tia sét chính: bùng mạnh 0..380ms rồi tắt dần 380..620ms
      const boltAlpha = p < 0.14
        ? (p / 0.14)
        : p < 0.5
          ? 1
          : Math.max(0, 1 - (p - 0.5) / 0.32);
      glowMatOuter.opacity = boltAlpha * 0.62;
      glowMatMid.opacity = boltAlpha * 0.88;
      coreMat.opacity = boltAlpha * 0.98;
      branchMat.opacity = boltAlpha * 0.72;

      // Hiệu ứng đánh trúng mặt lá bài (bắt đầu ngay khi tia chạm tới lá bài tại p >= 0.14)
      if (p >= 0.14) {
        const ip = clamp01((p - 0.14) / 0.86);
        const spread = easeOutCubic(ip);

        const impactAlpha = ip < 0.18 ? (ip / 0.18) : Math.max(0, 1 - (ip - 0.18) / 0.82);
        impactMat.opacity = impactAlpha * 0.95;
        const impSz = cardScale * (0.95 + spread * 1.45);
        impactSprite.scale.set(impSz, impSz, 1);

        const waveAlpha = ip < 0.12 ? (ip / 0.12) * 0.9 : Math.max(0, (1 - ip) * 0.9);
        waveMat.opacity = waveAlpha;
        const waveSz = cardScale * (0.75 + spread * 2.4);
        waveSprite.scale.set(waveSz, waveSz, 1);

        const sparkAlpha = Math.max(0, 1 - ip * 1.15);
        sparks.forEach((s) => {
          s.sp.position.set(tx + s.dx * spread, ty + s.dy * spread, 3);
          const sz = s.sz * (1.15 - ip * 0.7);
          s.sp.scale.set(sz, sz, 1);
          s.mat.opacity = sparkAlpha;
        });
      }

      renderer.render(scene, camera);
      if (elapsed < DURATION_MS) {
        window.requestAnimationFrame(tick);
      } else {
        resolve();
      }
    };
    window.requestAnimationFrame(tick);
  });

  try {
    dynamicGeos.forEach((g) => g.dispose());
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
  } catch {
    // bỏ qua lỗi giải phóng WebGL
  }
  overlay.remove();
}
