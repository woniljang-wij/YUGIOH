const TAU = Math.PI * 2;

const OUTCOME_LABELS = {
  1: 'Gửi 1 lá trên cùng bộ bài đối thủ vào Mộ',
  2: 'Đối thủ bỏ ngẫu nhiên 1 lá trên tay',
  3: 'Rút 2 lá bài',
  4: 'Đối thủ rút 1 lá bài',
  5: 'Phá hủy 1 quái thú đối thủ',
  6: 'Phá hủy 1 lá Phép/Bẫy đối thủ'
};

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * ((t - 1) ** 3) + c1 * ((t - 1) ** 2);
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
    console.warn('Không tải được Three.js cho Cỗ Máy Nguy Hiểm Loại 6, dùng Canvas 2D:', error);
    return null;
  }
}

function createStudioEnvMap(THREE, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#eef8ff');
  grad.addColorStop(0.24, '#6eb8ff');
  grad.addColorStop(0.48, '#173668');
  grad.addColorStop(0.68, '#0c1f3f');
  grad.addColorStop(0.86, '#48c8e8');
  grad.addColorStop(1, '#ffe49e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.fillRect(42, 24, 150, 38);
  ctx.fillRect(300, 18, 165, 44);
  ctx.fillStyle = 'rgba(130, 245, 255, 0.72)';
  ctx.fillRect(20, 118, 110, 30);
  ctx.fillRect(380, 112, 110, 30);
  ctx.fillStyle = 'rgba(255, 224, 130, 0.65)';
  ctx.fillRect(180, 198, 150, 28);

  const eqTex = new THREE.CanvasTexture(canvas);
  eqTex.mapping = THREE.EquirectangularReflectionMapping;
  eqTex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromEquirectangular(eqTex);
  eqTex.dispose();
  pmrem.dispose();
  return envRT;
}

function createFrontProjectedDomeGeometry(THREE, radius) {
  const geo = new THREE.SphereGeometry(radius, 36, 24);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (z >= -radius * 0.05) {
      // Chiếu UV trực tiếp lên mặt cong phía trước của quả cầu
      const u = clamp01(0.5 + (x / (radius * 1.76)));
      const v = clamp01(0.5 + (y / (radius * 1.76)));
      uv.setXY(i, u, v);
    } else {
      // Nửa sau quả cầu lấy vùng nền trắng sạch ở góc texture
      uv.setXY(i, 0.02, 0.02);
    }
  }
  uv.needsUpdate = true;
  return geo;
}

function createSphereArmorCanvas() {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Nền thép xanh cobalt sáng bóng trên toàn bộ khối cầu 3D
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#4f92e0');
  bg.addColorStop(0.32, '#2d68bd');
  bg.addColorStop(0.68, '#1a4282');
  bg.addColorStop(1, '#0d234a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Các đường chia mảng giáp theo kinh tuyến & vĩ tuyến trên khối cầu
  for (let i = 0; i < 12; i += 1) {
    const x = (i / 12) * w;
    ctx.strokeStyle = '#081326';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(165, 218, 255, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 3, 0);
    ctx.lineTo(x + 3, h);
    ctx.stroke();
  }

  [59, 103, 153, 197].forEach((y) => {
    ctx.strokeStyle = '#09152a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  });

  return canvas;
}

function createQuestionReelCanvas() {
  // Dải cuộn dọc chứa các dấu '?' đỏ nối tiếp nhau có vệt mờ chuyển động dọc
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 512);

  const count = 4;
  const step = 512 / count;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 92px "Impact", "Arial Black", sans-serif';

  for (let i = 0; i < count; i += 1) {
    const cy = i * step + step * 0.5;
    for (let dy = -16; dy <= 16; dy += 4) {
      const falloff = 1 - Math.abs(dy) / 18;
      ctx.fillStyle = `rgba(216, 34, 42, ${(0.09 + 0.16 * falloff).toFixed(3)})`;
      ctx.fillText('?', 64, cy + dy);
    }
    ctx.fillStyle = '#d8222a';
    ctx.fillText('?', 64, cy);
  }

  const sideShade = ctx.createLinearGradient(0, 0, 128, 0);
  sideShade.addColorStop(0, 'rgba(130, 148, 172, 0.34)');
  sideShade.addColorStop(0.16, 'rgba(255, 255, 255, 0)');
  sideShade.addColorStop(0.84, 'rgba(255, 255, 255, 0)');
  sideShade.addColorStop(1, 'rgba(130, 148, 172, 0.34)');
  ctx.fillStyle = sideShade;
  ctx.fillRect(0, 0, 128, 512);

  return canvas;
}

function createLandingReelCanvas(roll) {
  // Texture 2 tầng (256 x 512) cho 0.1 giây cuối trượt mượt số kết quả vào chính giữa
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const finalCanvas = createDomeSymbolCanvas(roll, { winner: true });
  ctx.drawImage(finalCanvas, 0, 0, 256, 256);

  const bg = ctx.createRadialGradient(105, 256 + 88, 13, 128, 256 + 128, 128);
  bg.addColorStop(0, '#ffffff');
  bg.addColorStop(0.68, '#f8fafc');
  bg.addColorStop(0.9, '#e4ecf4');
  bg.addColorStop(1, '#bcc9d8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 256, 256, 256);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 155px "Impact", "Arial Black", sans-serif';
  for (let dy = -18; dy <= 18; dy += 6) {
    const falloff = 1 - Math.abs(dy) / 22;
    ctx.fillStyle = `rgba(216, 34, 42, ${(0.08 + 0.14 * falloff).toFixed(3)})`;
    ctx.fillText('?', 128, 256 + 128 + dy);
  }
  ctx.fillStyle = '#d8222a';
  ctx.fillText('?', 128, 256 + 128);

  return canvas;
}

function createDomeSymbolCanvas(symbol, { winner = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  const bg = ctx.createRadialGradient(105, 88, 13, 128, 128, 128);
  if (winner) {
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.68, '#f8fafc');
    bg.addColorStop(0.9, '#e4ecf4');
    bg.addColorStop(1, '#bcc9d8');
  } else {
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.66, '#f4f9fc');
    bg.addColorStop(0.88, '#dceaf2');
    bg.addColorStop(1, '#b5cad6');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  const isQuestion = String(symbol) === '?';
  if (isQuestion) {
    const glow = ctx.createRadialGradient(128, 131, 12, 128, 131, 92);
    glow.addColorStop(0, 'rgba(255, 76, 56, 0.34)');
    glow.addColorStop(1, 'rgba(255, 76, 56, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 256);
  }

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = isQuestion
    ? '900 155px "Impact", "Arial Black", sans-serif'
    : '700 178px "Arial Rounded MT Bold", "Trebuchet MS", "Verdana", sans-serif';
  const text = String(symbol);
  const metrics = ctx.measureText(text);
  const ascent = metrics.actualBoundingBoxAscent || 60;
  const descent = metrics.actualBoundingBoxDescent || 60;
  const centeredY = 128 + (ascent - descent) * 0.5;
  ctx.shadowColor = isQuestion ? 'rgba(216, 34, 42, 0.65)' : 'rgba(216, 34, 42, 0.28)';
  ctx.shadowBlur = isQuestion ? 9 : 3;
  ctx.fillStyle = '#d8222a';
  if (!isQuestion) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#d8222a';
    ctx.strokeText(text, 128, centeredY);
  }
  ctx.fillText(text, 128, centeredY);
  ctx.restore();

  return canvas;
}

function createPlaqueCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 180;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, 180);
  grad.addColorStop(0, '#fff08a');
  grad.addColorStop(0.45, '#f7c132');
  grad.addColorStop(1, '#d38a14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 180);

  ctx.strokeStyle = '#2c1502';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 630, 170);

  ctx.strokeStyle = 'rgba(255, 252, 224, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(14, 14, 612, 152);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 112px "Segoe UI", "Arial", sans-serif';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#2f1602';
  ctx.strokeText('TYPE-6', 320, 96);
  ctx.fillStyle = '#ffe259';
  ctx.fillText('TYPE-6', 320, 96);

  return canvas;
}

function createGaugeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = '#22314a';
  ctx.fillRect(0, 0, 512, 512);

  ctx.beginPath();
  ctx.arc(cx, cy, 240, 0, TAU);
  const g1 = ctx.createLinearGradient(80, 60, 420, 450);
  g1.addColorStop(0, '#44597a');
  g1.addColorStop(0.5, '#2b3c58');
  g1.addColorStop(1, '#1b273b');
  ctx.fillStyle = g1;
  ctx.fill();

  ctx.lineWidth = 18;
  ctx.strokeStyle = '#f8be34';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 228, 0, TAU);
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#090e18';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 150, 0, TAU);
  ctx.fillStyle = '#283854';
  ctx.fill();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#f2b52b';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, 142, 0, TAU);
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0a101c';
  ctx.stroke();

  const startA = -Math.PI * 0.44;
  const stepA = 0.175;
  for (let i = 0; i < 5; i += 1) {
    const a0 = startA + i * stepA;
    const a1 = a0 + stepA * 0.92;
    const mid = (a0 + a1) * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a0) * 144, cy + Math.sin(a0) * 144);
    ctx.lineTo(cx + Math.cos(mid) * 206, cy + Math.sin(mid) * 206);
    ctx.lineTo(cx + Math.cos(a1) * 144, cy + Math.sin(a1) * 144);
    ctx.closePath();
    ctx.fillStyle = i >= 3 ? '#d92f5d' : '#7d304c';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#180c14';
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(mid) * 68, cy + Math.sin(mid) * 68);
    ctx.lineTo(cx + Math.cos(mid) * 138, cy + Math.sin(mid) * 138);
    ctx.lineWidth = 7;
    ctx.strokeStyle = i >= 3 ? '#ff2a78' : '#ba3c60';
    ctx.stroke();
  }

  return canvas;
}

function createStarGlintTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const cx = 64;
  const cy = 64;

  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, 58);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.22, 'rgba(205, 248, 255, 0.85)');
  glow.addColorStop(0.55, 'rgba(82, 224, 255, 0.28)');
  glow.addColorStop(1, 'rgba(82, 224, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 128, 128);

  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i += 1) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i * Math.PI) / 4);
    ctx.beginPath();
    ctx.ellipse(0, 0, i % 2 === 0 ? 54 : 32, i % 2 === 0 ? 3.5 : 2.2, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBillowCloudTexture(THREE, { core = '#fff3b0', mid = '#ff7d1a', edge = '#3b1c18' } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  const blobs = [
    { x: 64, y: 64, r: 46, a: 0.95 },
    { x: 48, y: 54, r: 31, a: 0.72 },
    { x: 80, y: 56, r: 29, a: 0.70 },
    { x: 56, y: 79, r: 30, a: 0.68 },
    { x: 77, y: 76, r: 26, a: 0.64 },
    { x: 63, y: 43, r: 24, a: 0.58 }
  ];
  blobs.forEach((b) => {
    const g = ctx.createRadialGradient(b.x - b.r * 0.12, b.y - b.r * 0.12, b.r * 0.08, b.x, b.y, b.r);
    g.addColorStop(0, core);
    g.addColorStop(0.42, mid);
    g.addColorStop(0.76, edge);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalAlpha = b.a;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, TAU);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSoftShockwaveTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 28, 64, 64, 62);
  g.addColorStop(0, 'rgba(255, 255, 255, 0)');
  g.addColorStop(0.55, 'rgba(255, 214, 128, 0.12)');
  g.addColorStop(0.76, 'rgba(255, 244, 214, 0.78)');
  g.addColorStop(0.88, 'rgba(98, 240, 255, 0.42)');
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStreakSparkTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 32;
  const ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 16, 128, 16);
  g.addColorStop(0, 'rgba(255, 160, 40, 0)');
  g.addColorStop(0.45, 'rgba(255, 206, 92, 0.85)');
  g.addColorStop(0.85, 'rgba(255, 255, 255, 1)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(64, 16, 60, 7, 0, 0, TAU);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBurstEffect(THREE, { scaleMul = 1 } = {}) {
  const group = new THREE.Group();
  const disposables = [];
  const track = (x) => {
    disposables.push(x);
    return x;
  };

  const flashTex = track(createBillowCloudTexture(THREE, {
    core: 'rgba(255, 255, 255, 1)',
    mid: 'rgba(255, 224, 132, 0.85)',
    edge: 'rgba(255, 112, 32, 0.22)'
  }));
  const fireTex = track(createBillowCloudTexture(THREE, {
    core: 'rgba(255, 232, 146, 0.92)',
    mid: 'rgba(255, 108, 28, 0.72)',
    edge: 'rgba(110, 26, 14, 0.25)'
  }));
  const smokeTex = track(createBillowCloudTexture(THREE, {
    core: 'rgba(92, 68, 72, 0.52)',
    mid: 'rgba(42, 34, 46, 0.48)',
    edge: 'rgba(18, 18, 26, 0.16)'
  }));
  const waveTex = track(createSoftShockwaveTexture(THREE));
  const streakTex = track(createStreakSparkTexture(THREE));

  const flashMat = track(new THREE.SpriteMaterial({
    map: flashTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const flashSprite = new THREE.Sprite(flashMat);
  flashSprite.position.set(0, -0.15, 3.25);
  group.add(flashSprite);

  const waveMat = track(new THREE.SpriteMaterial({
    map: waveTex,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  const waveSprite = new THREE.Sprite(waveMat);
  waveSprite.position.set(0, -0.15, 3.15);
  group.add(waveSprite);

  // 5 đám khói nổ + 7 cụm cầu lửa hữu cơ (tối ưu overdraw để chạy mượt 60fps)
  const clouds = [];
  const seeds = [0.2, 1.45, 2.72, 3.98, 5.24, 0.78, 1.85, 2.95, 4.12, 5.18, 0.1, 3.45];
  seeds.forEach((angle, i) => {
    const isSmoke = i < 5;
    const mat = track(new THREE.SpriteMaterial({
      map: isSmoke ? smokeTex : fireTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: isSmoke ? THREE.NormalBlending : THREE.AdditiveBlending
    }));
    const sprite = new THREE.Sprite(mat);
    group.add(sprite);
    const speedFactor = 0.78 + ((i * 37) % 100) / 160;
    const dist = (isSmoke ? 2.55 : 1.95) * speedFactor * scaleMul;
    clouds.push({
      sprite,
      mat,
      isSmoke,
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      dz: isSmoke ? 2.6 + (i % 3) * 0.15 : 2.95 + (i % 4) * 0.12,
      baseSize: (isSmoke ? 3.2 : 2.55) * (0.82 + ((i * 23) % 45) / 100) * scaleMul,
      initRot: (i * 1.17) % TAU,
      rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.45 + (i % 4) * 0.15),
      delay: isSmoke ? 0.05 : 0
    });
  });

  // 12 tia lửa dạng vệt kéo dài bắn tung theo hướng xuyên tâm
  const streaks = [];
  const streakGeo = track(new THREE.PlaneGeometry(1.15, 0.24));
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU + ((i * 19) % 17) * 0.025;
    const dist = (3.3 + ((i * 29) % 100) / 45) * scaleMul;
    const mat = track(new THREE.MeshBasicMaterial({
      map: streakTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    }));
    const mesh = new THREE.Mesh(streakGeo, mat);
    mesh.rotation.z = a;
    group.add(mesh);
    streaks.push({
      mesh,
      mat,
      dx: Math.cos(a) * dist,
      dy: Math.sin(a) * dist,
      dz: 3.1 + (i % 3) * 0.12,
      scaleLen: (0.75 + (i % 4) * 0.28) * scaleMul
    });
  }

  const update = (progress) => {
    if (progress <= 0 || progress >= 1) {
      group.visible = false;
      return;
    }
    group.visible = true;
    const p = clamp01(progress);
    const spread = easeOutCubic(p);

    // Chớp sáng tâm nổ mượt mà
    const flashAlpha = p < 0.18 ? (p / 0.18) : Math.max(0, 1 - (p - 0.18) / 0.45);
    flashMat.opacity = flashAlpha * 0.92;
    const flashScale = (2.2 + spread * 7.8) * scaleMul;
    flashSprite.scale.set(flashScale, flashScale, 1);

    // Sóng xung kích mềm lan rộng
    const waveScale = (1.6 + spread * 10.6) * scaleMul;
    waveSprite.scale.set(waveScale, waveScale, 1);
    waveMat.opacity = p < 0.14 ? (p / 0.14) * 0.72 : Math.max(0, (1 - (p - 0.14) / 0.72) * 0.72);

    // Mây lửa & khói cuộn bung và xoay nhẹ tự nhiên
    clouds.forEach((cl) => {
      const cp = clamp01((p - cl.delay) / (1 - cl.delay));
      const cSpread = easeOutCubic(cp);
      cl.sprite.position.set(cl.dx * cSpread, -0.15 + cl.dy * cSpread, cl.dz);
      const sz = cl.baseSize * (0.45 + cSpread * 1.35);
      cl.sprite.scale.set(sz, sz, 1);
      cl.mat.rotation = cl.initRot + cl.rotSpeed * cp;
      if (cl.isSmoke) {
        const a = cp < 0.22 ? (cp / 0.22) : Math.max(0, 1 - (cp - 0.22) / 0.78);
        cl.mat.opacity = a * 0.78;
      } else {
        const a = cp < 0.16 ? (cp / 0.16) : Math.max(0, 1 - (cp - 0.16) / 0.62);
        cl.mat.opacity = a * 0.82;
      }
    });

    // Tia lửa vệt dài bắn vọt ra ngoài rồi thu ngắn mờ dần
    const streakAlpha = p < 0.12 ? (p / 0.12) : Math.max(0, 1 - (p - 0.12) / 0.72);
    streaks.forEach((st) => {
      const travel = 0.25 + spread * 0.95;
      st.mesh.position.set(st.dx * travel, -0.15 + st.dy * travel, st.dz);
      st.mesh.scale.set(st.scaleLen * (1.15 - p * 0.65), 1 - p * 0.35, 1);
      st.mat.opacity = streakAlpha * 0.9;
    });
  };

  group.visible = false;

  return {
    group,
    update,
    dispose: () => {
      disposables.forEach((d) => {
        try {
          d.dispose();
        } catch {
          // bỏ qua
        }
      });
    }
  };
}

function createAuraGlowTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 28, 128, 128, 126);
  grad.addColorStop(0, 'rgba(92, 244, 255, 0.62)');
  grad.addColorStop(0.48, 'rgba(38, 212, 244, 0.3)');
  grad.addColorStop(0.78, 'rgba(18, 130, 195, 0.1)');
  grad.addColorStop(1, 'rgba(12, 60, 110, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlatformTopCanvas() {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.49;
  const rRed = size * 0.405;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const rimGrad = ctx.createRadialGradient(cx, cy, rRed * 0.9, cx, cy, rOuter);
  rimGrad.addColorStop(0, '#7c8a9b');
  rimGrad.addColorStop(0.55, '#aebbd0');
  rimGrad.addColorStop(0.88, '#8795a8');
  rimGrad.addColorStop(1, '#434d5b');
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * TAU;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);

    ctx.beginPath();
    ctx.moveTo(rRed, 0);
    ctx.lineTo(rOuter, 0);
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#242b36';
    ctx.stroke();

    ctx.rotate(TAU / 16);
    [-8, 0, 8].forEach((offset) => {
      ctx.beginPath();
      ctx.arc(0, 0, rRed + 22 + offset, -0.14, 0.14);
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#333c4a';
      ctx.stroke();
    });
    ctx.restore();
  }

  const redGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, rRed);
  redGrad.addColorStop(0, '#8d141a');
  redGrad.addColorStop(0.55, '#c4222b');
  redGrad.addColorStop(0.92, '#a31922');
  redGrad.addColorStop(1, '#580b10');
  ctx.beginPath();
  ctx.arc(cx, cy, rRed, 0, TAU);
  ctx.fillStyle = redGrad;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#252c38';
  ctx.stroke();

  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * TAU;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 48, cy + Math.sin(a) * 48);
    ctx.lineTo(cx + Math.cos(a) * (rRed - 3), cy + Math.sin(a) * (rRed - 3));
    ctx.lineWidth = i % 3 === 0 ? 6 : 3;
    ctx.strokeStyle = i % 3 === 0 ? '#cad6e6' : 'rgba(56, 10, 14, 0.72)';
    ctx.stroke();
  }

  [0.65, 2.45, -0.85, -2.25].forEach((a) => {
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 132, cy + Math.sin(a) * 132);
    ctx.rotate(a);
    ctx.fillStyle = '#a81c24';
    ctx.strokeStyle = '#d3dfee';
    ctx.lineWidth = 3;
    ctx.fillRect(-23, -17, 46, 34);
    ctx.strokeRect(-23, -17, 46, 34);
    ctx.restore();
  });

  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, TAU);
  ctx.fillStyle = '#536073';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#202733';
  ctx.stroke();

  return canvas;
}

function createHubStripeCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#ffe46e');
  grad.addColorStop(0.5, '#f4b626');
  grad.addColorStop(1, '#b66e0c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  ctx.fillStyle = '#0d1018';
  ctx.fillRect(0, 44, 256, 14);
  ctx.fillRect(0, 72, 256, 14);
  return canvas;
}

function buildDangerousMachineModel(THREE) {
  const root = new THREE.Group();
  const disposables = [];
  const trackTex = (tex) => {
    disposables.push(tex);
    return tex;
  };

  const sphereArmorTex = trackTex(new THREE.CanvasTexture(createSphereArmorCanvas()));
  sphereArmorTex.colorSpace = THREE.SRGBColorSpace;

  const hubStripeTex = trackTex(new THREE.CanvasTexture(createHubStripeCanvas()));
  hubStripeTex.colorSpace = THREE.SRGBColorSpace;

  const blueSphereMat = new THREE.MeshStandardMaterial({
    map: sphereArmorTex,
    metalness: 0.68,
    roughness: 0.25
  });
  const darkBlueMetal = new THREE.MeshStandardMaterial({
    color: 0x0c2142,
    metalness: 0.78,
    roughness: 0.34
  });
  const chromeMetal = new THREE.MeshStandardMaterial({
    color: 0xeaf4ff,
    metalness: 0.94,
    roughness: 0.11
  });
  const darkChromeMetal = new THREE.MeshStandardMaterial({
    color: 0x8ea6c2,
    metalness: 0.86,
    roughness: 0.22
  });
  const goldMetal = new THREE.MeshStandardMaterial({
    color: 0xffc336,
    metalness: 0.86,
    roughness: 0.18
  });
  const goldHubMat = new THREE.MeshStandardMaterial({
    map: hubStripeTex,
    metalness: 0.82,
    roughness: 0.2
  });
  const purpleCoreMat = new THREE.MeshStandardMaterial({
    color: 0xc922e8,
    emissive: 0x580a6c,
    emissiveIntensity: 0.45,
    metalness: 0.28,
    roughness: 0.28
  });
  const darkPurpleBandMat = new THREE.MeshStandardMaterial({
    color: 0x5c0c80,
    emissive: 0x240438,
    emissiveIntensity: 0.38,
    metalness: 0.35,
    roughness: 0.35
  });
  const redBaseMat = new THREE.MeshStandardMaterial({
    color: 0xb81a1e,
    metalness: 0.42,
    roughness: 0.32
  });
  const blackKnobMat = new THREE.MeshStandardMaterial({
    color: 0x070c16,
    metalness: 0.62,
    roughness: 0.09
  });
  const outlineDarkMat = new THREE.MeshStandardMaterial({
    color: 0x080e1a,
    metalness: 0.45,
    roughness: 0.5
  });
  const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xff223c });

  // 0. Hào quang điện màu xanh ngọc mềm phía sau cỗ máy
  const auraTex = trackTex(createAuraGlowTexture(THREE));
  const auraSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: auraTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  auraSprite.scale.set(9.2, 9.2, 1);
  auraSprite.position.set(0, -0.1, -2.6);
  root.add(auraSprite);

  // 1. THÂN MÁY LÀ KHỐI CẦU TRÒN 3D ĐẦY ĐẶN (Sphere bán kính 2.48 như anime)
  const R = 2.48;
  const mainSphere = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 48),
    blueSphereMat
  );
  root.add(mainSphere);

  // 2 đường gờ thép bạc chạy vòng qua đỉnh cầu từ trước ra sau giống ảnh anime
  [-0.32, 0.32].forEach((rotY) => {
    const ridge = new THREE.Mesh(
      new THREE.TorusGeometry(R + 0.03, 0.068, 14, 64),
      darkChromeMetal
    );
    ridge.rotation.y = Math.PI / 2 + rotY;
    root.add(ridge);
  });

  // Đai thép bạc vòm trên đỉnh đầu (giống tấm giáp bạc trên đỉnh trong artwork/anime)
  const topSilverBand = new THREE.Mesh(
    new THREE.TorusGeometry(R + 0.055, 0.11, 14, 48, Math.PI * 0.42),
    chromeMetal
  );
  topSilverBand.rotation.y = Math.PI / 2;
  topSilverBand.rotation.z = Math.PI * 0.29;
  root.add(topSilverBand);

  // 2. CHỎM CẦU LÕI TÍM ôm sát mặt trước quả cầu + DẢI TÍM SẪM bao quanh xích đạo quả cầu
  const purpleFrontCap = new THREE.Mesh(
    new THREE.SphereGeometry(R + 0.03, 48, 32, 0, TAU, 0, 0.78),
    purpleCoreMat
  );
  purpleFrontCap.rotation.x = Math.PI / 2;
  root.add(purpleFrontCap);

  const equatorPurpleBand = new THREE.Mesh(
    new THREE.SphereGeometry(R + 0.02, 64, 16, 0, TAU, Math.PI * 0.39, Math.PI * 0.22),
    darkPurpleBandMat
  );
  root.add(equatorPurpleBand);

  // Rãnh mạch đỏ phát sáng ôm theo mặt cầu ở góc trên phải
  const spherePt = (theta, phi, rOut = R + 0.05) => new THREE.Vector3(
    rOut * Math.sin(theta) * Math.cos(phi),
    rOut * Math.sin(phi),
    rOut * Math.cos(theta) * Math.cos(phi)
  );
  const redCrackCurve = new THREE.CatmullRomCurve3([
    spherePt(0.42, 0.86, R + 0.055),
    spherePt(0.56, 0.72, R + 0.055),
    spherePt(0.50, 0.60, R + 0.055),
    spherePt(0.68, 0.48, R + 0.055)
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(redCrackCurve, 16, 0.036, 8, false), redGlowMat));

  // 3. 5 ỐNG VÀNG UỐN CONG ÔM VÒNG QUANH THÂN CẦU TỪ HÔNG TRÁI QUA MẶT TRƯỚC SANG HÔNG PHẢI
  const addCurvedGoldPipe = (pts, radius = 0.068) => {
    const curve = new THREE.CatmullRomCurve3(pts);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 32, radius, 14, false), goldMetal));
  };

  // 3 ống giữa ôm tròn theo đường xích đạo quả cầu (từ -90° đến đồng hồ và từ đồng hồ đến +90°)
  [-0.10, 0, 0.10].forEach((phi) => {
    const leftPts = [];
    const rightPts = [];
    for (let i = 0; i <= 10; i += 1) {
      const t = i / 10;
      leftPts.push(spherePt(-Math.PI * 0.5 + t * (Math.PI * 0.5 - 0.30), phi, R + 0.11));
      rightPts.push(spherePt(0.30 + t * (Math.PI * 0.5 - 0.30), phi, R + 0.11));
    }
    addCurvedGoldPipe(leftPts, 0.065);
    addCurvedGoldPipe(rightPts, 0.065);
  });

  // 2 ống trên cùng & dưới cùng uốn vòng ôm qua 4 quả cầu bên hông nối sang hai đầu chụp vàng
  [1, -1].forEach((sy) => {
    addCurvedGoldPipe([
      spherePt(-Math.PI * 0.5, sy * 0.17, R + 0.11),
      spherePt(-1.12, sy * 0.25, R + 0.14),
      spherePt(-0.74, sy * 0.31, R + 0.20),
      spherePt(-0.46, sy * 0.21, R + 0.15),
      spherePt(-0.29, sy * 0.17, R + 0.12)
    ], 0.068);
    addCurvedGoldPipe([
      spherePt(0.29, sy * 0.17, R + 0.12),
      spherePt(0.46, sy * 0.21, R + 0.15),
      spherePt(0.74, sy * 0.31, R + 0.20),
      spherePt(1.12, sy * 0.25, R + 0.14),
      spherePt(Math.PI * 0.5, sy * 0.17, R + 0.11)
    ], 0.068);
  });

  // 4. ĐỒNG HỒ TRUNG TÂM đặt nổi trên đỉnh mặt trước quả cầu (kim đứng im cố định như anime)
  const gaugeTex = trackTex(new THREE.CanvasTexture(createGaugeCanvas()));
  gaugeTex.colorSpace = THREE.SRGBColorSpace;
  const gaugeDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.78, 0.24, 48),
    [goldMetal, new THREE.MeshStandardMaterial({ map: gaugeTex, metalness: 0.45, roughness: 0.32 }), darkBlueMetal]
  );
  gaugeDisc.rotation.x = Math.PI / 2;
  gaugeDisc.position.set(0, 0, R + 0.06);
  root.add(gaugeDisc);

  const gaugeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.74, 0.085, 18, 48),
    goldMetal
  );
  gaugeRing.position.set(0, 0, R + 0.17);
  root.add(gaugeRing);

  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 0, R + 0.21);
  // Kim đỏ trang trí đứng im cố định hướng 12h như trong anime
  const needle = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.52, 12),
    new THREE.MeshStandardMaterial({
      color: 0xff2875,
      emissive: 0xff1658,
      emissiveIntensity: 0.75,
      metalness: 0.25,
      roughness: 0.22
    })
  );
  needle.position.y = 0.24;
  needlePivot.add(needle);

  const centerHub = new THREE.Mesh(
    new THREE.SphereGeometry(0.20, 24, 16),
    chromeMetal
  );
  centerHub.scale.set(1, 1, 0.5);
  needlePivot.add(centerHub);
  needlePivot.rotation.z = 0;
  root.add(needlePivot);

  // 5. 6 QUẢ CẦU THỦY TINH TRẮNG GẮN ÔM CONG THEO MẶT TRƯỚC KHỐI CẦU 3D
  const deg = Math.PI / 180;
  const domeOrbit = 1.48;
  const domeSpecs = [
    { angle: 90 * deg, num: 1 },   // 12h
    { angle: 26 * deg, num: 2 },   // 2h
    { angle: -26 * deg, num: 3 },  // 4h
    { angle: -90 * deg, num: 4 },  // 6h
    { angle: -154 * deg, num: 5 }, // 8h
    { angle: 154 * deg, num: 6 }   // 10h
  ];

  const domePos = (angle) => {
    const dx = Math.cos(angle) * domeOrbit;
    const dy = Math.sin(angle) * domeOrbit;
    const dz = Math.sqrt(Math.max(0.2, R * R - dx * dx - dy * dy)) + 0.14;
    return new THREE.Vector3(dx, dy, dz);
  };

  // Các thanh ống vàng cong nối giữa quả cầu 12h/6h với 4 quả cầu bên hông ôm theo mặt cầu
  [
    [0, 1], [0, 5], [3, 2], [3, 4]
  ].forEach(([iA, iB]) => {
    const p1 = domePos(domeSpecs[iA].angle);
    const p2 = domePos(domeSpecs[iB].angle);
    const mid = p1.clone().add(p2).multiplyScalar(0.5).normalize().multiplyScalar(R + 0.16);
    addCurvedGoldPipe([p1, mid, p2], 0.105);
  });

  // Dải cuộn dọc dấu '?' đỏ chạy liên tục trong 6 ô
  const questionReelTex = trackTex(new THREE.CanvasTexture(createQuestionReelCanvas()));
  questionReelTex.colorSpace = THREE.SRGBColorSpace;
  questionReelTex.wrapS = THREE.ClampToEdgeWrapping;
  questionReelTex.wrapT = THREE.RepeatWrapping;
  questionReelTex.repeat.set(1, 0.34);

  // Hình học bán cầu/cầu có UV chiếu trực tiếp lên bề mặt cong (không dán miếng phẳng)
  const domeGeo = trackTex(createFrontProjectedDomeGeometry(THREE, 0.63));

  // Dùng chung 1 texture dấu '?' ban đầu cho cả 6 quả cầu (khởi tạo nhanh gấp 6 lần)
  const sharedQuestionTex = trackTex(new THREE.CanvasTexture(createDomeSymbolCanvas('?')));
  sharedQuestionTex.colorSpace = THREE.SRGBColorSpace;
  const symbolTexCache = new Map([['?:0', sharedQuestionTex]]);

  const domes = domeSpecs.map((spec, idx) => {
    const domeGroup = new THREE.Group();
    const pos = domePos(spec.angle);
    domeGroup.position.copy(pos);
    // Nghiêng cực nhẹ theo mặt cầu để giữ hình khối 3D mà số vẫn nằm chính giữa tâm mỗi quả cầu
    domeGroup.lookAt(pos.x * 1.08, pos.y * 1.08, pos.z * 4.2);

    const basePos = pos.clone();
    const normalDir = pos.clone().normalize();

    // Ngàm vàng dày kẹp hai bên trái/phải của mỗi quả cầu
    const leftClamp = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.115, 14, 20, Math.PI * 0.72),
      goldMetal
    );
    leftClamp.rotation.z = Math.PI * 0.64;
    leftClamp.position.z = -0.02;
    domeGroup.add(leftClamp);

    const rightClamp = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.115, 14, 20, Math.PI * 0.72),
      goldMetal
    );
    rightClamp.rotation.z = -Math.PI * 0.36;
    rightClamp.position.z = -0.02;
    domeGroup.add(rightClamp);

    const rimBack = new THREE.Mesh(
      new THREE.TorusGeometry(0.66, 0.045, 10, 24),
      outlineDarkMat
    );
    rimBack.position.z = -0.08;
    domeGroup.add(rimBack);

    // Số / dấu '?' / cuộn dấu '?' in trực tiếp lên bề mặt cong 3D của quả cầu
    const faceMat = new THREE.MeshStandardMaterial({
      map: sharedQuestionTex,
      emissive: 0x000000,
      emissiveIntensity: 0,
      metalness: 0.08,
      roughness: 0.15
    });
    const sphereMesh = new THREE.Mesh(domeGeo, faceMat);
    sphereMesh.scale.set(1, 1, 0.72);
    domeGroup.add(sphereMesh);

    root.add(domeGroup);
    return {
      index: idx,
      number: spec.num,
      group: domeGroup,
      basePos,
      normalDir,
      material: faceMat,
      lastKey: '?:0'
    };
  });

  // Texture cuộn hạ cánh cho 0.1 giây cuối: trượt đúng con số kết quả vào chính giữa mặt cầu
  let landingReelTex = null;
  let landingReelRoll = null;

  const setDomeSpinning = (dome, scrollOffset) => {
    if (dome.lastKey !== '__SPIN__') {
      dome.lastKey = '__SPIN__';
      dome.material.map = questionReelTex;
      dome.material.emissive.setHex(0x000000);
      dome.material.emissiveIntensity = 0;
      dome.material.needsUpdate = true;
      dome.group.scale.setScalar(1);
      dome.group.position.copy(dome.basePos);
    }
    questionReelTex.offset.y = scrollOffset;
  };

  const setDomeLanding = (dome, roll, progress01) => {
    if (landingReelRoll !== roll || !landingReelTex) {
      if (landingReelTex) {
        try {
          landingReelTex.dispose();
        } catch {
          // bỏ qua
        }
      }
      landingReelTex = new THREE.CanvasTexture(createLandingReelCanvas(roll));
      landingReelTex.colorSpace = THREE.SRGBColorSpace;
      landingReelTex.wrapS = THREE.ClampToEdgeWrapping;
      landingReelTex.wrapT = THREE.ClampToEdgeWrapping;
      landingReelTex.repeat.set(1, 0.5);
      landingReelRoll = roll;
    }
    const key = `__LAND__:${roll}`;
    if (dome.lastKey !== key) {
      dome.lastKey = key;
      dome.material.map = landingReelTex;
      dome.material.emissive.setHex(0x000000);
      dome.material.emissiveIntensity = 0;
      dome.material.needsUpdate = true;
      dome.group.scale.setScalar(1);
      dome.group.position.copy(dome.basePos);
    }
    // Trượt từ 0.0 (dấu '?' đang rời khung) lên 0.5 (đúng con số kết quả nằm chính giữa tâm)
    landingReelTex.offset.y = easeOutCubic(clamp01(progress01)) * 0.5;
  };

  const setDomeDisplay = (dome, symbol, opts = {}) => {
    const key = `${symbol}:${opts.winner ? 1 : 0}`;
    if (dome.lastKey === key) return;
    dome.lastKey = key;
    let cachedTex = symbolTexCache.get(key);
    if (!cachedTex) {
      cachedTex = trackTex(new THREE.CanvasTexture(createDomeSymbolCanvas(symbol, opts)));
      cachedTex.colorSpace = THREE.SRGBColorSpace;
      symbolTexCache.set(key, cachedTex);
    }
    if (dome.material.map !== cachedTex) {
      dome.material.map = cachedTex;
      dome.material.needsUpdate = true;
    }
    dome.group.scale.setScalar(1);
    dome.group.position.copy(dome.basePos);
    dome.material.emissive.setHex(0x000000);
    dome.material.emissiveIntensity = 0;
  };

  // 6. ĐẦU CHỤP VÀNG HÔNG TRÁI (9h) + CHÓP BẠC 5 GAI
  const leftHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.72, 0.56, 28),
    goldHubMat
  );
  leftHub.rotation.z = Math.PI / 2;
  leftHub.position.set(-R - 0.16, 0, 0);
  root.add(leftHub);

  const leftCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 22, 16, 0, TAU, 0, Math.PI * 0.55),
    chromeMetal
  );
  leftCap.rotation.z = Math.PI / 2;
  leftCap.position.set(-R - 0.40, 0, 0);
  root.add(leftCap);

  [-0.36, -0.18, 0, 0.18, 0.36].forEach((sy, idx) => {
    const len = idx === 2 ? 0.54 : idx === 1 || idx === 3 ? 0.44 : 0.36;
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.095, len, 14), chromeMetal);
    spike.rotation.z = Math.PI / 2 + sy * 0.85;
    spike.position.set(-R - 0.62 - (idx === 2 ? 0.08 : 0), sy * 0.92, 0.06);
    root.add(spike);
  });

  // 7. ĐẦU CHỤP VÀNG HÔNG PHẢI (3h) + CẦN GẠT CHROME CHỮ Z + TAY NẮM CẦU ĐEN LỚN
  const rightHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.56, 0.72, 0.56, 28),
    goldHubMat
  );
  rightHub.rotation.z = Math.PI / 2;
  rightHub.position.set(R + 0.16, 0, 0);
  root.add(rightHub);

  const rightCap = new THREE.Mesh(
    new THREE.ConeGeometry(0.38, 0.42, 22),
    chromeMetal
  );
  rightCap.rotation.z = -Math.PI / 2;
  rightCap.position.set(R + 0.52, 0, 0);
  root.add(rightCap);

  const leverPivot = new THREE.Group();
  leverPivot.position.set(R + 0.24, 0.22, 0.12);

  const leverCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.36, 0.62, 0),
    new THREE.Vector3(0.06, 1.18, 0),
    new THREE.Vector3(0.34, 1.88, 0)
  ]);
  leverPivot.add(new THREE.Mesh(new THREE.TubeGeometry(leverCurve, 32, 0.145, 18, false), chromeMetal));

  const leverKnob = new THREE.Mesh(
    new THREE.SphereGeometry(0.54, 32, 24),
    blackKnobMat
  );
  leverKnob.position.set(0.46, 2.28, 0);
  leverPivot.add(leverKnob);

  const knobRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.535, 0.028, 12, 32),
    chromeMetal
  );
  knobRim.position.set(0.46, 2.28, 0.06);
  leverPivot.add(knobRim);

  const glintTex = trackTex(createStarGlintTexture(THREE));
  const glintSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glintTex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  glintSprite.scale.set(0.95, 0.95, 1);
  glintSprite.position.set(0.04, 2.66, 0.34);
  leverPivot.add(glintSprite);
  root.add(leverPivot);

  // 8. GIÁ ĐỠ GAI THÉP CHROME GÓC TRÊN TRÁI (10h30) & DƯỚI PHẢI (4h30) bám trên khối cầu
  const addSpikedGuard = (angleRad) => {
    const guardGroup = new THREE.Group();
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.44, 0.92), chromeMetal);
    guardGroup.add(plate);

    [-0.38, 0, 0.38].forEach((sx, idx) => {
      const h = idx === 1 ? 0.70 : 0.56;
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, h, 16), chromeMetal);
      sp.position.set(sx, 0.46, 0.12);
      sp.rotation.z = -sx * 0.35;
      guardGroup.add(sp);
    });

    guardGroup.position.set(Math.cos(angleRad) * (R - 0.04), Math.sin(angleRad) * (R - 0.04), 0.18);
    guardGroup.rotation.z = angleRad - Math.PI / 2;
    root.add(guardGroup);
  };
  addSpikedGuard(Math.PI * 0.74);
  addSpikedGuard(-Math.PI * 0.24);

  // 9. ỐNG XẢ CHROME GẤP KHÚC CÓ KHỚP VÒNG (góc dưới trái nối từ thân cầu xuống bệ tròn)
  const exhaustCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.96, -1.62, 1.62),
    new THREE.Vector3(-1.42, -1.96, 1.56),
    new THREE.Vector3(-1.52, -2.56, 1.48),
    new THREE.Vector3(-1.62, -2.98, 1.42)
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(exhaustCurve, 24, 0.16, 16, false), chromeMetal));
  [0.18, 0.34, 0.62, 0.82].forEach((t) => {
    const pt = exhaustCurve.getPoint(t);
    const tangent = exhaustCurve.getTangent(t);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.042, 12, 20), darkChromeMetal);
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    root.add(ring);
  });

  // 10. CỔ ĐẾ VÀNG + CỔ CƠ KHÍ + BỆ ĐỠ TRÒN KHỔNG LỒ (ANIME) + BIỂN VÀNG TYPE-6
  const goldCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.56, 1.72, 0.36, 32),
    goldMetal
  );
  goldCollar.position.set(0, -2.46, 0);
  root.add(goldCollar);

  const mechNeck = new THREE.Mesh(
    new THREE.CylinderGeometry(1.42, 1.62, 0.44, 28),
    darkChromeMetal
  );
  mechNeck.position.set(0, -2.82, 0);
  root.add(mechNeck);

  const platformTopTex = trackTex(new THREE.CanvasTexture(createPlatformTopCanvas()));
  platformTopTex.colorSpace = THREE.SRGBColorSpace;
  const platformSideMat = new THREE.MeshStandardMaterial({
    color: 0x7b899c,
    metalness: 0.78,
    roughness: 0.28
  });
  const platformTopMat = new THREE.MeshStandardMaterial({
    map: platformTopTex,
    metalness: 0.45,
    roughness: 0.34
  });

  const platformBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.62, 3.88, 0.38, 64),
    [platformSideMat, platformTopMat, darkBlueMetal]
  );
  platformBase.position.set(0, -3.20, 0);
  root.add(platformBase);

  const platformRim = new THREE.Mesh(
    new THREE.TorusGeometry(3.60, 0.13, 16, 64),
    darkChromeMetal
  );
  platformRim.rotation.x = Math.PI / 2;
  platformRim.position.set(0, -3.02, 0);
  root.add(platformRim);

  // 6 ống chống bạc tỏa ra từ cổ đế xuống mặt sàn bệ đỏ (như ảnh anime)
  [0.52, 1.57, 2.62, -0.52, -1.57, -2.62].forEach((ang) => {
    const strutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 1.48, -2.76, Math.sin(ang) * 1.48),
      new THREE.Vector3(Math.cos(ang) * 2.25, -2.96, Math.sin(ang) * 2.25),
      new THREE.Vector3(Math.cos(ang) * 2.98, -3.02, Math.sin(ang) * 2.98)
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(strutCurve, 12, 0.075, 10, false), chromeMetal));
  });

  // Khối đỡ đỏ hình thang + Biển vàng TYPE-6 đặt nổi phía trước mặt sàn bệ tròn
  const pedestalShape = new THREE.Shape();
  pedestalShape.moveTo(-1.38, 0.36);
  pedestalShape.lineTo(1.38, 0.36);
  pedestalShape.lineTo(1.66, -0.36);
  pedestalShape.lineTo(-1.66, -0.36);
  pedestalShape.closePath();

  const redPedestalGeo = new THREE.ExtrudeGeometry(pedestalShape, {
    depth: 0.68,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 2
  });
  redPedestalGeo.center();
  const redPedestal = new THREE.Mesh(redPedestalGeo, redBaseMat);
  redPedestal.position.set(0, -2.84, 2.24);
  redPedestal.rotation.x = -0.28;
  root.add(redPedestal);

  const plaqueTex = trackTex(new THREE.CanvasTexture(createPlaqueCanvas()));
  plaqueTex.colorSpace = THREE.SRGBColorSpace;
  const plaqueMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.46, 0.6, 0.12),
    [
      goldMetal,
      goldMetal,
      goldMetal,
      goldMetal,
      new THREE.MeshStandardMaterial({ map: plaqueTex, metalness: 0.42, roughness: 0.24 }),
      goldMetal
    ]
  );
  plaqueMesh.position.set(0, -2.84, 2.66);
  plaqueMesh.rotation.x = -0.28;
  root.add(plaqueMesh);

  // 11. Tia sét điện màu xanh ngọc xung quanh thân cầu
  const lightningGroup = new THREE.Group();
  const boltCount = 7;
  const bolts = [];
  for (let b = 0; b < boltCount; b += 1) {
    const points = [];
    for (let s = 0; s < 9; s += 1) {
      points.push(new THREE.Vector3(0, 0, 0));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(points);
    const mat = new THREE.LineBasicMaterial({
      color: b % 2 === 0 ? 0x6ef8ff : 0xe4ffff,
      transparent: true,
      opacity: 0
    });
    const line = new THREE.Line(geo, mat);
    lightningGroup.add(line);
    bolts.push({ line, geo, mat, seed: b * 1.63 });
  }
  root.add(lightningGroup);

  const updateLightning = (intensity, timeSec) => {
    auraSprite.material.opacity = 0.24 + clamp01(intensity) * 0.54;
    const auraScale = 9.0 + Math.sin(timeSec * 6) * 0.25 + clamp01(intensity) * 0.7;
    auraSprite.scale.set(auraScale, auraScale, 1);

    bolts.forEach((bolt, idx) => {
      bolt.mat.opacity = clamp01(intensity);
      if (intensity <= 0.02) return;
      const baseAngle = (idx / boltCount) * TAU + timeSec * 1.6;
      const posAttr = bolt.geo.attributes.position;
      for (let s = 0; s < 9; s += 1) {
        const frac = s / 8;
        const a = baseAngle + frac * 0.85;
        const r = 2.86 + Math.sin(timeSec * 32 + s * 4.5 + bolt.seed) * 0.34 * intensity;
        posAttr.setXYZ(
          s,
          Math.cos(a) * r,
          Math.sin(a) * r,
          0.35 + Math.cos(timeSec * 24 + s * 3.1) * 0.45
        );
      }
      posAttr.needsUpdate = true;
    });
  };

  return {
    root,
    domes,
    setDomeDisplay,
    setDomeSpinning,
    setDomeLanding,
    leverPivot,
    needlePivot,
    updateLightning,
    dispose: () => {
      if (landingReelTex) {
        try {
          landingReelTex.dispose();
        } catch {
          // bỏ qua
        }
      }
      disposables.forEach((item) => {
        try {
          item.dispose();
        } catch {
          // bỏ qua
        }
      });
      domes.forEach((d) => {
        try {
          d.material.dispose();
        } catch {
          // bỏ qua
        }
      });
    }
  };
}

