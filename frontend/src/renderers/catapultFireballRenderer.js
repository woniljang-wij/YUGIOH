const TAU = Math.PI * 2;

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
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
    console.warn('Không tải được Three.js cho cầu lửa Rùa Biển Đại Bác, dùng Canvas 2D:', error);
    return null;
  }
}

function createFireCoreCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  grad.addColorStop(0, '#fffdf0');
  grad.addColorStop(0.28, '#ffe278');
  grad.addColorStop(0.58, '#ff7b1c');
  grad.addColorStop(0.84, '#d92808');
  grad.addColorStop(1, '#6e0d00');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Thêm các vệt plasma xoáy để khối cầu 3D đang xoay trông sống động rõ rệt.
  for (let i = 0; i < 24; i += 1) {
    const x = (Math.sin(i * 2.13) * 0.35 + 0.5) * 256;
    const y = (Math.cos(i * 1.71) * 0.35 + 0.5) * 256;
    const r = 16 + (i % 5) * 8;
    const blob = ctx.createRadialGradient(x, y, 2, x, y, r);
    blob.addColorStop(0, i % 2 === 0 ? 'rgba(255, 248, 196, 0.72)' : 'rgba(255, 118, 20, 0.65)');
    blob.addColorStop(1, 'rgba(255, 80, 0, 0)');
    ctx.fillStyle = blob;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  return canvas;
}

function createFireHaloCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 248, 210, 0.96)');
  grad.addColorStop(0.26, 'rgba(255, 190, 74, 0.84)');
  grad.addColorStop(0.56, 'rgba(255, 92, 18, 0.44)');
  grad.addColorStop(0.82, 'rgba(210, 32, 6, 0.14)');
  grad.addColorStop(1, 'rgba(180, 20, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

function createShockwaveRingCanvas() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 52, 128, 128, 126);
  grad.addColorStop(0, 'rgba(255, 140, 40, 0)');
  grad.addColorStop(0.58, 'rgba(255, 165, 58, 0.25)');
  grad.addColorStop(0.78, 'rgba(255, 224, 130, 0.95)');
  grad.addColorStop(0.92, 'rgba(255, 92, 18, 0.65)');
  grad.addColorStop(1, 'rgba(255, 60, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return canvas;
}

