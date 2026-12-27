import React, { useEffect, useRef } from 'react';

const formatCurrency = (value) => new Intl.NumberFormat('vi-VN').format(value ?? 0);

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

function tracePoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

function buildSteppedHexPts(w, h, inset = 0) {
  const x0 = inset;
  const x1 = w - inset;
  const y0 = inset;
  const y1 = h - inset;
  const ym = h * 0.5;
  const tipL = Math.min(15, Math.round(h * 0.34));
  const tipR = Math.min(15, Math.round(h * 0.34));
  const step = Math.max(2, Math.round(h * 0.065));
  const bx1 = x0 + tipL + Math.round(w * 0.14);
  const bx2 = bx1 + 8;
  const bx3 = x1 - tipR - Math.round(w * 0.14) - 8;
  const bx4 = x1 - tipR - Math.round(w * 0.14);

  return [
    [x0, ym],
    [x0 + tipL, y0],
    [bx1, y0],
    [bx2, y0 + step],
    [bx3, y0 + step],
    [bx4, y0],
    [x1 - tipR, y0],
    [x1, ym],
    [x1 - tipR, y1],
    [bx4, y1],
    [bx3, y1 - step],
    [bx2, y1 - step],
    [bx1, y1],
    [x0 + tipL, y1]
  ];
}

