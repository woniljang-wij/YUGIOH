const TAU = Math.PI * 2;
const KNIFE_COUNT = 56;
const RENDER_SCALE = 1.0;

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

function easeInQuad(t) {
  return t * t;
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
    console.warn('Không tải được Three.js cho hiệu ứng Ngàn Lưỡi Dao Găm:', error);
    return null;
  });
  return cachedThreePromise;
}

function createFlashTexture(THREE, inner, mid, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 31);
  g.addColorStop(0, inner);
  g.addColorStop(0.32, mid);
  g.addColorStop(0.75, outer);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Gộp nhiều geometry thành 1 BufferGeometry duy nhất kèm vertex color
 * để vẽ toàn bộ con dao 3D (lưỡi bạc + chắn tay/đuôi vàng đồng + cán gỗ đỏ nâu)
 * trong ĐÚNG 1 draw call (1 InstancedMesh duy nhất — siêu nhẹ GPU).
 */
function mergeColoredGeometries(THREE, parts) {
  const prepared = parts.map(({ geo, hex }) => {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    const color = new THREE.Color(hex);
    return { nonIdx, orig: geo, color };
  });

  let totalFloats = 0;
  prepared.forEach(({ nonIdx }) => {
    totalFloats += nonIdx.attributes.position.array.length;
  });

  const pos = new Float32Array(totalFloats);
  const norm = new Float32Array(totalFloats);
  const col = new Float32Array(totalFloats);
  let off = 0;

  prepared.forEach(({ nonIdx, orig, color }) => {
    const pArr = nonIdx.attributes.position.array;
    const nArr = nonIdx.attributes.normal.array;
    pos.set(pArr, off);
    norm.set(nArr, off);
    for (let i = 0; i < pArr.length; i += 3) {
      col[off + i] = color.r;
      col[off + i + 1] = color.g;
      col[off + i + 2] = color.b;
    }
    off += pArr.length;
    if (nonIdx !== orig) nonIdx.dispose();
    orig.dispose();
  });

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return merged;
}

