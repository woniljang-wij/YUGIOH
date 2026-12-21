import { useEffect, useRef } from 'react';

const FORMATION_DURATION_MS = 880;
const IMPACT_DURATION_MS = 460;
const FADE_OUT_DURATION_MS = 720;
const SPARKLE_COUNT = 20;

const SPARKLE_COLORS = [
  0x45dcff, // xanh lam điện tử
  0xff5ca8, // hồng rực rỡ
  0x5eff88, // xanh ngọc lục bảo tươi
  0xffd645, // vàng hổ phách
  0xb975ff, // tím neon
  0xff884d, // cam san hô
  0x6ca8ff, // xanh sapphire
  0xffffff  // tia sáng trắng sắc nét
];

function easeOutBack(t) {
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * ((t - 1) ** 3) + c1 * ((t - 1) ** 2);
}

function easeOutCubic(t) {
  return 1 - ((1 - t) ** 3);
}

function createSparkleTexture(THREE) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const cx = size / 2;
  const cy = size / 2;

  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, size * 0.42);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
  glow.addColorStop(0.22, 'rgba(255, 255, 255, 0.34)');
  glow.addColorStop(0.58, 'rgba(255, 255, 255, 0.06)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#ffffff';
  for (let arm = 0; arm < 2; arm += 1) {
    ctx.beginPath();
    const len = size * 0.45;
    const thick = size * 0.055;
    ctx.moveTo(0, -len);
    ctx.quadraticCurveTo(thick * 0.55, -thick * 0.55, thick, 0);
    ctx.quadraticCurveTo(thick * 0.55, thick * 0.55, 0, len);
    ctx.quadraticCurveTo(-thick * 0.55, thick * 0.55, -thick, 0);
    ctx.quadraticCurveTo(-thick * 0.55, -thick * 0.55, 0, -len);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(Math.PI / 2);
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createBubbleMaterial(THREE) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uOpacity: { value: 0 },
      uImpact: { value: 0 },
      uTime: { value: 0 }
    },
    vertexShader: `
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;
      void main() {
        vNormalDir = normalize(normalMatrix * normal);
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uImpact;
      uniform float uTime;
      varying vec3 vNormalDir;
      varying vec3 vLocalPos;

      void main() {
        float ndotv = clamp(abs(vNormalDir.z), 0.0, 1.0);
        float fresnel = 1.0 - ndotv;
        float bodyAlpha = 0.11 + 0.26 * pow(fresnel, 1.75);
        float rimLine = 0.48 * pow(fresnel, 5.0);
        float topLeftGlow = pow(max(dot(normalize(vNormalDir), normalize(vec3(-0.38, 0.52, 0.76))), 0.0), 9.0) * 0.2;
        float bottomBounce = pow(max(dot(normalize(vNormalDir), normalize(vec3(0.25, -0.65, 0.72))), 0.0), 7.0) * 0.1;
        float pulse = 0.94 + 0.06 * sin(uTime * 3.2);

        vec3 baseColor = vec3(0.68, 0.84, 0.98);
        vec3 rimColor = vec3(0.86, 0.96, 1.0);
        vec3 color = mix(baseColor, rimColor, clamp(pow(fresnel, 2.4) + uImpact * 0.45, 0.0, 1.0));
        float alpha = (bodyAlpha + rimLine + topLeftGlow + bottomBounce + uImpact * (0.28 * pow(fresnel, 1.4))) * pulse * uOpacity;

        gl_FragColor = vec4(color, clamp(alpha, 0.0, 0.9));
      }
    `
  });
}

function createShieldModel(THREE, sphereGeometry, sparkleTexture, scene, startedAt) {
  const group = new THREE.Group();
  const bubbleMaterial = createBubbleMaterial(THREE);
  const bubbleMesh = new THREE.Mesh(sphereGeometry, bubbleMaterial);
  group.add(bubbleMesh);

  const sparkles = [];
  const sparkleMaterials = [];
  for (let i = 0; i < SPARKLE_COUNT; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: sparkleTexture,
      color: SPARKLE_COLORS[i % SPARKLE_COLORS.length],
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sprite = new THREE.Sprite(material);
    const angle = ((i * 2.39996) + (i % 3) * 0.41) % (Math.PI * 2);
    const radial = i < 5 ? 0.55 + (i % 2) * 0.07 : 0.12 + ((i * 0.17) % 0.46);
    const baseSize = i % 3 === 0 ? 0.165 : i % 2 === 0 ? 0.125 : 0.095;
    group.add(sprite);
    sparkleMaterials.push(material);
    sparkles.push({
      sprite,
      material,
      angle,
      radial,
      baseSize,
      driftSpeed: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 4) * 0.05),
      bobPhase: i * 1.17,
      bobAmp: 0.03 + (i % 3) * 0.015,
      blinkFreq: 2.3 + (i % 5) * 0.65,
      blinkPhase: i * 1.43
    });
  }

  scene.add(group);
  return {
    group,
    bubbleMaterial,
    sparkles,
    materials: [bubbleMaterial, ...sparkleMaterials],
    startedAt,
    fadeOutStartedAt: 0,
    target: null
  };
}

