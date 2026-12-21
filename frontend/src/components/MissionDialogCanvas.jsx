import { useEffect, useRef } from 'react';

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

function traceChamferRect(ctx, x, y, w, h, cut) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

function drawMillenniumEye(ctx, cx, cy, r, alpha = 1, glow = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  if (glow) {
    ctx.shadowColor = 'rgba(255, 206, 86, 0.78)';
    ctx.shadowBlur = 12;
  }

  ctx.beginPath();
  ctx.moveTo(-r * 0.92, -r * 0.25);
  ctx.lineTo(r * 0.92, -r * 0.25);
  ctx.lineTo(0, r * 1.08);
  ctx.closePath();
  ctx.strokeStyle = '#f5cb66';
  ctx.lineWidth = Math.max(1.4, r * 0.12);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-r * 0.95, 0);
  ctx.quadraticCurveTo(0, -r * 0.68, r * 0.95, 0);
  ctx.quadraticCurveTo(0, r * 0.68, -r * 0.95, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(18, 36, 78, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#ffe188';
  ctx.lineWidth = Math.max(1.4, r * 0.13);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = '#ffd76b';
  ctx.fill();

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

export default function MissionDialogCanvas({ dialogRef, variant = 'chest' }) {
  const glCanvasRef = useRef(null);
  const canvas2dRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef?.current;
    const glCanvas = glCanvasRef.current;
    const canvas2d = canvas2dRef.current;
    if (!dialog || !glCanvas || !canvas2d) return undefined;

    const ctx = canvas2d.getContext('2d');
    if (!ctx) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let disposed = false;
    let rafId = 0;
    let renderer = null;
    let scene = null;
    let camera = null;
    let ringGroup = null;
    let particles = null;
    let plateGeo = null;
    let plateMat = null;
    let plateMesh = null;
    let ringGeos = [];
    let ringMats = [];
    let particleGeo = null;
    let particleMat = null;
    let glActive = false;

    const size = { w: 560, h: 420, dpr: 1 };
    const cut = 15;

    const rebuildGlPlate = (THREE, w, h) => {
      if (!scene || !THREE) return;
      if (plateMesh) {
        scene.remove(plateMesh);
        plateGeo?.dispose();
        plateMat?.dispose();
      }
      const hw = w / 2 - 2;
      const hh = h / 2 - 2;
      const shape = new THREE.Shape();
      shape.moveTo(-hw + cut, hh);
      shape.lineTo(hw - cut, hh);
      shape.lineTo(hw, hh - cut);
      shape.lineTo(hw, -hh + cut);
      shape.lineTo(hw - cut, -hh);
      shape.lineTo(-hw + cut, -hh);
      shape.lineTo(-hw, -hh + cut);
      shape.lineTo(-hw, hh - cut);
      shape.closePath();

      plateGeo = new THREE.ShapeGeometry(shape);
      plateMat = new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          uHeight: { value: h },
          uGlow: { value: variant === 'celebration' ? 1.0 : 0.72 }
        },
        vertexShader: `
          varying vec2 vPos;
          void main() {
            vPos = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uHeight;
          uniform float uGlow;
          varying vec2 vPos;
          void main() {
            float yNorm = clamp((vPos.y / uHeight) + 0.5, 0.0, 1.0);
            vec3 bottomCol = vec3(0.055, 0.094, 0.212);
            vec3 midCol = vec3(0.086, 0.145, 0.306);
            vec3 topCol = vec3(0.098, 0.235, 0.455);
            vec3 col = yNorm < 0.55
              ? mix(bottomCol, midCol, yNorm / 0.55)
              : mix(midCol, topCol, (yNorm - 0.55) / 0.45);
            float radial = exp(-length(vec2(vPos.x * 0.004, (vPos.y - uHeight * 0.22) * 0.005)) * 1.8);
            col += vec3(0.10, 0.24, 0.44) * radial * uGlow;
            gl_FragColor = vec4(col, 0.96);
          }
        `
      });
      plateMesh = new THREE.Mesh(plateGeo, plateMat);
      plateMesh.position.z = -4;
      scene.add(plateMesh);
    };

    const syncSize = (THREE) => {
      const rect = dialog.getBoundingClientRect();
      const w = Math.max(280, Math.round(rect.width || 560));
      const h = Math.max(240, Math.round(rect.height || 420));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (size.w === w && size.h === h && size.dpr === dpr) return false;

      size.w = w;
      size.h = h;
      size.dpr = dpr;
      canvas2d.width = Math.round(w * dpr);
      canvas2d.height = Math.round(h * dpr);

      if (renderer && camera) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = h / 2;
        camera.bottom = -h / 2;
        camera.updateProjectionMatrix();
        if (THREE) rebuildGlPlate(THREE, w, h);
      }
      return true;
    };

    const draw2dFrame = (now) => {
      const { w, h, dpr } = size;
      const t = reduceMotion ? 1.2 : now * 0.001;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Nếu không có WebGL dự phòng, vẽ tấm nền vát xanh navy đậm bằng 2D
      if (!glActive) {
        traceChamferRect(ctx, 2, 2, w - 4, h - 4, cut);
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, '#193c74');
        bgGrad.addColorStop(0.42, '#16254e');
        bgGrad.addColorStop(1, '#0e1836');
        ctx.fillStyle = bgGrad;
        ctx.fill();
      }

      // Dải sáng phần đầu cho hộp thoại rương
      if (variant === 'chest') {
        ctx.save();
        traceChamferRect(ctx, 4, 4, w - 8, h - 8, cut - 2);
        ctx.clip();
        const headerGrad = ctx.createLinearGradient(0, 0, 0, 84);
        headerGrad.addColorStop(0, 'rgba(30, 118, 206, 0.52)');
        headerGrad.addColorStop(1, 'rgba(13, 52, 112, 0.14)');
        ctx.fillStyle = headerGrad;
        ctx.fillRect(0, 0, w, 84);
        ctx.beginPath();
        ctx.moveTo(14, 84);
        ctx.lineTo(w - 14, 84);
        ctx.strokeStyle = 'rgba(122, 186, 255, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      // Vòng tròn ma thuật mờ xoay + hình chìm Con Mắt Ngàn Năm
      const sigilX = w * 0.5;
      const sigilY = variant === 'celebration' ? Math.min(h * 0.38, 150) : h * 0.54;
      const sigilR = Math.min(110, Math.min(w, h) * 0.24);
      ctx.save();
      ctx.translate(sigilX, sigilY);
      ctx.rotate(t * 0.08);
      ctx.strokeStyle = variant === 'celebration'
        ? 'rgba(255, 215, 108, 0.14)'
        : 'rgba(72, 162, 255, 0.13)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, sigilR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, sigilR * 0.82, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i += 1) {
        const a = (Math.PI * 2 * i) / 6;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * sigilR * 0.82, Math.sin(a) * sigilR * 0.82);
        ctx.lineTo(Math.cos(a + Math.PI / 3) * sigilR * 0.82, Math.sin(a + Math.PI / 3) * sigilR * 0.82);
        ctx.stroke();
      }
      ctx.restore();

      // Ấn triện Con Mắt Ngàn Năm vàng chúc mừng ở phía trên
      if (variant === 'celebration') {
        const sealY = 64;
        const wingScale = Math.min(0.72, w / 680);
        drawWing(ctx, w * 0.5 - 40, sealY - 2, -1, wingScale);
        drawWing(ctx, w * 0.5 + 40, sealY - 2, 1, wingScale);

        const aura = ctx.createRadialGradient(w * 0.5, sealY, 6, w * 0.5, sealY, 44);
        aura.addColorStop(0, 'rgba(255, 226, 120, 0.45)');
        aura.addColorStop(1, 'rgba(255, 200, 80, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(w * 0.5, sealY, 44, 0, Math.PI * 2);
        ctx.fill();

        drawMillenniumEye(ctx, w * 0.5, sealY, 22, 0.98, true);
      } else {
        const wingScale = Math.min(0.66, w / 760);
        drawWing(ctx, w * 0.5 - 128, 30, -1, wingScale);
        drawWing(ctx, w * 0.5 + 128, 30, 1, wingScale);
      }

      // Khung chứa phần thưởng tối vát góc bên trong (đồng bộ với hộp phần thưởng DOM nếu có)
      const rewardEl = dialog.querySelector(
        variant === 'chest' ? '.mission-chest-detail__rewards' : '.mission-rewards'
      );
      if (rewardEl) {
        const dRect = dialog.getBoundingClientRect();
        const rRect = rewardEl.getBoundingClientRect();
        const rx = rRect.left - dRect.left;
        const ry = rRect.top - dRect.top;
        const rw = rRect.width;
        const rh = rRect.height;
        if (rw > 40 && rh > 40) {
          traceChamferRect(ctx, rx, ry, rw, rh, 10);
          ctx.fillStyle = 'rgba(10, 16, 36, 0.82)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(92, 152, 232, 0.48)';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          traceChamferRect(ctx, rx + 4, ry + 4, rw - 8, rh - 8, 7);
          ctx.strokeStyle = 'rgba(255, 218, 122, 0.24)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      // Khung đôi vàng + xanh ánh kim vát góc phong cách Yu-Gi-Oh! bên ngoài
      traceChamferRect(ctx, 2, 2, w - 4, h - 4, cut);
      const outerGold = ctx.createLinearGradient(0, 0, w, h);
      outerGold.addColorStop(0, '#ffe38d');
      outerGold.addColorStop(0.25, '#89b4ef');
      outerGold.addColorStop(0.5, '#ffe38d');
      outerGold.addColorStop(0.75, '#7faee8');
      outerGold.addColorStop(1, '#ffe38d');
      ctx.strokeStyle = outerGold;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      traceChamferRect(ctx, 7, 7, w - 14, h - 14, Math.max(8, cut - 4));
      ctx.strokeStyle = 'rgba(72, 154, 244, 0.58)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Khung góc kim loại màu vàng
      const cornerLen = 28;
      ctx.strokeStyle = '#ffd978';
      ctx.lineWidth = 2.2;
      const corners = [
        [[13, 4 + cornerLen], [13, 13], [4 + cornerLen, 13]],
        [[w - 4 - cornerLen, 13], [w - 13, 13], [w - 13, 4 + cornerLen]],
        [[13, h - 4 - cornerLen], [13, h - 13], [4 + cornerLen, h - 13]],
        [[w - 4 - cornerLen, h - 13], [w - 13, h - 13], [w - 13, h - 4 - cornerLen]]
      ];
      for (const poly of corners) {
        ctx.beginPath();
        ctx.moveTo(poly[0][0], poly[0][1]);
        ctx.lineTo(poly[1][0], poly[1][1]);
        ctx.lineTo(poly[2][0], poly[2][1]);
        ctx.stroke();
      }

      // Ngọc Con Mắt Ngàn Năm ở chính giữa cạnh dưới
      drawMillenniumEye(ctx, w * 0.5, h - 13, 11, 0.95, true);
    };

    let threeModule = null;

    const frame = (now) => {
      if (disposed) return;
      syncSize(threeModule);
      if (glActive && renderer && scene && camera) {
        const t = reduceMotion ? 0 : now * 0.001;
        if (ringGroup) {
          ringGroup.rotation.z = t * 0.14;
        }
        if (particles) {
          particles.rotation.z = -t * 0.05;
        }
        renderer.render(scene, camera);
      }
      draw2dFrame(now);
      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        syncSize(threeModule);
        if (reduceMotion) frame(performance.now());
      })
      : null;
    observer?.observe(dialog);

    (async () => {
      syncSize(null);
      const THREE = await loadThreeModule();
      if (disposed) return;
      threeModule = THREE;
      if (THREE) {
        try {
          renderer = new THREE.WebGLRenderer({
            canvas: glCanvas,
            alpha: true,
            antialias: true,
            powerPreference: 'high-performance'
          });
          renderer.setClearColor(0x000000, 0);
          renderer.setPixelRatio(size.dpr);
          renderer.setSize(size.w, size.h, false);

          scene = new THREE.Scene();
          camera = new THREE.OrthographicCamera(
            -size.w / 2,
            size.w / 2,
            size.h / 2,
            -size.h / 2,
            0.1,
            100
          );
          camera.position.z = 20;

          rebuildGlPlate(THREE, size.w, size.h);

          ringGroup = new THREE.Group();
          ringGroup.position.set(0, variant === 'celebration' ? 50 : -12, -2);
          const r1 = new THREE.RingGeometry(82, 84, 48);
          const r2 = new THREE.RingGeometry(108, 109.5, 48);
          const m1 = new THREE.MeshBasicMaterial({
            color: variant === 'celebration' ? 0xffdb78 : 0x56b2ff,
            transparent: true,
            opacity: 0.16,
            side: THREE.DoubleSide
          });
          const m2 = new THREE.MeshBasicMaterial({
            color: 0x6ec3ff,
            transparent: true,
            opacity: 0.12,
            side: THREE.DoubleSide
          });
          ringGeos.push(r1, r2);
          ringMats.push(m1, m2);
          ringGroup.add(new THREE.Mesh(r1, m1));
          ringGroup.add(new THREE.Mesh(r2, m2));
          scene.add(ringGroup);

          const count = 28;
          const positions = new Float32Array(count * 3);
          for (let i = 0; i < count; i += 1) {
            positions[i * 3] = (Math.random() - 0.5) * size.w * 0.85;
            positions[i * 3 + 1] = (Math.random() - 0.5) * size.h * 0.85;
            positions[i * 3 + 2] = -1;
          }
          particleGeo = new THREE.BufferGeometry();
          particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
          particleMat = new THREE.PointsMaterial({
            color: variant === 'celebration' ? 0xffe48d : 0x89ceff,
            size: 3.2,
            transparent: true,
            opacity: 0.42
          });
          particles = new THREE.Points(particleGeo, particleMat);
          scene.add(particles);
          glActive = true;
        } catch {
          glActive = false;
        }
      }
      if (!disposed) {
        frame(performance.now());
      }
    })();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      plateGeo?.dispose();
      plateMat?.dispose();
      ringGeos.forEach((g) => g.dispose());
      ringMats.forEach((m) => m.dispose());
      particleGeo?.dispose();
      particleMat?.dispose();
      renderer?.dispose();
    };
  }, [dialogRef, variant]);

  return (
    <>
      <canvas ref={glCanvasRef} className="mission-dialog__gl" aria-hidden="true" />
      <canvas ref={canvas2dRef} className="mission-dialog__canvas" aria-hidden="true" />
    </>
  );
}
