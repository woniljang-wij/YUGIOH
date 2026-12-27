import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from '../../components/CardFace.jsx';
import { getDuelCardArtwork, getRetriedDuelCardArtworkSource } from './duelCardArt.js';
import { STARTING_LP } from './duelRules.js';
import { playDuelCardMotion } from './duelMotion.js';
import { drawSpellCounterBadge } from '../../renderers/spellCounterRenderer.js';
import { formatLP } from './duelConstantsAndReducer.js';

function FieldZoneEmblem() {
  return (
    <span className="zone__field-emblem" aria-hidden="true">
      <svg viewBox="0 0 100 100" className="zone__field-emblem-svg">
        <polygon
          points="50,10 61,39 90,50 61,61 50,90 39,61 10,50 39,39"
          fill="none"
          stroke="rgba(182, 224, 255, 0.32)"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <polygon points="50,10 50,50 39,39" fill="rgba(196, 232, 255, 0.42)" />
        <polygon points="50,10 61,39 50,50" fill="rgba(116, 166, 206, 0.28)" />
        <polygon points="90,50 61,39 50,50" fill="rgba(196, 232, 255, 0.36)" />
        <polygon points="90,50 50,50 61,61" fill="rgba(96, 144, 184, 0.24)" />
        <polygon points="50,90 39,61 50,50" fill="rgba(176, 218, 248, 0.32)" />
        <polygon points="50,90 50,50 61,61" fill="rgba(96, 144, 184, 0.24)" />
        <polygon points="10,50 50,50 39,39" fill="rgba(196, 232, 255, 0.38)" />
        <polygon points="10,50 39,61 50,50" fill="rgba(116, 166, 206, 0.26)" />
      </svg>
    </span>
  );
}

function TurnBannerFrame() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    function draw() {
      const rect = canvas.parentElement?.getBoundingClientRect();
      const width = Math.round(rect?.width || 0);
      const height = Math.round(rect?.height || 0);
      if (!width || !height) return;

      const dpr = window.devicePixelRatio || 1;
      const pw = Math.max(1, Math.round(width * dpr));
      const pv = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== pw) canvas.width = pw;
      if (canvas.height !== pv) canvas.height = pv;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cut = Math.min(11, Math.floor(height * 0.28));
      const pad = 1.5;
      const w = width - pad * 2;
      const h = height - pad * 2;

      const traceFrame = () => {
        ctx.beginPath();
        ctx.moveTo(pad + cut, pad);
        ctx.lineTo(pad + w - cut, pad);
        ctx.lineTo(pad + w, pad + cut);
        ctx.lineTo(pad + w, pad + h - cut);
        ctx.lineTo(pad + w - cut, pad + h);
        ctx.lineTo(pad + cut, pad + h);
        ctx.lineTo(pad, pad + h - cut);
        ctx.lineTo(pad, pad + cut);
        ctx.closePath();
      };

      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, 'rgba(9, 32, 68, 0.94)');
      bgGrad.addColorStop(0.5, 'rgba(5, 19, 44, 0.92)');
      bgGrad.addColorStop(1, 'rgba(7, 26, 56, 0.95)');
      traceFrame();
      ctx.fillStyle = bgGrad;
      ctx.fill();

      ctx.save();
      ctx.shadowColor = 'rgba(72, 202, 255, 0.55)';
      ctx.shadowBlur = 10;
      ctx.strokeStyle = 'rgba(116, 214, 255, 0.78)';
      ctx.lineWidth = 1.4;
      traceFrame();
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = 'rgba(170, 232, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad + cut + 8, pad + 3.5);
      ctx.lineTo(pad + w - cut - 8, pad + 3.5);
      ctx.moveTo(pad + cut + 8, pad + h - 3.5);
      ctx.lineTo(pad + w - cut - 8, pad + h - 3.5);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 230, 255, 0.92)';
      ctx.lineWidth = 2;
      const tick = 8;
      ctx.beginPath();
      ctx.moveTo(pad + cut, pad + 1);
      ctx.lineTo(pad + cut + tick, pad + 1);
      ctx.moveTo(pad + w - cut - tick, pad + 1);
      ctx.lineTo(pad + w - cut, pad + 1);
      ctx.moveTo(pad + cut, pad + h - 1);
      ctx.lineTo(pad + cut + tick, pad + h - 1);
      ctx.moveTo(pad + w - cut - tick, pad + h - 1);
      ctx.lineTo(pad + w - cut, pad + h - 1);
      ctx.stroke();
    }

    draw();
    const observer = typeof ResizeObserver === 'function'
      ? new ResizeObserver(draw)
      : null;
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }
    window.addEventListener('resize', draw);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', draw);
    };
  }, []);

  return <canvas ref={canvasRef} className="turnflag__canvas" aria-hidden="true" />;
}

