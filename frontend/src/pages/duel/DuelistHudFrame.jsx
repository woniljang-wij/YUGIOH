import { useEffect, useRef } from 'react';

const AVATAR_CROP_PRESETS = {
  'muto-yugi': { sx: 0.25, sy: 0.0, sw: 0.54, sh: 0.29 },
  'kaiba-seto': { sx: 0.29, sy: 0.0, sw: 0.45, sh: 0.24 },
  'jonouchi-katsuya': { sx: 0.24, sy: 0.0, sw: 0.48, sh: 0.25 },
  npc: { sx: 0.20, sy: 0.01, sw: 0.56, sh: 0.41 }
};

const DEFAULT_AVATAR_CROP = { sx: 0.18, sy: 0.0, sw: 0.64, sh: 0.42 };

let cachedThreePromise = null;

function loadThreeModule() {
  if (cachedThreePromise) return cachedThreePromise;
  cachedThreePromise = (async () => {
    try {
      const importMap = document.querySelector('script[type="importmap"]');
      const threeUrl = importMap
        ? JSON.parse(importMap.textContent || '{}').imports?.three
        : null;
      if (!threeUrl) return null;
      return await import(/* @vite-ignore */ threeUrl);
    } catch {
      return null;
    }
  })();
  return cachedThreePromise;
}

function isCustomAvatarUrl(avatarUrl) {
  const raw = String(avatarUrl || '').toLowerCase();
  return raw.includes('/avatar/') || raw.includes('assets/images/avatar/');
}

function getAvatarCropKey(characterId, avatarUrl) {
  const raw = String(avatarUrl || '').toLowerCase();
  if (isCustomAvatarUrl(raw)) return '';
  if (raw.includes('muto-yugi')) return 'muto-yugi';
  if (raw.includes('kaiba-seto')) return 'kaiba-seto';
  if (raw.includes('jonouchi-katsuya')) return 'jonouchi-katsuya';
  if (raw.includes('npc')) return 'npc';
  if (characterId && AVATAR_CROP_PRESETS[characterId]) return characterId;
  return '';
}

function traceShellPath(ctx, w, h, side) {
  const isMe = side === 'me';
  ctx.beginPath();
  if (isMe) {
    // Bảng cánh cong phong cách Duel Links neo ở góc dưới-trái
    ctx.moveTo(0, h);
    ctx.lineTo(0, h * 0.09);
    ctx.lineTo(w * 0.035, 2);
    ctx.lineTo(w * 0.56, 2);
    ctx.quadraticCurveTo(w * 0.72, h * 0.04, w * 0.80, h * 0.30);
    ctx.quadraticCurveTo(w * 0.87, h * 0.58, w * 0.975, h * 0.76);
    ctx.lineTo(w * 0.935, h - 1);
    ctx.closePath();
  } else {
    // Bảng cánh đối xứng neo ở góc trên-phải
    ctx.moveTo(w, 0);
    ctx.lineTo(w, h * 0.91);
    ctx.lineTo(w * 0.965, h - 2);
    ctx.lineTo(w * 0.44, h - 2);
    ctx.quadraticCurveTo(w * 0.28, h * 0.96, w * 0.20, h * 0.70);
    ctx.quadraticCurveTo(w * 0.13, h * 0.42, w * 0.025, h * 0.24);
    ctx.lineTo(w * 0.065, 1);
    ctx.closePath();
  }
}

function traceExposedRimPath(ctx, w, h, side) {
  const isMe = side === 'me';
  ctx.beginPath();
  if (isMe) {
    ctx.moveTo(1.5, h * 0.09);
    ctx.lineTo(w * 0.035, 2);
    ctx.lineTo(w * 0.56, 2);
    ctx.quadraticCurveTo(w * 0.72, h * 0.04, w * 0.80, h * 0.30);
    ctx.quadraticCurveTo(w * 0.87, h * 0.58, w * 0.975, h * 0.76);
    ctx.lineTo(w * 0.935, h - 1.5);
  } else {
    ctx.moveTo(w - 1.5, h * 0.91);
    ctx.lineTo(w * 0.965, h - 2);
    ctx.lineTo(w * 0.44, h - 2);
    ctx.quadraticCurveTo(w * 0.28, h * 0.96, w * 0.20, h * 0.70);
    ctx.quadraticCurveTo(w * 0.13, h * 0.42, w * 0.025, h * 0.24);
    ctx.lineTo(w * 0.065, 1.5);
  }
}