async function play2DFireballFallback({
  startX,
  startY,
  endX,
  endY,
  baseRadiusPx,
  chargeDurationMs,
  flightDurationMs,
  impactDurationMs,
  onImpact
}) {
  const canvas = document.createElement('canvas');
  const z = window.__desktopZoomFactor || 1;
  const width = (window.innerWidth || 1280) / z;
  const height = (window.innerHeight || 720) / z;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '80'
  });
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const totalDuration = chargeDurationMs + flightDurationMs + impactDurationMs;
  const startTime = performance.now();
  let impactTriggered = false;
  const sparks = Array.from({ length: 16 }, (_, idx) => ({
    angle: (idx / 16) * TAU,
    speed: 45 + (idx % 4) * 28,
    size: 2.5 + (idx % 3) * 1.2
  }));

  await new Promise((resolve) => {
    function frame(now) {
      const elapsed = now - startTime;
      ctx.clearRect(0, 0, width, height);

      if (elapsed < chargeDurationMs + flightDurationMs) {
        const isCharging = elapsed < chargeDurationMs;
        const chargeT = clamp01(elapsed / chargeDurationMs);
        const flightT = isCharging ? 0 : easeInOutQuad(clamp01((elapsed - chargeDurationMs) / flightDurationMs));
        const x = startX + (endX - startX) * flightT;
        const y = startY + (endY - startY) * flightT;
        const radius = baseRadiusPx * (isCharging ? 0.18 + 0.82 * easeOutCubic(chargeT) : 1);

        if (!isCharging && flightT > 0.04) {
          const tailX = startX + (endX - startX) * Math.max(0, flightT - 0.16);
          const tailY = startY + (endY - startY) * Math.max(0, flightT - 0.16);
          const trail = ctx.createLinearGradient(tailX, tailY, x, y);
          trail.addColorStop(0, 'rgba(255, 80, 0, 0)');
          trail.addColorStop(1, 'rgba(255, 165, 50, 0.72)');
          ctx.strokeStyle = trail;
          ctx.lineWidth = radius * 1.1;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(x, y);
          ctx.stroke();
        }

        const glow = ctx.createRadialGradient(x, y, radius * 0.15, x, y, radius * 2.1);
        glow.addColorStop(0, '#fffce6');
        glow.addColorStop(0.32, '#ffd257');
        glow.addColorStop(0.62, 'rgba(255, 92, 16, 0.65)');
        glow.addColorStop(1, 'rgba(200, 30, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(x, y, radius * 2.1, 0, TAU);
        ctx.fill();
      } else {
        if (!impactTriggered) {
          impactTriggered = true;
          onImpact?.();
        }
        const impactT = clamp01((elapsed - chargeDurationMs - flightDurationMs) / impactDurationMs);
        const alpha = 1 - easeOutCubic(impactT);
        const ringR = baseRadiusPx * (0.7 + impactT * 2.8);
        ctx.strokeStyle = `rgba(255, 185, 76, ${alpha * 0.9})`;
        ctx.lineWidth = Math.max(2, 6 * alpha);
        ctx.beginPath();
        ctx.arc(endX, endY, ringR, 0, TAU);
        ctx.stroke();

        for (const spark of sparks) {
          const sx = endX + Math.cos(spark.angle) * spark.speed * impactT;
          const sy = endY + Math.sin(spark.angle) * spark.speed * impactT;
          ctx.fillStyle = `rgba(255, 224, 130, ${alpha})`;
          ctx.beginPath();
          ctx.arc(sx, sy, spark.size * alpha, 0, TAU);
          ctx.fill();
        }
      }

      if (elapsed < totalDuration) {
        window.requestAnimationFrame(frame);
      } else {
        resolve();
      }
    }
    window.requestAnimationFrame(frame);
  });

  canvas.remove();
}