function CardBack() {
  const canvasRef = useRef(null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    function draw() {
      const size = window.getComputedStyle(canvas);
      const width = parseFloat(size.width);
      const height = parseFloat(size.height);
      if (!width || !height) return;

      const pixelRatio = Math.min(Math.max(window.devicePixelRatio || 1, width < 180 ? 2.5 : 1.5), 3);
      const pixelWidth = Math.max(1, Math.round(width * pixelRatio));
      const pixelHeight = Math.max(1, Math.round(height * pixelRatio));
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;

      const context = canvas.getContext('2d');
      if (!context) return;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, pixelWidth, pixelHeight);

      const fillsDefenseCard = canvas.parentElement?.classList.contains('card--back')
        && canvas.parentElement.classList.contains('card--defense');
      const fillsBackrowCard = canvas.parentElement?.classList.contains('card--back')
        && canvas.parentElement.parentElement?.classList.contains('zone--st');
      const fillsHandCard = canvas.parentElement?.classList.contains('card--back')
        && Boolean(canvas.parentElement.closest('.hand__list'));
      const fillsRailCard = canvas.parentElement?.classList.contains('slot__card--back');
      if (fillsDefenseCard || fillsBackrowCard || fillsHandCard || fillsRailCard) {
        context.setTransform(pixelWidth / 265, 0, 0, pixelHeight / 357, 0, 0);
      } else {
        const scale = Math.min(pixelWidth / 265, pixelHeight / 357);
        const offsetX = (pixelWidth - 265 * scale) / 2;
        const offsetY = (pixelHeight - 357 * scale) / 2;
        context.setTransform(scale, 0, 0, scale, offsetX, offsetY);
      }
      context.fillStyle = '#d6ae7a';
      context.fillRect(0, 0, 265, 357);
      context.strokeStyle = '#21120d';
      context.lineWidth = 1.5;
      context.strokeRect(0.75, 0.75, 263.5, 355.5);
      context.fillStyle = '#28150f';
      context.fillRect(9.5, 8.5, 246, 340);
      context.save();
      context.beginPath();
      context.rect(12, 11, 241, 335);
      context.clip();
      context.fillStyle = '#764131';
      context.fillRect(12, 11, 241, 335);
      context.restore();
      context.beginPath();
      context.ellipse(132.5, 178.5, 50, 88, 0, 0, Math.PI * 2);
      context.fillStyle = '#4b4c46';
      context.fill();
      context.beginPath();
      context.ellipse(132.5, 178.5, 50, 88, 0, 0, Math.PI * 2);
      context.strokeStyle = '#100c09';
      context.lineWidth = 2.5;
      context.stroke();
    }

    draw();
    window.addEventListener('resize', draw);
    return () => window.removeEventListener('resize', draw);
  }, []);
  return <canvas ref={canvasRef} className="card__back-canvas" aria-hidden="true"></canvas>;
}

