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

function traceHexButtonPath(ctx, x, y, w, h, tip) {
  const cy = y + h / 2;
  ctx.beginPath();
  ctx.moveTo(x, cy);
  ctx.lineTo(x + tip, y);
  ctx.lineTo(x + w - tip, y);
  ctx.lineTo(x + w, cy);
  ctx.lineTo(x + w - tip, y + h);
  ctx.lineTo(x + tip, y + h);
  ctx.closePath();
}

function drawTipOrnament(ctx, cx, cy, size, dir) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx + dir * size * 1.15, cy);
  ctx.lineTo(cx, cy - size * 0.68);
  ctx.lineTo(cx - dir * size * 0.55, cy);
  ctx.lineTo(cx, cy + size * 0.68);
  ctx.closePath();
  ctx.fillStyle = '#e7ffba';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = '#6da621';
  ctx.stroke();
  ctx.restore();
}

function StartButton3D({ onClick, disabled = false }) {
  const buttonRef = useRef(null);
  const glCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const stateRef = useRef({
    hover: false,
    pressed: false,
    disabled
  });

  stateRef.current.disabled = disabled;

  useEffect(() => {
    const button = buttonRef.current;
    const glCanvas = glCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!button || !glCanvas || !overlayCanvas) return undefined;

    const ctx = overlayCanvas.getContext('2d');
    if (!ctx) return undefined;

    let disposed = false;
    let rafId = 0;
    let renderer = null;
    let scene = null;
    let camera = null;
    let plateGeo = null;
    let rimGeo = null;
    let plateMat = null;
    let rimMat = null;
    let buttonGroup = null;
    let glActive = false;

    const size = { w: 340, h: 64, dpr: 1 };
    const startMs = performance.now();

    const syncCanvasSize = () => {
      const rect = button.getBoundingClientRect();
      const w = Math.max(220, Math.round(rect.width || 340));
      const h = Math.max(52, Math.round(rect.height || 64));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (size.w === w && size.h === h && size.dpr === dpr) return false;
      size.w = w;
      size.h = h;
      size.dpr = dpr;

      overlayCanvas.width = Math.round(w * dpr);
      overlayCanvas.height = Math.round(h * dpr);
      overlayCanvas.style.width = `${w}px`;
      overlayCanvas.style.height = `${h}px`;

      if (renderer && camera) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = h / 2;
        camera.bottom = -h / 2;
        camera.updateProjectionMatrix();
      }
      return true;
    };

    const draw2DOverlay = (elapsedSec) => {
      const { w, h, dpr } = size;
      const hover = stateRef.current.hover && !stateRef.current.disabled;
      const pressed = stateRef.current.pressed && !stateRef.current.disabled;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const padX = 8;
      const padY = 5;
      const bw = w - padX * 2;
      const bh = h - padY * 2;
      const tip = Math.round(bh * 0.44);

      ctx.save();
      if (pressed) {
        ctx.translate(0, 1.5);
      }

      // Thân lục giác xanh lá vát cạnh nền (hiển thị khi tắt WebGL hoặc hòa trộn nhẹ dưới lớp ánh 3D)
      traceHexButtonPath(ctx, padX, padY, bw, bh, tip);
      if (!glActive) {
        const bgGrad = ctx.createLinearGradient(0, padY, 0, padY + bh);
        bgGrad.addColorStop(0, hover ? '#c9fa70' : '#b9f45a');
        bgGrad.addColorStop(0.52, hover ? '#84cc2d' : '#77bd24');
        bgGrad.addColorStop(1, hover ? '#4e9614' : '#43850f');
        ctx.fillStyle = bgGrad;
        ctx.fill();
      } else {
        ctx.fillStyle = hover ? 'rgba(185, 244, 90, 0.14)' : 'rgba(119, 189, 36, 0.08)';
        ctx.fill();
      }

      // Điểm nhấn phản chiếu vát cạnh bên trong sắc nét & các đường vòm hoa văn tinh tế
      ctx.save();
      ctx.clip();
      const topSheen = ctx.createLinearGradient(0, padY, 0, padY + bh * 0.55);
      topSheen.addColorStop(0, hover ? 'rgba(255, 255, 224, 0.42)' : 'rgba(255, 255, 224, 0.28)');
      topSheen.addColorStop(1, 'rgba(255, 255, 224, 0)');
      ctx.fillStyle = topSheen;
      ctx.fillRect(padX, padY, bw, bh * 0.55);

      const sweepX = ((elapsedSec * 90) % (bw + 160)) - 80;
      const sweepGrad = ctx.createLinearGradient(sweepX - 42, 0, sweepX + 42, 0);
      sweepGrad.addColorStop(0, 'rgba(255, 255, 235, 0)');
      sweepGrad.addColorStop(0.5, hover ? 'rgba(255, 255, 235, 0.28)' : 'rgba(255, 255, 235, 0.14)');
      sweepGrad.addColorStop(1, 'rgba(255, 255, 235, 0)');
      ctx.fillStyle = sweepGrad;
      ctx.fillRect(padX, padY, bw, bh);
      ctx.restore();

      // Viền vát cạnh ngoài sắc sảo
      traceHexButtonPath(ctx, padX, padY, bw, bh, tip);
      ctx.lineWidth = hover ? 2.6 : 2.2;
      const rimGrad = ctx.createLinearGradient(0, padY, 0, padY + bh);
      rimGrad.addColorStop(0, '#f1ffd1');
      rimGrad.addColorStop(0.5, '#d9fba7');
      rimGrad.addColorStop(1, '#98d642');
      ctx.strokeStyle = rimGrad;
      ctx.stroke();

      // Viền vát cạnh trong sắc nét
      traceHexButtonPath(ctx, padX + 4, padY + 4, bw - 8, bh - 8, Math.max(8, tip - 4));
      ctx.lineWidth = 1;
      ctx.strokeStyle = hover ? 'rgba(255, 255, 230, 0.72)' : 'rgba(255, 255, 218, 0.48)';
      ctx.stroke();

      // Họa tiết kim cương hai bên tại các đầu nhọn sắc nét
      drawTipOrnament(ctx, padX + 1, padY + bh / 2, 5.5, -1);
      drawTipOrnament(ctx, padX + bw - 1, padY + bh / 2, 5.5, 1);

      // Chữ căn giữa sắc nét
      ctx.font = '900 22px "Chakra Petch", "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(24, 48, 6, 0.92)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = '#f9ffe9';
      ctx.fillText('Bắt Đầu', w / 2, h / 2 + 1);

      ctx.restore();
    };

    const renderFrame = (now) => {
      if (disposed) return;
      syncCanvasSize();
      const elapsedSec = (now - startMs) * 0.001;
      const hover = stateRef.current.hover && !stateRef.current.disabled;
      const pressed = stateRef.current.pressed && !stateRef.current.disabled;

      if (glActive && renderer && scene && camera && buttonGroup) {
        const targetScale = pressed ? 0.985 : hover ? 1.025 : 1.0;
        buttonGroup.scale.x += (targetScale - buttonGroup.scale.x) * 0.22;
        buttonGroup.scale.y += (targetScale - buttonGroup.scale.y) * 0.22;
        if (plateMat) {
          plateMat.uniforms.uTime.value = elapsedSec;
          plateMat.uniforms.uHover.value += ((hover ? 1 : 0) - plateMat.uniforms.uHover.value) * 0.18;
        }
        renderer.render(scene, camera);
      }

      draw2DOverlay(elapsedSec);
      rafId = window.requestAnimationFrame(renderFrame);
    };

    (async () => {
      syncCanvasSize();
      const THREE = await loadThreeModule();
      if (disposed) return;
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

          const bw = size.w - 16;
          const bh = size.h - 10;
          const tip = bh * 0.44;
          const hw = bw / 2;
          const hh = bh / 2;

          const hexShape = new THREE.Shape();
          hexShape.moveTo(-hw, 0);
          hexShape.lineTo(-hw + tip, hh);
          hexShape.lineTo(hw - tip, hh);
          hexShape.lineTo(hw, 0);
          hexShape.lineTo(hw - tip, -hh);
          hexShape.lineTo(-hw + tip, -hh);
          hexShape.closePath();

          plateGeo = new THREE.ShapeGeometry(hexShape);
          plateMat = new THREE.ShaderMaterial({
            transparent: true,
            uniforms: {
              uTime: { value: 0 },
              uHover: { value: 0 },
              uWidth: { value: bw },
              uHeight: { value: bh }
            },
            vertexShader: `
              varying vec2 vPos;
              void main() {
                vPos = position.xy;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              }
            `,
            fragmentShader: `
              uniform float uTime;
              uniform float uHover;
              uniform float uWidth;
              uniform float uHeight;
              varying vec2 vPos;
              void main() {
                float t = clamp((vPos.y / uHeight) + 0.5, 0.0, 1.0);
                vec3 bottomCol = vec3(0.263, 0.522, 0.059);
                vec3 midCol = vec3(0.467, 0.741, 0.141);
                vec3 topCol = vec3(0.725, 0.957, 0.353);
                vec3 base = t < 0.48
                  ? mix(bottomCol, midCol, t / 0.48)
                  : mix(midCol, topCol, (t - 0.48) / 0.52);
                float sweepCenter = mod(uTime * 150.0, uWidth + 160.0) - (uWidth * 0.5 + 80.0);
                float diagDist = abs((vPos.x - vPos.y * 0.42) - sweepCenter);
                float sweep = smoothstep(38.0, 0.0, diagDist) * (0.14 + 0.16 * uHover);
                float pulse = 0.03 * sin(uTime * 2.4 + vPos.x * 0.02);
                vec3 finalCol = base + vec3(0.08 * uHover + pulse + sweep);
                gl_FragColor = vec4(finalCol, 0.98);
              }
            `
          });

          buttonGroup = new THREE.Group();
          const plateMesh = new THREE.Mesh(plateGeo, plateMat);
          buttonGroup.add(plateMesh);

          const rimPoints = [
            new THREE.Vector3(-hw, 0, 0.5),
            new THREE.Vector3(-hw + tip, hh, 0.5),
            new THREE.Vector3(hw - tip, hh, 0.5),
            new THREE.Vector3(hw, 0, 0.5),
            new THREE.Vector3(hw - tip, -hh, 0.5),
            new THREE.Vector3(-hw + tip, -hh, 0.5),
            new THREE.Vector3(-hw, 0, 0.5)
          ];
          rimGeo = new THREE.BufferGeometry().setFromPoints(rimPoints);
          rimMat = new THREE.LineBasicMaterial({
            color: 0xd9fba7,
            transparent: true,
            opacity: 0.95
          });
          const rimLine = new THREE.Line(rimGeo, rimMat);
          buttonGroup.add(rimLine);

          scene.add(buttonGroup);
          glActive = true;
        } catch {
          glActive = false;
        }
      }
      if (!disposed) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    })();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      plateGeo?.dispose();
      rimGeo?.dispose();
      plateMat?.dispose();
      rimMat?.dispose();
      renderer?.dispose();
    };
  }, []);

  return (
    <button
      ref={buttonRef}
      className="start-screen__button"
      id="startGame"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Bắt Đầu"
      onMouseEnter={() => { stateRef.current.hover = true; }}
      onMouseLeave={() => {
        stateRef.current.hover = false;
        stateRef.current.pressed = false;
      }}
      onMouseDown={() => { stateRef.current.pressed = true; }}
      onMouseUp={() => { stateRef.current.pressed = false; }}
    >
      <canvas ref={glCanvasRef} className="start-screen__button-gl" aria-hidden="true" />
      <canvas ref={overlayCanvasRef} className="start-screen__button-2d" aria-hidden="true" />
      <span className="start-screen__button-sr">Bắt Đầu</span>
    </button>
  );
}

export default StartButton3D;