export async function playCatapultTurtleFireball({
  sourceZone,
  targetElement,
  onImpact,
  chargeDurationMs = 480,
  flightDurationMs = 340,
  impactDurationMs = 360
} = {}) {
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion || !sourceZone || !targetElement) {
    onImpact?.();
    return;
  }

  const sourceRect = sourceZone.getBoundingClientRect();
  const targetRect = targetElement.getBoundingClientRect();
  if (!sourceRect.width || !targetRect.width) {
    onImpact?.();
    return;
  }

  const startX = sourceRect.left + sourceRect.width / 2;
  const startY = sourceRect.top + sourceRect.height / 2;
  const endX = targetRect.left + targetRect.width / 2;
  const endY = targetRect.top + targetRect.height / 2;
  const baseRadiusPx = Math.max(22, Math.min(34, sourceRect.width * 0.32));

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    await play2DFireballFallback({
      startX,
      startY,
      endX,
      endY,
      baseRadiusPx,
      chargeDurationMs,
      flightDurationMs,
      impactDurationMs,
      onImpact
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
  } catch (error) {
    console.warn('Không khởi tạo được WebGL Three.js cho cầu lửa, dùng Canvas 2D:', error);
    await play2DFireballFallback({
      startX,
      startY,
      endX,
      endY,
      baseRadiusPx,
      chargeDurationMs,
      flightDurationMs,
      impactDurationMs,
      onImpact
    });
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height, false);
  const canvas = renderer.domElement;
  canvas.className = 'duel-catapult-fireball-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  Object.assign(canvas.style, {
    position: 'fixed',
    inset: '0',
    width: 'calc(100 * var(--vw, 1vw))',
    height: 'calc(100 * var(--vh, 1vh))',
    pointerEvents: 'none',
    zIndex: '80'
  });
  document.body.appendChild(canvas);

  const fov = 42;
  const cameraZ = 10;
  const camera = new THREE.PerspectiveCamera(fov, width / height, 0.1, 100);
  camera.position.set(0, 0, cameraZ);

  const viewHeight = 2 * Math.tan((fov * Math.PI) / 360) * cameraZ;
  const pxToWorld = viewHeight / height;
  const toWorld = (pxX, pxY, z = 0) => new THREE.Vector3(
    (pxX - width / 2) * pxToWorld,
    -(pxY - height / 2) * pxToWorld,
    z
  );

  const startWorld = toWorld(startX, startY, 0.2);
  const endWorld = toWorld(endX, endY, 0.2);
  const fireballRadiusWorld = baseRadiusPx * pxToWorld;

  const scene = new THREE.Scene();

  const coreTex = new THREE.CanvasTexture(createFireCoreCanvas());
  const haloTex = new THREE.CanvasTexture(createFireHaloCanvas());
  const ringTex = new THREE.CanvasTexture(createShockwaveRingCanvas());
  if ('colorSpace' in coreTex && THREE.SRGBColorSpace) {
    coreTex.colorSpace = THREE.SRGBColorSpace;
    haloTex.colorSpace = THREE.SRGBColorSpace;
  }

  const fireballGroup = new THREE.Group();
  fireballGroup.position.copy(startWorld);
  scene.add(fireballGroup);

  const sphereGeo = new THREE.SphereGeometry(fireballRadiusWorld, 28, 22);
  const sphereMat = new THREE.MeshBasicMaterial({
    map: coreTex,
    transparent: true,
    opacity: 0.96
  });
  const sphereMesh = new THREE.Mesh(sphereGeo, sphereMat);
  fireballGroup.add(sphereMesh);

  const innerGlowMat = new THREE.SpriteMaterial({
    map: haloTex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const innerGlowSprite = new THREE.Sprite(innerGlowMat);
  innerGlowSprite.scale.setScalar(fireballRadiusWorld * 4.2);
  fireballGroup.add(innerGlowSprite);

  const emberGeo = new THREE.PlaneGeometry(fireballRadiusWorld * 0.55, fireballRadiusWorld * 0.55);
  const trailEmbers = Array.from({ length: 14 }, (_, idx) => {
    const mat = new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(emberGeo, mat);
    scene.add(mesh);
    return {
      mesh,
      mat,
      offsetAngle: (idx / 14) * TAU,
      spread: (idx % 3 - 1) * fireballRadiusWorld * 0.45,
      burstDir: new THREE.Vector3(
        Math.cos((idx / 14) * TAU),
        Math.sin((idx / 14) * TAU),
        ((idx % 3) - 1) * 0.25
      ).normalize(),
      burstSpeed: fireballRadiusWorld * (4.5 + (idx % 4) * 1.8)
    };
  });

  const shockGeo = new THREE.PlaneGeometry(fireballRadiusWorld * 2.4, fireballRadiusWorld * 2.4);
  const shockMat = new THREE.MeshBasicMaterial({
    map: ringTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const shockMesh = new THREE.Mesh(shockGeo, shockMat);
  shockMesh.position.copy(endWorld);
  scene.add(shockMesh);

  const totalDuration = chargeDurationMs + flightDurationMs + impactDurationMs;
  const startTime = performance.now();
  let impactTriggered = false;

  await new Promise((resolve) => {
    function renderFrame(now) {
      const elapsed = now - startTime;

      if (elapsed < chargeDurationMs) {
        const chargeT = clamp01(elapsed / chargeDurationMs);
        const grow = 0.08 + 0.92 * easeOutCubic(chargeT);
        const pulse = 1 + 0.07 * Math.sin(elapsed * 0.032);
        fireballGroup.position.copy(startWorld);
        fireballGroup.scale.setScalar(grow * pulse);
        sphereMesh.rotation.y += 0.08;
        sphereMesh.rotation.x += 0.04;
        sphereMat.opacity = clamp01(chargeT * 1.8);
        innerGlowMat.opacity = 0.45 + 0.5 * chargeT;

        trailEmbers.forEach((ember, idx) => {
          const orbitT = (chargeT * 1.4 + idx / trailEmbers.length) % 1;
          const dist = fireballRadiusWorld * (2.6 - orbitT * 2.1);
          const angle = ember.offsetAngle + elapsed * 0.005;
          ember.mesh.position.set(
            startWorld.x + Math.cos(angle) * dist,
            startWorld.y + Math.sin(angle) * dist,
            startWorld.z
          );
          ember.mesh.scale.setScalar(0.5 + orbitT * 0.6);
          ember.mat.opacity = Math.sin(orbitT * Math.PI) * 0.55;
        });
      } else if (elapsed < chargeDurationMs + flightDurationMs) {
        const flightT = clamp01((elapsed - chargeDurationMs) / flightDurationMs);
        const eased = flightT * flightT * 0.35 + flightT * 0.65;
        fireballGroup.position.lerpVectors(startWorld, endWorld, eased);
        fireballGroup.scale.setScalar(1 + 0.08 * Math.sin(elapsed * 0.04));
        sphereMesh.rotation.y += 0.14;
        sphereMesh.rotation.x += 0.09;
        sphereMat.opacity = 1;
        innerGlowMat.opacity = 0.95;

        trailEmbers.forEach((ember, idx) => {
          const lag = ((idx + 1) / trailEmbers.length) * 0.24;
          const sampleT = Math.max(0, eased - lag);
          ember.mesh.position.lerpVectors(startWorld, endWorld, sampleT);
          ember.mesh.position.x += ember.spread * (1 - sampleT * 0.3);
          ember.mesh.position.y += ember.spread * 0.6;
          const fade = Math.max(0, 1 - lag * 3.6) * clamp01(flightT * 4);
          ember.mesh.scale.setScalar(1.3 - lag * 3);
          ember.mat.opacity = fade * 0.72;
        });
      } else {
        if (!impactTriggered) {
          impactTriggered = true;
          onImpact?.();
        }
        const impactT = clamp01((elapsed - chargeDurationMs - flightDurationMs) / impactDurationMs);
        const fadeOut = 1 - easeOutCubic(impactT);
        fireballGroup.position.copy(endWorld);
        fireballGroup.scale.setScalar(1 + impactT * 1.4);
        sphereMat.opacity = Math.max(0, 1 - impactT * 3.2);
        innerGlowMat.opacity = fadeOut * 0.9;

        shockMesh.scale.setScalar(0.45 + easeOutCubic(impactT) * 2.5);
        shockMat.opacity = fadeOut * 0.95;

        trailEmbers.forEach((ember) => {
          ember.mesh.position.copy(endWorld).addScaledVector(
            ember.burstDir,
            ember.burstSpeed * easeOutCubic(impactT)
          );
          ember.mesh.scale.setScalar(1.1 * fadeOut);
          ember.mat.opacity = fadeOut * 0.9;
        });
      }

      renderer.render(scene, camera);

      if (elapsed < totalDuration) {
        window.requestAnimationFrame(renderFrame);
      } else {
        resolve();
      }
    }
    window.requestAnimationFrame(renderFrame);
  });

  sphereGeo.dispose();
  sphereMat.dispose();
  innerGlowMat.dispose();
  emberGeo.dispose();
  trailEmbers.forEach((ember) => ember.mat.dispose());
  shockGeo.dispose();
  shockMat.dispose();
  coreTex.dispose();
  haloTex.dispose();
  ringTex.dispose();
  renderer.dispose();
  canvas.remove();
}
