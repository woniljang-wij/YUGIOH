import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { resolveThreeUrl } from '../renderers/millenniumCanvas.js';

function createDrumTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const baseGrad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  baseGrad.addColorStop(0, '#103b66');
  baseGrad.addColorStop(0.16, '#1f6ba8');
  baseGrad.addColorStop(0.5, '#2b86c9');
  baseGrad.addColorStop(0.84, '#1f6ba8');
  baseGrad.addColorStop(1, '#103b66');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Horizontal spinning motion-blur bands resembling rapid duelist slots
  const stripeColors = [
    'rgba(104, 224, 255, 0.34)',
    'rgba(22, 48, 88, 0.56)',
    'rgba(173, 243, 255, 0.42)',
    'rgba(15, 29, 62, 0.62)',
    'rgba(255, 214, 128, 0.24)'
  ];
  for (let i = 0; i < 28; i += 1) {
    const y = (i / 28) * canvas.height;
    const h = 8 + ((i * 11) % 22);
    const band = ctx.createLinearGradient(0, y, 0, y + h);
    const color = stripeColors[i % stripeColors.length];
    band.addColorStop(0, 'rgba(0, 0, 0, 0)');
    band.addColorStop(0.5, color);
    band.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, y, canvas.width, h);
  }

  // Soft vertical silhouette streaks smudged by high-speed horizontal drum rotation
  for (let i = 0; i < 16; i += 1) {
    const sx = 54 + ((i * 79) % (canvas.width - 108));
    const sw = 18 + ((i * 17) % 34);
    const streak = ctx.createLinearGradient(sx, 0, sx + sw, 0);
    streak.addColorStop(0, 'rgba(18, 42, 74, 0)');
    streak.addColorStop(0.5, i % 3 === 0 ? 'rgba(202, 244, 255, 0.22)' : 'rgba(8, 20, 44, 0.42)');
    streak.addColorStop(1, 'rgba(18, 42, 74, 0)');
    ctx.fillStyle = streak;
    ctx.fillRect(sx, 0, sw, canvas.height);
  }

  // Edge dark rim shading inside the cylinder drum
  const edgeShade = ctx.createLinearGradient(0, 0, canvas.width, 0);
  edgeShade.addColorStop(0, 'rgba(4, 10, 24, 0.72)');
  edgeShade.addColorStop(0.1, 'rgba(4, 10, 24, 0.14)');
  edgeShade.addColorStop(0.9, 'rgba(4, 10, 24, 0.14)');
  edgeShade.addColorStop(1, 'rgba(4, 10, 24, 0.72)');
  ctx.fillStyle = edgeShade;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  return canvas;
}

