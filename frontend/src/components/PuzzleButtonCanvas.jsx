import React, { useEffect, useRef, useState } from 'react';
import { drawCanonicalMillenniumEye, resolveThreeUrl } from '../renderers/millenniumCanvas.js';

function drawPuzzlePiecePath(ctx, s) {
  // Mảnh ghép hình cổ điển căn giữa tại (0, 0), tràn ra ngoài vành tròn
  ctx.beginPath();
  ctx.moveTo(-s, -s);
  // Cạnh trên có mấu tròn nhô ra (tràn khỏi đỉnh vòng tròn)
  ctx.lineTo(-s * 0.32, -s);
  ctx.bezierCurveTo(-s * 0.34, -s * 1.18, -s * 0.18, -s * 1.38, 0, -s * 1.38);
  ctx.bezierCurveTo(s * 0.18, -s * 1.38, s * 0.34, -s * 1.18, s * 0.32, -s);
  ctx.lineTo(s, -s);

  // Cạnh phải có mấu tròn nhô ra (tràn khỏi mép phải vòng tròn)
  ctx.lineTo(s, -s * 0.32);
  ctx.bezierCurveTo(s * 1.18, -s * 0.34, s * 1.38, -s * 0.18, s * 1.38, 0);
  ctx.bezierCurveTo(s * 1.38, s * 0.18, s * 1.18, s * 0.34, s, s * 0.32);
  ctx.lineTo(s, s);

  // Cạnh dưới có khe lõm vào trong
  ctx.lineTo(s * 0.32, s);
  ctx.bezierCurveTo(s * 0.34, s * 0.82, s * 0.18, s * 0.66, 0, s * 0.66);
  ctx.bezierCurveTo(-s * 0.18, s * 0.66, -s * 0.34, s * 0.82, -s * 0.32, s);
  ctx.lineTo(-s, s);

  // Cạnh trái có mấu tròn nhô ra (tràn khỏi mép trái vòng tròn)
  ctx.lineTo(-s, s * 0.32);
  ctx.bezierCurveTo(-s * 1.18, s * 0.34, -s * 1.38, s * 0.18, -s * 1.38, 0);
  ctx.bezierCurveTo(-s * 1.38, -s * 0.18, -s * 1.18, -s * 0.34, -s, -s * 0.32);
  ctx.closePath();
}