function traceAvatarPath(ctx, x, y, aw, ah, side) {
  const cut = Math.min(10, Math.round(aw * 0.12));
  const slant = Math.round(aw * 0.09);
  ctx.beginPath();
  if (side === 'me') {
    // Chân dung dưới-trái: vát góc trên-trái, cạnh trong nghiêng khớp độ dốc cánh (\)
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + aw - slant, y);
    ctx.lineTo(x + aw, y + ah);
    ctx.lineTo(x, y + ah);
    ctx.lineTo(x, y + cut);
  } else {
    // Chân dung trên-phải: đối xứng vát góc dưới-phải, cạnh trong nghiêng khớp độ dốc cánh (\)
    ctx.moveTo(x, y);
    ctx.lineTo(x + aw, y);
    ctx.lineTo(x + aw, y + ah - cut);
    ctx.lineTo(x + aw - cut, y + ah);
    ctx.lineTo(x + slant, y + ah);
  }
  ctx.closePath();
}

function drawTechStripes(ctx, startX, y, count, dir, stripeW, stripeH, color) {
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i += 1) {
    const sx = startX + i * (stripeW + 4) * dir;
    ctx.beginPath();
    if (dir > 0) {
      ctx.moveTo(sx, y);
      ctx.lineTo(sx + stripeW, y);
      ctx.lineTo(sx + stripeW + 5, y + stripeH);
      ctx.lineTo(sx + 5, y + stripeH);
    } else {
      ctx.moveTo(sx, y);
      ctx.lineTo(sx - stripeW, y);
      ctx.lineTo(sx - stripeW - 5, y + stripeH);
      ctx.lineTo(sx - 5, y + stripeH);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export default function DuelistHudFrame({
  side = 'me',
  avatarUrl = '',
  characterId = '',
  fallbackInitial = 'D',
  isTurn = false,
  isDirectTarget = false,
  lpRatio = 1,
  instant = false
}) {
  const hostRef = useRef(null);
  const threeCanvasRef = useRef(null);
  const uiCanvasRef = useRef(null);
  const avatarImgRef = useRef(null);
  const redrawUiRef = useRef(null);
  const initialClampedRatio = Math.max(0, Math.min(1, Number(lpRatio ?? 1)));
  const displayedRatioRef = useRef(initialClampedRatio);
  const lpAnimRef = useRef({
    from: initialClampedRatio,
    to: initialClampedRatio,
    startMs: 0,
    durationMs: 0
  });
  const stateRef = useRef({
    side,
    avatarUrl,
    characterId,
    fallbackInitial,
    isTurn,
    isDirectTarget,
    lpRatio
  });

  stateRef.current = {
    side,
    avatarUrl,
    characterId,
    fallbackInitial,
    isTurn,
    isDirectTarget,
    lpRatio
  };

  useEffect(() => {
    const target = Math.max(0, Math.min(1, Number(lpRatio ?? 1)));
    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (instant || reduceMotion || Math.abs(target - displayedRatioRef.current) < 0.0005) {
      displayedRatioRef.current = target;
      lpAnimRef.current = { from: target, to: target, startMs: 0, durationMs: 0 };
    } else {
      lpAnimRef.current = {
        from: displayedRatioRef.current,
        to: target,
        startMs: performance.now(),
        durationMs: 850
      };
    }
    redrawUiRef.current?.();
  }, [lpRatio, instant]);

  // Tải ảnh chân dung khi URL thay đổi
  useEffect(() => {
    if (!avatarUrl) {
      avatarImgRef.current = null;
      redrawUiRef.current?.();
      return undefined;
    }
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (!cancelled) {
        avatarImgRef.current = img;
        redrawUiRef.current?.();
      }
    };
    img.onerror = () => {
      if (!cancelled) {
        avatarImgRef.current = null;
        redrawUiRef.current?.();
      }
    };
    img.src = avatarUrl;
    return () => {
      cancelled = true;
    };
  }, [avatarUrl]);

  // Lớp Three.js WebGL: huy hiệu năng lượng quỹ đạo 3D + hạt hologram trôi nổi
  useEffect(() => {
    const canvas = threeCanvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return undefined;

    let disposed = false;
    let rafId = 0;
    let renderer = null;
    let observer = null;
    let removeResize = null;
    const disposables = [];

    (async () => {
      const THREE = await loadThreeModule();
      if (!THREE || disposed) return;

      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance'
        });
      } catch {
        renderer = null;
      }
      if (!renderer || disposed) return;

      const scene = new THREE.Scene();
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
      camera.position.set(0, 0, 6);

      // Texture sprite tỏa tròn mềm cho các hạt năng lượng
      const dotCanvas = document.createElement('canvas');
      dotCanvas.width = 64;
      dotCanvas.height = 64;
      const dctx = dotCanvas.getContext('2d');
      if (dctx) {
        const grad = dctx.createRadialGradient(32, 32, 1, 32, 32, 30);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.35, 'rgba(200,245,255,0.75)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = grad;
        dctx.fillRect(0, 0, 64, 64);
      }
      const dotTex = new THREE.CanvasTexture(dotCanvas);
      disposables.push(dotTex);

      const isMe = stateRef.current.side === 'me';
      const baseColor = isMe ? 0x3ad6ff : 0xff3b68;

      // Vòng năng lượng hologram 3D phía sau góc ảnh đại diện
      const ringGeom = new THREE.RingGeometry(0.32, 0.40, 48);
      disposables.push(ringGeom);
      const ringMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      disposables.push(ringMat);
      const energyRing = new THREE.Mesh(ringGeom, ringMat);
      energyRing.rotation.x = 0.55;
      energyRing.rotation.y = isMe ? -0.35 : 0.35;
      scene.add(energyRing);

      // Vòng cung công nghệ sắc nét bên trong
      const arcGeom = new THREE.RingGeometry(0.24, 0.265, 36, 1, 0, Math.PI * 1.35);
      disposables.push(arcGeom);
      const arcMat = new THREE.MeshBasicMaterial({
        color: isMe ? 0x9ef4ff : 0xff9fb6,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      disposables.push(arcMat);
      const energyArc = new THREE.Mesh(arcGeom, arcMat);
      scene.add(energyArc);

      // Các hạt năng lượng 3D trôi chéo dọc theo cánh HUD
      const moteCount = 26;
      const positions = new Float32Array(moteCount * 3);
      const seeds = Array.from({ length: moteCount }, (_, i) => ({
        phase: (i * 0.37) % 1,
        speed: 0.14 + (i % 5) * 0.045,
        lane: ((i * 7) % 11) / 10 - 0.5,
        z: ((i % 4) - 1.5) * 0.25
      }));

      const pointsGeom = new THREE.BufferGeometry();
      pointsGeom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      disposables.push(pointsGeom);

      const pointsMat = new THREE.PointsMaterial({
        map: dotTex,
        color: baseColor,
        size: 16,
        sizeAttenuation: false,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      disposables.push(pointsMat);

      const motes = new THREE.Points(pointsGeom, pointsMat);
      scene.add(motes);

      const syncSize = () => {
        if (disposed || !renderer) return;
        const rect = canvas.getBoundingClientRect();
        const w = Math.max(120, Math.round(rect.width || host.clientWidth + 28));
        const h = Math.max(70, Math.round(rect.height || host.clientHeight + 28));
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        const aspect = w / h;
        camera.left = -aspect;
        camera.right = aspect;
        camera.top = 1;
        camera.bottom = -1;
        camera.updateProjectionMatrix();
      };

      syncSize();
      if (typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(syncSize);
        observer.observe(host);
      }
      window.addEventListener('resize', syncSize);
      removeResize = () => window.removeEventListener('resize', syncSize);

      const reduceMotion = window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const startTs = performance.now();

      const renderFrame = (now) => {
        if (disposed || !renderer) return;
        const t = (now - startTs) * 0.001;
        const snap = stateRef.current;
        const meSide = snap.side === 'me';
        const aspect = Math.max(1, camera.right);

        const activeBoost = snap.isTurn ? 1.35 : 0.9;
        const targetColor = snap.isDirectTarget
          ? 0xffe27a
          : snap.isTurn
            ? (meSide ? 0x6ef0ff : 0xff547a)
            : (meSide ? 0x2ec8ff : 0xff2b59);

        ringMat.color.setHex(targetColor);
        pointsMat.color.setHex(targetColor);
        arcMat.color.setHex(snap.isDirectTarget ? 0xfff3b0 : (meSide ? 0xaef6ff : 0xffadc0));

        const anchorX = meSide ? -aspect * 0.64 : aspect * 0.64;
        const anchorY = meSide ? -0.14 : 0.14;
        energyRing.position.set(anchorX, anchorY, 0);
        energyArc.position.set(anchorX, anchorY, 0.15);

        const pulse = snap.isDirectTarget
          ? 1.08 + Math.sin(t * 7) * 0.08
          : 1 + Math.sin(t * 2.4) * 0.04;
        energyRing.scale.set(pulse, pulse, 1);
        energyRing.rotation.z = t * (meSide ? 0.55 : -0.55);
        energyArc.rotation.z = -t * (meSide ? 1.05 : -1.05);
        energyArc.rotation.x = 0.42 + Math.sin(t * 1.4) * 0.1;

        ringMat.opacity = (snap.isDirectTarget ? 0.62 : snap.isTurn ? 0.5 : 0.28)
          + Math.sin(t * 3.1) * 0.08;
        arcMat.opacity = snap.isTurn || snap.isDirectTarget ? 0.78 : 0.45;
        pointsMat.opacity = snap.isDirectTarget ? 0.92 : snap.isTurn ? 0.8 : 0.52;

        const attr = pointsGeom.attributes.position;
        for (let i = 0; i < moteCount; i += 1) {
          const s = seeds[i];
          const progress = (s.phase + t * s.speed * activeBoost) % 1;
          const dir = meSide ? 1 : -1;
          const x = dir * (-aspect * 0.85 + progress * aspect * 1.72);
          const slopeY = meSide
            ? (0.28 - progress * 0.92)
            : (-0.28 + progress * 0.92);
          const y = slopeY + s.lane * 0.34 + Math.sin(t * 2.2 + i) * 0.04;
          attr.setXYZ(i, x, y, s.z);
        }
        attr.needsUpdate = true;

        renderer.render(scene, camera);
        if (!reduceMotion) {
          rafId = window.requestAnimationFrame(renderFrame);
        }
      };

      rafId = window.requestAnimationFrame(renderFrame);
    })();

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      removeResize?.();
      observer?.disconnect();
      disposables.forEach((item) => item?.dispose?.());
      renderer?.dispose?.();
    };
  }, []);

  // Lớp HUD Canvas 2D: cánh giáp góc, ảnh chân dung, viền neon & thanh LP
  useEffect(() => {
    const canvas = uiCanvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return undefined;

    let disposed = false;
    let rafId = 0;
    let observer = null;

    const reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const startTs = performance.now();

    const drawFrame = (now) => {
      if (disposed) return;
      const rect = host.getBoundingClientRect();
      const w = Math.max(160, Math.round(rect.width || 0));
      const h = Math.max(70, Math.round(rect.height || 0));
      if (!w || !h) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== ph) canvas.height = ph;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const snap = stateRef.current;
      const isMe = snap.side === 'me';
      const elapsed = (now - startTs) * 0.001;
      const anim = lpAnimRef.current;
      let isAnimatingLp = false;
      let ratio = anim.to;
      if (anim.durationMs > 0 && anim.to !== anim.from) {
        const progress = Math.max(0, Math.min(1, (now - anim.startMs) / anim.durationMs));
        const eased = 1 - Math.pow(1 - progress, 3);
        ratio = anim.from + (anim.to - anim.from) * eased;
        if (progress < 1) {
          isAnimatingLp = true;
        } else {
          anim.from = anim.to;
          anim.durationMs = 0;
        }
      }
      ratio = Math.max(0, Math.min(1, ratio));
      displayedRatioRef.current = ratio;

      // 1. Vỏ nền bọc giáp
      ctx.save();
      traceShellPath(ctx, w, h, snap.side);
      const shellGrad = isMe
        ? ctx.createLinearGradient(0, 0, w, h)
        : ctx.createLinearGradient(w, 0, 0, h);
      if (isMe) {
        shellGrad.addColorStop(0, 'rgba(9, 44, 88, 0.96)');
        shellGrad.addColorStop(0.55, 'rgba(5, 22, 52, 0.96)');
        shellGrad.addColorStop(1, 'rgba(3, 12, 32, 0.98)');
      } else {
        shellGrad.addColorStop(0, 'rgba(92, 16, 44, 0.96)');
        shellGrad.addColorStop(0.55, 'rgba(42, 8, 28, 0.96)');
        shellGrad.addColorStop(1, 'rgba(18, 4, 18, 0.98)');
      }
      ctx.fillStyle = shellGrad;
      ctx.fill();

      // Cắt vùng bên trong cho họa tiết công nghệ & ánh bóng trên/dưới
      ctx.clip();

      // Các đường quét chéo phong cách tương lai nhẹ bên trong vỏ giáp
      ctx.strokeStyle = isMe
        ? 'rgba(92, 206, 255, 0.065)'
        : 'rgba(255, 108, 146, 0.065)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let gx = -h; gx < w + h; gx += 12) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx + h * 0.7, h);
      }
      ctx.stroke();

      // Dải cánh bảng tên bên trong vỏ giáp (căn thẳng hàng với CSS .pinfo__identity)
      const avatarSize = Math.round(Math.min(h - 10, Math.max(58, h * 0.84)));
      const avSlant = Math.round(avatarSize * 0.09);
      if (isMe) {
        const wingX = 6 + avatarSize + 2;
        const wingEnd = Math.round(w * 0.86);
        const wingY = Math.round(h * 0.62);
        const wingH = Math.round(h * 0.30);
        const nameGrad = ctx.createLinearGradient(wingX, wingY, wingEnd, wingY);
        nameGrad.addColorStop(0, 'rgba(20, 152, 234, 0.95)');
        nameGrad.addColorStop(0.75, 'rgba(13, 102, 184, 0.90)');
        nameGrad.addColorStop(1, 'rgba(8, 62, 128, 0.68)');
        ctx.beginPath();
        ctx.moveTo(wingX - Math.round(avSlant * 0.45), wingY);
        ctx.lineTo(wingEnd - 10, wingY);
        ctx.lineTo(wingEnd, wingY + wingH);
        ctx.lineTo(wingX - 2, wingY + wingH);
        ctx.closePath();
        ctx.fillStyle = nameGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(138, 236, 255, 0.78)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(wingX - Math.round(avSlant * 0.45), wingY + 0.5);
        ctx.lineTo(wingEnd - 10, wingY + 0.5);
        ctx.stroke();

        // Các vây công nghệ nghiêng gần mép cánh dưới-phải
        drawTechStripes(
          ctx,
          wingEnd + 4,
          wingY + 4,
          3,
          1,
          4.5,
          wingH - 8,
          'rgba(122, 232, 255, 0.55)'
        );
      } else {
        const wingEnd = w - avatarSize - 8;
        const wingStart = Math.round(w * 0.14);
        const wingY = Math.round(h * 0.08);
        const wingH = Math.round(h * 0.30);
        const nameGrad = ctx.createLinearGradient(wingEnd, wingY, wingStart, wingY);
        nameGrad.addColorStop(0, 'rgba(220, 28, 78, 0.95)');
        nameGrad.addColorStop(0.75, 'rgba(148, 15, 54, 0.90)');
        nameGrad.addColorStop(1, 'rgba(84, 8, 36, 0.68)');
        ctx.beginPath();
        ctx.moveTo(wingStart, wingY);
        ctx.lineTo(wingEnd + 2, wingY);
        ctx.lineTo(wingEnd + Math.round(avSlant * 0.45), wingY + wingH);
        ctx.lineTo(wingStart + 10, wingY + wingH);
        ctx.closePath();
        ctx.fillStyle = nameGrad;
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 146, 174, 0.8)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(wingStart + 10, wingY + wingH - 0.5);
        ctx.lineTo(wingEnd + Math.round(avSlant * 0.45), wingY + wingH - 0.5);
        ctx.stroke();

        drawTechStripes(
          ctx,
          wingStart - 4,
          wingY + 4,
          3,
          -1,
          4.5,
          wingH - 8,
          'rgba(255, 142, 172, 0.55)'
        );
      }

      // Ánh sáng lướt bên trong dọc theo viền cong
      if (snap.isTurn && !reduceMotion) {
        const sweep = ((elapsed * 0.55) % 1.6) - 0.3;
        const sx = sweep * w;
        const sweepGrad = ctx.createLinearGradient(sx - 45, 0, sx + 45, h);
        sweepGrad.addColorStop(0, 'rgba(255,255,255,0)');
        sweepGrad.addColorStop(0.5, isMe ? 'rgba(130,240,255,0.16)' : 'rgba(255,130,165,0.16)');
        sweepGrad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sweepGrad;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.restore();

      // 2. Viền neon phát sáng bên ngoài
      ctx.save();
      const rimColor = snap.isDirectTarget
        ? '#ffe580'
        : snap.isTurn
          ? (isMe ? '#7ef3ff' : '#ff6f94')
          : (isMe ? '#35bfff' : '#ff3d6e');
      const glowColor = snap.isDirectTarget
        ? 'rgba(255, 214, 92, 0.85)'
        : snap.isTurn
          ? (isMe ? 'rgba(72, 224, 255, 0.8)' : 'rgba(255, 62, 110, 0.82)')
          : (isMe ? 'rgba(42, 178, 255, 0.55)' : 'rgba(255, 48, 98, 0.55)');

      ctx.shadowColor = glowColor;
      ctx.shadowBlur = snap.isTurn || snap.isDirectTarget ? 14 : 8;
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = snap.isTurn || snap.isDirectTarget ? 2.4 : 1.8;
      traceExposedRimPath(ctx, w, h, snap.side);
      ctx.stroke();

      // Đường viền mảnh phụ bên trong
      ctx.shadowBlur = 0;
      ctx.strokeStyle = isMe ? 'rgba(182, 244, 255, 0.35)' : 'rgba(255, 182, 200, 0.35)';
      ctx.lineWidth = 1;
      traceExposedRimPath(ctx, w, h, snap.side);
      ctx.stroke();
      ctx.restore();

      // 3. Thanh năng lượng LP được vẽ sắc nét trên Canvas gồm nền + phần đầy phát sáng
      const barH = 5;
      const barX = isMe ? avatarSize + 14 : Math.round(w * 0.30);
      const barEnd = isMe ? Math.round(w * 0.76) : w - avatarSize - 14;
      const barW = Math.max(48, barEnd - barX);
      const barY = isMe ? Math.round(h * 0.49) : Math.round(h * 0.82);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(barX + 4, barY);
      ctx.lineTo(barX + barW, barY);
      ctx.lineTo(barX + barW - 4, barY + barH);
      ctx.lineTo(barX, barY + barH);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 8, 20, 0.78)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      if (ratio > 0.005) {
        ctx.clip();
        const fillW = barW * ratio;
        const fillGrad = isMe
          ? ctx.createLinearGradient(barX, barY, barX + fillW, barY)
          : ctx.createLinearGradient(barX + barW - fillW, barY, barX + barW, barY);
        if (isMe) {
          fillGrad.addColorStop(0, '#3be5b8');
          fillGrad.addColorStop(1, '#c8ff9e');
        } else {
          fillGrad.addColorStop(0, '#ffb469');
          fillGrad.addColorStop(1, '#ff3d73');
        }
        ctx.fillStyle = fillGrad;
        ctx.shadowColor = isMe ? 'rgba(90,255,190,0.7)' : 'rgba(255,70,115,0.7)';
        ctx.shadowBlur = 7;
        ctx.fillRect(isMe ? barX : barX + barW - fillW, barY, fillW, barH);
      }
      ctx.restore();

      // 4. Khung chân dung nhân vật (khung vát cạnh + PNG cắt khuôn mặt)
      const ax = isMe ? 6 : w - avatarSize - 6;
      const ay = isMe ? h - avatarSize - 4 : 4;

      ctx.save();
      traceAvatarPath(ctx, ax, ay, avatarSize, avatarSize, snap.side);
      const portBg = ctx.createRadialGradient(
        ax + avatarSize * 0.5,
        ay + avatarSize * 0.42,
        4,
        ax + avatarSize * 0.5,
        ay + avatarSize * 0.5,
        avatarSize * 0.75
      );
      if (isMe) {
        portBg.addColorStop(0, '#1e5e99');
        portBg.addColorStop(0.65, '#0b2548');
        portBg.addColorStop(1, '#040d1f');
      } else {
        portBg.addColorStop(0, '#8f2042');
        portBg.addColorStop(0.65, '#3b0b1f');
        portBg.addColorStop(1, '#130510');
      }
      ctx.fillStyle = portBg;
      ctx.fill();
      ctx.clip();

      // Các vòng cung radar mờ phía sau chân dung
      ctx.strokeStyle = isMe
        ? 'rgba(116, 224, 255, 0.22)'
        : 'rgba(255, 128, 158, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ax + avatarSize * 0.5, ay + avatarSize * 0.5, avatarSize * 0.36, 0, Math.PI * 2);
      ctx.stroke();

      const img = avatarImgRef.current;
      if (img && img.complete && img.naturalWidth > 0) {
        const isNpcPortrait = snap.characterId === 'npc' || String(snap.avatarUrl || '').toLowerCase().includes('npc');
        if (isNpcPortrait && !isCustomAvatarUrl(snap.avatarUrl)) {
          const crop = AVATAR_CROP_PRESETS.npc;
          const sx = img.naturalWidth * crop.sx;
          const sy = img.naturalHeight * crop.sy;
          const sw = img.naturalWidth * crop.sw;
          const sh = img.naturalHeight * crop.sh;
          const scale = Math.max(avatarSize / sw, avatarSize / sh);
          const dw = sw * scale;
          const dh = sh * scale;
          const dx = ax + (avatarSize - dw) * 0.5;
          const dy = ay + (avatarSize - dh) * 0.12;
          ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
        } else {
          // Hiển thị trọn vẹn toàn bộ ảnh avatar/nhân vật vừa khít khung, không cắt xén
          const scale = Math.min(avatarSize / img.naturalWidth, avatarSize / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          const dx = ax + (avatarSize - dw) * 0.5;
          const dy = ay + (avatarSize - dh) * 0.5;
          ctx.drawImage(img, dx, dy, dw, dh);
        }
      } else {
        ctx.fillStyle = isMe ? '#e4f6ff' : '#ffd1dc';
        ctx.font = `900 ${Math.round(avatarSize * 0.38)}px "Orbitron", "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(snap.fallbackInitial || (isMe ? 'D' : 'AI'), ax + avatarSize * 0.5, ay + avatarSize * 0.52);
      }

      // Lớp phủ tối nhẹ ở đáy bên trong để nhân vật nằm gọn trong khung
      const vig = ctx.createLinearGradient(0, ay + avatarSize * 0.62, 0, ay + avatarSize);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(2,8,20,0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(ax, ay, avatarSize, avatarSize);
      ctx.restore();

      // Viền kim loại-neon quanh chân dung
      ctx.save();
      traceAvatarPath(ctx, ax, ay, avatarSize, avatarSize, snap.side);
      ctx.strokeStyle = snap.isTurn
        ? '#ffe59c'
        : (isMe ? '#70e0ff' : '#ff7b9a');
      ctx.lineWidth = 2;
      ctx.shadowColor = isMe ? 'rgba(84,224,255,0.65)' : 'rgba(255,80,122,0.65)';
      ctx.shadowBlur = 6;
      ctx.stroke();
      ctx.restore();

      if (isAnimatingLp || (!reduceMotion && (snap.isTurn || snap.isDirectTarget))) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const scheduleRedraw = () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(drawFrame);
    };

    redrawUiRef.current = scheduleRedraw;
    scheduleRedraw();
    if (typeof ResizeObserver === 'function') {
      observer = new ResizeObserver(scheduleRedraw);
      observer.observe(host);
    }
    window.addEventListener('resize', scheduleRedraw);

    return () => {
      disposed = true;
      redrawUiRef.current = null;
      if (rafId) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleRedraw);
    };
  }, [side, avatarUrl, characterId, fallbackInitial, isTurn, isDirectTarget]);

  return (
    <div ref={hostRef} className="duel-hud-frame" aria-hidden="true">
      <canvas ref={threeCanvasRef} className="duel-hud-frame__three" />
      <canvas ref={uiCanvasRef} className="duel-hud-frame__canvas" />
    </div>
  );
}
