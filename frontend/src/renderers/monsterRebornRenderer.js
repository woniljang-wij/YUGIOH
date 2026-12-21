const TAU = Math.PI * 2;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t) {
  return 1 - ((1 - t) ** 3);
}

function easeInCubic(t) {
  return t * t * t;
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
    console.warn('Không tải được Three.js cho Hồi Sinh Quái Thú, dùng Canvas 2D:', error);
    return null;
  }
}

function createBokehSphereCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 246, 1)');
  grad.addColorStop(0.3, 'rgba(255, 244, 164, 0.96)');
  grad.addColorStop(0.58, 'rgba(255, 214, 72, 0.64)');
  grad.addColorStop(0.84, 'rgba(245, 158, 11, 0.16)');
  grad.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

/**
 * Vẽ Vòng Tròn Ma Thuật vàng sắc nét cho khu Mộ khớp với video mẫu
 * (vòng cổ ngữ ngoài, 3 đỉnh tam giác đều nhô ra, lõi thiêng phát sáng).
 */
function createGraveMagicCircleCanvas() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const cx = size / 2;
  const cy = size / 2;

  // Vầng hào quang vàng dịu xung quanh ấn chú
  const outerHalo = ctx.createRadialGradient(cx, cy, 70, cx, cy, 244);
  outerHalo.addColorStop(0, 'rgba(255, 240, 150, 0.24)');
  outerHalo.addColorStop(0.65, 'rgba(255, 212, 86, 0.14)');
  outerHalo.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = outerHalo;
  ctx.beginPath();
  ctx.arc(cx, cy, 244, 0, TAU);
  ctx.fill();

  const drawTrianglePath = (radius, rotOffset = -Math.PI / 2) => {
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const angle = rotOffset + (i * TAU) / 3;
      const px = cx + Math.cos(angle) * radius;
      const py = cy + Math.sin(angle) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Tam giác đều bên ngoài thanh mảnh với 3 đỉnh vươn gọn qua vòng cổ ngữ
  ctx.save();
  drawTrianglePath(228);
  ctx.strokeStyle = 'rgba(54, 40, 14, 0.44)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'miter';
  ctx.stroke();

  ctx.strokeStyle = '#fff5b8';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  drawTrianglePath(214);
  ctx.strokeStyle = 'rgba(232, 184, 66, 0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // Dải cổ ngữ đồng cổ bán trong suốt ấm áp (viền vàng sắc nét, không tô đen nặng)
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 154, 0, TAU);
  ctx.arc(cx, cy, 118, 0, TAU, true);
  ctx.fillStyle = 'rgba(74, 58, 22, 0.56)';
  ctx.fill();

  ctx.strokeStyle = '#fff5ba';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 154, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = '#e6b642';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 148, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = '#fff3ae';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(cx, cy, 118, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // Các ký tự cổ màu vàng mảnh quanh vòng cổ ngữ
  ctx.save();
  ctx.strokeStyle = '#ffef9f';
  ctx.lineWidth = 1.65;
  ctx.lineCap = 'round';
  const glyphCount = 32;
  for (let i = 0; i < glyphCount; i += 1) {
    const a = (i / glyphCount) * TAU;
    ctx.save();
    ctx.translate(cx + Math.cos(a) * 134, cy + Math.sin(a) * 134);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    if (i % 4 === 0) {
      ctx.moveTo(-4.5, -5.5);
      ctx.lineTo(0, 5.5);
      ctx.lineTo(4.5, -5.5);
      ctx.moveTo(-3.8, 0);
      ctx.lineTo(3.8, 0);
    } else if (i % 4 === 1) {
      ctx.moveTo(-4, -5.5);
      ctx.lineTo(4, -5.5);
      ctx.lineTo(-4, 5.5);
      ctx.lineTo(4, 5.5);
    } else if (i % 4 === 2) {
      ctx.arc(0, -2.5, 3.4, 0, TAU);
      ctx.moveTo(0, 1);
      ctx.lineTo(0, 6);
      ctx.moveTo(-4, 3.5);
      ctx.lineTo(4, 3.5);
    } else {
      ctx.moveTo(0, -6);
      ctx.lineTo(0, 6);
      ctx.moveTo(-4, -2);
      ctx.lineTo(4, -2);
      ctx.moveTo(-3, 3);
      ctx.lineTo(3, 3);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Vòng tròn trong vàng rực bán trong suốt & hình học thiêng khắc bên trong
  const innerGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, 116);
  innerGrad.addColorStop(0, 'rgba(255, 252, 214, 0.76)');
  innerGrad.addColorStop(0.48, 'rgba(232, 198, 92, 0.5)');
  innerGrad.addColorStop(0.86, 'rgba(176, 138, 42, 0.36)');
  innerGrad.addColorStop(1, 'rgba(116, 90, 28, 0.38)');
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 116, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255, 248, 204, 0.85)';
  ctx.lineWidth = 2;
  drawTrianglePath(112, -Math.PI / 2);
  ctx.stroke();
  drawTrianglePath(112, Math.PI / 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 66, 0, TAU);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, TAU);
  ctx.stroke();

  return canvas;
}

function createVerticalBeamCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  const vert = ctx.createLinearGradient(0, 384, 0, 0);
  vert.addColorStop(0, 'rgba(255, 236, 138, 0.14)');
  vert.addColorStop(0.24, 'rgba(255, 232, 128, 0.82)');
  vert.addColorStop(0.62, 'rgba(255, 240, 164, 0.56)');
  vert.addColorStop(1, 'rgba(255, 248, 212, 0)');
  ctx.fillStyle = vert;
  ctx.fillRect(16, 0, 160, 384);

  const horiz = ctx.createLinearGradient(0, 0, 192, 0);
  horiz.addColorStop(0, 'rgba(0, 0, 0, 1)');
  horiz.addColorStop(0.22, 'rgba(0, 0, 0, 0)');
  horiz.addColorStop(0.78, 'rgba(0, 0, 0, 0)');
  horiz.addColorStop(1, 'rgba(0, 0, 0, 1)');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, 192, 384);
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

function createCardGoldenAuraCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');

  // Hào quang vàng bao quanh viền ngoài lá bài
  const outer = ctx.createRadialGradient(128, 160, 74, 128, 160, 154);
  outer.addColorStop(0, 'rgba(255, 240, 118, 0.72)');
  outer.addColorStop(0.55, 'rgba(255, 212, 64, 0.56)');
  outer.addColorStop(1, 'rgba(217, 119, 6, 0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, 256, 320);

  // Khoét phần ruột lá bài để tranh quái vật và chỉ số giữ nguyên độ sắc nét 100%
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(42, 36, 172, 248, 12);
  } else {
    ctx.rect(42, 36, 172, 248);
  }
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  // Viền khung lá bài vàng rực rỡ sắc nét khớp với video mẫu
  ctx.strokeStyle = 'rgba(255, 246, 148, 0.96)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(38, 32, 180, 256, 14);
  } else {
    ctx.rect(38, 32, 180, 256);
  }
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 224, 0.92)';
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Ánh lấp lánh nhẹ ở mép góc trên trái và giữa đáy
  const edgeGlint = ctx.createRadialGradient(128, 256, 2, 128, 256, 62);
  edgeGlint.addColorStop(0, 'rgba(255, 255, 236, 0.85)');
  edgeGlint.addColorStop(0.45, 'rgba(255, 232, 110, 0.35)');
  edgeGlint.addColorStop(1, 'rgba(255, 212, 64, 0)');
  ctx.fillStyle = edgeGlint;
  ctx.beginPath();
  ctx.arc(128, 256, 62, 0, TAU);
  ctx.fill();
  return canvas;
}

function createStarSparkleCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const cx = 48;
  const cy = 48;
  const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, 26);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 238, 128, 0.72)');
  grad.addColorStop(1, 'rgba(255, 210, 64, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, TAU);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 252, 224, 0.96)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 36);
  ctx.quadraticCurveTo(cx + 1.8, cy - 1.8, cx + 36, cy);
  ctx.quadraticCurveTo(cx + 1.8, cy + 1.8, cx, cy + 36);
  ctx.quadraticCurveTo(cx - 1.8, cy + 1.8, cx - 36, cy);
  ctx.quadraticCurveTo(cx - 1.8, cy - 1.8, cx, cy - 36);
  ctx.fill();
  return canvas;
}