function setupSceneLighting(THREE, scene, renderer) {
  const envRT = createStudioEnvMap(THREE, renderer);
  scene.environment = envRT.texture;

  scene.add(new THREE.HemisphereLight(0xd8f0ff, 0x243b64, 1.15));

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
  keyLight.position.set(4.5, 7.2, 9.5);
  scene.add(keyLight);

  const fillCyan = new THREE.PointLight(0x52f2ff, 2.4, 24);
  fillCyan.position.set(-5.2, -1.8, 6.2);
  scene.add(fillCyan);

  const fillGold = new THREE.PointLight(0xffd670, 1.6, 22);
  fillGold.position.set(4.8, -3.0, 6.4);
  scene.add(fillGold);

  return () => envRT.dispose();
}

async function play2DFallback({ roll, outcome }) {
  const overlay = document.createElement('div');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '1250',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
    background: 'radial-gradient(circle at 50% 48%, rgba(28, 175, 224, 0.24), rgba(5, 10, 22, 0.68) 68%)'
  });
  const card = document.createElement('div');
  Object.assign(card.style, {
    padding: '20px 32px',
    borderRadius: '18px',
    border: '2px solid #f4b936',
    background: 'linear-gradient(160deg, #163a72, #0d1d3d)',
    color: '#fff6d6',
    fontWeight: '900',
    fontSize: '26px',
    textAlign: 'center',
    boxShadow: '0 0 36px rgba(94, 244, 255, 0.45)'
  });
  const label = outcome === 'noop'
    ? `${OUTCOME_LABELS[roll] || ''} (Không có mục tiêu)`
    : (OUTCOME_LABELS[roll] || '');
  card.innerHTML = `<div style="color:#ffd86b;font-size:14px;letter-spacing:2px;margin-bottom:6px">TYPE-6</div><div style="font-size:54px;color:#ff453a">${roll}</div><div style="font-size:15px;margin-top:8px">${label}</div>`;
  overlay.appendChild(card);
  document.body.appendChild(overlay);
  await new Promise((resolve) => window.setTimeout(resolve, 1400));
  overlay.remove();
}