function drawFourPointFlare(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = r * 0.9;
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.22;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPuzzleButton(ctx, w, h, time, hovered) {
  ctx.clearRect(0, 0, w, h);

  const scale = Math.min(w, h) / 146;
  const cx = w * 0.5;
  const cy = h * 0.55;
  const ringR = 45;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.6);

  // Rung định kỳ mỗi ~2 giây (1.65s đứng yên, 0.55s nhấc lên + lắc)
  const period = 2.2;
  const phase = time % period;
  let liftY = 0;
  let tilt = 0;
  let shakeScale = 1;
  if (phase >= 1.65) {
    const p = (phase - 1.65) / 0.55;
    const env = Math.sin(p * Math.PI);
    liftY = -env * 6.5;
    tilt = Math.sin(p * Math.PI * 3) * 0.16 * (1 - p * 0.3);
    shakeScale = 1 + env * 0.06;
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 1. Vòng ngoài vàng kim loại + mũi nhọn + vành neon xanh dương rực rỡ
  ctx.save();
  ctx.shadowColor = hovered ? 'rgba(0, 224, 255, 0.7)' : 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = hovered ? 18 : 12;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#2a1a06';
  ctx.fill();
  ctx.restore();

  const outerGoldRing = ctx.createLinearGradient(-ringR, -ringR, ringR, ringR);
  outerGoldRing.addColorStop(0, '#fff2ad');
  outerGoldRing.addColorStop(0.38, '#f0b336');
  outerGoldRing.addColorStop(0.7, '#99580c');
  outerGoldRing.addColorStop(1, '#ffd978');
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 5, 0, Math.PI * 2);
  ctx.fillStyle = outerGoldRing;
  ctx.fill();
  ctx.strokeStyle = '#181008';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  for (const [sx, sy, rot] of [[0, -(ringR + 6), 0], [-(ringR + 6), 0, -Math.PI / 2], [ringR + 6, 0, Math.PI / 2]]) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(5.5, 3);
    ctx.lineTo(-5.5, 3);
    ctx.closePath();
    ctx.fillStyle = '#ffe68a';
    ctx.fill();
    ctx.strokeStyle = '#5c3606';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, ringR + 0.5, 0, Math.PI * 2);
  ctx.fillStyle = '#06153a';
  ctx.fill();

  ctx.save();
  ctx.shadowColor = '#00d8ff';
  ctx.shadowBlur = (hovered ? 14 : 9) + pulse * 4;
  ctx.strokeStyle = hovered ? '#88f8ff' : '#1ce0ff';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const bgGrad = ctx.createRadialGradient(0, -6, 4, 0, 0, ringR - 3);
  bgGrad.addColorStop(0, '#0f5cff');
  bgGrad.addColorStop(0.58, '#072a8f');
  bgGrad.addColorStop(1, '#030d33');
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 3, 0, Math.PI * 2);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // 2. Mảnh ghép Puzzle 3D kích thước lớn tràn hẳn ra ngoài viền tròn
  ctx.save();
  ctx.translate(0, -5 + liftY);
  ctx.rotate(-0.14 + tilt);
  ctx.scale(shakeScale, shakeScale);

  const pieceSize = 35.5;

  // Đổ bóng đậm xuống vòng tròn nền
  ctx.save();
  ctx.translate(2, 8);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.94)';
  ctx.shadowBlur = 16;
  drawPuzzlePiecePath(ctx, pieceSize);
  ctx.fillStyle = 'rgba(2, 6, 18, 0.85)';
  ctx.fill();
  ctx.restore();

  // Lớp cạnh dày 3D vàng đồng rực rỡ
  for (let layer = 5; layer >= 1; layer -= 1) {
    ctx.save();
    ctx.translate(0, layer * 1.25);
    drawPuzzlePiecePath(ctx, pieceSize);
    const sideGrad = ctx.createLinearGradient(-pieceSize, 0, pieceSize, pieceSize);
    sideGrad.addColorStop(0, layer === 5 ? '#3a2004' : '#e09a24');
    sideGrad.addColorStop(0.5, layer === 5 ? '#261302' : '#9c5a0a');
    sideGrad.addColorStop(1, layer === 5 ? '#1a0c02' : '#6e3b04');
    ctx.fillStyle = sideGrad;
    ctx.fill();
    ctx.strokeStyle = '#1e1002';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Viền vàng khối dày ôm ngoài mảnh ghép
  drawPuzzlePiecePath(ctx, pieceSize);
  const goldBevel = ctx.createLinearGradient(-pieceSize, -pieceSize, pieceSize, pieceSize);
  goldBevel.addColorStop(0, '#fff7ba');
  goldBevel.addColorStop(0.28, '#ffc73b');
  goldBevel.addColorStop(0.65, '#d18010');
  goldBevel.addColorStop(1, '#ffdc70');
  ctx.fillStyle = goldBevel;
  ctx.fill();
  ctx.strokeStyle = '#1a0e02';
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Mặt xanh dương điện rực rỡ bóng loáng bên trong viền vàng
  ctx.save();
  ctx.scale(0.86, 0.86);
  drawPuzzlePiecePath(ctx, pieceSize);
  const faceGrad = ctx.createRadialGradient(-8, -10, 3, 0, 4, pieceSize * 1.5);
  faceGrad.addColorStop(0, '#38baff');
  faceGrad.addColorStop(0.45, '#1062ff');
  faceGrad.addColorStop(0.85, '#0731b8');
  faceGrad.addColorStop(1, '#041a6e');
  ctx.fillStyle = faceGrad;
  ctx.fill();

  // Vệt bóng kính chéo sáng loáng
  ctx.save();
  ctx.clip();
  const gloss1 = ctx.createLinearGradient(-pieceSize * 1.4, -pieceSize * 1.2, pieceSize * 0.4, pieceSize * 0.6);
  gloss1.addColorStop(0, 'rgba(255, 255, 255, 0.56)');
  gloss1.addColorStop(0.32, 'rgba(130, 224, 255, 0.28)');
  gloss1.addColorStop(0.44, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gloss1;
  ctx.fillRect(-pieceSize * 1.6, -pieceSize * 1.6, pieceSize * 3.2, pieceSize * 3.2);

  ctx.strokeStyle = 'rgba(210, 245, 255, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(6, 28);
  ctx.lineTo(30, 4);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(130, 220, 255, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Hai điểm lóe sáng trên bề mặt mảnh ghép
  drawFourPointFlare(ctx, -18, -19, 6.5, '#ffffff');
  drawFourPointFlare(ctx, 13, 14, 5.2, '#d8f6ff');

  // 3. Viên ngọc Tam giác Ngàn Năm vàng rực nổi khối ở trung tâm
  ctx.save();
  ctx.translate(0, 1);

  const gemHalo = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
  gemHalo.addColorStop(0, `rgba(255, 244, 170, ${0.85 + pulse * 0.15})`);
  gemHalo.addColorStop(0.45, 'rgba(255, 200, 56, 0.36)');
  gemHalo.addColorStop(1, 'rgba(255, 180, 30, 0)');
  ctx.fillStyle = gemHalo;
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();

  const drawShieldTriangle = (s) => {
    ctx.beginPath();
    ctx.moveTo(-16 * s, -9 * s);
    ctx.quadraticCurveTo(0, -14 * s, 16 * s, -9 * s);
    ctx.quadraticCurveTo(15 * s, 5 * s, 0, 17 * s);
    ctx.quadraticCurveTo(-15 * s, 5 * s, -16 * s, -9 * s);
    ctx.closePath();
  };

  ctx.save();
  ctx.translate(0, 2.5);
  drawShieldTriangle(1.04);
  ctx.fillStyle = 'rgba(20, 10, 2, 0.72)';
  ctx.fill();
  ctx.restore();

  drawShieldTriangle(1);
  const triGrad = ctx.createLinearGradient(-14, -12, 14, 16);
  triGrad.addColorStop(0, '#fff9c4');
  triGrad.addColorStop(0.4, '#ffd238');
  triGrad.addColorStop(0.8, '#c97608');
  triGrad.addColorStop(1, '#ffe47a');
  ctx.fillStyle = triGrad;
  ctx.fill();
  ctx.strokeStyle = '#3d2202';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawCanonicalMillenniumEye(ctx, 0, -1, 7.6, {
    alpha: 1,
    glowIntensity: 0.45 + pulse * 0.45,
    withTriangle: true,
    strokeColor: '#5c3002'
  });
  ctx.restore();

  ctx.restore();

  // 3. Nhãn "Ghép mảnh" sắc nét ở mép dưới vòng tròn
  ctx.save();
  ctx.font = '800 17px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#090e22';
  ctx.lineWidth = 4.5;
  ctx.strokeText('Ghép mảnh', 0, ringR + 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Ghép mảnh', 0, ringR + 3);
  ctx.restore();

  ctx.restore();
}

export default function PuzzleButtonCanvas() {
  const hostRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);
  hoveredRef.current = hovered;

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

    const surfaceCanvas = document.createElement('canvas');
    const surfaceCtx = surfaceCanvas.getContext('2d');
    const startTime = performance.now();

    const drawFrame = (now) => {
      if (disposed || !renderer || !scene || !camera || !texture) return;
      const w = Math.max(80, Math.round(host.clientWidth || 120));
      const h = Math.max(80, Math.round(host.clientHeight || 120));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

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
      drawPuzzleButton(surfaceCtx, w, h, elapsed, hoveredRef.current);
      surfaceCtx.restore();

      texture.needsUpdate = true;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(drawFrame);
    };

    import(/* @vite-ignore */ resolveThreeUrl())
      .then((THREE) => {
        if (disposed || !host) return;
        const w = Math.max(80, Math.round(host.clientWidth || 120));
        const h = Math.max(80, Math.round(host.clientHeight || 120));

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        host.appendChild(renderer.domElement);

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
        scene.add(mesh);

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
      if (renderer?.domElement?.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <span
      ref={hostRef}
      className="bbtn__three-character"
      aria-hidden="true"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    />
  );
}