function createSwarmSeedData(count) {
  return Array.from({ length: count }, (_, idx) => {
    const phi = idx * 2.399963229728653;
    const rNorm = 0.2 + 0.8 * Math.sqrt((idx + 0.5) / count);
    return {
      angle: phi,
      radialFrac: rNorm,
      yBias: ((idx * 37) % 100) / 100 - 0.5,
      sizeScale: 0.5 + ((idx * 19) % 11) * 0.085,
      orbitSpeed: 1.45 + ((idx * 13) % 7) * 0.22,
      phaseOffset: (idx * 0.6180339887) % 1,
      brightCore: idx % 3 === 0
    };
  });
}

async function play2DRebornFallback({
  graveX,
  graveY,
  graveSize,
  spellX,
  spellY,
  spellW,
  endX,
  endY,
  cardW,
  cardH,
  durationMs,
  onArrival
}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'duel-monster-reborn-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '84'
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const sealImg = createGraveMagicCircleCanvas();
  const auraImg = createCardGoldenAuraCanvas();
  const swarm = createSwarmSeedData(68);
  const startTime = performance.now();
  let arrived = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      ctx.clearRect(0, 0, width, height);

      // 1. Vòng Tròn Ma Thuật vàng xoay sắc nét trên khu Mộ (T: 0.00 -> 0.68)
      if (graveX !== null && graveY !== null && t < 0.68) {
        const st = t / 0.68;
        const alpha = st < 0.1
          ? easeOutCubic(st / 0.1)
          : st > 0.78
            ? 1 - easeOutCubic((st - 0.78) / 0.22)
            : 1;
        const scale = st < 0.1 ? 0.68 + 0.32 * easeOutCubic(st / 0.1) : 1;
        const drawSize = graveSize * 2.1 * scale;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(graveX, graveY);
        ctx.rotate(t * 2.15);
        ctx.drawImage(sealImg, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
        ctx.restore();
      }

      ctx.globalCompositeOperation = 'lighter';

      // Chớp sáng vàng tùy chọn ở đỉnh điểm trên lá bài Ma Pháp
      if (spellX !== null && spellY !== null && t < 0.64) {
        const flashPeak = Math.exp(-(((t - 0.44) / 0.09) ** 2));
        if (flashPeak > 0.05) {
          const g = ctx.createRadialGradient(spellX, spellY, 2, spellX, spellY, spellW * 0.82);
          g.addColorStop(0, `rgba(255, 255, 224, ${0.75 * flashPeak})`);
          g.addColorStop(1, 'rgba(255, 214, 72, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(spellX, spellY, spellW * 0.82, 0, TAU);
          ctx.fill();
        }
      }

      // 2. Cột sáng vàng thẳng đứng trên Ô Quái Vật đích
      if (t >= 0.16 && t <= 0.9) {
        const beamEnv = t < 0.56
          ? easeOutCubic((t - 0.16) / 0.4) * 0.48
          : (1 - easeOutCubic((t - 0.56) / 0.34)) * 0.48;
        const beamH = cardH * 2.35;
        const beamGrad = ctx.createLinearGradient(endX, endY + cardH * 0.55, endX, endY - beamH + cardH * 0.55);
        beamGrad.addColorStop(0, `rgba(255, 232, 124, ${0.35 * beamEnv})`);
        beamGrad.addColorStop(0.35, `rgba(255, 238, 148, ${0.78 * beamEnv})`);
        beamGrad.addColorStop(1, 'rgba(255, 248, 212, 0)');
        ctx.fillStyle = beamGrad;
        ctx.fillRect(endX - cardW * 0.58, endY + cardH * 0.55 - beamH, cardW * 1.16, beamH);
      }

      // 3. Đám mây bokeh vàng xoáy tụ lại và nổ thu vào trên Ô Quái Vật
      if (t >= 0.08 && t < 0.64) {
        const st = (t - 0.08) / 0.56;
        const implodeT = clamp01((st - 0.68) / 0.32);
        const radiusScale = 1 - easeInCubic(implodeT) * 0.9;
        const swarmOpacity = st < 0.2
          ? easeOutCubic(st / 0.2)
          : st > 0.78
            ? 1 - easeOutCubic((st - 0.78) / 0.22)
            : 1;
        swarm.forEach((m) => {
          const theta = m.angle + st * m.orbitSpeed * Math.PI;
          const rx = cardW * 0.72 * m.radialFrac * radiusScale;
          const ry = cardH * 0.62 * m.radialFrac * radiusScale;
          const px = endX + Math.cos(theta) * rx;
          const py = endY + Math.sin(theta) * ry + m.yBias * cardH * 0.22 * radiusScale;
          const pr = Math.max(5, cardW * 0.16 * m.sizeScale * (1 - implodeT * 0.45));
          const g = ctx.createRadialGradient(px, py, 1, px, py, pr);
          g.addColorStop(0, `rgba(255, 255, 244, ${0.95 * swarmOpacity})`);
          g.addColorStop(0.5, `rgba(255, 224, 96, ${0.7 * swarmOpacity})`);
          g.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, TAU);
          ctx.fill();
        });
      }

      // 4. Hiện hình quái vật & viền hào quang lá bài vàng rỗng phát sáng
      if (t >= 0.56) {
        if (!arrived) {
          arrived = true;
          onArrival?.();
        }
        const auraT = clamp01((t - 0.56) / 0.44);
        const auraEnv = auraT < 0.24
          ? easeOutCubic(auraT / 0.24)
          : 1 - easeOutCubic((auraT - 0.24) / 0.76);
        const auraScale = 0.96 + Math.min(0.14, auraT * 0.2);
        const aw = cardW * 1.36 * auraScale;
        const ah = cardH * 1.26 * auraScale;
        ctx.save();
        ctx.globalAlpha = auraEnv * 0.94;
        ctx.drawImage(auraImg, endX - aw / 2, endY - ah / 2, aw, ah);
        ctx.restore();
      }

      ctx.globalCompositeOperation = 'source-over';
      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });

  canvas.remove();
}

