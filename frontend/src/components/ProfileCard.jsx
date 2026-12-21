import React, { useEffect, useRef } from 'react';
import {
  buildOctagonPts,
  drawCanonicalMillenniumEye,
  drawLaurelMedallion,
  drawMagicCircle,
  resolveThreeUrl,
  tracePoly,
  tracePolyHole
} from '../renderers/millenniumCanvas.js';

function drawAvatarBackdrop(ctx, ax, ay, rx, ry, ch, time) {
  const innerPts = buildOctagonPts(ax, ay, rx - ch * 0.38, ry - ch * 0.38, ch * 0.72);

  ctx.save();
  tracePoly(ctx, innerPts);
  ctx.clip();

  // Nền tỏa tròn từ xanh chàm hoàng gia đậm -> tím huyền bí
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.1);
  const bg = ctx.createRadialGradient(ax, ay * 0.96, 2, ax, ay, rx * 1.18);
  bg.addColorStop(0, `rgba(116, 64, 214, ${0.9 + pulse * 0.08})`);
  bg.addColorStop(0.42, '#341e7e');
  bg.addColorStop(0.8, '#17154a');
  bg.addColorStop(1, '#090b28');
  ctx.fillStyle = bg;
  ctx.fillRect(ax - rx, ay - ry, rx * 2, ry * 2);

  // Vòng tròn ma thuật huyền bí xoay chậm phía sau chân dung nhân vật
  drawMagicCircle(ctx, ax, ay * 0.98, rx * 0.66, time * 0.22, 0.32 + pulse * 0.1, '#a994ff');

  // Hình bóng Con mắt Ngàn Năm (Eye of Wdjat) mờ phía bên trái quầng sáng ma thuật
  drawCanonicalMillenniumEye(ctx, ax - rx * 0.44, ay - ry * 0.14, rx * 0.18, {
    alpha: 0.2 + pulse * 0.08,
    glowIntensity: 0,
    withTriangle: false,
    strokeColor: '#c8b8ff'
  });

  // Viền tối tụ nhẹ vào trong
  const vignette = ctx.createRadialGradient(ax, ay, rx * 0.3, ax, ay, rx * 1.05);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(3, 6, 22, 0.56)');
  ctx.fillStyle = vignette;
  ctx.fillRect(ax - rx, ay - ry, rx * 2, ry * 2);

  ctx.restore();
}

