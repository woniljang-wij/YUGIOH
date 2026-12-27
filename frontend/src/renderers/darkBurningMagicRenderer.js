const TAU = Math.PI * 2;
const RENDER_SCALE = 0.72;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeInCubic(t) {
  return t * t * t;
}

let cachedThreePromise = null;
async function loadThreeFromImportMap() {
  if (typeof document === 'undefined') return null;
  if (cachedThreePromise) return cachedThreePromise;
  const importMap = document.querySelector('script[type="importmap"]');
  const threeUrl = importMap
    ? JSON.parse(importMap.textContent || '{}').imports?.three
    : null;
  if (!threeUrl) return null;
  cachedThreePromise = import(/* @vite-ignore */ threeUrl).catch((error) => {
    cachedThreePromise = null;
    console.warn('Không tải được Three.js cho Năng Lượng Hủy Diệt:', error);
    return null;
  });
  return cachedThreePromise;
}

function createSoftWaveTexture(THREE) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 250, 220, 0)');
  g.addColorStop(0.52, 'rgba(253, 224, 71, 0.08)');
  g.addColorStop(0.72, 'rgba(244, 114, 182, 0.55)');
  g.addColorStop(0.84, 'rgba(255, 255, 255, 0.72)');
  g.addColorStop(0.94, 'rgba(192, 38, 211, 0.25)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRadialGlowTexture(THREE, c0, c1, c2) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, c0);
  g.addColorStop(0.28, c1);
  g.addColorStop(0.68, c2);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Shader quả cầu plasma 3D sống động: bề mặt năng lượng cuộn xoáy nhiều tầng + rìa Fresnel phát sáng rực.
 */
function createPlasmaOrbMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uColorCore: { value: new THREE.Color(0xfffef0) },
      uColorMid: { value: new THREE.Color(0xfbbf24) },
      uColorEdge: { value: new THREE.Color(0xc026d3) }
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      uniform float uTime;
      void main() {
        vec3 p = position;
        // Bề mặt năng lượng dao động sôi nhẹ như plasma thật
        float ripple = sin(p.x * 5.0 + uTime * 7.5) * cos(p.y * 5.0 - uTime * 6.0) * sin(p.z * 5.0 + uTime * 8.0);
        p += normal * (ripple * 0.055);
        vPos = p;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vPos;
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorCore;
      uniform vec3 uColorMid;
      uniform vec3 uColorEdge;

      float plasma(vec3 p, float t) {
        float v = 0.0;
        v += sin(p.x * 4.5 + t * 5.2 + cos(p.y * 3.8 - t * 4.1));
        v += cos(p.y * 5.1 - t * 6.0 + sin(p.z * 4.6 + t * 4.8));
        v += sin(p.z * 5.5 + t * 5.6 + cos(p.x * 4.2 - t * 3.7));
        return v * 0.1667 + 0.5;
      }

      void main() {
        float ndv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 1.8);
        float n = plasma(vPos * 1.4, uTime);
        float n2 = plasma(vPos * 2.8 + vec3(n * 0.7), uTime * 1.35);
        float energy = clamp(n * 0.55 + n2 * 0.45, 0.0, 1.0);

        vec3 col = mix(uColorEdge, uColorMid, smoothstep(0.18, 0.68, energy));
        col = mix(col, uColorCore, smoothstep(0.55, 0.96, ndv * 0.75 + energy * 0.45));
        col += uColorEdge * fresnel * 1.15;

        float alpha = (0.45 + 0.55 * pow(ndv, 0.55) + fresnel * 0.35) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `
  });
}

/**
 * Shader chùm tia plasma cuộn xoáy dọc trục +Z với mép Fresnel mềm mịn (không có viền hình trụ cứng).
 */
function createPlasmaBeamMaterial(THREE, coreHex, outerHex, speed = 14.0) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0 },
      uSpeed: { value: speed },
      uColorCore: { value: new THREE.Color(coreHex) },
      uColorOuter: { value: new THREE.Color(outerHex) }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform float uOpacity;
      uniform float uSpeed;
      uniform vec3 uColorCore;
      uniform vec3 uColorOuter;

      void main() {
        // Làm mềm 2 cạnh ống theo góc nhìn (trung tâm dày sáng, rìa tan mịn tự nhiên)
        float ndv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float radial = pow(ndv, 1.45);

        // Sóng plasma cuộn xoáy chạy dọc theo chiều dài tia
        float flow1 = sin(vUv.y * 18.0 - uTime * uSpeed + sin(vUv.x * 12.566 + uTime * 6.0) * 1.6);
        float flow2 = cos(vUv.y * 32.0 - uTime * (uSpeed * 1.35) - vUv.x * 18.849);
        float turb = clamp((flow1 * 0.5 + flow2 * 0.5) * 0.5 + 0.5, 0.0, 1.0);

        // Làm mềm 2 đầu mút tia
        float endFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        float coreBand = smoothstep(0.32, 0.88, radial + turb * 0.25);

        vec3 col = mix(uColorOuter, uColorCore, coreBand);
        float alpha = radial * (0.55 + 0.45 * turb) * endFade * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `
  });
}

