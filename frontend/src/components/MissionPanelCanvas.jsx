import { useEffect, useRef } from 'react';

function drawMillenniumEye(ctx, cx, cy, r, alpha = 1, glow = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  if (glow) {
    ctx.shadowColor = 'rgba(255, 206, 86, 0.75)';
    ctx.shadowBlur = 12;
  }

  // Tam giác ngược
  ctx.beginPath();
  ctx.moveTo(-r * 0.92, -r * 0.25);
  ctx.lineTo(r * 0.92, -r * 0.25);
  ctx.lineTo(0, r * 1.08);
  ctx.closePath();
  ctx.strokeStyle = '#f5cb66';
  ctx.lineWidth = Math.max(1.5, r * 0.12);
  ctx.stroke();

  // Viền mắt hình hạnh nhân bên ngoài
  ctx.beginPath();
  ctx.moveTo(-r * 0.95, 0);
  ctx.quadraticCurveTo(0, -r * 0.68, r * 0.95, 0);
  ctx.quadraticCurveTo(0, r * 0.68, -r * 0.95, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(18, 36, 78, 0.9)';
  ctx.fill();
  ctx.strokeStyle = '#ffe188';
  ctx.lineWidth = Math.max(1.5, r * 0.13);
  ctx.stroke();

  // Tròng mắt
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd76b';
  ctx.fill();

  // Con ngươi ở giữa
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.11, 0, Math.PI * 2);
  ctx.fillStyle = '#182442';
  ctx.fill();

  ctx.restore();
}

function drawWing(ctx, x, y, dir, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);

  const grad = ctx.createLinearGradient(0, -14, 78, 16);
  grad.addColorStop(0, '#ffe896');
  grad.addColorStop(0.55, '#d69732');
  grad.addColorStop(1, '#825013');

  const feathers = [
    [[0, -12], [84, -18], [68, -6], [4, -4]],
    [[4, -2], [72, -5], [56, 6], [6, 5]],
    [[6, 6], [56, 7], [42, 16], [6, 13]]
  ];

  for (const pts of feathers) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#3f2205';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCardBackSilhouette(ctx, cx, cy, w, h, angle) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.24;

  // Viền lá bài bên ngoài
  ctx.fillStyle = '#1b110d';
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = '#b9894c';
  ctx.lineWidth = 2;
  ctx.strokeRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4);

  // Lõi xoắn ốc màu nâu bên trong
  const inner = ctx.createRadialGradient(0, 0, 4, 0, 0, Math.max(w, h) * 0.45);
  inner.addColorStop(0, '#0a0712');
  inner.addColorStop(0.45, '#59331d');
  inner.addColorStop(1, '#26140c');
  ctx.fillStyle = inner;
  ctx.fillRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);
  ctx.strokeStyle = '#754e29';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16);

  ctx.restore();
}

export default function MissionPanelCanvas({ panelRef, active }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    const panel = panelRef?.current;
    const canvas = canvasRef.current;
    if (!panel || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;

    const draw = (now) => {
      if (disposed) return;
      const rect = panel.getBoundingClientRect();
      const w = Math.max(320, Math.round(rect.width || 1200));
      const h = Math.max(320, Math.round(rect.height || 720));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = reduceMotion ? 1.2 : now * 0.001;

      // Vòng tròn ma thuật chìm + mặt sau lá bài Yu-Gi-Oh! nghiêng ở vùng hoạt động phía trên
      const sigilX = w * 0.52;
      const sigilY = 205;
      const sigilR = Math.min(130, w * 0.14);
      ctx.save();
      ctx.translate(sigilX, sigilY);
      ctx.rotate(t * 0.06);
      ctx.strokeStyle = 'rgba(72, 162, 255, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, sigilR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, sigilR * 0.84, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sigilR * 0.84, Math.sin(a) * sigilR * 0.84);
        ctx.lineTo(Math.cos(a + Math.PI / 3) * sigilR * 0.84, Math.sin(a + Math.PI / 3) * sigilR * 0.84);
        ctx.stroke();
      }
      ctx.restore();
      drawMillenniumEye(ctx, sigilX, sigilY, sigilR * 0.36, 0.14, false);

      // Mặt sau lá bài mờ đặt nghiêng ở góc trên bên phải
      drawCardBackSilhouette(ctx, w - 82, 215, 76, 110, 0.16);
      drawCardBackSilhouette(ctx, w - 58, 224, 76, 110, 0.32);

      // Khung tiêu đề khiên có cánh (căn giữa phía trên)
      const cx = w * 0.5;
      const shieldW = Math.min(340, w * 0.42);
      const wingScale = Math.min(1, w / 920);
      drawWing(ctx, cx - shieldW * 0.46, 36, -1, wingScale);
      drawWing(ctx, cx + shieldW * 0.46, 36, 1, wingScale);

      // Khung đôi xanh navy + vàng vát góc phong cách Yu-Gi-Oh! bên ngoài
      const cut = 18;
      const traceFrame = (ins) => {
        ctx.beginPath();
        ctx.moveTo(ins + cut, ins);
        ctx.lineTo(w - ins - cut, ins);
        ctx.lineTo(w - ins, ins + cut);
        ctx.lineTo(w - ins, h - ins - cut);
        ctx.lineTo(w - ins - cut, h - ins);
        ctx.lineTo(ins + cut, h - ins);
        ctx.lineTo(ins, h - ins - cut);
        ctx.lineTo(ins, ins + cut);
        ctx.closePath();
      };

      traceFrame(2);
      const outerGold = ctx.createLinearGradient(0, 0, w, h);
      outerGold.addColorStop(0, '#ffe38d');
      outerGold.addColorStop(0.25, '#89b4ef');
      outerGold.addColorStop(0.5, '#ffe38d');
      outerGold.addColorStop(0.75, '#7faee8');
      outerGold.addColorStop(1, '#ffe38d');
      ctx.strokeStyle = outerGold;
      ctx.lineWidth = 2.6;
      ctx.stroke();

      traceFrame(7);
      ctx.strokeStyle = 'rgba(72, 154, 244, 0.58)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Khung góc kim loại màu vàng
      const cornerLen = 36;
      ctx.strokeStyle = '#ffd978';
      ctx.lineWidth = 2.4;
      const corners = [
        [[14, 4 + cornerLen], [14, 14], [4 + cornerLen, 14]],
        [[w - 4 - cornerLen, 14], [w - 14, 14], [w - 14, 4 + cornerLen]],
        [[14, h - 4 - cornerLen], [14, h - 14], [4 + cornerLen, h - 14]],
        [[w - 4 - cornerLen, h - 14], [w - 14, h - 14], [w - 14, h - 4 - cornerLen]]
      ];
      for (const poly of corners) {
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        ctx.lineTo(poly[1][0], poly[1][1]);
        ctx.lineTo(poly[2][0], poly[2][1]);
        ctx.stroke();
      }

      // Biểu tượng ngọc Con Mắt Ngàn Năm ở chính giữa cạnh dưới
      drawMillenniumEye(ctx, cx, h - 14, 13, 0.95, true);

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

  return <canvas ref={canvasRef} className="mission-panel__canvas" aria-hidden="true" />;
}