function formatWaitSeconds(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function ArenaMatchmakingModal({
  open,
  status = 'idle',
  elapsedSeconds = 0,
  canceling = false,
  onCancel
}) {
  const stageRef = useRef(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  useEffect(() => {
    if (!open) return undefined;
    const host = stageRef.current;
    if (!host) return undefined;

    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cancelled = false;
    let rafId = 0;
    let renderer = null;
    let resizeObserver = null;
    const disposables = [];

    const mountScene = async () => {
      try {
        const THREE = await import(/* @vite-ignore */ resolveThreeUrl());
        if (cancelled || !stageRef.current) return;

        const rect = host.getBoundingClientRect();
        const w = Math.max(360, Math.round(rect.width || 720));
        const h = Math.max(220, Math.round(rect.height || 300));

        renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(w, h, false);
        renderer.domElement.className = 'arena-matchmaking__webgl';
        host.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 100);
        camera.position.set(0, 0.16, 7.6);
        camera.lookAt(0, 0, 0);

        const ambientLight = new THREE.AmbientLight(0xd9ecff, 1.35);
        const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
        keyLight.position.set(2.2, 4.5, 5.4);
        const rimLight = new THREE.DirectionalLight(0x6bd6ff, 1.15);
        rimLight.position.set(-3.2, -2.5, 3.0);
        const drumLight = new THREE.PointLight(0x52d8ff, 2.2, 7.5);
        drumLight.position.set(0, 0, 2.4);
        const leftCoilLight = new THREE.PointLight(0xff382b, 2.1, 4.5);
        leftCoilLight.position.set(-2.2, 0.1, 1.4);
        const rightCoilLight = new THREE.PointLight(0xff382b, 2.1, 4.5);
        rightCoilLight.position.set(2.2, 0.1, 1.4);
        scene.add(ambientLight, keyLight, rimLight, drumLight, leftCoilLight, rightCoilLight);

        const machine = new THREE.Group();
        scene.add(machine);

        const silverMat = new THREE.MeshStandardMaterial({
          color: 0xc2d1e8,
          metalness: 0.78,
          roughness: 0.28
        });
        const darkSteelMat = new THREE.MeshStandardMaterial({
          color: 0x3b4861,
          metalness: 0.72,
          roughness: 0.36
        });
        const blueClampMat = new THREE.MeshStandardMaterial({
          color: 0x567ba8,
          metalness: 0.65,
          roughness: 0.32
        });
        const redCoilMat = new THREE.MeshStandardMaterial({
          color: 0xff3b2f,
          emissive: 0xd9180c,
          emissiveIntensity: 0.85,
          metalness: 0.32,
          roughness: 0.25
        });
        const goldArrowMat = new THREE.MeshStandardMaterial({
          color: 0xffd24d,
          emissive: 0x9b5d00,
          emissiveIntensity: 0.45,
          metalness: 0.68,
          roughness: 0.22
        });
        disposables.push(silverMat, darkSteelMat, blueClampMat, redCoilMat, goldArrowMat);

        // Central spinning horizontal drum
        const drumCanvas = createDrumTexture();
        const drumTex = new THREE.CanvasTexture(drumCanvas);
        drumTex.wrapS = THREE.RepeatWrapping;
        drumTex.wrapT = THREE.RepeatWrapping;
        if (THREE.SRGBColorSpace) drumTex.colorSpace = THREE.SRGBColorSpace;
        disposables.push(drumTex);

        const drumGroup = new THREE.Group();
        machine.add(drumGroup);

        const drumGeo = new THREE.CylinderGeometry(0.92, 0.92, 3.04, 48, 1, false);
        const drumMat = new THREE.MeshStandardMaterial({
          map: drumTex,
          emissive: 0x165e9e,
          emissiveMap: drumTex,
          emissiveIntensity: 0.58,
          metalness: 0.28,
          roughness: 0.34
        });
        const drumMesh = new THREE.Mesh(drumGeo, drumMat);
        drumMesh.rotation.z = Math.PI / 2;
        drumGroup.add(drumMesh);
        disposables.push(drumGeo, drumMat);

        // Outer glass/energy scan sheen around the drum
        const auraGeo = new THREE.CylinderGeometry(0.955, 0.955, 2.98, 40, 1, true);
        const auraMat = new THREE.MeshBasicMaterial({
          color: 0x70e4ff,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const auraMesh = new THREE.Mesh(auraGeo, auraMat);
        auraMesh.rotation.z = Math.PI / 2;
        machine.add(auraMesh);
        disposables.push(auraGeo, auraMat);

        // End collar rings bordering the spinning drum
        const collarGeo = new THREE.CylinderGeometry(0.97, 0.97, 0.14, 44);
        const innerShaftGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.38, 32);
        const capPlateGeo = new THREE.CylinderGeometry(0.84, 0.84, 0.18, 36);
        const railGeo = new THREE.BoxGeometry(0.82, 0.14, 0.18);
        const coilTorusGeo = new THREE.TorusGeometry(0.68, 0.045, 16, 48);
        const arrowConeGeo = new THREE.ConeGeometry(0.24, 0.42, 4);
        const arrowRingGeo = new THREE.TorusGeometry(0.2, 0.03, 12, 32);
        const outerClampGeo = new THREE.CylinderGeometry(0.76, 0.7, 0.42, 24);
        const outerTipGeo = new THREE.CylinderGeometry(0.26, 0.36, 0.26, 20);
        disposables.push(
          collarGeo,
          innerShaftGeo,
          capPlateGeo,
          railGeo,
          coilTorusGeo,
          arrowConeGeo,
          arrowRingGeo,
          outerClampGeo,
          outerTipGeo
        );

        const pointers = [];
        [-1, 1].forEach((side) => {
          const assembly = new THREE.Group();
          machine.add(assembly);

          const collar = new THREE.Mesh(collarGeo, silverMat);
          collar.rotation.z = Math.PI / 2;
          collar.position.x = side * 1.56;
          assembly.add(collar);

          const innerCap = new THREE.Mesh(capPlateGeo, darkSteelMat);
          innerCap.rotation.z = Math.PI / 2;
          innerCap.position.x = side * 1.72;
          assembly.add(innerCap);

          const shaft = new THREE.Mesh(innerShaftGeo, darkSteelMat);
          shaft.rotation.z = Math.PI / 2;
          shaft.position.x = side * 2.18;
          assembly.add(shaft);

          const midPlate = new THREE.Mesh(capPlateGeo, silverMat);
          midPlate.rotation.z = Math.PI / 2;
          midPlate.position.x = side * 2.48;
          assembly.add(midPlate);

          const outerClamp = new THREE.Mesh(outerClampGeo, blueClampMat);
          outerClamp.rotation.z = Math.PI / 2;
          outerClamp.position.x = side * 2.74;
          assembly.add(outerClamp);

          const outerTip = new THREE.Mesh(outerTipGeo, darkSteelMat);
          outerTip.rotation.z = Math.PI / 2;
          outerTip.position.x = side * 3.04;
          assembly.add(outerTip);

          [-0.78, 0.78].forEach((ry) => {
            const rail = new THREE.Mesh(railGeo, silverMat);
            rail.position.set(side * 2.12, ry, 0);
            assembly.add(rail);
          });

          // Red glowing energy coils wrapped around the side shaft
          for (let c = 0; c < 5; c += 1) {
            const coil = new THREE.Mesh(coilTorusGeo, redCoilMat);
            coil.rotation.y = Math.PI / 2;
            coil.position.x = side * (1.86 + c * 0.125);
            assembly.add(coil);
          }

          // Inward-pointing gold arrow at each side edge of the drum
          const pointerGroup = new THREE.Group();
          pointerGroup.position.set(side * 1.56, 0, 0.98);
          const arrowMesh = new THREE.Mesh(arrowConeGeo, goldArrowMat);
          arrowMesh.rotation.z = side * (Math.PI / 2);
          arrowMesh.rotation.x = Math.PI / 4;
          pointerGroup.add(arrowMesh);
          const arrowRing = new THREE.Mesh(arrowRingGeo, goldArrowMat);
          arrowRing.rotation.y = Math.PI / 2;
          arrowRing.position.x = side * 0.14;
          pointerGroup.add(arrowRing);
          assembly.add(pointerGroup);
          pointers.push({ group: pointerGroup, side });
        });

        // Subtle cyan/gold energy sparks circulating around the spinning drum
        const sparkCount = 48;
        const sparkPos = new Float32Array(sparkCount * 3);
        const sparkSeeds = Array.from({ length: sparkCount }, (_, idx) => ({
          angle: (idx / sparkCount) * Math.PI * 2,
          radius: 1.06 + (idx % 5) * 0.11,
          xPos: ((idx % 12) / 11 - 0.5) * 3.2,
          speed: 1.8 + (idx % 4) * 0.65
        }));
        const sparkGeo = new THREE.BufferGeometry();
        sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
        const sparkMat = new THREE.PointsMaterial({
          color: 0x8cecff,
          size: 0.08,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        });
        const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
        machine.add(sparkPoints);
        disposables.push(sparkGeo, sparkMat);

        const syncSize = () => {
          if (!stageRef.current || !renderer) return;
          const r = stageRef.current.getBoundingClientRect();
          const nw = Math.max(360, Math.round(r.width));
          const nh = Math.max(220, Math.round(r.height));
          camera.aspect = nw / nh;
          camera.updateProjectionMatrix();
          renderer.setSize(nw, nh, false);
        };
        resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(syncSize) : null;
        resizeObserver?.observe(host);

        let lastTime = performance.now();
        const renderFrame = (now) => {
          if (cancelled || !renderer) return;
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          const t = now * 0.001;
          const isMatched = statusRef.current === 'matched';

          if (!reduceMotion) {
            const spinRate = isMatched ? 2.5 : 15.5;
            drumGroup.rotation.x += dt * spinRate;
            drumTex.offset.y = (drumTex.offset.y - dt * (isMatched ? 0.6 : 4.2)) % 1;
            machine.position.y = Math.sin(t * 2.1) * 0.03;
            machine.rotation.y = Math.sin(t * 1.1) * 0.035;
          }

          const pulse = 0.5 + 0.5 * Math.sin(t * 7.2);
          redCoilMat.emissiveIntensity = isMatched ? 1.4 : 0.65 + pulse * 0.55;
          auraMat.opacity = isMatched ? 0.38 : 0.14 + pulse * 0.08;
          goldArrowMat.emissiveIntensity = isMatched ? 1.1 : 0.38 + pulse * 0.25;
          pointers.forEach(({ group, side }) => {
            group.position.x = side * (1.56 - (isMatched ? 0.14 : pulse * 0.05));
          });

          const posAttr = sparkGeo.getAttribute('position');
          for (let i = 0; i < sparkCount; i += 1) {
            const seed = sparkSeeds[i];
            const angle = seed.angle + t * seed.speed;
            posAttr.setXYZ(
              i,
              seed.xPos,
              Math.cos(angle) * seed.radius,
              Math.sin(angle) * seed.radius
            );
          }
          posAttr.needsUpdate = true;

          renderer.render(scene, camera);
          if (!reduceMotion) {
            rafId = requestAnimationFrame(renderFrame);
          }
        };

        renderFrame(performance.now());
      } catch (error) {
        console.warn('Không thể khởi tạo hiệu ứng ghép trận Three.js:', error);
      }
    };

    mountScene();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      disposables.forEach((item) => item?.dispose?.());
      if (renderer) {
        renderer.dispose();
        renderer.domElement?.remove();
      }
    };
  }, [open]);

  if (!open) return null;

  const isMatched = status === 'matched';
  const body = (
    <div
      className="arena-matchmaking-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arenaMatchmakingStatus"
    >
      <div className="arena-matchmaking">
        <div
          ref={stageRef}
          className={`arena-matchmaking__stage${isMatched ? ' is-matched' : ''}`}
        />
        <p id="arenaMatchmakingStatus" className="arena-matchmaking__status">
          {isMatched
            ? 'Đã tìm thấy đối thủ! Đang kết nối vào bàn đấu...'
            : `Đang tìm đối thủ... (${formatWaitSeconds(elapsedSeconds)})`}
        </p>
        <button
          type="button"
          className="arena-matchmaking__cancel"
          disabled={canceling || isMatched}
          onClick={onCancel}
        >
          {canceling ? 'Đang hủy...' : 'Hủy'}
        </button>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(body, document.body) : body;
}