function screenToWorldAtZ(THREE, camera, sx, sy, w, h, targetZ = 0) {
  const ndcX = (sx / w) * 2 - 1;
  const ndcY = -(sy / h) * 2 + 1;
  const vec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
  const dir = vec.sub(camera.position).normalize();
  const dist = (targetZ - camera.position.z) / (dir.z || -1);
  return camera.position.clone().add(dir.multiplyScalar(dist));
}

function updateLightningArc(lineObj, fromPos, toPos, jitter, seed) {
  const posAttr = lineObj.geometry.attributes.position;
  const count = posAttr.count;
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const env = Math.sin(t * Math.PI);
    const bx = fromPos.x + (toPos.x - fromPos.x) * t;
    const by = fromPos.y + (toPos.y - fromPos.y) * t;
    const bz = fromPos.z + (toPos.z - fromPos.z) * t;
    const ox = Math.sin(seed * 11.3 + i * 4.7) * jitter * env;
    const oy = Math.cos(seed * 8.9 + i * 5.3) * jitter * env;
    const oz = Math.sin(seed * 6.7 + i * 3.9) * jitter * 0.5 * env;
    posAttr.setXYZ(i, bx + ox, by + oy, bz + oz);
  }
  posAttr.needsUpdate = true;
}

let sharedStage = null;

