export const DRAGGABLE_EFFECT_TARGET_MODES = new Set([
  'field-spell-trap',
  'field-opponent-spell-trap',
  'field-card',
  'field-card-any',
  'field-opponent-monster',
  'friendly-monster',
  'face-up-monster',
  'face-up-spell',
  'face-up-trap',
  'clone-dragon-field-monster'
]);

export const EQUIP_SPELL_CARD_IDS = new Set([
  's-horn-of-the-unicorn',
  's-magic-formula',
  's-butterfly-dagger-elma',
  's-mask-of-the-accursed',
  's-sword-of-deep-seated',
  's-nibelungs-ring'
]);

export function getEquipSpellTarget(game, sourceCard, who, kind, index) {
  if (
    !EQUIP_SPELL_CARD_IDS.has(sourceCard?.id)
    || !['me', 'opp'].includes(who)
    || kind !== 'mon'
  ) return null;
  const card = game?.field?.[who]?.mon?.[index];
  if (
    !card?.instance_id
    || card.faceDown
    || !['monster', 'fusion'].includes(
      String(card.category || card.type || '').toLowerCase()
    )
  ) return null;
  if (
    sourceCard.id === 's-nibelungs-ring'
    && (
      who !== 'opp'
      || (
        Array.isArray(game?.field?.opp?.st)
        && !game.field.opp.st.some((stCard) => !stCard)
      )
    )
  ) return null;
  if (sourceCard.id === 's-mask-of-the-accursed' && who !== 'opp') return null;
  if (
    sourceCard.id !== 's-nibelungs-ring'
    && sourceCard.id !== 's-mask-of-the-accursed'
    && who !== 'me'
  ) return null;
  if (
    sourceCard.id === 's-magic-formula'
    && !['m-dark-magician', 'm-dark-magician-girl'].includes(card.id)
  ) return null;

  return {
    card,
    instanceId: card.instance_id,
    zoneKey: `${who}-${kind}-${index}`
  };
}

export function getFieldEffectTarget(game, who, kind, index) {
  const pendingEffect = game?.pendingEffect;
  const targetMode = pendingEffect?.targetMode;
  if (
    game?.effectMode !== 'targeted-effect'
    || !DRAGGABLE_EFFECT_TARGET_MODES.has(targetMode)
    || !['me', 'opp'].includes(who)
    || !['mon', 'st'].includes(kind)
  ) return null;

  const card = game.field[who][kind][index];
  if (!card?.instance_id || (pendingEffect.targetSide && who !== pendingEffect.targetSide)) {
    return null;
  }

  const eligibleIds = game.pendingDecision?.eligible_target_instance_ids;
  if (Array.isArray(eligibleIds) && !eligibleIds.includes(card.instance_id)) return null;
  if (
    targetMode === 'clone-dragon-field-monster'
    && (!Array.isArray(eligibleIds) || !eligibleIds.includes(card.instance_id))
  ) return null;

  if (
    targetMode === 'field-opponent-spell-trap'
    && (
      kind !== 'st'
      || (
        who !== 'opp'
        && !(who === 'me' && card?.id === 's-nibelungs-ring' && !card.faceDown)
      )
    )
  ) {
    return null;
  }
  if (targetMode === 'field-opponent-monster' && (who !== 'opp' || kind !== 'mon')) {
    return null;
  }
  if (
    targetMode === 'field-opponent-monster'
    && ['s-change-of-heart', 's-brain-control'].includes(pendingEffect.card?.id)
    && !game.field.me.mon.some((monster) => !monster)
  ) return null;
  if (
    targetMode === 'field-opponent-monster'
    && pendingEffect.card?.id === 's-brain-control'
    && card.faceDown
  ) return null;
  if (
    card?.id === 's-nibelungs-ring'
    && !card.faceDown
    && who === 'opp'
    && ['spell-trap', 'face-up-spell', 'field-spell-trap', 'field-opponent-spell-trap'].includes(targetMode)
  ) {
    const activator = card.nibelungActivator;
    const isMine = activator === 'me'
      || (game?.viewerSide ? activator === game.viewerSide : activator === 'player');
    if (isMine) return null;
  }
  if (
    targetMode === 'field-opponent-spell-trap'
    && who === 'me'
    && card?.id === 's-nibelungs-ring'
    && !card.faceDown
  ) {
    const activator = card.nibelungActivator;
    const isEnemyRing = activator === 'opp'
      || (game?.viewerSide ? activator && activator !== game.viewerSide : activator === 'ai');
    if (!isEnemyRing) return null;
  }
  if (targetMode === 'field-spell-trap' && kind !== 'st') return null;
  if (
    ['field-card', 'field-card-any'].includes(targetMode)
    && !card.instance_id
  ) return null;
  if (targetMode === 'friendly-monster' && (who !== 'me' || kind !== 'mon')) {
    return null;
  }
  if (
    pendingEffect.card?.id === 'm-catapult-turtle'
    && card.instance_id === pendingEffect.sourceInstanceId
  ) {
    return null;
  }
  if (targetMode === 'face-up-monster' && (kind !== 'mon' || card.faceDown)) {
    return null;
  }
  if (
    targetMode === 'face-up-spell'
    && (
      kind !== 'st'
      || card.faceDown
      || String(card.category || card.type || '').toLowerCase() !== 'spell'
    )
  ) return null;
  if (
    targetMode === 'face-up-trap'
    && (
      kind !== 'st'
      || card.faceDown
      || String(card.category || card.type || '').toLowerCase() !== 'trap'
    )
  ) return null;
  if (
    targetMode === 'clone-dragon-field-monster'
    && (kind !== 'mon' || card.faceDown)
  ) return null;

  if (
    pendingEffect.card?.id === 's-multiply'
    && (card.id !== 'm-kuriboh' || card.faceDown)
  ) return null;

  const unionTargets = pendingEffect.card?.id === 'm-y-dragon-head'
    ? ['m-x-head-cannon']
    : pendingEffect.card?.id === 'm-z-metal-tank'
      ? ['m-x-head-cannon', 'm-y-dragon-head']
      : null;
  if (
    unionTargets
    && (
      who !== 'me'
      || kind !== 'mon'
      || !unionTargets.includes(card.id)
      || card.faceDown
    )
  ) return null;

  return {
    card,
    instanceId: card.instance_id,
    zoneKey: `${who}-${kind}-${index}`
  };
}