/**
 * Phát hoạt ảnh hồi sinh Monster Reborn khớp với video mẫu:
 * Vòng Tròn Ma Thuật vàng xoay trên khu Mộ -> đám mây bokeh vàng dày đặc
 * hội tụ vào Ô Quái Vật đích -> cột sáng vàng thẳng đứng hiện hình
 * -> viền hào quang vàng rỗng & tia sáng sao quanh quái vật được hồi sinh.
 */
export async function playMonsterRebornRevival({
  spellElement = null,
  graveElement = null,
  targetElement,
  durationMs = 2050,
  onArrival
} = {}) {
  if (!targetElement || typeof window === 'undefined') {
    onArrival?.();
    return;
  }
  const dstRect = targetElement.getBoundingClientRect();
  if (!dstRect.width || !dstRect.height) {
    onArrival?.();
    return;
  }

  const endX = dstRect.left + dstRect.width / 2;
  const endY = dstRect.top + dstRect.height / 2;
  const graveRect = graveElement?.getBoundingClientRect?.();
  const graveX = graveRect?.width ? graveRect.left + graveRect.width / 2 : null;
  const graveY = graveRect?.height ? graveRect.top + graveRect.height / 2 : null;
  const graveSize = graveRect?.width ? graveRect.width : 0;

  const spellRect = spellElement?.getBoundingClientRect?.();
  const spellX = spellRect?.width ? spellRect.left + spellRect.width / 2 : null;
  const spellY = spellRect?.height ? spellRect.top + spellRect.height / 2 : null;
  const spellW = spellRect?.width || 0;

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    await play2DRebornFallback({
      graveX,
      graveY,
      graveSize,
      spellX,
      spellY,
      spellW,
      endX,
      endY,
      cardW: dstRect.width,
      cardH: dstRect.height,
      durationMs,
      onArrival
    });
    return;
  }

  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    await play2DRebornFallback({
      graveX,
      graveY,
      graveSize,
      spellX,
      spellY,
      spellW,
      endX,
      endY,
      cardW: dstRect.width,
      cardH: dstRect.height,
      durationMs,
      onArrival
    });
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  const canvas = renderer.domElement;
  canvas.className = 'duel-monster-reborn-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '84'
  });
  document.body.appendChild(canvas);

  // Camera trực giao đảm bảo căn giữa chính xác từng pixel 1:1 ở mọi góc màn hình và lớp z
  const camera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    0.1,
    100
  );
  camera.position.set(0, 0, 10);
  const pxToWorld = 1;
  const toWorld = (pxX, pxY, z = 0.55) => new THREE.Vector3(
    pxX - width / 2,
    -(pxY - height / 2),
    z
  );

  const endWorld = toWorld(endX, endY, 0.55);
  const cardWWorld = Math.max(dstRect.width, 62) * pxToWorld;
  const cardHWorld = Math.max(dstRect.height, 84) * pxToWorld;

  const scene = new THREE.Scene();
  const bokehTex = new THREE.CanvasTexture(createBokehSphereCanvas());
  const sealTex = new THREE.CanvasTexture(createGraveMagicCircleCanvas());
  const beamTex = new THREE.CanvasTexture(createVerticalBeamCanvas());
  const auraTex = new THREE.CanvasTexture(createCardGoldenAuraCanvas());
  const starTex = new THREE.CanvasTexture(createStarSparkleCanvas());
  [bokehTex, sealTex, beamTex, auraTex, starTex].forEach((tex) => {
    if ('colorSpace' in tex && THREE.SRGBColorSpace) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
  });

  // 1. Vòng Tròn Ma Thuật vàng xoay nổi bật trên khu Mộ
  let graveSealMesh = null;
  let graveSealMat = null;
  let graveHaloMesh = null;
  let graveHaloMat = null;
  if (graveX !== null && graveY !== null) {
    const graveWorld = toWorld(graveX, graveY, 0.65);
    const sealDiameterWorld = graveSize * 2.1 * pxToWorld;

    graveHaloMat = new THREE.MeshBasicMaterial({
      map: bokehTex,
      transparent: true,
      opacity: 0,
      color: 0xffe478,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    graveHaloMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(sealDiameterWorld * 1.18, sealDiameterWorld * 1.18),
      graveHaloMat
    );
    graveHaloMesh.position.set(graveWorld.x, graveWorld.y, 0.63);
    scene.add(graveHaloMesh);

    graveSealMat = new THREE.MeshBasicMaterial({
      map: sealTex,
      transparent: true,
      opacity: 0,
      blending: THREE.NormalBlending,
      depthWrite: false
    });
    graveSealMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(sealDiameterWorld, sealDiameterWorld),
      graveSealMat
    );
    graveSealMesh.position.copy(graveWorld);
    scene.add(graveSealMesh);
  }

  // Chớp sáng nhẹ trên Monster Reborn ở Ô Ma Pháp/Bẫy khi năng lượng dâng trào
  let spellFlashMesh = null;
  let spellFlashMat = null;
  if (spellX !== null && spellY !== null) {
    const spellWorld = toWorld(spellX, spellY, 0.56);
    const spellSizeWorld = Math.max(spellW, dstRect.width) * pxToWorld;
    spellFlashMat = new THREE.MeshBasicMaterial({
      map: bokehTex,
      transparent: true,
      opacity: 0,
      color: 0xffffc8,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    spellFlashMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(spellSizeWorld * 1.65, spellSizeWorld * 1.65),
      spellFlashMat
    );
    spellFlashMesh.position.copy(spellWorld);
    scene.add(spellFlashMesh);
  }

  // 2. Cột/chùm sáng vàng thẳng đứng trên Ô Quái Vật đích
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const beamMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWWorld * 1.38, cardHWorld * 2.35),
    beamMat
  );
  beamMesh.position.set(endWorld.x, endWorld.y + cardHWorld * 0.56, 0.52);
  scene.add(beamMesh);

  // 3. Đám mây cầu bokeh vàng xoáy trên Ô Quái Vật đích
  const swarmSeeds = createSwarmSeedData(76);
  const bokehGeo = new THREE.PlaneGeometry(cardWWorld * 0.42, cardWWorld * 0.42);
  const swarmMeshes = swarmSeeds.map((seed) => {
    const mat = new THREE.MeshBasicMaterial({
      map: bokehTex,
      transparent: true,
      opacity: 0,
      color: seed.brightCore ? 0xfffff4 : 0xffe46e,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(bokehGeo, mat);
    scene.add(mesh);
    return { mesh, mat, seed };
  });

  // 4. Hào quang lá bài vàng rực & bùng nổ lõi sáng sau khi xuất hiện
  const cardAuraMat = new THREE.MeshBasicMaterial({
    map: auraTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const cardAuraMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWWorld * 1.42, cardHWorld * 1.32),
    cardAuraMat
  );
  cardAuraMesh.position.set(endWorld.x, endWorld.y, 0.62);
  scene.add(cardAuraMesh);

  const flareMat = new THREE.MeshBasicMaterial({
    map: bokehTex,
    transparent: true,
    opacity: 0,
    color: 0xffffd8,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const flareMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWWorld * 2.15, cardWWorld * 2.15),
    flareMat
  );
  flareMesh.position.set(endWorld.x, endWorld.y + cardHWorld * 0.08, 0.64);
  scene.add(flareMesh);

  const sparkleGeo = new THREE.PlaneGeometry(cardWWorld * 0.22, cardWWorld * 0.22);
  const sparkles = Array.from({ length: 14 }, (_, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: starTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(sparkleGeo, mat);
    scene.add(mesh);
    return {
      mesh,
      mat,
      angle: (idx / 14) * TAU + 0.25,
      dist: cardWWorld * (0.48 + (idx % 4) * 0.16),
      offsetY: ((idx % 5) - 2) * cardHWorld * 0.18
    };
  });

  const startTime = performance.now();
  let arrived = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);

      // 1. Vòng Tròn Ma Thuật khu Mộ (T: 0.00 -> 0.68)
      if (graveSealMesh && graveSealMat) {
        if (t < 0.68) {
          const st = t / 0.68;
          const sealAlpha = st < 0.1
            ? easeOutCubic(st / 0.1)
            : st > 0.78
              ? 1 - easeOutCubic((st - 0.78) / 0.22)
              : 1;
          const popScale = st < 0.1
            ? 0.68 + 0.32 * easeOutCubic(st / 0.1)
            : st > 0.8
              ? 1 + (st - 0.8) * 0.26
              : 1;
          graveSealMat.opacity = sealAlpha * 0.99;
          graveSealMesh.rotation.z = t * 2.15;
          graveSealMesh.scale.setScalar(popScale);
          if (graveHaloMesh && graveHaloMat) {
            const haloFlash = Math.exp(-(((t - 0.44) / 0.12) ** 2));
            graveHaloMat.opacity = Math.max(sealAlpha * 0.45, haloFlash * 0.82);
            graveHaloMesh.scale.setScalar(popScale * (0.94 + haloFlash * 0.22));
          }
        } else {
          graveSealMat.opacity = 0;
          if (graveHaloMat) graveHaloMat.opacity = 0;
        }
      }

      if (spellFlashMesh && spellFlashMat) {
        const flashPeak = Math.exp(-(((t - 0.44) / 0.085) ** 2));
        spellFlashMat.opacity = flashPeak * 0.75;
        spellFlashMesh.scale.setScalar(0.8 + flashPeak * 0.42);
      }

      // 2. Chùm sáng triệu hồi vàng thẳng đứng trên Ô Quái Vật (T: 0.16 -> 0.90)
      if (t >= 0.16 && t <= 0.9) {
        const beamEnv = t < 0.56
          ? easeOutCubic((t - 0.16) / 0.4) * 0.48
          : (1 - easeOutCubic((t - 0.56) / 0.34)) * 0.48;
        beamMat.opacity = beamEnv;
        const beamWidthScale = t < 0.56
          ? 0.84 + 0.16 * clamp01((t - 0.16) / 0.4)
          : 1 + 0.16 * ((t - 0.56) / 0.34);
        beamMesh.scale.set(beamWidthScale, 1, 1);
      } else {
        beamMat.opacity = 0;
      }

      // 3. Đám mây bokeh vàng dày đặc tụ lại và thu vào trên Ô Quái Vật (T: 0.08 -> 0.64)
      if (t >= 0.08 && t < 0.64) {
        const st = (t - 0.08) / 0.56;
        const implodeT = clamp01((st - 0.68) / 0.32);
        const swarmAlpha = st < 0.18
          ? easeOutCubic(st / 0.18)
          : st > 0.78
            ? 1 - easeOutCubic((st - 0.78) / 0.22)
            : 1;
        const spreadScale = (0.96 + 0.1 * Math.sin(st * Math.PI)) * (1 - easeInCubic(implodeT) * 0.9);
        const dropOffset = (1 - easeOutCubic(Math.min(1, st * 1.4))) * cardHWorld * 0.16;

        swarmMeshes.forEach(({ mesh, mat, seed }) => {
          const theta = seed.angle + st * seed.orbitSpeed * Math.PI;
          const rx = cardWWorld * 0.72 * seed.radialFrac * spreadScale;
          const ry = cardHWorld * 0.64 * seed.radialFrac * spreadScale;
          const pulse = 0.84 + 0.22 * Math.sin((t * 4.5 + seed.phaseOffset) * TAU);
          mesh.position.set(
            endWorld.x + Math.cos(theta) * rx,
            endWorld.y + dropOffset + Math.sin(theta) * ry + seed.yBias * cardHWorld * 0.24 * spreadScale,
            0.57 + seed.radialFrac * 0.04
          );
          mesh.scale.setScalar(seed.sizeScale * pulse * (1 - implodeT * 0.45));
          mat.opacity = swarmAlpha * (0.72 + 0.2 * pulse);
        });
      } else {
        swarmMeshes.forEach(({ mat }) => {
          mat.opacity = 0;
        });
      }

      // 4. Hiện hình Lá Bài Quái Vật trong luồng sáng hội tụ & thắp sáng viền hào quang vàng rỗng (T: 0.56 -> 1.00)
      if (t >= 0.56) {
        if (!arrived) {
          arrived = true;
          onArrival?.();
        }
        const auraT = clamp01((t - 0.56) / 0.44);
        const auraEnv = auraT < 0.24
          ? easeOutCubic(auraT / 0.24)
          : 1 - easeOutCubic((auraT - 0.24) / 0.76);

        cardAuraMat.opacity = auraEnv * 0.92;
        cardAuraMesh.scale.setScalar(0.95 + Math.min(0.14, auraT * 0.2));

        flareMat.opacity = auraEnv * 0.24;
        flareMesh.scale.setScalar(0.8 + easeOutCubic(auraT) * 0.42);

        sparkles.forEach((sp, idx) => {
          const drift = easeOutCubic(auraT);
          const rot = sp.angle + drift * 0.45;
          sp.mesh.position.set(
            endWorld.x + Math.cos(rot) * sp.dist * (0.55 + drift * 0.7),
            endWorld.y + sp.offsetY + drift * cardHWorld * 0.24,
            0.66
          );
          const twinkle = Math.sin(clamp01(auraT * 1.15 - idx * 0.03) * Math.PI);
          sp.mesh.scale.setScalar(0.45 + twinkle * 0.8);
          sp.mat.opacity = Math.max(0, twinkle) * 0.92;
        });
      }

      renderer.render(scene, camera);
      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });

  if (graveSealMesh) graveSealMesh.geometry.dispose();
  if (graveSealMat) graveSealMat.dispose();
  if (graveHaloMesh) graveHaloMesh.geometry.dispose();
  if (graveHaloMat) graveHaloMat.dispose();
  if (spellFlashMesh) spellFlashMesh.geometry.dispose();
  if (spellFlashMat) spellFlashMat.dispose();
  beamMesh.geometry.dispose();
  beamMat.dispose();
  bokehGeo.dispose();
  swarmMeshes.forEach(({ mat }) => mat.dispose());
  cardAuraMesh.geometry.dispose();
  cardAuraMat.dispose();
  flareMesh.geometry.dispose();
  flareMat.dispose();
  sparkleGeo.dispose();
  sparkles.forEach(({ mat }) => mat.dispose());
  bokehTex.dispose();
  sealTex.dispose();
  beamTex.dispose();
  auraTex.dispose();
  starTex.dispose();
  renderer.dispose();
  canvas.remove();
}