function BattlefieldMonster({
  card,
  onArtClick,
  onPositionAction,
  canChangePosition,
  canDragAttack,
  actionLabel,
  actionGlyph,
  hidden = false,
  animation,
  selected
}) {
  const cardRef = useRef(null);
  const spellCounterCanvasRef = useRef(null);
  const prevSpellCounterRef = useRef(Number(card?.spellCounters || 0));
  const [fallbackApplied, setFallbackApplied] = useState(!card.image);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageRetryCount, setImageRetryCount] = useState(0);
  const fallbackImage = getDuelCardArtwork(card).fallback;
  const imagePath = card.image && !fallbackApplied ? card.image : fallbackImage;
  const resolvedImageSource = imagePath?.startsWith('assets/') ? `/${imagePath}` : imagePath;
  const imageSource = card.image && !fallbackApplied
    ? getRetriedDuelCardArtworkSource(resolvedImageSource, imageRetryCount)
    : resolvedImageSource;
  const position = card.position === 'defense' ? 'defense' : 'attack';
  const level = Number.parseInt(String(card.level ?? card.lv ?? ''), 10) || 0;
  const linkRating = card.linkRating ?? card.link_rating ?? card.linkValue ?? card.link_value ?? card.link;
  const attackIncreased = Number.isFinite(Number(card.atk))
    && Number.isFinite(Number(card.baseAtk))
    && Number(card.atk) > Number(card.baseAtk);
  const attackDecreased = Number.isFinite(Number(card.atk))
    && Number.isFinite(Number(card.baseAtk))
    && Number(card.atk) < Number(card.baseAtk);
  const defenseIncreased = Number.isFinite(Number(card.def))
    && Number.isFinite(Number(card.baseDef))
    && Number(card.def) > Number(card.baseDef);
  const defenseDecreased = Number.isFinite(Number(card.def))
    && Number.isFinite(Number(card.baseDef))
    && Number(card.def) < Number(card.baseDef);

  useEffect(() => {
    setFallbackApplied(!card.image);
    setImageFailed(false);
    setImageRetryCount(0);
  }, [card.image, fallbackImage]);

  useLayoutEffect(() => {
    if (animation && cardRef.current) {
      playDuelCardMotion(cardRef.current, animation, {
        delay: card?._motionDelay
      });
    }
  }, [animation, card?._motion, card?._motionDelay]);

  const spellCounterCount = Math.max(0, Number(card?.spellCounters || 0));
  useEffect(() => {
    const canvas = spellCounterCanvasRef.current;
    if (!canvas || spellCounterCount <= 0) {
      prevSpellCounterRef.current = spellCounterCount;
      return undefined;
    }
    const prev = prevSpellCounterRef.current;
    prevSpellCounterRef.current = spellCounterCount;
    if (spellCounterCount > prev) {
      let frameId = 0;
      const startTime = performance.now();
      const pulseDurationMs = 460;
      const tick = (now) => {
        const t = Math.min(1, (now - startTime) / pulseDurationMs);
        drawSpellCounterBadge(canvas, spellCounterCount, t);
        if (t < 1) frameId = window.requestAnimationFrame(tick);
      };
      frameId = window.requestAnimationFrame(tick);
      return () => window.cancelAnimationFrame(frameId);
    }
    drawSpellCounterBadge(canvas, spellCounterCount, 1);
    return undefined;
  }, [spellCounterCount]);

  const formatStat = (value) => {
    const numericValue = Number(value);
    return Number.isFinite(numericValue) ? numericValue.toLocaleString('vi-VN') : value ?? '?';
  };

  return (
    <div
      ref={cardRef}
      className="duel-field-monster-motion"
      style={hidden ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
    >
      <div className={`duel-field-monster duel-field-monster--${position}${selected ? ' is-selected' : ''}${canDragAttack ? ' is-attack-draggable' : ''}`} data-position={position}>
        <div className="duel-field-monster__frame" aria-hidden="true"></div>
        <button
          type="button"
          className="duel-field-monster__art"
          onClick={onArtClick}
          aria-label={`Xem thông tin lá bài ${card.name}`}
        >
          {imageSource && !imageFailed
            ? <img
              src={imageSource}
              alt=""
              draggable={false}
              onError={() => {
                if (card.image && imageRetryCount === 0) setImageRetryCount(1);
                else if (card.image && !fallbackApplied) setFallbackApplied(true);
                else setImageFailed(true);
              }}
            />
            : <span className="duel-field-monster__art-missing" aria-hidden="true">✦</span>}
        </button>
        <div className="duel-field-monster__rank" aria-label={linkRating != null ? `LINK ${linkRating}` : `${level} sao`}>
          {linkRating != null
            ? <><span>LINK</span><b>{linkRating}</b></>
            : <><span aria-hidden="true">★</span><b>{level}</b></>}
        </div>
        <div className="duel-field-monster__stats" aria-label={`ATK ${formatStat(card.atk)}, DEF ${formatStat(card.def)}`}>
          <span className={`${position === 'attack' ? 'is-active' : 'is-dim'}${attackIncreased ? ' is-boosted' : attackDecreased ? ' is-reduced' : ''}`}>
            <b>ATK</b><AnimatedStatValue value={card.atk} />
          </span>
          <span className={`${position === 'defense' ? 'is-active' : 'is-dim'}${defenseIncreased ? ' is-boosted' : defenseDecreased ? ' is-reduced' : ''}`}>
            <b>DEF</b><AnimatedStatValue value={card.def} />
          </span>
        </div>
        {canChangePosition && (
          <button
            type="button"
            className="duel-field-monster__position"
            onClick={onPositionAction}
            aria-label={`${actionLabel} ${card.name}`}
            title={actionLabel}
          >
            {actionGlyph}
          </button>
        )}
        {spellCounterCount > 0 && (
          <canvas
            ref={spellCounterCanvasRef}
            className="duel-spell-counter-badge-canvas"
            aria-label={`${spellCounterCount} Bộ đếm Phép`}
            style={{
              position: 'absolute',
              top: '-15px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '36px',
              height: '36px',
              pointerEvents: 'none',
              zIndex: 25
            }}
          />
        )}
      </div>
    </div>
  );
}