function drawBannerLayer(ctx, w, h, ax, rx, ay, ry, progress, hovered, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
  const bx0 = ax + rx * 0.68;
  const bx1 = w - 8;
  const by0 = h * 0.175;
  const by1 = h * 0.86;
  const noseW = h * 0.16;

  // Hình dáng cánh ngoài của biểu ngữ khớp Ảnh tham chiếu 2
  const bodyPts = [
    [bx0, by0 + h * 0.035],
    [bx0 + (bx1 - bx0) * 0.34, by0 + h * 0.035],
    [bx0 + (bx1 - bx0) * 0.39, by0],
    [bx1 - noseW * 1.15, by0],
    [bx1 - noseW * 0.45, by0 + h * 0.15],
    [bx1, (by0 + by1) * 0.52],
    [bx1 - noseW * 0.45, by1 - h * 0.09],
    [bx1 - noseW * 1.2, by1],
    [bx0, by1]
  ];

  // Hào quang tối bên ngoài & ánh sáng xanh đổ bóng nhẹ
  ctx.save();
  ctx.shadowColor = hovered ? 'rgba(92, 198, 255, 0.7)' : 'rgba(20, 88, 198, 0.5)';
  ctx.shadowBlur = hovered ? 14 : 9;
  tracePoly(ctx, bodyPts);
  ctx.fillStyle = '#071336';
  ctx.fill();
  ctx.restore();

  // Nền biểu ngữ xanh navy hoàng gia đậm
  tracePoly(ctx, bodyPts);
  const navyGrad = ctx.createLinearGradient(bx0, by0, bx1, by1);
  navyGrad.addColorStop(0, '#0a1c4d');
  navyGrad.addColorStop(0.55, '#102d73');
  navyGrad.addColorStop(1, '#07143b');
  ctx.fillStyle = navyGrad;
  ctx.fill();

  // Họa tiết cắt bên trong: hoa văn cổ đại, hình mờ Con mắt Ngàn Năm, đường chia laser
  ctx.save();
  tracePoly(ctx, bodyPts);
  ctx.clip();

  // Dải chữ tượng hình cổ đại lấp lánh nhẹ ở trên & dưới
  ctx.fillStyle = 'rgba(90, 178, 255, 0.07)';
  ctx.fillRect(bx0, by0, bx1 - bx0, h * 0.09);
  ctx.fillRect(bx0, by1 - h * 0.09, bx1 - bx0, h * 0.09);

  ctx.strokeStyle = 'rgba(130, 205, 255, 0.14)';
  ctx.lineWidth = 1;
  for (let gx = bx0 + 18; gx < bx1 - 14; gx += 14) {
    ctx.beginPath();
    ctx.moveTo(gx, by0 + 4);
    ctx.lineTo(gx + 5, by0 + 4);
    ctx.moveTo(gx + 2, by1 - 5);
    ctx.lineTo(gx + 8, by1 - 5);
    ctx.stroke();
  }

  // Hình mờ dây chuyền Con mắt Ngàn Năm bên phải (nhấp nhô nhẹ)
  const wmX = w * 0.815;
  const wmY = h * 0.41;
  drawCanonicalMillenniumEye(ctx, wmX, wmY, h * 0.125, {
    alpha: 0.15 + pulse * 0.06,
    glowIntensity: 0,
    withTriangle: true,
    strokeColor: '#8dbaff',
    fillPupil: false
  });

  // Tia sáng cyan phát sáng nằm ngang ngăn cách Tên người chơi và thanh EXP
  const beamY = h * 0.51;
  const beamX0 = ax + rx * 0.92;
  const beamX1 = bx1 - noseW * 0.95;
  const beamGrad = ctx.createLinearGradient(beamX0, beamY, beamX1, beamY);
  beamGrad.addColorStop(0, 'rgba(72, 198, 255, 0)');
  beamGrad.addColorStop(0.18, 'rgba(136, 232, 255, 0.92)');
  beamGrad.addColorStop(0.55, '#e8fbff');
  beamGrad.addColorStop(0.88, 'rgba(90, 196, 255, 0.72)');
  beamGrad.addColorStop(1, 'rgba(72, 198, 255, 0)');
  ctx.strokeStyle = beamGrad;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(beamX0, beamY);
  ctx.lineTo(beamX1, beamY);
  ctx.stroke();

  // Tia sáng lấp lánh chạy dọc theo đường chia laser cyan
  const glintPos = beamX0 + (((time * 0.32) % 1.4) - 0.2) * (beamX1 - beamX0);
  const glintGrad = ctx.createLinearGradient(glintPos - 28, beamY, glintPos + 28, beamY);
  glintGrad.addColorStop(0, 'rgba(255,255,255,0)');
  glintGrad.addColorStop(0.5, 'rgba(255,255,255,0.95)');
  glintGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = glintGrad;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(Math.max(beamX0, glintPos - 28), beamY);
  ctx.lineTo(Math.min(beamX1, glintPos + 28), beamY);
  ctx.stroke();

  ctx.restore();

  // Phần vai vát tím-violet phía trên + thanh giáp vàng bậc thang phía trên
  const purpleTab = [
    [bx0, by0 + h * 0.02],
    [bx0 + (bx1 - bx0) * 0.35, by0 + h * 0.02],
    [bx0 + (bx1 - bx0) * 0.31, by0 + h * 0.078],
    [bx0, by0 + h * 0.078]
  ];
  tracePoly(ctx, purpleTab);
  const purpGrad = ctx.createLinearGradient(bx0, by0, bx0 + 80, by0 + 10);
  purpGrad.addColorStop(0, '#6a42b8');
  purpGrad.addColorStop(1, '#9d74eb');
  ctx.fillStyle = purpGrad;
  ctx.fill();

  const goldRailTop = [
    [bx0 + (bx1 - bx0) * 0.33, by0 + h * 0.028],
    [bx0 + (bx1 - bx0) * 0.38, by0 - 0.5],
    [bx1 - noseW * 1.15, by0 - 0.5],
    [bx1 - noseW * 0.95, by0 + h * 0.048],
    [bx0 + (bx1 - bx0) * 0.39, by0 + h * 0.048],
    [bx0 + (bx1 - bx0) * 0.34, by0 + h * 0.075]
  ];
  tracePoly(ctx, goldRailTop);
  const railGold = ctx.createLinearGradient(bx0, by0, bx1, by0);
  railGold.addColorStop(0, '#e3ae42');
  railGold.addColorStop(0.45, '#fff0a4');
  railGold.addColorStop(0.85, '#ce8e24');
  railGold.addColorStop(1, '#ffe694');
  ctx.fillStyle = railGold;
  ctx.fill();

  // Mũi giáp bậc thang cực phải & chóp cánh tím góc dưới-phải
  const noseArmor = [
    [bx1 - noseW * 1.05, by0 + h * 0.02],
    [bx1 - noseW * 0.42, by0 + h * 0.14],
    [bx1 + 1, (by0 + by1) * 0.52],
    [bx1 - noseW * 0.42, by1 - h * 0.08],
    [bx1 - noseW * 1.15, by1 + 1],
    [bx1 - noseW * 1.32, by1 - h * 0.045],
    [bx1 - noseW * 0.56, by1 - h * 0.11],
    [bx1 - noseW * 0.16, (by0 + by1) * 0.52],
    [bx1 - noseW * 0.56, by0 + h * 0.17],
    [bx1 - noseW * 1.18, by0 + h * 0.055]
  ];
  tracePoly(ctx, noseArmor);
  ctx.fillStyle = railGold;
  ctx.fill();

  const purpleWingTip = [
    [bx1 - noseW * 1.02, by1 + 0.5],
    [bx1 - noseW * 0.36, by1 - h * 0.06],
    [bx1 - noseW * 0.48, by1 + h * 0.055],
    [bx1 - noseW * 1.18, by1 + h * 0.055]
  ];
  tracePoly(ctx, purpleWingTip);
  ctx.fillStyle = '#8b63de';
  ctx.fill();

  // Thanh giáp vàng kim loại phía dưới với 3 khe thông khí vát chéo
  const botGoldRail = [
    [bx0, by1 - h * 0.052],
    [bx1 - noseW * 1.18, by1 - h * 0.052],
    [bx1 - noseW * 1.12, by1 + 1.5],
    [bx0, by1 + 1.5]
  ];
  tracePoly(ctx, botGoldRail);
  ctx.fillStyle = railGold;
  ctx.fill();

  for (let v = 0; v < 3; v += 1) {
    const vx = ax + rx * 1.16 + v * 7;
    ctx.beginPath();
    ctx.moveTo(vx, by1 - h * 0.052);
    ctx.lineTo(vx + 3, by1 - h * 0.052);
    ctx.lineTo(vx + 0.5, by1 + 1.5);
    ctx.lineTo(vx - 2.5, by1 + 1.5);
    ctx.closePath();
    ctx.fillStyle = '#1b1104';
    ctx.fill();
  }

  // Đường viền mảnh màu cyan bên trong dọc mép ngoài của cánh xanh navy
  tracePoly(ctx, bodyPts);
  ctx.strokeStyle = hovered ? 'rgba(135, 228, 255, 0.72)' : 'rgba(84, 178, 255, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Khung vàng vát góc của thanh EXP & phần lõi plasma đầy năng lượng
  const lvCx = w * 0.876;
  const lvCy = h * 0.675;
  const lvR = h * 0.185;
  const barX0 = ax + rx * 0.94;
  const barX1 = lvCx - lvR * 0.55;
  const barH = h * 0.165;
  const barY0 = lvCy - barH * 0.5;
  const barY1 = lvCy + barH * 0.5;
  const barTip = barH * 0.44;

  const barOuterPts = [
    [barX0, lvCy],
    [barX0 + barTip, barY0],
    [barX1, barY0],
    [barX1, barY1],
    [barX0 + barTip, barY1]
  ];
  const barInnerPts = [
    [barX0 + 3, lvCy],
    [barX0 + barTip + 2, barY0 + 2.5],
    [barX1, barY0 + 2.5],
    [barX1, barY1 - 2.5],
    [barX0 + barTip + 2, barY1 - 2.5]
  ];

  // Khung vàng ngoài của thanh EXP
  tracePoly(ctx, barOuterPts);
  const expFrameGrad = ctx.createLinearGradient(barX0, barY0, barX0, barY1);
  expFrameGrad.addColorStop(0, '#ffe99c');
  expFrameGrad.addColorStop(0.5, '#d6972b');
  expFrameGrad.addColorStop(1, '#f4c85a');
  ctx.fillStyle = expFrameGrad;
  ctx.fill();

  // Rãnh lõm tối bên trong
  tracePoly(ctx, barInnerPts);
  ctx.fillStyle = '#05102b';
  ctx.fill();

  // Phần lõi EXP plasma cyan-điện đang phát sáng
  const ratio = Math.max(0, Math.min(1, progress / 100));
  if (ratio > 0) {
    ctx.save();
    tracePoly(ctx, barInnerPts);
    ctx.clip();

    const fillW = Math.max(6, (barX1 - barX0) * ratio);
    const fillGrad = ctx.createLinearGradient(barX0, barY0, barX0, barY1);
    fillGrad.addColorStop(0, '#a6f9ff');
    fillGrad.addColorStop(0.32, '#2bc4ff');
    fillGrad.addColorStop(0.75, '#097ee0');
    fillGrad.addColorStop(1, '#1cb4ff');
    ctx.fillStyle = fillGrad;
    ctx.fillRect(barX0, barY0, fillW, barH);

    // Điểm sáng phản quang phía trên bên trong thanh cyan lỏng
    ctx.fillStyle = 'rgba(230, 253, 255, 0.58)';
    ctx.fillRect(barX0, barY0 + 2.5, fillW, Math.max(2, barH * 0.22));

    // Sóng năng lượng chéo chảy bên trong thanh EXP
    const waveX = barX0 + (((time * 0.55) % 1.5) - 0.25) * fillW;
    const waveGrad = ctx.createLinearGradient(waveX - 24, barY0, waveX + 24, barY1);
    waveGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    waveGrad.addColorStop(0.5, 'rgba(220, 252, 255, 0.62)');
    waveGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = waveGrad;
    ctx.fillRect(barX0, barY0, fillW, barH);

    // Tia sáng ở đầu mép thanh tiến trình
    if (ratio > 0.03 && ratio < 0.99) {
      const tipX = barX0 + fillW;
      ctx.fillStyle = 'rgba(235, 255, 255, 0.9)';
      ctx.fillRect(tipX - 2, barY0 + 2, 2.5, barH - 4);
    }

    ctx.restore();
  }

  // Vòng huy chương vòng nguyệt quế vàng cho cấp độ người chơi
  ctx.save();
  // Mũi nhọn vàng nhỏ bên phải huy chương
  ctx.beginPath();
  ctx.moveTo(lvCx + lvR * 0.86, lvCy - lvR * 0.26);
  ctx.lineTo(lvCx + lvR * 1.24, lvCy);
  ctx.lineTo(lvCx + lvR * 0.86, lvCy + lvR * 0.26);
  ctx.closePath();
  ctx.fillStyle = '#f8d264';
  ctx.fill();
  drawLaurelMedallion(ctx, lvCx, lvCy, lvR, time);
  ctx.restore();
}

