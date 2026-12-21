import React, { useEffect, useRef } from 'react';
import {
  drawMagicCircle,
  resolveThreeUrl,
  tracePoly
} from '../renderers/millenniumCanvas.js';

export function ArenaRoomStageCanvas({ active = true }) {
  const hostRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    const host = hostRef.current;
    if (!host) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cancelled = false;
    let rafId = 0;
    let renderer = null;
    let resizeObserver = null;
    const disposables = [];

    const mountThree = async () => {
      try {
        const THREE = await import(/* @vite-ignore */ resolveThreeUrl());
        if (cancelled || !hostRef.current) return;

        const rect = host.getBoundingClientRect();
        const w = Math.max(320, Math.round(rect.width || 800));
        const h = Math.max(240, Math.round(rect.height || 520));

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        renderer.domElement.className = 'arena-room__webgl-canvas';
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
        camera.position.z = 5;

        const count = 90;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 2);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * 9.5;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 5.6;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
          seeds[i * 2] = 0.06 + Math.random() * 0.14;
          seeds[i * 2 + 1] = Math.random() * Math.PI * 2;
          colors[i * 3] = 0.72;
          colors[i * 3 + 1] = 0.88;
          colors[i * 3 + 2] = 1.0;
        }
        const starGeo = new THREE.BufferGeometry();
        starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const starMat = new THREE.PointsMaterial({
          size: 0.055,
          transparent: true,
          opacity: 0.82,
          vertexColors: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        disposables.push(starGeo, starMat);
        scene.add(new THREE.Points(starGeo, starMat));

        const syncSize = () => {
          if (!hostRef.current || !renderer) return;
          const r = hostRef.current.getBoundingClientRect();
          const nw = Math.max(320, Math.round(r.width));
          const nh = Math.max(240, Math.round(r.height));
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
        };
        resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(syncSize) : null;
        resizeObserver?.observe(host);

        let lastTime = performance.now();
        const renderLoop = (now) => {
          if (cancelled || !renderer) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          const t = reduceMotion ? 1 : now * 0.001;
          const posAttr = starGeo.getAttribute('position');
          const colAttr = starGeo.getAttribute('color');

          for (let i = 0; i < count; i += 1) {
            if (!reduceMotion) {
              let ny = posAttr.getY(i) + dt * seeds[i * 2];
              if (ny > 2.8) ny = -2.8;
              posAttr.setY(i, ny);
            }
            const twinkle = 0.35 + 0.65 * Math.sin(t * 2.2 + seeds[i * 2 + 1]);
            colAttr.setXYZ(i, 0.58 * twinkle, 0.85 * twinkle, 1.0 * twinkle);
          }
          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;
          renderer.render(scene, camera);

          if (!reduceMotion) {
            rafId = requestAnimationFrame(renderLoop);
          }
        };

        renderLoop(performance.now());
      } catch {
        // Âm thầm dùng nền gradient vũ trụ CSS dự phòng nếu không có WebGL
      }
    };

    mountThree();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      for (const item of disposables) {
        item.dispose?.();
      }
      if (renderer) {
        renderer.dispose();
        renderer.domElement?.remove();
      }
    };
  }, [active]);

  return <div ref={hostRef} className="arena-room__webgl" aria-hidden="true" />;
}

