import { DUEL_PHASES } from './duelRules.js';
import { getMaskedSearch } from '../../utils/doubleTapFullscreen.js';

const MST_PROMPT_ELIGIBLE_SUBTYPES = new Set([
  'liên tục',
  'môi trường',
  'trang bị'
]);
const MST_PROMPT_ELIGIBLE_CARD_IDS = new Set([
  's-soul-absorption',
  's-counterbalance-card',
  's-multiply',
  's-horn-of-the-unicorn',
  's-magic-formula',
  's-butterfly-dagger-elma',
  's-mask-of-the-accursed',
  's-sword-of-deep-seated',
  's-the-seal-of-orichalcos',
  't-seven-tools-of-the-bandit',
  't-call-of-the-haunted',
  't-robbin-goblin',
  't-shadow-spell',
  't-ordeal-of-a-traveler',
  't-dragon-capture-jar',
  't-solemn-wishes',
  't-nightmare-wheel',
  't-gravity-bind'
]);

function shouldPromptMstOnOpponentActivation(card, fallbackCardId = '') {
  const subType = String(card?.spellType || card?.trapType || '').trim().toLowerCase();
  if (subType) return MST_PROMPT_ELIGIBLE_SUBTYPES.has(subType);
  const cardId = card?.id || card?.card_id || fallbackCardId;
  return MST_PROMPT_ELIGIBLE_CARD_IDS.has(cardId);
}

const PHASES = [
  { id: DUEL_PHASES[0], label: 'RÚT BÀI' },
  { id: DUEL_PHASES[1], label: 'CHỜ' },
  { id: DUEL_PHASES[2], label: 'CHÍNH 1' },
  { id: DUEL_PHASES[3], label: 'CHIẾN ĐẤU' },
  { id: DUEL_PHASES[4], label: 'CHÍNH 2' },
  { id: DUEL_PHASES[5], label: 'KẾT THÚC' }
];
const HAND_TARGET_DRAG_SPELL_IDS = new Set([
  's-brain-control',
  's-change-of-heart',
  's-diffusion-wave-motion',
  's-shrink',
  's-multiply',
  's-de-spell',
  's-remove-trap'
]);

const DUEL_AI_AVATAR = '/assets/images/hero/npc.webp';

const DUEL_CHARACTER_AVATARS = {
  'kaiba-seto': '/assets/images/hero/kaiba-seto.webp',
  'muto-yugi': '/assets/images/hero/muto-yugi.webp',
  'jonouchi-katsuya': '/assets/images/hero/jonouchi-katsuya.webp',
  npc: DUEL_AI_AVATAR
};

function appendLog(game, message, kind = 'sys') {
  if (game.log?.some((entry, index) => index < 8 && entry.message === message && entry.kind === (kind === 'me' || kind === 'opp' ? kind : 'sys'))) {
    return game;
  }
  game.log = [
    { id: game.logId++, message, kind: kind === 'me' || kind === 'opp' ? kind : 'sys' },
    ...game.log
  ].slice(0, 60);
}

function isMainPhase(phaseIndex) {
  return phaseIndex === 2 || phaseIndex === 4;
}

function isDragonCard(card) {
  const race = String(card?.race || card?.monsterType || '').toLowerCase();
  return race.includes('rồng') || race.includes('dragon');
}

const VALKYRION_ID = 'm-valkyrion-the-magna-warrior';
const HORAKHTY_ID = 'm-the-creator-god-of-light-horakhty';
const GOD_MONSTER_IDS = new Set([
  'm-slifer-the-sky-dragon',
  'm-obelisk-the-tormentor',
  'm-the-winged-dragon-of-ra',
  HORAKHTY_ID
]);
const NON_NORMAL_SUMMON_MONSTER_IDS = new Set([
  VALKYRION_ID,
  'm-blue-eyes-alternative-white-dragon',
  'm-chaos-dragon-levianeer'
]);
const CHAOS_SUMMON_MONSTER_IDS = new Set([
  'm-black-luster-soldier-envoy-of-the-beginning',
  'm-chaos-emperor-dragon-envoy-of-the-end'
]);
const FLIP_ACTIVATION_MONSTER_IDS = new Set([
  'm-morphing-jar',
  'm-ryko-lightsworn-hunter',
  'm-man-eater-bug',
  'm-marshmallon'
]);
const VALKYRION_MATERIAL_IDS = [
  'm-alpha-the-magnet-warrior',
  'm-beta-the-magnet-warrior',
  'm-gamma-the-magnet-warrior'
];

