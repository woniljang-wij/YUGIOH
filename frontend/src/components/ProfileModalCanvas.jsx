import React, { useEffect, useRef } from 'react';
import {
  buildChamferRectPts,
  buildOctagonPts,
  drawCanonicalMillenniumEye,
  drawCardBackArt,
  drawLaurelMedallion,
  drawMagicCircle,
  resolveThreeUrl,
  tracePoly,
  tracePolyHole
} from '../renderers/millenniumCanvas.js';

function drawDiamondCrest(ctx, cx, cy, rx, ry, time, pulse) {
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
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 10;
  tracePoly(ctx, outer);
  const g = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
  g.addColorStop(0, '#fff2b0');
  g.addColorStop(0.5, '#d69728');
  g.addColorStop(1, '#ffe48a');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  tracePoly(ctx, outer);
  ctx.strokeStyle = '#331c03';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  tracePoly(ctx, inner);
  const core = ctx.createRadialGradient(cx, cy, 2, cx, cy, rx * 0.8);
  core.addColorStop(0, '#2a2468');
  core.addColorStop(1, '#0d1030');
  ctx.fillStyle = core;
  ctx.fill();
  ctx.strokeStyle = '#ffd974';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  drawCanonicalMillenniumEye(ctx, cx, cy - ry * 0.02, Math.min(rx, ry) * 0.44, {
    alpha: 1,
    glowIntensity: 0.45 + pulse * 0.45,
    withTriangle: true,
    strokeColor: '#ffe078'
  });
}

function drawSlantedTag(ctx, box, fillTop, fillBottom, strokeCol) {
  if (!box || box.w <= 0) return;
  const sl = Math.min(10, box.h * 0.48);
  const pts = [
    [box.x + sl, box.y],
    [box.x + box.w, box.y],
    [box.x + box.w - sl, box.y + box.h],
    [box.x, box.y + box.h]
  ];
  tracePoly(ctx, pts);
  const g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  g.addColorStop(0, fillTop);
  g.addColorStop(1, fillBottom);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 1.1;
  ctx.stroke();
}

function drawGoldChamferPlate(ctx, box, cut, variant, hovered, pressed, time) {
  if (!box || box.w <= 0 || box.h <= 0) return;
  const outer = buildChamferRectPts(box.x, box.y, box.w, box.h, cut);
  const inner = buildChamferRectPts(box.x + 2.5, box.y + 2.5, box.w - 5, box.h - 5, Math.max(4, cut - 2));

  ctx.save();
  ctx.shadowColor = hovered
    ? variant === 'danger'
      ? 'rgba(255, 90, 72, 0.5)'
      : 'rgba(110, 210, 255, 0.45)'
    : 'rgba(0, 0, 0, 0.6)';
  ctx.shadowBlur = hovered ? 14 : 8;
  tracePoly(ctx, outer);
  const borderGrad = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
  borderGrad.addColorStop(0, hovered ? '#fff6c6' : '#ffe494');
  borderGrad.addColorStop(0.5, '#b87b1e');
  borderGrad.addColorStop(1, hovered ? '#fff3be' : '#f2c354');
  ctx.fillStyle = borderGrad;
  ctx.fill();
  ctx.restore();

  tracePoly(ctx, inner);
  const bgGrad = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  if (variant === 'danger') {
    bgGrad.addColorStop(0, hovered ? '#e4423b' : '#be2527');
    bgGrad.addColorStop(0.6, '#7e121a');
    bgGrad.addColorStop(1, '#580a12');
  } else if (variant === 'panel') {
    bgGrad.addColorStop(0, '#0d265e');
    bgGrad.addColorStop(1, '#071438');
  } else {
    bgGrad.addColorStop(0, hovered ? '#1b4a9a' : '#123374');
    bgGrad.addColorStop(0.55, '#0a1f52');
    bgGrad.addColorStop(1, '#07143a');
  }
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Điểm nhấn viền cyan-điện bên trong
  tracePoly(ctx, inner);
  ctx.strokeStyle = variant === 'danger'
    ? 'rgba(255, 198, 176, 0.65)'
    : hovered
      ? 'rgba(130, 228, 255, 0.78)'
      : 'rgba(72, 160, 255, 0.42)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (hovered) {
    ctx.save();
    tracePoly(ctx, inner);
    ctx.clip();
    const sweep = box.x + (((time * 1.1) % 1.6) - 0.3) * box.w;
    const g = ctx.createLinearGradient(sweep - 32, box.y, sweep + 32, box.y + box.h);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255, 246, 200, 0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.restore();
  }

  if (pressed) {
    tracePoly(ctx, inner);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.fill();
  }
}

