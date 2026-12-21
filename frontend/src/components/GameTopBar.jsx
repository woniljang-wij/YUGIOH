import React, { useEffect, useRef } from 'react';
import CurrencyBar from './CurrencyBar.jsx';

function resolveThreeUrl() {
  if (typeof document === 'undefined') return '/assets/vendor/three/three.module.min.js';
  const importMap = document.querySelector('script[type="importmap"]');
  try {
    const parsed = JSON.parse(importMap?.textContent || '{}');
    if (parsed?.imports?.three) return parsed.imports.three;
  } catch {
    // Dự phòng về đường dẫn vendor đóng gói sẵn
  }
  return '/assets/vendor/three/three.module.min.js';
}

export default function GameTopBar({
  title,
  titleId,
  onBack,
  backProps = {},
  backClassName = '',
  backAriaLabel = 'Quay lại',
  showBack = true,
  wallet,
  walletStatus = null,
  rightContent = null,
  className = '',
  active = true
}) {
  const barRef = useRef(null);
  const backRef = useRef(null);
  const canvasRef = useRef(null);
  const webglHostRef = useRef(null);
  const hoverBackRef = useRef(false);
  const showBackRef = useRef(showBack);

  useEffect(() => {
    showBackRef.current = showBack;
  }, [showBack]);

  // Khung nền xanh navy tối chải kim loại trên Canvas 2D, đường nối cyan vát chéo & viền phản quang động
  useEffect(() => {
    if (!active) return undefined;
    const bar = barRef.current;
    const canvas = canvasRef.current;
    if (!bar || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;

    const draw = (now) => {
      if (disposed) return;
      const rect = bar.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
      const h = Math.max(48, Math.round(rect.height || 64));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = reduceMotion ? 1.5 : now * 0.001;

      // Khung kim loại chải xước màu chàm-xám tối (khớp ảnh tham chiếu 2)
      const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, 'rgba(38, 48, 76, 0.96)');
      bgGrad.addColorStop(0.45, 'rgba(20, 29, 52, 0.97)');
      bgGrad.addColorStop(0.92, 'rgba(11, 18, 36, 0.98)');
      bgGrad.addColorStop(1, 'rgba(7, 12, 26, 0.99)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Các vân sọc công nghệ chéo nhẹ
      ctx.save();
      ctx.strokeStyle = 'rgba(130, 178, 255, 0.05)';
      ctx.lineWidth = 1;
      for (let x = -h; x < w + h; x += 28) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + h * 0.6, 0);
        ctx.stroke();
      }
      ctx.restore();

      // Đường viền sáng mảnh phía trên
      const topLine = ctx.createLinearGradient(0, 0, w, 0);
      topLine.addColorStop(0, 'rgba(145, 224, 255, 0.45)');
      topLine.addColorStop(0.5, 'rgba(182, 212, 255, 0.2)');
      topLine.addColorStop(1, 'rgba(145, 224, 255, 0.3)');
      ctx.fillStyle = topLine;
      ctx.fillRect(0, 0, w, 1);

      // Thanh ngăn giáp bạc kim loại bậc thang & 3 khe thoát khí tối lõm khớp Ảnh 1
      const backRect = showBackRef.current && backRef.current
        ? backRef.current.getBoundingClientRect()
        : null;
      const wedgeRight = backRect && backRect.width > 0 ? Math.round(backRect.right - rect.left) : 0;
      if (wedgeRight > 0) {
        const hoverBoost = hoverBackRef.current ? 1 : 0;
        const innerPts = [
          [wedgeRight - 34, -1],
          [wedgeRight - 23, Math.round(h * 0.36)],
          [wedgeRight - 14, Math.round(h * 0.44)],
          [wedgeRight - 2, h + 1]
        ];
        const outerPts = [
          [wedgeRight - 24, -1],
          [wedgeRight - 15, Math.round(h * 0.31)],
          [wedgeRight - 6, Math.round(h * 0.39)],
          [wedgeRight + 6, h + 1]
        ];

        // Thanh gờ khung bạc kim loại 3D dọc đường nối khấc (vát nhiều mặt sắc nét, không nhòe mờ)
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(innerPts[0][0] - 3, innerPts[0][1]);
        for (let i = 1; i < innerPts.length; i += 1) {
          ctx.lineTo(innerPts[i][0] - 3, innerPts[i][1]);
        }
        for (let i = outerPts.length - 1; i >= 0; i -= 1) {
          ctx.lineTo(outerPts[i][0], outerPts[i][1]);
        }
        ctx.closePath();

        const metalGrad = ctx.createLinearGradient(wedgeRight - 30, 0, wedgeRight + 8, h);
        metalGrad.addColorStop(0, hoverBoost ? '#ffffff' : '#edf4ff');
        metalGrad.addColorStop(0.42, '#9eb3d4');
        metalGrad.addColorStop(0.72, '#d9e5f7');
        metalGrad.addColorStop(1, '#64799e');
        ctx.fillStyle = metalGrad;
        ctx.fill();

        // Lớp bóng tối sát ngay bên ngoài thanh gờ kim loại (sắc nét, không mờ)
        ctx.beginPath();
        ctx.moveTo(outerPts[0][0] + 2, outerPts[0][1]);
        for (let i = 1; i < outerPts.length; i += 1) {
          ctx.lineTo(outerPts[i][0] + 2, outerPts[i][1]);
        }
        ctx.strokeStyle = 'rgba(4, 8, 18, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.stroke();

        // Viền vát trắng sắc nét bên trong & đường viền nối tối màu
        ctx.beginPath();
        ctx.moveTo(innerPts[0][0] + 0.5, innerPts[0][1]);
        for (let i = 1; i < innerPts.length; i += 1) {
          ctx.lineTo(innerPts[i][0] + 0.5, innerPts[i][1]);
        }
        ctx.strokeStyle = hoverBoost ? '#ffffff' : '#f4f9ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(outerPts[0][0], outerPts[0][1]);
        for (let i = 1; i < outerPts.length; i += 1) {
          ctx.lineTo(outerPts[i][0], outerPts[i][1]);
        }
        ctx.strokeStyle = '#0b1222';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 3 khe giáp tối vát chéo sắc nét ở vai trên bên phải
        const ventBaseX = wedgeRight - 15;
        const ventY = 5;
        const ventH = Math.max(9, Math.round(h * 0.16));
        for (let v = 0; v < 3; v += 1) {
          const vx = ventBaseX + v * 9;
          ctx.beginPath();
          ctx.moveTo(vx, ventY);
          ctx.lineTo(vx + 5, ventY);
          ctx.lineTo(vx + 8, ventY + ventH);
          ctx.lineTo(vx + 3, ventY + ventH);
          ctx.closePath();
          ctx.fillStyle = '#060a14';
          ctx.fill();
          ctx.strokeStyle = 'rgba(155, 180, 218, 0.65)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Thanh viền đáy thép bạc kim loại + tia phản quang lướt ngang
      const railY = h - 3;
      const railGrad = ctx.createLinearGradient(0, railY, w, railY);
      railGrad.addColorStop(0, '#5a94c9');
      railGrad.addColorStop(0.2, '#99b4d8');
      railGrad.addColorStop(0.5, '#59749e');
      railGrad.addColorStop(0.82, '#8fb2dc');
      railGrad.addColorStop(1, '#58749c');
      ctx.fillStyle = railGrad;
      ctx.fillRect(0, railY, w, 3);

      const glintCenter = (((t * 0.22) % 1.35) - 0.15) * w;
      const glint = ctx.createLinearGradient(glintCenter - 110, railY, glintCenter + 110, railY);
      glint.addColorStop(0, 'rgba(255, 255, 255, 0)');
      glint.addColorStop(0.5, 'rgba(196, 244, 255, 0.92)');
      glint.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = glint;
      ctx.fillRect(Math.max(0, glintCenter - 110), railY, 220, 3);

      if (!reduceMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        if (reduceMotion) draw(performance.now());
      })
      : null;
    observer?.observe(bar);

    rafId = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [active, showBack]);

  // Hạt năng lượng cyber trôi nổi & vệt lăng kính nhẹ bằng Three.js WebGL trên thanh trên cùng
  useEffect(() => {
    if (!active) return undefined;
    const host = webglHostRef.current;
    const bar = barRef.current;
    if (!host || !bar) return undefined;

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
        if (cancelled || !host || !bar) return;

        const rect = bar.getBoundingClientRect();
        const width = Math.max(320, Math.round(rect.width || 1280));
        const height = Math.max(48, Math.round(rect.height || 64));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 30);
        camera.position.set(0, 0, 5.5);

        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'game-topbar__webgl-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        // Các hạt năng lượng cyber 3D trôi nổi
        const count = 42;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 2);
        const spanX = 14;
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * spanX;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 1.65;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 1.8;
          seeds[i * 2] = 0.28 + Math.random() * 0.55;
          seeds[i * 2 + 1] = Math.random() * Math.PI * 2;
        }
        const pointsGeo = new THREE.BufferGeometry();
        pointsGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        pointsGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const pointsMat = new THREE.PointsMaterial({
          size: 0.11,
          vertexColors: true,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const points = new THREE.Points(pointsGeo, pointsMat);
        scene.add(points);
        disposables.push(pointsGeo, pointsMat);

        // Dải ruy-băng phản quang 3D mảnh chuyển động ở phía cực trái/giữa-trái
        const ribbonGeo = new THREE.PlaneGeometry(1.9, 0.08);
        const ribbonMat = new THREE.MeshBasicMaterial({
          color: 0x52d4ff,
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const ribbon = new THREE.Mesh(ribbonGeo, ribbonMat);
        ribbon.rotation.z = 0.24;
        scene.add(ribbon);
        disposables.push(ribbonGeo, ribbonMat);

        const syncSize = () => {
          if (!bar || !renderer) return;
          const r = bar.getBoundingClientRect();
          const w = Math.max(320, Math.round(r.width));
          const h = Math.max(48, Math.round(r.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        };

        resizeObserver = typeof ResizeObserver === 'function'
          ? new ResizeObserver(syncSize)
          : null;
        resizeObserver?.observe(bar);

        let lastTime = performance.now();
        const renderThree = (now) => {
          if (cancelled || !renderer) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          const t = reduceMotion ? 1.2 : now * 0.001;

          const posAttr = pointsGeo.getAttribute('position');
          const colAttr = pointsGeo.getAttribute('color');
          for (let i = 0; i < count; i += 1) {
            const speed = seeds[i * 2];
            const phase = seeds[i * 2 + 1];
            if (!reduceMotion) {
              let nx = posAttr.getX(i) + dt * speed;
              if (nx > spanX * 0.5) nx = -spanX * 0.5;
              posAttr.setX(i, nx);
              posAttr.setY(i, posAttr.getY(i) + Math.sin(t * 1.4 + phase) * dt * 0.12);
            }
            const twinkle = 0.5 + 0.5 * Math.sin(t * 2.2 + phase);
            if (i % 4 === 0) {
              colAttr.setXYZ(i, 0.98 * twinkle, 0.84 * twinkle, 0.36 * twinkle);
            } else {
              colAttr.setXYZ(i, 0.34 * twinkle, 0.84 * twinkle, 1.0 * twinkle);
            }
          }
          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;

          ribbon.position.x = Math.sin(t * 0.35) * 4.2;
          ribbonMat.opacity = 0.14 + 0.1 * Math.sin(t * 1.6);

          renderer.render(scene, camera);
          if (!reduceMotion) {
            rafId = requestAnimationFrame(renderThree);
          }
        };

        renderThree(performance.now());
      } catch {
        // Dự phòng mượt mà về lớp Canvas 2D nếu không khả dụng WebGL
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
        renderer.forceContextLoss?.();
        renderer.dispose();
        renderer.domElement?.remove();
      }
    };
  }, [active]);

  const resolvedBackClass = ['game-topbar__back', backClassName].filter(Boolean).join(' ');

  return (
    <header
      ref={barRef}
      className={`game-topbar${className ? ` ${className}` : ''}`}
    >
      <div ref={webglHostRef} className="game-topbar__webgl" aria-hidden="true" />
      <canvas ref={canvasRef} className="game-topbar__canvas" aria-hidden="true" />

      <div className="game-topbar__inner">
        <div className="game-topbar__left">
          {showBack && (
            <button
              ref={backRef}
              type="button"
              className={resolvedBackClass}
              onClick={onBack}
              aria-label={backAriaLabel}
              onPointerEnter={() => { hoverBackRef.current = true; }}
              onPointerLeave={() => { hoverBackRef.current = false; }}
              {...backProps}
            >
              <svg
                className="game-topbar__back-arrow"
                viewBox="0 0 46 32"
                shapeRendering="geometricPrecision"
                aria-hidden="true"
              >
                <path
                  d="M21 3 4 16l17 13v-7.5h14.5L41.5 10.5H21V3Z"
                  fill="#9dff1e"
                  stroke="#f1ffb5"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M20.2 5.2 6.6 15.6H21v-3.8h17.8l.9-1.3H20.2V5.2Z"
                  fill="#dcff85"
                  opacity="0.45"
                />
              </svg>
            </button>
          )}
          <h1 id={titleId} className="game-topbar__title">{title}</h1>
        </div>

        <div className="game-topbar__right">
          {rightContent || (walletStatus ? (
            <span className="game-topbar__wallet-status" role="status">{walletStatus}</span>
          ) : (
            <CurrencyBar wallet={wallet} inline active={active} />
          ))}
        </div>
      </div>
    </header>
  );
}
