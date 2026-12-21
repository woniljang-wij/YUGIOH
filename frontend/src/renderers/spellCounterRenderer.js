const TAU = Math.PI * 2;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t) {
  return 1 - ((1 - t) ** 3);
}

function easeInCubic(t) {
  return t * t * t;
}

async function loadThreeFromImportMap() {
  if (typeof document === 'undefined') return null;
  const importMap = document.querySelector('script[type="importmap"]');
  const threeUrl = importMap
    ? JSON.parse(importMap.textContent || '{}').imports?.three
    : null;
  if (!threeUrl) return null;
  try {
    return await import(/* @vite-ignore */ threeUrl);
  } catch (error) {
    console.warn('Không tải được Three.js cho hiệu ứng Pháp Sư Tích Điểm, dùng Canvas 2D:', error);
    return null;
  }
}

function createSoftGlowCanvas(innerColor, midColor, outerColor) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 3, 64, 64, 62);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(0.35, midColor);
  grad.addColorStop(0.74, outerColor);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return canvas;
}

function createMoteSeeds(count) {
  return Array.from({ length: count }, (_, idx) => {
    const lane = (((idx * 37) % 100) / 100 - 0.5) * 2;
    return {
      lane,
      delay: (idx / count) * 0.36,
      speed: 0.78 + ((idx * 13) % 7) * 0.05,
      size: 0.45 + ((idx * 19) % 8) * 0.08,
      waveFreq: 1.5 + ((idx * 11) % 5) * 0.35,
      wavePhase: (idx * 0.6180339887) * TAU,
      isGold: idx % 3 === 0
    };
  });
}

/**
 * Vẽ huy hiệu ngọc Spell Counter hình tròn màu vàng lên Canvas 2D.
 */
export function drawSpellCounterBadge(canvas, count, pulseProgress = 1) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const numericCount = Math.max(0, Number(count) || 0);
  const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
  const logicalSize = 36;
  const targetPx = Math.round(logicalSize * dpr);
  if (canvas.width !== targetPx || canvas.height !== targetPx) {
    canvas.width = targetPx;
    canvas.height = targetPx;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, logicalSize, logicalSize);
  if (numericCount <= 0) return;

  const cx = logicalSize / 2;
  const cy = logicalSize / 2;
  const pulse = pulseProgress < 1 ? Math.sin(clamp01(pulseProgress) * Math.PI) : 0;
  const radius = 12.2 + pulse * 2.4;

  if (pulse > 0.02) {
    const aura = ctx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius * 1.48);
    aura.addColorStop(0, `rgba(128, 255, 244, ${0.7 * pulse})`);
    aura.addColorStop(0.55, `rgba(255, 222, 112, ${0.46 * pulse})`);
    aura.addColorStop(1, 'rgba(255, 214, 92, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.48, 0, TAU);
    ctx.fill();
  }

  ctx.save();
  ctx.shadowColor = 'rgba(255, 200, 72, 0.85)';
  ctx.shadowBlur = 7 + pulse * 6;
  const fillGrad = ctx.createRadialGradient(cx - 3, cy - 4, 2, cx, cy, radius);
  fillGrad.addColorStop(0, '#fff7c8');
  fillGrad.addColorStop(0.42, '#ffd452');
  fillGrad.addColorStop(0.84, '#d97706');
  fillGrad.addColorStop(1, '#78350f');
  ctx.fillStyle = fillGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 1.6;
  ctx.strokeStyle = numericCount >= 3 ? '#7efcf2' : '#fff3ba';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 0.8, 0, TAU);
  ctx.stroke();

  ctx.font = '800 14px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(42, 18, 4, 0.88)';
  ctx.strokeText(String(numericCount), cx, cy + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(numericCount), cx, cy + 0.5);
}