function getValkyrionMaterialCandidates(game) {
  return [
    ...(game?.hand?.me || []).map((card) => ({ card, zone: 'hand' })),
    ...(game?.field?.me?.mon || [])
      .filter(Boolean)
      .map((card) => ({ card, zone: 'field' }))
  ].filter(({ card }) => VALKYRION_MATERIAL_IDS.includes(card.id));
}

function selectAutoValkyrionMaterials(game) {
  const candidates = getValkyrionMaterialCandidates(game);
  const selected = [];
  for (const materialId of VALKYRION_MATERIAL_IDS) {
    const handMatch = candidates.find(
      ({ card, zone }) => zone === 'hand' && card.id === materialId
    );
    const fieldMatch = candidates.find(
      ({ card, zone }) => zone === 'field' && card.id === materialId
    );
    const chosen = handMatch || fieldMatch;
    if (!chosen) return [];
    selected.push(chosen.card.instance_id);
  }
  return selected;
}

function canSummonValkyrionFromHand(game, card) {
  if (card?.id !== VALKYRION_ID) return false;
  const candidates = getValkyrionMaterialCandidates(game);
  return VALKYRION_MATERIAL_IDS.every((materialId) =>
    candidates.some(({ card: candidate }) => candidate.id === materialId)
  ) && (
    game.field.me.mon.some((fieldCard) => !fieldCard)
    || candidates.some(({ card: candidate, zone }) =>
      zone === 'field' && VALKYRION_MATERIAL_IDS.includes(candidate.id)
    )
  );
}

function canSplitValkyrion(game, card) {
  const grave = game?.grave?.me || [];
  return card?.id === VALKYRION_ID
    && !card.faceDown
    && VALKYRION_MATERIAL_IDS.every((materialId) =>
      grave.some((graveCard) => graveCard.id === materialId)
    )
    && game.field.me.mon.filter((fieldCard) => !fieldCard).length + 1
      >= VALKYRION_MATERIAL_IDS.length;
}

function hasValkyrionMaterialTypeSelected(game, selectedIds, materialId) {
  return getValkyrionMaterialCandidates(game).some(
    ({ card }) => card.id === materialId && selectedIds.includes(card.instance_id)
  );
}

function hasGraveValkyrionMaterialTypeSelected(game, selectedIds, materialId) {
  return (game?.grave?.me || []).some(
    (card) => card.id === materialId && selectedIds.includes(card.instance_id)
  );
}

function hasCompleteValkyrionMaterialSet(game, selectedIds) {
  const selected = getValkyrionMaterialCandidates(game)
    .filter(({ card }) => selectedIds.includes(card.instance_id));
  const selectedTypes = new Set(selected.map(({ card }) => card.id));
  return selected.length === VALKYRION_MATERIAL_IDS.length
    && VALKYRION_MATERIAL_IDS.every((materialId) => selectedTypes.has(materialId));
}

function hasCompleteGraveValkyrionMaterialSet(game, selectedIds) {
  const selected = (game?.grave?.me || [])
    .filter((card) => selectedIds.includes(card.instance_id));
  const selectedTypes = new Set(selected.map((card) => card.id));
  return selected.length === VALKYRION_MATERIAL_IDS.length
    && VALKYRION_MATERIAL_IDS.every((materialId) => selectedTypes.has(materialId));
}

function hasChaosEmperorAttributeSelected(game, selectedIds, attribute) {
  return (game?.grave?.me || []).some(
    (card) => selectedIds.includes(card.instance_id)
      && String(card.attribute || '').toUpperCase() === attribute
  );
}

function hasCompleteChaosEmperorMaterialSet(game, selectedIds) {
  const selected = (game?.grave?.me || [])
    .filter((card) => selectedIds.includes(card.instance_id));
  const attributes = new Set(
    selected.map((card) => String(card.attribute || '').toUpperCase())
  );
  return selected.length === 2
    && attributes.has('LIGHT')
    && attributes.has('DARK');
}

function hasCompleteLevianeerMaterialSet(game, selectedIds) {
  const selected = (game?.grave?.me || [])
    .filter((card) => selectedIds.includes(card.instance_id));
  return selected.length === 2
    && selected.every((card) =>
      ['monster', 'fusion'].includes(card.type)
      && ['LIGHT', 'DARK'].includes(
        String(card.attribute || '').toUpperCase()
      )
    );
}

