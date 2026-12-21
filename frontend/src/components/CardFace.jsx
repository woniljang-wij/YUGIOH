import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  drawCardAttributeOrb,
  drawCardFrame,
  drawCardSubtypeIcon,
  drawCardTypeOrnament
} from '../renderers/cardFrameRenderer.js';

const cardAttributes = {
  DARK: { key: 'DARK', label: '闇', className: 'dark' },
  LIGHT: { key: 'LIGHT', label: '光', className: 'light' },
  EARTH: { key: 'EARTH', label: '地', className: 'earth' },
  WATER: { key: 'WATER', label: '水', className: 'water' },
  FIRE: { key: 'FIRE', label: '炎', className: 'fire' },
  WIND: { key: 'WIND', label: '風', className: 'wind' },
  DIVINE: { key: 'DIVINE', label: '神', className: 'divine' }
};

const rarityAliases = {
  RARE: 'R',
  'SUPER RARE': 'SR',
  'ULTRA RARE': 'UR',
  'GOLD RARE': 'GR'
};

function normalizeRarity(rarity) {
  const value = String(rarity || '').trim().toUpperCase();
  return rarityAliases[value] || value;
}

function normalizeSubtype(subtype) {
  return String(subtype || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z]/g, '');
}

function getSubtypeIcon(card, category) {
  const subtype = normalizeSubtype(category === 'spell' ? card.spellType : card.trapType);
  if (subtype.includes('quickplay') || subtype.includes('tucthoi')) return 'quickplay';
  if (subtype.includes('continuous') || subtype.includes('lientuc')) return 'continuous';
  if (subtype.includes('equip') || subtype.includes('trangbi')) return 'equip';
  if (subtype.includes('field') || subtype.includes('moitruong')) return 'field';
  if (subtype.includes('ritual') || subtype.includes('nghile')) return 'ritual';
  if (subtype.includes('counter') || subtype.includes('phankich')) return 'counter';
  return null;
}

function resolveCardImageSource(image) {
  if (typeof image !== 'string' || !image) return image;
  return image.startsWith('assets/') ? `/${image}` : image;
}

let sharedMeasureContext = null;
function getMeasureContext() {
  if (!sharedMeasureContext && typeof document !== 'undefined') {
    sharedMeasureContext = document.createElement('canvas').getContext('2d');
  }
  return sharedMeasureContext;
}

function CardSubtypeIcon({ type }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const draw = () => drawCardSubtypeIcon(canvas, type);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize', draw);
    draw();
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', draw);
    };
  }, [type]);
  return (
    <canvas
      ref={canvasRef}
      className={`card-detail__subtype-icon card-detail__subtype-icon--${type} notranslate`}
      aria-hidden="true"
    />
  );
}

function useCardCanvas(renderer, category, monsterType) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const draw = () => renderer(canvas, category, monsterType);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize', draw);
    draw();
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', draw);
    };
  }, [renderer, category, monsterType]);
  return canvasRef;
}

function CardFrameCanvas({ category, monsterType, ornament = false }) {
  const renderer = ornament ? drawCardTypeOrnament : drawCardFrame;
  const canvasRef = useCardCanvas(renderer, category, monsterType);
  return <canvas ref={canvasRef} className={ornament ? 'card-detail__type-ornament' : 'card-detail__frame-canvas'} aria-hidden="true"></canvas>;
}

function CardAttributeOrbCanvas({ orbKey, className, label }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const draw = () => drawCardAttributeOrb(canvas, orbKey);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    if (observer) observer.observe(canvas);
    else window.addEventListener('resize', draw);
    draw();
    return () => {
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', draw);
    };
  }, [orbKey]);
  return (
    <canvas
      ref={canvasRef}
      className={`${className} notranslate`}
      role="img"
      aria-label={label}
      title={label}
    />
  );
}

