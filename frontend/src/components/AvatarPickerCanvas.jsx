import React, { useEffect, useRef } from 'react';
import {
  buildChamferRectPts,
  drawCanonicalMillenniumEye,
  drawMagicCircle,
  resolveThreeUrl,
  tracePoly
} from '../renderers/millenniumCanvas.js';

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawFlappingWing(ctx, pivotX, pivotY, dir, flapAngle, flapOffsetY) {
  ctx.save();
  ctx.translate(pivotX, pivotY + flapOffsetY);
  ctx.scale(dir, 1);
  ctx.rotate(flapAngle);

  const goldGrad = ctx.createLinearGradient(0, -16, 98, 12);
  goldGrad.addColorStop(0, '#ffe89e');
  goldGrad.addColorStop(0.5, '#d59a32');
  goldGrad.addColorStop(1, '#845714');

  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(100, -18);
  ctx.lineTo(84, -4);
  ctx.lineTo(66, -3);
  ctx.lineTo(76, 5);
  ctx.lineTo(50, 6);
  ctx.lineTo(58, 13);
  ctx.lineTo(14, 14);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.strokeStyle = '#fff1be';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  const blueGrad = ctx.createLinearGradient(8, -6, 62, 6);
  blueGrad.addColorStop(0, '#5ec8ff');
  blueGrad.addColorStop(1, '#1246b8');
  ctx.beginPath();
  ctx.moveTo(8, -4);
  ctx.lineTo(66, -9);
  ctx.lineTo(52, 0);
  ctx.lineTo(36, 1);
  ctx.lineTo(42, 7);
  ctx.lineTo(10, 7);
  ctx.closePath();
  ctx.fillStyle = blueGrad;
  ctx.fill();
  ctx.strokeStyle = '#a8e4ff';
  ctx.lineWidth = 0.9;
  ctx.stroke();
  ctx.restore();
}

function drawDiamond(ctx, cx, cy, rx, ry, fill, stroke, lineWidth = 1.2) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function createMotes(count) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    list.push({
      x: (i * 0.371) % 1,
      y: (i * 0.619) % 1,
      speed: 0.014 + ((i * 17) % 13) * 0.0016,
      radius: 1 + (i % 3) * 0.65,
      phase: i * 1.3,
      gold: i % 4 === 0
    });
  }
  return list;
}

const MOTES = createMotes(22);

