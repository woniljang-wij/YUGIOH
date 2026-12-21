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

function drawFourPointStar(ctx, cx, cy, outerR, innerR, color) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = Math.cos(angle) * r;
    const py = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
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

function drawMiniEnvelope(ctx, x, y, angle, scale, alpha = 0.85) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(-16, -11, 16, 11);
  g.addColorStop(0, 'rgba(148, 186, 255, 0.42)');
  g.addColorStop(1, 'rgba(72, 118, 222, 0.25)');
  ctx.fillStyle = g;
  ctx.strokeStyle = 'rgba(168, 212, 255, 0.72)';
  ctx.lineWidth = 1.4;
  drawRoundedRectPath(ctx, -16, -11, 32, 22, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, -9.5);
  ctx.lineTo(0, 3);
  ctx.lineTo(15, -9.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, 9.5);
  ctx.lineTo(-4, 0.5);
  ctx.moveTo(15, 9.5);
  ctx.lineTo(4, 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawArcaneSwirlRibbon(ctx, time, pulse) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Dải năng lượng huyền bí quét ngang phía sau (vòng cung từ trái sang phải)
  const grad = ctx.createLinearGradient(-145, 10, 145, -18);
  grad.addColorStop(0, 'rgba(42, 110, 255, 0)');
  grad.addColorStop(0.25, `rgba(74, 158, 255, ${0.26 + pulse * 0.1})`);
  grad.addColorStop(0.55, `rgba(110, 198, 255, ${0.34 + pulse * 0.12})`);
  grad.addColorStop(1, 'rgba(42, 110, 255, 0)');
  ctx.fillStyle = grad;

  const wave = Math.sin(time * 2.1) * 3;
  ctx.beginPath();
  ctx.moveTo(-148, 28 + wave);
  ctx.bezierCurveTo(-110, -10, -30, -32, 62, -26 - wave);
  ctx.bezierCurveTo(118, -22, 142, -4, 134, 16);
  ctx.bezierCurveTo(126, 2, 98, -14, 54, -17 - wave);
  ctx.bezierCurveTo(-24, -22, -96, 2, -138, 36 + wave);
  ctx.closePath();
  ctx.fill();

  // Vệt sáng phụ mảnh hơn và rực hơn
  ctx.strokeStyle = `rgba(145, 220, 255, ${0.38 + pulse * 0.16})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-132, 22 + wave);
  ctx.bezierCurveTo(-76, -12, 34, -26, 126, 4);
  ctx.stroke();
  ctx.restore();
}

/**
 * Pháp sư chibi trùm mũ chi tiết cao đang cầm phong thư nghiêng với dấu sáp Con mắt Ngàn Năm vàng,
 * mũ phù thủy nhọn uốn sang trái, tay áo & vạt áo choàng loe viền vàng, cùng vòng tròn ma thuật nhiều lớp phát sáng.
 */
function drawArcaneMailboxMascot(ctx, cx, cy, scale, time, caption) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  const bob = Math.sin(time * 2.4) * 3.6;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.0);

  // 1. Vầng sáng tỏa tròn dịu phía sau toàn bộ linh vật
  const backBloom = ctx.createRadialGradient(0, 6, 10, 0, 10, 145);
  backBloom.addColorStop(0, `rgba(54, 142, 255, ${0.34 + pulse * 0.1})`);
  backBloom.addColorStop(0.55, 'rgba(26, 72, 198, 0.14)');
  backBloom.addColorStop(1, 'rgba(10, 22, 68, 0)');
  ctx.fillStyle = backBloom;
  ctx.beginPath();
  ctx.arc(0, 10, 145, 0, Math.PI * 2);
  ctx.fill();

  // 2. Dải ruy-băng huyền bí xoáy phía sau linh vật
  drawArcaneSwirlRibbon(ctx, time, pulse);

  // 3. Vòng tròn ma thuật phát sáng trên sàn (phối cảnh nhiều vòng)
  ctx.save();
  ctx.translate(0, 56);

  const floorGlow = ctx.createRadialGradient(0, 0, 8, 0, 0, 125);
  floorGlow.addColorStop(0, `rgba(110, 215, 255, ${0.58 + pulse * 0.16})`);
  floorGlow.addColorStop(0.42, 'rgba(42, 134, 255, 0.28)');
  floorGlow.addColorStop(1, 'rgba(12, 30, 88, 0)');
  ctx.fillStyle = floorGlow;
  ctx.beginPath();
  ctx.ellipse(0, 0, 126, 36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(1, 0.26);
  ctx.rotate(time * 0.55);

  ctx.shadowColor = '#58c8ff';
  ctx.shadowBlur = 14;
  ctx.strokeStyle = 'rgba(142, 226, 255, 0.88)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 92, 0, Math.PI * 2);
  ctx.stroke();

  ctx.shadowBlur = 6;
  ctx.strokeStyle = 'rgba(110, 200, 255, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(175, 238, 255, 0.52)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();

  // Các vạch cổ ngữ quanh dải ngoài
  for (let i = 0; i < 18; i += 1) {
    const a = (i * Math.PI) / 9;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 76, Math.sin(a) * 76);
    ctx.lineTo(Math.cos(a) * 90, Math.sin(a) * 90);
    ctx.stroke();
  }
  ctx.restore();

  // Viên kim cương cyan phát sáng viền vàng ở giữa phía dưới vòng tròn ma thuật
  drawDiamond(ctx, 0, 24, 9.5, 9.5, '#f2ca68', '#5c3c08', 1.4);
  drawDiamond(ctx, 0, 24, 6.2, 6.2, '#7ce6ff', '#e8fbff', 1);
  ctx.restore();

  // 4. Các phong thư nhỏ bay quanh & tia lấp lánh
  drawMiniEnvelope(
    ctx,
    -86 + Math.sin(time * 1.8) * 3.5,
    -24 + Math.cos(time * 2.1) * 4.5,
    -0.3 + Math.sin(time * 1.4) * 0.06,
    0.92,
    0.84
  );
  drawMiniEnvelope(
    ctx,
    98 + Math.cos(time * 1.7) * 3.5,
    18 + Math.sin(time * 2.2) * 4.5,
    -0.22 + Math.cos(time * 1.3) * 0.06,
    0.86,
    0.78
  );

  const s1 = 0.85 + 0.25 * Math.sin(time * 3.4);
  const s2 = 0.85 + 0.25 * Math.cos(time * 2.9);
  drawFourPointStar(ctx, 50, -34, 12 * s1, 3 * s1, '#bfeaff');
  drawFourPointStar(ctx, -118, -6, 8 * s2, 2.2 * s2, '#8cd0ff');
  drawFourPointStar(ctx, 130, 52, 6.5 * s1, 1.8 * s1, '#a6deff');

  // Dấu chấm than ở góc trên-phải
  ctx.save();
  ctx.translate(78, -22 + Math.sin(time * 3.0) * 3.2);
  ctx.rotate(0.2);
  ctx.shadowColor = 'rgba(110, 198, 255, 0.9)';
  ctx.shadowBlur = 14;
  const excGrad = ctx.createLinearGradient(0, -32, 0, 22);
  excGrad.addColorStop(0, '#ffffff');
  excGrad.addColorStop(0.65, '#d5ecff');
  excGrad.addColorStop(1, '#8cc8ff');
  ctx.fillStyle = excGrad;
  ctx.beginPath();
  ctx.moveTo(-7, -32);
  ctx.lineTo(8, -32);
  ctx.lineTo(4, 5);
  ctx.lineTo(-4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 16, 5.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Nhân vật Phù thủy Chibi (mũ nhọn uốn cong & áo choàng loe viền vàng)
  ctx.save();
  ctx.translate(0, bob);

  // Bóng đổ mềm dưới áo choàng trên vòng ma thuật
  ctx.fillStyle = 'rgba(4, 10, 32, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 53, 36, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Vạt áo choàng loe phía dưới với viền vàng
  const cloakGrad = ctx.createLinearGradient(-34, 12, 34, 54);
  cloakGrad.addColorStop(0, '#3668d4');
  cloakGrad.addColorStop(0.55, '#1d3e99');
  cloakGrad.addColorStop(1, '#0e2058');
  ctx.fillStyle = cloakGrad;
  ctx.beginPath();
  ctx.moveTo(-25, 14);
  ctx.bezierCurveTo(-31, 30, -40, 44, -44, 51);
  ctx.quadraticCurveTo(-22, 56, 0, 53);
  ctx.quadraticCurveTo(22, 56, 44, 50);
  ctx.bezierCurveTo(38, 42, 31, 30, 25, 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e8c474';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Mũ trùm phù thủy nhọn uốn cong về phía trên-trái (giống ảnh tham chiếu!)
  const hoodGrad = ctx.createLinearGradient(-56, -64, 38, 22);
  hoodGrad.addColorStop(0, '#5a8ef5');
  hoodGrad.addColorStop(0.35, '#3b6cd9');
  hoodGrad.addColorStop(0.75, '#1e429c');
  hoodGrad.addColorStop(1, '#10245e');
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  // Bắt đầu ở phần loe má trái
  ctx.moveTo(-43, 6);
  // Cạnh trái của mũ trùm đi lên chóp nhọn uốn cong
  ctx.bezierCurveTo(-40, -10, -34, -22, -32, -26);
  // Chóp mũ uốn cong sang trái & hướng xuống
  ctx.quadraticCurveTo(-47, -18, -57, -16);
  ctx.bezierCurveTo(-48, -28, -39, -38, -36, -54);
  // Đỉnh mũ uốn cong qua phía trên-phải
  ctx.bezierCurveTo(-30, -68, -6, -66, 12, -52);
  ctx.bezierCurveTo(36, -34, 44, -12, 42, 8);
  // Phần loe má phải & cạnh dưới của mũ trùm
  ctx.quadraticCurveTo(26, 26, 0, 27);
  ctx.quadraticCurveTo(-28, 26, -43, 6);
  ctx.closePath();
  ctx.fill();

  // Đường gân sáng nhẹ trên mũ trùm ở phía trên-trái
  ctx.strokeStyle = 'rgba(148, 202, 255, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-34, -50);
  ctx.bezierCurveTo(-20, -60, 4, -56, 22, -36);
  ctx.stroke();

  // Viền mũ trùm chóp tam giác màu vàng ôm lấy khuôn mặt tối
  const brimGrad = ctx.createLinearGradient(-42, -36, 42, 16);
  brimGrad.addColorStop(0, '#ffe8aa');
  brimGrad.addColorStop(0.5, '#d6a452');
  brimGrad.addColorStop(1, '#8c6222');
  ctx.fillStyle = brimGrad;
  ctx.beginPath();
  ctx.moveTo(-43, 6);
  ctx.bezierCurveTo(-34, -20, -16, -34, 0, -40);
  ctx.bezierCurveTo(18, -34, 34, -18, 42, 8);
  ctx.lineTo(35, 11);
  ctx.bezierCurveTo(26, -12, 14, -24, 0, -30);
  ctx.bezierCurveTo(-14, -24, -26, -12, -35, 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5c3c0e';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Khuôn mặt chìm trong bóng tối sâu bên trong mũ trùm
  ctx.fillStyle = '#070c24';
  ctx.beginPath();
  ctx.moveTo(-35, 8);
  ctx.bezierCurveTo(-26, -14, -14, -25, 0, -30);
  ctx.bezierCurveTo(14, -25, 26, -14, 35, 9);
  ctx.bezierCurveTo(28, 24, 14, 28, 0, 28);
  ctx.bezierCurveTo(-16, 28, -28, 24, -35, 8);
  ctx.closePath();
  ctx.fill();

  // Hai mắt hình vòng cung vui vẻ phát sáng cyan rực rỡ (^ ^)
  ctx.save();
  ctx.strokeStyle = '#8ef4ff';
  ctx.shadowColor = '#3ed4ff';
  ctx.shadowBlur = 14;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-11, -3, 7.6, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(13, -4, 7.6, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.restore();

  // Phong thư nghiêng được cầm phía trước
  ctx.save();
  ctx.translate(4, 24);
  ctx.rotate(-0.14);

  // Bóng đổ dưới phong thư
  ctx.save();
  ctx.shadowColor = 'rgba(4, 10, 32, 0.72)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  const envGrad = ctx.createLinearGradient(-34, -20, 34, 22);
  envGrad.addColorStop(0, '#f4f7ff');
  envGrad.addColorStop(0.55, '#d4e0fa');
  envGrad.addColorStop(1, '#9eb5e6');
  ctx.fillStyle = envGrad;
  drawRoundedRectPath(ctx, -35, -21, 70, 42, 4);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#8aa8e2';
  ctx.lineWidth = 1.4;
  drawRoundedRectPath(ctx, -35, -21, 70, 42, 4);
  ctx.stroke();

  // Các đường nắp phong thư (tam giác trên + nếp gấp dưới)
  ctx.strokeStyle = '#7e9ad4';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-33, -19);
  ctx.lineTo(0, 4);
  ctx.lineTo(33, -19);
  ctx.moveTo(-33, 19);
  ctx.lineTo(-10, -2);
  ctx.moveTo(33, 19);
  ctx.lineTo(10, -2);
  ctx.stroke();

  // Dấu sáp hình thoi cao màu vàng khắc Con mắt Ngàn Năm
  drawDiamond(ctx, 0, 2, 9.5, 13, '#f5ca64', '#6d4708', 1.4);
  drawCanonicalMillenniumEye(ctx, 0, 2, 5.8, {
    alpha: 1,
    glowIntensity: 0.45 + pulse * 0.4,
    withTriangle: false,
    strokeColor: '#5c3b04'
  });
  ctx.restore();

  // Tay áo trái & phải có cổ tay viền vàng + bàn tay đeo găng tròn cầm phong thư
  const hands = [
    { sx: -34, sy: 17, hx: -28, hy: 19, rot: -0.25 },
    { sx: 42, sy: 14, hx: 38, hy: 16, rot: 0.25 }
  ];
  for (const h of hands) {
    // Vòng cổ tay áo màu vàng
    ctx.save();
    ctx.translate(h.sx, h.sy);
    ctx.rotate(h.rot);
    ctx.fillStyle = '#e5be6a';
    ctx.strokeStyle = '#6b4810';
    ctx.lineWidth = 1.2;
    drawRoundedRectPath(ctx, -7, -9, 14, 18, 4);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Bàn tay đeo găng
    const handGrad = ctx.createRadialGradient(h.hx - 2, h.hy - 2, 1, h.hx, h.hy, 9);
    handGrad.addColorStop(0, '#5a94f5');
    handGrad.addColorStop(1, '#1d459e');
    ctx.fillStyle = handGrad;
    ctx.beginPath();
    ctx.arc(h.hx, h.hy, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#b4d4ff';
    ctx.lineWidth = 1.3;
    ctx.stroke();
  }

  ctx.restore();

  // 6. Dòng chú thích kèm đường trang trí đầu kim cương (đặt gọn bên dưới vòng tròn ma thuật)
  ctx.save();
  ctx.translate(0, 108);
  ctx.fillStyle = '#edf3ff';
  ctx.font = '600 17px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 6;
  ctx.fillText(caption, 0, 0);

  const textHalf = Math.min(120, ctx.measureText(caption).width * 0.5 + 18);
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(148, 186, 255, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-textHalf, 0);
  ctx.lineTo(-textHalf - 44, 0);
  ctx.moveTo(textHalf, 0);
  ctx.lineTo(textHalf + 44, 0);
  ctx.stroke();
  drawDiamond(ctx, -textHalf, 0, 4.5, 4.5, '#92c4ff', '#e0f0ff', 1);
  drawDiamond(ctx, textHalf, 0, 4.5, 4.5, '#92c4ff', '#e0f0ff', 1);
  ctx.restore();

  ctx.restore();
}

/**
 * Đôi cánh Vàng + Xanh Huyền Bí động vỗ lên xuống mượt mà.
 */
function drawFlappingWing(ctx, pivotX, pivotY, dir, flapAngle, flapOffsetY) {
  ctx.save();
  ctx.translate(pivotX, pivotY + flapOffsetY);
  ctx.scale(dir, 1);
  ctx.rotate(flapAngle);

  // Lông cánh chính màu vàng bên ngoài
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

  // Điểm nhấn lông vũ pha lê xanh huyền bí bên trong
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

function drawEnvelopeTabIcon(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#dcebff';
  drawRoundedRectPath(ctx, -13, -9, 26, 18, 2.5);
  ctx.fill();
  ctx.strokeStyle = '#2558b8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-12, -7.5);
  ctx.lineTo(0, 1.5);
  ctx.lineTo(12, -7.5);
  ctx.stroke();
  ctx.restore();
}

function drawGiftIcon(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#fff5dc';
  drawRoundedRectPath(ctx, -size * 0.45, -size * 0.15, size * 0.9, size * 0.62, 2);
  ctx.fill();
  drawRoundedRectPath(ctx, -size * 0.52, -size * 0.36, size * 1.04, size * 0.24, 2);
  ctx.fill();
  ctx.fillStyle = '#c88022';
  ctx.fillRect(-size * 0.1, -size * 0.36, size * 0.2, size * 0.83);
  ctx.strokeStyle = '#fff5dc';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(-size * 0.16, -size * 0.44, size * 0.15, size * 0.09, -0.35, 0, Math.PI * 2);
  ctx.ellipse(size * 0.16, -size * 0.44, size * 0.15, size * 0.09, 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function createMotes(count) {
  const list = [];
  for (let i = 0; i < count; i += 1) {
    list.push({
      x: (i * 0.371) % 1,
      y: (i * 0.619) % 1,
      speed: 0.015 + ((i * 17) % 13) * 0.0018,
      radius: 1 + (i % 3) * 0.7,
      phase: i * 1.3,
      gold: i % 5 === 0
    });
  }
  return list;
}

const MOTES = createMotes(26);

function drawMailboxStaticScene(ctx, w, h, state) {
  const { viewMode, hoveredBtn, canClaimAll, canClearAll, isSelectedClaimed } = state;
  ctx.clearRect(0, 0, w, h);

  const padX = 12;
  const headerTop = 20;
  const frameX = padX;
  const frameY = headerTop;
  const frameW = w - padX * 2;
  const frameH = h - headerTop - 10;

  // Bóng đổ (chỉ vẽ 1 lần vào cache tĩnh)
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  tracePoly(ctx, buildChamferRectPts(frameX, frameY, frameW, frameH, 14));
  ctx.fillStyle = '#071235';
  ctx.fill();
  ctx.restore();

  // Viền ngoài vàng kim loại
  const outerPts = buildChamferRectPts(frameX, frameY, frameW, frameH, 14);
  const rimGrad = ctx.createLinearGradient(frameX, frameY, frameX + frameW, frameY + frameH);
  rimGrad.addColorStop(0, '#ffe399');
  rimGrad.addColorStop(0.3, '#588cd8');
  rimGrad.addColorStop(0.5, '#d6a442');
  rimGrad.addColorStop(0.75, '#4c7fd0');
  rimGrad.addColorStop(1, '#f4cc72');
  tracePoly(ctx, outerPts);
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Nền xanh huyền bí đậm bên trong
  const innerX = frameX + 4;
  const innerY = frameY + 4;
  const innerW = frameW - 8;
  const innerH = frameH - 8;
  const innerPts = buildChamferRectPts(innerX, innerY, innerW, innerH, 11);
  const bgGrad = ctx.createRadialGradient(
    innerX + innerW * 0.6,
    innerY + innerH * 0.45,
    30,
    innerX + innerW * 0.55,
    innerY + innerH * 0.5,
    innerW * 0.85
  );
  bgGrad.addColorStop(0, '#143388');
  bgGrad.addColorStop(0.52, '#0c205c');
  bgGrad.addColorStop(1, '#061032');
  tracePoly(ctx, innerPts);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // Đường viền xanh phát sáng bên trong
  ctx.strokeStyle = 'rgba(108, 185, 255, 0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  const sidebarW = Math.round(innerW * 0.215);
  const sepX = innerX + sidebarW;

  // Cắt vùng bên trong cho thanh bên và hình mờ
  ctx.save();
  tracePoly(ctx, innerPts);
  ctx.clip();

  // Lớp phủ tối nhẹ cho thanh bên trái
  const sideGrad = ctx.createLinearGradient(innerX, innerY, sepX, innerY);
  sideGrad.addColorStop(0, 'rgba(4, 10, 34, 0.52)');
  sideGrad.addColorStop(1, 'rgba(10, 22, 62, 0.36)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(innerX, innerY, sidebarW, innerH);

  // Hình mờ vòng tròn ma thuật Con mắt Ngàn Năm ở thanh bên trái
  ctx.save();
  ctx.globalAlpha = 0.22;
  drawMagicCircle(ctx, innerX + sidebarW * 0.5, innerY + innerH * 0.56, sidebarW * 0.42, 0, {
    color: '#6ea8ff',
    glow: false
  });
  drawCanonicalMillenniumEye(ctx, innerX + sidebarW * 0.5, innerY + innerH * 0.56, sidebarW * 0.2, {
    alpha: 0.3,
    glowIntensity: 0.3,
    withTriangle: true,
    strokeColor: '#7eb6ff'
  });
  ctx.restore();

  // Hình mờ vòng tròn ma thuật nhẹ ở góc dưới-phải
  ctx.save();
  ctx.globalAlpha = 0.14;
  drawMagicCircle(ctx, innerX + innerW - 26, innerY + innerH - 18, 120, 0, {
    color: '#78b8ff',
    glow: false
  });
  ctx.restore();

  // Đường ngăn dọc của thanh bên có điểm nhấn phát sáng
  const sepGrad = ctx.createLinearGradient(0, innerY, 0, innerY + innerH);
  sepGrad.addColorStop(0, 'rgba(92, 168, 255, 0.2)');
  sepGrad.addColorStop(0.5, 'rgba(130, 206, 255, 0.8)');
  sepGrad.addColorStop(1, 'rgba(92, 168, 255, 0.2)');
  ctx.fillStyle = sepGrad;
  ctx.fillRect(sepX - 1, innerY, 2, innerH);
  ctx.restore();

  // CHỈ 1 Tab: "Hệ thống"
  const tabX = innerX + 12;
  const tabY = innerY + 26;
  const tabW = sidebarW - 24;
  const tabH = 44;
  const tabPts = buildChamferRectPts(tabX, tabY, tabW, tabH, 7);

  ctx.save();
  ctx.shadowColor = 'rgba(38, 148, 255, 0.65)';
  ctx.shadowBlur = 12;
  tracePoly(ctx, tabPts);
  const tabGrad = ctx.createLinearGradient(tabX, tabY, tabX, tabY + tabH);
  tabGrad.addColorStop(0, '#2a92ff');
  tabGrad.addColorStop(0.5, '#1562e6');
  tabGrad.addColorStop(1, '#0b3ca6');
  ctx.fillStyle = tabGrad;
  ctx.fill();
  ctx.restore();

  tracePoly(ctx, tabPts);
  ctx.strokeStyle = '#9cd8ff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  drawEnvelopeTabIcon(ctx, tabX + 34, tabY + tabH / 2);

  // Dấu chỉ hình thoi vàng bên phải cho tab đang hoạt động
  drawDiamond(ctx, tabX + tabW + 4, tabY + tabH / 2, 6.5, 6.5, '#ffd466', '#452b04', 1.2);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('Hệ thống', tabX + 58, tabY + tabH / 2 + 1);

  // Khu vực nội dung tĩnh
  const contentX = sepX + 3;
  const contentW = innerX + innerW - contentX;

  if (viewMode !== 'empty') {
    const listAreaW = Math.round(contentW * 0.57);
    const dividerX = contentX + listAreaW;

    // Đường chia dọc có khấc hình thoi
    ctx.strokeStyle = 'rgba(116, 178, 255, 0.35)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(dividerX, innerY + 24);
    ctx.lineTo(dividerX, innerY + 95);
    ctx.lineTo(dividerX + 6, innerY + 102);
    ctx.lineTo(dividerX, innerY + 109);
    ctx.lineTo(dividerX, innerY + innerH - 22);
    ctx.stroke();

    // Đường kẻ ngang phía dưới nằm trên các nút bấm
    const bottomBarY = innerY + innerH - 64;
    const hrGrad = ctx.createLinearGradient(contentX + 18, 0, dividerX - 18, 0);
    hrGrad.addColorStop(0, 'rgba(140, 185, 255, 0.05)');
    hrGrad.addColorStop(0.5, 'rgba(140, 200, 255, 0.55)');
    hrGrad.addColorStop(1, 'rgba(140, 185, 255, 0.05)');
    ctx.fillStyle = hrGrad;
    ctx.fillRect(contentX + 18, bottomBarY, listAreaW - 36, 1.5);

    const btnH = 34;
    const btnY = innerY + innerH - 50;
    const btnW = 122;
    const gap = 14;
    const clearX = dividerX - 24 - btnW * 2 - gap;
    const claimAllX = dividerX - 24 - btnW;

    // Nút: Xóa tất cả
    ctx.save();
    if (!canClearAll) ctx.globalAlpha = 0.52;
    drawRoundedRectPath(ctx, clearX, btnY, btnW, btnH, 4);
    const blueGrad = ctx.createLinearGradient(clearX, btnY, clearX, btnY + btnH);
    blueGrad.addColorStop(0, hoveredBtn === 'clear' ? '#4f8eff' : '#2f6ee0');
    blueGrad.addColorStop(1, hoveredBtn === 'clear' ? '#2452b3' : '#163c94');
    ctx.fillStyle = blueGrad;
    ctx.fill();
    ctx.strokeStyle = '#8ec8ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Xóa tất cả', clearX + btnW / 2, btnY + btnH / 2 + 1);
    ctx.restore();

    // Nút: Nhận nhanh
    ctx.save();
    if (!canClaimAll) ctx.globalAlpha = 0.52;
    drawRoundedRectPath(ctx, claimAllX, btnY, btnW, btnH, 4);
    const goldGrad = ctx.createLinearGradient(claimAllX, btnY, claimAllX, btnY + btnH);
    goldGrad.addColorStop(0, hoveredBtn === 'claimAll' ? '#ffd76b' : '#eab342');
    goldGrad.addColorStop(1, hoveredBtn === 'claimAll' ? '#c88118' : '#a86712');
    ctx.fillStyle = goldGrad;
    ctx.fill();
    ctx.strokeStyle = '#ffebb0';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    drawGiftIcon(ctx, claimAllX + 20, btnY + btnH / 2, 14);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Nhận nhanh', claimAllX + btnW / 2 + 9, btnY + btnH / 2 + 1);
    ctx.restore();

    const rightCenterX = dividerX + (innerX + innerW - dividerX) * 0.5;
    if (viewMode !== 'list') {
      ctx.fillStyle = '#eef4ff';
      ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Hệ thống', rightCenterX, innerY + 34);

      const detailHr = ctx.createLinearGradient(dividerX + 24, 0, innerX + innerW - 24, 0);
      detailHr.addColorStop(0, 'rgba(140, 185, 255, 0.05)');
      detailHr.addColorStop(0.5, 'rgba(165, 210, 255, 0.5)');
      detailHr.addColorStop(1, 'rgba(140, 185, 255, 0.05)');
      ctx.fillStyle = detailHr;
      ctx.fillRect(dividerX + 24, innerY + 54, innerX + innerW - dividerX - 48, 1);

      const claimW = 132;
      const claimX = rightCenterX - claimW / 2;
      ctx.save();
      drawRoundedRectPath(ctx, claimX, btnY, claimW, btnH, 4);
      if (isSelectedClaimed) {
        ctx.fillStyle = 'rgba(42, 62, 114, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(130, 168, 228, 0.45)';
      } else {
        const singleGold = ctx.createLinearGradient(claimX, btnY, claimX, btnY + btnH);
        singleGold.addColorStop(0, hoveredBtn === 'claimOne' ? '#ffd76b' : '#eab342');
        singleGold.addColorStop(1, hoveredBtn === 'claimOne' ? '#c88118' : '#a86712');
        ctx.fillStyle = singleGold;
        ctx.fill();
        ctx.strokeStyle = '#ffebb0';
      }
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = isSelectedClaimed ? '#b5c3e6' : '#ffffff';
      ctx.font = '600 14px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isSelectedClaimed ? 'Đã nhận' : 'Nhận', claimX + claimW / 2, btnY + btnH / 2 + 1);
      ctx.restore();
    }
  }

  // Các góc trang trí mạ vàng
  ctx.save();
  ctx.strokeStyle = '#ffd978';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(frameX + 2, frameY + 34);
  ctx.lineTo(frameX + 2, frameY + 12);
  ctx.lineTo(frameX + 12, frameY + 2);
  ctx.lineTo(frameX + 42, frameY + 2);
  ctx.stroke();
  ctx.restore();

  // Huy chương vàng Con mắt Ngàn Năm ở giữa phía dưới
  const medCx = frameX + frameW * 0.5;
  const medCy = frameY + frameH - 2;
  const medPts = [
    [medCx - 34, medCy],
    [medCx, medCy - 14],
    [medCx + 34, medCy],
    [medCx, medCy + 11]
  ];
  tracePoly(ctx, medPts);
  const medGrad = ctx.createLinearGradient(medCx - 34, medCy - 14, medCx + 34, medCy + 11);
  medGrad.addColorStop(0, '#ffd878');
  medGrad.addColorStop(0.5, '#194299');
  medGrad.addColorStop(1, '#ffd878');
  ctx.fillStyle = medGrad;
  ctx.fill();
  ctx.strokeStyle = '#ffe59c';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawCanonicalMillenniumEye(ctx, medCx, medCy - 1, 7.5, {
    alpha: 1,
    glowIntensity: 0.65,
    withTriangle: true,
    strokeColor: '#ffe89a'
  });

  // Nút đóng màu đỏ viền vàng ở góc trên-phải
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

function drawMailboxDynamicOverlay(ctx, w, h, state, time) {
  const { viewMode } = state;
  const padX = 12;
  const headerTop = 20;
  const frameX = padX;
  const frameY = headerTop;
  const frameW = w - padX * 2;
  const frameH = h - headerTop - 10;
  const innerX = frameX + 4;
  const innerY = frameY + 4;
  const innerW = frameW - 8;
  const innerH = frameH - 8;
  const sidebarW = Math.round(innerW * 0.215);
  const sepX = innerX + sidebarW;
  const contentX = sepX + 3;
  const contentW = innerX + innerW - contentX;

  // Các hạt sáng huyền bí trôi nổi động (giới hạn trong vùng nội dung)
  ctx.save();
  for (const mote of MOTES) {
    const my = ((mote.y - time * mote.speed) % 1 + 1) % 1;
    const mx = mote.x + Math.sin(time * 0.9 + mote.phase) * 0.012;
    const alpha = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(time * 2.2 + mote.phase));
    ctx.fillStyle = mote.gold
      ? `rgba(255, 220, 128, ${alpha})`
      : `rgba(130, 210, 255, ${alpha})`;
    ctx.beginPath();
    ctx.arc(innerX + mx * innerW, innerY + my * innerH, mote.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (viewMode === 'empty') {
    const centerX = contentX + contentW * 0.5;
    const centerY = innerY + innerH * 0.44;
    drawArcaneMailboxMascot(ctx, centerX, centerY, 1.06, time, 'Bạn chưa có thư nào!');
  } else if (viewMode === 'list') {
    const listAreaW = Math.round(contentW * 0.57);
    const dividerX = contentX + listAreaW;
    const rightCenterX = dividerX + (innerX + innerW - dividerX) * 0.5;
    const rightCenterY = innerY + innerH * 0.44;
    drawArcaneMailboxMascot(ctx, rightCenterX, rightCenterY, 0.88, time, 'Ấn vào thư để xem');
  }

  // Phần đầu trên cùng: Đôi cánh Vàng–Xanh đang vỗ + Bảng tiêu đề "Thư"
  const headerCx = frameX + frameW / 2;
  const headerCy = frameY + 2;
  const flapAngle = Math.sin(time * 2.8) * 0.085;
  const flapOffsetY = -Math.sin(time * 2.8) * 2.5;
  drawFlappingWing(ctx, headerCx - 98, headerCy, -1, flapAngle, flapOffsetY);
  drawFlappingWing(ctx, headerCx + 98, headerCy, 1, flapAngle, flapOffsetY);

  const plaquePts = buildChamferRectPts(headerCx - 104, headerCy - 17, 208, 34, 13);
  tracePoly(ctx, plaquePts);
  const plaqueGrad = ctx.createLinearGradient(0, headerCy - 17, 0, headerCy + 17);
  plaqueGrad.addColorStop(0, '#0a2066');
  plaqueGrad.addColorStop(0.5, '#1554cc');
  plaqueGrad.addColorStop(1, '#092266');
  ctx.fillStyle = plaqueGrad;
  ctx.fill();
  ctx.strokeStyle = '#f2cc6c';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  drawDiamond(ctx, headerCx, headerCy + 17, 6.5, 6.5, '#92e2ff', '#ffffff', 1.1);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Thư', headerCx, headerCy);
}

export default function MailboxCanvas({
  viewMode,
  hoveredBtn = null,
  canClaimAll = false,
  canClearAll = false,
  isSelectedClaimed = false
}) {
  const hostRef = useRef(null);
  const stateRef = useRef({
    viewMode,
    hoveredBtn,
    canClaimAll,
    canClearAll,
    isSelectedClaimed
  });

  stateRef.current = {
    viewMode,
    hoveredBtn,
    canClaimAll,
    canClearAll,
    isSelectedClaimed
  };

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
    const staticCanvas = document.createElement('canvas');
    const staticCtx = staticCanvas.getContext('2d');
    let lastStaticKey = '';
    const startTime = performance.now();
    let lastRenderAt = 0;

    const drawFrame = (now, force = false) => {
      if (disposed || !renderer || !scene || !camera || !texture) return;
      if (!force && lastRenderAt && (now - lastRenderAt) < 40) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      lastRenderAt = now;
      const w = Math.max(320, Math.round(host.clientWidth || 920));
      const h = Math.max(240, Math.round(host.clientHeight || 540));
      const dpr = 1;
      const s = stateRef.current;
      const staticKey = `${w}x${h}:${s.viewMode}:${s.hoveredBtn}:${s.canClaimAll}:${s.canClearAll}:${s.isSelectedClaimed}`;

      if (surfaceCanvas.width !== w || surfaceCanvas.height !== h) {
        surfaceCanvas.width = w;
        surfaceCanvas.height = h;
        staticCanvas.width = w;
        staticCanvas.height = h;
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = h / 2;
        camera.bottom = -h / 2;
        camera.updateProjectionMatrix();
        mesh.scale.set(w, h, 1);
      }

      if (staticKey !== lastStaticKey) {
        lastStaticKey = staticKey;
        drawMailboxStaticScene(staticCtx, w, h, s);
      }

      const elapsed = (now - startTime) * 0.001;
      surfaceCtx.clearRect(0, 0, w, h);
      surfaceCtx.drawImage(staticCanvas, 0, 0, w, h);
      drawMailboxDynamicOverlay(surfaceCtx, w, h, s, elapsed);

      texture.needsUpdate = true;
      renderer.render(scene, camera);

      rafId = requestAnimationFrame(drawFrame);
    };

    import(/* @vite-ignore */ resolveThreeUrl())
      .then((THREE) => {
        if (disposed || !host) return;
        const w = Math.max(320, Math.round(host.clientWidth || 920));
        const h = Math.max(240, Math.round(host.clientHeight || 540));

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

  return <div ref={hostRef} className="mailbox-modal__canvas" aria-hidden="true" />;
}