function DuelCard({
  card,
  size,
  faceDown = false,
  selected = false,
  hidden = false,
  handIndex,
  onClick,
  onDoubleClick,
  onPointerDown,
  effectDragSource = false,
  compactEquipFrame = false,
  showUnionDetachButton = false,
  unionDetachDisabled = false,
  onUnionDetachClick,
  animation
}) {
  const cardRef = useRef(null);
  const resolvedCardType = String(card?.type || card?.category || '').toLowerCase();
  const classNames = [
    'card',
    !faceDown && !card?.faceDown ? 'card--shared-face' : '',
    size === 'sm' ? 'card--sm' : '',
    size === 'xs' ? 'card--xs' : '',
    resolvedCardType === 'spell' ? 'card--spell' : '',
    resolvedCardType === 'trap' ? 'card--trap' : '',
    faceDown || card?.faceDown ? 'card--back' : '',
    card?.position === 'defense' ? 'card--defense' : '',
    selected ? 'card--sel' : '',
    effectDragSource ? 'is-effect-source' : ''
  ].filter(Boolean).join(' ');
  const category = card && (card.category || card.type);
  const monsterType = card && (card.monsterType || 'Thường');

  useLayoutEffect(() => {
    if (animation && cardRef.current) {
      playDuelCardMotion(cardRef.current, animation, {
        delay: card?._motionDelay
      });
    }
  }, [animation, card?._motion, card?._motionDelay]);

  if (faceDown || card?.faceDown) {
    return (
      <div
        ref={cardRef}
        className={classNames}
        data-card-instance-id={card?.instance_id || undefined}
        style={hidden ? { visibility: 'hidden', pointerEvents: 'none' } : undefined}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onPointerDown={onPointerDown}
      >
        <CardBack />
        <div className="card__frame"></div>
      </div>
    );
  }

  if (compactEquipFrame) {
    const normalizedType = String(monsterType || '').toLowerCase();
    const frameBorderColor = normalizedType.includes('dung hợp') || category === 'fusion'
      ? '#9b6ad6'
      : normalizedType.includes('token')
        ? '#cfd5dc'
        : normalizedType.includes('thường')
          ? '#d6b46c'
          : '#c86f34';
    const frameBgColor = normalizedType.includes('dung hợp') || category === 'fusion'
      ? 'linear-gradient(155deg, rgba(114,70,176,0.92), rgba(52,26,88,0.96))'
      : normalizedType.includes('token')
        ? 'linear-gradient(155deg, rgba(206,214,222,0.92), rgba(112,120,130,0.96))'
        : normalizedType.includes('thường')
          ? 'linear-gradient(155deg, rgba(205,168,94,0.92), rgba(112,84,34,0.96))'
          : 'linear-gradient(155deg, rgba(204,114,54,0.92), rgba(102,48,18,0.96))';
    const artwork = getDuelCardArtwork(card);
    return (
      <div
        ref={cardRef}
        className={classNames}
        data-hand={handIndex}
        data-id={card?.id}
        data-card-instance-id={card?.instance_id || undefined}
        data-card-category={category}
        data-card-monster-type={monsterType}
        data-attribute={card?.attribute || card?.attr}
        data-level={card?.level ?? card?.lv}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          maxWidth: 'none',
          maxHeight: 'none',
          padding: '6%',
          borderRadius: 5,
          border: `2px solid ${frameBorderColor}`,
          background: frameBgColor,
          boxShadow: '0 4px 12px rgba(0,0,0,0.62), inset 0 0 0 1px rgba(255,244,218,0.28)',
          boxSizing: 'border-box',
          overflow: 'visible',
          ...(hidden ? { opacity: 0, visibility: 'hidden', pointerEvents: 'none' } : {})
        }}
        onClick={onClick}
        onDoubleClick={onDoubleClick}
        onPointerDown={onPointerDown}
      >
        <img
          src={artwork.src || artwork.fallback}
          alt={card?.name || ''}
          draggable={false}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            borderRadius: 3,
            border: '1px solid rgba(15,10,8,0.72)'
          }}
        />
        {showUnionDetachButton && (
          <button
            type="button"
            className="duel-field-monster__position"
            disabled={unionDetachDisabled}
            style={{
              top: '-10px',
              left: '50%',
              right: 'auto',
              bottom: 'auto',
              transform: 'translateX(-50%)',
              zIndex: 5,
              ...(unionDetachDisabled ? {
                opacity: 0.38,
                filter: 'grayscale(1)',
                cursor: 'not-allowed'
              } : {})
            }}
            onClick={(event) => {
              event.stopPropagation();
              if (!unionDetachDisabled) onUnionDetachClick?.(event);
            }}
            onPointerDown={(event) => event.stopPropagation()}
            aria-label={unionDetachDisabled ? `Chưa thể tháo trang bị ${card?.name || ''}` : `Tháo trang bị ${card?.name || ''}`}
            title={unionDetachDisabled ? 'Chưa thể tháo trang bị trong lúc này' : `Tháo trang bị ${card?.name || ''}`}
          >
            ✦
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      ref={cardRef}
      className={classNames}
      data-hand={handIndex}
      data-id={card?.id}
      data-card-instance-id={card?.instance_id || undefined}
      data-card-category={category}
      data-card-monster-type={monsterType}
      data-attribute={card?.attribute || card?.attr}
      data-level={card?.level ?? card?.lv}
      style={{
        ...(size ? {} : { '--cw': 'clamp(27px,3.8vw,34px)' }),
        ...(hidden ? { opacity: 0, visibility: 'hidden', pointerEvents: 'none' } : {})
      }}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onPointerDown={onPointerDown}
    >
      <CardFace
        card={card.monsterType ? card : { ...card, monsterType }}
        className="duel-card-face"
        fallbackImage={getDuelCardArtwork(card).fallback}
      />
    </div>
  );
}

