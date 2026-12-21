import React, { useEffect, useRef } from 'react';
import {
  buildChamferRectPts,
  drawCanonicalMillenniumEye,
  drawMagicCircle,
  resolveThreeUrl,
  tracePoly
} from '../renderers/millenniumCanvas.js';

function drawDiamondCrest(ctx, cx, cy, rx, ry, pulse) {
  const outer = [
    [cx, cy - ry],
    [cx + rx, cy],
    [cx, cy + ry],
    [cx - rx, cy]
  ];
  const inner = [
    [cx, cy - ry * 0.78],
    [cx + rx * 0.78, cy],
    [cx, cy + ry * 0.78],
    [cx - rx * 0.78, cy]
  ];

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 8;
  tracePoly(ctx, outer);
  const g = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  g.addColorStop(0, '#fff2b0');
  g.addColorStop(0.5, '#d69728');
  g.addColorStop(1, '#ffe48a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  tracePoly(ctx, inner);
  ctx.fillStyle = '#141744';
  ctx.fill();
  ctx.strokeStyle = '#ffd974';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  drawCanonicalMillenniumEye(ctx, cx, cy - ry * 0.02, Math.min(rx, ry) * 0.44, {
    alpha: 1,
    glowIntensity: 0.45 + pulse * 0.45,
    withTriangle: true,
    strokeColor: '#ffe078'
  });
}

function drawChamferPlate(ctx, box, cut, variant, hovered, focused) {
  if (!box || box.w <= 0 || box.h <= 0) return;
  const outer = buildChamferRectPts(box.x, box.y, box.w, box.h, cut);
  const inner = buildChamferRectPts(box.x + 2, box.y + 2, box.w - 4, box.h - 4, Math.max(4, cut - 2));

  ctx.save();
  ctx.shadowColor = focused
    ? 'rgba(92, 214, 255, 0.55)'
    : hovered
      ? variant === 'gold'
        ? 'rgba(255, 206, 78, 0.55)'
        : 'rgba(255, 92, 76, 0.5)'
      : 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = focused || hovered ? 14 : 7;
  tracePoly(ctx, outer);
  if (variant === 'input') {
    const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
    g.addColorStop(0, focused ? '#90e8ff' : '#e6b84c');
    g.addColorStop(0.5, focused ? '#48a4ff' : '#855814');
    g.addColorStop(1, focused ? '#92ebff' : '#f2ca68');
    ctx.fillStyle = g;
  } else {
    const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
    g.addColorStop(0, hovered ? '#fff6c6' : '#ffe392');
    g.addColorStop(0.5, '#b87c1e');
    g.addColorStop(1, hovered ? '#fff4c0' : '#f0c050');
    ctx.fillStyle = g;
  }
  ctx.fill();
  ctx.restore();

  tracePoly(ctx, inner);
  const bg = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  if (variant === 'danger') {
    bg.addColorStop(0, hovered ? '#e4423b' : '#be2527');
    bg.addColorStop(1, '#580a12');
  } else if (variant === 'gold') {
    bg.addColorStop(0, hovered ? '#ffe87c' : '#f3cb52');
    bg.addColorStop(0.6, '#d48d1d');
    bg.addColorStop(1, '#a4610c');
  } else {
    bg.addColorStop(0, '#071130');
    bg.addColorStop(1, '#0b1b44');
  }
  ctx.fillStyle = bg;
  ctx.fill();

  tracePoly(ctx, inner);
  ctx.strokeStyle = variant === 'gold'
    ? 'rgba(255, 246, 200, 0.72)'
    : focused
      ? 'rgba(130, 232, 255, 0.85)'
      : 'rgba(84, 174, 255, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

export default function RenameModalCanvas({ panelRef, active }) {
  const bgCanvasRef = useRef(null);
  const fgCanvasRef = useRef(null);
  const webglHostRef = useRef(null);
  const hoverKeyRef = useRef('');
  const focusInputRef = useRef(false);

  useEffect(() => {
    const panel = panelRef?.current;
    if (!panel || !active) return undefined;

    const cleanups = [];
    const bindHover = (selector, key) => {
      const el = panel.querySelector(selector);
      if (!el) return;
      const onEnter = () => { hoverKeyRef.current = key; };
      const onLeave = () => { if (hoverKeyRef.current === key) hoverKeyRef.current = ''; };
      el.addEventListener('pointerenter', onEnter);
      el.addEventListener('pointerleave', onLeave);
      cleanups.push(() => {
        el.removeEventListener('pointerenter', onEnter);
        el.removeEventListener('pointerleave', onLeave);
      });
    };

    bindHover('.rename-modal__close', 'close');
    bindHover('.rename-modal__cancel', 'cancel');
    bindHover('.rename-modal__confirm', 'confirm');

    const inputEl = panel.querySelector('#renamePlayerNameInput');
    if (inputEl) {
      const onFocus = () => { focusInputRef.current = true; };
      const onBlur = () => { focusInputRef.current = false; };
      inputEl.addEventListener('focus', onFocus);
      inputEl.addEventListener('blur', onBlur);
      cleanups.push(() => {
        inputEl.removeEventListener('focus', onFocus);
        inputEl.removeEventListener('blur', onBlur);
      });
    }

    return () => cleanups.forEach((fn) => fn());
  }, [panelRef, active]);

  useEffect(() => {
    if (!active) return undefined;
    const panel = panelRef?.current;
    const bgCanvas = bgCanvasRef.current;
    const fgCanvas = fgCanvasRef.current;
    if (!panel || !bgCanvas || !fgCanvas) return undefined;
    const bgCtx = bgCanvas.getContext('2d');
    const fgCtx = fgCanvas.getContext('2d');
    if (!bgCtx || !fgCtx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;

    const relBox = (el, panelRect) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return {
        x: r.left - panelRect.left,
        y: r.top - panelRect.top,
        w: r.width,
        h: r.height
      };
    };

    const draw = (now) => {
      if (disposed) return;
      const panelRect = panel.getBoundingClientRect();
      const w = Math.max(280, Math.round(panelRect.width || 600));
      const h = Math.max(280, Math.round(panelRect.height || 440));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);

      if (bgCanvas.width !== pw || bgCanvas.height !== ph) {
        bgCanvas.width = pw;
        bgCanvas.height = ph;
        fgCanvas.width = pw;
        fgCanvas.height = ph;
      }

      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, w, h);
      fgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fgCtx.clearRect(0, 0, w, h);

      const t = reduceMotion ? 1.4 : now * 0.001;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.0);
      const hoverKey = hoverKeyRef.current;

      const outerPts = buildChamferRectPts(2, 2, w - 4, h - 4, 16);
      const innerPts = buildChamferRectPts(7, 7, w - 14, h - 14, 13);

      tracePoly(bgCtx, outerPts);
      const panelGrad = bgCtx.createLinearGradient(0, 0, w, h);
      panelGrad.addColorStop(0, '#0a1c4d');
      panelGrad.addColorStop(0.5, '#071232');
      panelGrad.addColorStop(1, '#040a1f');
      bgCtx.fillStyle = panelGrad;
      bgCtx.fill();

      bgCtx.save();
      tracePoly(bgCtx, innerPts);
      bgCtx.clip();

      const glow = bgCtx.createRadialGradient(w * 0.5, h * 0.25, 10, w * 0.5, h * 0.38, w * 0.65);
      glow.addColorStop(0, 'rgba(34, 118, 255, 0.3)');
      glow.addColorStop(1, 'rgba(4, 10, 32, 0)');
      bgCtx.fillStyle = glow;
      bgCtx.fillRect(0, 0, w, h);

      const wmX = w * 0.72;
      const wmY = h * 0.36;
      const wmR = Math.min(w * 0.2, 110);
      drawMagicCircle(bgCtx, wmX, wmY, wmR, t * 0.08, 0.14 + pulse * 0.04, '#5ea8ff');
      drawCanonicalMillenniumEye(bgCtx, wmX, wmY - wmR * 0.06, wmR * 0.38, {
        alpha: 0.14 + pulse * 0.04,
        glowIntensity: 0,
        withTriangle: true,
        strokeColor: '#7ebdff',
        fillPupil: false
      });

      bgCtx.fillStyle = 'rgba(110, 178, 255, 0.025)';
      for (let y = 10; y < h; y += 4) {
        bgCtx.fillRect(0, y, w, 1);
      }
      bgCtx.restore();

      const headerBox = relBox(panel.querySelector('.rename-modal__header'), panelRect);
      const crestBox = relBox(panel.querySelector('.rename-modal__crest-slot'), panelRect);
      const eyebrowBox = relBox(panel.querySelector('.rename-modal__eyebrow'), panelRect);
      const closeBox = relBox(panel.querySelector('.rename-modal__close'), panelRect);
      const inputBox = relBox(panel.querySelector('#renamePlayerNameInput'), panelRect);
      const cancelBox = relBox(panel.querySelector('.rename-modal__cancel'), panelRect);
      const confirmBox = relBox(panel.querySelector('.rename-modal__confirm'), panelRect);

      if (headerBox) {
        const divY = headerBox.y + headerBox.h;
        const dg = bgCtx.createLinearGradient(headerBox.x, divY, headerBox.x + headerBox.w, divY);
        dg.addColorStop(0, '#ffd974');
        dg.addColorStop(0.35, '#58b4ff');
        dg.addColorStop(1, 'rgba(72, 152, 255, 0)');
        bgCtx.strokeStyle = dg;
        bgCtx.lineWidth = 1.5;
        bgCtx.beginPath();
        bgCtx.moveTo(headerBox.x, divY);
        bgCtx.lineTo(headerBox.x + headerBox.w, divY);
        bgCtx.stroke();
      }

      if (eyebrowBox) {
        const sl = Math.min(9, eyebrowBox.h * 0.45);
        tracePoly(bgCtx, [
          [eyebrowBox.x + sl, eyebrowBox.y],
          [eyebrowBox.x + eyebrowBox.w, eyebrowBox.y],
          [eyebrowBox.x + eyebrowBox.w - sl, eyebrowBox.y + eyebrowBox.h],
          [eyebrowBox.x, eyebrowBox.y + eyebrowBox.h]
        ]);
        bgCtx.fillStyle = '#143c84';
        bgCtx.fill();
        bgCtx.strokeStyle = '#68beff';
        bgCtx.lineWidth = 1;
        bgCtx.stroke();
      }

      if (closeBox) drawChamferPlate(bgCtx, closeBox, 7, 'danger', hoverKey === 'close', false);
      if (inputBox) drawChamferPlate(bgCtx, inputBox, 8, 'input', false, focusInputRef.current);
      if (cancelBox) drawChamferPlate(bgCtx, cancelBox, 9, 'input', hoverKey === 'cancel', false);
      if (confirmBox) drawChamferPlate(bgCtx, confirmBox, 9, 'gold', hoverKey === 'confirm', false);

      if (crestBox) {
        drawDiamondCrest(
          fgCtx,
          crestBox.x + crestBox.w * 0.5,
          crestBox.y + crestBox.h * 0.5,
          crestBox.w * 0.5,
          crestBox.h * 0.5,
          pulse
        );
      }

      tracePoly(fgCtx, outerPts);
      const outerGold = fgCtx.createLinearGradient(0, 0, w, h);
      outerGold.addColorStop(0, '#ffe492');
      outerGold.addColorStop(0.3, '#88b9ff');
      outerGold.addColorStop(0.6, '#ffe698');
      outerGold.addColorStop(1, '#ffe492');
      fgCtx.strokeStyle = outerGold;
      fgCtx.lineWidth = 2.4;
      fgCtx.stroke();

      tracePoly(fgCtx, innerPts);
      fgCtx.strokeStyle = 'rgba(72, 162, 255, 0.52)';
      fgCtx.lineWidth = 1.2;
      fgCtx.stroke();

      const glintX = (((t * 0.25) % 1.4) - 0.2) * w;
      const gg = fgCtx.createLinearGradient(glintX - 60, 0, glintX + 60, 0);
      gg.addColorStop(0, 'rgba(255,255,255,0)');
      gg.addColorStop(0.5, 'rgba(255, 248, 205, 0.9)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      fgCtx.fillStyle = gg;
      fgCtx.fillRect(Math.max(18, glintX - 60), 1, 120, 2.5);
      fgCtx.fillRect(Math.max(18, w - glintX - 60), h - 3.5, 120, 2.5);

      if (!reduceMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        if (reduceMotion) draw(performance.now());
      })
      : null;
    observer?.observe(panel);
    rafId = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [active, panelRef]);

  useEffect(() => {
    if (!active) return undefined;
    const panel = panelRef?.current;
    const host = webglHostRef.current;
    if (!panel || !host) return undefined;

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
        if (cancelled || !panel || !host) return;

        const rect = panel.getBoundingClientRect();
        const width = Math.max(280, Math.round(rect.width || 600));
        const height = Math.max(280, Math.round(rect.height || 440));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 30);
        camera.position.set(0, 0, 7);

        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'low-power'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'rename-modal__webgl-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const count = 32;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * 7.5;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 5;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
          seeds[i * 3] = 0.16 + Math.random() * 0.28;
          seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
          seeds[i * 3 + 2] = i % 2;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.PointsMaterial({
          size: 0.1,
          vertexColors: true,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        scene.add(new THREE.Points(geo, mat));
        disposables.push(geo, mat);

        const syncSize = () => {
          if (!panel || !renderer) return;
          const r = panel.getBoundingClientRect();
          const w = Math.max(280, Math.round(r.width));
          const h = Math.max(280, Math.round(r.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        };

        resizeObserver = typeof ResizeObserver === 'function'
          ? new ResizeObserver(syncSize)
          : null;
        resizeObserver?.observe(panel);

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
              let ny = posAttr.getY(i) + dt * speed;
              if (ny > 2.6) ny = -2.6;
              posAttr.setY(i, ny);
            }
            const twinkle = 0.35 + 0.65 * Math.sin(t * 2.0 + phase);
            if (tone === 0) {
              colAttr.setXYZ(i, 1.0 * twinkle, 0.85 * twinkle, 0.4 * twinkle);
            } else {
              colAttr.setXYZ(i, 0.38 * twinkle, 0.85 * twinkle, 1.0 * twinkle);
            }
          }
          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;

          renderer.render(scene, camera);
          if (!reduceMotion) {
            rafId = requestAnimationFrame(renderThree);
          }
        };

        renderThree(performance.now());
      } catch {
        // Chuyển sang lớp Canvas 2D dự phòng một cách mượt mà
      }
    };

    mountThree();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      disposables.forEach((d) => d.dispose?.());
      if (renderer) {
        renderer.dispose();
        renderer.domElement?.remove();
      }
    };
  }, [active, panelRef]);

  return (
    <>
      <div ref={webglHostRef} className="rename-modal__webgl" aria-hidden="true" />
      <canvas ref={bgCanvasRef} className="rename-modal__canvas rename-modal__canvas--bg" aria-hidden="true" />
      <canvas ref={fgCanvasRef} className="rename-modal__canvas rename-modal__canvas--fg" aria-hidden="true" />
    </>
  );
}
