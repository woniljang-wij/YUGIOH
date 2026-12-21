const TAU = Math.PI * 2;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t) {
  return 1 - ((1 - t) ** 3);
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - (((-2 * t + 2) ** 2) / 2);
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
    console.warn('Không tải được Three.js cho Khiên Sinh Mệnh Kuriboh, dùng Canvas 2D:', error);
    return null;
  }
}

function createCyanGlowCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 126);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.24, 'rgba(186, 248, 255, 0.94)');
  grad.addColorStop(0.54, 'rgba(72, 206, 255, 0.56)');
  grad.addColorStop(0.84, 'rgba(44, 132, 255, 0.16)');
  grad.addColorStop(1, 'rgba(24, 96, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

function createShockRingCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 56, 128, 128, 124);
  grad.addColorStop(0, 'rgba(120, 232, 255, 0)');
  grad.addColorStop(0.6, 'rgba(120, 232, 255, 0.28)');
  grad.addColorStop(0.8, 'rgba(220, 252, 255, 0.95)');
  grad.addColorStop(0.93, 'rgba(72, 198, 255, 0.45)');
  grad.addColorStop(1, 'rgba(40, 140, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

async function play2DBeamFallback({ startX, startY, endX, endY, durationMs, onImpact }) {
  const canvas = document.createElement('canvas');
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
    zIndex: '85'
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const startTime = performance.now();
  let impacted = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      ctx.clearRect(0, 0, width, height);

      if (t < 0.78) {
        const flightT = easeInOutQuad(t / 0.78);
        const x = startX + (endX - startX) * flightT;
        const y = startY + (endY - startY) * flightT;
        const tailX = startX + (endX - startX) * Math.max(0, flightT - 0.22);
        const tailY = startY + (endY - startY) * Math.max(0, flightT - 0.22);

        const beamGrad = ctx.createLinearGradient(tailX, tailY, x, y);
        beamGrad.addColorStop(0, 'rgba(84, 206, 255, 0)');
        beamGrad.addColorStop(0.65, 'rgba(130, 232, 255, 0.78)');
        beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0.96)');
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(x, y);
        ctx.stroke();

        const orb = ctx.createRadialGradient(x, y, 2, x, y, 24);
        orb.addColorStop(0, '#ffffff');
        orb.addColorStop(0.4, 'rgba(170, 245, 255, 0.92)');
        orb.addColorStop(1, 'rgba(64, 180, 255, 0)');
        ctx.fillStyle = orb;
        ctx.beginPath();
        ctx.arc(x, y, 24, 0, TAU);
        ctx.fill();
      } else {
        if (!impacted) {
          impacted = true;
          onImpact?.();
        }
        const burstT = (t - 0.78) / 0.22;
        const alpha = 1 - easeOutCubic(burstT);
        const radius = 18 + easeOutCubic(burstT) * 58;
        ctx.strokeStyle = `rgba(178, 246, 255, ${alpha})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(endX, endY, radius, 0, TAU);
        ctx.stroke();
      }

      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });

  canvas.remove();
}

/**
 * Phóng quả cầu tia sáng xanh trắng rực rỡ từ Kuriboh vừa triệu hồi tới
 * khung HUD người chơi, biến thành lớp khiên bảo vệ khi chạm vào.
 */
export async function playKuribohLifeShieldBeam({
  sourceElement,
  targetElement,
  durationMs = 680,
  onImpact
} = {}) {
  if (!sourceElement || !targetElement || typeof window === 'undefined') {
    onImpact?.();
    return;
  }
  const srcRect = sourceElement.getBoundingClientRect();
  const dstRect = targetElement.getBoundingClientRect();
  if (!srcRect.width || !dstRect.width) {
    onImpact?.();
    return;
  }

  const startX = srcRect.left + srcRect.width / 2;
  const startY = srcRect.top + srcRect.height / 2;
  const endX = dstRect.left + dstRect.width / 2;
  const endY = dstRect.top + dstRect.height / 2;

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    await play2DBeamFallback({ startX, startY, endX, endY, durationMs, onImpact });
    return;
  }

  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    await play2DBeamFallback({ startX, startY, endX, endY, durationMs, onImpact });
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  const canvas = renderer.domElement;
  canvas.className = 'duel-kuriboh-beam-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '85'
  });
  document.body.appendChild(canvas);

  const fov = 42;
  const cameraZ = 10;
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
  camera.position.set(0, 0, cameraZ);
  const viewHeight = 2 * Math.tan((fov * Math.PI) / 360) * cameraZ;
  const pxToWorld = viewHeight / height;
  const toWorld = (pxX, pxY, z = 0.5) => new THREE.Vector3(
    (pxX - width / 2) * pxToWorld,
    -(pxY - height / 2) * pxToWorld,
    z
  );

  const startWorld = toWorld(startX, startY, 0.55);
  const endWorld = toWorld(endX, endY, 0.55);
  const orbRadius = Math.max(14, Math.min(26, srcRect.width * 0.22)) * pxToWorld;

  const scene = new THREE.Scene();
  const glowTex = new THREE.CanvasTexture(createCyanGlowCanvas());
  const ringTex = new THREE.CanvasTexture(createShockRingCanvas());
  if ('colorSpace' in glowTex && THREE.SRGBColorSpace) {
    glowTex.colorSpace = THREE.SRGBColorSpace;
    ringTex.colorSpace = THREE.SRGBColorSpace;
  }

  const orbGeo = new THREE.SphereGeometry(orbRadius * 0.65, 22, 16);
  const orbMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.96
  });
  const orbMesh = new THREE.Mesh(orbGeo, orbMat);
  scene.add(orbMesh);

  const haloGeo = new THREE.PlaneGeometry(orbRadius * 4.4, orbRadius * 4.4);
  const haloMat = new THREE.MeshBasicMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const haloMesh = new THREE.Mesh(haloGeo, haloMat);
  scene.add(haloMesh);

  const tailGeo = new THREE.PlaneGeometry(orbRadius * 2.2, orbRadius * 2.2);
  const tailParticles = Array.from({ length: 14 }, (_, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0,
      color: idx % 2 === 0 ? 0x8be9ff : 0xffffff,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(tailGeo, mat);
    scene.add(mesh);
    return { mesh, mat, scatter: (Math.sin(idx * 2.3) * 0.65) * orbRadius };
  });

  const ringGeo = new THREE.PlaneGeometry(dstRect.height * pxToWorld * 1.9, dstRect.height * pxToWorld * 1.9);
  const ringMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.copy(endWorld);
  scene.add(ringMesh);

  const startTime = performance.now();
  let impacted = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      if (t < 0.76) {
        const flightT = easeInOutQuad(t / 0.76);
        const pos = new THREE.Vector3().lerpVectors(startWorld, endWorld, flightT);
        orbMesh.position.copy(pos);
        haloMesh.position.copy(pos);
        haloMesh.scale.setScalar(0.9 + 0.14 * Math.sin(now * 0.03));

        tailParticles.forEach((part, idx) => {
          const lag = ((idx + 1) / tailParticles.length) * 0.24;
          const sampleT = Math.max(0, flightT - lag);
          part.mesh.position.lerpVectors(startWorld, endWorld, sampleT);
          part.mesh.position.x += part.scatter * (1 - sampleT * 0.4);
          part.mesh.position.y += part.scatter * 0.55;
          part.mesh.scale.setScalar(Math.max(0.2, 1.0 - lag * 2.9));
          part.mat.opacity = Math.max(0, 1 - lag * 3.8) * clamp01(flightT * 3.5) * 0.75;
        });
      } else {
        if (!impacted) {
          impacted = true;
          onImpact?.();
        }
        const burstT = clamp01((t - 0.76) / 0.24);
        const fadeOut = 1 - easeOutCubic(burstT);
        orbMesh.position.copy(endWorld);
        haloMesh.position.copy(endWorld);
        orbMat.opacity = fadeOut * 0.8;
        haloMat.opacity = fadeOut * 0.9;
        haloMesh.scale.setScalar(1 + burstT * 1.9);
        ringMesh.scale.setScalar(0.45 + easeOutCubic(burstT) * 1.45);
        ringMat.opacity = fadeOut * 0.95;
        tailParticles.forEach((part) => {
          part.mat.opacity *= fadeOut * 0.5;
        });
      }

      renderer.render(scene, camera);
      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });

  orbGeo.dispose();
  orbMat.dispose();
  haloGeo.dispose();
  haloMat.dispose();
  tailGeo.dispose();
  tailParticles.forEach((p) => p.mat.dispose());
  ringGeo.dispose();
  ringMat.dispose();
  glowTex.dispose();
  ringTex.dispose();
  renderer.dispose();
  canvas.remove();
}

async function play2DShieldBreakFallback({ centerX, centerY, radiusPx, durationMs }) {
  const canvas = document.createElement('canvas');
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
    zIndex: '86'
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const shards = Array.from({ length: 18 }, (_, idx) => {
    const angle = (idx / 18) * TAU + (Math.random() - 0.5) * 0.25;
    return {
      angle,
      speed: radiusPx * (1.2 + Math.random() * 1.4),
      size: 7 + Math.random() * 10,
      spin: (Math.random() - 0.5) * 8
    };
  });

  const startTime = performance.now();
  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      const fade = 1 - easeOutCubic(t);
      ctx.clearRect(0, 0, width, height);

      const ringR = radiusPx * (0.7 + easeOutCubic(t) * 1.3);
      ctx.strokeStyle = `rgba(175, 245, 255, ${fade * 0.9})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(centerX, centerY, ringR, 0, TAU);
      ctx.stroke();

      shards.forEach((s) => {
        const dist = radiusPx * 0.42 + s.speed * easeOutCubic(t);
        const sx = centerX + Math.cos(s.angle) * dist;
        const sy = centerY + Math.sin(s.angle) * dist + t * 24;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.angle + t * s.spin);
        ctx.fillStyle = `rgba(145, 234, 255, ${fade * 0.9})`;
        ctx.strokeStyle = `rgba(255, 255, 255, ${fade})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -s.size * 0.7);
        ctx.lineTo(s.size * 0.55, s.size * 0.55);
        ctx.lineTo(-s.size * 0.55, s.size * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });
  canvas.remove();
}

/**
 * Phát hiệu ứng vỏ khiên 3D vỡ tan bằng Three.js quanh khung người chơi được bảo vệ
 * đúng khoảnh khắc đòn tấn công trực tiếp va chạm với Khiên Sinh Mệnh của Kuriboh.
 */
export async function playKuribohLifeShieldBreak({
  targetElement,
  durationMs = 660
} = {}) {
  if (!targetElement || typeof window === 'undefined') return;
  const rect = targetElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;
  const radiusPx = Math.max(rect.height * 0.62, 46);

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    await play2DShieldBreakFallback({ centerX, centerY, radiusPx, durationMs });
    return;
  }

  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch {
    await play2DShieldBreakFallback({ centerX, centerY, radiusPx, durationMs });
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  const canvas = renderer.domElement;
  canvas.className = 'duel-kuriboh-shield-break-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '86'
  });
  document.body.appendChild(canvas);

  const fov = 42;
  const cameraZ = 10;
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
  camera.position.set(0, 0, cameraZ);
  const viewHeight = 2 * Math.tan((fov * Math.PI) / 360) * cameraZ;
  const pxToWorld = viewHeight / height;

  const centerWorld = new THREE.Vector3(
    (centerX - width / 2) * pxToWorld,
    -(centerY - height / 2) * pxToWorld,
    0.55
  );
  const shieldRWorld = radiusPx * pxToWorld;

  const scene = new THREE.Scene();
  const ringTex = new THREE.CanvasTexture(createShockRingCanvas());
  if ('colorSpace' in ringTex && THREE.SRGBColorSpace) {
    ringTex.colorSpace = THREE.SRGBColorSpace;
  }

  // Chớp sóng xung kích tại khoảnh khắc va chạm.
  const shockGeo = new THREE.PlaneGeometry(shieldRWorld * 2.8, shieldRWorld * 2.8);
  const shockMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const shockMesh = new THREE.Mesh(shockGeo, shockMat);
  shockMesh.position.copy(centerWorld);
  scene.add(shockMesh);

  // Tách lớp vỏ khối hai mươi mặt đa giác thấp thành từng mảnh pha lê tam giác bay ra!
  const shellGeo = new THREE.IcosahedronGeometry(shieldRWorld, 1).toNonIndexed();
  const posAttr = shellGeo.getAttribute('position');
  const shards = [];
  const shardMaterials = [];
  const shardGeometries = [];

  for (let i = 0; i < posAttr.count; i += 3) {
    const a = new THREE.Vector3().fromBufferAttribute(posAttr, i);
    const b = new THREE.Vector3().fromBufferAttribute(posAttr, i + 1);
    const c = new THREE.Vector3().fromBufferAttribute(posAttr, i + 2);
    const centroid = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3);

    const triGeo = new THREE.BufferGeometry();
    triGeo.setFromPoints([a.clone().sub(centroid), b.clone().sub(centroid), c.clone().sub(centroid)]);
    triGeo.computeVertexNormals();

    const mat = new THREE.MeshBasicMaterial({
      color: i % 6 === 0 ? 0xe0fcff : 0x72d8ff,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(triGeo, mat);
    mesh.position.copy(centerWorld).add(centroid);
    scene.add(mesh);

    const outward = centroid.clone().normalize();
    shards.push({
      mesh,
      mat,
      startPos: mesh.position.clone(),
      vel: outward.multiplyScalar(shieldRWorld * (1.5 + (i % 5) * 0.25)),
      spin: new THREE.Vector3(
        ((i % 3) - 1) * 5.2,
        (((i + 1) % 3) - 1) * 5.8,
        ((i % 2 === 0 ? 1 : -1)) * 6.4
      )
    });
    shardMaterials.push(mat);
    shardGeometries.push(triGeo);
  }
  shellGeo.dispose();

  const startTime = performance.now();
  await new Promise((resolve) => {
    function renderFrame(now) {
      const t = clamp01((now - startTime) / durationMs);
      const easeT = easeOutCubic(t);
      const fade = 1 - easeT;

      shockMesh.scale.setScalar(0.55 + easeT * 1.7);
      shockMat.opacity = fade * 0.9;

      shards.forEach((shard) => {
        shard.mesh.position.copy(shard.startPos).addScaledVector(shard.vel, easeT);
        shard.mesh.position.y -= t * t * shieldRWorld * 0.45;
        shard.mesh.rotation.x = shard.spin.x * t;
        shard.mesh.rotation.y = shard.spin.y * t;
        shard.mesh.rotation.z = shard.spin.z * t;
        shard.mesh.scale.setScalar(Math.max(0.15, 1 - t * 0.55));
        shard.mat.opacity = fade * 0.92;
      });

      renderer.render(scene, camera);
      if (t < 1) window.requestAnimationFrame(renderFrame);
      else resolve();
    }
    window.requestAnimationFrame(renderFrame);
  });

  shockGeo.dispose();
  shockMat.dispose();
  shardGeometries.forEach((g) => g.dispose());
  shardMaterials.forEach((m) => m.dispose());
  ringTex.dispose();
  renderer.dispose();
  canvas.remove();
}