function AnimatedStatValue({ value }) {
  const numericTarget = Number(value);
  const targetValue = Number.isFinite(numericTarget) ? numericTarget : 0;
  const [displayValue, setDisplayValue] = useState(targetValue);
  const [counting, setCounting] = useState(false);
  const displayedValueRef = useRef(targetValue);

  useEffect(() => {
    const startValue = displayedValueRef.current;
    if (startValue === targetValue) {
      setCounting(false);
      return undefined;
    }

    const reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      displayedValueRef.current = targetValue;
      setDisplayValue(targetValue);
      setCounting(false);
      return undefined;
    }

    setCounting(true);
    const startTime = performance.now();
    let frameId = 0;
    const update = (now) => {
      const progress = Math.min(1, (now - startTime) / 650);
      const eased = 1 - ((1 - progress) ** 3);
      const nextValue = Math.round(
        startValue + (targetValue - startValue) * eased
      );
      displayedValueRef.current = nextValue;
      setDisplayValue(nextValue);
      if (progress < 1) {
        frameId = window.requestAnimationFrame(update);
      } else {
        setCounting(false);
      }
    };
    frameId = window.requestAnimationFrame(update);
    return () => window.cancelAnimationFrame(frameId);
  }, [targetValue]);

  return (
    <strong className={counting ? 'is-counting' : ''}>
      {Number.isFinite(numericTarget)
        ? displayValue.toLocaleString('vi-VN')
        : value ?? '?'}
    </strong>
  );
}