function canSummonLevianeerFromHand(game, card) {
  if (!game?.field) return false;
  const grave = game?.grave?.me || [];
  const materials = grave.filter((graveCard) =>
    ['monster', 'fusion'].includes(graveCard.type)
    && ['LIGHT', 'DARK'].includes(
      String(graveCard.attribute || '').toUpperCase()
    )
  );
  return card?.id === 'm-chaos-dragon-levianeer'
    && game.field.me.mon.some((fieldCard) => !fieldCard)
    && materials.length >= 2;
}

function canSummonChaosMonsterFromHand(game, card) {
  if (!game?.field) return false;
  const grave = game?.grave?.me || [];
  return CHAOS_SUMMON_MONSTER_IDS.has(card?.id)
    && game.field.me.mon.some((fieldCard) => !fieldCard)
    && grave.some((graveCard) =>
      ['monster', 'fusion'].includes(graveCard.type)
      && String(graveCard.attribute || '').toUpperCase() === 'LIGHT'
    )
    && grave.some((graveCard) =>
      ['monster', 'fusion'].includes(graveCard.type)
      && String(graveCard.attribute || '').toUpperCase() === 'DARK'
    );
}

function getUnionRule(card) {
  if (card?.id === 'm-y-dragon-head') {
    return { targetIds: ['m-x-head-cannon'] };
  }
  if (card?.id === 'm-z-metal-tank') {
    return { targetIds: ['m-x-head-cannon', 'm-y-dragon-head'] };
  }
  return null;
}

function canEquipUnionMonster(game, card) {
  if (!game?.field) return false;
  const rule = getUnionRule(card);
  const isOnMonsterField = game.field.me.mon.some(
    (fieldCard) => fieldCard?.instance_id === card?.instance_id
  );
  return Boolean(rule)
    && (!isOnMonsterField || (!card.faceDown && !card.monster_effects_negated))
    && game.field.me.mon.some((fieldCard) =>
      rule.targetIds.includes(fieldCard?.id) && !fieldCard.faceDown
    )
    && game.field.me.st.some((fieldCard) => !fieldCard);
}

function canDetachUnionMonster(game, card) {
  if (!game?.field) return false;
  return Boolean(getUnionRule(card))
    && Boolean(card.union_equipped || card.unionEquipped)
    && !card.faceDown
    && Boolean(card.target_instance_id)
    && Number(card.union_equipped_turn ?? -1) !== Number(game.turnCount ?? game.turn_count ?? -2)
    && game.field.me.mon.some((fieldCard) => !fieldCard);
}

function hasValkyrionSummonSpaceForSelection(game, selectedIds) {
  return game.field.me.mon.some((card) => !card)
    || getValkyrionMaterialCandidates(game).some(
      ({ card, zone }) => zone === 'field' && selectedIds.includes(card.instance_id)
    );
}

function getPendingGraveChoices(game) {
  const targetMode = game.pendingEffect?.targetMode;
  const eligibleIds = game.pendingDecision?.eligible_target_instance_ids;
  if (!targetMode?.startsWith('grave-')) return [];
  return ['me', 'opp'].flatMap((owner) =>
    game.grave[owner]
      .map((card, index) => ({ card, owner, index }))
      .filter(({ card, owner }) => {
        if (Array.isArray(eligibleIds) && !eligibleIds.includes(card.instance_id)) {
          return false;
        }
        if (targetMode === 'grave-any') return true;
        if (targetMode === 'grave-opponent-any') return owner === 'opp';
        if (targetMode === 'grave-opponent-spell') {
          return owner === 'opp' && card.type === 'spell';
        }
        if (targetMode === 'grave-own-any') return owner === 'me';
        if (targetMode === 'grave-valkyrion') {
          return owner === 'me' && VALKYRION_MATERIAL_IDS.includes(card.id);
        }
        if (targetMode === 'grave-chaos-emperor') {
          return owner === 'me'
            && ['monster', 'fusion'].includes(card.type)
            && ['LIGHT', 'DARK'].includes(
              String(card.attribute || '').toUpperCase()
            );
        }
        if (targetMode === 'grave-levianeer') {
          return owner === 'me'
            && ['monster', 'fusion'].includes(card.type)
            && ['LIGHT', 'DARK'].includes(
              String(card.attribute || '').toUpperCase()
            );
        }
        if (targetMode === 'grave-own-spell') {
          return owner === 'me' && card.type === 'spell';
        }
        if (targetMode === 'grave-white-stone') {
          return owner === 'me' && card.id === 'm-blue-eyes-white-dragon';
        }
        if (targetMode === 'grave-monster') {
          return card.type === 'monster' && card.id !== 'm-gandora';
        }
        const level = Number(card.level ?? card.lv);
        return targetMode === 'grave-dragon-level-7-8'
          && owner === game.pendingEffect.player
          && card.type === 'monster'
          && isDragonCard(card)
          && [7, 8].includes(level);
      })
  );
}

