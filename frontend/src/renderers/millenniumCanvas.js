export function resolveThreeUrl() {
  if (typeof document === 'undefined') return '/assets/vendor/three/three.module.min.js';
  const importMap = document.querySelector('script[type="importmap"]');
  try {
    const parsed = JSON.parse(importMap?.textContent || '{}');
    if (parsed?.imports?.three) return parsed.imports.three;
  } catch {
    // Dự phòng bằng đường dẫn vendor đóng gói sẵn
  }
  return '/assets/vendor/three/three.module.min.js';
}

export function tracePoly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
}

export function tracePolyHole(ctx, outerPts, innerPts) {
  ctx.beginPath();
  ctx.moveTo(outerPts[0][0], outerPts[0][1]);
  for (let i = 1; i < outerPts.length; i += 1) {
    ctx.lineTo(outerPts[i][0], outerPts[i][1]);
  }
  ctx.closePath();

  ctx.moveTo(innerPts[0][0], innerPts[0][1]);
  for (let i = innerPts.length - 1; i >= 0; i -= 1) {
    ctx.lineTo(innerPts[i][0], innerPts[i][1]);
  }
  ctx.closePath();
}

export function buildOctagonPts(cx, cy, rx, ry, ch) {
  return [
    [cx - rx + ch, cy - ry],
    [cx + rx - ch, cy - ry],
    [cx + rx, cy - ry + ch],
    [cx + rx, cy + ry - ch],
    [cx + rx - ch, cy + ry],
    [cx - rx + ch, cy + ry],
    [cx - rx, cy + ry - ch],
    [cx - rx, cy - ry + ch]
  ];
}

export function buildChamferRectPts(x, y, w, h, cut) {
  const c = Math.min(cut, w * 0.4, h * 0.4);
  return [
    [x + c, y],
    [x + w - c, y],
    [x + w, y + c],
    [x + w, y + h - c],
    [x + w - c, y + h],
    [x + c, y + h],
    [x, y + h - c],
    [x, y + c]
  ];
}

/**
 * Vẽ biểu tượng Con Mắt Ngàn Năm / Mắt Horus (Eye of Wdjat) chuẩn Yu-Gi-Oh!
 * (lông mày cong, mắt hạnh nhân + đồng tử, xoắn ốc má Horus, đuôi cánh vuốt ngoài,
 * và tùy chọn đế kim tự tháp ngược vát cạnh).
 */
export function drawCanonicalMillenniumEye(
  ctx,
  cx,
  cy,
  r,
  {
    alpha = 1,
    glowIntensity = 0,
    withTriangle = true,
    strokeColor = '#ffd96b',
    fillPupil = true
  } = {}
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (glowIntensity > 0) {
    ctx.shadowColor = `rgba(255, 210, 74, ${Math.min(1, glowIntensity)})`;
    ctx.shadowBlur = Math.max(6, r * 0.65) * glowIntensity;
  }

  const eyeY = withTriangle ? -r * 0.14 : 0;

  if (withTriangle) {
    // Tam giác kim tự tháp Ngàn Năm đảo ngược bên ngoài
    ctx.beginPath();
    ctx.moveTo(-r * 1.18, eyeY - r * 0.36);
    ctx.lineTo(r * 1.18, eyeY - r * 0.36);
    ctx.lineTo(0, eyeY + r * 1.52);
    ctx.closePath();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.2, r * 0.12);
    ctx.stroke();

    // Đường vát tam giác lõm bên trong
    ctx.beginPath();
    ctx.moveTo(-r * 0.94, eyeY - r * 0.22);
    ctx.lineTo(r * 0.94, eyeY - r * 0.22);
    ctx.lineTo(0, eyeY + r * 1.24);
    ctx.closePath();
    ctx.lineWidth = Math.max(0.9, r * 0.075);
    ctx.stroke();
  }

  // Vòm lông mày Horus cách điệu uốn phía trên con mắt
  ctx.beginPath();
  ctx.moveTo(-r * 0.86, eyeY - r * 0.12);
  ctx.quadraticCurveTo(0, eyeY - r * 0.72, r * 0.92, eyeY - r * 0.08);
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(1.3, r * 0.13);
  ctx.stroke();

  // Đường viền Mắt Horus hình hạnh nhân
  ctx.beginPath();
  ctx.moveTo(-r * 0.68, eyeY);
  ctx.quadraticCurveTo(0, eyeY - r * 0.44, r * 0.68, eyeY);
  ctx.quadraticCurveTo(0, eyeY + r * 0.44, -r * 0.68, eyeY);
  ctx.closePath();
  if (fillPupil) {
    ctx.fillStyle = 'rgba(18, 22, 58, 0.85)';
    ctx.fill();
  }
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.stroke();

  // Vòng tròng tròn trong + đồng tử dọc sâu/tròn
  ctx.beginPath();
  ctx.arc(0, eyeY, r * 0.22, 0, Math.PI * 2);
  ctx.fillStyle = strokeColor;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, eyeY, r * 0.095, 0, Math.PI * 2);
  ctx.fillStyle = '#121536';
  ctx.fill();

  // Cuống giọt lệ thẳng đứng bên trái + đường xoắn má Horus uốn cong
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, eyeY + r * 0.22);
  ctx.lineTo(-r * 0.12, eyeY + r * 0.62);
  ctx.bezierCurveTo(
    -r * 0.12,
    eyeY + r * 0.92,
    -r * 0.56,
    eyeY + r * 0.92,
    -r * 0.56,
    eyeY + r * 0.62
  );
  ctx.bezierCurveTo(
    -r * 0.56,
    eyeY + r * 0.45,
    -r * 0.36,
    eyeY + r * 0.46,
    -r * 0.34,
    eyeY + r * 0.59
  );
  ctx.lineWidth = Math.max(1.1, r * 0.105);
  ctx.stroke();

  // Nét cánh chim ưng chéo bên phải vuốt gọn xuống phải
  ctx.beginPath();
  ctx.moveTo(r * 0.2, eyeY + r * 0.22);
  ctx.quadraticCurveTo(r * 0.42, eyeY + r * 0.55, r * 0.66, eyeY + r * 0.78);
  ctx.lineWidth = Math.max(1.1, r * 0.105);
  ctx.stroke();

  // Lông mi ngang ở khóe mắt trong/ngoài
  ctx.beginPath();
  ctx.moveTo(-r * 0.68, eyeY);
  ctx.lineTo(-r * 0.9, eyeY + r * 0.04);
  ctx.moveTo(r * 0.68, eyeY);
  ctx.lineTo(r * 0.94, eyeY - r * 0.03);
  ctx.lineWidth = Math.max(1, r * 0.095);
  ctx.stroke();

  ctx.restore();
}