function AnimatedLifePoints({ value, side, instant = false }) {
  const targetValue = Number.isFinite(value) ? value : 0;
  const [displayValue, setDisplayValue] = useState(targetValue);
  const [change, setChange] = useState(null);
  const previousValueRef = useRef(targetValue);
  const displayedValueRef = useRef(targetValue);

  useEffect(() => {
    const previousValue = previousValueRef.current;
    previousValueRef.current = targetValue;
    const difference = targetValue - previousValue;
    if (!difference) return undefined;

    if (instant) {
      displayedValueRef.current = targetValue;
      setDisplayValue(targetValue);
      setChange(null);
      return undefined;
    }

    setChange({
      direction: difference < 0 ? 'is-damage' : 'is-heal',
      amount: Math.abs(difference)
    });

    let frameId = 0;
    const timeoutId = window.setTimeout(() => setChange(null), 900);
    const startValue = displayedValueRef.current;
    const startTime = performance.now();
    const reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) {
      displayedValueRef.current = targetValue;
      setDisplayValue(targetValue);
    } else {
      const animate = (now) => {
        const progress = Math.min(1, (now - startTime) / 650);
        const eased = 1 - ((1 - progress) ** 3);
        const nextValue = Math.round(
          startValue + (targetValue - startValue) * eased
        );
        displayedValueRef.current = nextValue;
        setDisplayValue(nextValue);
        if (progress < 1) frameId = window.requestAnimationFrame(animate);
      };
      frameId = window.requestAnimationFrame(animate);
    }

    return () => {
      if (frameId) window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
    };
  }, [targetValue, instant]);

  return (
    <span
      className={`pinfo__lp ${targetValue === STARTING_LP ? 'is-full' : targetValue < STARTING_LP ? 'is-below' : 'is-over'}${change ? ` ${change.direction}` : ''}`}
      data-js={`lp-${side}`}
      aria-label={`${formatLP(targetValue)} LP`}
    >
      <span aria-hidden="true">{formatLP(displayValue)}</span>
      <span className="pinfo__sr-only" aria-live="polite" aria-atomic="true">
        {formatLP(targetValue)} LP
      </span>
      {change && (
        <span className="pinfo__change" aria-hidden="true">
          {change.direction === 'is-damage' ? '-' : '+'}{formatLP(change.amount)}
        </span>
      )}
    </span>
  );
}

function AnimatedDeckCount({ value, hand, matchId }) {
  const hasValue = Number.isFinite(value);
  const targetValue = hasValue ? value : 0;
  const drawnCards = (Array.isArray(hand) ? hand : []).filter(
    (card) => typeof card?._motion === 'string' && card._motion.endsWith('-draw')
  );
  const drawnSignature = drawnCards.map((card) => card._motion).join('|');
  const [displayValue, setDisplayValue] = useState(() =>
    hasValue ? (drawnCards.length > 0 ? targetValue + drawnCards.length : targetValue) : null
  );
  const scheduledMotionsRef = useRef(new Set());
  const activeTimersRef = useRef(new Set());
  const lastMatchIdRef = useRef(matchId);
  const targetValueRef = useRef(targetValue);
  targetValueRef.current = targetValue;

  const clearActiveTimers = () => {
    activeTimersRef.current.forEach((timerId) => window.clearTimeout(timerId));
    activeTimersRef.current.clear();
  };

  useEffect(() => () => clearActiveTimers(), []);

  useEffect(() => {
    if (lastMatchIdRef.current !== matchId) {
      lastMatchIdRef.current = matchId;
      scheduledMotionsRef.current = new Set();
      clearActiveTimers();
    }

    if (!hasValue) {
      clearActiveTimers();
      setDisplayValue(null);
      return;
    }

    const activeDrawn = (Array.isArray(hand) ? hand : []).filter(
      (card) => typeof card?._motion === 'string' && card._motion.endsWith('-draw')
    );
    const pendingDrawn = activeDrawn.filter(
      (card) => !scheduledMotionsRef.current.has(card._motion)
    );

    if (!pendingDrawn.length) {
      if (activeTimersRef.current.size === 0) {
        setDisplayValue(targetValue);
      }
      return;
    }

    const sortedDrawn = [...pendingDrawn].sort(
      (a, b) => (Number(a._motionDelay) || 0) - (Number(b._motionDelay) || 0)
    );
    sortedDrawn.forEach((card) => scheduledMotionsRef.current.add(card._motion));
    clearActiveTimers();
    const startCount = targetValue + sortedDrawn.length;
    setDisplayValue(startCount);

    sortedDrawn.forEach((card, index) => {
      const delay = Math.max(0, Number(card._motionDelay) || 0) + 180;
      const timerId = window.setTimeout(() => {
        activeTimersRef.current.delete(timerId);
        const nextCount = startCount - (index + 1);
        setDisplayValue(
          activeTimersRef.current.size === 0
            ? targetValueRef.current
            : Math.max(targetValueRef.current, nextCount)
        );
      }, delay);
      activeTimersRef.current.add(timerId);
    });
  }, [hasValue, targetValue, matchId, drawnSignature]);

  return <b>{displayValue === null ? '' : displayValue}</b>;
}