async function play2DSpellCounterFallback({
  centerX,
  topY,
  bottomY,
  cardWidth,
  cardHeight,
  durationMs,
  onCounterIncrement
}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'duel-spell-counter-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '84'
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const motes = createMoteSeeds(26);
  const startTime = performance.now();
  let incremented = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      if (t >= 0.54 && !incremented) {
        incremented = true;
        onCounterIncrement?.();
      }
      ctx.clearRect(0, 0, width, height);

      const fadeIn = t < 0.18 ? easeOutCubic(t / 0.18) : 1;
      const fadeOut = t > 0.72 ? 1 - easeOutCubic((t - 0.72) / 0.28) : 1;
      const env = fadeIn * fadeOut;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Làn sóng ma thuật thuôn nhọn dâng mượt trong lá bài hướng tới huy hiệu giữa đỉnh
      const waveHeadY = bottomY - easeOutCubic(Math.min(1, t * 1.35)) * (cardHeight * 0.96);
      const streamGrad = ctx.createLinearGradient(centerX, bottomY, centerX, topY);
      streamGrad.addColorStop(0, `rgba(64, 240, 224, ${0.42 * env})`);
      streamGrad.addColorStop(0.5, `rgba(130, 255, 240, ${0.52 * env})`);
      streamGrad.addColorStop(0.86, `rgba(255, 226, 128, ${0.48 * env})`);
      streamGrad.addColorStop(1, 'rgba(255, 248, 200, 0)');

      ctx.fillStyle = streamGrad;
      ctx.beginPath();
      ctx.moveTo(centerX - cardWidth * 0.36, bottomY - 4);
      ctx.quadraticCurveTo(centerX - cardWidth * 0.24, (bottomY + waveHeadY) / 2, centerX - cardWidth * 0.1, waveHeadY);
      ctx.lineTo(centerX + cardWidth * 0.1, waveHeadY);
      ctx.quadraticCurveTo(centerX + cardWidth * 0.24, (bottomY + waveHeadY) / 2, centerX + cardWidth * 0.36, bottomY - 4);
      ctx.closePath();
      ctx.fill();

      // Vùng sáng dâng nhẹ làm nền ở phía dưới lá bài
      const baseGlow = ctx.createRadialGradient(centerX, bottomY - 6, 2, centerX, bottomY - 6, cardWidth * 0.42);
      baseGlow.addColorStop(0, `rgba(180, 255, 248, ${0.65 * env})`);
      baseGlow.addColorStop(0.55, `rgba(68, 240, 224, ${0.28 * env})`);
      baseGlow.addColorStop(1, 'rgba(68, 240, 224, 0)');
      ctx.fillStyle = baseGlow;
      ctx.beginPath();
      ctx.ellipse(centerX, bottomY - 6, cardWidth * 0.4, cardHeight * 0.08, 0, 0, TAU);
      ctx.fill();

      // Các hạt sáng hội tụ nương theo luồng dâng lên huy hiệu giữa đỉnh
      motes.forEach((m) => {
        const lt = clamp01((t - m.delay) / Math.max(0.24, 1 - m.delay));
        if (lt <= 0 || lt >= 1) return;
        const funnel = 1 - easeInCubic(lt) * 0.78;
        const y = bottomY - 4 - easeOutCubic(lt) * cardHeight * 0.94 * m.speed;
        const x = centerX + (m.lane * cardWidth * 0.34 + Math.sin(lt * TAU * m.waveFreq + m.wavePhase) * cardWidth * 0.07) * funnel;
        const alpha = Math.sin(lt * Math.PI) * fadeOut * 0.9;
        ctx.fillStyle = m.isGold
          ? `rgba(255, 232, 132, ${alpha})`
          : `rgba(128, 255, 246, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, 2.6 * m.size, 0, TAU);
        ctx.fill();
      });

      // Tia lóe hội tụ ở viên ngọc giữa đỉnh ngay khi bộ đếm tăng lên
      if (t >= 0.44) {
        const jt = clamp01((t - 0.44) / 0.46);
        const je = Math.sin(jt * Math.PI);
        const jGrad = ctx.createRadialGradient(centerX, topY, 2, centerX, topY, cardWidth * 0.38);
        jGrad.addColorStop(0, `rgba(255, 255, 235, ${0.95 * je})`);
        jGrad.addColorStop(0.45, `rgba(255, 226, 118, ${0.55 * je})`);
        jGrad.addColorStop(1, 'rgba(84, 248, 232, 0)');
        ctx.fillStyle = jGrad;
        ctx.beginPath();
        ctx.arc(centerX, topY, cardWidth * 0.38, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });

  canvas.remove();
}

const STREAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const STREAM_FRAGMENT_SHADER = /* glsl */ `
  precision mediump float;
  varying vec2 vUv;
  uniform float uProgress;
  uniform float uAlpha;

  void main() {
    // Đẩy đầu luồng dâng lên mượt mà từ đáy (0) lên đỉnh (1)
    float head = clamp(uProgress * 1.48, 0.0, 1.15);
    float trailMask = 1.0 - smoothstep(head - 0.35, head + 0.05, vUv.y);
    float bottomFade = smoothstep(0.0, 0.14, vUv.y);
    float topFade = 1.0 - smoothstep(0.84, 1.0, vUv.y);

    // Thu hẹp bề rộng tự nhiên hướng về huy hiệu Spell Counter giữa đỉnh
    float dx = vUv.x - 0.5;
    float sway = sin(vUv.y * 8.5 - uProgress * 9.0) * 0.045;
    float halfWidth = mix(0.42, 0.15, pow(vUv.y, 1.15));
    float radial = abs(dx + sway * (1.0 - vUv.y * 0.45)) / max(0.05, halfWidth);
    float coreFalloff = exp(-radial * radial * 2.1);

    // Nhiều lớp gợn plasma ma thuật chảy lên mượt mà không lộ đường nối
    float waveA = 0.5 + 0.5 * sin(vUv.y * 14.0 - uProgress * 13.5 + dx * 12.0);
    float waveB = 0.5 + 0.5 * sin(vUv.y * 21.0 - uProgress * 18.0 - dx * 16.0);
    float flowDetail = 0.52 + 0.30 * waveA + 0.18 * waveB;

    // Màu chuyển mượt từ xanh ngọc ma thuật ở đáy sang vàng rực gần huy hiệu
    vec3 cyan = vec3(0.28, 0.96, 0.90);
    vec3 aqua = vec3(0.74, 1.0, 0.96);
    vec3 gold = vec3(1.0, 0.89, 0.46);
    vec3 col = mix(cyan, aqua, smoothstep(0.15, 0.65, vUv.y) * 0.65 + waveA * 0.25);
    col = mix(col, gold, smoothstep(0.45, 0.96, vUv.y) * 0.72 + waveB * 0.18);

    // Sợi năng lượng sáng trung tâm dâng dọc theo sống luồng
    float spine = exp(-(dx * dx) / mix(0.032, 0.008, vUv.y)) * (0.45 + 0.55 * waveA);
    col += vec3(0.32, 0.30, 0.16) * spine;

    float alpha = (coreFalloff * flowDetail * 0.74 + spine * 0.38)
      * trailMask * bottomFade * topFade * uAlpha;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
  }
`;

/**
 * Phát luồng ma thuật huyền bí chảy mượt dâng qua lá bài Pháp Sư
 * vào viên ngọc Spell Counter giữa đỉnh, gọi `onCounterIncrement` khi chạm tới.
 */
export async function playSpellCounterStream({
  targetElement,
  durationMs = 820,
  onCounterIncrement
} = {}) {
  if (!targetElement || typeof window === 'undefined') {
    onCounterIncrement?.();
    return;
  }
  const rect = targetElement.getBoundingClientRect();
  if (!rect.width || !rect.height) {
    onCounterIncrement?.();
    return;
  }

  const centerX = rect.left + rect.width / 2;
  const topY = rect.top + 2;
  const bottomY = rect.bottom - 2;
  const cardWidth = rect.width;
  const cardHeight = rect.height;

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    await play2DSpellCounterFallback({
      centerX,
      topY,
      bottomY,
      cardWidth,
      cardHeight,
      durationMs,
      onCounterIncrement
    });
    return;
  }

  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
  } catch {
    await play2DSpellCounterFallback({
      centerX,
      topY,
      bottomY,
      cardWidth,
      cardHeight,
      durationMs,
      onCounterIncrement
    });
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  const canvas = renderer.domElement;
  canvas.className = 'duel-spell-counter-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '84'
  });
  document.body.appendChild(canvas);

  // Phép chiếu trực giao khớp gọn 1:1 với khung pixel của lá bài
  const camera = new THREE.OrthographicCamera(
    -width / 2,
    width / 2,
    height / 2,
    -height / 2,
    0.1,
    100
  );
  camera.position.set(0, 0, 10);

  const worldCenterX = centerX - width / 2;
  const worldCenterY = -((topY + bottomY) / 2 - height / 2);
  const worldTopY = -(topY - height / 2);
  const worldBottomY = -(bottomY - height / 2);

  const scene = new THREE.Scene();

  const glowTex = new THREE.CanvasTexture(
    createSoftGlowCanvas('rgba(255, 255, 232, 0.98)', 'rgba(116, 255, 244, 0.72)', 'rgba(255, 214, 96, 0.18)')
  );
  const crownTex = new THREE.CanvasTexture(
    createSoftGlowCanvas('rgba(255, 255, 240, 1)', 'rgba(255, 224, 114, 0.78)', 'rgba(92, 248, 232, 0.14)')
  );
  if ('colorSpace' in glowTex && THREE.SRGBColorSpace) {
    glowTex.colorSpace = THREE.SRGBColorSpace;
    crownTex.colorSpace = THREE.SRGBColorSpace;
  }

  // 1. Shader luồng ma thuật chảy lên liền mạch phủ bên trong khung lá bài
  const streamMat = new THREE.ShaderMaterial({
    vertexShader: STREAM_VERTEX_SHADER,
    fragmentShader: STREAM_FRAGMENT_SHADER,
    uniforms: {
      uProgress: { value: 0 },
      uAlpha: { value: 0 }
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const streamMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWidth * 0.94, cardHeight * 0.98),
    streamMat
  );
  streamMesh.position.set(worldCenterX, worldCenterY, 0.45);
  scene.add(streamMesh);

  // 2. Vầng sáng nguồn dịu nằm gọn bên trong mép dưới lá bài
  const sourceGlowMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sourceGlowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWidth * 0.84, cardHeight * 0.24),
    sourceGlowMat
  );
  sourceGlowMesh.position.set(worldCenterX, worldBottomY + cardHeight * 0.08, 0.42);
  scene.add(sourceGlowMesh);

  // 3. Các hạt ma thuật gắn kết trôi dọc theo luồng thuôn lên huy hiệu giữa đỉnh
  const moteSeeds = createMoteSeeds(28);
  const moteGeo = new THREE.PlaneGeometry(cardWidth * 0.11, cardWidth * 0.11);
  const motes = moteSeeds.map((seed) => {
    const mat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      color: seed.isGold ? 0xffe482 : 0x86fff4,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(moteGeo, mat);
    scene.add(mesh);
    return { mesh, mat, seed };
  });

  // 4. Quầng sáng hội tụ sạch sẽ ngay phía sau viên ngọc Spell Counter giữa đỉnh
  const crownGlowMat = new THREE.MeshBasicMaterial({
    map: crownTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const crownGlowMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(cardWidth * 0.72, cardWidth * 0.72),
    crownGlowMat
  );
  crownGlowMesh.position.set(worldCenterX, worldTopY + 3, 0.56);
  scene.add(crownGlowMesh);

  const startTime = performance.now();
  let incremented = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      if (t >= 0.54 && !incremented) {
        incremented = true;
        onCounterIncrement?.();
      }

      const fadeIn = t < 0.2 ? easeOutCubic(t / 0.2) : 1;
      const fadeOut = t > 0.72 ? 1 - easeOutCubic((t - 0.72) / 0.28) : 1;
      const envelope = fadeIn * fadeOut;

      streamMat.uniforms.uProgress.value = t;
      streamMat.uniforms.uAlpha.value = envelope;

      sourceGlowMat.opacity = envelope * 0.72;
      sourceGlowMesh.scale.set(0.82 + 0.18 * Math.sin(t * Math.PI), 0.75 + 0.25 * fadeIn, 1);

      motes.forEach(({ mesh, mat, seed }) => {
        const lt = clamp01((t - seed.delay) / Math.max(0.24, 1 - seed.delay));
        if (lt <= 0 || lt >= 1) {
          mat.opacity = 0;
          return;
        }
        const funnel = 1 - easeInCubic(lt) * 0.78;
        const spreadX = (seed.lane * cardWidth * 0.34 + Math.sin(lt * TAU * seed.waveFreq + seed.wavePhase) * cardWidth * 0.065) * funnel;
        const riseY = worldBottomY + cardHeight * 0.04 + easeOutCubic(lt) * (cardHeight * 0.94) * seed.speed;
        mesh.position.set(worldCenterX + spreadX, riseY, 0.5);
        const alpha = Math.sin(lt * Math.PI) * fadeOut;
        mesh.scale.setScalar(seed.size * (0.65 + 0.45 * alpha));
        mat.opacity = alpha * 0.92;
      });

      if (t >= 0.44) {
        const jt = clamp01((t - 0.44) / 0.48);
        const jewelPulse = Math.sin(jt * Math.PI);
        crownGlowMat.opacity = jewelPulse * 0.94;
        crownGlowMesh.scale.setScalar(0.45 + easeOutCubic(jt) * 0.75);
      } else {
        crownGlowMat.opacity = 0;
      }

      renderer.render(scene, camera);

      if (t < 1) {
        window.requestAnimationFrame(renderFrame);
      } else {
        resolve();
      }
    }
    window.requestAnimationFrame(renderFrame);
  });

  streamMesh.geometry.dispose();
  streamMat.dispose();
  sourceGlowMesh.geometry.dispose();
  sourceGlowMat.dispose();
  moteGeo.dispose();
  motes.forEach(({ mat }) => mat.dispose());
  crownGlowMesh.geometry.dispose();
  crownGlowMat.dispose();
  glowTex.dispose();
  crownTex.dispose();
  renderer.dispose();
  canvas.remove();
}