function drawCyberCapsule(ctx, box, plusBox, time, hovered, phaseOffset) {
  const { x, y, w, h } = box;
  const outerPts = buildSteppedHexPts(w, h, 0);
  const innerPts = buildSteppedHexPts(w, h, 4);
  const tip = Math.min(15, Math.round(h * 0.34));

  ctx.save();
  ctx.translate(x, y);

  // Hào quang hologram xanh băng / cyan bên ngoài
  ctx.save();
  ctx.shadowColor = hovered ? 'rgba(116, 218, 255, 0.78)' : 'rgba(62, 168, 255, 0.52)';
  ctx.shadowBlur = hovered ? 14 : 9;
  tracePoly(ctx, outerPts);
  ctx.fillStyle = '#071436';
  ctx.fill();
  ctx.restore();

  // Gradient bên trong kiểu cyber xanh hoàng gia + tím-cobalt đậm
  tracePoly(ctx, outerPts);
  const bgGrad = ctx.createLinearGradient(0, 0, w, 0);
  bgGrad.addColorStop(0, hovered ? '#2d55bd' : '#203f96');
  bgGrad.addColorStop(0.24, '#0c2364');
  bgGrad.addColorStop(0.55, '#07143c');
  bgGrad.addColorStop(0.84, '#0e286e');
  bgGrad.addColorStop(1, hovered ? '#2753b8' : '#183888');
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Cắt vùng bên trong cho ánh sáng cyber, hào quang biểu tượng tím-xanh & đường quét scanline
  ctx.save();
  tracePoly(ctx, outerPts);
  ctx.clip();

  // Ánh sáng tỏa nhẹ phía sau biểu tượng bên trái
  const iconGlow = ctx.createRadialGradient(28, h * 0.5, 2, 28, h * 0.5, h * 0.95);
  iconGlow.addColorStop(0, 'rgba(130, 184, 255, 0.5)');
  iconGlow.addColorStop(0.55, 'rgba(98, 108, 255, 0.24)');
  iconGlow.addColorStop(1, 'rgba(20, 48, 128, 0)');
  ctx.fillStyle = iconGlow;
  ctx.fillRect(0, 0, h * 2.2, h);

  // Các đường quét công nghệ ngang tinh tế
  ctx.fillStyle = 'rgba(152, 218, 255, 0.05)';
  for (let sy = 2; sy < h; sy += 3) {
    ctx.fillRect(0, sy, w, 1);
  }

  // Các đường năng lượng hologram chéo nhẹ gần giữa/phải
  ctx.strokeStyle = 'rgba(112, 206, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w * 0.34, 4);
  ctx.lineTo(w * 0.38, h * 0.42);
  ctx.lineTo(w * 0.68, h * 0.42);
  ctx.moveTo(w * 0.44, h - 4);
  ctx.lineTo(w * 0.48, h * 0.62);
  ctx.lineTo(w * 0.72, h * 0.62);
  ctx.stroke();

  // Xung ánh sáng cyan bán trong suốt lướt qua bên trong khung viên thuốc
  const sweepRatio = ((time * 0.36 + phaseOffset) % 2.2) - 0.3;
  if (sweepRatio >= -0.2 && sweepRatio <= 1.2) {
    const sx = sweepRatio * w;
    const sweep = ctx.createLinearGradient(sx - 34, 0, sx + 34, h);
    sweep.addColorStop(0, 'rgba(120, 224, 255, 0)');
    sweep.addColorStop(0.5, 'rgba(182, 240, 255, 0.16)');
    sweep.addColorStop(1, 'rgba(120, 224, 255, 0)');
    ctx.fillStyle = sweep;
    ctx.fillRect(sx - 34, 0, 68, h);
  }
  ctx.restore();

  // Khung công nghệ cyan sáng bên trong
  tracePoly(ctx, innerPts);
  ctx.strokeStyle = 'rgba(108, 212, 255, 0.56)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Viền neon bạc-băng bên ngoài quanh hình lục giác bậc thang
  tracePoly(ctx, outerPts);
  const rimGrad = ctx.createLinearGradient(0, 0, w, h);
  rimGrad.addColorStop(0, '#ffffff');
  rimGrad.addColorStop(0.25, '#86d6ff');
  rimGrad.addColorStop(0.5, '#d6f0ff');
  rimGrad.addColorStop(0.75, '#72c2ff');
  rimGrad.addColorStop(1, '#ffffff');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 2.1;
  ctx.stroke();

  // Ngoặc mũi tên nhọn crôm-trắng sáng bên trái & phải (< và >)
  const leftBracket = [
    [-1.5, h * 0.5],
    [tip + 1, -1.5],
    [tip + 9, -1.5],
    [tip + 4.5, 3],
    [4.5, h * 0.5],
    [tip + 4.5, h - 3],
    [tip + 9, h + 1.5],
    [tip + 1, h + 1.5]
  ];
  tracePoly(ctx, leftBracket);
  const bracketGradL = ctx.createLinearGradient(0, 0, tip + 8, h);
  bracketGradL.addColorStop(0, '#ffffff');
  bracketGradL.addColorStop(0.5, '#9edcff');
  bracketGradL.addColorStop(1, '#ffffff');
  ctx.fillStyle = bracketGradL;
  ctx.fill();
  ctx.strokeStyle = '#071432';
  ctx.lineWidth = 1;
  ctx.stroke();

  const rightBracket = [
    [w + 1.5, h * 0.5],
    [w - tip - 1, -1.5],
    [w - tip - 9, -1.5],
    [w - tip - 4.5, 3],
    [w - 4.5, h * 0.5],
    [w - tip - 4.5, h - 3],
    [w - tip - 9, h + 1.5],
    [w - tip - 1, h + 1.5]
  ];
  tracePoly(ctx, rightBracket);
  ctx.fillStyle = bracketGradL;
  ctx.fill();
  ctx.strokeStyle = '#071432';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Viền bát giác trắng-bạc sắc nét quanh nút '+' xanh lá
  if (plusBox) {
    const px = plusBox.x - x;
    const py = plusBox.y - y;
    const pw = plusBox.w;
    const ph = plusBox.h;
    const pc = Math.min(6, Math.max(4, Math.round(pw * 0.2)));
    const plusRim = [
      [px + pc - 0.5, py - 1.8],
      [px + pw - pc + 0.5, py - 1.8],
      [px + pw + 1.8, py + pc - 0.5],
      [px + pw + 1.8, py + ph - pc + 0.5],
      [px + pw - pc + 0.5, py + ph + 1.8],
      [px + pc - 0.5, py + ph + 1.8],
      [px - 1.8, py + ph - pc + 0.5],
      [px - 1.8, py + pc - 0.5]
    ];
    tracePoly(ctx, plusRim);
    const plusRimGrad = ctx.createLinearGradient(px, py, px + pw, py + ph);
    plusRimGrad.addColorStop(0, '#ffffff');
    plusRimGrad.addColorStop(0.5, '#b6d4f2');
    plusRimGrad.addColorStop(1, '#ffffff');
    ctx.strokeStyle = plusRimGrad;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    tracePoly(ctx, [
      [px + pc - 1, py - 3],
      [px + pw - pc + 1, py - 3],
      [px + pw + 3, py + pc - 1],
      [px + pw + 3, py + ph - pc + 1],
      [px + pw - pc + 1, py + ph + 3],
      [px + pc - 1, py + ph + 3],
      [px - 3, py + ph - pc + 1],
      [px - 3, py + pc - 1]
    ]);
    ctx.strokeStyle = '#050d22';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  ctx.restore();
}

export default function CurrencyBar({
  wallet,
  className = '',
  inline = false,
  active = true
}) {
  const rootRef = useRef(null);
  const canvasRef = useRef(null);
  const webglHostRef = useRef(null);
  const goldRef = useRef(null);
  const gemRef = useRef(null);
  const goldPlusRef = useRef(null);
  const gemPlusRef = useRef(null);
  const hoverRef = useRef({ gold: false, gem: false });

  // Khung xanh cyber lục giác Canvas 2D + ngoặc nhọn crôm-trắng + viền nút '+'
  useEffect(() => {
    if (!active) return undefined;
    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;
    const pad = 10;

    const draw = (now) => {
      if (disposed) return;
      const rootRect = root.getBoundingClientRect();
      if (!rootRect.width || !rootRect.height) {
        if (!reduceMotion) rafId = requestAnimationFrame(draw);
        return;
      }

      const w = Math.round(rootRect.width) + pad * 2;
      const h = Math.round(rootRect.height) + pad * 2;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = reduceMotion ? 0.5 : now * 0.001;
      const measureRel = (el) => {
        if (!el) return null;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        return {
          x: Math.round(r.left - rootRect.left + pad),
          y: Math.round(r.top - rootRect.top + pad),
          w: Math.round(r.width),
          h: Math.round(r.height)
        };
      };

      const goldBox = measureRel(goldRef.current);
      const gemBox = measureRel(gemRef.current);
      const goldPlus = measureRel(goldPlusRef.current);
      const gemPlus = measureRel(gemPlusRef.current);

      if (goldBox) {
        drawCyberCapsule(ctx, goldBox, goldPlus, t, hoverRef.current.gold, 0);
      }
      if (gemBox) {
        drawCyberCapsule(ctx, gemBox, gemPlus, t, hoverRef.current.gem, 0.9);
      }

      if (!reduceMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        if (reduceMotion) draw(performance.now());
      })
      : null;
    observer?.observe(root);
    rafId = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [active]);

  // Hạt hologram xanh băng & chàm nhạt cùng luồng quét năng lượng bằng Three.js WebGL
  useEffect(() => {
    if (!active) return undefined;
    const root = rootRef.current;
    const host = webglHostRef.current;
    if (!root || !host) return undefined;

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
        if (cancelled || !root || !host) return;

        const rect = root.getBoundingClientRect();
        const width = Math.max(220, Math.round(rect.width || 440));
        const height = Math.max(40, Math.round(rect.height || 50));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 20);
        camera.position.set(0, 0, 4.8);

        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'currency-bar__webgl-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        // Các hạt hologram xanh băng, trắng & cobalt trôi theo phương ngang
        const count = 36;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * 4.8;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 0.75;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
          seeds[i * 3] = 0.22 + Math.random() * 0.42;
          seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
          seeds[i * 3 + 2] = i % 3;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.PointsMaterial({
          size: 0.08,
          vertexColors: true,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const points = new THREE.Points(geo, mat);
        scene.add(points);
        disposables.push(geo, mat);

        // Mặt phẳng ánh sáng hologram vát chéo thanh mảnh
        const sheenGeo = new THREE.PlaneGeometry(0.9, 1.4);
        const sheenMat = new THREE.MeshBasicMaterial({
          color: 0x6cd4ff,
          transparent: true,
          opacity: 0.14,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const sheen = new THREE.Mesh(sheenGeo, sheenMat);
        sheen.rotation.z = 0.35;
        scene.add(sheen);
        disposables.push(sheenGeo, sheenMat);

        const syncSize = () => {
          if (!root || !renderer) return;
          const r = root.getBoundingClientRect();
          const w = Math.max(220, Math.round(r.width));
          const h = Math.max(40, Math.round(r.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        };

        resizeObserver = typeof ResizeObserver === 'function'
          ? new ResizeObserver(syncSize)
          : null;
        resizeObserver?.observe(root);

        let lastTime = performance.now();
        const renderThree = (now) => {
          if (cancelled || !renderer) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          const t = reduceMotion ? 1.2 : now * 0.001;

          const posAttr = geo.getAttribute('position');
          const colAttr = geo.getAttribute('color');
          for (let i = 0; i < count; i += 1) {
            const speed = seeds[i * 3];
            const phase = seeds[i * 3 + 1];
            const tone = seeds[i * 3 + 2];
            if (!reduceMotion) {
              let nx = posAttr.getX(i) + dt * speed;
              if (nx > 2.4) nx = -2.4;
              posAttr.setX(i, nx);
            }
            const twinkle = 0.45 + 0.55 * Math.sin(t * 2.2 + phase);
            if (tone === 0) {
              colAttr.setXYZ(i, 0.9 * twinkle, 0.96 * twinkle, 1.0 * twinkle);
            } else if (tone === 1) {
              colAttr.setXYZ(i, 0.34 * twinkle, 0.82 * twinkle, 1.0 * twinkle);
            } else {
              colAttr.setXYZ(i, 0.52 * twinkle, 0.58 * twinkle, 1.0 * twinkle);
            }
          }
          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;

          sheen.position.x = Math.sin(t * 0.55) * 2.1;
          sheenMat.opacity = 0.09 + 0.07 * Math.sin(t * 1.9);

          renderer.render(scene, camera);
          if (!reduceMotion) {
            rafId = requestAnimationFrame(renderThree);
          }
        };

        renderThree(performance.now());
      } catch {
        // Dự phòng mượt mà về lớp Canvas 2D nếu không thể tạo ngữ cảnh WebGL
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

  const wrapperClass = [
    'currency-bar',
    inline ? 'currency-bar--inline' : 'currency-bar--floating',
    className
  ].filter(Boolean).join(' ');

  return (
    <div ref={rootRef} className={wrapperClass} aria-label="Số dư tài khoản">
      <div ref={webglHostRef} className="currency-bar__webgl" aria-hidden="true" />
      <canvas ref={canvasRef} className="currency-bar__canvas" aria-hidden="true" />

      <div
        ref={goldRef}
        className="currency-bar__item currency-bar__item--gold"
        onPointerEnter={() => { hoverRef.current.gold = true; }}
        onPointerLeave={() => { hoverRef.current.gold = false; }}
      >
        <img
          className="currency-bar__icon"
          src="/assets/images/currency/gold.webp"
          alt=""
          aria-hidden="true"
        />
        <span className="currency-bar__value" data-wallet-gold>
          {formatCurrency(wallet?.gold)}
        </span>
        <button
          ref={goldPlusRef}
          className="currency-bar__plus currency-bar__plus--gold"
          type="button"
          data-gem-exchange-open
          aria-label="Mở đổi gem sang vàng"
        >
          <svg className="currency-bar__plus-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6.8 2.2h2.4v4.6h4.6v2.4H9.2v4.6H6.8V9.2H2.2V6.8h4.6V2.2Z" fill="currentColor" />
          </svg>
        </button>
      </div>

      <div
        ref={gemRef}
        className="currency-bar__item currency-bar__item--gem"
        onPointerEnter={() => { hoverRef.current.gem = true; }}
        onPointerLeave={() => { hoverRef.current.gem = false; }}
      >
        <img
          className="currency-bar__icon"
          src="/assets/images/currency/gem.webp"
          alt=""
          aria-hidden="true"
        />
        <span className="currency-bar__value" data-wallet-gems>
          {formatCurrency(wallet?.gems)}
        </span>
        <button
          ref={gemPlusRef}
          className="currency-bar__plus currency-bar__plus--gem"
          type="button"
          data-gem-exchange-open
          aria-label="Mở cửa hàng hoặc đổi gem"
        >
          <svg className="currency-bar__plus-icon" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M6.8 2.2h2.4v4.6h4.6v2.4H9.2v4.6H6.8V9.2H2.2V6.8h4.6V2.2Z" fill="currentColor" />
          </svg>
        </button>
      </div>
    </div>
  );
}