function EffectPromptSpeechBubble({
  wrapRef,
  sourceInstanceId,
  viewportSize,
  role = 'status',
  ariaLive,
  forceTop = false,
  fading = false,
  children
}) {
  const bubbleRef = useRef(null);
  const [anchorStyle, setAnchorStyle] = useState(null);

  useLayoutEffect(() => {
    const updatePosition = () => {
      const root = wrapRef?.current;
      const sourceEl = sourceInstanceId && root
        ? Array.from(root.querySelectorAll('[data-card-instance-id]')).find(
          (el) => el.dataset.cardInstanceId === sourceInstanceId
        )
        : null;
      if (!sourceEl) {
        setAnchorStyle(null);
        return;
      }
      const rect = sourceEl.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        setAnchorStyle(null);
        return;
      }
      const bubbleEl = bubbleRef.current;
      const bubbleWidth = bubbleEl?.offsetWidth || 280;
      const bubbleHeight = bubbleEl?.offsetHeight || 72;
      const margin = 14;
      const cardCenterX = rect.left + (rect.width / 2);
      const minCenterX = margin + (bubbleWidth / 2);
      const maxCenterX = Math.max(minCenterX, window.innerWidth - margin - (bubbleWidth / 2));
      const clampedCenterX = Math.min(maxCenterX, Math.max(minCenterX, cardCenterX));
      const flipped = forceTop ? false : rect.top < (bubbleHeight + 26);
      const tailOffsetPx = cardCenterX - clampedCenterX;
      setAnchorStyle({
        left: clampedCenterX,
        top: flipped ? rect.bottom + 12 : undefined,
        bottom: flipped ? undefined : Math.max(8, (window.innerHeight - rect.top) + 12),
        flipped,
        tailOffsetPx
      });
    };

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updatePosition);
    };
  }, [wrapRef, sourceInstanceId, forceTop, viewportSize?.width, viewportSize?.height, children]);

  const bubbleNode = (
    <span
      ref={bubbleRef}
      className={`hud__effect-prompt duel-comic-speech${anchorStyle?.flipped ? ' is-flipped' : ''}${anchorStyle ? ' is-anchored' : ' is-fallback'}${fading ? ' is-fading' : ''}`}
      role={role}
      aria-live={ariaLive}
      style={anchorStyle
        ? {
            left: `${anchorStyle.left}px`,
            ...(anchorStyle.top !== undefined ? { top: `${anchorStyle.top}px` } : {}),
            ...(anchorStyle.bottom !== undefined ? { bottom: `${anchorStyle.bottom}px` } : {}),
            '--comic-tail-offset': `${Math.max(-100, Math.min(100, anchorStyle.tailOffsetPx))}px`
          }
        : undefined}
    >
      <span className="duel-comic-speech__bubble">
        {children}
      </span>
      {anchorStyle && (
        <svg
          className="duel-comic-speech__tail"
          width="24"
          height="16"
          viewBox="0 0 24 16"
          aria-hidden="true"
        >
          <path d="M2,0 Q9,6 11,15 Q15,7 22,0 Z" fill="#ffffff" />
          <path
            d="M2,0 Q9,6 11,15 Q15,7 22,0"
            fill="none"
            stroke="#0f172a"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </span>
  );

  return typeof document !== 'undefined' && document.body
    ? createPortal(bubbleNode, document.body)
    : bubbleNode;
}

export {
  FieldZoneEmblem,
  TurnBannerFrame,
  CardBack,
  BattlefieldMonster,
  DuelCard,
  AnimatedStatValue,
  AnimatedLifePoints,
  AnimatedDeckCount,
  EffectPromptSpeechBubble
};
