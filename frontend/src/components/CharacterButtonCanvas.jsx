import React, { useEffect, useRef, useState } from 'react';
import { resolveThreeUrl } from '../renderers/millenniumCanvas.js';

function drawChibiYugiButton(ctx, w, h, time, hovered) {
  ctx.clearRect(0, 0, w, h);

  const scale = Math.min(w, h) / 140;
  const cx = w * 0.48;
  const cy = h * 0.56;
  const ringR = 45;
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.6);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 1. Bóng đổ ngoài & vòng kim loại
  ctx.save();
  ctx.shadowColor = hovered ? 'rgba(0, 232, 255, 0.55)' : 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = hovered ? 16 : 12;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 5, 0, Math.PI * 2);
  ctx.fillStyle = '#241f31';
  ctx.fill();
  ctx.restore();

  // Vòng vát ngoài ánh bạc-tím kim loại
  const outerRingGrad = ctx.createLinearGradient(-ringR, -ringR, ringR, ringR);
  outerRingGrad.addColorStop(0, '#cfc8dc');
  outerRingGrad.addColorStop(0.4, '#7b718e');
  outerRingGrad.addColorStop(0.75, '#4c435e');
  outerRingGrad.addColorStop(1, '#bdb4cc');
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 5, 0, Math.PI * 2);
  ctx.fillStyle = outerRingGrad;
  ctx.fill();
  ctx.strokeStyle = '#181424';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Rãnh viền tối bên trong
  ctx.beginPath();
  ctx.arc(0, 0, ringR + 1, 0, Math.PI * 2);
  ctx.fillStyle = '#1d1b2b';
  ctx.fill();

  // Vòng cyan phát sáng rực rỡ
  ctx.save();
  ctx.shadowColor = '#00eaff';
  ctx.shadowBlur = (hovered ? 12 : 7) + pulse * 4;
  ctx.strokeStyle = hovered ? '#72f8ff' : '#24eeff';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Nền tròn xanh dương tối bên trong
  const bgGrad = ctx.createRadialGradient(-8, -12, 4, 0, 0, ringR - 3);
  bgGrad.addColorStop(0, '#364d8c');
  bgGrad.addColorStop(0.65, '#192552');
  bgGrad.addColorStop(1, '#0c1330');
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 3, 0, Math.PI * 2);
  ctx.fillStyle = bgGrad;
  ctx.fill();

  // 2. Phần thân/vai cắt gọn bên trong hình tròn
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, ringR - 3, 0, Math.PI * 2);
  ctx.clip();

  // Áo khoác xanh & cổ áo
  const shirtGrad = ctx.createLinearGradient(-22, 20, 22, 46);
  shirtGrad.addColorStop(0, '#3b589c');
  shirtGrad.addColorStop(1, '#182856');
  ctx.fillStyle = shirtGrad;
  ctx.beginPath();
  ctx.moveTo(-24, 46);
  ctx.quadraticCurveTo(-18, 28, -8, 26);
  ctx.lineTo(10, 26);
  ctx.quadraticCurveTo(22, 29, 26, 46);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#111626';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Cổ + bóng đổ
  ctx.fillStyle = '#c8a696';
  ctx.fillRect(-5.5, 19, 11, 11);
  ctx.fillStyle = 'rgba(70, 42, 34, 0.55)';
  ctx.beginPath();
  ctx.ellipse(0, 23, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. Chibi Yugi tràn viền (bật ra ngoài hình tròn!)
  const bob = hovered ? Math.sin(time * 4) * 1.4 : Math.sin(time * 2.2) * 0.7;
  ctx.save();
  ctx.translate(0, bob);

  // Tóc đen-xám chỉa phía sau (tràn lên trên, sang trái và sang phải!)
  const hairGrad = ctx.createLinearGradient(-46, -58, 48, 20);
  hairGrad.addColorStop(0, '#5a6173');
  hairGrad.addColorStop(0.45, '#3b404e');
  hairGrad.addColorStop(1, '#20232d');
  ctx.fillStyle = hairGrad;
  ctx.beginPath();
  // Nhọn dưới bên trái nhô ra ngoài vòng tròn
  ctx.moveTo(-31, -8);
  ctx.lineTo(-47, -23);
  ctx.lineTo(-33, -24);
  // Nhọn trên bên trái
  ctx.lineTo(-39, -43);
  ctx.lineTo(-24, -36);
  // Nhọn cao trên cùng bên trái
  ctx.lineTo(-21, -56);
  ctx.lineTo(-8, -42);
  // Nhọn đỉnh lớn đặc trưng ở trên bên phải
  ctx.lineTo(18, -61);
  ctx.lineTo(24, -35);
  // Nhọn trên bên phải
  ctx.lineTo(44, -40);
  ctx.lineTo(34, -22);
  // Nhọn giữa bên phải
  ctx.lineTo(54, -18);
  ctx.lineTo(36, -5);
  // Nhọn dưới bên phải
  ctx.lineTo(46, 5);
  ctx.lineTo(29, 12);
  // Vòng ra phía sau cằm/hàm
  ctx.lineTo(16, 22);
  ctx.lineTo(-22, 18);
  ctx.lineTo(-30, 4);
  ctx.closePath();
  ctx.fill();

  // Mảng sáng kim loại nhẹ trên chóp nhọn trên-phải
  ctx.fillStyle = 'rgba(190, 204, 232, 0.22)';
  ctx.beginPath();
  ctx.moveTo(-4, -40);
  ctx.lineTo(17, -59);
  ctx.lineTo(13, -36);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#12141c';
  ctx.lineWidth = 2;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Nền khuôn mặt
  const skinGrad = ctx.createRadialGradient(-2, 8, 2, -2, 6, 28);
  skinGrad.addColorStop(0, '#f5dfd0');
  skinGrad.addColorStop(0.75, '#e2c3b3');
  skinGrad.addColorStop(1, '#c59d8d');
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.moveTo(-25, -14);
  ctx.quadraticCurveTo(-27, 10, -16, 21);
  ctx.quadraticCurveTo(-4, 27, 12, 22);
  ctx.quadraticCurveTo(24, 15, 24, -12);
  ctx.quadraticCurveTo(0, -26, -25, -14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#332224';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Dải bóng đổ mềm đầy kịch tính ngang vùng mắt trên/trán (khớp ảnh tham chiếu!)
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(-25, -14);
  ctx.quadraticCurveTo(-27, 10, -16, 21);
  ctx.quadraticCurveTo(-4, 27, 12, 22);
  ctx.quadraticCurveTo(24, 15, 24, -12);
  ctx.quadraticCurveTo(0, -26, -25, -14);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = 'rgba(128, 92, 86, 0.34)';
  ctx.fillRect(-30, -26, 60, 32);
  ctx.restore();

  // Đôi mắt anime chibi biểu cảm
  const drawEye = (ex, ey, rx, ry, browTilt) => {
    ctx.save();
    // Tròng trắng mắt
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b141a';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    // Mống mắt
    ctx.fillStyle = '#2d1c24';
    ctx.beginPath();
    ctx.ellipse(ex + 0.8, ey + 0.4, rx * 0.62, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();

    // Điểm phản quang sáng
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 1.2, ey - 2.2, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ex + 1.8, ey + 2.2, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // Lông mày kiên định
    ctx.strokeStyle = '#2a1c1e';
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - rx - 1, ey - ry - 1.5 - browTilt);
    ctx.quadraticCurveTo(ex, ey - ry - 3, ex + rx + 1, ey - ry + browTilt);
    ctx.stroke();
    ctx.restore();
  };

  drawEye(-13, 5, 6.2, 6.8, 1.8);
  drawEye(6, 5, 6.4, 7.0, -1.8);

  // Chấm mũi nhỏ dễ thương & nụ cười tự tin nhếch nhẹ
  ctx.fillStyle = '#9c7368';
  ctx.beginPath();
  ctx.arc(-4.5, 13.5, 1.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#6c4944';
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8, 18.2);
  ctx.quadraticCurveTo(-3.5, 19.6, 0.5, 17.8);
  ctx.stroke();

  // Tóc mái vàng óng đặc trưng & các lọn tóc uốn (vương miện chữ M + lọn hai bên dài)
  const goldGrad = ctx.createLinearGradient(-28, -32, 24, 30);
  goldGrad.addColorStop(0, '#ffe478');
  goldGrad.addColorStop(0.55, '#f2b638');
  goldGrad.addColorStop(1, '#c87e16');
  ctx.fillStyle = goldGrad;
  ctx.beginPath();
  // Lọn tóc bên trái uốn cong xuống vào trong
  ctx.moveTo(-26, -12);
  ctx.quadraticCurveTo(-35, 2, -26, 15);
  ctx.quadraticCurveTo(-24, 4, -20, -4);
  // Tóc mái zigzag chữ M bên trong ngang trán
  ctx.lineTo(-14, -18);
  ctx.lineTo(-6, -10);
  ctx.lineTo(1, -20);
  ctx.lineTo(5, -7);
  ctx.lineTo(13, -8);
  // Lọn tóc dài bên phải rủ xuống qua cằm & đè lên viền!
  ctx.quadraticCurveTo(21, 8, 8, 30);
  ctx.quadraticCurveTo(28, 18, 28, -6);
  // Đường viền trên của phần tóc mái vàng
  ctx.quadraticCurveTo(23, -27, 9, -24);
  ctx.lineTo(2, -32);
  ctx.lineTo(-8, -22);
  ctx.lineTo(-17, -30);
  ctx.quadraticCurveTo(-26, -24, -26, -12);
  ctx.closePath();
  ctx.fill();

  // Ánh vàng sáng nổi bật dọc theo tóc mái
  ctx.strokeStyle = '#fff0a8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-22, -16);
  ctx.lineTo(-16, -27);
  ctx.lineTo(-8, -19);
  ctx.lineTo(1, -29);
  ctx.stroke();

  ctx.strokeStyle = '#5c3608';
  ctx.lineWidth = 1.7;
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();

  // 4. Nhãn "Nhân vật" sắc nét ở cạnh dưới hình tròn (khớp ảnh tham chiếu)
  ctx.save();
  ctx.font = '800 18px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#090e22';
  ctx.lineWidth = 4.5;
  ctx.strokeText('Nhân vật', 0, ringR + 3);
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Nhân vật', 0, ringR + 3);
  ctx.restore();

  ctx.restore();
}

export default function CharacterButtonCanvas() {
  const hostRef = useRef(null);
  const [hovered, setHovered] = useState(false);
  const hoveredRef = useRef(false);
  hoveredRef.current = hovered;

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
    const startTime = performance.now();

    const drawFrame = (now) => {
      if (disposed || !renderer || !scene || !camera || !texture) return;
      const w = Math.max(80, Math.round(host.clientWidth || 120));
      const h = Math.max(80, Math.round(host.clientHeight || 120));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (surfaceCanvas.width !== Math.round(w * dpr) || surfaceCanvas.height !== Math.round(h * dpr)) {
        surfaceCanvas.width = Math.round(w * dpr);
        surfaceCanvas.height = Math.round(h * dpr);
        renderer.setPixelRatio(dpr);
        renderer.setSize(w, h, false);
        camera.left = -w / 2;
        camera.right = w / 2;
        camera.top = h / 2;
        camera.bottom = -h / 2;
        camera.updateProjectionMatrix();
        mesh.scale.set(w, h, 1);
      }

      const elapsed = (now - startTime) * 0.001;
      surfaceCtx.save();
      surfaceCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawChibiYugiButton(surfaceCtx, w, h, elapsed, hoveredRef.current);
      surfaceCtx.restore();

      texture.needsUpdate = true;
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(drawFrame);
    };

    import(/* @vite-ignore */ resolveThreeUrl())
      .then((THREE) => {
        if (disposed || !host) return;
        const w = Math.max(80, Math.round(host.clientWidth || 120));
        const h = Math.max(80, Math.round(host.clientHeight || 120));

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

  return (
    <span
      ref={hostRef}
      className="bbtn__three-character"
      aria-hidden="true"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    />
  );
}