function buildRazorBladeGeometry(THREE) {
  const STATIONS = 9;
  const BLADE_LEN = 2.35;
  const positions = [];
  const pushTri = (a, b, c) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  };

  const getSection = (u) => {
    const z = u * BLADE_LEN;
    const ySpine = 0.165 + (u > 0.65 ? ((u - 0.65) / 0.35) ** 1.7 * 0.045 : 0);
    const bellyCurve = Math.sin(u * Math.PI * 0.52);
    const yEdge = -0.175 * (1 - u ** 2.35) - 0.035 * bellyCurve * (1 - u) + ySpine * (u ** 2.35);
    const yGrind = yEdge + (ySpine - yEdge) * 0.42;
    const halfThick = 0.026 * Math.pow(1 - u, 0.72);
    const grindThick = halfThick * 0.82;
    return {
      z,
      spineL: [-halfThick, ySpine, z],
      spineR: [halfThick, ySpine, z],
      grindL: [-grindThick, yGrind, z],
      grindR: [grindThick, yGrind, z],
      edge: [0, yEdge, z]
    };
  };

  const sections = [];
  for (let i = 0; i <= STATIONS; i += 1) {
    sections.push(getSection(i / STATIONS));
  }

  for (let i = 0; i < STATIONS; i += 1) {
    const a = sections[i];
    const b = sections[i + 1];
    if (i === STATIONS - 1) {
      const tip = [0, b.edge[1], b.z];
      pushTri(a.spineL, a.spineR, tip);
      pushTri(a.spineR, a.grindR, tip);
      pushTri(a.grindL, a.spineL, tip);
      pushTri(a.grindR, a.edge, tip);
      pushTri(a.edge, a.grindL, tip);
    } else {
      pushTri(a.spineL, a.spineR, b.spineR);
      pushTri(a.spineL, b.spineR, b.spineL);
      pushTri(a.spineR, a.grindR, b.grindR);
      pushTri(a.spineR, b.grindR, b.spineR);
      pushTri(a.grindL, a.spineL, b.spineL);
      pushTri(a.grindL, b.spineL, b.grindL);
      pushTri(a.grindR, a.edge, b.edge);
      pushTri(a.grindR, b.edge, b.grindR);
      pushTri(a.edge, a.grindL, b.grindL);
      pushTri(a.edge, b.grindL, b.edge);
    }
  }

  const s0 = sections[0];
  pushTri(s0.spineR, s0.spineL, s0.grindL);
  pushTri(s0.spineR, s0.grindL, s0.grindR);
  pushTri(s0.grindR, s0.grindL, s0.edge);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildMergedKnifeGeometry(THREE) {
  const bladeGeo = buildRazorBladeGeometry(THREE);

  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.045, 0.30);
  guardShape.quadraticCurveTo(0.015, 0.37, 0.06, 0.27);
  guardShape.lineTo(0.068, -0.28);
  guardShape.quadraticCurveTo(0.015, -0.38, -0.045, -0.29);
  guardShape.closePath();
  const guardGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.075,
    bevelEnabled: false,
    curveSegments: 4
  });
  guardGeo.translate(0, 0, -0.0375);
  guardGeo.rotateY(-Math.PI * 0.5);

  const pommelShape = new THREE.Shape();
  pommelShape.moveTo(-0.98, 0.125);
  pommelShape.lineTo(-0.80, 0.13);
  pommelShape.lineTo(-0.80, -0.155);
  pommelShape.lineTo(-0.95, -0.165);
  pommelShape.quadraticCurveTo(-1.00, -0.13, -0.98, 0.125);
  pommelShape.closePath();
  const pommelGeo = new THREE.ExtrudeGeometry(pommelShape, {
    depth: 0.068,
    bevelEnabled: false,
    curveSegments: 3
  });
  pommelGeo.translate(0, 0, -0.034);
  pommelGeo.rotateY(-Math.PI * 0.5);

  const handleShape = new THREE.Shape();
  handleShape.moveTo(-0.81, 0.12);
  handleShape.lineTo(-0.04, 0.128);
  handleShape.lineTo(-0.04, -0.13);
  handleShape.quadraticCurveTo(-0.18, -0.085, -0.31, -0.14);
  handleShape.quadraticCurveTo(-0.44, -0.185, -0.57, -0.125);
  handleShape.quadraticCurveTo(-0.69, -0.09, -0.81, -0.145);
  handleShape.closePath();
  const handleGeo = new THREE.ExtrudeGeometry(handleShape, {
    depth: 0.062,
    bevelEnabled: false,
    curveSegments: 4
  });
  handleGeo.translate(0, 0, -0.031);
  handleGeo.rotateY(-Math.PI * 0.5);

  return mergeColoredGeometries(THREE, [
    { geo: bladeGeo, hex: 0xc8dcf4 },
    { geo: guardGeo, hex: 0xe6ad38 },
    { geo: pommelGeo, hex: 0xe6ad38 },
    { geo: handleGeo, hex: 0x99241b }
  ]);
}

function screenToWorldAtZ(THREE, camera, screenX, screenY, viewW, viewH, targetZ = 0) {
  const ndcX = (screenX / viewW) * 2 - 1;
  const ndcY = -(screenY / viewH) * 2 + 1;
  const vec = new THREE.Vector3(ndcX, ndcY, 0.5).unproject(camera);
  const dir = vec.sub(camera.position).normalize();
  const dist = (targetZ - camera.position.z) / (dir.z || -1);
  return camera.position.clone().add(dir.multiplyScalar(dist));
}