export default function ProfileModalCanvas({
  panelRef,
  active,
  progressPercent = 0,
  soundEnabled = true
}) {
  const bgCanvasRef = useRef(null);
  const fgCanvasRef = useRef(null);
  const webglHostRef = useRef(null);
  const hoverKeyRef = useRef('');
  const progressRef = useRef(progressPercent);
  const soundRef = useRef(soundEnabled);

  useEffect(() => {
    progressRef.current = Number(progressPercent) || 0;
  }, [progressPercent]);

  useEffect(() => {
    soundRef.current = Boolean(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    const panel = panelRef?.current;
    if (!panel || !active) return undefined;

    const trackHover = (selector, key) => {
      const el = panel.querySelector(selector);
      if (!el) return () => {};
      const enter = () => { hoverKeyRef.current = key; };
      const leave = () => { if (hoverKeyRef.current === key) hoverKeyRef.current = ''; };
      el.addEventListener('pointerenter', enter);
      el.addEventListener('pointerleave', leave);
      return () => {
        el.removeEventListener('pointerenter', enter);
        el.removeEventListener('pointerleave', leave);
      };
    };

    const cleanups = [
      trackHover('.profile-modal__close', 'close'),
      trackHover('[data-profile-action="nickname"]', 'act-0'),
      trackHover('[data-profile-action="avatar"]', 'act-1'),
      trackHover('[data-profile-action="frame"]', 'act-2'),
      trackHover('[data-profile-action="cardback"]', 'act-3'),
      trackHover('#soundEffectsBtn', 'audio'),
      trackHover('#profileLogout', 'logout')
    ];

    return () => cleanups.forEach((fn) => fn());
  }, [panelRef, active]);

  // Toàn bộ khung giao diện Canvas 2D, nền Ngàn Năm động, thẻ bài, nút bấm & thanh tiến trình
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

    let scaleX = 1;
    let scaleY = 1;
    const relBox = (el, panelRect) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return {
        x: (r.left - panelRect.left) / scaleX + (panel.scrollLeft || 0),
        y: (r.top - panelRect.top) / scaleY + (panel.scrollTop || 0),
        w: r.width / scaleX,
        h: r.height / scaleY
      };
    };

    const draw = (now) => {
      if (disposed) return;
      const panelRect = panel.getBoundingClientRect();
      const baseW = panel.clientWidth || panelRect.width || 880;
      const baseH = panel.clientHeight || panelRect.height || 580;
      scaleX = panelRect.width && baseW ? panelRect.width / baseW : 1;
      scaleY = panelRect.height && baseH ? panelRect.height / baseH : 1;
      const w = Math.max(320, Math.round(baseW));
      const h = Math.max(320, Math.round(Math.max(panel.clientHeight || 0, panel.scrollHeight || 0) || 580));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);

      if (bgCanvas.width !== pw || bgCanvas.height !== ph) {
        bgCanvas.width = pw;
        bgCanvas.height = ph;
        fgCanvas.width = pw;
        fgCanvas.height = ph;
      }
      bgCanvas.style.height = `${h}px`;
      fgCanvas.style.height = `${h}px`;

      bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bgCtx.clearRect(0, 0, w, h);
      fgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fgCtx.clearRect(0, 0, w, h);

      const t = reduceMotion ? 1.5 : now * 0.001;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.0);
      const hoverKey = hoverKeyRef.current;

      // 1. Khung bảng ngoài xanh navy vát cạnh + hình mờ vòng tròn Ngàn Năm động
      const outerPts = buildChamferRectPts(2, 2, w - 4, h - 4, 18);
      const innerPts = buildChamferRectPts(7, 7, w - 14, h - 14, 15);

      tracePoly(bgCtx, outerPts);
      const panelGrad = bgCtx.createLinearGradient(0, 0, w, h);
      panelGrad.addColorStop(0, '#0a1c4d');
      panelGrad.addColorStop(0.45, '#071232');
      panelGrad.addColorStop(1, '#040a1f');
      bgCtx.fillStyle = panelGrad;
      bgCtx.fill();

      bgCtx.save();
      tracePoly(bgCtx, innerPts);
      bgCtx.clip();

      // Ánh sáng tỏa tròn xanh hoàng gia dịu nhẹ phía trên
      const topGlow = bgCtx.createRadialGradient(w * 0.54, h * 0.16, 12, w * 0.54, h * 0.28, w * 0.58);
      topGlow.addColorStop(0, 'rgba(34, 118, 255, 0.34)');
      topGlow.addColorStop(0.55, 'rgba(18, 56, 152, 0.16)');
      topGlow.addColorStop(1, 'rgba(4, 10, 32, 0)');
      bgCtx.fillStyle = topGlow;
      bgCtx.fillRect(0, 0, w, h);

      // Vòng tròn ma thuật huyền bí lớn xoay chậm + hình mờ Dây chuyền Ngàn Năm (trên-giữa)
      const wmX = w * 0.55;
      const wmY = h * 0.24;
      const wmR = Math.min(w * 0.17, 138);
      drawMagicCircle(bgCtx, wmX, wmY, wmR, t * 0.07, 0.14 + pulse * 0.04, '#5fa8ff');

      // Dây chuyền mờ + hình mờ Con mắt Ngàn Năm cỡ lớn
      bgCtx.save();
      bgCtx.strokeStyle = `rgba(116, 184, 255, ${0.14 + pulse * 0.04})`;
      bgCtx.lineWidth = 1.6;
      bgCtx.beginPath();
      bgCtx.moveTo(wmX - wmR * 0.22, 0);
      bgCtx.lineTo(wmX - wmR * 0.18, wmY - wmR * 0.38);
      bgCtx.moveTo(wmX + wmR * 0.22, 0);
      bgCtx.lineTo(wmX + wmR * 0.18, wmY - wmR * 0.38);
      bgCtx.stroke();
      bgCtx.restore();

      drawCanonicalMillenniumEye(bgCtx, wmX, wmY - wmR * 0.08, wmR * 0.38, {
        alpha: 0.14 + pulse * 0.05,
        glowIntensity: 0,
        withTriangle: true,
        strokeColor: '#7ebdff',
        fillPupil: false
      });

      // Các đường quét scanline hologram ngang tinh tế
      bgCtx.fillStyle = 'rgba(110, 178, 255, 0.025)';
      for (let y = 12; y < h; y += 4) {
        bgCtx.fillRect(0, y, w, 1);
      }

      // Mặt sau lá bài Yu-Gi-Oh! cổ điển xòe quạt góc dưới-phải (khớp Ảnh tham chiếu 3!)
      const cardBaseX = w - Math.min(130, w * 0.155);
      const cardBaseY = h - Math.min(136, h * 0.24);
      const cw = Math.min(68, w * 0.078);
      const chCard = cw * 1.44;
      const sway = Math.sin(t * 1.1) * 0.015;
      drawCardBackArt(bgCtx, cardBaseX - cw * 0.52, cardBaseY + 14, cw, chCard, -0.34 + sway, 0.85);
      drawCardBackArt(bgCtx, cardBaseX - cw * 0.02, cardBaseY + 2, cw, chCard, -0.1 + sway * 0.6, 0.92);
      drawCardBackArt(bgCtx, cardBaseX + cw * 0.48, cardBaseY + 10, cw, chCard, 0.18 - sway, 0.95);

      bgCtx.restore();

      // 2. Đo kích thước các vùng bố cục
      const headerEl = panel.querySelector('.profile-modal__header');
      const crestSlot = panel.querySelector('.profile-modal__crest-slot');
      const eyebrowEl = panel.querySelector('.profile-modal__eyebrow');
      const closeEl = panel.querySelector('.profile-modal__close');
      const portraitEl = panel.querySelector('.profile-modal__portrait');
      const nameLabelEl = panel.querySelector('.profile-modal__identity-info .profile-modal__section-label');
      const nameRowEl = panel.querySelector('.profile-name-display');
      const laurelEl = panel.querySelector('.profile-modal__laurel-slot');
      const xpEl = panel.querySelector('.profile-modal__xp');
      const actionEls = Array.from(panel.querySelectorAll('.profile-action'));
      const audioSectionLabelEl = panel.querySelector('.profile-modal__settings .profile-modal__section-label');
      const audioNoteSlot = panel.querySelector('.profile-modal__audio-emblem');
      const audioToggleEl = panel.querySelector('#soundEffectsBtn');
      const audioSymbolEl = panel.querySelector('.profile-toggle__symbol');
      const audioSwitchEl = panel.querySelector('.profile-toggle__switch');
      const footerEl = panel.querySelector('.profile-modal__footer');
      const logoutEl = panel.querySelector('#profileLogout');

      const headerBox = relBox(headerEl, panelRect);
      const crestBox = relBox(crestSlot, panelRect);
      const eyebrowBox = relBox(eyebrowEl, panelRect);
      const closeBox = relBox(closeEl, panelRect);
      const portraitBox = relBox(portraitEl, panelRect);
      const nameTagBox = relBox(nameLabelEl, panelRect);
      const nameRowBox = relBox(nameRowEl, panelRect);
      const laurelBox = relBox(laurelEl, panelRect);
      const xpBox = relBox(xpEl, panelRect);
      const audioHeadBox = relBox(audioSectionLabelEl, panelRect);
      const audioNoteBox = relBox(audioNoteSlot, panelRect);
      const audioBox = relBox(audioToggleEl, panelRect);
      const audioSymBox = relBox(audioSymbolEl, panelRect);
      const audioSwBox = relBox(audioSwitchEl, panelRect);
      const footerBox = relBox(footerEl, panelRect);
      const logoutBox = relBox(logoutEl, panelRect);

      // Đường phân cách phát sáng chuyển sắc từ vàng sang cyan ở đáy phần đầu
      if (headerBox) {
        const divY = headerBox.y + headerBox.h;
        const divG = bgCtx.createLinearGradient(headerBox.x, divY, headerBox.x + headerBox.w, divY);
        divG.addColorStop(0, '#ffd974');
        divG.addColorStop(0.28, '#58b4ff');
        divG.addColorStop(0.75, 'rgba(72, 152, 255, 0.35)');
        divG.addColorStop(1, 'rgba(72, 152, 255, 0)');
        bgCtx.strokeStyle = divG;
        bgCtx.lineWidth = 1.6;
        bgCtx.beginPath();
        bgCtx.moveTo(headerBox.x, divY);
        bgCtx.lineTo(headerBox.x + headerBox.w, divY);
        bgCtx.stroke();
      }

      if (eyebrowBox) {
        drawSlantedTag(bgCtx, eyebrowBox, '#1a4c9e', '#0c2458', '#68beff');
      }

      if (closeBox) {
        drawGoldChamferPlate(bgCtx, closeBox, 8, 'danger', hoverKey === 'close', false, t);
      }

      // Huy hiệu kim cương Con mắt Ngàn Năm góc trên-trái phần đầu
      if (crestBox) {
        drawDiamondCrest(
          fgCtx,
          crestBox.x + crestBox.w * 0.5,
          crestBox.y + crestBox.h * 0.5,
          crestBox.w * 0.52,
          crestBox.h * 0.52,
          t,
          pulse
        );
      }

      // Nền chân dung hình bát giác (sau ảnh đại diện) + Viền vàng & huy hiệu Con mắt Ngàn Năm (trước mép ảnh!)
      if (portraitBox) {
        const px = portraitBox.x + portraitBox.w * 0.5;
        const py = portraitBox.y + portraitBox.h * 0.5;
        const rx = portraitBox.w * 0.5;
        const ry = portraitBox.h * 0.5;
        const ch = portraitBox.w * 0.14;

        const innerOct = buildOctagonPts(px, py, rx, ry, ch);
        const outerOct = buildOctagonPts(px, py, rx + 7, ry + 7, ch + 3);

        bgCtx.save();
        tracePoly(bgCtx, innerOct);
        bgCtx.clip();
        const aura = bgCtx.createRadialGradient(px, py, 4, px, py, rx * 1.15);
        aura.addColorStop(0, `rgba(116, 62, 224, ${0.86 + pulse * 0.1})`);
        aura.addColorStop(0.55, '#2b1b72');
        aura.addColorStop(1, '#090b28');
        bgCtx.fillStyle = aura;
        bgCtx.fillRect(portraitBox.x - 4, portraitBox.y - 4, portraitBox.w + 8, portraitBox.h + 8);
        drawMagicCircle(bgCtx, px, py, rx * 0.72, t * 0.24, 0.3 + pulse * 0.1, '#a994ff');
        bgCtx.restore();

        // Viền bát giác vàng tiền cảnh dùng tracePolyHole để ảnh đại diện bên trong sắc nét 100%!
        fgCtx.save();
        tracePolyHole(fgCtx, outerOct, innerOct);
        fgCtx.shadowColor = 'rgba(0, 0, 0, 0.75)';
        fgCtx.shadowBlur = 10;
        const bezelGrad = fgCtx.createLinearGradient(px - rx, py - ry, px + rx, py + ry);
        bezelGrad.addColorStop(0, '#fff2b6');
        bezelGrad.addColorStop(0.32, '#e2a836');
        bezelGrad.addColorStop(0.56, '#965d10');
        bezelGrad.addColorStop(0.8, '#f8ce60');
        bezelGrad.addColorStop(1, '#fff3be');
        fgCtx.fillStyle = bezelGrad;
        fgCtx.fill('evenodd');
        fgCtx.restore();

        tracePoly(fgCtx, innerOct);
        fgCtx.strokeStyle = '#ffeb9e';
        fgCtx.lineWidth = 1.25;
        fgCtx.stroke();

        // Huy hiệu kim cương Con mắt Ngàn Năm ở giữa phía dưới khung ảnh đại diện
        drawDiamondCrest(fgCtx, px, py + ry + 5, 19, 14, t, pulse);
      }

      // Nhãn TÊN NGƯỜI CHƠI, đường gạch chân phát sáng & nút chỉnh sửa gọn nhẹ
      if (nameTagBox) {
        drawSlantedTag(bgCtx, nameTagBox, '#1c4f9e', '#0d2658', '#68beff');
      }
      if (nameRowBox) {
        const lineY = nameRowBox.y + nameRowBox.h + 6;
        const lineG = bgCtx.createLinearGradient(nameRowBox.x, lineY, nameRowBox.x + Math.min(260, w * 0.34), lineY);
        lineG.addColorStop(0, '#ffd872');
        lineG.addColorStop(0.35, 'rgba(116, 206, 255, 0.85)');
        lineG.addColorStop(1, 'rgba(72, 162, 255, 0)');
        bgCtx.strokeStyle = lineG;
        bgCtx.lineWidth = 1.4;
        bgCtx.beginPath();
        bgCtx.moveTo(nameRowBox.x, lineY);
        bgCtx.lineTo(nameRowBox.x + Math.min(260, w * 0.34), lineY);
        bgCtx.stroke();
      }

      // Huy chương vòng nguyệt quế vàng cấp độ & thanh tiến trình EXP vát góc
      if (laurelBox) {
        drawLaurelMedallion(
          bgCtx,
          laurelBox.x + laurelBox.w * 0.5,
          laurelBox.y + laurelBox.h * 0.5,
          Math.min(laurelBox.w, laurelBox.h) * 0.48,
          t
        );
      }
      if (xpBox) {
        const tip = xpBox.h * 0.46;
        const barOuter = [
          [xpBox.x, xpBox.y + xpBox.h * 0.5],
          [xpBox.x + tip, xpBox.y],
          [xpBox.x + xpBox.w - tip, xpBox.y],
          [xpBox.x + xpBox.w, xpBox.y + xpBox.h * 0.5],
          [xpBox.x + xpBox.w - tip, xpBox.y + xpBox.h],
          [xpBox.x + tip, xpBox.y + xpBox.h]
        ];
        const barInner = [
          [xpBox.x + 2.5, xpBox.y + xpBox.h * 0.5],
          [xpBox.x + tip + 2, xpBox.y + 2],
          [xpBox.x + xpBox.w - tip - 2, xpBox.y + 2],
          [xpBox.x + xpBox.w - 2.5, xpBox.y + xpBox.h * 0.5],
          [xpBox.x + xpBox.w - tip - 2, xpBox.y + xpBox.h - 2],
          [xpBox.x + tip + 2, xpBox.y + xpBox.h - 2]
        ];
        tracePoly(bgCtx, barOuter);
        const fg = bgCtx.createLinearGradient(xpBox.x, xpBox.y, xpBox.x, xpBox.y + xpBox.h);
        fg.addColorStop(0, '#ffe998');
        fg.addColorStop(0.5, '#d29327');
        fg.addColorStop(1, '#f4c756');
        bgCtx.fillStyle = fg;
        bgCtx.fill();

        tracePoly(bgCtx, barInner);
        bgCtx.fillStyle = '#05102b';
        bgCtx.fill();

        const ratio = Math.max(0, Math.min(1, progressRef.current / 100));
        if (ratio > 0) {
          bgCtx.save();
          tracePoly(bgCtx, barInner);
          bgCtx.clip();
          const fillW = Math.max(6, xpBox.w * ratio);
          const fillG = bgCtx.createLinearGradient(xpBox.x, xpBox.y, xpBox.x, xpBox.y + xpBox.h);
          fillG.addColorStop(0, '#a6f9ff');
          fillG.addColorStop(0.4, '#24baff');
          fillG.addColorStop(1, '#0978d8');
          bgCtx.fillStyle = fillG;
          bgCtx.fillRect(xpBox.x, xpBox.y, fillW, xpBox.h);

          const waveX = xpBox.x + (((t * 0.55) % 1.5) - 0.25) * fillW;
          const wg = bgCtx.createLinearGradient(waveX - 24, xpBox.y, waveX + 24, xpBox.y + xpBox.h);
          wg.addColorStop(0, 'rgba(255,255,255,0)');
          wg.addColorStop(0.5, 'rgba(225, 252, 255, 0.58)');
          wg.addColorStop(1, 'rgba(255,255,255,0)');
          bgCtx.fillStyle = wg;
          bgCtx.fillRect(xpBox.x, xpBox.y, fillW, xpBox.h);
          bgCtx.restore();
        }
      }

      // Đường ngăn cách khu vực phía trên các nút hành động
      if (actionEls.length > 0) {
        const firstAct = relBox(actionEls[0], panelRect);
        if (firstAct) {
          const actLineY = firstAct.y - 12;
          const ag = bgCtx.createLinearGradient(18, actLineY, w - 18, actLineY);
          ag.addColorStop(0, 'rgba(90, 166, 255, 0.08)');
          ag.addColorStop(0.5, 'rgba(130, 200, 255, 0.45)');
          ag.addColorStop(1, 'rgba(90, 166, 255, 0.08)');
          bgCtx.strokeStyle = ag;
          bgCtx.lineWidth = 1;
          bgCtx.beginPath();
          bgCtx.moveTo(22, actLineY);
          bgCtx.lineTo(w - 22, actLineY);
          bgCtx.stroke();
        }
      }

      // 4 nút hành động Xanh Hoàng Gia + Vàng vát góc
      actionEls.forEach((btn, idx) => {
        const b = relBox(btn, panelRect);
        if (b) {
          drawGoldChamferPlate(bgCtx, b, 11, 'blue', hoverKey === `act-${idx}`, false, t);
        }
      });

      // Tiêu đề mục Âm thanh & bảng cyber rộng + sóng equalizer động trực tiếp
      if (audioHeadBox) {
        drawSlantedTag(bgCtx, audioHeadBox, '#163c7e', '#0a1f4a', '#ffd36b');
      }
      if (audioNoteBox) {
        drawLaurelMedallion(
          bgCtx,
          audioNoteBox.x + audioNoteBox.w * 0.5,
          audioNoteBox.y + audioNoteBox.h * 0.5,
          Math.min(audioNoteBox.w, audioNoteBox.h) * 0.5,
          t,
          1.2
        );
      }
      if (audioBox) {
        drawGoldChamferPlate(bgCtx, audioBox, 10, 'panel', hoverKey === 'audio', false, t);
        // Các cột phổ âm equalizer động nhẹ bên trong bảng âm thanh
        const eqX0 = audioBox.x + audioBox.w * 0.34;
        const eqX1 = audioSwBox ? audioSwBox.x - 18 : audioBox.x + audioBox.w - 64;
        if (eqX1 - eqX0 > 32) {
          bgCtx.save();
          const barCount = Math.min(18, Math.floor((eqX1 - eqX0) / 8));
          const baseY = audioBox.y + audioBox.h - 10;
          for (let b = 0; b < barCount; b += 1) {
            const level = soundRef.current
              ? 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 4.2 + b * 0.75))
              : 0.14;
            const bh = Math.max(3, level * 22);
            const bx = eqX0 + b * 8;
            bgCtx.fillStyle = soundRef.current
              ? 'rgba(72, 198, 255, 0.26)'
              : 'rgba(110, 130, 168, 0.16)';
            bgCtx.fillRect(bx, baseY - bh, 5, bh);
          }
          bgCtx.restore();
        }
      }
      if (audioSymBox) {
        drawGoldChamferPlate(bgCtx, audioSymBox, 7, 'blue', false, false, t);
      }
      if (audioSwBox) {
        const sw = audioSwBox;
        bgCtx.save();
        bgCtx.beginPath();
        bgCtx.roundRect(sw.x, sw.y, sw.w, sw.h, sw.h * 0.5);
        const sg = bgCtx.createLinearGradient(sw.x, sw.y, sw.x + sw.w, sw.y);
        if (soundRef.current) {
          sg.addColorStop(0, '#32a84a');
          sg.addColorStop(1, '#78e84e');
        } else {
          sg.addColorStop(0, '#333f5a');
          sg.addColorStop(1, '#4b5a78');
        }
        bgCtx.fillStyle = sg;
        bgCtx.fill();
        bgCtx.strokeStyle = soundRef.current ? '#c8ff9c' : '#8598be';
        bgCtx.lineWidth = 1.4;
        bgCtx.stroke();

        const knobR = sw.h * 0.39;
        const kx = soundRef.current ? sw.x + sw.w - sw.h * 0.5 : sw.x + sw.h * 0.5;
        const ky = sw.y + sw.h * 0.5;
        bgCtx.beginPath();
        bgCtx.arc(kx, ky, knobR, 0, Math.PI * 2);
        bgCtx.fillStyle = '#f6faff';
        bgCtx.fill();
        bgCtx.restore();
      }

      // Đường ngăn trên chân trang & nút Đăng xuất đỏ thẫm viền vàng
      if (footerBox) {
        const fy = footerBox.y;
        const fGrad = bgCtx.createLinearGradient(footerBox.x, fy, footerBox.x + footerBox.w, fy);
        fGrad.addColorStop(0, 'rgba(90, 166, 255, 0.2)');
        fGrad.addColorStop(0.5, 'rgba(130, 200, 255, 0.55)');
        fGrad.addColorStop(1, 'rgba(255, 198, 92, 0.45)');
        bgCtx.strokeStyle = fGrad;
        bgCtx.lineWidth = 1;
        bgCtx.beginPath();
        bgCtx.moveTo(footerBox.x, fy);
        bgCtx.lineTo(footerBox.x + footerBox.w, fy);
        bgCtx.stroke();
      }
      if (logoutBox) {
        drawGoldChamferPlate(bgCtx, logoutBox, 10, 'danger', hoverKey === 'logout', false, t);
      }

      // 3. Khung viền giáp đôi Vàng Kim Loại & Xanh Điện bên ngoài (Lớp kim loại tiền cảnh)
      tracePoly(fgCtx, outerPts);
      const outerGold = fgCtx.createLinearGradient(0, 0, w, h);
      outerGold.addColorStop(0, '#ffe492');
      outerGold.addColorStop(0.25, '#8bbbff');
      outerGold.addColorStop(0.5, '#ffe698');
      outerGold.addColorStop(0.75, '#72a8f6');
      outerGold.addColorStop(1, '#ffe492');
      fgCtx.strokeStyle = outerGold;
      fgCtx.lineWidth = 2.6;
      fgCtx.stroke();

      tracePoly(fgCtx, innerPts);
      fgCtx.strokeStyle = 'rgba(72, 162, 255, 0.55)';
      fgCtx.lineWidth = 1.25;
      fgCtx.stroke();

      // Tia sáng phản quang trên-dưới lướt nhẹ dọc theo viền kim loại
      const glintX = (((t * 0.22) % 1.4) - 0.2) * w;
      const gg = fgCtx.createLinearGradient(glintX - 80, 0, glintX + 80, 0);
      gg.addColorStop(0, 'rgba(255,255,255,0)');
      gg.addColorStop(0.5, 'rgba(255, 248, 205, 0.9)');
      gg.addColorStop(1, 'rgba(255,255,255,0)');
      fgCtx.fillStyle = gg;
      fgCtx.fillRect(Math.max(20, glintX - 80), 1, 160, 2.5);
      fgCtx.fillRect(Math.max(20, w - glintX - 80), h - 3.5, 160, 2.5);

      // Các khung góc giáp vàng bậc thang
      const cLen = 32;
      fgCtx.strokeStyle = '#ffdc78';
      fgCtx.lineWidth = 2.4;
      const corners = [
        [[11, 11 + cLen], [11, 11], [11 + cLen, 11]],
        [[w - 11 - cLen, 11], [w - 11, 11], [w - 11, 11 + cLen]],
        [[11, h - 11 - cLen], [11, h - 11], [11 + cLen, h - 11]],
        [[w - 11 - cLen, h - 11], [w - 11, h - 11], [w - 11, h - 11 - cLen]]
      ];
      for (const poly of corners) {
        fgCtx.beginPath();
        fgCtx.moveTo(poly[0][0], poly[0][1]);
        fgCtx.lineTo(poly[1][0], poly[1][1]);
        fgCtx.lineTo(poly[2][0], poly[2][1]);
        fgCtx.stroke();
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
    observer?.observe(panel);
    rafId = requestAnimationFrame(draw);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [active, panelRef]);

  // Các hạt bụi sao vàng & xanh điện bằng Three.js WebGL bay phía sau nội dung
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

        const width = Math.max(320, Math.round(panel.clientWidth || 880));
        const height = Math.max(320, Math.round(panel.clientHeight || 580));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 30);
        camera.position.set(0, 0, 8);

        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'low-power'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'profile-modal__webgl-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const count = 48;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * 10;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 6;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 2;
          seeds[i * 3] = 0.15 + Math.random() * 0.28;
          seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
          seeds[i * 3 + 2] = i % 3;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.PointsMaterial({
          size: 0.12,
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
          const w = Math.max(320, Math.round(panel.clientWidth || 880));
          const h = Math.max(320, Math.round(panel.clientHeight || 580));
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
              if (ny > 3.2) ny = -3.2;
              const nx = posAttr.getX(i) + Math.sin(t * 0.8 + phase) * 0.003;
              posAttr.setXY(i, nx, ny);
            }
            const twinkle = 0.35 + 0.65 * Math.sin(t * 1.9 + phase);
            if (tone === 0) {
              colAttr.setXYZ(i, 1.0 * twinkle, 0.84 * twinkle, 0.38 * twinkle);
            } else if (tone === 1) {
              colAttr.setXYZ(i, 0.36 * twinkle, 0.84 * twinkle, 1.0 * twinkle);
            } else {
              colAttr.setXYZ(i, 0.68 * twinkle, 0.56 * twinkle, 1.0 * twinkle);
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
        // Dự phòng mượt mà về lớp Canvas 2D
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
      <div ref={webglHostRef} className="profile-modal__webgl" aria-hidden="true" />
      <canvas ref={bgCanvasRef} className="profile-modal__canvas profile-modal__canvas--bg" aria-hidden="true" />
      <canvas ref={fgCanvasRef} className="profile-modal__canvas profile-modal__canvas--fg" aria-hidden="true" />
    </>
  );
}
