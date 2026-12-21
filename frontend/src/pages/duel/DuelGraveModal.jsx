import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from '../../components/CardFace.jsx';

const PALETTES = {
  grave: {
    primary: [244, 198, 92],     // Vàng Ngàn Năm
    secondary: [58, 224, 186],   // Xanh ngọc linh hồn âm phủ
    accent: [255, 232, 168],
    bgTop: [22, 18, 12],
    bgBottom: [8, 11, 18],
    threeRingA: 0xf0be54,
    threeRingB: 0x34d5b2,
    threeCore: 0xffd97d,
    threeParticleA: [0.96, 0.78, 0.36],
    threeParticleB: [0.22, 0.88, 0.72]
  },
  banished: {
    primary: [184, 122, 255],    // Tím thạch anh không gian
    secondary: [92, 228, 255],   // Xanh lam vết nứt tinh tú
    accent: [236, 206, 255],
    bgTop: [22, 12, 34],
    bgBottom: [7, 8, 20],
    threeRingA: 0xb675ff,
    threeRingB: 0x56dcff,
    threeCore: 0xdcaeff,
    threeParticleA: [0.74, 0.48, 1.0],
    threeParticleB: [0.36, 0.88, 1.0]
  }
};

function rgba(rgb, alpha) {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(from, to, t) {
  return [
    lerp(from[0], to[0], t),
    lerp(from[1], to[1], t),
    lerp(from[2], to[2], t)
  ];
}

function buildTabletPoints(w, h, inset = 4, bevelMain = 18, bevelSub = 11) {
  const x0 = inset;
  const y0 = inset;
  const x1 = w - inset;
  const y1 = h - inset;
  return [
    [x0 + bevelMain, y0],
    [x1 - bevelSub, y0],
    [x1, y0 + bevelSub],
    [x1, y1 - bevelMain],
    [x1 - bevelMain, y1],
    [x0 + bevelSub, y1],
    [x0, y1 - bevelSub],
    [x0, y0 + bevelMain]
  ];
}

function tracePolygon(ctx, points) {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i += 1) {
    ctx.lineTo(points[i][0], points[i][1]);
  }
  ctx.closePath();
}

function samplePerimeterPoint(points, fraction) {
  const lengths = [];
  let total = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lengths.push(len);
    total += len;
  }
  let target = (((fraction % 1) + 1) % 1) * total;
  for (let i = 0; i < points.length; i += 1) {
    const len = lengths[i];
    if (target <= len || i === points.length - 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const ratio = len > 0 ? target / len : 0;
      return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
    }
    target -= len;
  }
  return points[0];
}