function drawShieldCountBadge(ctx, centerX, topY, count) {
  const num = Number(count) || 0;
  if (num <= 1) return;
  const radius = 12;
  ctx.save();
  ctx.shadowColor = 'rgba(72, 210, 255, 0.9)';
  ctx.shadowBlur = 8;
  const grad = ctx.createRadialGradient(centerX - 3, topY - 3, 2, centerX, topY, radius);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, '#7ae8ff');
  grad.addColorStop(0.85, '#0284c7');
  grad.addColorStop(1, '#0c4a6e');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(centerX, topY, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#e0f7ff';
  ctx.beginPath();
  ctx.arc(centerX, topY, radius - 0.8, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(8, 34, 62, 0.9)';
  ctx.strokeText(String(num), centerX, topY + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(num), centerX, topY + 0.5);
}

export default function KuribohShieldOverlay({
  boardRef,
  containerRef = null,
  monsters = [],
  playerFrames = [],
  formationKey = 0,
  impactKey = 0,
  layerStyle = null,
  onFinished
}) {
  const canvasRef = useRef(null);
  const badgeCanvasRef = useRef(null);
  const monstersRef = useRef(monsters);
  const playerFramesRef = useRef(playerFrames);
  const onFinishedRef = useRef(onFinished);
  const formationStartedAtRef = useRef(formationKey ? performance.now() : 0);
  const lastFormationKeyRef = useRef(formationKey);
  const impactStartedAtRef = useRef(0);
  const lastImpactKeyRef = useRef(impactKey);

  monstersRef.current = monsters;
  playerFramesRef.current = playerFrames;
  onFinishedRef.current = onFinished;

  if (formationKey !== lastFormationKeyRef.current) {
    lastFormationKeyRef.current = formationKey;
    if (formationKey) {
      formationStartedAtRef.current = performance.now();
    }
  }
  if (impactKey !== lastImpactKeyRef.current) {
    lastImpactKeyRef.current = impactKey;
    if (impactKey) {
      impactStartedAtRef.current = performance.now();
    }
  }

  useEffect(() => {
    const board = (containerRef || boardRef)?.current;
    const canvas = canvasRef.current;
    const badgeCanvas = badgeCanvasRef.current;
    if (!board || !canvas) return undefined;

    let disposed = false;
    let finishNotified = false;
    let frame = 0;
    let renderer = null;
    let scene = null;
    let camera = null;
    let observer = null;
    let sphereGeometry = null;
    let sparkleTexture = null;
    const models = new Map();

    const resize = () => {
      if (!renderer || !camera) return;
      const width = Math.max(board.clientWidth || 1, 1);
      const height = Math.max(board.clientHeight || 1, 1);
      renderer.setSize(width, height, false);
      if (badgeCanvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        badgeCanvas.width = Math.round(width * dpr);
        badgeCanvas.height = Math.round(height * dpr);
      }
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
    };

    const findCardElement = (target) => {
      if (target?.selector) {
        return board.querySelector(target.selector) || document.querySelector(target.selector);
      }
      if (!target?.zoneKey) return null;
      const zone = board.querySelector(`[data-zone="${target.zoneKey}"]`);
      return zone?.querySelector('.duel-field-monster, .card') || zone || null;
    };

    const updateModel = (model, now, cardElement, target) => {
      if (!cardElement) return false;
      const boardRect = board.getBoundingClientRect();
      const cardRect = cardElement.getBoundingClientRect();
      if (!boardRect.width || !boardRect.height || !cardRect.width || !cardRect.height) {
        return false;
      }

      const centerX = cardRect.left + cardRect.width / 2 - (boardRect.left + boardRect.width / 2);
      const centerY = boardRect.top + boardRect.height / 2 - (cardRect.top + cardRect.height / 2);
      const cardHeight = Math.max(cardElement.offsetHeight || cardRect.height, 44);
      const isPlayerFrame = target?.kind === 'player-frame';
      const isDefense = target?.position === 'defense';

      const ageMs = now - model.startedAt;
      const formationAgeMs = model.formationStartedAt
        ? now - model.formationStartedAt
        : ageMs;
      const formationProgress = Math.min(1, Math.max(0, formationAgeMs / FORMATION_DURATION_MS));
      const isForming = formationProgress < 1;

      const impactAgeMs = impactStartedAtRef.current
        ? now - impactStartedAtRef.current
        : IMPACT_DURATION_MS + 1;
      const impactIntensity = impactAgeMs >= 0 && impactAgeMs < IMPACT_DURATION_MS
        ? Math.sin((1 - impactAgeMs / IMPACT_DURATION_MS) * Math.PI)
        : 0;

      let fadeScale = 1;
      let fadeAlpha = 1;
      if (model.fadeOutStartedAt) {
        const fadeProgress = Math.min(
          1,
          Math.max(0, (now - model.fadeOutStartedAt) / FADE_OUT_DURATION_MS)
        );
        if (fadeProgress >= 1) return false;
        fadeAlpha = 1 - easeOutCubic(fadeProgress);
        fadeScale = 1 + fadeProgress * 0.14;
      }

      const elapsedSec = now * 0.001;
      const burstScale = isForming
        ? 0.22 + 0.78 * easeOutBack(formationProgress)
        : 1 + 0.014 * Math.sin(elapsedSec * 2.6 + ageMs * 0.001);
      const impactScale = 1 + impactIntensity * 0.06;
      const baseScale = cardHeight * (isPlayerFrame ? 1.18 : isDefense ? 0.98 : 1.04) * burstScale * impactScale * fadeScale;

      model.group.position.set(centerX, centerY, 40);
      if (isPlayerFrame) {
        // Đường kính cầu 3D là 1.34 nên nhân 0.85 và 0.92 để khiên ôm gọn khung người chơi
        const shieldScaleX = Math.max(cardRect.width * 0.85, cardHeight * 1.3) * burstScale * impactScale * fadeScale;
        const shieldScaleY = Math.max(cardHeight * 0.92, 64) * burstScale * impactScale * fadeScale;
        model.group.scale.set(shieldScaleX, shieldScaleY, shieldScaleY);
      } else {
        // Bầu dục ngoại tiếp ôm trọn cả 4 góc lá bài quái thú mà không lấn sang ô bên cạnh
        const cardWidth = Math.max(cardRect.width, 36);
        const cardVisualHeight = Math.max(cardRect.height, 44);
        const shieldScaleX = (cardWidth / 1.34) * 1.44 * burstScale * impactScale * fadeScale;
        const shieldScaleY = (cardVisualHeight / 1.34) * 1.36 * burstScale * impactScale * fadeScale;
        model.group.scale.set(shieldScaleX, shieldScaleY, Math.min(shieldScaleX, shieldScaleY));
      }

      model.badgeInfo = isPlayerFrame && (target?.count || 0) > 1 && !model.fadeOutStartedAt
        ? {
          x: cardRect.left + cardRect.width / 2 - boardRect.left,
          y: Math.max(16, cardRect.top - boardRect.top + 4),
          count: target.count
        }
        : null;

      const appearAlpha = isForming ? Math.min(1, formationProgress * 1.4) : 1;
      model.bubbleMaterial.uniforms.uOpacity.value = fadeAlpha * appearAlpha;
      model.bubbleMaterial.uniforms.uImpact.value = impactIntensity;
      model.bubbleMaterial.uniforms.uTime.value = elapsedSec;

      model.sparkles.forEach((sparkle) => {
        const theta = sparkle.angle + elapsedSec * sparkle.driftSpeed;
        const rx = Math.cos(theta) * sparkle.radial;
        const ry = Math.sin(theta) * sparkle.radial + Math.sin(elapsedSec * 1.4 + sparkle.bobPhase) * sparkle.bobAmp;
        sparkle.sprite.position.set(rx, ry, 0.72);

        const blinkWave = 0.5 + 0.5 * Math.sin(elapsedSec * sparkle.blinkFreq + sparkle.blinkPhase);
        const blink = blinkWave ** 1.6;
        const size = sparkle.baseSize * (0.48 + 0.78 * blink) * (1 + impactIntensity * 0.35);
        sparkle.sprite.scale.set(size, size, 1);
        sparkle.material.opacity = fadeAlpha * appearAlpha * (0.18 + 0.82 * blink);
      });

      return true;
    };

    const initialize = async () => {
      try {
        const importMap = document.querySelector('script[type="importmap"]');
        const threeUrl = JSON.parse(importMap?.textContent || '{}').imports?.three;
        if (!threeUrl) throw new Error('Three.js is missing from the duel page import map.');
        const THREE = await import(/* @vite-ignore */ threeUrl);
        if (disposed) return;

        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: 'low-power'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
        renderer.setClearColor(0x000000, 0);

        scene = new THREE.Scene();
        camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
        camera.position.z = 1000;

        sphereGeometry = new THREE.SphereGeometry(0.67, 48, 36);
        sparkleTexture = createSparkleTexture(THREE);

        resize();
        observer = new ResizeObserver(resize);
        observer.observe(board);

        const animate = (now) => {
          frame = window.requestAnimationFrame(animate);
          if (disposed) return;

          const combinedTargets = [
            ...(monstersRef.current || []).map((entry) => ({
              key: entry.instanceId,
              entry
            })),
            ...(playerFramesRef.current || []).map((entry) => ({
              key: `player-frame:${entry.side}`,
              entry: { ...entry, kind: 'player-frame' }
            }))
          ];
          const activeTargets = new Map(
            combinedTargets.map((item) => [item.key, item.entry])
          );

          activeTargets.forEach((target, targetKey) => {
            let model = models.get(targetKey);
            const cardElement = findCardElement(target);
            if (!model && cardElement) {
              model = createShieldModel(THREE, sphereGeometry, sparkleTexture, scene, now);
              model.target = target;
              model.formationStartedAt = now;
              model.lastCount = Number(target?.count || 0);
              models.set(targetKey, model);
            } else if (model) {
              const prevCount = Number(model.lastCount || 0);
              const nextCount = Number(target?.count || 0);
              if (nextCount > prevCount) {
                model.formationStartedAt = now;
              }
              model.lastCount = nextCount;
              model.target = target;
              model.fadeOutStartedAt = 0;
            }
          });

          const badgesToDraw = [];
          for (const [targetKey, model] of models.entries()) {
            const activeTarget = activeTargets.get(targetKey);
            if (!activeTarget && !model.fadeOutStartedAt) {
              model.fadeOutStartedAt = now;
            }
            const target = activeTarget || model.target;
            const cardElement = findCardElement(target);
            const keep = updateModel(model, now, cardElement, target);
            if (!keep) {
              scene.remove(model.group);
              model.materials.forEach((material) => material.dispose());
              models.delete(targetKey);
            } else if (model.badgeInfo) {
              badgesToDraw.push(model.badgeInfo);
            }
          }

          if (badgeCanvas) {
            const badgeCtx = badgeCanvas.getContext('2d');
            if (badgeCtx) {
              const dpr = Math.min(window.devicePixelRatio || 1, 2);
              const w = Math.max(board.clientWidth || 1, 1);
              const h = Math.max(board.clientHeight || 1, 1);
              badgeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
              badgeCtx.clearRect(0, 0, w, h);
              badgesToDraw.forEach((badge) => {
                drawShieldCountBadge(badgeCtx, badge.x, badge.y, badge.count);
              });
            }
          }

          if (!models.size && !combinedTargets.length) {
            if (!finishNotified) {
              finishNotified = true;
              onFinishedRef.current?.();
            }
          } else {
            finishNotified = false;
          }

          renderer.render(scene, camera);
        };
        frame = window.requestAnimationFrame(animate);
      } catch (error) {
        if (!disposed) {
          console.error('Unable to initialize the 3D Kuriboh shield:', error);
        }
      }
    };

    initialize();
    return () => {
      disposed = true;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      models.forEach((model) => {
        scene?.remove(model.group);
        model.materials.forEach((material) => material.dispose());
      });
      models.clear();
      sphereGeometry?.dispose();
      sparkleTexture?.dispose();
      renderer?.dispose();
    };
  }, [boardRef]);

  return (
    <div className="duel-kuriboh-shield-layer" style={layerStyle || undefined} aria-hidden="true">
      <canvas ref={canvasRef} />
      <canvas
        ref={badgeCanvasRef}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none'
        }}
      />
    </div>
  );
}