export async function mountDangerousMachinePreview(container) {
  const THREE = await loadThreeFromImportMap();
  if (!THREE || !container) return null;

  const width = container.clientWidth || 620;
  const height = container.clientHeight || 620;
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
  camera.position.set(0, 1.45, 15.6);
  camera.lookAt(0, -0.58, 0);

  const disposeLights = setupSceneLighting(THREE, scene, renderer);
  const machine = buildDangerousMachineModel(THREE);
  machine.root.position.set(0, 0.06, 0);
  scene.add(machine.root);

  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let userRotY = 0;
  let userRotX = 0;

  const onPointerDown = (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerMove = (e) => {
    if (!dragging) return;
    userRotY += (e.clientX - lastX) * 0.008;
    userRotX = Math.max(-0.55, Math.min(0.55, userRotX + (e.clientY - lastY) * 0.006));
    lastX = e.clientX;
    lastY = e.clientY;
  };
  const onPointerUp = () => {
    dragging = false;
  };
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  let animState = { mode: 'idle', start: 0, roll: 1 };
  let rafId = 0;

  const LEVER_MS = 440;
  const SPIN_MS = 2000;

  const loop = (now) => {
    const timeSec = now / 1000;
    machine.root.rotation.y = userRotY;
    machine.root.rotation.x = userRotX;
    if (animState.mode === 'idle') {
      machine.leverPivot.rotation.x = 0;
      machine.leverPivot.rotation.z = 0;
      machine.updateLightning(0.32, timeSec);
    } else if (animState.mode === 'rolling') {
      const elapsed = now - animState.start;

      if (elapsed < LEVER_MS) {
        const lt = clamp01(elapsed / LEVER_MS);
        const pull = lt < 0.45
          ? easeOutCubic(lt / 0.45)
          : lt < 0.62
            ? 1
            : 1 - easeOutCubic((lt - 0.62) / 0.38);
        machine.leverPivot.rotation.x = pull * 1.52;
        machine.leverPivot.rotation.z = 0;
        machine.updateLightning(0.45 + pull * 0.55, timeSec);
      } else if (elapsed < LEVER_MS + SPIN_MS) {
        const spinElapsed = elapsed - LEVER_MS;
        const st = clamp01(spinElapsed / SPIN_MS);
        machine.leverPivot.rotation.x = 0;
        machine.leverPivot.rotation.z = 0;
        if (spinElapsed < SPIN_MS - 100) {
          // 1.9 giây đầu: cuộn dọc dải dấu '?' từ trên xuống dưới tốc độ cao
          const scrollOffset = (spinElapsed / 1000) * 6.8;
          machine.domes.forEach((d) => machine.setDomeSpinning(d, scrollOffset));
        } else {
          // 0.1 giây cuối cùng: đúng con số kết quả trượt cuộn vào chính giữa 6 quả cầu
          const landT = clamp01((spinElapsed - (SPIN_MS - 100)) / 100);
          machine.domes.forEach((d) => machine.setDomeLanding(d, animState.roll, landT));
        }
        machine.updateLightning(0.75 * (1 - st * 0.25), timeSec);
      } else {
        machine.domes.forEach((d) => machine.setDomeDisplay(d, animState.roll, { winner: true }));
        animState.mode = 'idle';
      }
    }

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(loop);
  };
  rafId = window.requestAnimationFrame(loop);

  return {
    triggerRoll: (roll) => {
      const clamped = Math.max(1, Math.min(6, Number(roll) || 1));
      machine.domes.forEach((d) => machine.setDomeDisplay(d, '?'));
      animState = { mode: 'rolling', start: performance.now(), roll: clamped };
    },
    resetQuestionMarks: () => {
      animState = { mode: 'idle', start: 0, roll: 1 };
      userRotX = 0;
      userRotY = 0;
      machine.domes.forEach((d) => machine.setDomeDisplay(d, '?'));
    },
    dispose: () => {
      window.cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      machine.dispose();
      disposeLights();
      renderer.dispose();
    }
  };
}

export async function prepareDangerousMachineType6Motion({
  roll = 1,
  outcome = 'noop'
} = {}) {
  const clampedRoll = Math.max(1, Math.min(6, Number(roll) || 1));
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    return {
      play: () => play2DFallback({ roll: clampedRoll, outcome }),
      dispose: () => {}
    };
  }

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    return {
      play: () => play2DFallback({ roll: clampedRoll, outcome }),
      dispose: () => {}
    };
  }

  const overlay = document.createElement('div');
  overlay.setAttribute('aria-hidden', 'true');
  Object.assign(overlay.style, {
    position: 'fixed',
    inset: '0',
    zIndex: '1250',
    pointerEvents: 'none',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    background: 'radial-gradient(circle at 50% 48%, rgba(56, 212, 245, 0.24), rgba(4, 9, 20, 0.58) 68%)',
    opacity: '0',
    transition: 'opacity 140ms ease-out'
  });

  const canvasWrap = document.createElement('div');
  const viewW = Math.max(320, window.innerWidth || 1280);
  const viewH = Math.max(320, window.innerHeight || 720);
  Object.assign(canvasWrap.style, {
    position: 'fixed',
    inset: '0',
    width: '100vw',
    height: '100vh',
    pointerEvents: 'none'
  });

  const banner = document.createElement('div');
  Object.assign(banner.style, {
    position: 'fixed',
    left: '50%',
    bottom: 'clamp(22px, 6.5vh, 64px)',
    zIndex: '2',
    padding: '8px 20px',
    borderRadius: '999px',
    border: '1.5px solid rgba(255, 214, 102, 0.88)',
    background: 'linear-gradient(180deg, rgba(16, 28, 56, 0.94), rgba(9, 15, 32, 0.96))',
    color: '#fff4cf',
    fontWeight: '800',
    fontSize: 'clamp(13px, 1.5vw, 17px)',
    letterSpacing: '0.3px',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.6), 0 0 18px rgba(94, 244, 255, 0.35)',
    opacity: '0',
    transform: 'translate(-50%, 8px) scale(0.95)',
    transition: 'opacity 220ms ease-out, transform 220ms ease-out',
    textAlign: 'center',
    maxWidth: '90vw'
  });
  const baseOutcomeText = OUTCOME_LABELS[clampedRoll] || '';
  const suffixText = outcome === 'noop' ? ' (Không có mục tiêu)' : '';
  banner.textContent = `Số ${clampedRoll} — ${baseOutcomeText}${suffixText}`;

  overlay.append(canvasWrap, banner);
  document.body.appendChild(overlay);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    overlay.remove();
    return {
      play: () => play2DFallback({ roll: clampedRoll, outcome }),
      dispose: () => {}
    };
  }

  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  renderer.setPixelRatio(dpr);
  renderer.setSize(viewW, viewH);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.display = 'block';
  canvasWrap.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const aspect = viewW / viewH;
  const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 80);
  const baseZ = aspect < 1 ? (16.4 / Math.max(0.55, aspect)) : 16.4;
  camera.position.set(0, 1.5, baseZ);
  camera.lookAt(0, -0.58, 0);

  const disposeLights = setupSceneLighting(THREE, scene, renderer);
  const machine = buildDangerousMachineModel(THREE);
  machine.root.position.set(0, 0.06, 0);
  scene.add(machine.root);

  const appearBurst = createBurstEffect(THREE, { scaleMul: 1.05 });
  const disappearBurst = createBurstEffect(THREE, { scaleMul: 1.18 });
  scene.add(appearBurst.group);
  scene.add(disappearBurst.group);

  // Pre-warm GPU shaders & textures ngầm trong lúc lá bài đang phát sáng
  appearBurst.update(0.01);
  disappearBurst.update(0.01);
  machine.root.visible = true;
  renderer.compile(scene, camera);
  renderer.render(scene, camera);
  appearBurst.update(0);
  disappearBurst.update(0);
  machine.root.visible = false;
  renderer.render(scene, camera);

  // Dùng setTimeout 16ms thay vì 2 rAF để cửa sổ không focus không bị browser throttle khi pre-warm
  await new Promise((resolve) => window.setTimeout(resolve, 16));

  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    try {
      appearBurst.dispose();
      disappearBurst.dispose();
      machine.dispose();
      disposeLights();
      renderer.dispose();
    } catch {
      // bỏ qua lỗi giải phóng WebGL
    }
    overlay.remove();
  };

  const play = async () => {
    if (disposed) return;
    overlay.style.opacity = '1';

    const ENTER_MS = 520;
    const LEVER_MS = 440;
    const SPIN_MS = 2000;
    const HOLD_MS = 760;
    const EXIT_MS = 580;
    const TOTAL_MS = ENTER_MS + LEVER_MS + SPIN_MS + HOLD_MS + EXIT_MS;

    let resultLocked = false;

    await new Promise((resolve) => {
      const startTime = performance.now();
      const tick = (now) => {
        const elapsed = now - startTime;
        const timeSec = elapsed / 1000;

        if (elapsed < ENTER_MS) {
          const p = clamp01(elapsed / ENTER_MS);
          appearBurst.update(p);
          disappearBurst.update(0);
          if (p < 0.18) {
            machine.root.visible = false;
          } else {
            machine.root.visible = true;
            const mt = easeOutCubic(clamp01((p - 0.18) / 0.48));
            machine.root.scale.setScalar(0.82 + 0.18 * mt);
            machine.root.rotation.y = 0;
            machine.root.rotation.x = 0;
          }
          machine.updateLightning(0.32, timeSec);
        } else if (elapsed < ENTER_MS + LEVER_MS) {
          appearBurst.update(0);
          disappearBurst.update(0);
          machine.root.visible = true;
          const lt = clamp01((elapsed - ENTER_MS) / LEVER_MS);
          machine.root.scale.setScalar(1);
          machine.root.rotation.y = 0;
          machine.root.rotation.x = 0;
          const pullPhase = lt < 0.45
            ? easeOutCubic(lt / 0.45)
            : lt < 0.62
              ? 1
              : 1 - easeOutCubic((lt - 0.62) / 0.38);
          machine.leverPivot.rotation.x = pullPhase * 1.52;
          machine.leverPivot.rotation.z = 0;
          machine.updateLightning(0.45 + pullPhase * 0.55, timeSec);
        } else if (elapsed < ENTER_MS + LEVER_MS + SPIN_MS) {
          appearBurst.update(0);
          disappearBurst.update(0);
          machine.root.visible = true;
          const spinElapsed = elapsed - ENTER_MS - LEVER_MS;
          const st = clamp01(spinElapsed / SPIN_MS);
          machine.leverPivot.rotation.x = 0;
          machine.leverPivot.rotation.z = 0;
          machine.root.rotation.y = 0;
          machine.root.rotation.x = 0;

          if (spinElapsed < SPIN_MS - 100) {
            const scrollOffset = (spinElapsed / 1000) * 6.8;
            machine.domes.forEach((dome) => {
              machine.setDomeSpinning(dome, scrollOffset);
            });
          } else {
            const landT = clamp01((spinElapsed - (SPIN_MS - 100)) / 100);
            machine.domes.forEach((dome) => {
              machine.setDomeLanding(dome, clampedRoll, landT);
            });
          }
          machine.updateLightning(0.75 * (1 - st * 0.25), timeSec);
        } else if (elapsed < ENTER_MS + LEVER_MS + SPIN_MS + HOLD_MS) {
          appearBurst.update(0);
          disappearBurst.update(0);
          machine.root.visible = true;
          const ht = clamp01((elapsed - ENTER_MS - LEVER_MS - SPIN_MS) / HOLD_MS);
          if (!resultLocked) {
            resultLocked = true;
            machine.domes.forEach((dome) => {
              machine.setDomeDisplay(dome, clampedRoll, { winner: true });
            });
            banner.style.opacity = '1';
            banner.style.transform = 'translate(-50%, 0) scale(1)';
          }
          machine.root.scale.setScalar(1);
          machine.root.rotation.y = 0;
          machine.root.rotation.x = 0;
          machine.updateLightning(0.95 * (1 - ht * 0.5), timeSec);
        } else {
          const et = clamp01((elapsed - ENTER_MS - LEVER_MS - SPIN_MS - HOLD_MS) / EXIT_MS);
          appearBurst.update(0);
          disappearBurst.update(et);
          if (et < 0.24) {
            machine.root.visible = true;
            const shrink = 1 - easeOutCubic(et / 0.24) * 0.35;
            machine.root.scale.setScalar(shrink);
          } else {
            machine.root.visible = false;
          }
          banner.style.opacity = String(Math.max(0, 1 - et * 3.2));
          if (et > 0.72) {
            overlay.style.opacity = String(Math.max(0, 1 - (et - 0.72) / 0.28));
          }
          machine.updateLightning(0, timeSec);
        }

        renderer.render(scene, camera);

        if (elapsed < TOTAL_MS) {
          window.requestAnimationFrame(tick);
        } else {
          resolve();
        }
      };
      window.requestAnimationFrame(tick);
    });

    cleanup();
  };

  return { play, dispose: cleanup };
}

export async function playDangerousMachineType6Motion(options = {}) {
  const prepared = await prepareDangerousMachineType6Motion(options);
  await prepared.play();
}