function drawMillenniumEmblem(ctx, cx, cy, radius, time, isBanished, primary, secondary, accent) {
  ctx.save();
  ctx.translate(cx, cy);

  // Hào quang chữ rune xoay phía ngoài
  ctx.save();
  ctx.rotate(time * (isBanished ? -0.55 : 0.4));
  ctx.strokeStyle = rgba(primary, 0.72);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  const ticks = 8;
  for (let i = 0; i < ticks; i += 1) {
    const a = (Math.PI * 2 * i) / ticks;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (radius - 3), Math.sin(a) * (radius - 3));
    ctx.lineTo(Math.cos(a) * (radius + 2.5), Math.sin(a) * (radius + 2.5));
    ctx.strokeStyle = rgba(i % 2 === 0 ? primary : secondary, 0.85);
    ctx.lineWidth = i % 2 === 0 ? 1.8 : 1.1;
    ctx.stroke();
  }
  ctx.restore();

  // Tam giác / hình học vết nứt xoay ngược chiều bên trong
  ctx.save();
  ctx.rotate(time * (isBanished ? 0.85 : -0.35));
  ctx.strokeStyle = rgba(secondary, 0.78);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const sides = isBanished ? 4 : 3;
  for (let i = 0; i < sides; i += 1) {
    const a = -Math.PI / 2 + (Math.PI * 2 * i) / sides;
    const r = radius * 0.76;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();

  // Đồng tử Con mắt Ngàn Năm / Ankh Linh Hồn
  const pulse = 0.75 + 0.25 * Math.sin(time * 2.8);
  const eyeW = radius * 0.54;
  const eyeH = radius * 0.28;
  ctx.beginPath();
  ctx.moveTo(-eyeW, 0);
  ctx.quadraticCurveTo(0, -eyeH, eyeW, 0);
  ctx.quadraticCurveTo(0, eyeH, -eyeW, 0);
  ctx.closePath();
  ctx.fillStyle = rgba(secondary, 0.16 * pulse);
  ctx.fill();
  ctx.strokeStyle = rgba(accent, 0.92);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const irisGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, radius * 0.24);
  irisGrad.addColorStop(0, rgba(accent, 0.98));
  irisGrad.addColorStop(0.55, rgba(primary, 0.85 * pulse));
  irisGrad.addColorStop(1, rgba(secondary, 0));
  ctx.fillStyle = irisGrad;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export default function DuelGraveModal({
  zoneViewer,
  setZoneViewer,
  game,
  openCardPreview,
  getDuelCardArtwork
}) {
  const panelRef = useRef(null);
  const canvasRef = useRef(null);
  const webglHostRef = useRef(null);
  const zoneRef = useRef(zoneViewer?.zone || 'grave');
  const pointerRef = useRef({ x: 0, y: 0, active: false });

  useEffect(() => {
    zoneRef.current = zoneViewer?.zone || 'grave';
  }, [zoneViewer?.zone]);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setZoneViewer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setZoneViewer]);

  // Khung phiến đá Ngàn Năm Canvas 2D động + các mạch năng lượng rune
  useEffect(() => {
    const panel = panelRef.current;
    const canvas = canvasRef.current;
    if (!panel || !canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let disposed = false;
    let blend = zoneRef.current === 'banished' ? 1 : 0;
    const sparks = Array.from({ length: 28 }, (_, i) => ({
      x: ((i * 73) % 100) / 100,
      y: ((i * 41) % 100) / 100,
      speed: 0.035 + (i % 5) * 0.012,
      drift: 0.4 + (i % 4) * 0.25,
      size: 1.1 + (i % 3) * 0.65,
      phase: i * 0.85
    }));

    const syncSize = () => {
      const rect = panel.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    };

    const resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        if (reduceMotion) drawFrame(performance.now());
      })
      : null;
    resizeObserver?.observe(panel);

    let lastNow = performance.now();
    const drawFrame = (now) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const time = reduceMotion ? 1.2 : now * 0.001;

      const targetBlend = zoneRef.current === 'banished' ? 1 : 0;
      blend += (targetBlend - blend) * Math.min(1, dt * 8);

      const primary = lerpRgb(PALETTES.grave.primary, PALETTES.banished.primary, blend);
      const secondary = lerpRgb(PALETTES.grave.secondary, PALETTES.banished.secondary, blend);
      const accent = lerpRgb(PALETTES.grave.accent, PALETTES.banished.accent, blend);

      const { w, h } = syncSize();
      ctx.clearRect(0, 0, w, h);

      // Lớp ánh sáng cực quang âm phủ nhẹ nhàng chuyển động bên trong bảng
      const auroraX = w * (0.5 + 0.12 * Math.sin(time * 0.65) + (pointerRef.current.active ? pointerRef.current.x * 0.08 : 0));
      const auroraY = h * (0.28 + 0.06 * Math.cos(time * 0.5));
      const wash = ctx.createRadialGradient(auroraX, auroraY, 16, auroraX, auroraY, Math.max(w, h) * 0.72);
      wash.addColorStop(0, rgba(secondary, 0.14));
      wash.addColorStop(0.45, rgba(primary, 0.07));
      wash.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, w, h);

      // Các đốm linh hồn bay lên trên Canvas
      for (let i = 0; i < sparks.length; i += 1) {
        const s = sparks[i];
        const py = 1 - ((s.y + time * s.speed) % 1);
        const px = s.x + Math.sin(time * s.drift + s.phase) * 0.025;
        const alpha = Math.sin(py * Math.PI) * (0.25 + 0.28 * Math.sin(time * 2.1 + s.phase));
        if (alpha <= 0.02) continue;
        const gx = px * w;
        const gy = py * h;
        const color = i % 2 === 0 ? secondary : primary;
        ctx.beginPath();
        ctx.arc(gx, gy, s.size * 2.1, 0, Math.PI * 2);
        ctx.fillStyle = rgba(color, alpha * 0.25);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(gx, gy, s.size * 0.8, 0, Math.PI * 2);
        ctx.fillStyle = rgba(accent, alpha * 0.78);
        ctx.fill();
      }

      // Tia quét năng lượng trên tiêu đề & đường phân cách thanh tab dưới
      const headerDivideY = 74;
      const scanX = ((time * 0.28) % 1.4 - 0.2) * w;
      const divGrad = ctx.createLinearGradient(0, headerDivideY, w, headerDivideY);
      divGrad.addColorStop(0, rgba(primary, 0.08));
      divGrad.addColorStop(0.5, rgba(primary, 0.62));
      divGrad.addColorStop(1, rgba(secondary, 0.15));
      ctx.strokeStyle = divGrad;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(22, headerDivideY);
      ctx.lineTo(w - 22, headerDivideY);
      ctx.stroke();

      const pulseGrad = ctx.createLinearGradient(scanX - 90, 0, scanX + 90, 0);
      pulseGrad.addColorStop(0, 'rgba(255,255,255,0)');
      pulseGrad.addColorStop(0.5, rgba(accent, 0.88));
      pulseGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = pulseGrad;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(Math.max(22, scanX - 90), headerDivideY);
      ctx.lineTo(Math.min(w - 22, scanX + 90), headerDivideY);
      ctx.stroke();

      // Vẽ ấn ký Con mắt Ngàn Năm / Vết nứt Hư không động cạnh tiêu đề
      drawMillenniumEmblem(ctx, 40, 38, 19, time, blend > 0.5, primary, secondary, accent);

      // Viền phiến đá Ngàn Năm vát góc ngoài & khung năng lượng bên trong
      const outerPts = buildTabletPoints(w, h, 3, 22, 12);
      const innerPts = buildTabletPoints(w, h, 9, 19, 10);

      ctx.save();
      tracePolygon(ctx, innerPts);
      ctx.strokeStyle = rgba(secondary, 0.24);
      ctx.lineWidth = 1;
      ctx.stroke();

      tracePolygon(ctx, outerPts);
      const borderGrad = ctx.createLinearGradient(0, 0, w, h);
      borderGrad.addColorStop(0, rgba(primary, 0.92));
      borderGrad.addColorStop(0.5, rgba(secondary, 0.72));
      borderGrad.addColorStop(1, rgba(primary, 0.92));
      ctx.strokeStyle = borderGrad;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = rgba(primary, 0.45);
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.restore();

      // Hai sao chổi năng lượng quay dọc theo chu vi vát góc
      const cometHeads = [(time * 0.14) % 1, (time * 0.14 + 0.5) % 1];
      for (let c = 0; c < cometHeads.length; c += 1) {
        const head = cometHeads[c];
        const cometColor = c === 0 ? accent : secondary;
        const steps = 14;
        for (let s = 0; s < steps; s += 1) {
          const frac = head - s * 0.0045;
          const [px, py] = samplePerimeterPoint(outerPts, frac);
          const falloff = 1 - s / steps;
          ctx.beginPath();
          ctx.arc(px, py, 1.3 + falloff * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = rgba(cometColor, falloff * 0.75);
          ctx.fill();
        }
      }

      // Khung góc vàng Ngàn Năm
      const brackets = [
        [24, 10, 54, 10, 10, 24, 10, 44],
        [w - 10, h - 24, w - 10, h - 44, w - 24, h - 10, w - 54, h - 10]
      ];
      ctx.strokeStyle = rgba(accent, 0.85);
      ctx.lineWidth = 2;
      for (const [ax, ay, bx, by, cx0, cy0, dx, dy] of brackets) {
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.moveTo(cx0, cy0);
        ctx.lineTo(dx, dy);
        ctx.stroke();
      }

      if (!reduceMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    if (reduceMotion) {
      drawFrame(performance.now());
    } else {
      rafId = requestAnimationFrame(drawFrame);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, []);

  // Cổng âm phủ xoáy Three.js WebGL + khối bát diện Ngàn Năm 3D + tàn lửa linh hồn bay lên
  useEffect(() => {
    const host = webglHostRef.current;
    if (!host) return undefined;

    let cancelled = false;
    let rafId = 0;
    let renderer = null;
    let resizeObserver = null;
    const disposables = [];

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const mountThree = async () => {
      try {
        const threeUrl = '/assets/vendor/three/three.module.min.js';
        const THREE = await import(/* @vite-ignore */ threeUrl);
        if (cancelled || !host) return;

        const rect = host.getBoundingClientRect();
        const width = Math.max(240, Math.round(rect.width || 720));
        const height = Math.max(200, Math.round(rect.height || 520));

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 40);
        camera.position.set(0, 0.15, 7.2);

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height, false);
        renderer.domElement.className = 'duel-zone-panel__webgl-canvas';
        host.innerHTML = '';
        host.appendChild(renderer.domElement);

        const portalGroup = new THREE.Group();
        portalGroup.position.set(0, -0.1, -1.6);
        scene.add(portalGroup);

        // Vòng A: Khối xuyến Ngàn Năm / Hư không xoáy chính
        const ringAGeo = new THREE.TorusGeometry(2.45, 0.045, 16, 84);
        const ringAMat = new THREE.MeshBasicMaterial({
          color: PALETTES.grave.threeRingA,
          transparent: true,
          opacity: 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const ringA = new THREE.Mesh(ringAGeo, ringAMat);
        ringA.rotation.x = 0.82;
        portalGroup.add(ringA);
        disposables.push(ringAGeo, ringAMat);

        // Vòng B: Khối xuyến linh hồn quay ngược quỹ đạo
        const ringBGeo = new THREE.TorusGeometry(1.78, 0.036, 14, 72);
        const ringBMat = new THREE.MeshBasicMaterial({
          color: PALETTES.grave.threeRingB,
          transparent: true,
          opacity: 0.36,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const ringB = new THREE.Mesh(ringBGeo, ringBMat);
        ringB.rotation.set(1.12, 0.45, 0);
        portalGroup.add(ringB);
        disposables.push(ringBGeo, ringBMat);

        // Vòng hào quang chữ rune bên ngoài
        const haloGeo = new THREE.RingGeometry(2.82, 2.94, 64);
        const haloMat = new THREE.MeshBasicMaterial({
          color: PALETTES.grave.threeRingA,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const halo = new THREE.Mesh(haloGeo, haloMat);
        halo.rotation.x = 0.72;
        portalGroup.add(halo);
        disposables.push(haloGeo, haloMat);

        // Lõi bát diện Ngàn Năm 3D trôi nổi
        const coreGeo = new THREE.OctahedronGeometry(0.92, 0);
        const coreEdges = new THREE.EdgesGeometry(coreGeo);
        const coreLineMat = new THREE.LineBasicMaterial({
          color: PALETTES.grave.threeCore,
          transparent: true,
          opacity: 0.44,
          blending: THREE.AdditiveBlending
        });
        const coreWire = new THREE.LineSegments(coreEdges, coreLineMat);
        portalGroup.add(coreWire);
        disposables.push(coreGeo, coreEdges, coreLineMat);

        // Các đốm linh hồn / tàn lửa ma quái 3D bay lên
        const count = 110;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const seeds = new Float32Array(count * 3);
        for (let i = 0; i < count; i += 1) {
          positions[i * 3] = (Math.random() - 0.5) * 8.4;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 5.6;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 3.8;
          seeds[i * 3] = 0.35 + Math.random() * 0.75; // tốc độ
          seeds[i * 3 + 1] = Math.random() * Math.PI * 2; // pha
          seeds[i * 3 + 2] = i % 2 === 0 ? 0 : 1; // chỉ số bảng màu
        }
        const particlesGeo = new THREE.BufferGeometry();
        particlesGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        particlesGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const particlesMat = new THREE.PointsMaterial({
          size: 0.11,
          vertexColors: true,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const particles = new THREE.Points(particlesGeo, particlesMat);
        scene.add(particles);
        disposables.push(particlesGeo, particlesMat);

        const syncSize = () => {
          if (!host || !renderer) return;
          const r = host.getBoundingClientRect();
          const w = Math.max(240, Math.round(r.width));
          const h = Math.max(200, Math.round(r.height));
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h, false);
        };

        resizeObserver = typeof ResizeObserver === 'function'
          ? new ResizeObserver(syncSize)
          : null;
        resizeObserver?.observe(host);

        const colorRingA = new THREE.Color(PALETTES.grave.threeRingA);
        const colorRingB = new THREE.Color(PALETTES.grave.threeRingB);
        const colorCore = new THREE.Color(PALETTES.grave.threeCore);
        const targetColorA = new THREE.Color();
        const targetColorB = new THREE.Color();
        const targetCore = new THREE.Color();
        let lastTime = performance.now();
        let blend = zoneRef.current === 'banished' ? 1 : 0;

        const renderThree = (now) => {
          if (cancelled || !renderer) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          const t = reduceMotion ? 1.5 : now * 0.001;

          const isBanished = zoneRef.current === 'banished';
          blend += ((isBanished ? 1 : 0) - blend) * Math.min(1, dt * 6);
          const pal = isBanished ? PALETTES.banished : PALETTES.grave;

          targetColorA.setHex(pal.threeRingA);
          targetColorB.setHex(pal.threeRingB);
          targetCore.setHex(pal.threeCore);
          colorRingA.lerp(targetColorA, Math.min(1, dt * 6));
          colorRingB.lerp(targetColorB, Math.min(1, dt * 6));
          colorCore.lerp(targetCore, Math.min(1, dt * 6));

          ringAMat.color.copy(colorRingA);
          ringBMat.color.copy(colorRingB);
          haloMat.color.copy(colorRingA);
          coreLineMat.color.copy(colorCore);

          // Chuyển động 3D xoáy tròn + hiệu ứng thị sai chuột nhẹ
          const px = pointerRef.current.active ? pointerRef.current.x : 0;
          const py = pointerRef.current.active ? pointerRef.current.y : 0;
          portalGroup.rotation.y += ((px * 0.24) - portalGroup.rotation.y) * Math.min(1, dt * 4);
          portalGroup.rotation.x += (((-py * 0.16) + Math.sin(t * 0.5) * 0.05) - portalGroup.rotation.x) * Math.min(1, dt * 4);

          const spinMul = isBanished ? 1.35 : 1;
          ringA.rotation.z = t * 0.45 * spinMul;
          ringA.rotation.y = Math.sin(t * 0.6) * 0.22;
          const ringScale = 1 + 0.045 * Math.sin(t * 1.4);
          ringA.scale.setScalar(ringScale);

          ringB.rotation.z = -t * 0.68 * spinMul;
          ringB.rotation.x = 1.08 + Math.cos(t * 0.7) * 0.24;

          halo.rotation.z = -t * 0.25 * spinMul;
          haloMat.opacity = 0.16 + 0.08 * Math.sin(t * 1.8);

          coreWire.rotation.y = t * 0.72 * spinMul;
          coreWire.rotation.x = Math.sin(t * 0.55) * 0.35;
          coreWire.position.y = Math.sin(t * 1.2) * 0.14;

          // Cập nhật các hạt 3D bay lên
          const posAttr = particlesGeo.getAttribute('position');
          const colAttr = particlesGeo.getAttribute('color');
          const pA = [
            lerp(PALETTES.grave.threeParticleA[0], PALETTES.banished.threeParticleA[0], blend),
            lerp(PALETTES.grave.threeParticleA[1], PALETTES.banished.threeParticleA[1], blend),
            lerp(PALETTES.grave.threeParticleA[2], PALETTES.banished.threeParticleA[2], blend)
          ];
          const pB = [
            lerp(PALETTES.grave.threeParticleB[0], PALETTES.banished.threeParticleB[0], blend),
            lerp(PALETTES.grave.threeParticleB[1], PALETTES.banished.threeParticleB[1], blend),
            lerp(PALETTES.grave.threeParticleB[2], PALETTES.banished.threeParticleB[2], blend)
          ];
          for (let i = 0; i < count; i += 1) {
            const speed = seeds[i * 3];
            const phase = seeds[i * 3 + 1];
            const which = seeds[i * 3 + 2];
            if (!reduceMotion) {
              let ny = posAttr.getY(i) + dt * speed * (isBanished ? 0.9 : 0.65);
              if (ny > 2.9) ny = -2.9;
              posAttr.setY(i, ny);
              posAttr.setX(i, posAttr.getX(i) + Math.sin(t * 1.1 + phase) * dt * 0.18);
            }
            const base = which === 0 ? pA : pB;
            const twinkle = 0.72 + 0.28 * Math.sin(t * 2.4 + phase);
            colAttr.setXYZ(i, base[0] * twinkle, base[1] * twinkle, base[2] * twinkle);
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
        // Tự động chuyển về khung Canvas 2D mượt mà nếu không tạo được ngữ cảnh WebGL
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
  }, []);

  if (!zoneViewer) return null;

  const isGrave = zoneViewer.zone === 'grave';
  const cards = isGrave
    ? game?.grave?.[zoneViewer.side] || []
    : game?.banished?.[zoneViewer.side] || [];
  const graveCount = game?.grave?.[zoneViewer.side]?.length ?? 0;
  const banishedCount = game?.banished?.[zoneViewer.side]?.length ?? 0;

  return createPortal(
    <div
      className="duel-zone-overlay duel"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setZoneViewer(null);
      }}
    >
      <section
        ref={panelRef}
        className={`duel-zone-panel duel-zone-panel--yugioh duel-zone-panel--${zoneViewer.zone}`}
        role="dialog"
        aria-modal="true"
        aria-label={isGrave
          ? `Mộ Bài ${zoneViewer.side === 'me' ? 'của bạn' : 'đối thủ'}`
          : `Bài bị loại ${zoneViewer.side === 'me' ? 'của bạn' : 'đối thủ'}`}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          pointerRef.current = {
            x: ((event.clientX - rect.left) / rect.width - 0.5) * 2,
            y: ((event.clientY - rect.top) / rect.height - 0.5) * 2,
            active: true
          };
        }}
        onPointerLeave={() => {
          pointerRef.current.active = false;
        }}
      >
        <div ref={webglHostRef} className="duel-zone-panel__webgl" aria-hidden="true" />
        <canvas ref={canvasRef} className="duel-zone-panel__canvas" aria-hidden="true" />

        <div className="duel-zone-panel__chrome">
          <header>
            <div className="duel-zone-panel__title-group">
              <span>{zoneViewer.side === 'me' ? 'Khu vực của bạn' : 'Khu vực đối thủ'}</span>
              <h2>{isGrave ? 'Mộ Bài' : 'Bài bị loại'}</h2>
            </div>
            <button
              type="button"
              className="duel-zone-panel__close"
              onClick={() => setZoneViewer(null)}
              aria-label="Đóng"
            >
              ×
            </button>
          </header>

          <div className="duel-zone-tabs" role="tablist" aria-label="Trạng thái khu vực Mộ">
            <button
              type="button"
              role="tab"
              id="duel-grave-tab"
              aria-controls="duel-grave-panel"
              aria-selected={isGrave}
              className={isGrave ? 'is-active' : ''}
              onClick={() => setZoneViewer((current) => ({ ...current, zone: 'grave' }))}
            >
              Trong Mộ <span>{graveCount}</span>
            </button>
            <button
              type="button"
              role="tab"
              id="duel-banished-tab"
              aria-controls="duel-grave-panel"
              aria-selected={!isGrave}
              className={!isGrave ? 'is-active' : ''}
              onClick={() => setZoneViewer((current) => ({ ...current, zone: 'banished' }))}
            >
              Bài bị loại <span>{banishedCount}</span>
            </button>
          </div>

          <div
            className="duel-zone-panel__grid"
            id="duel-grave-panel"
            role="tabpanel"
            aria-labelledby={isGrave ? 'duel-grave-tab' : 'duel-banished-tab'}
          >
            {cards.map((card, index) => {
              const cardTypeClass = card?.type === 'spell'
                ? 'card--spell'
                : (card?.type === 'trap' ? 'card--trap' : '');
              const category = card && (card.category || card.type);
              const monsterType = card && (card.monsterType || 'Thường');
              return (
                <button
                  type="button"
                  key={`${card.instance_id || card.id}-${index}`}
                  className="duel-zone-panel__card"
                  style={{ '--card-index': index }}
                  onClick={() => openCardPreview(card)}
                  title={card.name}
                >
                  <div
                    className={`duel-zone-panel__card-shell card card--shared-face ${cardTypeClass}`}
                    data-id={card?.id}
                    data-card-category={category}
                    data-card-monster-type={monsterType}
                    data-attribute={card?.attribute || card?.attr}
                    data-level={card?.level ?? card?.lv}
                  >
                    <CardFace
                      card={card.monsterType ? card : { ...card, monsterType }}
                      className="duel-card-face duel-zone-panel__card-face"
                      fallbackImage={getDuelCardArtwork(card).fallback}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          {cards.length === 0 && (
            <div className="duel-zone-panel__empty">Không có lá bài.</div>
          )}
        </div>
      </section>
    </div>,
    document.body
  );
}