function drawAvatarPickerScene(ctx, w, h, state, time) {
  const { hoveredBtn, actionLabel, actionEnabled } = state;
  ctx.clearRect(0, 0, w, h);

  const pulse = 0.5 + 0.5 * Math.sin(time * 2.4);
  const padX = 12;
  const headerTop = 20;
  const frameX = padX;
  const frameY = headerTop;
  const frameW = w - padX * 2;
  const frameH = h - headerTop - 10;

  // Bóng đổ khung ngoài
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 8;
  tracePoly(ctx, buildChamferRectPts(frameX, frameY, frameW, frameH, 14));
  ctx.fillStyle = '#071235';
  ctx.fill();
  ctx.restore();

  // Viền vàng–lam chủ đề Hồ sơ
  const outerPts = buildChamferRectPts(frameX, frameY, frameW, frameH, 14);
  const rimGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
  rimGrad.addColorStop(0, '#ffe399');
  rimGrad.addColorStop(0.3, '#4f86d6');
  rimGrad.addColorStop(0.5, '#d6a442');
  rimGrad.addColorStop(0.75, '#4c7fd0');
  rimGrad.addColorStop(1, '#f4cc72');
  tracePoly(ctx, outerPts);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Nền xanh lam đậm chủ đề Hồ sơ
  const innerX = frameX + 4;
  const innerY = frameY + 4;
  const innerW = frameW - 8;
  const innerH = frameH - 8;
  const innerPts = buildChamferRectPts(innerX, innerY, innerW, innerH, 11);
  const bgGrad = ctx.createRadialGradient(
    innerX + innerW * 0.5,
    innerY + innerH * 0.4,
    25,
    innerX + innerW * 0.5,
    innerY + innerH * 0.5,
    innerW * 0.85
  );
  bgGrad.addColorStop(0, '#13317e');
  bgGrad.addColorStop(0.55, '#0b1c50');
  bgGrad.addColorStop(1, '#060e2a');
  tracePoly(ctx, innerPts);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Viền kép mảnh bên trong
  ctx.strokeStyle = 'rgba(255, 220, 128, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Họa tiết vòng tròn ma thuật & hạt sáng động bên trong khung
  ctx.save();
  tracePoly(ctx, innerPts);
  ctx.clip();

  ctx.save();
  ctx.globalAlpha = 0.16;
  drawMagicCircle(ctx, innerX + innerW * 0.5, innerY + innerH * 0.52, Math.min(innerW, innerH) * 0.42, time * 0.08, {
    color: '#7ab8ff',
    glow: false
  });
  drawCanonicalMillenniumEye(ctx, innerX + innerW * 0.5, innerY + innerH * 0.52, Math.min(innerW, innerH) * 0.16, {
    alpha: 0.35,
    glowIntensity: 0.25,
    withTriangle: true,
    strokeColor: '#ffe08a'
  });
  ctx.restore();

  for (const mote of MOTES) {
    const my = ((mote.y - time * mote.speed) % 1 + 1) % 1;
    const mx = mote.x + Math.sin(time * 0.9 + mote.phase) * 0.012;
    const alpha = 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(time * 2.2 + mote.phase));
    ctx.fillStyle = mote.gold
      ? `rgba(255, 220, 128, ${alpha})`
      : `rgba(130, 210, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(innerX + mx * innerW, innerY + my * innerH, mote.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Nút hành động góc dưới bên phải ("Sử dụng" / "Đang dùng" / "Chưa mở khóa")
  const btnW = 148;
  const btnH = 38;
  const btnX = innerX + innerW - btnW - 22;
  const btnY = innerY + innerH - btnH - 16;

  ctx.save();
  drawRoundedRectPath(ctx, btnX, btnY, btnW, btnH, 4);
  if (actionEnabled) {
    const goldGrad = ctx.createLinearGradient(btnX, btnY, btnX, btnY + btnH);
    goldGrad.addColorStop(0, hoveredBtn === 'apply' ? '#ffe07d' : '#f0b848');
    goldGrad.addColorStop(1, hoveredBtn === 'apply' ? '#cf881c' : '#b27214');
    ctx.fillStyle = goldGrad;
    ctx.fill();
    ctx.strokeStyle = '#fff0b8';
  } else {
    ctx.fillStyle = 'rgba(42, 60, 108, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(130, 168, 228, 0.45)';
  }
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = actionEnabled ? '#241404' : '#b5c3e6';
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(actionLabel || 'Sử dụng', btnX + btnW / 2, btnY + btnH / 2 + 1);
  ctx.restore();

  // Huy hiệu Con Mắt Ngàn Năm ở chính giữa cạnh dưới
  const medCx = frameX + frameW * 0.5;
  const medCy = frameY + frameH - 2;
  const medPts = [
    [medCx - 30, medCy],
    [medCx, medCy - 12],
    [medCx + 30, medCy],
    [medCx, medCy + 10]
  ];
  tracePoly(ctx, medPts);
  const medGrad = ctx.createLinearGradient(medCx - 30, medCy - 12, medCx + 30, medCy + 10);
  medGrad.addColorStop(0, '#ffd878');
  medGrad.addColorStop(0.5, '#194299');
  medGrad.addColorStop(1, '#ffd878');
  ctx.fillStyle = medGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffe59c';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawCanonicalMillenniumEye(ctx, medCx, medCy - 1, 7, {
    alpha: 1,
    glowIntensity: 0.45 + pulse * 0.4,
    withTriangle: true,
    strokeColor: '#ffe89a'
  });

  // Đôi cánh vàng-xanh vỗ lên xuống + bảng tiêu đề "Avatar" ở đỉnh giữa
  const headerCx = frameX + frameW / 2;
  const headerCy = frameY + 2;
  const flapAngle = Math.sin(time * 2.8) * 0.085;
  const flapOffsetY = -Math.sin(time * 2.8) * 2.5;
  drawFlappingWing(ctx, headerCx - 98, headerCy, -1, flapAngle, flapOffsetY);
  drawFlappingWing(ctx, headerCx + 98, headerCy, 1, flapAngle, flapOffsetY);

  const plaquePts = buildChamferRectPts(headerCx - 104, headerCy - 17, 208, 34, 13);
  ctx.save();
  ctx.shadowColor = 'rgba(40, 145, 255, 0.5)';
  ctx.shadowBlur = 14;
  tracePoly(ctx, plaquePts);
  const plaqueGrad = ctx.createLinearGradient(0, headerCy - 17, 0, headerCy + 17);
  plaqueGrad.addColorStop(0, '#0a2066');
  plaqueGrad.addColorStop(0.5, '#1554cc');
  plaqueGrad.addColorStop(1, '#092266');
  ctx.fillStyle = plaqueGrad;
  ctx.fill();
  ctx.restore();
  tracePoly(ctx, plaquePts);
  ctx.strokeStyle = '#f2cc6c';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  drawDiamond(ctx, headerCx, headerCy + 17, 6.5, 6.5, '#92e2ff', '#ffffff', 1.1);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Avatar', headerCx, headerCy);

  // Nút đóng X đỏ viền vàng góc phải trên
  const closeW = 54;
  const closeH = 30;
  const closeX = frameX + frameW - closeW - 6;
  const closeY = frameY + 4;
  const closePts = buildChamferRectPts(closeX, closeY, closeW, closeH, 6);
  tracePoly(ctx, closePts);
  const closeGrad = ctx.createLinearGradient(closeX, closeY, closeX, closeY + closeH);
  closeGrad.addColorStop(0, hoveredBtn === 'close' ? '#f05a32' : '#d63e1f');
  closeGrad.addColorStop(1, hoveredBtn === 'close' ? '#ad2610' : '#8c170a');
  ctx.fillStyle = closeGrad;
  ctx.fill();
  ctx.strokeStyle = '#f4cc72';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  const xCx = closeX + closeW / 2;
  const xCy = closeY + closeH / 2;
  ctx.beginPath();
  ctx.moveTo(xCx - 6, xCy - 6);
  ctx.lineTo(xCx + 6, xCy + 6);
  ctx.moveTo(xCx + 6, xCy - 6);
  ctx.lineTo(xCx - 6, xCy + 6);
  ctx.stroke();
}

let cachedThreeModulePromise = null;
function loadThreeModule() {
  if (!cachedThreeModulePromise) {
    cachedThreeModulePromise = import(/* @vite-ignore */ resolveThreeUrl());
  }
  return cachedThreeModulePromise;
}

export default function AvatarPickerCanvas({
  hoveredBtn = null,
  actionLabel = 'Sử dụng',
  actionEnabled = true
}) {
  const hostRef = useRef(null);
  const stateRef = useRef({ hoveredBtn, actionLabel, actionEnabled });
  stateRef.current = { hoveredBtn, actionLabel, actionEnabled };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    let disposed = false;
    let renderer = null;
    let scene = null;
    let camera = null;
    let mesh = null;
    let texture = null;
    let observer = null;
    let rafId = 0;

    const previewCanvas = document.createElement('canvas');
    const previewCtx = previewCanvas.getContext('2d');
    const surfaceCanvas = document.createElement('canvas');
    const surfaceCtx = surfaceCanvas.getContext('2d');
    const startTime = performance.now();
    let lastRenderAt = 0;

    const drawFrame = (now, force = false) => {
      if (disposed || !renderer || !scene || !camera || !texture) return;
      if (!force && lastRenderAt && (now - lastRenderAt) < 32) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      lastRenderAt = now;
      const w = Math.max(320, Math.round(host.clientWidth || 720));
      const h = Math.max(260, Math.round(host.clientHeight || 480));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);

      if (surfaceCanvas.width !== Math.round(w * dpr) || surfaceCanvas.height !== Math.round(h * dpr)) {
        surfaceCanvas.width = Math.round(w * dpr);
        surfaceCanvas.height = Math.round(h * dpr);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = h / 2;
        camera.bottom = -h / 2;
        camera.updateProjectionMatrix();
        mesh.scale.set(w, h, 1);
      }

      const elapsed = (now - startTime) * 0.001;
      surfaceCtx.save();
      surfaceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawAvatarPickerScene(surfaceCtx, w, h, stateRef.current, elapsed);
      surfaceCtx.restore();

      texture.needsUpdate = true;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(drawFrame);
    };

    // Hiển thị ngay khung 2D ở frame đầu tiên trong lúc Three.js khởi tạo WebGL
    previewCanvas.style.width = '100%';
    previewCanvas.style.height = '100%';
    previewCanvas.style.display = 'block';
    {
      const initW = Math.max(320, Math.round(host.clientWidth || 720));
      const initH = Math.max(260, Math.round(host.clientHeight || 480));
      const initDpr = Math.min(window.devicePixelRatio || 1, 2);
      previewCanvas.width = Math.round(initW * initDpr);
      previewCanvas.height = Math.round(initH * initDpr);
      previewCtx.save();
      previewCtx.setTransform(initDpr, 0, 0, initDpr, 0, 0);
      drawAvatarPickerScene(previewCtx, initW, initH, stateRef.current, 0);
      previewCtx.restore();
      host.appendChild(previewCanvas);
    }

    loadThreeModule()
      .then((THREE) => {
        if (disposed || !host) return;
        const w = Math.max(320, Math.round(host.clientWidth || 720));
        const h = Math.max(260, Math.round(host.clientHeight || 480));
        const dpr = Math.min(window.devicePixelRatio || 1, 1.25);

        surfaceCanvas.width = Math.round(w * dpr);
        surfaceCanvas.height = Math.round(h * dpr);

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setClearColor(0x000000, 0);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';

        scene = new THREE.Scene();
        camera = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, 10);
        camera.position.z = 2;

        texture = new THREE.CanvasTexture(surfaceCanvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;

        const geometry = new THREE.PlaneGeometry(1, 1);
        const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
        mesh = new THREE.Mesh(geometry, material);
        mesh.scale.set(w, h, 1);
        scene.add(mesh);

        if (previewCanvas.parentNode === host) {
          host.removeChild(previewCanvas);
        }
        host.appendChild(renderer.domElement);

        rafId = requestAnimationFrame(drawFrame);

        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => {
            if (!disposed) drawFrame(performance.now());
          });
          observer.observe(host);
        }
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      observer?.disconnect();
      texture?.dispose();
      mesh?.geometry?.dispose();
      mesh?.material?.dispose();
      renderer?.dispose();
      if (previewCanvas.parentNode === host) {
        host.removeChild(previewCanvas);
      }
      if (renderer?.domElement?.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return <div ref={hostRef} className="avatar-modal__canvas" aria-hidden="true" />;
}