export function CardFace({ card, className = '', elementRef, fallbackImage, showNewBadge = false, syncDecode = false, lazy = false }) {
  const category = String(card.category || card.type || '').toLowerCase();
  const isMonster = category === 'monster' || category === 'fusion';
  const hasSubtypeRail = category === 'spell' || category === 'trap';
  const subtypeIcon = hasSubtypeRail ? getSubtypeIcon(card, category) : null;
  const attribute = cardAttributes[String(card.attribute || card.attr || '').toUpperCase()];
  const monsterType = card.monsterType || '';
  const level = card.level ?? card.lv ?? 0;
  const linkRating = card.linkRating ?? card.link_rating ?? card.linkValue ?? card.link_value ?? card.link;
  const isLinkMonster = isMonster && (
    linkRating != null || String(level).toUpperCase().includes('LINK')
  );
  const atkValue = Number(card.atk);
  const baseAtkValue = Number(card.baseAtk);
  const defValue = Number(card.def);
  const baseDefValue = Number(card.baseDef);
  const atkIncreased = Number.isFinite(atkValue)
    && Number.isFinite(baseAtkValue)
    && atkValue > baseAtkValue;
  const atkDecreased = Number.isFinite(atkValue)
    && Number.isFinite(baseAtkValue)
    && atkValue < baseAtkValue;
  const defIncreased = Number.isFinite(defValue)
    && Number.isFinite(baseDefValue)
    && defValue > baseDefValue;
  const defDecreased = Number.isFinite(defValue)
    && Number.isFinite(baseDefValue)
    && defValue < baseDefValue;
  const levelCount = Number.parseInt(String(level), 10) || 0;
  const cardNameRef = useRef(null);
  const [fallbackApplied, setFallbackApplied] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const imageSource = card.image && !fallbackApplied
    ? resolveCardImageSource(card.image)
    : fallbackImage;

  useEffect(() => {
    setFallbackApplied(false);
    setImageFailed(false);
  }, [card.image, fallbackImage]);

  useLayoutEffect(() => {
    const name = cardNameRef.current;
    const header = name?.parentElement;
    if (!name || !header) return undefined;
    let disposed = false;
    const context = getMeasureContext();
    const minimumFontSize = () => {
      const cardElement = name.closest('.card-detail__card');
      const cardWidth = cardElement?.clientWidth || 0;
      if (cardWidth > 0 && cardWidth <= 95) {
        return Math.max(3.5, cardWidth * 0.048);
      }
      if (cardWidth > 0 && cardWidth <= 140) {
        return Math.max(4.5, cardWidth * 0.05);
      }
      return 6;
    };
    const fitName = () => {
      if (disposed) return;
      name.style.removeProperty('--card-name-fit-size');
      name.style.removeProperty('--card-name-fit-scale');
      const clientWidth = name.clientWidth;
      if (!clientWidth) return;
      const style = window.getComputedStyle(name);
      const baseFontSize = Number.parseFloat(style.fontSize);
      const padLeft = Number.parseFloat(style.paddingLeft) || 0;
      const padRight = Number.parseFloat(style.paddingRight) || 0;
      const availableWidth = Math.max(0, clientWidth - padLeft - padRight - 2);
      let textWidth = Math.max(0, name.scrollWidth - padLeft - padRight);
      if (context && Number.isFinite(baseFontSize)) {
        context.font = style.font;
        textWidth = Math.max(textWidth, context.measureText(name.textContent || '').width);
      }
      if (textWidth > availableWidth && availableWidth > 0 && Number.isFinite(baseFontSize)) {
        const idealSize = baseFontSize * availableWidth / textWidth;
        const fittedSize = Math.max(minimumFontSize(), idealSize);
        name.style.setProperty('--card-name-fit-size', `${fittedSize}px`);
        if (idealSize < fittedSize) {
          const fitScale = Math.max(0.55, idealSize / fittedSize);
          name.style.setProperty('--card-name-fit-scale', `${fitScale}`);
        }
      }
    };
    let lastWidth = 0;
    const scheduleFit = () => {
      if (disposed) return;
      const w = name.clientWidth;
      if (w && w === lastWidth) return;
      lastWidth = w;
      fitName();
    };
    scheduleFit();
    document.fonts?.ready?.then(() => {
      if (!disposed) {
        lastWidth = 0;
        scheduleFit();
      }
    });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleFit) : null;
    if (observer) {
      observer.observe(header);
      observer.observe(name);
    } else {
      window.addEventListener('resize', fitName);
    }
    return () => {
      disposed = true;
      observer?.disconnect();
      if (!observer) window.removeEventListener('resize', fitName);
    };
  }, [card.name, category]);

  const isToken = Boolean(
    card.is_token
    || card.id === 'token-kuriboh'
    || card.card_id === 'token-kuriboh'
    || monsterType === 'Token'
  );
  const resolvedMonsterType = isToken ? 'Token' : monsterType;
  const cardVariant = isToken
    ? 'token'
    : category === 'monster' && monsterType !== 'Thường'
      ? 'effect'
      : category;
  const cardType = category === 'spell'
    ? 'Bài Phép'
    : category === 'trap'
      ? 'Bài Bẫy'
      : isToken
        ? `[${card.race || 'Quỷ'} / Token]`
        : category === 'fusion'
          ? `[${card.race || ''} / Dung hợp / ${monsterType}]`
          : `[${card.race || ''} / ${monsterType}]`;
  const rarity = normalizeRarity(card.rarity);
  const rarityClass = {
    R: 'card-detail__rarity--r',
    SR: 'card-detail__rarity--sr',
    UR: 'card-detail__rarity--ur',
    GR: 'card-detail__rarity--gr'
  }[rarity] || '';

  return <div ref={elementRef} className={`card-detail__card${cardVariant ? ` card-detail__card--${cardVariant}` : ''}${attribute ? ' card-detail__card--has-attribute' : ' card-detail__card--no-attribute'}${className ? ` ${className}` : ''}`}>
    <CardFrameCanvas category={category} monsterType={resolvedMonsterType} />
    <header className="card-detail__card-header">
      <span ref={cardNameRef} className="card-detail__card-name" title={card.name}>{card.name}</span>
      {attribute && <CardAttributeOrbCanvas orbKey={attribute.key} className={`card-detail__attribute card-detail__attribute--${attribute.className}`} label={`Thuộc tính ${attribute.label}`} />}
      {hasSubtypeRail && <CardAttributeOrbCanvas orbKey={category === 'spell' ? 'SPELL' : 'TRAP'} className={`card-detail__type-badge card-detail__type-badge--${category}`} label={category === 'spell' ? 'Bài Phép' : 'Bài Bẫy'} />}
      {(isMonster || hasSubtypeRail || rarity) && <span className="card-detail__card-stars notranslate" translate="no" aria-label={isLinkMonster ? 'LINK Rating' : isMonster ? 'Cấp lá bài' : undefined}>
        {isMonster
          ? isLinkMonster
            ? <span className="card-detail__link-level notranslate" translate="no">{String(linkRating ?? level).replace(/^LINK[-\s]*/i, '') || 'LINK'}</span>
            : Array.from({ length: Math.min(12, levelCount) }, (_, index) => <span className="card-detail__star" key={index}>★</span>)
          : subtypeIcon && <CardSubtypeIcon type={subtypeIcon} />}
      </span>}
    </header>
    <div className="card-detail__card-art">
      {rarity && <span className={`card-detail__rarity${rarityClass ? ` ${rarityClass}` : ''} notranslate`} translate="no">{rarity}</span>}
      {imageSource && !imageFailed
        ? <img
            src={imageSource}
            alt={card.name}
            draggable={false}
            loading={lazy ? 'lazy' : undefined}
            decoding={syncDecode ? 'sync' : 'async'}
            fetchPriority={lazy ? undefined : 'high'}
            onError={() => {
              if (card.image && fallbackImage && !fallbackApplied) setFallbackApplied(true);
              else setImageFailed(true);
            }}
          />
        : <div className="card-detail__art-missing" aria-hidden="true">{isMonster ? '✦' : category === 'spell' ? '魔' : '罠'}<small>Ảnh bổ sung sau</small></div>}
      {card.monster_effects_negated && (
        <span
          className="card-detail__effect-negated notranslate"
          translate="no"
          aria-label="Hiệu ứng quái thú bị vô hiệu hóa"
          title="Hiệu ứng quái thú bị vô hiệu hóa"
        >
          VÔ HIỆU
        </span>
      )}
      {showNewBadge && <span className="card-detail__new-label notranslate" translate="no" aria-label="Thẻ mới">NEW</span>}
    </div>
    <div className="card-detail__card-type">
      {hasSubtypeRail && <CardFrameCanvas category={category} monsterType={monsterType} ornament />}
      {hasSubtypeRail ? <span className="card-detail__card-type-label">{cardType}</span> : cardType}
    </div>
    {isMonster && <div className="card-detail__stats notranslate" translate="no">
      <div className={atkIncreased ? 'card-detail__stat--increased' : atkDecreased ? 'card-detail__stat--decreased' : ''}><span>ATK</span><b>{card.atk ?? '?'}</b></div>
      <div className={defIncreased ? 'card-detail__stat--increased' : defDecreased ? 'card-detail__stat--decreased' : ''}><span>{isLinkMonster ? 'LINK' : 'DEF'}</span><b>{isLinkMonster ? linkRating ?? level : card.def ?? '?'}</b></div>
    </div>}
  </div>;
}