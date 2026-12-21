import React, { useEffect, useRef } from 'react';
import { resolveThreeUrl } from '../renderers/millenniumCanvas.js';

function drawTurnTimerClock(ctx, size, remainingMs, limitSeconds, time) {
  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.42;
  const ringWidth = Math.max(4.5, size * 0.085);
  const totalMs = Math.max(1000, limitSeconds * 1000);
  const ratio = Math.max(0, Math.min(1, remainingMs / totalMs));
  const secondsLeft = Math.max(0, Math.ceil(remainingMs / 1000));

  ctx.clearRect(0, 0, size, size);

  // Nền tròn tối bán trong suốt
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 14, 28, 0.84)';
  ctx.fill();
  ctx.restore();

  // Đường ray vòng nền mờ
  ctx.beginPath();
  ctx.arc(cx, cy, outerR - ringWidth * 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(20, 32, 56, 0.92)';
  ctx.lineWidth = ringWidth;
  ctx.stroke();

  // Viền tối mảnh phía ngoài
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(180, 210, 255, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Cung đếm ngược đang chạy (xanh lá -> vàng -> đỏ)
  if (ratio > 0) {
    let color = '#63ff38';
    let glow = 'rgba(99, 255, 56, 0.75)';
    if (secondsLeft <= 10) {
      const flash = 0.7 + 0.3 * Math.sin(time * 9);
      color = `rgba(255, 66, 66, ${flash})`;
      glow = 'rgba(255, 52, 52, 0.88)';
    } else if (secondsLeft <= 25) {
      color = '#ffd43b';
      glow = 'rgba(255, 212, 59, 0.75)';
    }

    const startAngle = -Math.PI / 2;
    const endAngle = startAngle + Math.PI * 2 * ratio;

    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - ringWidth * 0.5, startAngle, endAngle, false);
    ctx.strokeStyle = color;
    ctx.lineWidth = ringWidth;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // Chữ số giây còn lại ở chính giữa
  ctx.save();
  ctx.font = `800 ${Math.round(size * 0.35)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = '#070b18';
  ctx.strokeText(String(secondsLeft), cx, cy + 1);
  ctx.fillStyle = secondsLeft <= 10 ? '#ffdede' : '#ffffff';
  ctx.fillText(String(secondsLeft), cx, cy + 1);
  ctx.restore();
}

export default function PvpTurnTimerCanvas({ turnTimer, side = 'me' }) {
  const hostRef = useRef(null);
  const timerRef = useRef(turnTimer);
  timerRef.current = turnTimer;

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
    let fallbackIntervalId = 0;
    let worker = null;
    let workerUrl = null;

    const surfaceCanvas = document.createElement('canvas');
    const surfaceCtx = surfaceCanvas.getContext('2d');
    const startTime = performance.now();

    const drawFrame = (now) => {
      if (disposed || !renderer || !scene || !camera || !texture) return;
      const size = Math.max(52, Math.round(host.clientWidth || 68));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (surfaceCanvas.width !== Math.round(size * dpr) || surfaceCanvas.height !== Math.round(size * dpr)) {
        surfaceCanvas.width = Math.round(size * dpr);
        surfaceCanvas.height = Math.round(size * dpr);
        renderer.setPixelRatio(dpr);
        renderer.setSize(size, size, false);
        camera.left = -size / 2;
        camera.right = size / 2;
        camera.top = size / 2;
        camera.bottom = -size / 2;
        camera.updateProjectionMatrix();
        mesh.scale.set(size, size, 1);
      }

      const activeTimer = timerRef.current;
      const limitSeconds = activeTimer?.limit_seconds || 90;
      const serverNow = Date.now() + (activeTimer?.client_offset_ms || 0);
      const remainingMs = activeTimer?.deadline_epoch_ms
        ? Math.max(0, activeTimer.deadline_epoch_ms - serverNow)
        : 0;

      surfaceCtx.save();
      surfaceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawTurnTimerClock(surfaceCtx, size, remainingMs, limitSeconds, (now - startTime) * 0.001);
      surfaceCtx.restore();

      texture.needsUpdate = true;
      renderer.render(scene, camera);
    };

    const tickRaf = (now) => {
      if (disposed) return;
      drawFrame(now);
      rafId = requestAnimationFrame(tickRaf);
    };

    const handleVisibilityOrFocus = () => {
      if (!disposed) drawFrame(performance.now());
    };

    import(/* @vite-ignore */ resolveThreeUrl())
      .then((THREE) => {
        if (disposed || !host) return;
        const size = Math.max(52, Math.round(host.clientWidth || 68));

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setClearColor(0x000000, 0);
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        renderer.domElement.style.display = 'block';
        host.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        camera = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0.1, 10);
        camera.position.z = 2;

        texture = new THREE.CanvasTexture(surfaceCanvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;

        const geometry = new THREE.PlaneGeometry(1, 1);
        const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
        mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        rafId = requestAnimationFrame(tickRaf);

        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => {
            if (!disposed) drawFrame(performance.now());
          });
          observer.observe(host);
        }

        // Tiếp tục vẽ & cập nhật đồng hồ ngay cả khi tab/cửa sổ bị thu nhỏ hoặc mất tiêu điểm
        try {
          const blob = new Blob(
            ['setInterval(() => postMessage(1), 250);'],
            { type: 'application/javascript' }
          );
          workerUrl = URL.createObjectURL(blob);
          worker = new Worker(workerUrl);
          worker.onmessage = () => {
            if (!disposed) drawFrame(performance.now());
          };
        } catch {
          fallbackIntervalId = window.setInterval(() => {
            if (!disposed) drawFrame(performance.now());
          }, 250);
        }

        document.addEventListener('visibilitychange', handleVisibilityOrFocus);
        window.addEventListener('focus', handleVisibilityOrFocus);
      })
      .catch(() => {});

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (fallbackIntervalId) window.clearInterval(fallbackIntervalId);
      if (worker) worker.terminate();
      if (workerUrl) URL.revokeObjectURL(workerUrl);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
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
    <div
      ref={hostRef}
      className={`pvp-turn-timer pvp-turn-timer--${side}`}
      aria-label="Thời gian còn lại của lượt"
    />
  );
}