function drawAvatarForegroundBezel(ctx, ax, ay, rx, ry, ch, h, time) {
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
  const outerPts = buildOctagonPts(ax, ay, rx, ry, ch);
  const midPts = buildOctagonPts(ax, ay, rx - ch * 0.22, ry - ch * 0.22, ch * 0.84);
  const innerPts = buildOctagonPts(ax, ay, rx - ch * 0.4, ry - ch * 0.4, ch * 0.72);

  // Các giá đỡ giáp kim loại bậc thang bên trái nhô gọn ra ngoài mép dọc trái
  const lx = ax - rx;
  const wingArmorPts = [
    [lx + 2, ay - ry * 0.56],
    [lx - 6, ay - ry * 0.46],
    [lx - 6, ay - ry * 0.14],
    [lx - 2, ay - ry * 0.06],
    [lx - 2, ay + ry * 0.14],
    [lx - 6, ay + ry * 0.22],
    [lx - 6, ay + ry * 0.58],
    [lx + 2, ay + ry * 0.68]
  ];
  tracePoly(ctx, wingArmorPts);
  const wingGrad = ctx.createLinearGradient(lx - 6, ay - ry, lx + 2, ay + ry);
  wingGrad.addColorStop(0, '#ffe896');
  wingGrad.addColorStop(0.45, '#be8422');
  wingGrad.addColorStop(0.8, '#ffde7d');
  wingGrad.addColorStop(1, '#85520d');
  ctx.fillStyle = wingGrad;
  ctx.fill();
  ctx.strokeStyle = '#241403';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Đổ bóng tối bên ngoài chỉ dưới vòng bát giác (dùng tracePolyHole để chân dung bên trong giữ nguyên trong suốt!)
  ctx.save();
  tracePolyHole(ctx, outerPts, innerPts);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 9;
  ctx.fillStyle = '#734b12';
  ctx.fill('evenodd');
  ctx.restore();

  // Viền bát giác vàng kim loại nhiều mặt vát
  ctx.save();
  tracePolyHole(ctx, outerPts, innerPts);

  const goldGrad = ctx.createLinearGradient(ax - rx, ay - ry, ax + rx, ay + ry);
  goldGrad.addColorStop(0, '#fff2b6');
  goldGrad.addColorStop(0.28, '#e3aa38');
  goldGrad.addColorStop(0.52, '#9a6012');
  goldGrad.addColorStop(0.75, '#f6cc5c');
  goldGrad.addColorStop(1, '#fff2b8');
  ctx.fillStyle = goldGrad;
  ctx.fill('evenodd');

  // Ánh lướt chéo động dọc theo vòng bát giác vàng
  ctx.clip('evenodd');
  const glintSweep = (((time * 0.28) % 2.4) - 0.7) * (rx * 2.6);
  const glint = ctx.createLinearGradient(
    ax + glintSweep - 24,
    ay - ry,
    ax + glintSweep + 24,
    ay + ry
  );
  glint.addColorStop(0, 'rgba(255,255,255,0)');
  glint.addColorStop(0.5, 'rgba(255, 250, 220, 0.65)');
  glint.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glint;
  ctx.fillRect(ax - rx - 8, ay - ry - 8, rx * 2 + 16, ry * 2 + 16);
  ctx.restore();

  // Viền trang trí vát màu tím-thạch anh góc trên-trái khớp Ảnh tham chiếu 2
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax - rx * 0.64, ay - ry);
  ctx.lineTo(ax + rx * 0.08, ay - ry);
  ctx.lineTo(ax, ay - ry + ch * 0.24);
  ctx.lineTo(ax - rx * 0.56, ay - ry + ch * 0.24);
  ctx.lineTo(ax - rx + ch * 0.24, ay - ry + ch * 0.64);
  ctx.lineTo(ax - rx, ay - ry + ch * 0.54);
  ctx.closePath();
  const amethystGrad = ctx.createLinearGradient(ax - rx, ay - ry, ax, ay - ry + ch);
  amethystGrad.addColorStop(0, '#a375ff');
  amethystGrad.addColorStop(1, '#5830a8');
  ctx.fillStyle = amethystGrad;
  ctx.fill();
  ctx.restore();

  // Bậc vàng sắc nét bên trong & các nét nhấn sáng rực
  tracePoly(ctx, midPts);
  ctx.strokeStyle = 'rgba(42, 22, 4, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  tracePoly(ctx, innerPts);
  ctx.strokeStyle = '#ffeba0';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  tracePoly(ctx, outerPts);
  ctx.strokeStyle = 'rgba(255, 240, 178, 0.85)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Huy hiệu Con mắt Ngàn Năm hình lục giác-kim cương ở giữa phía dưới
  const crx = h * 0.16;
  const cry = h * 0.115;
  const cy = Math.min(h - cry - 2, ay + ry + cry * 0.08);
  const crestOuter = [
    [ax - crx * 0.52, cy - cry],
    [ax + crx * 0.52, cy - cry],
    [ax + crx, cy],
    [ax + crx * 0.52, cy + cry],
    [ax - crx * 0.52, cy + cry],
    [ax - crx, cy]
  ];
  const crestInner = [
    [ax - crx * 0.44, cy - cry * 0.74],
    [ax + crx * 0.44, cy - cry * 0.74],
    [ax + crx * 0.78, cy],
    [ax + crx * 0.44, cy + cry * 0.74],
    [ax - crx * 0.44, cy + cry * 0.74],
    [ax - crx * 0.78, cy]
  ];

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = 5;
  tracePoly(ctx, crestOuter);
  ctx.fillStyle = '#f5cc5b';
  ctx.fill();
  ctx.restore();

  tracePoly(ctx, crestOuter);
  ctx.strokeStyle = '#331c03';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  tracePoly(ctx, crestInner);
  ctx.fillStyle = '#1b1444';
  ctx.fill();
  ctx.strokeStyle = '#ffd974';
  ctx.lineWidth = 1;
  ctx.stroke();

  drawCanonicalMillenniumEye(ctx, ax, cy + cry * 0.04, cry * 0.44, {
    alpha: 0.98,
    glowIntensity: 0.55 + pulse * 0.45,
    withTriangle: false,
    strokeColor: '#ffe078'
  });
}