function reducer(state, action) {
  if (action.type === 'initialize') return action.game;
  if (!state.ready) return state;
  if (action.type === 'uiDeselectCard') {
    return {
      ...state,
      selected: null,
      selectedPosition: 'attack'
    };
  }
  if (state.authoritative) {
    if (action.type === 'serverSync') return { ...action.game, errorMessage: '' };
    if (action.type === 'serverBusy') return { ...state, busy: action.busy };
    if (action.type === 'serverError') {
      const next = {
        ...state,
        log: state.log.slice(),
        logOpen: false,
        ...(action.silent ? {} : { errorMessage: action.message || '' }),
        ...(action.clearPendingEffect
          ? { effectMode: null, pendingEffect: null, selectedTargets: [] }
          : {})
      };
      if (!action.silent) appendLog(next, action.message, 'sys');
      return next;
    }
    if (action.type === 'serverLog') {
      const next = { ...state, log: state.log.slice(), logOpen: false };
      appendLog(next, action.message, 'sys');
      return next;
    }
    if (action.type === 'select') {
      const card = state.hand.me[action.index];
      if (!card || state.over || state.turn !== 'me' || state.busy) return state;
      return {
        ...state,
        selected: action.index,
        selectedPosition: 'attack'
      };
    }
    if (action.type === 'uiSetSummonPosition') {
      if (state.selected === null || !['attack', 'defense'].includes(action.position)) {
        return state;
      }
      return { ...state, selectedPosition: action.position };
    }
    if (action.type === 'uiSetAttacker') {
      return { ...state, attackingIndex: action.index };
    }
    if (action.type === 'uiBeginTarget') {
      return {
        ...state,
        selected: null,
        effectMode: 'targeted-effect',
        pendingEffect: { player: 'me', ...action.pendingEffect },
        selectedTargets: [],
        errorMessage: ''
      };
    }
    if (action.type === 'uiToggleTarget') {
      const targetId = action.instanceId;
      const maxTargets = state.pendingEffect?.maxTargets;
      return {
        ...state,
        errorMessage: '',
        selectedTargets: state.pendingEffect?.singleTarget
          ? state.selectedTargets[0] === targetId ? [] : [targetId]
          : state.selectedTargets.includes(targetId)
            ? state.selectedTargets.filter((selectedId) => selectedId !== targetId)
            : Number.isInteger(maxTargets) && state.selectedTargets.length >= maxTargets
              ? state.selectedTargets
              : [...state.selectedTargets, targetId]
      };
    }
    if (action.type === 'uiCancelTarget') {
      return { ...state, effectMode: null, pendingEffect: null, selectedTargets: [], errorMessage: '' };
    }
    if (action.type === 'uiClearSelection') {
      return {
        ...state,
        selected: null,
        selectedPosition: 'attack',
        attackingIndex: null,
        effectMode: null,
        pendingEffect: null,
        selectedTargets: [],
        errorMessage: ''
      };
    }
    if (action.type === 'uiDiscardSelection') {
      const id = action.instanceId;
      return {
        ...state,
        pendingDiscardIds: state.pendingDiscardIds.includes(id)
          ? state.pendingDiscardIds.filter((selectedId) => selectedId !== id)
          : [...state.pendingDiscardIds, id]
      };
    }
    return state;
  }

  return state;
}

function formatLP(value) {
  return value.toLocaleString('vi-VN');
}

function getArenaReturnUrl(mode) {
  const arenaParam = new URLSearchParams(getMaskedSearch()).get('arena');
  const arenaReturnTab =
    arenaParam === 'pvp' || arenaParam === 'pve' || arenaParam === 'room'
      ? arenaParam
      : mode === 'pvp'
        ? 'pvp'
        : 'pve';
  return `index.html?arena=${arenaReturnTab}`;
}