function getOrCreateSharedStage(THREE, viewW, viewH) {
  const bufW = Math.max(320, Math.round(viewW * RENDER_SCALE));
  const bufH = Math.max(180, Math.round(viewH * RENDER_SCALE));
  if (sharedStage) {
    if (sharedStage.bufW !== bufW || sharedStage.bufH !== bufH) {
      sharedStage.renderer.setSize(bufW, bufH, false);
      sharedStage.camera.aspect = viewW / viewH;
      sharedStage.camera.updateProjectionMatrix();
      sharedStage.bufW = bufW;
      sharedStage.bufH = bufH;
    }
    if (!sharedStage.host.isConnected) {
      document.body.appendChild(sharedStage.host);
    }
    sharedStage.host.style.display = 'block';
    return sharedStage;
  }

  const host = document.createElement('div');
  host.style.cssText = [
    'position:fixed',
    'inset:0',
    'pointer-events:none',
    'z-index:2620',
    'overflow:hidden',
    'display:block',
    'contain:strict'
  ].join(';');
  document.body.appendChild(host);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance'
    });
  } catch {
    host.remove();
    return null;
  }

  renderer.setPixelRatio(1);
  renderer.setSize(bufW, bufH, false);
  renderer.setClearColor(0x000000, 0);
  renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;';
  host.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, viewW / viewH, 0.5, 160);
  camera.position.set(0, 0, 28);
  camera.lookAt(0, 0, 0);

  const violetTex = createRadialGlowTexture(THREE, 'rgba(255,255,255,1)', 'rgba(168,85,247,0.9)', 'rgba(59,130,246,0.18)');
  const pinkGoldTex = createRadialGlowTexture(THREE, 'rgba(255,255,255,1)', 'rgba(244,114,182,0.9)', 'rgba(251,191,36,0.22)');
  const coreTex = createRadialGlowTexture(THREE, 'rgba(255,255,255,1)', 'rgba(253,224,71,0.88)', 'rgba(217,70,239,0.25)');

  // Hào quang trên đầu Phù Thủy Bóng Đêm & Nữ Phù Thủy Bóng Đêm
  const dmAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: violetTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  const dmgAura = new THREE.Sprite(new THREE.SpriteMaterial({
    map: pinkGoldTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  scene.add(dmAura, dmgAura);

  // 2 dòng plasma phóng từ đầu 2 lá bài tới điểm tụ
  const streamGeo = new THREE.CylinderGeometry(0.32, 0.42, 1, 16, 1, true);
  streamGeo.rotateX(Math.PI * 0.5);
  streamGeo.translate(0, 0, 0.5);
  const dmStreamMat = createPlasmaBeamMaterial(THREE, 0xe0f2fe, 0x9333ea, 16.0);
  const dmgStreamMat = createPlasmaBeamMaterial(THREE, 0xfef3c7, 0xec4899, 16.0);
  const dmStream = new THREE.Mesh(streamGeo, dmStreamMat);
  const dmgStream = new THREE.Mesh(streamGeo, dmgStreamMat);
  scene.add(dmStream, dmgStream);

  // Quả cầu năng lượng Plasma 3D chân thực (lõi plasma cuộn xoáy + hào quang tỏa nhiệt)
  const orbGroup = new THREE.Group();
  const orbPlasmaMat = createPlasmaOrbMaterial(THREE);
  const orbCore = new THREE.Mesh(new THREE.SphereGeometry(1.0, 28, 22), orbPlasmaMat);
  const orbGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: coreTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  orbGroup.add(orbCore, orbGlow);
  scene.add(orbGroup);

  // Chùm tia plasma hủy diệt khổng lồ (vỏ plasma tím-vàng cuộn xoáy + lõi trắng rực)
  const beamGeo = new THREE.CylinderGeometry(1.0, 0.72, 1.0, 20, 1, true);
  beamGeo.rotateX(Math.PI * 0.5);
  beamGeo.translate(0, 0, 0.5);
  const beamOuterMat = createPlasmaBeamMaterial(THREE, 0xfde047, 0xc026d3, 22.0);
  const beamCoreMat = createPlasmaBeamMaterial(THREE, 0xffffff, 0xfef08a, 28.0);
  const beamOuter = new THREE.Mesh(beamGeo, beamOuterMat);
  const beamCore = new THREE.Mesh(beamGeo, beamCoreMat);
  scene.add(beamOuter, beamCore);

  // Hạt plasma bay xoáy hút vào quả cầu & bung nổ khi chạm sân địch
  const SPARK_COUNT = 90;
  const sparkGeo = new THREE.SphereGeometry(0.11, 6, 6);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xfef3c7, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  });
  const sparkInst = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  sparkInst.frustumCulled = false;
  scene.add(sparkInst);

  // Sóng xung kích plasma mềm mịn (không viền cứng) + lóe sáng va chạm sân địch
  const waveTex = createSoftWaveTexture(THREE);
  const shockRing = new THREE.Sprite(new THREE.SpriteMaterial({
    map: waveTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  const impactFlash = new THREE.Sprite(new THREE.SpriteMaterial({
    map: coreTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
  }));
  scene.add(shockRing, impactFlash);

  renderer.compile(scene, camera);

  sharedStage = {
    host, renderer, scene, camera,
    dmAura, dmgAura,
    dmStream, dmStreamMat, dmgStream, dmgStreamMat,
    orbGroup, orbCore, orbPlasmaMat, orbGlow,
    beamOuter, beamOuterMat, beamCore, beamCoreMat,
    sparkInst, sparkMat, SPARK_COUNT,
    shockRing, impactFlash,
    bufW, bufH
  };
  return sharedStage;
}

export async function warmupDarkBurningMagicRenderer() {
  if (typeof window === 'undefined' || sharedStage) return;
  const THREE = await loadThreeFromImportMap();
  if (!THREE || sharedStage) return;
  const stage = getOrCreateSharedStage(
    THREE,
    Math.max(320, window.innerWidth || 1280),
    Math.max(320, window.innerHeight || 720)
  );
  if (stage) {
    stage.renderer.clear();
    stage.host.style.display = 'none';
  }
}

/**
 * Trình tự 3 pha liền mạch chân thực cho "Năng Lượng Hủy Diệt":
 * - Pha 1 (0 -> 0.48s): 2 tia plasma phóng từ đầu Phù Thủy & Nữ Phù Thủy Bóng Đêm tiến về điểm tụ (chưa có quả cầu).
 * - Pha 2 (0.48s -> 1.65s): 2 tia gặp nhau -> tụ thành quả cầu plasma sôi sục khổng lồ kèm tia điện & hạt năng lượng hút vào.
 * - Pha 3 (1.65s -> 2.45s): Quả cầu giữ tại chỗ, bắn thẳng 1 chùm tia plasma khổng lồ tới sân địch làm nổ tung toàn bộ bài,
 *   đồng thời quả cầu nhỏ dần xuống (xả cạn năng lượng) rồi biến mất.
 */
export async function playDarkBurningMagicMotion({
  dmZoneEl = null,
  dmgZoneEl = null,
  targetAreaEl = null,
  targetSide = 'opp',
  onImpact = null
} = {}) {
  if (typeof window === 'undefined') {
    if (typeof onImpact === 'function') onImpact();
    return;
  }
  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    if (typeof onImpact === 'function') onImpact();
    return;
  }

  const viewW = Math.max(320, window.innerWidth || 1280);
  const viewH = Math.max(320, window.innerHeight || 720);
  const stage = getOrCreateSharedStage(THREE, viewW, viewH);
  if (!stage) {
    if (typeof onImpact === 'function') onImpact();
    return;
  }

  const {
    host, renderer, scene, camera,
    dmAura, dmgAura,
    dmStream, dmStreamMat, dmgStream, dmgStreamMat,
    orbGroup, orbCore, orbPlasmaMat, orbGlow,
    beamOuter, beamOuterMat, beamCore, beamCoreMat,
    sparkInst, sparkMat, SPARK_COUNT,
    shockRing, impactFlash
  } = stage;

  const isTargetTop = targetSide !== 'me';
  const dmRect = dmZoneEl?.getBoundingClientRect?.();
  const dmgRect = dmgZoneEl?.getBoundingClientRect?.();
  const tgtRect = targetAreaEl?.getBoundingClientRect?.();

  const dmScreenX = dmRect && dmRect.width > 0 ? dmRect.left + dmRect.width * 0.5 : viewW * 0.42;
  const dmScreenY = dmRect && dmRect.height > 0 ? dmRect.top + dmRect.height * 0.25 : viewH * (isTargetTop ? 0.65 : 0.35);
  const dmgScreenX = dmgRect && dmgRect.width > 0 ? dmgRect.left + dmgRect.width * 0.5 : viewW * 0.58;
  const dmgScreenY = dmgRect && dmgRect.height > 0 ? dmgRect.top + dmgRect.height * 0.25 : viewH * (isTargetTop ? 0.65 : 0.35);
  const targetScreenX = tgtRect && tgtRect.width > 0 ? tgtRect.left + tgtRect.width * 0.5 : viewW * 0.5;
  const targetScreenY = tgtRect && tgtRect.height > 0 ? tgtRect.top + tgtRect.height * 0.5 : viewH * (isTargetTop ? 0.26 : 0.74);

  const dmPos = screenToWorldAtZ(THREE, camera, dmScreenX, dmScreenY, viewW, viewH, 1.5);
  const dmgPos = screenToWorldAtZ(THREE, camera, dmgScreenX, dmgScreenY, viewW, viewH, 1.5);
  const chargePos = new THREE.Vector3(
    (dmPos.x + dmgPos.x) * 0.5,
    (dmPos.y + dmgPos.y) * 0.5 + (isTargetTop ? 1.85 : -1.85),
    4.2
  );
  const targetPos = screenToWorldAtZ(THREE, camera, targetScreenX, targetScreenY, viewW, viewH, 0.4);

  dmAura.position.copy(dmPos);
  dmgAura.position.copy(dmgPos);
  orbGroup.position.copy(chargePos);
  shockRing.position.copy(targetPos).add(new THREE.Vector3(0, 0, 0.6));
  impactFlash.position.copy(targetPos).add(new THREE.Vector3(0, 0, 1.0));

  const alignStreamProgress = (mesh, from, to, radius, progress) => {
    const fullLen = Math.max(0.01, from.distanceTo(to));
    const curLen = Math.max(0.01, fullLen * clamp01(progress));
    mesh.position.copy(from);
    mesh.lookAt(to);
    mesh.scale.set(radius, radius, curLen);
  };

  const sparks = [];
  for (let i = 0; i < SPARK_COUNT; i += 1) {
    sparks.push({
      angle: (i / SPARK_COUNT) * TAU + Math.random() * 0.4,
      radius: 3.4 + Math.random() * 6.2,
      speed: 2.1 + Math.random() * 3.0,
      zOff: (Math.random() - 0.5) * 4.2,
      burstDir: new THREE.Vector3(
        (Math.random() - 0.5) * 19,
        (Math.random() - 0.5) * 9.5,
        1.5 + Math.random() * 5
      ),
      scale: 0.5 + Math.random() * 0.95
    });
  }

  const mat4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const curPos = new THREE.Vector3();
  const beamHead = new THREE.Vector3();
  const scaleVec = new THREE.Vector3();
  const hiddenMat = new THREE.Matrix4().makeScale(0, 0, 0);

  const STREAM_REACH_MS = 480;
  const CHARGE_END_MS = 1650;
  const IMPACT_MS = 1970;
  const TOTAL_MS = 2460;
  let impactFired = false;

  await new Promise((r) => window.requestAnimationFrame(r));

  await new Promise((resolve) => {
    const startedAt = performance.now();

    const frame = (now) => {
      const ms = now - startedAt;
      const uTime = ms * 0.001;

      orbPlasmaMat.uniforms.uTime.value = uTime;
      dmStreamMat.uniforms.uTime.value = uTime;
      dmgStreamMat.uniforms.uTime.value = uTime;
      beamOuterMat.uniforms.uTime.value = uTime;
      beamCoreMat.uniforms.uTime.value = uTime;

      if (!impactFired && ms >= IMPACT_MS) {
        impactFired = true;
        if (typeof onImpact === 'function') {
          try {
            onImpact();
          } catch (error) {
            console.error('Lỗi callback onImpact Năng Lượng Hủy Diệt:', error);
          }
        }
      }

      if (ms < STREAM_REACH_MS) {
        // PHA 1: 2 hào quang sáng bùng & phóng 2 luồng plasma tới điểm giao nhau (CHƯA có quả cầu)
        const st = clamp01(ms / STREAM_REACH_MS);
        const auraGrow = easeOutCubic(clamp01(st / 0.42));
        const streamProg = easeInCubic(clamp01((st - 0.14) / 0.86));

        dmAura.material.opacity = auraGrow * 0.92;
        dmAura.scale.set(3.4 * auraGrow, 3.4 * auraGrow, 1);
        dmgAura.material.opacity = auraGrow * 0.92;
        dmgAura.scale.set(3.4 * auraGrow, 3.4 * auraGrow, 1);

        const sOp = streamProg > 0.01 ? 0.92 : 0;
        dmStreamMat.uniforms.uOpacity.value = sOp;
        dmgStreamMat.uniforms.uOpacity.value = sOp;
        alignStreamProgress(dmStream, dmPos, chargePos, 0.42 + streamProg * 0.25, streamProg);
        alignStreamProgress(dmgStream, dmgPos, chargePos, 0.42 + streamProg * 0.25, streamProg);

        orbPlasmaMat.uniforms.uOpacity.value = 0;
        orbGlow.material.opacity = 0;
        beamOuterMat.uniforms.uOpacity.value = 0;
        beamCoreMat.uniforms.uOpacity.value = 0;
        shockRing.material.opacity = 0;
        impactFlash.material.opacity = 0;
        sparkMat.opacity = 0;
      } else if (ms < CHARGE_END_MS) {
        // PHA 2: 2 tia chạm nhau -> tụ thành quả cầu plasma sôi sục lớn dần
        const ct = clamp01((ms - STREAM_REACH_MS) / (CHARGE_END_MS - STREAM_REACH_MS));
        const grow = easeOutCubic(ct);
        const pulse = 1 + Math.sin(ms * 0.028) * 0.075;

        dmAura.material.opacity = 0.92;
        dmAura.scale.set(3.5 * pulse, 3.5 * pulse, 1);
        dmgAura.material.opacity = 0.92;
        dmgAura.scale.set(3.5 * pulse, 3.5 * pulse, 1);

        dmStreamMat.uniforms.uOpacity.value = 0.92;
        dmgStreamMat.uniforms.uOpacity.value = 0.92;
        alignStreamProgress(dmStream, dmPos, chargePos, 0.58 + grow * 0.34, 1);
        alignStreamProgress(dmgStream, dmgPos, chargePos, 0.58 + grow * 0.34, 1);

        const orbScale = Math.max(0.03, grow * 1.95 * pulse);
        orbGroup.position.copy(chargePos);
        orbCore.scale.setScalar(orbScale);
        orbCore.rotation.y = uTime * 2.4;
        orbCore.rotation.x = uTime * 1.3;
        orbPlasmaMat.uniforms.uOpacity.value = clamp01(ct * 3.5);
        orbGlow.material.opacity = grow * 0.92;
        orbGlow.scale.set(orbScale * 4.8, orbScale * 4.8, 1);

        beamOuterMat.uniforms.uOpacity.value = 0;
        beamCoreMat.uniforms.uOpacity.value = 0;
        shockRing.material.opacity = 0;
        impactFlash.material.opacity = 0;

        // Hạt plasma xoáy hút dồn dập vào tâm quả cầu
        sparkMat.opacity = grow * 0.92;
        for (let i = 0; i < SPARK_COUNT; i += 1) {
          const sp = sparks[i];
          const localT = (ct * sp.speed + i * 0.07) % 1;
          const r = sp.radius * (1 - easeInCubic(localT));
          const a = sp.angle + localT * 5.2;
          curPos.set(
            chargePos.x + Math.cos(a) * r,
            chargePos.y + Math.sin(a) * r,
            chargePos.z + sp.zOff * (1 - localT)
          );
          const s = sp.scale * Math.sin(localT * Math.PI);
          scaleVec.set(s, s, s);
          mat4.compose(curPos, quat, scaleVec);
          sparkInst.setMatrixAt(i, mat4);
        }
        sparkInst.instanceMatrix.needsUpdate = true;
      } else {
        // PHA 3: Từ quả cầu đang tụ bắn thẳng chùm tia plasma khổng lồ vào sân địch,
        // ĐỒNG THỜI quả cầu giữ tại chỗ xoay mạnh và nhỏ dần xuống (xả cạn năng lượng -> tắt hẳn)!
        const fireT = clamp01((ms - CHARGE_END_MS) / (IMPACT_MS - CHARGE_END_MS));
        const dischargeT = clamp01((ms - CHARGE_END_MS) / (TOTAL_MS - CHARGE_END_MS));
        const postT = ms >= IMPACT_MS ? clamp01((ms - IMPACT_MS) / (TOTAL_MS - IMPACT_MS)) : 0;
        const beamFade = postT > 0 ? clamp01(1 - postT * 1.2) : 1;

        // 2 dòng năng lượng nguồn rút nhanh khi bắt đầu xả chùm tia
        const srcDrain = clamp01(1 - dischargeT * 2.4);
        dmAura.material.opacity = 0.9 * srcDrain;
        dmgAura.material.opacity = 0.9 * srcDrain;
        dmStreamMat.uniforms.uOpacity.value = 0.88 * srcDrain;
        dmgStreamMat.uniforms.uOpacity.value = 0.88 * srcDrain;

        // Quả cầu giữ tại chargePos, xoay nhanh & NHỎ DẦN XUỐNG theo lượng năng lượng đang bắn ra!
        const orbRemain = clamp01(1 - easeOutCubic(dischargeT));
        const orbScale = Math.max(0.01, 1.95 * orbRemain);
        orbGroup.position.copy(chargePos);
        orbCore.scale.setScalar(orbScale);
        orbCore.rotation.y = uTime * 5.5;
        orbCore.rotation.x = uTime * 3.2;
        orbPlasmaMat.uniforms.uOpacity.value = orbRemain;
        orbGlow.material.opacity = orbRemain * 0.95;
        orbGlow.scale.set(orbScale * 4.8, orbScale * 4.8, 1);

        // Chùm tia plasma phóng từ tâm quả cầu tới sân địch
        const fullDist = Math.max(0.1, chargePos.distanceTo(targetPos));
        const curLen = fullDist * easeInCubic(fireT);
        beamHead.lerpVectors(chargePos, targetPos, easeInCubic(fireT));
        const pulseW = 1 + Math.sin(ms * 0.06) * 0.1;

        beamOuter.position.copy(chargePos);
        beamOuter.lookAt(targetPos);
        beamOuter.scale.set(2.35 * pulseW * beamFade, 2.35 * pulseW * beamFade, curLen);
        beamOuterMat.uniforms.uOpacity.value = 0.92 * beamFade;

        beamCore.position.copy(chargePos);
        beamCore.lookAt(targetPos);
        beamCore.scale.set(1.12 * pulseW * beamFade, 1.12 * pulseW * beamFade, curLen);
        beamCoreMat.uniforms.uOpacity.value = 0.98 * beamFade;

        if (ms >= IMPACT_MS - 40) {
          const impT = clamp01((ms - (IMPACT_MS - 40)) / (TOTAL_MS - (IMPACT_MS - 40)));
          const waveScale = 4.0 + easeOutCubic(impT) * 24.0;
          shockRing.scale.set(waveScale, waveScale * 0.62, 1);
          shockRing.material.opacity = Math.sin(impT * Math.PI) * 0.72;

          const flashS = 5.0 + easeOutCubic(impT) * 20.0;
          impactFlash.scale.set(flashS, flashS * 0.65, 1);
          impactFlash.material.opacity = Math.sin(impT * Math.PI) * 0.88;

          sparkMat.opacity = (1 - impT) * 0.95;
          for (let i = 0; i < SPARK_COUNT; i += 1) {
            const sp = sparks[i];
            curPos.copy(targetPos).addScaledVector(sp.burstDir, easeOutCubic(impT));
            const s = sp.scale * 1.25 * (1 - impT);
            scaleVec.set(s, s, s);
            mat4.compose(curPos, quat, scaleVec);
            sparkInst.setMatrixAt(i, mat4);
          }
          sparkInst.instanceMatrix.needsUpdate = true;
        } else {
          for (let i = 0; i < SPARK_COUNT; i += 1) {
            sparkInst.setMatrixAt(i, hiddenMat);
          }
          sparkInst.instanceMatrix.needsUpdate = true;
        }
      }

      renderer.render(scene, camera);

      if (ms < TOTAL_MS) {
        window.requestAnimationFrame(frame);
      } else {
        if (!impactFired && typeof onImpact === 'function') {
          impactFired = true;
          try {
            onImpact();
          } catch (error) {
            console.error('Lỗi callback onImpact Năng Lượng Hủy Diệt:', error);
          }
        }
        resolve();
      }
    };

    window.requestAnimationFrame(frame);
  });

  renderer.clear();
  host.style.display = 'none';
}