const EXODIA_PIECE_IDS = [
  'm-exodia-the-forbidden-one',
  'm-right-arm-of-the-forbidden-one',
  'm-left-arm-of-the-forbidden-one',
  'm-right-leg-of-the-forbidden-one',
  'm-left-leg-of-the-forbidden-one'
];

export function hasAllExodiaPieces(hand = []) {
  const handIds = new Set((hand || []).map((card) => card?.id).filter(Boolean));
  return EXODIA_PIECE_IDS.every((id) => handIds.has(id));
}

const CARD_TARGET_MODES = {
  's-change-of-heart': 'field-opponent-monster',
  's-brain-control': 'field-opponent-monster',
  'm-odd-eyes-advance-dragon': 'field-opponent-monster',
  's-soul-exchange': 'field-opponent-monster',
  'm-night-assailant': 'field-opponent-monster',
  't-trap-hole': 'field-opponent-monster',
  'm-blue-eyes-alternative-white-dragon': 'field-opponent-monster',
  's-magical-dimension': 'friendly-monster',
  's-multiply': 'friendly-monster',
  'm-catapult-turtle': 'friendly-monster',
  's-twin-twisters': 'field-opponent-spell-trap',
  's-dicephoon': 'field-spell-trap',
  't-heavy-storm-duster': 'field-spell-trap',
  's-soul-release': 'grave-any',
  'm-blizzard-dragon': 'opponent-monster',
  's-thousand-knives': 'opponent-monster',
  't-ring-of-destruction': 'opponent-monster',
  's-monster-reborn': 'grave-monster',
  't-call-of-the-haunted': 'grave-monster',
  's-return-of-the-dragon-lords': 'grave-dragon-level-7-8',
  's-a-wingbeat-of-giant-dragon': 'face-up-monster',
  's-diffusion-wave-motion': 'face-up-monster',
  's-shrink': 'face-up-monster',
  's-horn-of-the-unicorn': 'face-up-monster',
  's-magic-formula': 'face-up-monster',
  's-butterfly-dagger-elma': 'face-up-monster',
  's-mask-of-the-accursed': 'face-up-monster',
  's-sword-of-deep-seated': 'face-up-monster',
  's-nibelungs-ring': 'opponent-face-up-monster',
  's-mystical-space-typhoon': 'spell-trap',
  's-soul-taker': 'opponent-face-up-monster',
  't-spellbinding-circle': 'opponent-face-up-monster',
  't-shadow-spell': 'opponent-face-up-monster',
  't-nightmare-wheel': 'opponent-face-up-monster',
  's-remove-trap': 'face-up-trap',
  's-de-spell': 'face-up-spell',
  't-compulsory-evacuation-device': 'any-monster'
};

export function getTargetMode(card) {
  return CARD_TARGET_MODES[card?.id] || null;
}