function getFieldMonsterActionType(card) {
  if (Array.isArray(card?.copy_effect_options) && card.copy_effect_options.length > 0) {
    return 'cloneDragonCopiedEffect';
  }
  if (card.id === 'm-the-winged-dragon-of-ra') return 'raBoost';
  if (card.id === 'm-kaibaman') return 'kaibamanEffect';
  if (card.id === 'm-blue-flame-swordsman') return 'blueFlameSwordsmanEffect';
  if (card.id === VALKYRION_ID) return 'valkyrionSplitEffect';
  if (card.id === 'm-catapult-turtle') return 'catapultTurtleEffect';
  if (card.id === 'm-gandora-the-dragon-of-destruction') return 'gandoraEffect';
  if (card.id === 'm-blizzard-dragon') return 'blizzardDragonEffect';
  if (card.id === 'm-blue-eyes-alternative-white-dragon') return 'blueEyesAlternativeEffect';
  if (card.id === 'm-black-luster-soldier-envoy-of-the-beginning') return 'blackLusterEffect';
  if (card.id === 'm-chaos-emperor-dragon-envoy-of-the-end') return 'chaosEmperorEffect';
  return 'changePosition';
}

function canActivateFieldMonsterAction(game, card, actionType) {
  if (!card || card.id === 'm-time-wizard' || actionType === 'changePosition') {
    return false;
  }
  if (actionType === 'cloneDragonCopiedEffect') {
    return Boolean(
      !card.faceDown
      && !card.monster_effects_negated
      && Array.isArray(card.copy_effect_options)
      && card.copy_effect_options.length > 0
    );
  }
  if (actionType === 'valkyrionSplitEffect') {
    return Boolean(!card.monster_effects_negated && canSplitValkyrion(game, card));
  }
  if (actionType === 'blueFlameSwordsmanEffect') {
    return Boolean(
      !card.faceDown
      && !card.monster_effects_negated
      && (card.atk ?? 0) >= 600
      && (game?.field?.me?.mon || []).some(
        (m) => m && !m.faceDown && m.instance_id !== card.instance_id
      )
      && Array.isArray(card.effect_options)
      && card.effect_options.some((opt) => opt.effect_id === 'activate')
    );
  }
  if (actionType === 'blueEyesAlternativeEffect') {
    return Boolean(
      !card.faceDown
      && !card.monster_effects_negated
      && !game?.attacked?.me?.includes(card.instance_id)
      && game?.field?.opp?.mon?.some(Boolean)
      && Array.isArray(card.effect_options)
      && card.effect_options.some((opt) => opt.effect_id === 'activate')
    );
  }
  if (actionType === 'blackLusterEffect') {
    return Boolean(
      !card.faceDown
      && !card.monster_effects_negated
      && !game?.attacked?.me?.includes(card.instance_id)
      && game?.field?.opp?.mon?.some(Boolean)
      && Array.isArray(card.effect_options)
      && card.effect_options.some((opt) => opt.effect_id === 'banish_monster')
    );
  }
  if (actionType === 'chaosEmperorEffect') {
    return Boolean(
      !card.faceDown
      && !card.monster_effects_negated
      && (game?.lp?.me ?? 0) >= 1000
    );
  }
  return true;
}

export {
  MST_PROMPT_ELIGIBLE_SUBTYPES,
  MST_PROMPT_ELIGIBLE_CARD_IDS,
  shouldPromptMstOnOpponentActivation,
  PHASES,
  HAND_TARGET_DRAG_SPELL_IDS,
  DUEL_AI_AVATAR,
  DUEL_CHARACTER_AVATARS,
  appendLog,
  isMainPhase,
  isDragonCard,
  VALKYRION_ID,
  HORAKHTY_ID,
  GOD_MONSTER_IDS,
  NON_NORMAL_SUMMON_MONSTER_IDS,
  CHAOS_SUMMON_MONSTER_IDS,
  FLIP_ACTIVATION_MONSTER_IDS,
  VALKYRION_MATERIAL_IDS,
  getValkyrionMaterialCandidates,
  selectAutoValkyrionMaterials,
  canSummonValkyrionFromHand,
  canSplitValkyrion,
  hasValkyrionMaterialTypeSelected,
  hasGraveValkyrionMaterialTypeSelected,
  hasCompleteValkyrionMaterialSet,
  hasCompleteGraveValkyrionMaterialSet,
  hasChaosEmperorAttributeSelected,
  hasCompleteChaosEmperorMaterialSet,
  hasCompleteLevianeerMaterialSet,
  canSummonLevianeerFromHand,
  canSummonChaosMonsterFromHand,
  getUnionRule,
  canEquipUnionMonster,
  canDetachUnionMonster,
  hasValkyrionSummonSpaceForSelection,
  getPendingGraveChoices,
  reducer,
  formatLP,
  getArenaReturnUrl,
  getFieldMonsterActionType,
  canActivateFieldMonsterAction
};