export default function ProfileCard({
  userName,
  characterImage,
  level = 1,
  progressPercent = 0,
  active = true,
  className = '',
  interactive = true
}) {
  const rootRef = useRef(null);
  const bgCanvasRef = useRef(null);
  const fgCanvasRef = useRef(null);
  const webglHostRef = useRef(null);
  const hoverRef = useRef(false);
  const progressRef = useRef(progressPercent);

  useEffect(() => {
    progressRef.current = Number(progressPercent) || 0;
  }, [progressPercent]);

  // Nền Canvas 2D đồng bộ + viền khung + hiệu ứng EXP/huy hiệu động
  useEffect(() => {
    if (!active) return undefined;
    const root = rootRef.current;
    const bgCanvas = bgCanvasRef.current;
    const fgCanvas = fgCanvasRef.current;
    if (!root || !bgCanvas || !fgCanvas) return undefined;
    const bgCtx = bgCanvas.getContext('2d');
    const fgCtx = fgCanvas.getContext('2d');
    if (!bgCtx || !fgCtx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;

    const draw = (now) => {
      if (disposed) return;
      const rect = root.getBoundingClientRect();
      const w = Math.max(210, Math.round(rect.width || 388));
      const h = Math.max(65, Math.round(rect.height || 120));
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
      const ax = h * 0.5;
      const ay = h * 0.458;
      const rx = h * 0.405;
      const ry = h * 0.405;
      const ch = h * 0.118;

      drawBannerLayer(bgCtx, w, h, ax, rx, ay, ry, progressRef.current, hoverRef.current, t);
      drawAvatarBackdrop(bgCtx, ax, ay, rx, ry, ch, t);
      drawAvatarForegroundBezel(fgCtx, ax, ay, rx, ry, ch, h, t);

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

  // Hạt bụi sáng vàng & cyan-điện bằng Three.js WebGL + ánh hologram nhẹ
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
        const width = Math.max(210, Math.round(rect.width || 388));
        const height = Math.max(65, Math.round(rect.height || 120));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
        camera.position.set(0, 0, 4.4);

        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'low-power'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'pcard__webgl-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const count = 42;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * 4.6;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 1.45;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
          seeds[i * 3] = 0.24 + Math.random() * 0.45;
          seeds[i * 3 + 1] = Math.random() * Math.PI * 2;
          seeds[i * 3 + 2] = i % 3;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.PointsMaterial({
          size: 0.085,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const points = new THREE.Points(geo, mat);
        scene.add(points);
        disposables.push(geo, mat);

        // Tia sáng hologram nghiêng chuyển động ngang qua biểu ngữ & khung ảnh đại diện
        const beamGeo = new THREE.PlaneGeometry(0.75, 1.9);
        const beamMat = new THREE.MeshBasicMaterial({
          color: 0xffe484,
          transparent: true,
          opacity: 0.1,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const beam = new THREE.Mesh(beamGeo, beamMat);
        beam.rotation.z = 0.36;
        scene.add(beam);
        disposables.push(beamGeo, beamMat);

        const syncSize = () => {
          if (!root || !renderer) return;
          const r = root.getBoundingClientRect();
          const w = Math.max(210, Math.round(r.width));
          const h = Math.max(65, Math.round(r.height));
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
          const boost = hoverRef.current ? 1.35 : 1;

          const posAttr = geo.getAttribute('position');
          const colAttr = geo.getAttribute('color');
          for (let i = 0; i < count; i += 1) {
            const speed = seeds[i * 3];
            const phase = seeds[i * 3 + 1];
            const tone = seeds[i * 3 + 2];
            if (!reduceMotion) {
              let nx = posAttr.getX(i) + dt * speed * boost;
              if (nx > 2.35) nx = -2.35;
              const ny = posAttr.getY(i) + Math.sin(t * 1.4 + phase) * 0.002;
              posAttr.setXY(i, nx, ny);
            }
            const twinkle = 0.4 + 0.6 * Math.sin(t * 2.5 + phase);
            if (tone === 0) {
              // Hạt bụi vàng Ngàn Năm
              colAttr.setXYZ(i, 1.0 * twinkle, 0.84 * twinkle, 0.34 * twinkle);
            } else if (tone === 1) {
              // Hạt bụi cyan cyber
              colAttr.setXYZ(i, 0.36 * twinkle, 0.88 * twinkle, 1.0 * twinkle);
            } else {
              // Hạt bụi tím-trắng huyền bí
              colAttr.setXYZ(i, 0.72 * twinkle, 0.56 * twinkle, 1.0 * twinkle);
            }
          }
          posAttr.needsUpdate = true;
          colAttr.needsUpdate = true;

          beam.position.x = (((t * 0.38) % 2.4) - 1.2) * 2.3;
          beamMat.opacity = (hoverRef.current ? 0.14 : 0.08) + 0.05 * Math.sin(t * 1.8);

          renderer.render(scene, camera);
          if (!reduceMotion) {
            rafId = requestAnimationFrame(renderThree);
          }
        };

        renderThree(performance.now());
      } catch {
        // Dự phòng mượt mà về lớp Canvas 2D khi ngữ cảnh WebGL không khả dụng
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

  const rootClasses = ['pcard', className].filter(Boolean).join(' ');
  const content = (
    <>
      <canvas ref={bgCanvasRef} className="pcard__canvas pcard__canvas--bg" aria-hidden="true" />
      <span className="pcard__avatar">
        <img id={interactive ? 'profileCardAvatar' : undefined} src={characterImage} alt="" />
      </span>
      <div ref={webglHostRef} className="pcard__webgl" aria-hidden="true" />
      <canvas ref={fgCanvasRef} className="pcard__canvas pcard__canvas--fg" aria-hidden="true" />
      <span className="pcard__name">{userName}</span>
      <span className="pcard__lv">{level}</span>
    </>
  );

  if (!interactive) {
    return (
      <div
        ref={rootRef}
        className={rootClasses}
        aria-label={`Hồ sơ người chơi ${userName || ''}, cấp ${level}`}
        onPointerEnter={() => { hoverRef.current = true; }}
        onPointerLeave={() => { hoverRef.current = false; }}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      ref={rootRef}
      className={rootClasses}
      type="button"
      data-js="profile-open"
      aria-haspopup="dialog"
      aria-controls="profileModal"
      aria-label={`Mở hồ sơ người chơi ${userName || ''}, cấp ${level}`}
      onPointerEnter={() => { hoverRef.current = true; }}
      onPointerLeave={() => { hoverRef.current = false; }}
    >
      {content}
    </button>
  );
}