export function drawMagicCircle(ctx, cx, cy, r, rotation, alpha = 0.22, color = 'rgba(130, 178, 255, 1)') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();

  // Hai tam giác xoay tạo thành vòng ma pháp lục giác sao sáu cánh
  for (let pass = 0; pass < 2; pass += 1) {
    ctx.beginPath();
    for (let i = 0; i < 3; i += 1) {
      const ang = pass * (Math.PI / 3) + i * ((Math.PI * 2) / 3);
      const px = Math.cos(ang) * r * 0.84;
      const py = Math.sin(ang) * r * 0.84;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }

  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI * 2) / 16;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.87, Math.sin(a) * r * 0.87);
    ctx.lineTo(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawCardBackArt(ctx, cx, cy, w, h, angle, alpha = 0.94) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;

  // Co giãn theo đúng thiết kế mặt sau lá bài của dự án (265 x 357)
  ctx.translate(-w / 2, -h / 2);
  ctx.scale(w / 265, h / 357);

  ctx.fillStyle = '#d6ae7a';
  ctx.fillRect(0, 0, 265, 357);
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = '#21120d';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0.75, 0.75, 263.5, 355.5);

  ctx.fillStyle = '#28150f';
  ctx.fillRect(9.5, 8.5, 246, 340);

  ctx.fillStyle = '#764131';
  ctx.fillRect(12, 11, 241, 335);

  ctx.beginPath();
  ctx.ellipse(132.5, 178.5, 50, 88, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#4b4c46';
  ctx.fill();

  ctx.strokeStyle = '#100c09';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  ctx.restore();
}

export function drawLaurelMedallion(ctx, cx, cy, r, time, pulsePhase = 0) {
  ctx.save();

  // Vành đồng xu vàng bên ngoài
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  const coinGrad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  coinGrad.addColorStop(0, '#fff3b8');
  coinGrad.addColorStop(0.35, '#e8ae38');
  coinGrad.addColorStop(0.7, '#996012');
  coinGrad.addColorStop(1, '#ffe48a');
  ctx.fillStyle = coinGrad;
  ctx.fill();
  ctx.restore();

  // Vòng cung lá nguyệt quế vàng chạm khắc quanh nửa trái và phải
  ctx.strokeStyle = 'rgba(110, 62, 4, 0.75)';
  ctx.lineWidth = Math.max(1.1, r * 0.055);
  for (const side of [-1, 1]) {
    for (let leaf = 0; leaf < 5; leaf += 1) {
      const ang = Math.PI * 0.5 + side * (0.28 + leaf * 0.25);
      const lx = cx + Math.cos(ang - Math.PI * 0.5) * r * 0.83;
      const ly = cy + Math.sin(ang - Math.PI * 0.5) * r * 0.83;
      ctx.beginPath();
      ctx.arc(lx, ly, r * 0.14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Lõi huy chương đá obsidian tối bên trong
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.68, 0, Math.PI * 2);
  const coreGrad = ctx.createRadialGradient(cx, cy - r * 0.2, 2, cx, cy, r * 0.7);
  coreGrad.addColorStop(0, '#192344');
  coreGrad.addColorStop(1, '#070b1a');
  ctx.fillStyle = coreGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffdf80';
  ctx.lineWidth = Math.max(1.1, r * 0.06);
  ctx.stroke();

  // Ánh kim loại mềm mại chuyển động quét qua vành huy chương
  const sheenAng = time * 1.1 + pulsePhase;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.92, sheenAng, sheenAng + 0.85);
  ctx.strokeStyle = 'rgba(255, 250, 224, 0.44)';
  ctx.lineWidth = Math.max(1.5, r * 0.085);
  ctx.stroke();

  ctx.restore();
}