// 1 WebGL context tái sử dụng + 1 InstancedMesh duy nhất + render 0.65x scale -> khóa 60fps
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
    'z-index:2600',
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

  const hemiLight = new THREE.HemisphereLight(0xf0f7ff, 0x243454, 1.0);
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.3);
  keyLight.position.set(10, 18, 24);
  const rimLight = new THREE.DirectionalLight(0xd946ef, 1.05);
  rimLight.position.set(-16, 6, 14);
  scene.add(hemiLight, keyLight, rimLight);

  const knifeGeo = buildMergedKnifeGeometry(THREE);
  const knifeMat = new THREE.MeshPhongMaterial({
    vertexColors: true,
    emissive: 0x162033,
    specular: 0xffffff,
    shininess: 145
  });

  const knifeInst = new THREE.InstancedMesh(knifeGeo, knifeMat, KNIFE_COUNT);
  knifeInst.frustumCulled = false;
  scene.add(knifeInst);

  const flashTex = createFlashTexture(
    THREE,
    'rgba(255,250,230,1)',
    'rgba(217,70,239,0.85)',
    'rgba(245,158,11,0.22)'
  );
  const impactFlashMat = new THREE.SpriteMaterial({
    map: flashTex,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const impactFlash = new THREE.Sprite(impactFlashMat);
  impactFlash.scale.set(0.01, 0.01, 1);
  scene.add(impactFlash);

  renderer.compile(scene, camera);

  sharedStage = {
    host,
    renderer,
    scene,
    camera,
    knifeInst,
    impactFlash,
    impactFlashMat,
    bufW,
    bufH
  };
  return sharedStage;
}

export async function warmupThousandKnivesRenderer() {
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

export async function playThousandKnivesMotion({
  targetZoneEl,
  sourceZoneEl = null,
  onImpact = null
} = {}) {
  if (typeof window === 'undefined' || !targetZoneEl) {
    if (typeof onImpact === 'function') onImpact();
    return;
  }
  const rect = targetZoneEl.getBoundingClientRect();
  if (!rect || (rect.width === 0 && rect.height === 0)) {
    if (typeof onImpact === 'function') onImpact();
    return;
  }

  const THREE = await loadThreeFromImportMap();
  if (!THREE) {
    if (typeof onImpact === 'function') onImpact();
    return;
  }

  // Chờ 2 frame để modal popup (backdrop-filter blur) đóng hoàn toàn trước khi chạy WebGL
  await new Promise((r) => window.requestAnimationFrame(() => window.requestAnimationFrame(r)));

  const viewW = Math.max(320, window.innerWidth || 1280);
  const viewH = Math.max(320, window.innerHeight || 720);
  const stage = getOrCreateSharedStage(THREE, viewW, viewH);
  if (!stage) {
    if (typeof onImpact === 'function') onImpact();
    return;
  }

  const {
    host,
    renderer,
    scene,
    camera,
    knifeInst,
    impactFlash,
    impactFlashMat
  } = stage;

  const targetScreenX = rect.left + rect.width * 0.5;
  const targetScreenY = rect.top + rect.height * 0.5;
  const srcRect = sourceZoneEl ? sourceZoneEl.getBoundingClientRect() : null;
  const srcScreenX = srcRect && srcRect.width > 0
    ? srcRect.left + srcRect.width * 0.5
    : targetScreenX;
  const srcScreenY = srcRect && srcRect.height > 0
    ? srcRect.top + srcRect.height * 0.5
    : viewH * 0.8;

  const targetWorld = screenToWorldAtZ(THREE, camera, targetScreenX, targetScreenY, viewW, viewH, 0);
  const sourceWorld = screenToWorldAtZ(THREE, camera, srcScreenX, srcScreenY, viewW, viewH, 0);
  const biasDir = new THREE.Vector3(
    (sourceWorld.x - targetWorld.x) * 0.25,
    (sourceWorld.y - targetWorld.y) * 0.25,
    0
  );

  impactFlash.position.copy(targetWorld).add(new THREE.Vector3(0, 0, 0.8));
  impactFlash.scale.set(0.01, 0.01, 1);
  impactFlashMat.opacity = 0;

  // Tính sẵn quaternion hướng bay cho từng con dao 1 lần duy nhất (không lookAt mỗi frame!)
  const orientHelper = new THREE.Object3D();
  const knives = [];
  for (let i = 0; i < KNIFE_COUNT; i += 1) {
    const wave = i / KNIFE_COUNT;
    const angle = (i * 2.399963229728653) % TAU;
    const ringRadius = 7.8 + (i % 11) * 1.2 + Math.random() * 4.8;
    const startPos = new THREE.Vector3(
      targetWorld.x + biasDir.x + Math.cos(angle) * ringRadius,
      targetWorld.y + biasDir.y + Math.sin(angle) * ringRadius * 0.7 + 1.0,
      7.5 + Math.random() * 12.0
    );
    const endPos = new THREE.Vector3(
      targetWorld.x + (Math.random() - 0.5) * 2.1,
      targetWorld.y + (Math.random() - 0.5) * 2.7,
      0.15 + Math.random() * 0.55
    );
    const bankRoll = (Math.random() < 0.5 ? 1 : -1) * (0.55 + Math.random() * 0.85);
    orientHelper.position.copy(startPos);
    orientHelper.lookAt(endPos);
    orientHelper.rotateZ(bankRoll);
    const quat = orientHelper.quaternion.clone();

    knives.push({
      startPos,
      endPos,
      quat,
      launchAt: 0.04 + wave * 0.30 + Math.random() * 0.04,
      flightDur: 0.24 + Math.random() * 0.13,
      scale: 0.96 + Math.random() * 0.54
    });
  }

  const mat4 = new THREE.Matrix4();
  const hiddenMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const curPos = new THREE.Vector3();
  const scaleVec = new THREE.Vector3();

  const TOTAL_DURATION_MS = 720;
  const IMPACT_TRIGGER_MS = 370;
  let impactFired = false;

  await new Promise((resolve) => {
    const startedAt = performance.now();

    const frame = (now) => {
      const elapsedMs = now - startedAt;
      const t = clamp01(elapsedMs / TOTAL_DURATION_MS);

      if (!impactFired && elapsedMs >= IMPACT_TRIGGER_MS) {
        impactFired = true;
        if (typeof onImpact === 'function') {
          try {
            onImpact();
          } catch (error) {
            console.error('Lỗi callback onImpact Ngàn Lưỡi Dao Găm:', error);
          }
        }
      }

      const globalFadeOut = t > 0.72 ? clamp01(1 - (t - 0.72) / 0.28) : 1;

      for (let i = 0; i < KNIFE_COUNT; i += 1) {
        const k = knives[i];
        const appearAt = Math.max(0, k.launchAt - 0.08);
        if (t < appearAt) {
          knifeInst.setMatrixAt(i, hiddenMatrix);
          continue;
        }

        if (t < k.launchAt) {
          const p = easeOutCubic(clamp01((t - appearAt) / Math.max(0.001, k.launchAt - appearAt)));
          const s = k.scale * (0.4 + 0.6 * p);
          scaleVec.set(s, s, s);
          mat4.compose(k.startPos, k.quat, scaleVec);
          knifeInst.setMatrixAt(i, mat4);
          continue;
        }

        const flightT = clamp01((t - k.launchAt) / k.flightDur);
        if (flightT < 1) {
          curPos.lerpVectors(k.startPos, k.endPos, easeInQuad(flightT));
          const s = k.scale * globalFadeOut;
          scaleVec.set(s, s, s * (1 + flightT * 0.2));
          mat4.compose(curPos, k.quat, scaleVec);
          knifeInst.setMatrixAt(i, mat4);
        } else {
          const afterHitMs = elapsedMs - (k.launchAt + k.flightDur) * TOTAL_DURATION_MS;
          const stickFade = clamp01(1 - afterHitMs / 150) * globalFadeOut;
          if (stickFade <= 0.02) {
            knifeInst.setMatrixAt(i, hiddenMatrix);
          } else {
            const s = k.scale * stickFade;
            scaleVec.set(s, s, s);
            mat4.compose(k.endPos, k.quat, scaleVec);
            knifeInst.setMatrixAt(i, mat4);
          }
        }
      }

      knifeInst.instanceMatrix.needsUpdate = true;

      if (elapsedMs >= IMPACT_TRIGGER_MS - 50) {
        const hitT = clamp01((elapsedMs - (IMPACT_TRIGGER_MS - 50)) / 280);
        const flashScale = 2.6 + easeOutCubic(hitT) * 7.6;
        impactFlash.scale.set(flashScale, flashScale, 1);
        impactFlashMat.opacity = Math.sin(hitT * Math.PI) * 0.9;
      }

      renderer.render(scene, camera);

      if (elapsedMs < TOTAL_DURATION_MS) {
        window.requestAnimationFrame(frame);
      } else {
        if (!impactFired && typeof onImpact === 'function') {
          impactFired = true;
          try {
            onImpact();
          } catch (error) {
            console.error('Lỗi callback onImpact Ngàn Lưỡi Dao Găm:', error);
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