export function ArenaRoomPanelCanvas({ variant, active = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let disposed = false;

    const draw = (now) => {
      if (disposed) return;
      const bounds = host.getBoundingClientRect();
      const w = Math.max(80, Math.round(bounds.width || 300));
      const h = Math.max(56, Math.round(bounds.height || 140));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = reduceMotion ? 1.2 : now * 0.001;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);

      if (variant === 'top-slot') {
        // Bệ hình thang xanh ngọc-lam đậm ánh kim phía trên (Ảnh 2 & 3)
        const insetTop = Math.min(18, w * 0.04);
        const insetBot = Math.min(46, w * 0.11);
        const headerH = Math.min(36, Math.max(28, h * 0.22));
        const bodyPts = [
          [insetTop, 2],
          [w - insetTop, 2],
          [w - insetBot, h - 4],
          [insetBot, h - 4]
        ];

        ctx.save();
        tracePoly(ctx, bodyPts);
        const fillGrad = ctx.createLinearGradient(0, 0, 0, h);
        fillGrad.addColorStop(0, '#0f3347');
        fillGrad.addColorStop(0.55, '#0b2538');
        fillGrad.addColorStop(1, '#071828');
        ctx.fillStyle = fillGrad;
        ctx.fill();

        ctx.strokeStyle = `rgba(116, 224, 240, ${0.58 + pulse * 0.2})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Dải thanh tiêu đề kim loại phía trên
        const barPts = [
          [4, 2],
          [w - 4, 2],
          [w - insetTop * 0.85, headerH],
          [insetTop * 0.85, headerH]
        ];
        tracePoly(ctx, barPts);
        const barGrad = ctx.createLinearGradient(0, 2, 0, headerH);
        barGrad.addColorStop(0, '#1b4a62');
        barGrad.addColorStop(1, '#0c293a');
        ctx.fillStyle = barGrad;
        ctx.fill();
        ctx.strokeStyle = 'rgba(170, 236, 248, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      } else if (variant === 'left-wing' || variant === 'right-wing') {
        const isLeft = variant === 'left-wing';
        const skew = Math.min(36, w * 0.085);
        const pts = isLeft
          ? [
              [0, 6],
              [w - skew, 6],
              [w - 4, h - 6],
              [0, h - 6]
            ]
          : [
              [skew, 6],
              [w, 6],
              [w, h - 6],
              [4, h - 6]
            ];

        ctx.save();
        tracePoly(ctx, pts);
        const grad = ctx.createLinearGradient(isLeft ? 0 : w, 0, isLeft ? w : 0, h);
        if (isLeft) {
          grad.addColorStop(0, '#0a1f44');
          grad.addColorStop(0.65, '#133568');
          grad.addColorStop(1, '#1d518f');
        } else {
          grad.addColorStop(0, '#360919');
          grad.addColorStop(0.65, '#591227');
          grad.addColorStop(1, '#7f1b36');
        }
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.strokeStyle = isLeft
          ? `rgba(120, 214, 255, ${0.66 + pulse * 0.2})`
          : `rgba(255, 118, 146, ${0.66 + pulse * 0.2})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Đường vát sáng kim loại dọc theo mép trên
        ctx.beginPath();
        if (isLeft) {
          ctx.moveTo(0, 12);
          ctx.lineTo(w - skew - 4, 12);
        } else {
          ctx.moveTo(skew + 4, 12);
          ctx.lineTo(w, 12);
        }
        ctx.strokeStyle = isLeft ? 'rgba(195, 240, 255, 0.35)' : 'rgba(255, 195, 210, 0.32)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      } else if (variant === 'vs-emblem') {
        const cx = w * 0.5;
        const cy = h * 0.5;
        const r = Math.min(w, h) * 0.44;
        ctx.save();
        const halo = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.15);
        halo.addColorStop(0, `rgba(255, 206, 98, ${0.52 + pulse * 0.2})`);
        halo.addColorStop(0.55, 'rgba(232, 122, 34, 0.22)');
        halo.addColorStop(1, 'rgba(232, 122, 34, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h);

        drawMagicCircle(ctx, cx, cy, r * 0.84, t * 0.4, 0.45 + pulse * 0.15, '#ffd778');

        ctx.font = `italic 900 ${Math.round(r * 0.92)}px "Cinzel", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const txtGrad = ctx.createLinearGradient(0, cy - r * 0.45, 0, cy + r * 0.45);
        txtGrad.addColorStop(0, '#fff9d6');
        txtGrad.addColorStop(0.48, '#ffd257');
        txtGrad.addColorStop(1, '#c95c16');
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = '#290d03';
        ctx.strokeText('VS', cx, cy + 1);
        ctx.fillStyle = txtGrad;
        ctx.fillText('VS', cx, cy + 1);
        ctx.restore();
      }

      if (!reduceMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => draw(performance.now()))
      : null;
    observer?.observe(host);
    rafId = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [variant, active]);

  return <canvas ref={canvasRef} className="arena-room__panel-canvas" aria-hidden="true" />;
}
