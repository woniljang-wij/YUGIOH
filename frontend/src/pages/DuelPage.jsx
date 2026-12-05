import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from '../components/CardFace.jsx';
import CardDetailDialog from '../components/CardDetailDialog.jsx';
import { mountOrichalcosBoardEffect } from '../renderers/orichalcosRenderer.js';
import { playSliferLightningMotion } from '../renderers/sliferLightningRenderer.js';
import { playCatapultTurtleFireball } from '../renderers/catapultFireballRenderer.js';
import { drawSpellCounterBadge, playSpellCounterStream } from '../renderers/spellCounterRenderer.js';
import { playKuribohLifeShieldBeam, playKuribohLifeShieldBreak } from '../renderers/kuribohLifeShieldRenderer.js';
import { playMonsterRebornRevival } from '../renderers/monsterRebornRenderer.js';
import { createRealtimeSocket } from '../realtimeSocket.js';
import { getDuelCardArtwork, getRetriedDuelCardArtworkSource } from './duelCardArt.js';
import {
  EQUIP_SPELL_CARD_IDS,
  DRAGGABLE_EFFECT_TARGET_MODES,
  getEquipSpellTarget,
  getFieldEffectTarget,
  getTargetMode,
  hasAllExodiaPieces
} from './duelTargetDrag.js';
import {
  scheduleAutoPhaseAdvance,
  shouldSchedulePendingBattleResolution
} from './duelAutoPhase.js';
import AttackLockChainOverlay from './AttackLockChainOverlay.jsx';
import AttackArrowCanvas from './AttackArrowCanvas.jsx';
import KuribohShieldOverlay from './KuribohShieldOverlay.jsx';
import { MidlineExDivider, MonsterZoneFrame } from './DuelBoardFrames.jsx';
import DuelistHudFrame from './DuelistHudFrame.jsx';
import DuelGraveModal from './DuelGraveModal.jsx';
import DuelCardPickerModal from './DuelCardPickerModal.jsx';
import DuelResultModal from './DuelResultModal.jsx';
import {
  getAttackArrowHeadPoints,
  getAttackArrowStart,
  DUEL_CONTROL_TRANSFER_DURATION_MS,
  DUEL_MILL_DURATION_MS,
  DUEL_MILL_STAGGER_MS,
  DUEL_PLACEMENT_DURATION_MS,
  DUEL_SUMMON_DURATION_MS,
  DUEL_TRICKY_DISCARD_JUMP_DURATION_MS,
  DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS,
  getDrawSequenceDuration,
  createDuelHandReturnMotion,
  playDuelFieldToHandReturnMotion,
  playDuelGraveToHandMotion,
  playDuelBattleMotion,
  playDuelCardMotion,
  playDuelCounterbalanceMotion,
  playDuelTrapActivationMotion,
  playDuelTrapSetDownMotion,
  playDuelEffectActivationGlow,
  playDuelControlTransferMotion,
  playDuelExodiaFinish,
  playDuelSurrenderExplosion,
  playDuelDiceRoll,
  playDuelDestructionMotion,
  playDuelDeckShuffleMotion,
  playDuelMillMotion,
  playDuelSingleMillCardMotion,
  playDuelSfx,
  createDuelHandDiscardMotion
} from './duelMotion.js';
import {
  DUEL_PHASES,
  canDirectAttackThroughNibelung,
  canSatisfyTributes,
  canSummonLavaGolemFromHand,
  getLegalActions,
  getSelectedTributeValue,
  getTributeValue,
  getValidTributeCombinations,
  hasFaceUpOpponentMonster,
  isMonsterEquippedWithNibelung,
  getRequiredTributes,
  MAX_END_PHASE_HAND_SIZE,
  MAX_FIELD_ZONES,
  STARTING_LP
} from './duelRules.js';
import {
  getBattleDefenderState,
  getLacoodaBattleNegation,
  shouldPlayTransientNegateAttackChain,
  createAiTurnStages,
  createPvpPollStages,
  hasNewlySummonedMonster,
  getFieldToHandReturns,
  getTemporaryControlTransfers,
  getAiActivatedSpellTrap,
  getAiDiscardedCards,
  getAiDestroyedFieldCards,
  getElmaReturningCards,
  stageElmaInGraveyard,
  getMillCountsBetweenStages,
  getMillEventsBetweenStages,
  holdMilledCardsForStaging,
  applySingleMilledCard,
  getMagicCylinderRedirect,
  getLightningStormDestroyedZones,
  getRevivedJamCards,
  isMonsterAttackLockedBySpellTrap,
  isTokenCard,
  mapDuelMatch,
  mergeDuelPlayerProfile,
  postDuelAction,
  requestDuelJson,
  didResolveCardDestruction,
  didResolveMorphingJar,
  getDuelState,
  filterVisibleChainOptions,
  getPvpPollRetryDelayMs,
  applyOppHandDrawMotions,
  stageCardDestructionResolution,
  stageDiceStatModification,
  stageEquipSpellResolution,
  stageSpellTrapActivation,
  stageTemporaryControlTransfers,
  stagePotOfGreedResolution,
  stageFieldDestructionResolution,
  stageMonsterSummonResolution,
  stagePlayerSummonBeforeTrapHole,
  stageAiReloadResolution,
  stageReloadActivation,
  stageReloadResolution,
  stageSliferPreTriggerResolution,
  stageMobiusPreTriggerResolution,
  stageBlackLusterPreTriggerResolution,
  stageChaosEmperorPreTriggerResolution,
  stageRingOfDefensePreTriggerResolution,
  applySliferTriggerStatReduction,
  buildCyberJarPresentationStages
} from './duelApi.js';
import { useDuelCanvasEngine } from './useDuelCanvasEngine.js';
import { useOnlinePresence } from '../useOnlinePresence.js';

const MST_PROMPT_ELIGIBLE_SUBTYPES = new Set([
  'liên tục',
  'môi trường',
  'trang bị'
]);
const MST_PROMPT_ELIGIBLE_CARD_IDS = new Set([
  's-soul-absorption',
  's-counterbalance-card',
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
  's-shrink',
  's-de-spell',
  's-remove-trap'
]);

const DUEL_AI_AVATAR = '/assets/images/hero/npc.png';

const DUEL_CHARACTER_AVATARS = {
  'kaiba-seto': '/assets/images/hero/kaiba-seto.png',
  'muto-yugi': '/assets/images/hero/muto-yugi.png',
  'jonouchi-katsuya': '/assets/images/hero/jonouchi-katsuya.png',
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
      .filter((card) => card && !card.faceDown)
      .map((card) => ({ card, zone: 'field' }))
  ].filter(({ card }) => VALKYRION_MATERIAL_IDS.includes(card.id));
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
    && card.union_equipped
    && !card.faceDown
    && Boolean(card.target_instance_id)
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
        if (targetMode === 'grave-monster') return card.type === 'monster';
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
      selectedPosition: 'attack',
      selectedTributes: []
    };
  }
  if (state.authoritative) {
    if (action.type === 'serverSync') return action.game;
    if (action.type === 'serverBusy') return { ...state, busy: action.busy };
    if (action.type === 'serverError') {
      const next = { ...state, log: state.log.slice(), logOpen: false };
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
        selectedPosition: 'attack',
        selectedTributes: []
      };
    }
    if (action.type === 'uiSetSummonPosition') {
      if (state.selected === null || !['attack', 'defense'].includes(action.position)) {
        return state;
      }
      return { ...state, selectedPosition: action.position };
    }
    if (action.type === 'uiToggleTribute') {
      const { index } = action;
      return {
        ...state,
        selectedTributes: state.selectedTributes.includes(index)
          ? state.selectedTributes.filter((selectedIndex) => selectedIndex !== index)
          : [...state.selectedTributes, index]
      };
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
        selectedTargets: []
      };
    }
    if (action.type === 'uiToggleTarget') {
      const targetId = action.instanceId;
      const maxTargets = state.pendingEffect?.maxTargets;
      return {
        ...state,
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
      return { ...state, effectMode: null, pendingEffect: null, selectedTargets: [] };
    }
    if (action.type === 'uiClearSelection') {
      return {
        ...state,
        selected: null,
        selectedPosition: 'attack',
        selectedTributes: [],
        attackingIndex: null,
        effectMode: null,
        pendingEffect: null,
        selectedTargets: []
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
      const fillsRailCard = canvas.parentElement?.classList.contains('slot__card--back');
      if (fillsDefenseCard || fillsBackrowCard || fillsRailCard) {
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
  const defenseIncreased = Number.isFinite(Number(card.def))
    && Number.isFinite(Number(card.baseDef))
    && Number(card.def) > Number(card.baseDef);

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
          <span className={`${position === 'attack' ? 'is-active' : 'is-dim'}${attackIncreased ? ' is-boosted' : ''}`}>
            <b>ATK</b><AnimatedStatValue value={card.atk} />
          </span>
          <span className={`${position === 'defense' ? 'is-active' : 'is-dim'}${defenseIncreased ? ' is-boosted' : ''}`}>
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

function formatLP(value) {
  return value.toLocaleString('vi-VN');
}

function getArenaReturnUrl(mode) {
  const arenaParam = new URLSearchParams(window.location.search).get('arena');
  const arenaReturnTab =
    arenaParam === 'pvp' || arenaParam === 'pve' || arenaParam === 'room'
      ? arenaParam
      : mode === 'pvp'
        ? 'pvp'
        : 'pve';
  return `index.html?arena=${arenaReturnTab}`;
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

function getFieldMonsterActionType(card) {
  if (card.id === 'm-the-winged-dragon-of-ra') return 'raBoost';
  if (card.id === 'm-kaibaman') return 'kaibamanEffect';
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

function DuelPage() {
  const [game, dispatch] = useReducer(reducer, null);
  const latestGameRef = useRef(null);
  latestGameRef.current = game;
  const lastSyncedVersionRef = useRef(0);
  const [duelInitError, setDuelInitError] = useState('');
  const [matchId, setMatchId] = useState('');
  const [hoveredZone, setHoveredZone] = useState('');
  const [cocosError, setCocosError] = useState('');
  const [cocosFallback, setCocosFallback] = useState(false);
  const [zoneViewer, setZoneViewer] = useState(null);
  const [previewCard, setPreviewCard] = useState(null);
  const [handHoldPreview, setHandHoldPreview] = useState(null);
  const handHoldTimerRef = useRef(0);
  const handHoldPendingRef = useRef(null);
  const handHoldCardRef = useRef(null);
  const handHoldPanelRef = useRef(null);
  const handHoldClosingRef = useRef(false);
  const [attackLockChainLayerActive, setAttackLockChainLayerActive] = useState(false);
  const [transientAttackLockChains, setTransientAttackLockChains] = useState([]);
  const [scarecrowAttackLockChains, setScarecrowAttackLockChains] = useState([]);
  const [kuribohShieldLayerActive, setKuribohShieldLayerActive] = useState(false);
  const [transientKuribohShield, setTransientKuribohShield] = useState(false);
  const [transientKuribohShieldOpp, setTransientKuribohShieldOpp] = useState(false);
  const [kuribohFormationKey, setKuribohFormationKey] = useState(0);
  const [kuribohImpactKey, setKuribohImpactKey] = useState(0);
  const [displayedKuribohLifeShield, setDisplayedKuribohLifeShield] = useState({ me: 0, opp: 0 });
  const [kuribohLifeShieldLayerActive, setKuribohLifeShieldLayerActive] = useState(false);
  const [kuribohLifeShieldFormationKey, setKuribohLifeShieldFormationKey] = useState(0);
  const [kuribohLifeShieldImpactKey, setKuribohLifeShieldImpactKey] = useState(0);
  const [attackDrag, setAttackDrag] = useState(null);
  const [aiAttackArrow, setAiAttackArrow] = useState(null);
  const [pvpRemoteArrow, setPvpRemoteArrow] = useState(null);
  const pvpWsSocketRef = useRef(null);
  const lastDragArrowEmitRef = useRef(0);
  const lastDragArrowActiveRef = useRef(false);
  const [aiEquipTargetZoneKey, setAiEquipTargetZoneKey] = useState(null);
  const [trickyPromptSourceId, setTrickyPromptSourceId] = useState(null);
  const [trickyDiscardSelection, setTrickyDiscardSelection] = useState('');
  const [gracefulDiscardSelection, setGracefulDiscardSelection] = useState([]);
  const [effectDiscardSelection, setEffectDiscardSelection] = useState([]);
  const [whiteStoneTargetSelection, setWhiteStoneTargetSelection] = useState('');
  const [dismissedWhiteStoneKey, setDismissedWhiteStoneKey] = useState('');
  const [blizzardPromptSourceId, setBlizzardPromptSourceId] = useState(null);
  const [blizzardTargetSelection, setBlizzardTargetSelection] = useState('');
  const [lightningStormChoiceSourceId, setLightningStormChoiceSourceId] = useState(null);
  const [mstChoice, setMstChoice] = useState(null);
  const [mstChoiceSelection, setMstChoiceSelection] = useState('');
  const [chaosEmperorConfirmSourceId, setChaosEmperorConfirmSourceId] = useState(null);
  const [lavaGolemPrompt, setLavaGolemPrompt] = useState(null);
  const [lavaGolemSelectedIds, setLavaGolemSelectedIds] = useState([]);
  const [dismissedTurtleChainKey, setDismissedTurtleChainKey] = useState(null);
  const [dismissedMstChainKey, setDismissedMstChainKey] = useState(null);
  const [attackWarningBubble, setAttackWarningBubble] = useState(null);
  const [spellDropChoice, setSpellDropChoice] = useState(null);
  const [monsterDropChoice, setMonsterDropChoice] = useState(null);
  const [pendingHandPlacementId, setPendingHandPlacementId] = useState(null);
  const [summonDelayedChainIds, setSummonDelayedChainIds] = useState([]);
  const [burstingDestructionIds, setBurstingDestructionIds] = useState([]);
  const [destroyedFieldIds, setDestroyedFieldIds] = useState([]);
  const [trapFlippingIds, setTrapFlippingIds] = useState([]);
  const [nibelungGlowingIds, setNibelungGlowingIds] = useState([]);
  const [nibelungDrawSelection, setNibelungDrawSelection] = useState([]);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [surrenderConfirmOpen, setSurrenderConfirmOpen] = useState(false);
  const [surrenderClosing, setSurrenderClosing] = useState(false);
  const [resultExplosionDone, setResultExplosionDone] = useState(false);
  const resultExplosionStartedRef = useRef(false);
  const exodiaFinalGameRef = useRef(null);
  const bgmStoppedForResultRef = useRef(false);
  const resultSfxPlayedRef = useRef(false);
  const [musicEnabled, setMusicEnabled] = useState(() => {
    try {
      return window.localStorage.getItem('yugioh.music') !== 'off';
    } catch {
      return true;
    }
  });
  const [sfxEnabled, setSfxEnabled] = useState(() => {
    try {
      return window.localStorage.getItem('yugioh.sfx') !== 'off';
    } catch {
      return true;
    }
  });
  const [viewportSize, setViewportSize] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight
  }));
  const audioRef = useRef(null);
  const cardSetSfxRef = useRef(null);
  const resultActionTimerRef = useRef(0);
  const sfxEnabledRef = useRef(sfxEnabled);
  const prevFieldSfxSnapshotRef = useRef(null);
  const prevMatchIdForSfxRef = useRef(null);
  const lastHandledDiceSeqRef = useRef(0);
  const lastHandledSliferSeqRef = useRef(0);
  const lastHandledMobiusSeqRef = useRef(0);
  const lastHandledBlackLusterSeqRef = useRef(0);
  const lastHandledChaosEmperorSeqRef = useRef(0);
  const lastHandledRingOfDefenseSeqRef = useRef(0);
  const lastHandledLacoodaSeqRef = useRef(0);
  const lastHandledNibelungDrawSeqRef = useRef(0);
  const lastHandledCyberJarSeqRef = useRef(0);
  const lastHandledCatapultSeqRef = useRef(0);
  const lastHandledScarecrowSeqRef = useRef(0);
  const lastHandledKuribohLifeShieldSeqRef = useRef(0);
  const lastHandledLifeShieldBreakSeqRef = useRef(0);
  const lastHandledSpellCounterSeqRef = useRef(0);
  const lastHandledRebornSeqRef = useRef(0);
  const prevAttackLockKeysRef = useRef(new Set());
  const canvasRef = useRef(null);
  const boardRef = useRef(null);
  const wrapRef = useRef(null);
  const attackPointerRef = useRef(null);
  const suppressAttackClickRef = useRef(false);
  const actionBusyRef = useRef(false);
  const autoPhaseTransitionRef = useRef('');
  const sendServerActionRef = useRef(null);
  const initializationPromiseRef = useRef(null);
  const handledSummonChainDelayRef = useRef(new Set());
  const attackLockedChains = [];
  if (game?.field) {
    const lockCheckGame = (trapFlippingIds.length || burstingDestructionIds.length || nibelungGlowingIds.length)
      ? {
        ...game,
        field: {
          me: {
            ...game.field.me,
            st: game.field.me.st.map((stCard) =>
              stCard && (trapFlippingIds.includes(stCard.instance_id) || burstingDestructionIds.includes(stCard.instance_id) || nibelungGlowingIds.includes(stCard.instance_id))
                ? { ...stCard, faceDown: true }
                : stCard
            )
          },
          opp: {
            ...game.field.opp,
            st: game.field.opp.st.map((stCard) =>
              stCard && (trapFlippingIds.includes(stCard.instance_id) || burstingDestructionIds.includes(stCard.instance_id) || nibelungGlowingIds.includes(stCard.instance_id))
                ? { ...stCard, faceDown: true }
                : stCard
            )
          }
        }
      }
      : game;
    ['me', 'opp'].forEach((side) => {
      game.field[side].mon.forEach((card, index) => {
        const summonMotionKey =
          card?.instance_id && card?._motion?.endsWith('-summon')
            ? `${card.instance_id}:${card._motion}`
            : '';
        const isPendingSummonChainDelay =
          Boolean(summonMotionKey) && !handledSummonChainDelayRef.current.has(summonMotionKey);
        if (
          !isMonsterAttackLockedBySpellTrap(lockCheckGame, side, card)
          || isPendingSummonChainDelay
          || summonDelayedChainIds.includes(card.instance_id)
          || burstingDestructionIds.includes(card.instance_id)
        ) return;
        const instanceId = card.instance_id || card.id;
        if (!instanceId) return;
        attackLockedChains.push({
          instanceId: String(instanceId),
          zoneKey: `${side}-mon-${index}`,
          position: card.position === 'defense' ? 'defense' : 'attack'
        });
      });
    });
  }
  transientAttackLockChains.forEach((chain) => {
    if (!attackLockedChains.some((entry) => entry.instanceId === chain.instanceId)) {
      attackLockedChains.push(chain);
    }
  });
  scarecrowAttackLockChains.forEach((chain) => {
    const chainSide = chain.zoneKey?.startsWith('opp-') ? 'opp' : 'me';
    const stillOnField = Boolean(
      game?.field?.[chainSide]?.mon?.some(
        (card) => card?.instance_id === chain.instanceId && !card.faceDown
      )
    );
    if (
      stillOnField
      && !burstingDestructionIds.includes(chain.instanceId)
      && !attackLockedChains.some((entry) => entry.instanceId === chain.instanceId)
    ) {
      attackLockedChains.push(chain);
    }
  });
  const attackLockChainSignature = attackLockedChains
    .map(({ instanceId, zoneKey, position }) => `${instanceId}:${zoneKey}:${position}`)
    .join('|');

  useEffect(() => {
    if (attackLockChainSignature) setAttackLockChainLayerActive(true);
  }, [attackLockChainSignature]);

  useEffect(() => {
    if (!scarecrowAttackLockChains.length || game?.busy) return;
    if (game?.over || (game?.turnPlayer !== 'opp' && game?.phaseIndex !== 3)) {
      setScarecrowAttackLockChains([]);
    }
  }, [game?.busy, game?.over, game?.phaseIndex, game?.turnPlayer, scarecrowAttackLockChains.length]);

  const kuribohShieldMeActive = Boolean(
    transientKuribohShield || game?.battleDestructionProtection?.me
  );
  const kuribohShieldOppActive = Boolean(
    transientKuribohShieldOpp || game?.battleDestructionProtection?.opp
  );
  const kuribohShieldedMonsters = [
    ...(kuribohShieldMeActive
      ? (game?.field?.me?.mon || []).map((card, index) => (
        card?.instance_id
          ? {
              instanceId: card.instance_id,
              zoneKey: `me-mon-${index}`,
              position: card.position || 'attack'
            }
          : null
      ))
      : []),
    ...(kuribohShieldOppActive
      ? (game?.field?.opp?.mon || []).map((card, index) => (
        card?.instance_id
          ? {
              instanceId: card.instance_id,
              zoneKey: `opp-mon-${index}`,
              position: card.position || 'attack'
            }
          : null
      ))
      : [])
  ].filter(Boolean);
  const kuribohShieldSignature = kuribohShieldedMonsters
    .map((entry) => `${entry.instanceId}:${entry.zoneKey}`)
    .join(',');
  useEffect(() => {
    if (kuribohShieldSignature) setKuribohShieldLayerActive(true);
  }, [kuribohShieldSignature]);

  useEffect(() => {
    if (!game?.kuribohLifeShield) return;
    const hasUnseenGrant = (game.lastKuribohLifeShieldEvents || []).some(
      (ev) => ev?.seq > lastHandledKuribohLifeShieldSeqRef.current
    );
    const hasUnseenBreak = (game.lastLifeShieldBreakEvents || []).some(
      (ev) => ev?.seq > lastHandledLifeShieldBreakSeqRef.current
    );
    if (actionBusyRef.current || hasUnseenGrant || hasUnseenBreak) return;
    setDisplayedKuribohLifeShield((prev) => (
      prev.me === game.kuribohLifeShield.me && prev.opp === game.kuribohLifeShield.opp
        ? prev
        : { me: game.kuribohLifeShield.me, opp: game.kuribohLifeShield.opp }
    ));
  }, [
    game?.busy,
    game?.kuribohLifeShield?.me,
    game?.kuribohLifeShield?.opp,
    game?.lastKuribohLifeShieldEvents,
    game?.lastLifeShieldBreakEvents
  ]);

  const kuribohLifeShieldPlayerFrames = ['me', 'opp']
    .filter((side) => (displayedKuribohLifeShield?.[side] || 0) > 0)
    .map((side) => ({
      side,
      selector: `[data-js="pinfo-${side}"]`,
      count: displayedKuribohLifeShield[side]
    }));
  const kuribohLifeShieldSignature = kuribohLifeShieldPlayerFrames
    .map((entry) => `${entry.side}:${entry.count}`)
    .join(',');
  useEffect(() => {
    if (kuribohLifeShieldSignature) setKuribohLifeShieldLayerActive(true);
  }, [kuribohLifeShieldSignature]);

  useEffect(() => {
    if (!game?.field) return undefined;
    const newlySummonedIds = [];
    ['me', 'opp'].forEach((side) => {
      (game.field[side]?.mon || []).forEach((card) => {
        if (!card?.instance_id || !card._motion?.endsWith('-summon')) return;
        const motionKey = `${card.instance_id}:${card._motion}`;
        if (handledSummonChainDelayRef.current.has(motionKey)) return;
        handledSummonChainDelayRef.current.add(motionKey);
        newlySummonedIds.push(card.instance_id);
        window.setTimeout(() => {
          setSummonDelayedChainIds((prev) =>
            prev.filter((id) => id !== card.instance_id)
          );
        }, DUEL_SUMMON_DURATION_MS + 60);
      });
    });
    if (newlySummonedIds.length) {
      setSummonDelayedChainIds((prev) => [
        ...new Set([...prev, ...newlySummonedIds])
      ]);
    }
    return undefined;
  }, [game?.field]);

  useEffect(() => {
    if (!lightningStormChoiceSourceId && !mstChoice && !chaosEmperorConfirmSourceId && !lavaGolemPrompt && !monsterDropChoice && !spellDropChoice) return undefined;
    const dismissOnEscape = (event) => {
      if (event.key !== 'Escape') return;
      setLightningStormChoiceSourceId(null);
      setMstChoice(null);
      setMstChoiceSelection('');
      setChaosEmperorConfirmSourceId(null);
      setLavaGolemPrompt(null);
      setLavaGolemSelectedIds([]);
      setMonsterDropChoice(null);
      setSpellDropChoice(null);
    };
    window.addEventListener('keydown', dismissOnEscape);
    return () => window.removeEventListener('keydown', dismissOnEscape);
  }, [lightningStormChoiceSourceId, mstChoice, chaosEmperorConfirmSourceId, lavaGolemPrompt, monsterDropChoice, spellDropChoice]);

  useEffect(() => {
    if (game?.chain?.status !== 'open') {
      setDismissedTurtleChainKey(null);
      setDismissedMstChainKey(null);
    }
    if (
      !game
      || game.turn !== 'me'
      || game.over
      || game.chain?.status === 'open'
      || game.pendingDecision
    ) {
      setMstChoice(null);
      setMstChoiceSelection('');
    }
    if (
      !game
      || game.turn !== 'me'
      || !isMainPhase(game.phaseIndex)
      || game.over
      || game.chain?.status === 'open'
      || game.pendingDecision
    ) {
      setChaosEmperorConfirmSourceId(null);
      setLavaGolemPrompt(null);
      setLavaGolemSelectedIds([]);
      setMonsterDropChoice(null);
      setSpellDropChoice(null);
    }
  }, [game?.turn, game?.phaseIndex, game?.over, game?.chain?.status, game?.pendingDecision]);

  useEffect(() => {
    const activeId = attackWarningBubble?.id;
    if (!activeId) return undefined;
    const fadeTimer = window.setTimeout(() => {
      setAttackWarningBubble((prev) => (
        prev && prev.id === activeId ? { ...prev, fading: true } : prev
      ));
    }, 3000);
    const clearTimer = window.setTimeout(() => {
      setAttackWarningBubble((prev) => (
        prev && prev.id === activeId ? null : prev
      ));
    }, 3650);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(clearTimer);
    };
  }, [attackWarningBubble?.id]);

  useEffect(() => {
    const updateViewportSize = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight
      });
    };
    window.addEventListener('resize', updateViewportSize);
    return () => window.removeEventListener('resize', updateViewportSize);
  }, []);

  useEffect(() => {
    const attackerId = game?.pendingBattle?.attackerInstanceId;
    if (game?.chain?.status !== 'open' || !attackerId || !boardRef.current) {
      return undefined;
    }
    const attackerIndex = (game.field?.opp?.mon || []).findIndex(
      (card) => card?.instance_id === attackerId
    );
    if (attackerIndex < 0) return undefined;

    const syncOpenChainArrow = () => {
      const attackerZone = boardRef.current?.querySelector(`[data-zone="opp-mon-${attackerIndex}"]`);
      const defenderId = game.pendingBattle?.defenderInstanceId;
      const defenderIndex = defenderId
        ? (game.field?.me?.mon || []).findIndex((card) => card?.instance_id === defenderId)
        : -1;
      const targetZone = defenderIndex >= 0
        ? boardRef.current?.querySelector(`[data-zone="me-mon-${defenderIndex}"]`)
        : null;
      const targetProfile = defenderId
        ? null
        : wrapRef.current?.querySelector('[data-js="pinfo-me"]');
      const attackerVisual = attackerZone?.querySelector('.duel-field-monster');
      const targetVisual = targetProfile || targetZone?.querySelector(
        '.duel-field-monster, .card'
      );
      if (!attackerVisual || !targetVisual) return;
      const sourceRect = attackerVisual.getBoundingClientRect();
      const targetRect = targetVisual.getBoundingClientRect();
      if (!sourceRect.width || !targetRect.width) return;
      const end = {
        x: targetRect.left + targetRect.width / 2,
        y: targetRect.top + targetRect.height / 2
      };
      setAiAttackArrow({
        start: getAttackArrowStart(sourceRect, end.x, end.y),
        end,
        directTarget: Boolean(targetProfile),
        directTargetSide: targetProfile ? 'me' : null,
        targetZoneKey: targetZone?.dataset.zone || null
      });
    };

    const frameId = window.requestAnimationFrame(syncOpenChainArrow);
    return () => window.cancelAnimationFrame(frameId);
  }, [
    game?.chain?.status,
    game?.pendingBattle?.attackerInstanceId,
    game?.pendingBattle?.defenderInstanceId,
    game?.field?.opp?.mon,
    game?.field?.me?.mon,
    viewportSize
  ]);

  useOnlinePresence();
  useDuelCanvasEngine(canvasRef, game, (message) => {
    setCocosFallback(true);
    setCocosError(message);
  });

  useEffect(() => {
    if (
      game?.effectMode !== 'targeted-effect'
      || !DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect?.targetMode)
    ) return undefined;

    const handleTargetKeys = (event) => {
      if (event.target instanceof HTMLElement && (
        event.target.isContentEditable
        || event.target.matches('input, textarea, select, button, a')
      )) return;
      if (
        event.key === 'Enter'
        && !game.busy
        && game.selectedTargets.length >= (game.pendingEffect.minTargets ?? 1)
      ) {
        event.preventDefault();
        handleAction({ type: 'resolveSelectedEffect' });
      } else if (
        event.key === 'Escape'
        && !game.busy
        && !game.pendingDecision
      ) {
        event.preventDefault();
        handleAction({ type: 'cancelEffect' });
      }
    };

    window.addEventListener('keydown', handleTargetKeys);
    return () => window.removeEventListener('keydown', handleTargetKeys);
  }, [
    game?.effectMode,
    game?.pendingEffect,
    game?.selectedTargets,
    game?.pendingDecision,
    game?.busy
  ]);

  function openCardPreview(card) {
    const originalAtk = card.baseAtk ?? card.base_atk;
    const originalDef = card.baseDef ?? card.base_def;
    setPreviewCard({
      ...card,
      ...(originalAtk == null ? {} : { atk: originalAtk }),
      ...(originalDef == null ? {} : { def: originalDef })
    });
  }

  function getAttackDropTarget(clientX, clientY, attackerIndex) {
    const legalActions = getLegalActions(game);
    const hovered = document.elementFromPoint(clientX, clientY);
    const opponentProfile = hovered?.closest('[data-js="pinfo-opp"]');
    if (
      opponentProfile
      && (!game.field.opp.mon.some(Boolean) || canDirectAttackThroughNibelung(game, 'me'))
      && legalActions.some((action) =>
        action.type === 'attack'
        && action.attackerIndex === attackerIndex
        && action.direct
      )
    ) {
      return { direct: true };
    }

    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset.zone.match(/^opp-mon-(\d+)$/);
    if (!targetMatch) return null;
    const defenderIndex = Number(targetMatch[1]);
    const defender = game.field.opp.mon[defenderIndex];
    if (
      !defender
      || !legalActions.some((action) =>
        action.type === 'attack'
        && action.attackerIndex === attackerIndex
        && action.targetIndex === defenderIndex
      )
    ) return null;
    return {
      direct: false,
      defenderIndex,
      zoneKey: targetZone.dataset.zone
    };
  }

  function getOpponentAttackDropIntent(clientX, clientY, allowSideFallback = false) {
    const hovered = document.elementFromPoint(clientX, clientY);
    const opponentProfile = hovered?.closest('[data-js="pinfo-opp"]');
    if (opponentProfile) {
      return { direct: true };
    }
    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset.zone?.match(/^opp-mon-(\d+)$/);
    if (targetMatch) {
      const defenderIndex = Number(targetMatch[1]);
      if (game?.field?.opp?.mon?.[defenderIndex]) {
        return {
          direct: false,
          defenderIndex,
          zoneKey: targetZone.dataset.zone
        };
      }
    }
    if (allowSideFallback && hovered?.closest('.side--opp')) {
      return { direct: false };
    }
    return null;
  }

  function getBlockedAttackMessage(card) {
    if (!card) return 'Quái thú này hiện không thể tấn công.';
    if (game?.turnCount === 1) return 'Lượt đầu tiên không thể tấn công.';
    if (card.faceDown || card.position === 'defense') {
      return 'Quái thú ở thế Thủ không thể tấn công.';
    }
    if (game?.attacked?.me?.includes(card.instance_id)) {
      return 'Quái thú này đã tấn công hết lượt.';
    }
    if (
      card.cannotAttack
      || card.cannotAttackTurn === game?.turnCount
      || isMonsterAttackLockedBySpellTrap(game, card, 'me')
    ) {
      return 'Quái thú này hiện không thể tấn công.';
    }
    if (game?.phaseIndex !== 3) {
      return 'Chỉ có thể tấn công trong Giai đoạn Chiến đấu.';
    }
    return 'Quái thú này hiện không thể tấn công.';
  }

  function triggerBlockedAttackBubble(sourceInstanceId, card) {
    if (!sourceInstanceId) return;
    setAttackWarningBubble({
      id: `${sourceInstanceId}-${Date.now()}`,
      sourceInstanceId,
      message: getBlockedAttackMessage(card),
      fading: false
    });
  }

  function getEffectDropTarget(clientX, clientY, pendingEffect = game.pendingEffect) {
    const hovered = document.elementFromPoint(clientX, clientY);
    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset.zone.match(/^(me|opp)-(mon|st)-(\d+)$/);
    if (!targetMatch) return null;
    const [, who, kind, targetIndex] = targetMatch;
    const targetGame = pendingEffect === game.pendingEffect
      ? game
      : { ...game, effectMode: 'targeted-effect', pendingEffect };
    const target = getFieldEffectTarget(targetGame, who, kind, Number(targetIndex));
    return target ? { ...target, who, kind, index: Number(targetIndex) } : null;
  }

  function canDragEquipSpell(card) {
    return Boolean(
      EQUIP_SPELL_CARD_IDS.has(card?.id)
      && game?.authoritative
      && game.turn === 'me'
      && isMainPhase(game.phaseIndex)
      && !game.busy
      && !game.over
      && !game.pendingBattle?.awaitingResolution
      && !game.pendingDecision
      && !game.pendingEffect
      && game.chain?.status === 'closed'
      && (
        card.id === 's-nibelungs-ring'
          ? game.field.opp.st.some((fieldCard) => !fieldCard) && hasFaceUpOpponentMonster(game)
          : game.field.me.st.some((fieldCard) => !fieldCard)
      )
    );
  }

  function hasFaceUpMonsterOnField(targetGame) {
    return ['me', 'opp'].some((side) =>
      (targetGame?.field?.[side]?.mon || []).some(
        (monster) => monster?.instance_id && !monster.faceDown
      )
    );
  }

  function hasFaceUpSpellOrTrapOnField(targetGame, category) {
    return ['me', 'opp'].some((side) =>
      (targetGame?.field?.[side]?.st || []).some(
        (fieldCard) => fieldCard?.instance_id
          && !fieldCard.faceDown
          && String(fieldCard.category || fieldCard.type || '').toLowerCase() === category
      )
    );
  }

  function canDragTargetSpell(card) {
    if (
      !HAND_TARGET_DRAG_SPELL_IDS.has(card?.id)
      || !game?.authoritative
      || game.turn !== 'me'
      || !isMainPhase(game.phaseIndex)
      || game.busy
      || game.over
      || game.pendingBattle?.awaitingResolution
      || game.pendingDecision
      || game.pendingEffect
      || game.chain?.status !== 'closed'
      || !game.hand.me.some((handCard) => handCard?.instance_id === card.instance_id)
    ) return false;

    if (card.id === 's-shrink') {
      return hasFaceUpMonsterOnField(game);
    }
    if (card.id === 's-de-spell') {
      return hasFaceUpSpellOrTrapOnField(game, 'spell');
    }
    if (card.id === 's-remove-trap') {
      return hasFaceUpSpellOrTrapOnField(game, 'trap');
    }
    if (!game.field.me.mon.some((monster) => !monster)) return false;
    return card.id === 's-brain-control'
      ? hasFaceUpOpponentMonster(game)
      : game.field.opp.mon.some((monster) => monster?.instance_id);
  }

  function canDragSetTargetSpell(card, who = 'me', kind = 'st') {
    if (
      who !== 'me'
      || kind !== 'st'
      || !['s-shrink', 's-nibelungs-ring'].includes(card?.id)
      || !card.faceDown
      || !game?.authoritative
      || game.busy
      || game.over
      || game.pendingBattle?.awaitingResolution
      || game.pendingDecision
      || game.pendingEffect
      || card.setTurn === game.turnCount
    ) return false;

    if (card.id === 's-nibelungs-ring') {
      return (
        game.chain?.status === 'closed'
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.field.opp.st.some((fieldCard) => !fieldCard)
        && hasFaceUpOpponentMonster(game)
      );
    }

    if (game.chain?.status === 'open') {
      return (
        game.chain.priority_player === 'player'
        && Boolean(
          game.chain.response_options?.some(
            (option) => option.source_instance_id === card.instance_id
          )
        )
      );
    }
    return (
      game.chain?.status === 'closed'
      && game.turn === 'me'
      && [2, 3, 4].includes(game.phaseIndex)
      && hasFaceUpMonsterOnField(game)
    );
  }

  function getEquipSpellDropTarget(clientX, clientY, sourceInstanceId) {
    const hovered = document.elementFromPoint(clientX, clientY);
    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset.zone.match(/^(me|opp)-(mon|st)-(\d+)$/);
    if (!targetMatch) return null;
    const [, who, kind, targetIndex] = targetMatch;
    const sourceCard = game.hand.me.find(
      (card) => card?.instance_id === sourceInstanceId
    );
    const target = getEquipSpellTarget(
      game,
      sourceCard,
      who,
      kind,
      Number(targetIndex)
    );
    return target ? { ...target, who, kind, index: Number(targetIndex) } : null;
  }

  function startEquipSpellPointer(event, card, source) {
    if (
      event.button !== 0
      || !source
      || !canDragEquipSpell(card)
      || event.target.closest(
        '.duel-field-monster__inspect, .duel-field-monster__position'
      )
    ) return false;

    attackPointerRef.current = {
      kind: 'equip-spell',
      pointerId: event.pointerId,
      sourceInstanceId: card.instance_id,
      sourceRect: source.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      active: false
    };
    return true;
  }

  function canDragSpellTrapCard(card) {
    return Boolean(
      card
      && ['spell', 'trap'].includes(card.type)
      && !EQUIP_SPELL_CARD_IDS.has(card.id)
      && !(HAND_TARGET_DRAG_SPELL_IDS.has(card.id) && (card.id !== 's-shrink' || canDragTargetSpell(card)))
      && game?.authoritative
      && game.turn === 'me'
      && isMainPhase(game.phaseIndex)
      && !game.busy
      && !game.over
      && !game.pendingBattle?.awaitingResolution
      && !game.pendingDecision
      && !game.pendingEffect
      && game.chain?.status === 'closed'
      && game.hand.me.some((handCard) => handCard?.instance_id === card.instance_id)
      && (
        card.id === 's-the-seal-of-orichalcos'
          ? !orichalcosActive && !game.field?.me?.fieldZone?.[0]
          : game.field.me.st.some((fieldCard) => !fieldCard)
      )
    );
  }

  function getSpellTrapZoneDropTarget(clientX, clientY, card = null) {
    const hovered = document.elementFromPoint(clientX, clientY);
    const backrowEl = boardRef.current?.querySelector('.side--me .side__backrow, .side--me .row--st');
    const backrowRect = backrowEl?.getBoundingClientRect();
    const isInBackrowArea = Boolean(
      hovered?.closest('.side--me .side__backrow, .side--me .row--st, [data-field-zone="me"]')
      || (
        backrowRect
        && clientX >= backrowRect.left - 40
        && clientX <= backrowRect.right + 40
        && clientY >= backrowRect.top - 52
        && clientY <= backrowRect.bottom + 28
      )
      || (
        card?.type === 'trap'
        && hovered?.closest('.side--me')
        && !hovered?.closest('.hand')
      )
    );
    if (card?.id === 's-the-seal-of-orichalcos') {
      if (!isInBackrowArea || orichalcosActive || game?.field?.me?.fieldZone?.[0]) {
        return null;
      }
      return {
        who: 'me',
        kind: 'field',
        index: 0,
        zoneKey: 'me-field-0'
      };
    }
    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset.zone.match(/^me-st-(\d+)$/);
    if (targetMatch) {
      const index = Number(targetMatch[1]);
      if (!game?.field?.me?.st?.[index]) {
        return {
          who: 'me',
          kind: 'st',
          index,
          zoneKey: `me-st-${index}`
        };
      }
    }
    if (!isInBackrowArea) return null;
    const firstEmptyIndex = (game?.field?.me?.st || []).findIndex((existing) => !existing);
    if (firstEmptyIndex < 0) return null;
    return {
      who: 'me',
      kind: 'st',
      index: firstEmptyIndex,
      zoneKey: `me-st-${firstEmptyIndex}`
    };
  }

  function canDragMonsterCard(card) {
    if (
      !card
      || card.type !== 'monster'
      || NON_NORMAL_SUMMON_MONSTER_IDS.has(card.id)
      || !game?.authoritative
      || game.turn !== 'me'
      || !isMainPhase(game.phaseIndex)
      || game.busy
      || game.over
      || game.pendingBattle?.awaitingResolution
      || game.pendingDecision
      || game.pendingEffect
      || game.chain?.status !== 'closed'
      || !game.hand.me.some((handCard) => handCard?.instance_id === card.instance_id)
    ) return false;

    if (card.id === 'm-lava-golem') {
      return canSummonLavaGolemFromHand(game, card);
    }
    if (CHAOS_SUMMON_MONSTER_IDS.has(card.id)) {
      return canSummonChaosMonsterFromHand(game, card);
    }
    if (game.normalSummonUsed?.me && card.id !== HORAKHTY_ID) return false;

    const required = getRequiredTributes(card);
    const monsters = game.field?.me?.mon || [];
    if (required === 0) return monsters.some((fieldCard) => !fieldCard);
    return canSatisfyTributes(monsters, card);
  }

  function isValidMonsterDropIndex(index, card) {
    const monsters = game?.field?.me?.mon || [];
    if (index < 0 || index >= monsters.length) return false;
    if (CHAOS_SUMMON_MONSTER_IDS.has(card?.id)) {
      return !monsters[index];
    }
    const required = getRequiredTributes(card);
    if (required === 0) return !monsters[index];
    if (!canSatisfyTributes(monsters, card)) return false;

    const occupiedIndexes = monsters
      .map((fieldCard, slotIndex) => (fieldCard ? slotIndex : -1))
      .filter((slotIndex) => slotIndex >= 0);

    const selectedTributes = (game?.selectedTributes || []).filter((slotIndex) =>
      Boolean(monsters[slotIndex])
    );
    const selectedValue = getSelectedTributeValue(monsters, selectedTributes, card);
    if (selectedValue === required) {
      return !monsters[index] || selectedTributes.includes(index);
    }
    if (occupiedIndexes.length === monsters.length && card?.id !== HORAKHTY_ID) {
      return Boolean(monsters[index]);
    }
    return !monsters[index] || Boolean(monsters[index]);
  }

  function getMonsterZoneDropTarget(clientX, clientY, card = null) {
    const hovered = document.elementFromPoint(clientX, clientY);
    if (card?.id === 'm-lava-golem') {
      if (!hovered || !boardRef.current?.contains(hovered)) return null;
      return {
        who: 'board',
        kind: 'lava-golem-board',
        index: 0,
        zoneKey: 'lava-golem-board'
      };
    }
    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset.zone.match(/^me-mon-(\d+)$/);
    if (!targetMatch) return null;
    const index = Number(targetMatch[1]);
    if (!isValidMonsterDropIndex(index, card)) return null;
    return {
      who: 'me',
      kind: 'mon',
      index,
      zoneKey: `me-mon-${index}`
    };
  }

  function clearHandHoldPending() {
    if (handHoldTimerRef.current) {
      window.clearTimeout(handHoldTimerRef.current);
      handHoldTimerRef.current = 0;
    }
    handHoldPendingRef.current = null;
  }

  async function closeHandHoldPreview() {
    if (!handHoldPreview || handHoldClosingRef.current) return;
    handHoldClosingRef.current = true;
    const floatingCard = handHoldCardRef.current;
    const panelEl = handHoldPanelRef.current;
    const handContainer = wrapRef.current?.querySelector('[data-js="hand-me"]');
    const targetCardEl = handContainer?.querySelector(
      `[data-hand="${handHoldPreview.handIndex}"]`
    ) || handContainer?.querySelector(`[data-id="${handHoldPreview.instanceId}"]`);
    const reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (
      !reduceMotion
      && floatingCard
      && targetCardEl
      && typeof floatingCard.animate === 'function'
    ) {
      const fromRect = floatingCard.getBoundingClientRect();
      const toRect = targetCardEl.getBoundingClientRect();
      if (fromRect.width && fromRect.height && toRect.width && toRect.height) {
        const dx = toRect.left + toRect.width / 2 - (fromRect.left + fromRect.width / 2);
        const dy = toRect.top + toRect.height / 2 - (fromRect.top + fromRect.height / 2);
        const scale = Math.min(toRect.width / fromRect.width, toRect.height / fromRect.height);
        const panelAnim = panelEl && typeof panelEl.animate === 'function'
          ? panelEl.animate(
            [
              { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
              { opacity: 0, transform: 'translate3d(-12px, 0, 0) scale(.94)' }
            ],
            { duration: 150, easing: 'ease-out', fill: 'forwards' }
          )
          : null;
        const cardAnim = floatingCard.animate(
          [
            { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
            { transform: `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`, opacity: 0.94 }
          ],
          { duration: 240, easing: 'cubic-bezier(.22,.72,.22,1)', fill: 'forwards' }
        );
        try {
          await Promise.all([
            cardAnim.finished,
            ...(panelAnim ? [panelAnim.finished] : [])
          ]);
        } catch {
          // ignore cancelled animation
        }
      }
    }
    handHoldClosingRef.current = false;
    setHandHoldPreview(null);
  }

  function startHandHoldPreview(event, card, handIndex, sourceElement) {
    if (event.button !== 0 || !card || !sourceElement) return;
    if (event.target.closest('.duel-field-monster__inspect, .duel-field-monster__position')) return;
    clearHandHoldPending();
    handHoldClosingRef.current = false;
    const pointerId = event.pointerId;
    handHoldPendingRef.current = {
      pointerId,
      card,
      handIndex,
      instanceId: card.instance_id,
      startX: event.clientX,
      startY: event.clientY
    };
    handHoldTimerRef.current = window.setTimeout(() => {
      const pending = handHoldPendingRef.current;
      if (!pending || pending.pointerId !== pointerId) return;
      clearHandHoldPending();
      if (attackPointerRef.current?.pointerId === pointerId) {
        attackPointerRef.current = null;
        setAttackDrag(null);
      }
      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 260);
      setHandHoldPreview({
        card: pending.card,
        instanceId: pending.instanceId,
        handIndex: pending.handIndex,
        pointerId
      });
    }, 170);
  }

  function startMonsterDragPointer(event, card, source) {
    if (
      event.button !== 0
      || !source
      || !canDragMonsterCard(card)
      || event.target.closest('.duel-field-monster__inspect, .duel-field-monster__position')
    ) return false;

    setSpellDropChoice(null);
    setMonsterDropChoice(null);
    attackPointerRef.current = {
      kind: 'monster-place',
      pointerId: event.pointerId,
      sourceInstanceId: card.instance_id,
      card,
      sourceRect: source.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      active: false
    };
    return true;
  }

  function startSpellTrapDragPointer(event, card, source) {
    if (
      event.button !== 0
      || !source
      || !canDragSpellTrapCard(card)
      || event.target.closest('.duel-field-monster__inspect, .duel-field-monster__position')
    ) return false;

    setSpellDropChoice(null);
    setMonsterDropChoice(null);
    attackPointerRef.current = {
      kind: 'spell-trap-place',
      pointerId: event.pointerId,
      sourceInstanceId: card.instance_id,
      card,
      sourceRect: source.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      active: false
    };
    return true;
  }

  function startEffectTargetPointer(event, card, source, who = null, kind = null) {
    const pendingEffectSource = Boolean(
      game?.effectMode === 'targeted-effect'
      && !['m-night-assailant', 'm-crass-clown', 's-emergency-provisions', 's-twin-twisters', 's-dicephoon'].includes(
        game.pendingDecision?.effect_card_id
      )
      && DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect?.targetMode)
      && game.pendingEffect.sourceInstanceId
      && card?.instance_id === game.pendingEffect.sourceInstanceId
    );
    const directHandTargetSpell = canDragTargetSpell(card);
    const directSetTargetSpell = canDragSetTargetSpell(card, who, kind);
    const directTargetSpell = directHandTargetSpell || directSetTargetSpell;
    if (
      event.button !== 0
      || !source
      || (!pendingEffectSource && !directTargetSpell)
      || event.target.closest('.duel-field-monster__inspect, .duel-field-monster__position')
    ) return false;

    attackPointerRef.current = {
      kind: directTargetSpell ? 'targeted-spell' : 'effect-target',
      pointerId: event.pointerId,
      sourceInstanceId: card.instance_id,
      card,
      fromHand: directHandTargetSpell,
      pendingEffect: directTargetSpell
        ? getEffectTargetFallback(card.instance_id)
        : game.pendingEffect,
      sourceRect: source.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      active: false
    };
    return true;
  }

  function canMonsterChangeBattlePosition(card) {
    if (
      !card
      || !game?.authoritative
      || game.turn !== 'me'
      || !isMainPhase(game.phaseIndex)
      || game.busy
      || game.over
      || game.pendingBattle?.awaitingResolution
      || game.pendingEffect
      || game.pendingDecision
      || Boolean(monsterDropChoice)
      || Boolean(spellDropChoice)
      || game.chain?.status !== 'closed'
      || (card.summonedTurn === game.turnCount && !card.allowPositionChangeOnSummonTurn)
      || card.flipSummonedTurn === game.turnCount
      || card.positionChangedTurn === game.turnCount
      || game.attacked?.me?.includes(card.instance_id)
      || isMonsterEquippedWithNibelung(game, card)
    ) return false;
    return true;
  }

  function isPositionChangeDragLocked(pointer, clientY) {
    if (pointer.currentPosition === 'defense') {
      const maxUpY = Math.min(
        pointer.startY - 28,
        (pointer.sourceRect?.top ?? pointer.startY) + 10
      );
      return clientY <= maxUpY;
    }
    const minDownY = Math.max(
      pointer.startY + 28,
      (pointer.sourceRect?.bottom ?? pointer.startY) - 10
    );
    return clientY >= minDownY;
  }

  function handleAttackPointerDown(event, who, kind, index, card) {
    if (event.button !== 0) return;
    const sourceElement = event.currentTarget.querySelector('.duel-field-monster, .card');
    if (startEffectTargetPointer(event, card, sourceElement, who, kind)) return;

    const canLegallyAttackNow = Boolean(
      who === 'me'
      && kind === 'mon'
      && card
      && game?.turn === 'me'
      && game.phaseIndex === 3
      && !game.busy
      && !game.over
      && !game.pendingBattle?.awaitingResolution
      && !game.pendingEffect
      && game.chain?.status === 'closed'
      && !game.attacked.me.includes(card.instance_id)
      && getLegalActions(game).some((action) =>
        action.type === 'attack' && action.attackerIndex === index
      )
      && !event.target.closest(
        '.duel-field-monster__inspect, .duel-field-monster__position'
      )
    );
    if (canLegallyAttackNow) {
      const source = event.currentTarget.querySelector('.duel-field-monster');
      if (!source) return;
      attackPointerRef.current = {
        pointerId: event.pointerId,
        attackerIndex: index,
        attackerInstanceId: card.instance_id,
        sourceRect: source.getBoundingClientRect(),
        startX: event.clientX,
        startY: event.clientY,
        active: false
      };
      return;
    }

    if (
      who === 'me'
      && kind === 'mon'
      && canMonsterChangeBattlePosition(card)
      && !event.target.closest(
        '.duel-field-monster__inspect, .duel-field-monster__position'
      )
    ) {
      const source = event.currentTarget.querySelector('.duel-field-monster, .card');
      if (!source) return;
      attackPointerRef.current = {
        kind: 'position-change',
        pointerId: event.pointerId,
        zoneIndex: index,
        sourceInstanceId: card.instance_id,
        card,
        currentPosition: card.faceDown ? 'defense' : (card.position || 'attack'),
        positionActionType: card.faceDown ? 'flip_summon' : 'change_position',
        sourceRect: source.getBoundingClientRect(),
        startX: event.clientX,
        startY: event.clientY,
        active: false
      };
      return;
    }

    if (
      who !== 'me'
      || kind !== 'mon'
      || !card
      || game?.turn !== 'me'
      || game.busy
      || game.over
      || game.pendingBattle?.awaitingResolution
      || game.pendingEffect
      || game.chain?.status !== 'closed'
      || event.target.closest(
        '.duel-field-monster__inspect, .duel-field-monster__position'
      )
    ) return;

    const source = event.currentTarget.querySelector('.duel-field-monster, .card');
    if (!source) return;
    attackPointerRef.current = {
      kind: 'blocked-attack',
      pointerId: event.pointerId,
      attackerIndex: index,
      attackerInstanceId: card.instance_id,
      card,
      sourceRect: source.getBoundingClientRect(),
      startX: event.clientX,
      startY: event.clientY,
      active: false
    };
  }

  function emitPvpDragArrow({
    active,
    sourceKind = null,
    sourceIndex = null,
    sourceInstanceId = null,
    targetZoneKey = null,
    directTarget = false,
    clientX = null,
    clientY = null
  }) {
    const socket = pvpWsSocketRef.current;
    if (game?.mode !== 'pvp' || !matchId || !socket?.isOpen?.()) return;
    if (!active) {
      if (!lastDragArrowActiveRef.current) return;
      lastDragArrowActiveRef.current = false;
      lastDragArrowEmitRef.current = 0;
      socket.sendJson({
        type: 'duel_drag_arrow',
        match_id: matchId,
        active: false
      });
      return;
    }
    const now = performance.now();
    if (lastDragArrowActiveRef.current && now - lastDragArrowEmitRef.current < 45) return;
    const boardRect = boardRef.current?.getBoundingClientRect();
    const normX = boardRect?.width && clientX != null
      ? (clientX - boardRect.left) / boardRect.width
      : null;
    const normY = boardRect?.height && clientY != null
      ? (clientY - boardRect.top) / boardRect.height
      : null;
    lastDragArrowEmitRef.current = now;
    lastDragArrowActiveRef.current = true;
    socket.sendJson({
      type: 'duel_drag_arrow',
      match_id: matchId,
      active: true,
      source_kind: sourceKind,
      source_index: Number.isInteger(sourceIndex) ? sourceIndex : null,
      source_instance_id: sourceInstanceId || null,
      target_zone_key: targetZoneKey || null,
      direct_target: Boolean(directTarget),
      norm_x: normX,
      norm_y: normY
    });
  }

  function handleAttackPointerMove(event) {
    const pendingHold = handHoldPendingRef.current;
    if (
      pendingHold
      && pendingHold.pointerId === event.pointerId
      && Math.hypot(event.clientX - pendingHold.startX, event.clientY - pendingHold.startY) >= 8
    ) {
      clearHandHoldPending();
    }
    const pointer = attackPointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    const deltaX = event.clientX - pointer.startX;
    const deltaY = event.clientY - pointer.startY;
    if (!pointer.active && Math.hypot(deltaX, deltaY) < 8) return;

    if (!pointer.active) {
      pointer.active = true;
      suppressAttackClickRef.current = true;
      try {
        wrapRef.current?.setPointerCapture(event.pointerId);
      } catch (error) {
        console.warn('Không thể giữ con trỏ trong lúc kéo chọn mục tiêu:', error);
      }
    }

    if (pointer.kind === 'spell-trap-place' || pointer.kind === 'monster-place') {
      const target = pointer.kind === 'monster-place'
        ? getMonsterZoneDropTarget(
          event.clientX,
          event.clientY,
          pointer.card
        )
        : getSpellTrapZoneDropTarget(
          event.clientX,
          event.clientY,
          pointer.card
        );
      setAttackDrag({
        ...pointer,
        clientX: event.clientX,
        clientY: event.clientY,
        targetZoneKey: target?.zoneKey || null,
        directTarget: false
      });
      event.preventDefault();
      return;
    }

    if (['effect-target', 'targeted-spell', 'equip-spell'].includes(pointer.kind)) {
      const target = pointer.kind === 'equip-spell'
        ? getEquipSpellDropTarget(
          event.clientX,
          event.clientY,
          pointer.sourceInstanceId
        )
        : getEffectDropTarget(
          event.clientX,
          event.clientY,
          pointer.pendingEffect
        ) || (
          pointer.kind === 'targeted-spell'
          && pointer.fromHand
          && pointer.card?.id === 's-shrink'
            ? getSpellTrapZoneDropTarget(event.clientX, event.clientY, pointer.card)
            : null
        );
      setAttackDrag({
        ...pointer,
        clientX: event.clientX,
        clientY: event.clientY,
        targetZoneKey: target?.zoneKey || null,
        directTarget: false
      });
      emitPvpDragArrow({
        active: true,
        sourceKind: pointer.kind === 'equip-spell' || pointer.fromHand ? 'hand' : 'st',
        sourceInstanceId: pointer.sourceInstanceId,
        targetZoneKey: target?.zoneKey || null,
        directTarget: false,
        clientX: event.clientX,
        clientY: event.clientY
      });
      event.preventDefault();
      return;
    }

    if (pointer.kind === 'position-change') {
      const source = boardRef.current?.querySelector(
        `[data-zone="me-mon-${pointer.zoneIndex}"] .duel-field-monster, [data-zone="me-mon-${pointer.zoneIndex}"] .card`
      );
      if (source) pointer.sourceRect = source.getBoundingClientRect();
      const attackIntent = !pointer.card?.faceDown && pointer.card?.position !== 'defense'
        ? getOpponentAttackDropIntent(event.clientX, event.clientY, false)
        : null;
      const positionSwitchLocked = !attackIntent && isPositionChangeDragLocked(pointer, event.clientY);
      setAttackDrag({
        ...pointer,
        clientX: event.clientX,
        clientY: event.clientY,
        targetZoneKey: attackIntent?.zoneKey || null,
        directTarget: Boolean(attackIntent?.direct),
        positionSwitchLocked
      });
      if (attackIntent) {
        emitPvpDragArrow({
          active: true,
          sourceKind: 'mon',
          sourceIndex: pointer.zoneIndex,
          sourceInstanceId: pointer.sourceInstanceId,
          targetZoneKey: attackIntent?.zoneKey || null,
          directTarget: Boolean(attackIntent?.direct),
          clientX: event.clientX,
          clientY: event.clientY
        });
      }
      event.preventDefault();
      return;
    }

    if (pointer.kind === 'blocked-attack') {
      const source = boardRef.current?.querySelector(
        `[data-zone="me-mon-${pointer.attackerIndex}"] .duel-field-monster, [data-zone="me-mon-${pointer.attackerIndex}"] .card`
      );
      if (source) pointer.sourceRect = source.getBoundingClientRect();
      const attackIntent = getOpponentAttackDropIntent(event.clientX, event.clientY, false);
      setAttackDrag({
        ...pointer,
        clientX: event.clientX,
        clientY: event.clientY,
        targetZoneKey: attackIntent?.zoneKey || null,
        directTarget: Boolean(attackIntent?.direct)
      });
      event.preventDefault();
      return;
    }

    const source = boardRef.current?.querySelector(
      `[data-zone="me-mon-${pointer.attackerIndex}"] .duel-field-monster`
    );
    if (source) pointer.sourceRect = source.getBoundingClientRect();
    const target = getAttackDropTarget(
      event.clientX,
      event.clientY,
      pointer.attackerIndex
    );
    const nextDrag = {
      ...pointer,
      clientX: event.clientX,
      clientY: event.clientY,
      targetZoneKey: target?.zoneKey || null,
      directTarget: Boolean(target?.direct),
      defenderIndex: target?.defenderIndex
    };
    setAttackDrag(nextDrag);
    emitPvpDragArrow({
      active: true,
      sourceKind: 'mon',
      sourceIndex: pointer.attackerIndex,
      sourceInstanceId: pointer.attackerInstanceId,
      targetZoneKey: target?.zoneKey || null,
      directTarget: Boolean(target?.direct),
      clientX: event.clientX,
      clientY: event.clientY
    });
    event.preventDefault();
  }

  function clearAttackPointer(pointerId) {
    attackPointerRef.current = null;
    suppressAttackClickRef.current = false;
    setAttackDrag(null);
    emitPvpDragArrow({ active: false });
    if (pointerId != null && wrapRef.current?.hasPointerCapture(pointerId)) {
      wrapRef.current.releasePointerCapture(pointerId);
    }
  }

  function handleAttackPointerUp(event) {
    if (handHoldPendingRef.current?.pointerId === event.pointerId) {
      clearHandHoldPending();
    }
    if (handHoldPreview && handHoldPreview.pointerId === event.pointerId) {
      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 80);
      closeHandHoldPreview();
      return;
    }
    const pointer = attackPointerRef.current;
    if (!pointer || pointer.pointerId !== event.pointerId) return;
    const activeDrag = pointer.active;
    if (pointer.kind === 'monster-place') {
      const target = activeDrag
        ? getMonsterZoneDropTarget(
          event.clientX,
          event.clientY,
          pointer.card
        )
        : null;
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (!target) return;

      if (pointer.card?.id === 'm-lava-golem') {
        if (!canSummonLavaGolemFromHand(game, pointer.card)) return;
        dispatch({ type: 'uiClearSelection' });
        setLavaGolemSelectedIds([]);
        setLavaGolemPrompt({
          sourceInstanceId: pointer.sourceInstanceId,
          card: pointer.card
        });
        return;
      }

      if (CHAOS_SUMMON_MONSTER_IDS.has(pointer.card?.id)) {
        if (!canSummonChaosMonsterFromHand(game, pointer.card)) return;
        dispatch({ type: 'uiClearSelection' });
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: pointer.sourceInstanceId,
            card: pointer.card,
            targetMode: 'grave-chaos-emperor',
            minTargets: 2,
            maxTargets: 2,
            summonZoneIndex: target.index
          }
        });
        return;
      }

      const monsters = game?.field?.me?.mon || [];
      const required = getRequiredTributes(pointer.card);
      const validCombinations = getValidTributeCombinations(monsters, pointer.card);
      let tributeIndexes = [];
      if (required > 0) {
        const preselected = (game?.selectedTributes || []).filter((slotIndex) =>
          Boolean(monsters[slotIndex])
        );
        const preselectedValue = getSelectedTributeValue(monsters, preselected, pointer.card);
        if (preselectedValue === required) {
          tributeIndexes = preselected;
        } else if (validCombinations.length === 1) {
          tributeIndexes = validCombinations[0];
        } else {
          tributeIndexes = [];
          let accumulatedValue = 0;
          for (const slotIndex of preselected) {
            const slotValue = getTributeValue(monsters[slotIndex], pointer.card, required);
            if (accumulatedValue + slotValue <= required) {
              tributeIndexes.push(slotIndex);
              accumulatedValue += slotValue;
            }
          }
          if (
            monsters[target.index]
            && !tributeIndexes.includes(target.index)
          ) {
            const targetValue = getTributeValue(monsters[target.index], pointer.card, required);
            if (accumulatedValue + targetValue <= required) {
              tributeIndexes.push(target.index);
            } else if (targetValue === required) {
              tributeIndexes = [target.index];
            }
          }
        }
      }

      dispatch({ type: 'uiClearSelection' });
      setMonsterDropChoice({
        instanceId: pointer.sourceInstanceId,
        card: pointer.card,
        zoneIndex: target.index,
        tributeIndexes
      });
      return;
    }

    if (pointer.kind === 'spell-trap-place') {
      const target = activeDrag
        ? getSpellTrapZoneDropTarget(
          event.clientX,
          event.clientY,
          pointer.card
        )
        : null;
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (!target) return;

      dispatch({ type: 'uiClearSelection' });
      if (pointer.card?.type === 'trap') {
        setPendingHandPlacementId(pointer.sourceInstanceId);
        sendServerAction({
          type: 'set_card',
          instance_id: pointer.sourceInstanceId,
          zone_index: target.index
        });
        return;
      }
      if (pointer.card?.type === 'spell') {
        const immediateDropSpells = new Set([
          's-graceful-dice',
          's-dicephoon',
          's-dice-of-destiny'
        ]);
        if (pointer.card.id === 's-shrink') {
          setPendingHandPlacementId(pointer.sourceInstanceId);
          sendServerAction({
            type: 'set_card',
            instance_id: pointer.sourceInstanceId,
            zone_index: target.index
          });
        } else if (
          pointer.card.spellType === 'Tức Thời'
          && !immediateDropSpells.has(pointer.card.id)
        ) {
          setSpellDropChoice({
            instanceId: pointer.sourceInstanceId,
            card: pointer.card,
            zoneIndex: target.index
          });
        } else {
          activateSpellFromHand(
            pointer.card,
            target.kind === 'field' ? null : target.index
          );
        }
      }
      return;
    }

    if (pointer.kind === 'equip-spell') {
      const target = activeDrag
        ? getEquipSpellDropTarget(
          event.clientX,
          event.clientY,
          pointer.sourceInstanceId
        )
        : null;
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (!target) return;

      sendServerAction({
        type: 'activate_effect',
        source_instance_id: pointer.sourceInstanceId,
        effect_id: 'activate',
        target_instance_ids: [target.instanceId]
      });
      return;
    }

    if (['effect-target', 'targeted-spell'].includes(pointer.kind)) {
      const effectTarget = activeDrag
        ? getEffectDropTarget(
          event.clientX,
          event.clientY,
          pointer.pendingEffect
        )
        : null;
      const setTarget = activeDrag
        && !effectTarget
        && pointer.kind === 'targeted-spell'
        && pointer.fromHand
        && pointer.card?.id === 's-shrink'
        ? getSpellTrapZoneDropTarget(event.clientX, event.clientY, pointer.card)
        : null;
      const target = effectTarget || setTarget;
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (!target) return;

      if (setTarget) {
        dispatch({ type: 'uiClearSelection' });
        setPendingHandPlacementId(pointer.sourceInstanceId);
        sendServerAction({
          type: 'set_card',
          instance_id: pointer.sourceInstanceId,
          zone_index: setTarget.index
        });
        return;
      }

      if (pointer.kind === 'targeted-spell') {
        sendServerAction({
          type: 'activate_effect',
          source_instance_id: pointer.sourceInstanceId,
          effect_id: 'activate',
          target_instance_ids: [target.instanceId]
        }, pointer.pendingEffect);
        return;
      }

      const alreadySelected = game.selectedTargets.includes(target.instanceId);
      const nextTargetIds = alreadySelected
        ? game.selectedTargets.filter((targetId) => targetId !== target.instanceId)
        : game.pendingEffect.singleTarget
          ? [target.instanceId]
          : [...game.selectedTargets, target.instanceId];
      dispatch({ type: 'uiToggleTarget', instanceId: target.instanceId });

      const maxTargets = game.pendingEffect.maxTargets;
      const minTargets = game.pendingEffect.minTargets ?? 1;
      if (
        !alreadySelected
        && nextTargetIds.length >= minTargets
        && (
          game.pendingEffect.singleTarget
          || maxTargets === 1
          || Number.isInteger(maxTargets) && nextTargetIds.length >= maxTargets
        )
      ) {
        handleAction({
          type: 'resolveSelectedEffect',
          targetInstanceIds: nextTargetIds
        });
      }
      return;
    }

    if (pointer.kind === 'position-change') {
      const attackIntent = activeDrag
        && !pointer.card?.faceDown
        && pointer.card?.position !== 'defense'
        ? getOpponentAttackDropIntent(event.clientX, event.clientY, false)
        : null;
      const draggedInTargetDirection = activeDrag
        && !attackIntent
        && isPositionChangeDragLocked(pointer, event.clientY);
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (attackIntent) {
        triggerBlockedAttackBubble(pointer.sourceInstanceId, pointer.card);
        return;
      }
      if (!draggedInTargetDirection) return;

      sendServerAction({
        type: pointer.positionActionType || 'change_position',
        instance_id: pointer.sourceInstanceId
      });
      return;
    }

    if (pointer.kind === 'blocked-attack') {
      const attackIntent = activeDrag
        ? getOpponentAttackDropIntent(event.clientX, event.clientY, true)
        : null;
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (attackIntent) {
        triggerBlockedAttackBubble(pointer.attackerInstanceId, pointer.card);
      }
      return;
    }

    const target = activeDrag
      ? getAttackDropTarget(
        event.clientX,
        event.clientY,
        pointer.attackerIndex
      )
      : null;
    clearAttackPointer(event.pointerId);
    if (!activeDrag) return;

    suppressAttackClickRef.current = true;
    window.setTimeout(() => {
      suppressAttackClickRef.current = false;
    }, 0);
    if (!target) return;

    const defenderId = target.direct
      ? null
      : game.field.opp.mon[target.defenderIndex]?.instance_id;
    sendServerAction({
      type: 'attack',
      attacker_instance_id: pointer.attackerInstanceId,
      defender_instance_id: defenderId
    });
  }

  function handleAttackClickCapture(event) {
    if (!suppressAttackClickRef.current) return;
    suppressAttackClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  function handleBlankClick(event) {
    if (!(event.target instanceof Element)) return;
    if (
      event.target.closest(
        'button, a, input, select, textarea, [role="button"], [role="dialog"], [data-zone], [data-hand], .card'
      )
    ) {
      return;
    }
    if (spellDropChoice) setSpellDropChoice(null);
    if (monsterDropChoice) setMonsterDropChoice(null);
    if (game?.selected != null) dispatch({ type: 'uiDeselectCard' });
  }

  async function preloadCardArtworkImage(card, timeoutMs = 450) {
    if (!card || typeof Image !== 'function') return;
    const rawSrc = card.image || getDuelCardArtwork(card).src;
    if (!rawSrc || rawSrc.startsWith('data:')) return;
    const resolvedSrc = rawSrc.startsWith('assets/') ? `/${rawSrc}` : rawSrc;
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = window.setTimeout(done, timeoutMs);
      const image = new Image();
      image.onload = () => {
        window.clearTimeout(timer);
        if (typeof image.decode === 'function') {
          image.decode().then(done, done);
        } else {
          done();
        }
      };
      image.onerror = () => {
        window.clearTimeout(timer);
        done();
      };
      image.src = resolvedSrc;
      if (image.complete && image.naturalWidth > 0) {
        window.clearTimeout(timer);
        done();
      }
    });
  }

  async function animateBoardArrow({
    sourceElement,
    targetElement,
    directTarget = false,
    directTargetSide = null,
    targetZoneKey = null,
    durationMs = 600
  }) {
    const reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || !sourceElement || !targetElement) return;

    const sourceRect = sourceElement.getBoundingClientRect();
    const targetRect = targetElement.getBoundingClientRect();
    const end = {
      x: targetRect.left + targetRect.width / 2,
      y: targetRect.top + targetRect.height / 2
    };
    const startPoint = getAttackArrowStart(sourceRect, end.x, end.y);
    const travelDurationMs = Math.min(280, Math.round(durationMs * 0.52));
    const holdDurationMs = Math.max(180, durationMs - travelDurationMs);
    await new Promise((resolve) => {
      const startTime = performance.now();
      const step = (now) => {
        const progress = travelDurationMs > 0
          ? Math.min(1, Math.max(0, (now - startTime) / travelDurationMs))
          : 1;
        const eased = 1 - Math.pow(1 - progress, 2);
        const currentEnd = {
          x: startPoint.x + (end.x - startPoint.x) * eased,
          y: startPoint.y + (end.y - startPoint.y) * eased
        };
        setAiAttackArrow({
          start: startPoint,
          end: currentEnd,
          directTarget: directTarget && progress >= 0.92,
          directTargetSide,
          targetZoneKey: progress >= 0.92 ? targetZoneKey : null
        });
        if (progress < 1) {
          window.requestAnimationFrame(step);
        } else {
          window.setTimeout(resolve, holdDurationMs);
        }
      };
      window.requestAnimationFrame(step);
    });
  }

  async function showEffectTargetArrow({
    sourceSide = 'opp',
    sourceInstanceId,
    targetInstanceIds = [],
    sourceGame = game,
    durationMs = 640
  }) {
    if (!sourceGame?.field || !targetInstanceIds?.length) return;
    let sourceZone = null;
    if (sourceInstanceId) {
      const monIdx = sourceGame.field[sourceSide]?.mon?.findIndex(
        (card) => card?.instance_id === sourceInstanceId
      ) ?? -1;
      if (monIdx >= 0) {
        sourceZone = boardRef.current?.querySelector(`[data-zone="${sourceSide}-mon-${monIdx}"]`);
      }
      if (!sourceZone) {
        const stIdx = sourceGame.field[sourceSide]?.st?.findIndex(
          (card) => card?.instance_id === sourceInstanceId
        ) ?? -1;
        if (stIdx >= 0) {
          sourceZone = boardRef.current?.querySelector(`[data-zone="${sourceSide}-st-${stIdx}"]`);
        }
      }
      if (!sourceZone && sourceGame.field[sourceSide]?.fieldZone?.[0]?.instance_id === sourceInstanceId) {
        sourceZone = boardRef.current?.querySelector(`[data-field-zone="${sourceSide}"]`);
      }
    }
    const sourceElement = sourceZone?.querySelector('.duel-field-monster, .card')
      || (sourceSide === 'opp'
        ? wrapRef.current?.querySelector('[data-js="hand-opp"] .hand__opponent-list .card:last-child')
        : null);
    if (!sourceElement) return;

    for (const targetId of targetInstanceIds) {
      let targetZone = null;
      for (const side of ['me', 'opp']) {
        const monIdx = sourceGame.field[side]?.mon?.findIndex(
          (card) => card?.instance_id === targetId
        ) ?? -1;
        if (monIdx >= 0) {
          targetZone = boardRef.current?.querySelector(`[data-zone="${side}-mon-${monIdx}"]`);
          break;
        }
        const stIdx = sourceGame.field[side]?.st?.findIndex(
          (card) => card?.instance_id === targetId
        ) ?? -1;
        if (stIdx >= 0) {
          targetZone = boardRef.current?.querySelector(`[data-zone="${side}-st-${stIdx}"]`);
          break;
        }
        if (sourceGame.field[side]?.fieldZone?.[0]?.instance_id === targetId) {
          targetZone = boardRef.current?.querySelector(`[data-field-zone="${side}"]`);
          break;
        }
      }
      const targetElement = targetZone?.querySelector('.duel-field-monster, .card') || targetZone;
      if (!targetElement) continue;
      await animateBoardArrow({
        sourceElement,
        targetElement,
        targetZoneKey: targetZone?.dataset?.zone || null,
        durationMs
      });
    }
  }

  async function showAttackDeclarationArrow({
    attackerSide = 'opp',
    attackerInstanceId,
    defenderInstanceId = null,
    sourceGame = game,
    durationMs = 380
  }) {
    if (!sourceGame?.field || !attackerInstanceId) return;
    const defenderSide = attackerSide === 'me' ? 'opp' : 'me';
    const attackerIndex = sourceGame.field[attackerSide].mon.findIndex(
      (card) => card?.instance_id === attackerInstanceId
    );
    if (attackerIndex < 0) return;

    const attackerZone = boardRef.current?.querySelector(
      `[data-zone="${attackerSide}-mon-${attackerIndex}"]`
    );
    const defenderIndex = defenderInstanceId
      ? sourceGame.field[defenderSide].mon.findIndex(
        (card) => card?.instance_id === defenderInstanceId
      )
      : -1;
    const targetZone = defenderIndex >= 0
      ? boardRef.current?.querySelector(
        `[data-zone="${defenderSide}-mon-${defenderIndex}"]`
      )
      : null;
    const targetProfile = defenderInstanceId
      ? null
      : wrapRef.current?.querySelector(`[data-js="pinfo-${defenderSide}"]`);

    const attackerVisual = attackerZone?.querySelector('.duel-field-monster');
    const targetVisual = targetProfile || targetZone?.querySelector(
      '.duel-field-monster, .card'
    );
    await animateBoardArrow({
      sourceElement: attackerVisual,
      targetElement: targetVisual,
      directTarget: Boolean(targetProfile),
      directTargetSide: targetProfile ? defenderSide : null,
      targetZoneKey: targetZone?.dataset?.zone || null,
      durationMs
    });
  }

  async function playTransientNegateAttackChain({
    previousGame,
    nextGame,
    attackerSide,
    attackerInstanceId
  }) {
    const chainEntry = shouldPlayTransientNegateAttackChain(
      previousGame,
      nextGame,
      attackerSide,
      attackerInstanceId
    );
    if (!chainEntry) return false;
    setTransientAttackLockChains([chainEntry]);
    setAttackLockChainLayerActive(true);
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    return true;
  }

  async function playBattleMotionForAction(
    action,
    previousGame,
    updatedGame,
    attackerSide = 'me',
    animatePendingBattle = false,
    skipArrow = false,
    onImpact = null
  ) {
    const magicCylinderRedirect = getMagicCylinderRedirect(
      previousGame,
      updatedGame,
      action
    );
    if (
      !['attack', 'resolve_battle'].includes(action.type)
      && !magicCylinderRedirect
    ) return;
    if (
      updatedGame.chain?.status === 'open'
      || (
        action.type === 'attack'
        && updatedGame.pendingBattle?.awaitingResolution
        && !animatePendingBattle
        && !magicCylinderRedirect
      )
    ) return;
    attackerSide = magicCylinderRedirect?.attackerSide || attackerSide;
    const lacoodaNegation = !magicCylinderRedirect
      ? getLacoodaBattleNegation(previousGame, updatedGame, attackerSide)
      : null;
    if (lacoodaNegation) {
      const lacoodaZone = boardRef.current?.querySelector(
        `[data-zone="${lacoodaNegation.side}-mon-${lacoodaNegation.zoneIndex}"]`
      );
      if (lacoodaNegation.card?.faceDown === false) {
        const revealedMon = (previousGame.field?.[lacoodaNegation.side]?.mon || []).map(
          (card, idx) => (
            idx === lacoodaNegation.zoneIndex && card
              ? { ...card, ...lacoodaNegation.card, faceDown: false }
              : card
          )
        );
        dispatch({
          type: 'serverSync',
          game: {
            ...previousGame,
            busy: true,
            field: {
              ...previousGame.field,
              [lacoodaNegation.side]: {
                ...previousGame.field[lacoodaNegation.side],
                mon: revealedMon
              }
            }
          }
        });
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(resolve);
          });
        });
      }
      await playDuelEffectActivationGlow(lacoodaZone, 750);
      return;
    }
    const defenderSide = attackerSide === 'me' ? 'opp' : 'me';
    const attackerInstanceId = magicCylinderRedirect?.attackerInstanceId
      || (action.type === 'attack'
        ? action.attacker_instance_id
        : previousGame.pendingBattle?.attackerInstanceId);
    const defenderInstanceId = action.type === 'attack'
      ? action.defender_instance_id
      : previousGame.pendingBattle?.defenderInstanceId;
    const attackerIndex = previousGame.field[attackerSide].mon.findIndex(
      (card) => card?.instance_id === attackerInstanceId
    );
    if (attackerIndex < 0) return;
    const previousAttacker = previousGame.field[attackerSide].mon[attackerIndex];
    const updatedAttacker = updatedGame.field[attackerSide].mon.find(
      (card) => card?.instance_id === attackerInstanceId
    );
    const COUNTER_NEGATE_TRAP_IDS = new Set([
      't-dark-bribe',
      't-seven-tools-of-the-bandit',
      't-trap-jammer',
      't-solemn-judgment'
    ]);
    const counterTrapNegated = (previousGame.field[attackerSide]?.st || []).some(
      (previousTrap) =>
        previousTrap?.instance_id
        && previousTrap.faceDown
        && (
          (updatedGame.grave[attackerSide] || []).some(
            (graveCard) =>
              graveCard?.instance_id === previousTrap.instance_id
              && COUNTER_NEGATE_TRAP_IDS.has(graveCard.id)
          )
          || (updatedGame.field[attackerSide]?.st || []).some(
            (currentTrap) =>
              currentTrap?.instance_id === previousTrap.instance_id
              && !currentTrap.faceDown
              && COUNTER_NEGATE_TRAP_IDS.has(currentTrap.id)
          )
        )
    );
    const STAT_OR_BATTLE_MODIFIER_TRAP_IDS = new Set([
      't-skull-dice',
      's-divine-shield',
      's-ring-of-defense'
    ]);
    const resolveDefenderTrapCardId = (previousTrap) => {
      const fromField = (updatedGame.field[defenderSide]?.st || []).find(
        (card) => card?.instance_id === previousTrap.instance_id
      );
      const fromGrave = (updatedGame.grave[defenderSide] || []).find(
        (card) => card?.instance_id === previousTrap.instance_id
      );
      const fromBanished = (updatedGame.banished[defenderSide] || []).find(
        (card) => card?.instance_id === previousTrap.instance_id
      );
      return (fromField || fromGrave || fromBanished || previousTrap)?.id || '';
    };
    const defenderTrapActivated = !counterTrapNegated && (previousGame.field[defenderSide]?.st || []).some(
      (previousTrap) => {
        if (!previousTrap?.instance_id || !previousTrap.faceDown) return false;
        const resolvedCardId = resolveDefenderTrapCardId(previousTrap);
        if (STAT_OR_BATTLE_MODIFIER_TRAP_IDS.has(resolvedCardId)) return false;
        const flippedOnField = (updatedGame.field[defenderSide]?.st || []).some(
          (currentTrap) =>
            currentTrap?.instance_id === previousTrap.instance_id && !currentTrap.faceDown
        );
        const resolvedToGraveOrBanished = (updatedGame.grave[defenderSide] || []).some(
          (graveCard) => graveCard?.instance_id === previousTrap.instance_id
        ) || (updatedGame.banished[defenderSide] || []).some(
          (banishedCard) => banishedCard?.instance_id === previousTrap.instance_id
        );
        return flippedOnField || resolvedToGraveOrBanished;
      }
    );
    const updatedDefender = defenderInstanceId
      ? updatedGame.field[defenderSide].mon.find(
        (card) => card?.instance_id === defenderInstanceId
      )
      : null;
    const previousDefender = defenderInstanceId
      ? previousGame.field[defenderSide].mon.find(
        (card) => card?.instance_id === defenderInstanceId
      )
      : null;
    const noBattleImpactOnDefender = (
      updatedGame.lp.me === previousGame.lp.me
      && updatedGame.lp.opp === previousGame.lp.opp
      && (
        !defenderInstanceId
        || (
          Boolean(updatedDefender)
          && Boolean(updatedDefender.faceDown) === Boolean(previousDefender?.faceDown)
        )
      )
    );
    const ringOfDefenseTriggeredInStage = (updatedGame?.lastRingOfDefenseEvents || []).some(
      (entry) => Number(entry?.seq) > lastHandledRingOfDefenseSeqRef.current
    );
    const turtleBanishedInStage = (updatedGame?.banished?.[defenderSide] || []).some(
      (banishedCard) =>
        banishedCard?.id === 'm-electromagnetic-turtle'
        && (previousGame?.grave?.[defenderSide] || []).some(
          (graveCard) => graveCard?.instance_id === banishedCard.instance_id
        )
    );
    const battlePhaseEndedOnAttack = Boolean(
      previousGame?.phase === 'battle' && updatedGame?.phase === 'main2'
    );
    const attackCancelledBeforeDamage = Boolean(
      battlePhaseEndedOnAttack
      || turtleBanishedInStage
      || (
        !magicCylinderRedirect
        && !ringOfDefenseTriggeredInStage
        && (
        (
          updatedAttacker
          && isMonsterAttackLockedBySpellTrap(updatedGame, attackerSide, updatedAttacker)
        )
        || (
          updatedAttacker
          && updatedAttacker.position === 'defense'
          && previousAttacker?.position !== 'defense'
        )
        || (!updatedAttacker && (defenderTrapActivated || noBattleImpactOnDefender))
        || (defenderTrapActivated && noBattleImpactOnDefender)
        )
      )
    );
    if (attackCancelledBeforeDamage) {
      return;
    }

    const attackerZone = boardRef.current?.querySelector(
      `[data-zone="${attackerSide}-mon-${attackerIndex}"]`
    );
    const defenderIndex = defenderInstanceId
      ? previousGame.field[defenderSide].mon.findIndex(
        (card) => card?.instance_id === defenderInstanceId
      )
      : -1;
    const targetZone = !magicCylinderRedirect && defenderIndex >= 0
      ? boardRef.current?.querySelector(
        `[data-zone="${defenderSide}-mon-${defenderIndex}"]`
      )
      : null;
    const targetProfile = magicCylinderRedirect
      ? wrapRef.current?.querySelector(`[data-js="pinfo-${attackerSide}"]`)
      : defenderInstanceId
      ? null
      : wrapRef.current?.querySelector(`[data-js="pinfo-${defenderSide}"]`);

    if (attackerSide === 'opp' && !skipArrow) {
      const reduceMotion = window.matchMedia
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const attackerVisual = attackerZone?.querySelector('.duel-field-monster');
      const targetVisual = targetProfile || targetZone?.querySelector(
        '.duel-field-monster, .card'
      );
      if (!reduceMotion && attackerVisual && targetVisual) {
        const sourceRect = attackerVisual.getBoundingClientRect();
        const targetRect = targetVisual.getBoundingClientRect();
        const end = {
          x: targetRect.left + targetRect.width / 2,
          y: targetRect.top + targetRect.height / 2
        };
        setAiAttackArrow({
          start: getAttackArrowStart(sourceRect, end.x, end.y),
          end,
          directTarget: Boolean(targetProfile),
          directTargetSide: targetProfile ? (magicCylinderRedirect ? attackerSide : defenderSide) : null,
          targetZoneKey: targetZone?.dataset.zone || null
        });
        await new Promise((resolve) => window.setTimeout(resolve, 320));
        setAiAttackArrow(null);
      }
    }

    const shouldFlashShield = Boolean(
      (defenderSide === 'me' && (updatedGame?.battleDestructionProtection?.me || transientKuribohShield))
      || (defenderSide === 'opp' && (updatedGame?.battleDestructionProtection?.opp || transientKuribohShieldOpp))
    );
    const impactTimer = shouldFlashShield
      ? window.setTimeout(() => setKuribohImpactKey(Date.now()), 180)
      : 0;
    try {
      await playDuelBattleMotion({
        attackerZone,
        targetZone,
        targetProfile,
        board: boardRef.current,
        onImpact
      });
    } finally {
      if (impactTimer) window.clearTimeout(impactTimer);
    }
  }

  useEffect(() => {
    document.body.className = 'duel';
    document.title = 'Yugioh! DuelMonster';
    const background = document.querySelector('.bg-image');
    const backgroundImage = background && getComputedStyle(background).backgroundImage.match(/url\((['"]?)(.*?)\1\)/)?.[2];
    if (backgroundImage) {
      const probe = new Image();
      probe.addEventListener('load', () => document.body.classList.add('has-bg'), { once: true });
      probe.src = backgroundImage;
    }
    let cancelled = false;

    async function initialize() {
      if (!initializationPromiseRef.current) {
        initializationPromiseRef.current = (async () => {
          const params = new URLSearchParams(window.location.search);
          const mode = params.get('mode');
          const pvpMatchId = params.get('match_id');
          if (mode === 'pvp') {
            if (!pvpMatchId) {
              throw new Error('Thiếu mã trận đấu PvP. Hãy quay lại Đấu Trường.');
            }
            const [sessionResult, duelResult] = await Promise.all([
              requestDuelJson('/api/session'),
              getDuelState(pvpMatchId)
            ]);
            if (!sessionResult.user) {
              throw new Error('Không thể tải thông tin người chơi đang đăng nhập.');
            }
            return {
              ...duelResult,
              match: mergeDuelPlayerProfile(
                duelResult.match,
                sessionResult.user
              )
            };
          }
          const deckParameter = params.get('deck');
          let deckNumber = deckParameter === null ? null : Number(deckParameter);
          if (mode === 'ai' && (
            !Number.isInteger(deckNumber) || deckNumber < 1 || deckNumber > 10
          )) {
            throw new Error('Thông tin bộ bài được chọn không hợp lệ. Hãy quay lại Đấu Trường để chọn lại.');
          }
          if (deckNumber === null) {
            const deckResult = await requestDuelJson('/api/decks');
            deckNumber = deckResult.snapshot?.selected_deck_number;
          }
          if (!Number.isInteger(deckNumber) || deckNumber < 1 || deckNumber > 10) {
            throw new Error('Hãy chọn một bộ bài hợp lệ trước khi bắt đầu Duel.');
          }
          const [sessionResult, duelResult] = await Promise.all([
            requestDuelJson('/api/session'),
            requestDuelJson('/api/duel/start', {
              method: 'POST',
              body: JSON.stringify({ deck_number: deckNumber })
            })
          ]);
          if (!sessionResult.user) {
            throw new Error('Không thể tải thông tin người chơi đang đăng nhập.');
          }
          return {
            ...duelResult,
            match: mergeDuelPlayerProfile(
              duelResult.match,
              sessionResult.user
            )
          };
        })();
      }
      const result = await initializationPromiseRef.current;
      if (!cancelled) {
        lastSyncedVersionRef.current = Math.max(
          lastSyncedVersionRef.current,
          Number(result.match?.version || 1)
        );
        setMatchId(result.match.match_id);
        dispatch({ type: 'initialize', game: mapDuelMatch(result.match) });
      }
    }

    initialize().catch((error) => {
      console.error('Không thể khởi tạo trận đấu:', error);
      if (cancelled) return;
      setDuelInitError(error.message || 'Không thể khởi tạo trận đấu với bộ bài đã chọn.');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const hideDestroyedZones = (zones) => {
    const ids = (zones || [])
      .map((zone) => zone?.dataset?.cardInstanceId)
      .filter(Boolean);
    if (!ids.length) return;
    setDestroyedFieldIds((prev) => [...new Set([...prev, ...ids])]);
  };

  const createDuelStageSession = ({
    getDisplayedGame,
    setDisplayedGame,
    initialExodiaBaseline = null
  }) => {
    let exodiaBaseline = initialExodiaBaseline;
    const animatedTrapFlipIds = new Set();
    let hasActiveScarecrowChains = scarecrowAttackLockChains.length > 0;
    const isTrapCard = (card) =>
      String(card?.category || card?.type || '').toLowerCase() === 'trap';
    const isQuickPlaySpellCard = (card) => {
      const category = String(card?.category || card?.type || '').toLowerCase();
      const cardId = card?.id || card?.card_id || '';
      return category === 'spell' && (
        card?.spellType === 'Tức Thời'
        || card?.spell_type === 'Tức Thời'
        || [
          's-divine-shield',
          's-ring-of-defense',
          's-shrink',
          's-mystical-space-typhoon',
          's-emergency-provisions',
          's-reload',
          's-twin-twisters',
          's-graceful-dice',
          's-dicephoon',
          's-multiply',
          's-magical-dimension'
        ].includes(cardId)
      );
    };
    const isFlippableSpellTrapCard = (card) => {
      const cardId = card?.id || card?.card_id || '';
      return isTrapCard(card)
        || isQuickPlaySpellCard(card)
        || ['s-pot-of-greed', 's-card-of-sanctity', 's-card-destruction'].includes(cardId);
    };
    const findTrapZoneElement = (side, index) => boardRef.current
      ?.querySelector(`[data-zone="${side}-st-${index}"]`)
      ?.querySelector('.card');

    const syncDisplayedGame = (nextGame) => {
      dispatch({ type: 'serverSync', game: nextGame });
      setDisplayedGame(nextGame);
    };

    const maskExodiaOutcomeForVideo = (targetGame, fallbackBaseline = null) => {
      const baselineGame = exodiaBaseline || fallbackBaseline;
      if (!targetGame?.exodiaWinner || !baselineGame?.lp || !baselineGame?.field) {
        return targetGame;
      }
      const loserSide = targetGame.exodiaWinner === 'me' ? 'opp' : 'me';
      return {
        ...targetGame,
        lp: {
          ...targetGame.lp,
          [loserSide]: baselineGame.lp[loserSide]
        },
        field: {
          ...targetGame.field,
          [loserSide]: baselineGame.field[loserSide]
        },
        grave:
          targetGame.grave && baselineGame.grave
            ? {
                ...targetGame.grave,
                [loserSide]: baselineGame.grave[loserSide]
              }
            : targetGame.grave
      };
    };

    const animateFieldToHandReturns = async (previousGame, updatedGame) => {
      const returns = getFieldToHandReturns(previousGame, updatedGame);
      if (!returns.length) return false;

      await Promise.all(returns.map(async (item) => {
        const zone = boardRef.current?.querySelector(
          `[data-zone="${item.fromSide}-${item.zoneKind}-${item.fromIndex}"]`
        );
        const sourceElement = zone?.querySelector(
          '.duel-field-monster-motion, .duel-field-monster, .duel-spell-trap-motion, .card'
        ) || zone;
        if (!sourceElement) return;
        try {
          await playDuelFieldToHandReturnMotion({
            sourceElement,
            toSide: item.toSide
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng trả bài từ sân về tay:', error);
        }
      }));
      return true;
    };

    const animateControlTransfers = async (previousGame, updatedGame) => {
      const transfers = getTemporaryControlTransfers(previousGame, updatedGame);
      if (!transfers.length) return false;

      const sourceRects = transfers.map((transfer) => {
        const sourceZone = boardRef.current?.querySelector(
          `[data-zone="${transfer.fromSide}-mon-${transfer.fromIndex}"]`
        );
        const sourceCard = sourceZone?.querySelector(
          '.duel-field-monster-motion, .duel-field-monster, .card'
        );
        return {
          ...transfer,
          sourceRect: sourceCard?.getBoundingClientRect()
        };
      });
      const staged = stageTemporaryControlTransfers(previousGame, updatedGame);
      if (!staged) return false;

      syncDisplayedGame(staged.stageGame);
      await new Promise((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(resolve);
        });
      });

      await Promise.all(sourceRects.map(async (transfer) => {
        const targetZone = boardRef.current?.querySelector(
          `[data-zone="${transfer.toSide}-mon-${transfer.toIndex}"]`
        );
        try {
          await playDuelControlTransferMotion({
            sourceRect: transfer.sourceRect,
            targetZone,
            duration: DUEL_CONTROL_TRANSFER_DURATION_MS
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng chuyển quyền điều khiển quái thú:', error);
        }
      }));

      syncDisplayedGame(staged.finalGame);
      return true;
    };

    const playElmaGraveToHandReturn = async (previousGame, finalGame) => {
      const elmaCards = getElmaReturningCards(previousGame, finalGame);
      if (!elmaCards.length) {
        syncDisplayedGame(finalGame);
        return;
      }
      const inGraveGame = stageElmaInGraveyard(finalGame, elmaCards);
      if (inGraveGame) {
        syncDisplayedGame(inGraveGame);
        await new Promise((resolve) => {
          window.setTimeout(resolve, 280);
        });
      }
      syncDisplayedGame(finalGame);
      await new Promise((resolve) => {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(resolve);
        });
      });
      for (const elma of elmaCards) {
        const handContainer = wrapRef.current?.querySelector(
          `[data-js="hand-${elma.returnedToHandSide}"]`
        );
        const targetElement = elma.returnedToHandSide === 'me'
          ? (
            handContainer?.querySelector(`[data-id="${elma.instanceId}"]`)
            || Array.from(handContainer?.querySelectorAll('.card') || []).pop()
          )
          : Array.from(handContainer?.querySelectorAll('.hand__opponent-list .card, .card') || []).pop();
        if (targetElement) {
          try {
            await playDuelGraveToHandMotion({
              targetElement,
              side: elma.returnedToHandSide
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng Elma trở về tay từ Mộ:', error);
          }
        }
      }
    };

    const animateTrapFlipsBetweenGames = async (
      previousGame,
      nextGame,
      { activatedSourceIds = null, allowGraveTrapFlip = false } = {}
    ) => {
      if (!previousGame?.field || !nextGame?.field) return previousGame;
      const effectiveActivatedIds = new Set(
        [
          ...(activatedSourceIds || []),
          ...(previousGame.chain?.links || []).map((link) => link?.source_instance_id),
          ...(nextGame.chain?.links || []).map((link) => link?.source_instance_id)
        ].filter((id) => typeof id === 'string' && id)
      );
      const trapTransitions = [];
      for (const side of ['me', 'opp']) {
        (previousGame.field[side].st || []).forEach((previousCard, index) => {
          if (!previousCard?.instance_id || !previousCard.faceDown) return;
          const currentFieldCard = nextGame.field[side].st.find(
            (card) => card?.instance_id === previousCard.instance_id
          );
          const graveOrBanishedCard = (
            nextGame.grave[side].find(
              (card) => card?.instance_id === previousCard.instance_id
            )
            || nextGame.banished[side].find(
              (card) => card?.instance_id === previousCard.instance_id
            )
            || null
          );
          const canFlipFromGrave = Boolean(
            graveOrBanishedCard
            && !graveOrBanishedCard.faceDown
            && (
              effectiveActivatedIds.has(previousCard.instance_id)
              || allowGraveTrapFlip
            )
          );
          const resolvedCard = currentFieldCard && !currentFieldCard.faceDown
            ? currentFieldCard
            : graveOrBanishedCard && canFlipFromGrave
              ? graveOrBanishedCard
              : null;
          if (!resolvedCard || !isFlippableSpellTrapCard(resolvedCard)) return;
          const fallbackImage = getDuelCardArtwork(resolvedCard).fallback;
          trapTransitions.push({
            side,
            index,
            shouldAnimate: !animatedTrapFlipIds.has(previousCard.instance_id),
            card: {
              ...resolvedCard,
              image: resolvedCard.image || fallbackImage,
              faceDown: false,
              ...(currentFieldCard ? {} : { _transientPreview: true })
            }
          });
        });
      }
      if (!trapTransitions.length) return previousGame;

      let currentStageGame = previousGame;
      for (const { side, index, card, shouldAnimate } of trapTransitions) {
        animatedTrapFlipIds.add(card.instance_id);
        let committed = false;
        const commitFlippedCard = () => {
          if (committed) return;
          committed = true;
          const nextField = {
            me: { ...currentStageGame.field.me, st: currentStageGame.field.me.st.slice() },
            opp: { ...currentStageGame.field.opp, st: currentStageGame.field.opp.st.slice() }
          };
          nextField[side].st[index] = card;
          currentStageGame = {
            ...currentStageGame,
            busy: true,
            field: nextField
          };
          syncDisplayedGame(currentStageGame);
        };

        const sourceZone = shouldAnimate ? findTrapZoneElement(side, index) : null;
        if (!shouldAnimate || !sourceZone) {
          commitFlippedCard();
          continue;
        }

        const flippingId = card.instance_id;
        if (flippingId) {
          setTrapFlippingIds((prev) => [...new Set([...prev, flippingId])]);
        }
        try {
          await playDuelTrapActivationMotion({
            card,
            sourceZone,
            onFlipped: commitFlippedCard
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng lật bài Bẫy:', error);
        } finally {
          commitFlippedCard();
          if (flippingId) {
            setTrapFlippingIds((prev) => prev.filter((id) => id !== flippingId));
          }
        }
      }
      return currentStageGame;
    };

    const playPendingScarecrowEvents = async (previousGame, nextGame) => {
      const pendingEvents = (nextGame?.lastScarecrowEvents || []).filter(
        (entry) => Number(entry?.seq) > lastHandledScarecrowSeqRef.current
      );
      if (!pendingEvents.length) return previousGame;
      let currentStageGame = previousGame || nextGame;
      for (const event of pendingEvents) {
        lastHandledScarecrowSeqRef.current = Math.max(
          lastHandledScarecrowSeqRef.current,
          Number(event.seq || 0)
        );
        const trapSide = event.trapSide === 'opp' ? 'opp' : 'me';
        const trapSt = currentStageGame?.field?.[trapSide]?.st || [];
        let trapIndex = trapSt.findIndex(
          (card) => card?.instance_id && card.instance_id === event.trapInstanceId
        );
        if (trapIndex < 0 && event.trapZoneIndex >= 0 && trapSt[event.trapZoneIndex]) {
          trapIndex = event.trapZoneIndex;
        }
        const originalTrapCard = trapIndex >= 0 ? trapSt[trapIndex] : null;
        const resolvedCardBase = event.trapCard || originalTrapCard || {
          id: event.trapCardId || 't-scrap-iron-scarecrow',
          instance_id: event.trapInstanceId,
          category: 'trap',
          type: 'trap',
          name: 'Bù Nhìn Sắt Phế Liệu'
        };
        const faceUpTrapCard = {
          ...resolvedCardBase,
          image: resolvedCardBase.image || getDuelCardArtwork(resolvedCardBase).fallback,
          faceDown: false
        };
        const trapZoneEl = trapIndex >= 0 ? findTrapZoneElement(trapSide, trapIndex) : null;
        const wasFaceDown = Boolean(originalTrapCard?.faceDown ?? true);

        const commitTrapFaceState = (faceDownValue) => {
          if (trapIndex < 0 || !currentStageGame?.field) return;
          const nextField = {
            me: { ...currentStageGame.field.me, st: currentStageGame.field.me.st.slice() },
            opp: { ...currentStageGame.field.opp, st: currentStageGame.field.opp.st.slice() }
          };
          nextField[trapSide].st[trapIndex] = faceDownValue
            ? { ...(originalTrapCard || faceUpTrapCard), faceDown: true }
            : faceUpTrapCard;
          currentStageGame = {
            ...currentStageGame,
            busy: true,
            field: nextField
          };
          syncDisplayedGame(currentStageGame);
        };

        if (trapZoneEl) {
          if (wasFaceDown) {
            if (event.trapInstanceId) {
              setTrapFlippingIds((prev) => [...new Set([...prev, event.trapInstanceId])]);
            }
            try {
              await playDuelTrapActivationMotion({
                card: faceUpTrapCard,
                sourceZone: trapZoneEl,
                flipDuration: 500,
                glowDuration: 460,
                onFlipped: () => commitTrapFaceState(false)
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng lật Bù Nhìn Sắt Phế Liệu:', error);
            } finally {
              commitTrapFaceState(false);
              if (event.trapInstanceId) {
                setTrapFlippingIds((prev) =>
                  prev.filter((id) => id !== event.trapInstanceId)
                );
              }
            }
          } else {
            try {
              await playDuelEffectActivationGlow(trapZoneEl, 460);
            } catch (error) {
              console.error('Không thể phát sáng kích hoạt Bù Nhìn Sắt Phế Liệu:', error);
            }
          }
        } else {
          commitTrapFaceState(false);
        }

        if (event.attackerInstanceId) {
          const attackerSide = event.attackerSide === 'opp' ? 'opp' : 'me';
          const attackerList = currentStageGame?.field?.[attackerSide]?.mon || [];
          const attackerIndex = attackerList.findIndex(
            (card) => card?.instance_id === event.attackerInstanceId
          );
          const attackerCard = attackerIndex >= 0 ? attackerList[attackerIndex] : null;
          if (attackerIndex >= 0) {
            const chainEntry = {
              instanceId: String(event.attackerInstanceId),
              zoneKey: `${attackerSide}-mon-${attackerIndex}`,
              position: attackerCard?.position === 'defense' ? 'defense' : 'attack'
            };
            setScarecrowAttackLockChains((prev) =>
              prev.some((item) => item.instanceId === chainEntry.instanceId)
                ? prev
                : [...prev, chainEntry]
            );
            hasActiveScarecrowChains = true;
            setAttackLockChainLayerActive(true);
            await new Promise((resolve) => {
              window.setTimeout(resolve, 480);
            });
          }
        }

        const latestTrapZoneEl = trapIndex >= 0 ? findTrapZoneElement(trapSide, trapIndex) : null;
        if (latestTrapZoneEl) {
          let committedFaceDown = false;
          const ensureCommittedFaceDown = () => {
            if (committedFaceDown) return;
            committedFaceDown = true;
            commitTrapFaceState(true);
          };
          try {
            await playDuelTrapSetDownMotion({
              card: faceUpTrapCard,
              sourceZone: latestTrapZoneEl,
              flipDuration: 460,
              onFlipped: ensureCommittedFaceDown
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng úp lại Bù Nhìn Sắt Phế Liệu:', error);
          } finally {
            ensureCommittedFaceDown();
          }
        } else {
          commitTrapFaceState(true);
        }
        if (event.trapInstanceId) {
          animatedTrapFlipIds.delete(event.trapInstanceId);
        }
      }
      return currentStageGame;
    };

    const revealNewChainLinks = async (match, knownLinkKeys) => {
      const currentDisplayed = getDisplayedGame();
      const revealGame = mapDuelMatch(match, currentDisplayed);
      const links = revealGame.chain?.links || [];
      for (const link of links) {
        const linkKey = [
          link.source_instance_id,
          link.card_id,
          link.effect_id,
          link.player
        ].join(':');
        if (knownLinkKeys.has(linkKey)) continue;
        knownLinkKeys.add(linkKey);
        const sourceId = link.source_instance_id;
        let card = null;
        let sourceZone = null;
        let matchedSide = null;
        let matchedKind = null;
        let matchedIndex = -1;
        for (const side of ['me', 'opp']) {
          for (const kind of ['mon', 'st']) {
            const index = revealGame.field[side][kind].findIndex(
              (fieldCard) => fieldCard?.instance_id === sourceId
            );
            if (index < 0) continue;
            card = revealGame.field[side][kind][index];
            matchedSide = side;
            matchedKind = kind;
            matchedIndex = index;
            sourceZone = boardRef.current?.querySelector(
              `[data-zone="${side}-${kind}-${index}"]`
            )?.querySelector('.duel-field-monster-motion, .duel-field-monster, .card');
            break;
          }
          if (card) break;
        }
        if (!card) {
          card = [
            ...revealGame.hand.me,
            ...revealGame.hand.opp,
            ...revealGame.grave.me,
            ...revealGame.grave.opp,
            ...revealGame.banished.me,
            ...revealGame.banished.opp
          ].find((fieldCard) => fieldCard?.instance_id === sourceId);
        }
        const isSpellOrTrapCard = (candidate) => ['trap', 'spell'].includes(
          String(candidate?.category || candidate?.type || '').toLowerCase()
        );
        if (card && link.player === 'ai' && !sourceZone) {
          dispatch({
            type: 'serverLog',
            message: `Đối thủ kích hoạt <b>${card.name || link.card_id}</b> nối vào Chain.`
          });
        }
        if (card && sourceZone) {
          const liveDisplayed = getDisplayedGame();
          const wasFaceDownSpellTrap = matchedKind === 'st'
            && matchedIndex >= 0
            && isSpellOrTrapCard(card)
            && Boolean(liveDisplayed?.field?.[matchedSide]?.st?.[matchedIndex]?.faceDown);
          if (wasFaceDownSpellTrap && !animatedTrapFlipIds.has(sourceId)) {
            animatedTrapFlipIds.add(sourceId);
            let committed = false;
            const commitRevealedTrap = () => {
              if (committed) return;
              committed = true;
              const base = getDisplayedGame();
              const revealedField = {
                ...base.field,
                [matchedSide]: {
                  ...base.field[matchedSide],
                  [matchedKind]: base.field[matchedSide][matchedKind].map(
                    (fieldCard, idx) => (
                      idx === matchedIndex
                        ? { ...card, faceDown: false }
                        : fieldCard
                    )
                  )
                }
              };
              syncDisplayedGame({
                ...base,
                busy: true,
                chain: revealGame.chain,
                field: revealedField
              });
            };
            setTrapFlippingIds((prev) => [...new Set([...prev, sourceId])]);
            try {
              await playDuelTrapActivationMotion({
                card,
                sourceZone,
                onFlipped: commitRevealedTrap
              });
            } finally {
              commitRevealedTrap();
              setTrapFlippingIds((prev) => prev.filter((id) => id !== sourceId));
            }
          } else if (link.player === 'ai') {
            dispatch({
              type: 'serverLog',
              message: `Đối thủ kích hoạt <b>${card.name || link.card_id}</b> nối vào Chain.`
            });
            try {
              await playDuelEffectActivationGlow(sourceZone, 520);
            } catch (error) {
              console.error('Không thể phát hiệu ứng kích hoạt Chain của đối thủ:', error);
            }
          }
        }
      }
    };

    const animateMillTransition = async (
      previousGame,
      nextGame,
      excludedSides = [],
      currentDisplayed = null
    ) => {
      const millEvents = getMillEventsBetweenStages(
        previousGame,
        nextGame,
        excludedSides
      );
      if (!millEvents.length) return currentDisplayed || nextGame;

      let steppedGame = currentDisplayed
        || holdMilledCardsForStaging(previousGame, nextGame, excludedSides).stagedGame;
      try {
        await new Promise((resolve) => {
          window.requestAnimationFrame(resolve);
        });
        const counterAnimations = ['me', 'opp'].flatMap((sourceSide) =>
          previousGame.field[sourceSide].st.flatMap((card, index) => {
            if (!card || card.faceDown || card.id !== 's-counterbalance-card') {
              return [];
            }
            const targetSide = sourceSide === 'me' ? 'opp' : 'me';
            if (!millEvents.some((mill) => mill.side === targetSide)) return [];
            const sourceZone = boardRef.current?.querySelector(
              `[data-zone="${sourceSide}-st-${index}"]`
            );
            return sourceZone
              ? [playDuelCounterbalanceMotion({
                sourceZone,
                board: boardRef.current
              })]
              : [];
          })
        );
        for (const { side, cards } of millEvents) {
          for (let cardIdx = 0; cardIdx < cards.length; cardIdx += 1) {
            const milledCard = cards[cardIdx];
            await playDuelSingleMillCardMotion(side, DUEL_MILL_DURATION_MS);
            playDuelSfx('card_set.mp3', 0.52);
            steppedGame = applySingleMilledCard(
              steppedGame,
              nextGame,
              side,
              milledCard
            );
            syncDisplayedGame({ ...steppedGame, busy: true });
            if (cardIdx < cards.length - 1) {
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_MILL_STAGGER_MS);
              });
            }
          }
        }
        if (counterAnimations.length) {
          await Promise.all(counterAnimations);
        }
      } catch (error) {
        console.error('Không thể phát hiệu ứng gửi bài từ Bộ bài vào Mộ:', error);
      }
      return steppedGame;
    };

    const playDiceRollAndStatCount = async (targetGame, currentDisplayedGame) => {
      if (
        !targetGame?.lastDiceRoll?.seq
        || targetGame.lastDiceRoll.seq <= lastHandledDiceSeqRef.current
      ) return currentDisplayedGame;
      lastHandledDiceSeqRef.current = targetGame.lastDiceRoll.seq;
      try {
        await playDuelDiceRoll(boardRef.current, targetGame.lastDiceRoll);
      } catch (error) {
        console.error('Không thể phát hiệu ứng tung xúc xắc:', error);
      }
      const diceStatStage = stageDiceStatModification(
        currentDisplayedGame,
        targetGame,
        targetGame.lastDiceRoll
      );
      if (!diceStatStage) return currentDisplayedGame;
      syncDisplayedGame(diceStatStage);
      await new Promise((resolve) => window.setTimeout(resolve, 740));
      return diceStatStage;
    };

    const playPendingCyberJarEvents = async (cyberJarPlan, targetGame) => {
      if (!cyberJarPlan) return null;
      lastHandledCyberJarSeqRef.current = Math.max(
        lastHandledCyberJarSeqRef.current,
        cyberJarPlan.lastSeq
      );
      syncDisplayedGame(cyberJarPlan.drawStage);
      if (cyberJarPlan.maxDrawnCount > 0) {
        await new Promise((resolve) => {
          window.setTimeout(
            resolve,
            getDrawSequenceDuration(cyberJarPlan.maxDrawnCount) + 180
          );
        });
      }
      for (const summonStepStage of cyberJarPlan.summonStages) {
        const preBuffStep = holdPreBuffNewMonsters(summonStepStage, cyberJarPlan.drawStage) || summonStepStage;
        syncDisplayedGame(preBuffStep);
        await new Promise((resolve) => {
          window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 160);
        });
      }
      const settledSource = cyberJarPlan.settledGame || targetGame;
      const cyberHasBoost = hasMonsterStatDiff(getDisplayedGame(), settledSource);
      syncDisplayedGame({ ...settledSource, busy: true });
      if (cyberHasBoost) {
        await new Promise((resolve) => window.setTimeout(resolve, 740));
      }
      return settledSource;
    };

    const playPendingSliferTriggers = async (targetGame, currentDisplayedGame) => {
      const triggers = (targetGame?.lastSliferTriggers || [])
        .filter((entry) => entry?.seq > lastHandledSliferSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!triggers.length) return currentDisplayedGame;

      lastHandledSliferSeqRef.current = triggers[triggers.length - 1].seq;
      let workingGame = currentDisplayedGame;

      for (const trigger of triggers) {
        const sliferIndex = workingGame.field?.[trigger.sliferSide]?.mon?.findIndex(
          (card) => card?.instance_id === trigger.sliferInstanceId
        ) ?? -1;
        const sliferZoneEl = sliferIndex >= 0
          ? boardRef.current
            ?.querySelector(`[data-zone="${trigger.sliferSide}-mon-${sliferIndex}"]`)
            ?.querySelector('.duel-field-monster-motion, .duel-field-monster, .card')
          : null;
        if (sliferZoneEl) {
          try {
            await playDuelEffectActivationGlow(sliferZoneEl, 500);
          } catch (error) {
            console.error('Không thể phát sáng kích hoạt Sấm Sét Thần:', error);
          }
        }

        const targetIndex = workingGame.field?.[trigger.targetSide]?.mon?.findIndex(
          (card) => card?.instance_id === trigger.targetInstanceId
        );
        const resolvedTargetIndex = targetIndex >= 0 ? targetIndex : trigger.targetZoneIndex;
        const targetZoneWrapper = boardRef.current?.querySelector(
          `[data-zone="${trigger.targetSide}-mon-${resolvedTargetIndex}"]`
        );
        if (targetZoneWrapper) {
          try {
            await playSliferLightningMotion(boardRef.current, targetZoneWrapper, {
              duration: 880
            });
          } catch (error) {
            console.error('Không thể phát tia sét Sấm Sét Thần:', error);
          }
        }

        const statReducedGame = applySliferTriggerStatReduction(workingGame, trigger);
        if (statReducedGame) {
          syncDisplayedGame(statReducedGame);
          workingGame = statReducedGame;
          await new Promise((resolve) => {
            window.setTimeout(resolve, trigger.destroyed ? 480 : 720);
          });
        }

        if (trigger.destroyed && targetZoneWrapper) {
          setBurstingDestructionIds([trigger.targetInstanceId]);
          await new Promise((resolve) => {
            window.requestAnimationFrame(resolve);
          });
          try {
            await playDuelDestructionMotion({
              destroyedZones: [targetZoneWrapper],
              board: boardRef.current
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng phá hủy bởi Sấm Sét Thần:', error);
          } finally {
            hideDestroyedZones([targetZoneWrapper]);
            const nextField = {
              ...workingGame.field,
              [trigger.targetSide]: {
                ...workingGame.field[trigger.targetSide],
                mon: workingGame.field[trigger.targetSide].mon.map((card) =>
                  card?.instance_id === trigger.targetInstanceId ? null : card
                )
              }
            };
            const afterDestructionGame = {
              ...workingGame,
              busy: true,
              field: nextField
            };
            syncDisplayedGame(afterDestructionGame);
            workingGame = afterDestructionGame;
            setBurstingDestructionIds([]);
          }
        }
      }
      return workingGame;
    };

    const playPendingMobiusTriggers = async (targetGame, currentDisplayedGame) => {
      const triggers = (targetGame?.lastMobiusTriggers || [])
        .filter((entry) => entry?.seq > lastHandledMobiusSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!triggers.length) return currentDisplayedGame;

      lastHandledMobiusSeqRef.current = triggers[triggers.length - 1].seq;
      let workingGame = currentDisplayedGame;

      for (const trigger of triggers) {
        const sourceIndex = workingGame.field?.[trigger.side]?.mon?.findIndex(
          (card) => card?.instance_id === trigger.sourceInstanceId
        ) ?? -1;
        const resolvedSourceIndex = sourceIndex >= 0 ? sourceIndex : trigger.sourceZoneIndex;
        const mobiusCardEl = resolvedSourceIndex >= 0
          ? boardRef.current
            ?.querySelector(`[data-zone="${trigger.side}-mon-${resolvedSourceIndex}"]`)
            ?.querySelector('.duel-field-monster-motion, .duel-field-monster, .card')
          : null;
        if (mobiusCardEl) {
          try {
            await playDuelEffectActivationGlow(mobiusCardEl, 580);
          } catch (error) {
            console.error('Không thể phát sáng kích hoạt Monarch Băng Giá:', error);
          }
        }

        const destroyedTargets = (trigger.targets || []).filter(
          (target) => target?.destroyed && target.targetInstanceId
        );
        for (let targetIdx = 0; targetIdx < destroyedTargets.length; targetIdx += 1) {
          const target = destroyedTargets[targetIdx];
          const zoneKind = target.targetZone === 'fieldZone' ? 'fieldZone' : 'st';
          const targetZoneWrapper = zoneKind === 'fieldZone'
            ? boardRef.current?.querySelector(`[data-field-zone="${target.targetSide}"]`)
            : boardRef.current?.querySelector(
              `[data-zone="${target.targetSide}-st-${target.targetZoneIndex}"]`
            );
          if (targetZoneWrapper) {
            setBurstingDestructionIds([target.targetInstanceId]);
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDestructionMotion({
                destroyedZones: [targetZoneWrapper],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy bởi Monarch Băng Giá:', error);
            } finally {
              hideDestroyedZones([targetZoneWrapper]);
            }
          }

          const side = target.targetSide;
          const nextZoneList = (workingGame.field?.[side]?.[zoneKind] || []).map((card) =>
            card?.instance_id === target.targetInstanceId ? null : card
          );
          const resolvedGrave = targetGame?.grave || workingGame.grave;
          const resolvedBanished = targetGame?.banished || workingGame.banished;
          const targetInResolvedGrave = (resolvedGrave?.[side] || []).find(
            (card) => card?.instance_id === target.targetInstanceId
          );
          const targetInResolvedBanished = (resolvedBanished?.[side] || []).find(
            (card) => card?.instance_id === target.targetInstanceId
          );
          const nextGraveSide = (workingGame.grave?.[side] || []).slice();
          if (
            targetInResolvedGrave
            && !nextGraveSide.some((card) => card?.instance_id === target.targetInstanceId)
          ) {
            nextGraveSide.push(targetInResolvedGrave);
          }
          const nextBanishedSide = (workingGame.banished?.[side] || []).slice();
          if (
            targetInResolvedBanished
            && !nextBanishedSide.some((card) => card?.instance_id === target.targetInstanceId)
          ) {
            nextBanishedSide.push(targetInResolvedBanished);
          }
          const afterSingleDestruction = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [side]: {
                ...workingGame.field[side],
                [zoneKind]: nextZoneList
              }
            },
            grave: {
              ...workingGame.grave,
              [side]: nextGraveSide
            },
            banished: {
              ...workingGame.banished,
              [side]: nextBanishedSide
            }
          };
          syncDisplayedGame(afterSingleDestruction);
          workingGame = afterSingleDestruction;
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
          if (targetIdx < destroyedTargets.length - 1) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 120);
            });
          }
        }
      }
      return workingGame;
    };

    const resolveTriggerZoneElement = (targetZone, targetSide, targetZoneIndex, targetInstanceId) => {
      if (targetZone === 'fieldZone') {
        return boardRef.current?.querySelector(`[data-field-zone="${targetSide}"]`);
      }
      if (targetZone === 'hand') {
        const directEl = targetInstanceId
          ? document.querySelector(`[data-card-instance-id="${targetInstanceId}"]`)
          : null;
        return directEl
          || document.querySelector(`[data-js="hand-${targetSide}"] .card:last-child`);
      }
      return boardRef.current?.querySelector(
        `[data-zone="${targetSide}-${targetZone}-${targetZoneIndex}"]`
      );
    };

    const appendRemovedCardFromFinal = (workingSideList, resolvedPool, instanceId) => {
      if (!instanceId || workingSideList.some((card) => card?.instance_id === instanceId)) {
        return workingSideList;
      }
      const resolvedCard = (resolvedPool || []).find(
        (card) => card?.instance_id === instanceId
      );
      return resolvedCard ? [...workingSideList, resolvedCard] : workingSideList;
    };

    const playPendingBlackLusterTriggers = async (targetGame, currentDisplayedGame) => {
      const triggers = (targetGame?.lastBlackLusterTriggers || [])
        .filter((entry) => entry?.seq > lastHandledBlackLusterSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!triggers.length) return currentDisplayedGame;

      lastHandledBlackLusterSeqRef.current = triggers[triggers.length - 1].seq;
      let workingGame = currentDisplayedGame;

      for (const trigger of triggers) {
        const sourceIndex = workingGame.field?.[trigger.side]?.mon?.findIndex(
          (card) => card?.instance_id === trigger.sourceInstanceId
        ) ?? -1;
        const resolvedSourceIndex = sourceIndex >= 0 ? sourceIndex : trigger.sourceZoneIndex;
        const blsCardEl = resolvedSourceIndex >= 0
          ? boardRef.current
            ?.querySelector(`[data-zone="${trigger.side}-mon-${resolvedSourceIndex}"]`)
            ?.querySelector('.duel-field-monster-motion, .duel-field-monster, .card')
          : null;
        if (blsCardEl) {
          try {
            await playDuelEffectActivationGlow(blsCardEl, 580);
          } catch (error) {
            console.error('Không thể phát sáng kích hoạt Chiến Binh Giáp Đen:', error);
          }
        }

        if (trigger.banished && trigger.targetInstanceId) {
          const targetZoneWrapper = resolveTriggerZoneElement(
            'mon',
            trigger.targetSide,
            trigger.targetZoneIndex,
            trigger.targetInstanceId
          );
          if (targetZoneWrapper) {
            setBurstingDestructionIds([trigger.targetInstanceId]);
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDestructionMotion({
                destroyedZones: [targetZoneWrapper],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy bởi Chiến Binh Giáp Đen:', error);
            } finally {
              hideDestroyedZones([targetZoneWrapper]);
            }
          }

          const side = trigger.targetSide;
          const nextMon = (workingGame.field?.[side]?.mon || []).map((card) =>
            card?.instance_id === trigger.targetInstanceId ? null : card
          );
          const srcSide = trigger.side;
          const nextSrcMon = (
            srcSide === side ? nextMon : (workingGame.field?.[srcSide]?.mon || [])
          ).map((card) => (
            card?.instance_id === trigger.sourceInstanceId
              ? { ...card, cannot_attack_turn: targetGame?.turnCount ?? workingGame?.turnCount }
              : card
          ));
          const afterBanish = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [side]: { ...workingGame.field[side], mon: side === srcSide ? nextSrcMon : nextMon },
              ...(srcSide !== side
                ? { [srcSide]: { ...workingGame.field[srcSide], mon: nextSrcMon } }
                : {})
            },
            banished: {
              ...workingGame.banished,
              [side]: appendRemovedCardFromFinal(
                workingGame.banished?.[side] || [],
                targetGame?.banished?.[side],
                trigger.targetInstanceId
              )
            }
          };
          syncDisplayedGame(afterBanish);
          workingGame = afterBanish;
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
          setAttackLockChainLayerActive(true);
          await new Promise((resolve) => {
            window.setTimeout(resolve, 760);
          });

          const freedSourceTraps = [];
          ['me', 'opp'].forEach((stSide) => {
            (workingGame.field?.[stSide]?.st || []).forEach((stCard, stIndex) => {
              if (!stCard?.instance_id) return;
              const attachedTargetId = stCard.target_instance_id || stCard.equipped_to;
              if (attachedTargetId !== trigger.targetInstanceId) return;
              const stillInTarget = (targetGame?.field?.[stSide]?.st || []).some(
                (c) => c?.instance_id === stCard.instance_id
              );
              if (!stillInTarget) {
                freedSourceTraps.push({
                  side: stSide,
                  index: stIndex,
                  instanceId: stCard.instance_id
                });
              }
            });
          });
          if (freedSourceTraps.length) {
            const freedZones = freedSourceTraps
              .map((entry) => resolveTriggerZoneElement('st', entry.side, entry.index, entry.instanceId))
              .filter(Boolean);
            const freedIds = freedSourceTraps.map((entry) => entry.instanceId);
            if (freedZones.length) {
              setBurstingDestructionIds(freedIds);
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
              try {
                await playDuelDestructionMotion({
                  destroyedZones: freedZones,
                  board: boardRef.current
                });
              } catch (error) {
                console.error('Không thể phát hiệu ứng phá hủy lá nguồn xiềng xích:', error);
              } finally {
                hideDestroyedZones(freedZones);
              }
            }
            const nextStField = { ...workingGame.field };
            const nextGrave = { ...workingGame.grave };
            ['me', 'opp'].forEach((stSide) => {
              const sideFreedIds = new Set(
                freedSourceTraps.filter((entry) => entry.side === stSide).map((entry) => entry.instanceId)
              );
              if (!sideFreedIds.size) return;
              nextStField[stSide] = {
                ...workingGame.field[stSide],
                st: (workingGame.field[stSide]?.st || []).map((c) => (
                  c?.instance_id && sideFreedIds.has(c.instance_id) ? null : c
                ))
              };
              let updatedGrave = workingGame.grave?.[stSide] || [];
              sideFreedIds.forEach((id) => {
                updatedGrave = appendRemovedCardFromFinal(
                  updatedGrave,
                  targetGame?.grave?.[stSide],
                  id
                );
              });
              nextGrave[stSide] = updatedGrave;
            });
            const afterSourceCleanup = {
              ...workingGame,
              field: nextStField,
              grave: nextGrave
            };
            syncDisplayedGame(afterSourceCleanup);
            workingGame = afterSourceCleanup;
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
      }
      return workingGame;
    };

    const playPendingChaosEmperorTriggers = async (targetGame, currentDisplayedGame) => {
      const triggers = (targetGame?.lastChaosEmperorTriggers || [])
        .filter((entry) => entry?.seq > lastHandledChaosEmperorSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!triggers.length) return currentDisplayedGame;

      lastHandledChaosEmperorSeqRef.current = triggers[triggers.length - 1].seq;
      let workingGame = currentDisplayedGame;

      for (const trigger of triggers) {
        await new Promise((resolve) => {
          window.setTimeout(resolve, 360);
        });
        const sourceIndex = workingGame.field?.[trigger.side]?.mon?.findIndex(
          (card) => card?.instance_id === trigger.sourceInstanceId
        ) ?? -1;
        const resolvedSourceIndex = sourceIndex >= 0 ? sourceIndex : trigger.sourceZoneIndex;
        const cedCardEl = resolvedSourceIndex >= 0
          ? boardRef.current
            ?.querySelector(`[data-zone="${trigger.side}-mon-${resolvedSourceIndex}"]`)
            ?.querySelector('.duel-field-monster-motion, .duel-field-monster, .card')
          : null;
        if (cedCardEl) {
          try {
            await playDuelEffectActivationGlow(cedCardEl, 580);
          } catch (error) {
            console.error('Không thể phát sáng kích hoạt Chúa Rồng Hùng Mạnh:', error);
          }
        }

        const destroyedTargets = (trigger.targets || []).filter(
          (target) => target?.sent && target.targetInstanceId
        );
        for (let targetIdx = 0; targetIdx < destroyedTargets.length; targetIdx += 1) {
          const target = destroyedTargets[targetIdx];
          const targetEl = resolveTriggerZoneElement(
            target.targetZone,
            target.targetSide,
            target.targetZoneIndex,
            target.targetInstanceId
          );
          if (targetEl) {
            if (target.targetZone !== 'hand') {
              setBurstingDestructionIds([target.targetInstanceId]);
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
            }
            try {
              await playDuelDestructionMotion({
                destroyedZones: [targetEl],
                board: boardRef.current,
                duration: 240
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy bởi Chúa Rồng Hùng Mạnh:', error);
            } finally {
              if (target.targetZone !== 'hand') {
                hideDestroyedZones([targetEl]);
              }
            }
          }

          const side = target.targetSide;
          const nextField = { ...workingGame.field };
          const nextHand = { ...workingGame.hand };
          if (target.targetZone === 'hand') {
            nextHand[side] = (workingGame.hand?.[side] || []).filter(
              (card) => card?.instance_id !== target.targetInstanceId
            );
          } else {
            nextField[side] = {
              ...workingGame.field[side],
              [target.targetZone]: (workingGame.field?.[side]?.[target.targetZone] || []).map(
                (card) => (card?.instance_id === target.targetInstanceId ? null : card)
              )
            };
          }
          const nextGrave = {
            me: appendRemovedCardFromFinal(
              workingGame.grave?.me || [],
              targetGame?.grave?.me,
              target.targetInstanceId
            ),
            opp: appendRemovedCardFromFinal(
              workingGame.grave?.opp || [],
              targetGame?.grave?.opp,
              target.targetInstanceId
            )
          };
          const afterSingle = {
            ...workingGame,
            busy: true,
            field: nextField,
            hand: nextHand,
            grave: nextGrave
          };
          syncDisplayedGame(afterSingle);
          workingGame = afterSingle;
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
          if (targetIdx < destroyedTargets.length - 1) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 60);
            });
          }
        }
        if (targetGame?.lp) {
          const settledLpGame = {
            ...workingGame,
            lp: targetGame.lp
          };
          syncDisplayedGame(settledLpGame);
          workingGame = settledLpGame;
        }
      }
      return workingGame;
    };

    const playNewBattleShieldFormationIfNeeded = async (previousGame, nextGame) => {
      const meActivated = Boolean(
        nextGame?.battleDestructionProtection?.me
        && !previousGame?.battleDestructionProtection?.me
        && (nextGame?.field?.me?.mon || []).some(Boolean)
      );
      const oppActivated = Boolean(
        nextGame?.battleDestructionProtection?.opp
        && !previousGame?.battleDestructionProtection?.opp
        && (nextGame?.field?.opp?.mon || []).some(Boolean)
      );
      if (!meActivated && !oppActivated) return;
      if (meActivated) setTransientKuribohShield(true);
      if (oppActivated) setTransientKuribohShieldOpp(true);
      setKuribohFormationKey(Date.now());
      await new Promise((resolve) => window.setTimeout(resolve, 960));
    };

    const destroyResolvedDivineShields = async (currentGame, targetGame) => {
      if (!currentGame?.field || !targetGame?.field) {
        return { nextGame: currentGame, destroyedZones: [], destroyedIds: [] };
      }
      const targets = [];
      for (const side of ['me', 'opp']) {
        if (!targetGame?.battleDestructionProtection?.[side]) continue;
        (currentGame.field?.[side]?.st || []).forEach((card, index) => {
          if (!card?.instance_id || card.id !== 's-divine-shield') return;
          const stillOnField = (targetGame.field?.[side]?.st || []).some(
            (nextCard) => nextCard?.instance_id === card.instance_id
          );
          if (stillOnField) return;
          const zoneEl = boardRef.current?.querySelector(`[data-zone="${side}-st-${index}"]`);
          targets.push({ side, index, card, zoneEl });
        });
      }
      if (!targets.length) {
        return { nextGame: currentGame, destroyedZones: [], destroyedIds: [] };
      }

      const destroyedZones = targets.map((entry) => entry.zoneEl).filter(Boolean);
      const destroyedIds = targets.map((entry) => entry.card.instance_id).filter(Boolean);
      if (destroyedZones.length) {
        if (destroyedIds.length) setBurstingDestructionIds(destroyedIds);
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
        try {
          await playDuelDestructionMotion({
            destroyedZones,
            board: boardRef.current
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng đưa Khiên Thần Bảo Hộ vào Mộ:', error);
        } finally {
          hideDestroyedZones(destroyedZones);
        }
      }

      const idSet = new Set(destroyedIds);
      const nextGrave = currentGame.grave
        ? {
            ...currentGame.grave,
            me: targets
              .filter((entry) => entry.side === 'me')
              .reduce(
                (acc, entry) => appendRemovedCardFromFinal(acc, targetGame.grave?.me, entry.card.instance_id),
                currentGame.grave.me || []
              ),
            opp: targets
              .filter((entry) => entry.side === 'opp')
              .reduce(
                (acc, entry) => appendRemovedCardFromFinal(acc, targetGame.grave?.opp, entry.card.instance_id),
                currentGame.grave.opp || []
              )
          }
        : currentGame.grave;
      const clearedGame = {
        ...currentGame,
        busy: true,
        field: {
          ...currentGame.field,
          me: {
            ...currentGame.field.me,
            st: (currentGame.field.me?.st || []).map((c) => (c && idSet.has(c.instance_id) ? null : c))
          },
          opp: {
            ...currentGame.field.opp,
            st: (currentGame.field.opp?.st || []).map((c) => (c && idSet.has(c.instance_id) ? null : c))
          }
        },
        ...(nextGrave ? { grave: nextGrave } : {})
      };
      syncDisplayedGame(clearedGame);
      setBurstingDestructionIds([]);
      setDestroyedFieldIds([]);
      await new Promise((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
      });
      return { nextGame: clearedGame, destroyedZones, destroyedIds };
    };

    const playPendingRingOfDefenseEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastRingOfDefenseEvents || [])
        .filter((entry) => entry?.seq > lastHandledRingOfDefenseSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      lastHandledRingOfDefenseSeqRef.current = events[events.length - 1].seq;
      let workingGame = currentDisplayedGame;

      for (const ev of events) {
        const side = ev.side === 'opp' ? 'opp' : 'me';
        const stList = workingGame?.field?.[side]?.st || [];
        let zoneIndex = stList.findIndex(
          (card) => card?.instance_id && card.instance_id === ev.sourceInstanceId
        );
        if (zoneIndex < 0 && ev.zoneIndex >= 0 && stList[ev.zoneIndex]) {
          zoneIndex = ev.zoneIndex;
        }
        const originalCard = zoneIndex >= 0 ? stList[zoneIndex] : null;
        const resolvedBase = ev.card || originalCard || {
          id: 's-ring-of-defense',
          instance_id: ev.sourceInstanceId,
          category: 'spell',
          type: 'spell',
          spellType: 'Tức Thời',
          name: 'Vòng Tròn Phòng Thủ'
        };
        const faceUpRingCard = {
          ...resolvedBase,
          type: resolvedBase.type || resolvedBase.category || 'spell',
          image: resolvedBase.image || getDuelCardArtwork(resolvedBase).fallback,
          faceDown: false
        };
        const zoneEl = zoneIndex >= 0 ? findTrapZoneElement(side, zoneIndex) : null;

        const commitFaceUpRing = () => {
          if (zoneIndex < 0 || !workingGame?.field) return;
          const nextField = {
            me: { ...workingGame.field.me, st: workingGame.field.me.st.slice() },
            opp: { ...workingGame.field.opp, st: workingGame.field.opp.st.slice() }
          };
          nextField[side].st[zoneIndex] = faceUpRingCard;
          const faceUpGame = {
            ...workingGame,
            busy: true,
            field: nextField
          };
          syncDisplayedGame(faceUpGame);
          workingGame = faceUpGame;
        };

        if (zoneEl) {
          const flippingId = faceUpRingCard.instance_id;
          if (flippingId) {
            setTrapFlippingIds((prev) => [...new Set([...prev, flippingId])]);
          }
          try {
            await playDuelTrapActivationMotion({
              card: faceUpRingCard,
              sourceZone: zoneEl,
              onFlipped: commitFaceUpRing
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng kích hoạt Vòng Tròn Phòng Thủ:', error);
          } finally {
            commitFaceUpRing();
            if (flippingId) {
              setTrapFlippingIds((prev) => prev.filter((id) => id !== flippingId));
            }
          }
        } else {
          commitFaceUpRing();
        }

        const zoneWrapper = zoneIndex >= 0
          ? boardRef.current?.querySelector(`[data-zone="${side}-st-${zoneIndex}"]`)
          : null;
        if (zoneWrapper) {
          setBurstingDestructionIds(faceUpRingCard.instance_id ? [faceUpRingCard.instance_id] : []);
          await new Promise((resolve) => {
            window.requestAnimationFrame(resolve);
          });
          try {
            await playDuelDestructionMotion({
              destroyedZones: [zoneWrapper],
              board: boardRef.current,
              duration: 280
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng đưa Vòng Tròn Phòng Thủ vào Mộ:', error);
          } finally {
            hideDestroyedZones([zoneWrapper]);
          }
        }

        if (zoneIndex >= 0 && workingGame?.field) {
          const clearedSt = workingGame.field[side].st.slice();
          clearedSt[zoneIndex] = null;
          const nextGrave = workingGame.grave
            ? {
                ...workingGame.grave,
                me: appendRemovedCardFromFinal(
                  workingGame.grave.me || [],
                  targetGame?.grave?.me,
                  faceUpRingCard.instance_id
                ),
                opp: appendRemovedCardFromFinal(
                  workingGame.grave.opp || [],
                  targetGame?.grave?.opp,
                  faceUpRingCard.instance_id
                )
              }
            : workingGame.grave;
          const settledRingGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [side]: {
                ...workingGame.field[side],
                st: clearedSt
              }
            },
            ...(nextGrave ? { grave: nextGrave } : {})
          };
          syncDisplayedGame(settledRingGame);
          workingGame = settledRingGame;
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
        }
      }
      return workingGame;
    };

    const createBattleImpactHandlers = (targetGame, onAfterRing = null) => {
      const hasUnseenRing = (targetGame?.lastRingOfDefenseEvents || []).some(
        (entry) => Number(entry?.seq) > lastHandledRingOfDefenseSeqRef.current
      );
      let ringImpactPromise = null;
      let impactHandled = false;
      return {
        onImpact: () => {
          if (impactHandled) return;
          impactHandled = true;
          if (hasUnseenRing) {
            ringImpactPromise = playPendingRingOfDefenseEvents(targetGame, getDisplayedGame())
              .then((settledRingGame) => {
                onAfterRing?.(settledRingGame);
                applyBattleImpactLp(targetGame);
                return settledRingGame;
              });
          } else {
            applyBattleImpactLp(targetGame);
          }
        },
        awaitPendingRing: async () => {
          if (ringImpactPromise) {
            return await ringImpactPromise;
          }
          return null;
        }
      };
    };

    const getPendingCatapultFireballs = (targetGame, lastHandledSeq) =>
      (targetGame?.lastCatapultFireballs || [])
        .filter((entry) => entry?.seq > lastHandledSeq && entry?.damage > 0)
        .sort((a, b) => a.seq - b.seq);

    const stagePreCatapultImpact = (targetGame, currentDisplayedGame, lastHandledSeq) => {
      const fireballs = getPendingCatapultFireballs(targetGame, lastHandledSeq);
      if (!fireballs.length || !targetGame?.lp) return null;

      const heldLp = { ...targetGame.lp };
      let changed = false;
      fireballs.forEach((fb) => {
        const targetSide = fb.side === 'me' ? 'opp' : 'me';
        const fallbackLp = (targetGame.lp?.[targetSide] ?? 0) + fb.damage;
        const prevLp = Number.isFinite(currentDisplayedGame?.lp?.[targetSide])
          ? currentDisplayedGame.lp[targetSide]
          : fallbackLp;
        if (heldLp[targetSide] !== prevLp) {
          heldLp[targetSide] = prevLp;
          changed = true;
        }
      });
      const holdOutcome = Boolean(
        targetGame.over
        && !currentDisplayedGame?.over
        && !targetGame.exodiaWinner
      );
      if (!changed && !holdOutcome) return null;

      return {
        ...targetGame,
        busy: true,
        lp: heldLp,
        ...(holdOutcome ? { over: false, winner: null } : {})
      };
    };

    const playPendingCatapultFireballs = async (targetGame, currentDisplayedGame) => {
      const fireballs = getPendingCatapultFireballs(
        targetGame,
        lastHandledCatapultSeqRef.current
      );
      if (!fireballs.length) return currentDisplayedGame;

      lastHandledCatapultSeqRef.current = fireballs[fireballs.length - 1].seq;
      let workingGame = currentDisplayedGame;

      for (let fbIdx = 0; fbIdx < fireballs.length; fbIdx += 1) {
        const fb = fireballs[fbIdx];
        const isLastFireball = fbIdx === fireballs.length - 1;
        const targetSide = fb.side === 'me' ? 'opp' : 'me';
        const srcIdx = workingGame?.field?.[fb.side]?.mon?.findIndex(
          (card) => card?.instance_id === fb.sourceInstanceId
        ) ?? -1;
        const sourceZone = (
          srcIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="${fb.side}-mon-${srcIdx}"]`)
            : null
        ) || boardRef.current?.querySelector(`[data-card-instance-id="${fb.sourceInstanceId}"]`)?.closest('[data-zone]');
        const targetElement = wrapRef.current?.querySelector(`[data-js="pinfo-${targetSide}"]`);

        const applyImpactState = () => {
          playDuelSfx('attack_impact.mp3', 0.95);
          const nextLp = isLastFireball
            ? { ...targetGame.lp }
            : {
                ...workingGame.lp,
                [targetSide]: Math.max(0, (workingGame?.lp?.[targetSide] ?? 0) - fb.damage)
              };
          const rawImpactGame = isLastFireball
            ? { ...targetGame, busy: true, lp: nextLp }
            : { ...workingGame, busy: true, lp: nextLp };
          const impactGame = maskExodiaOutcomeForVideo(rawImpactGame);
          syncDisplayedGame(impactGame);
          workingGame = impactGame;
        };

        if (sourceZone && targetElement) {
          try {
            await playCatapultTurtleFireball({
              sourceZone,
              targetElement,
              onImpact: applyImpactState
            });
          } catch (error) {
            console.error('Không thể phát quả cầu lửa của Rùa Biển Đại Bác:', error);
            if (workingGame?.lp?.[targetSide] === currentDisplayedGame?.lp?.[targetSide]) {
              applyImpactState();
            }
          }
        } else {
          applyImpactState();
        }
      }
      return workingGame;
    };

    const detectSevenToolsResolution = (
      prevGame,
      nextGame,
      priorChainLinks = [],
      explicitSourceId = null
    ) => {
      if (!prevGame?.lp || !nextGame?.lp || nextGame?.chain?.status !== 'closed') {
        return null;
      }
      const candidateIds = new Set(
        [
          ...(Array.isArray(priorChainLinks) ? priorChainLinks : [])
            .filter((link) => link?.card_id === 't-seven-tools-of-the-bandit' && !link?.negated)
            .map((link) => link.source_instance_id),
          explicitSourceId
        ].filter((id) => typeof id === 'string' && id)
      );
      for (const side of ['me', 'opp']) {
        if (
          !Number.isFinite(prevGame.lp[side])
          || !Number.isFinite(nextGame.lp[side])
          || nextGame.lp[side] >= prevGame.lp[side]
        ) {
          continue;
        }
        const stCards = nextGame?.field?.[side]?.st || [];
        const zoneIndex = stCards.findIndex(
          (card) =>
            card?.id === 't-seven-tools-of-the-bandit'
            && !card.faceDown
            && (!candidateIds.size || candidateIds.has(card.instance_id))
        );
        if (zoneIndex >= 0) {
          return {
            side,
            sourceInstanceId: stCards[zoneIndex].instance_id,
            zoneIndex
          };
        }
      }
      return null;
    };

    const playSevenToolsActivationSequence = async (resolution, targetGame) => {
      if (!resolution) return;
      const sevenToolsZone = findTrapZoneElement(resolution.side, resolution.zoneIndex);
      if (sevenToolsZone) {
        try {
          await playDuelEffectActivationGlow(sevenToolsZone, 620);
        } catch (error) {
          console.error('Không thể phát sáng kích hoạt Bảy Món Đồ Của Tên Trộm:', error);
        }
      }
      const currentDisplayed = getDisplayedGame();
      const afterCostGame = maskExodiaOutcomeForVideo({
        ...currentDisplayed,
        busy: true,
        lp: {
          ...currentDisplayed.lp,
          [resolution.side]: targetGame.lp[resolution.side]
        }
      });
      syncDisplayedGame(afterCostGame);
      await new Promise((resolve) => {
        window.setTimeout(resolve, 420);
      });
    };

    const applyBattleImpactLp = (targetLpGame) => {
      const breakEvents = (targetLpGame?.lastLifeShieldBreakEvents || [])
        .filter((entry) => entry?.seq > lastHandledLifeShieldBreakSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (breakEvents.length) {
        lastHandledLifeShieldBreakSeqRef.current = breakEvents[breakEvents.length - 1].seq;
        breakEvents.forEach((ev) => {
          const targetEl = wrapRef.current?.querySelector(`[data-js="pinfo-${ev.side}"]`);
          setDisplayedKuribohLifeShield((prev) => ({
            ...prev,
            [ev.side]: ev.remainingCount
          }));
          if (ev.remainingCount > 0) {
            setKuribohLifeShieldImpactKey(Date.now());
          }
          playDuelSfx('attack_impact.mp3', 0.9);
          if (targetEl) {
            playKuribohLifeShieldBreak({ targetElement: targetEl }).catch((err) => {
              console.error('Không thể phát hiệu ứng vỡ Khiên Sinh Mệnh:', err);
            });
          }
        });
      }
      const currentDisplayed = getDisplayedGame();
      if (
        !targetLpGame?.lp
        || !currentDisplayed?.lp
        || targetLpGame?.exodiaWinner
        || (
          targetLpGame.lp.me === currentDisplayed.lp.me
          && targetLpGame.lp.opp === currentDisplayed.lp.opp
        )
      ) return;
      syncDisplayedGame({
        ...currentDisplayed,
        busy: true,
        over: false,
        winner: null,
        lp: { ...targetLpGame.lp }
      });
    };

    const stagePreNewEffects = (targetGame, currentDisplayedGame) => {
      if (!targetGame?.field) return targetGame;
      const unseenReborn = (targetGame.lastRebornEvents || [])
        .filter((entry) => entry?.seq > lastHandledRebornSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      const unseenCounters = (targetGame.lastSpellCounterEvents || [])
        .filter((entry) => entry?.seq > lastHandledSpellCounterSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!unseenReborn.length && !unseenCounters.length) return targetGame;

      const nextField = {
        ...targetGame.field,
        me: {
          ...targetGame.field.me,
          mon: (targetGame.field.me?.mon || []).slice(),
          st: (targetGame.field.me?.st || []).slice()
        },
        opp: {
          ...targetGame.field.opp,
          mon: (targetGame.field.opp?.mon || []).slice(),
          st: (targetGame.field.opp?.st || []).slice()
        }
      };
      const nextGrave = targetGame.grave
        ? {
            ...targetGame.grave,
            me: (targetGame.grave.me || []).slice(),
            opp: (targetGame.grave.opp || []).slice()
          }
        : undefined;

      unseenReborn.forEach((ev) => {
        const monList = nextField[ev.side]?.mon;
        if (!monList) return;
        const currentCard = monList[ev.zoneIndex]?.instance_id === ev.targetInstanceId
          ? monList[ev.zoneIndex]
          : null;
        if (currentCard) {
          monList[ev.zoneIndex] = null;
        }
        const restoreCard = ev.card || currentCard;
        if (nextGrave && restoreCard) {
          const graveList = nextGrave[ev.graveSide] || [];
          if (!graveList.some((c) => c?.instance_id === restoreCard.instance_id)) {
            graveList.push(restoreCard);
          }
        }

        const stList = nextField[ev.side]?.st;
        if (stList) {
          const alreadyOnSt = stList.some((c) => (
            ev.sourceInstanceId
              ? c?.instance_id === ev.sourceInstanceId
              : c?.id === 's-monster-reborn'
          ));
          if (!alreadyOnSt) {
            const prevStList = currentDisplayedGame?.field?.[ev.side]?.st || [];
            const prevStIdx = prevStList.findIndex((c) => (
              ev.sourceInstanceId
                ? c?.instance_id === ev.sourceInstanceId
                : c?.id === 's-monster-reborn'
            ));
            const prevStCard = prevStIdx >= 0 ? prevStList[prevStIdx] : null;
            const sideGraveList = nextGrave?.[ev.side];
            const graveSpellIdx = sideGraveList
              ? sideGraveList.findIndex((c) => (
                ev.sourceInstanceId
                  ? c?.instance_id === ev.sourceInstanceId
                  : c?.id === 's-monster-reborn'
              ))
              : -1;
            const graveSpellCard = graveSpellIdx >= 0
              ? sideGraveList.splice(graveSpellIdx, 1)[0]
              : null;
            const restoredSpell = prevStCard || graveSpellCard;
            const targetStIdx = prevStIdx >= 0 && !stList[prevStIdx]
              ? prevStIdx
              : stList.findIndex((c) => !c);
            if (restoredSpell && targetStIdx >= 0) {
              stList[targetStIdx] = {
                ...restoredSpell,
                faceDown: false,
                ...(prevStCard?._motion ? { _motion: prevStCard._motion } : {})
              };
            }
          }
        }
      });

      const firstCounterByInstance = new Map();
      const lastCounterByInstance = new Map();
      unseenCounters.forEach((ev) => {
        if (!firstCounterByInstance.has(ev.instanceId)) {
          firstCounterByInstance.set(ev.instanceId, ev);
        }
        lastCounterByInstance.set(ev.instanceId, ev);
      });

      lastCounterByInstance.forEach((lastEv, instanceId) => {
        const firstEv = firstCounterByInstance.get(instanceId) || lastEv;
        const initialCount = Math.max(0, Number(firstEv.count || 1) - 1);
        const monList = nextField[lastEv.side]?.mon;
        if (!monList) return;

        if (lastEv.triggeredSummon) {
          if (monList[lastEv.summonedZoneIndex]?.instance_id === lastEv.summonedInstanceId) {
            monList[lastEv.summonedZoneIndex] = null;
          }
          const graveIdx = nextGrave?.[lastEv.side]?.findIndex(
            (c) => c?.instance_id === instanceId
          ) ?? -1;
          const prevFieldCard = currentDisplayedGame?.field?.[lastEv.side]?.mon?.[lastEv.zoneIndex];
          const sourceMagician = graveIdx >= 0
            ? nextGrave[lastEv.side].splice(graveIdx, 1)[0]
            : prevFieldCard?.instance_id === instanceId
              ? prevFieldCard
              : null;
          if (sourceMagician) {
            monList[lastEv.zoneIndex] = {
              ...sourceMagician,
              faceDown: false,
              atk: lastEv.preTributeAtk ?? prevFieldCard?.atk ?? sourceMagician.atk,
              def: lastEv.preTributeDef ?? prevFieldCard?.def ?? sourceMagician.def,
              baseAtk: prevFieldCard?.baseAtk ?? sourceMagician.baseAtk ?? sourceMagician.base_atk ?? sourceMagician.atk,
              baseDef: prevFieldCard?.baseDef ?? sourceMagician.baseDef ?? sourceMagician.base_def ?? sourceMagician.def,
              spellCounters: initialCount
            };
          }
        } else {
          const existingIdx = monList.findIndex((c) => c?.instance_id === instanceId);
          if (existingIdx >= 0 && monList[existingIdx]) {
            monList[existingIdx] = {
              ...monList[existingIdx],
              spellCounters: initialCount
            };
          }
        }
      });

      return {
        ...targetGame,
        busy: true,
        field: nextField,
        ...(nextGrave ? { grave: nextGrave } : {})
      };
    };

    const playPendingRebornEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastRebornEvents || [])
        .filter((entry) => entry?.seq > lastHandledRebornSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      lastHandledRebornSeqRef.current = events[events.length - 1].seq;
      let workingGame = currentDisplayedGame || targetGame;

      for (const ev of events) {
        const graveElement = wrapRef.current?.querySelector(`[data-js="grave-${ev.graveSide}"]`);
        const targetElement = boardRef.current?.querySelector(
          `[data-zone="${ev.side}-mon-${ev.zoneIndex}"]`
        );
        const initialSpellIdx = (workingGame?.field?.[ev.side]?.st || []).findIndex((card) => (
          ev.sourceInstanceId
            ? card?.instance_id === ev.sourceInstanceId
            : card?.id === 's-monster-reborn'
        ));
        const spellElement = initialSpellIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ev.side}-st-${initialSpellIdx}"]`)
          : null;
        const revivedCard = targetGame?.field?.[ev.side]?.mon?.find(
          (card) => card?.instance_id === ev.targetInstanceId
        ) || ev.card;

        const baseAtk = Number(revivedCard?.baseAtk ?? revivedCard?.base_atk);
        const baseDef = Number(revivedCard?.baseDef ?? revivedCard?.base_def);
        const needsPostSummonStatBoost = Boolean(
          revivedCard
          && (
            (Number.isFinite(baseAtk) && baseAtk > 0 && Number(revivedCard.atk) > baseAtk)
            || (Number.isFinite(baseDef) && baseDef > 0 && Number(revivedCard.def) > baseDef)
          )
        );
        const landedCard = needsPostSummonStatBoost
          ? {
              ...revivedCard,
              atk: Number.isFinite(baseAtk) && baseAtk > 0 ? baseAtk : revivedCard.atk,
              def: Number.isFinite(baseDef) && baseDef > 0 ? baseDef : revivedCard.def
            }
          : revivedCard;

        const revealRevivedCard = () => {
          if (!landedCard || !workingGame?.field?.[ev.side]) return;
          const nextMon = (workingGame.field[ev.side].mon || []).slice();
          nextMon[ev.zoneIndex] = {
            ...landedCard,
            faceDown: false,
            position: 'attack',
            _motion: undefined
          };
          const nextGrave = workingGame.grave
            ? {
                ...workingGame.grave,
                [ev.graveSide]: (workingGame.grave[ev.graveSide] || []).filter(
                  (c) => c?.instance_id !== ev.targetInstanceId
                )
              }
            : workingGame.grave;
          const nextWorking = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ev.side]: {
                ...workingGame.field[ev.side],
                mon: nextMon
              }
            },
            ...(nextGrave ? { grave: nextGrave } : {})
          };
          syncDisplayedGame(nextWorking);
          workingGame = nextWorking;
          playDuelSfx('monster_summon.mp3', 0.85);
        };

        try {
          await playMonsterRebornRevival({
            spellElement,
            graveElement,
            targetElement,
            onArrival: revealRevivedCard
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng Hồi Sinh Quái Thú:', error);
          revealRevivedCard();
        }
        if (needsPostSummonStatBoost && workingGame?.field?.[ev.side]) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, Math.round(DUEL_SUMMON_DURATION_MS * 0.65));
          });
          const boostedMon = (workingGame.field[ev.side].mon || []).slice();
          boostedMon[ev.zoneIndex] = {
            ...revivedCard,
            faceDown: false,
            position: 'attack',
            _motion: undefined
          };
          const boostedWorking = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ev.side]: {
                ...workingGame.field[ev.side],
                mon: boostedMon
              }
            }
          };
          syncDisplayedGame(boostedWorking);
          workingGame = boostedWorking;
          await new Promise((resolve) => window.setTimeout(resolve, 740));
        } else {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 180);
          });
        }

        // Only destroy & send Monster Reborn to Graveyard AFTER the revived monster is on the field.
        const stIdx = (workingGame?.field?.[ev.side]?.st || []).findIndex((card) => (
          ev.sourceInstanceId
            ? card?.instance_id === ev.sourceInstanceId
            : card?.id === 's-monster-reborn'
        ));
        const stCard = stIdx >= 0 ? workingGame.field[ev.side].st[stIdx] : null;
        const stillOnFinalField = Boolean(
          stCard
          && (targetGame?.field?.[ev.side]?.st || []).some(
            (card) => card?.instance_id === stCard.instance_id
          )
        );
        if (stCard && !stillOnFinalField) {
          const rebornZoneEl = boardRef.current?.querySelector(`[data-zone="${ev.side}-st-${stIdx}"]`);
          if (rebornZoneEl) {
            setBurstingDestructionIds([stCard.instance_id]);
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
            try {
              await playDuelDestructionMotion({
                destroyedZones: [rebornZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng đưa Hồi Sinh Quái Thú vào Mộ:', error);
            }
          }
          const clearedSt = workingGame.field[ev.side].st.slice();
          clearedSt[stIdx] = null;
          const nextGraveAfterSpell = workingGame.grave
            ? {
                ...workingGame.grave,
                [ev.side]: (workingGame.grave[ev.side] || []).some((c) => c?.instance_id === stCard.instance_id)
                  ? workingGame.grave[ev.side]
                  : [...(workingGame.grave[ev.side] || []), stCard]
              }
            : workingGame.grave;
          const afterSpellDiscardGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ev.side]: {
                ...workingGame.field[ev.side],
                st: clearedSt
              }
            },
            ...(nextGraveAfterSpell ? { grave: nextGraveAfterSpell } : {})
          };
          syncDisplayedGame(afterSpellDiscardGame);
          workingGame = afterSpellDiscardGame;
          setBurstingDestructionIds([]);
          await new Promise((resolve) => window.setTimeout(resolve, 120));
        }
      }
      return workingGame;
    };

    const playPendingKuribohLifeShieldEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastKuribohLifeShieldEvents || [])
        .filter((entry) => entry?.seq > lastHandledKuribohLifeShieldSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      lastHandledKuribohLifeShieldSeqRef.current = events[events.length - 1].seq;

      for (const ev of events) {
        const currentMonList = currentDisplayedGame?.field?.[ev.side]?.mon || [];
        const liveIndex = currentMonList.findIndex(
          (card) => card?.instance_id === ev.instanceId
        );
        const zoneIdx = liveIndex >= 0 ? liveIndex : ev.zoneIndex;
        const sourceElement = boardRef.current?.querySelector(
          `[data-zone="${ev.side}-mon-${zoneIdx}"]`
        ) || boardRef.current
          ?.querySelector(`[data-card-instance-id="${ev.instanceId}"]`)
          ?.closest('[data-zone]');
        const targetElement = wrapRef.current?.querySelector(`[data-js="pinfo-${ev.side}"]`);

        const applyShieldState = () => {
          setDisplayedKuribohLifeShield((prev) => ({
            ...prev,
            [ev.side]: ev.count
          }));
          setKuribohLifeShieldLayerActive(true);
          setKuribohLifeShieldFormationKey(Date.now());
          playDuelSfx('card_set.mp3', 0.65);
        };

        if (sourceElement && targetElement) {
          try {
            await playKuribohLifeShieldBeam({
              sourceElement,
              targetElement,
              onImpact: applyShieldState
            });
          } catch (error) {
            console.error('Không thể phát ánh sáng Khiên Sinh Mệnh:', error);
            applyShieldState();
          }
        } else {
          applyShieldState();
        }
        await new Promise((resolve) => window.setTimeout(resolve, 260));
      }
      return currentDisplayedGame;
    };

    const playPendingSpellCounterEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastSpellCounterEvents || [])
        .filter((entry) => entry?.seq > lastHandledSpellCounterSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      lastHandledSpellCounterSeqRef.current = events[events.length - 1].seq;
      let workingGame = currentDisplayedGame || targetGame;

      for (const ev of events) {
        const zoneSelector = `[data-zone="${ev.side}-mon-${ev.zoneIndex}"]`;
        const zoneWrapper = boardRef.current?.querySelector(zoneSelector);
        const cardVisual = zoneWrapper?.querySelector(
          '.duel-field-monster, .card, .duel-field-monster-motion'
        ) || zoneWrapper;

        const applyIncrement = () => {
          if (!workingGame?.field?.[ev.side]) return;
          const nextMon = (workingGame.field[ev.side].mon || []).map((card, idx) => (
            (card?.instance_id === ev.instanceId || idx === ev.zoneIndex) && card
              ? { ...card, spellCounters: ev.count }
              : card
          ));
          const updatedWorking = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ev.side]: {
                ...workingGame.field[ev.side],
                mon: nextMon
              }
            }
          };
          syncDisplayedGame(updatedWorking);
          workingGame = updatedWorking;
          playDuelSfx('card_set.mp3', 0.55);
        };

        if (cardVisual) {
          try {
            await playSpellCounterStream({
              targetElement: cardVisual,
              onCounterIncrement: applyIncrement
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng tích điểm phép thuật:', error);
            applyIncrement();
          }
        } else {
          applyIncrement();
        }

        await new Promise((resolve) => window.setTimeout(resolve, 180));

        if (ev.triggeredSummon) {
          const explodeZone = boardRef.current?.querySelector(zoneSelector);
          if (explodeZone) {
            setBurstingDestructionIds([ev.instanceId]);
            await new Promise((resolve) => window.requestAnimationFrame(resolve));
            try {
              playDuelSfx('monster_destroy.mp3', 0.9);
              await playDuelDestructionMotion({
                destroyedZones: [explodeZone],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ tự hiến tế Pháp Sư:', error);
            }
            setBurstingDestructionIds([]);
          }

          const sacrificedCard = workingGame?.field?.[ev.side]?.mon?.[ev.zoneIndex];
          const clearedMon = (workingGame.field[ev.side].mon || []).map((card, idx) => (
            idx === ev.zoneIndex || card?.instance_id === ev.instanceId ? null : card
          ));
          const postSacrificeGrave = workingGame.grave && sacrificedCard
            ? {
                ...workingGame.grave,
                [ev.side]: [
                  ...(workingGame.grave[ev.side] || []),
                  sacrificedCard
                ]
              }
            : workingGame.grave;
          const afterSacrificeGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ev.side]: {
                ...workingGame.field[ev.side],
                mon: clearedMon
              }
            },
            ...(postSacrificeGrave ? { grave: postSacrificeGrave } : {})
          };
          syncDisplayedGame(afterSacrificeGame);
          workingGame = afterSacrificeGame;
          await new Promise((resolve) => window.setTimeout(resolve, 110));

          const summonedCard = targetGame?.field?.[ev.side]?.mon?.find(
            (card) => card?.instance_id === ev.summonedInstanceId
          ) || targetGame?.field?.[ev.side]?.mon?.[ev.summonedZoneIndex];
          if (summonedCard) {
            const sumBaseAtk = Number(summonedCard.baseAtk ?? summonedCard.base_atk);
            const sumBaseDef = Number(summonedCard.baseDef ?? summonedCard.base_def);
            const needsPostSummonStatBoost = (
              (Number.isFinite(sumBaseAtk) && sumBaseAtk > 0 && Number(summonedCard.atk) > sumBaseAtk)
              || (Number.isFinite(sumBaseDef) && sumBaseDef > 0 && Number(summonedCard.def) > sumBaseDef)
            );
            const summonMotionKey = summonedCard._motion || `${summonedCard.instance_id}-magician-summon-${Date.now()}-summon`;
            const landedCard = needsPostSummonStatBoost
              ? {
                  ...summonedCard,
                  atk: Number.isFinite(sumBaseAtk) && sumBaseAtk > 0 ? sumBaseAtk : summonedCard.atk,
                  def: Number.isFinite(sumBaseDef) && sumBaseDef > 0 ? sumBaseDef : summonedCard.def
                }
              : summonedCard;
            const summonMon = workingGame.field[ev.side].mon.slice();
            summonMon[ev.summonedZoneIndex] = {
              ...landedCard,
              faceDown: false,
              position: 'attack',
              _motion: summonMotionKey
            };
            const summonGrave = workingGame.grave
              ? {
                  ...workingGame.grave,
                  [ev.side]: (workingGame.grave[ev.side] || []).filter(
                    (c) => c?.instance_id !== summonedCard.instance_id
                  )
                }
              : workingGame.grave;
            const afterSummonGame = {
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [ev.side]: {
                  ...workingGame.field[ev.side],
                  mon: summonMon
                }
              },
              ...(summonGrave ? { grave: summonGrave } : {})
            };
            syncDisplayedGame(afterSummonGame);
            workingGame = afterSummonGame;
            playDuelSfx('monster_summon.mp3', 0.85);
            await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100));
            if (needsPostSummonStatBoost) {
              const boostedMon = workingGame.field[ev.side].mon.slice();
              boostedMon[ev.summonedZoneIndex] = {
                ...summonedCard,
                faceDown: false,
                position: 'attack',
                _motion: summonMotionKey
              };
              const afterBoostGame = {
                ...workingGame,
                busy: true,
                field: {
                  ...workingGame.field,
                  [ev.side]: {
                    ...workingGame.field[ev.side],
                    mon: boostedMon
                  }
                }
              };
              syncDisplayedGame(afterBoostGame);
              workingGame = afterBoostGame;
              await new Promise((resolve) => window.setTimeout(resolve, 740));
            }
          }
        }
      }

      return workingGame;
    };

    const playPendingLacoodaEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastLacoodaEvents || [])
        .filter((entry) => entry?.seq > lastHandledLacoodaSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      lastHandledLacoodaSeqRef.current = events[events.length - 1].seq;
      const effectEvents = events.filter((entry) => entry?.kind !== 'battle');
      for (const ev of effectEvents) {
        const monList = (
          currentDisplayedGame?.field?.[ev.side]?.mon
          || targetGame?.field?.[ev.side]?.mon
          || []
        );
        let zoneIndex = monList.findIndex(
          (card) => card?.instance_id && card.instance_id === ev.sourceInstanceId
        );
        if (zoneIndex < 0 && ev.zoneIndex >= 0) {
          zoneIndex = ev.zoneIndex;
        }
        const lacoodaZone = zoneIndex >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ev.side}-mon-${zoneIndex}"]`)
          : null;
        if (lacoodaZone) {
          try {
            await playDuelEffectActivationGlow(lacoodaZone, 750);
          } catch (error) {
            console.error('Không thể phát hiệu ứng kích hoạt Lạc Đà Ba Bướu:', error);
          }
        }
      }
      return currentDisplayedGame;
    };

    const playPendingNibelungDrawEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastNibelungDrawEvents || [])
        .filter((entry) =>
          entry?.seq > lastHandledNibelungDrawSeqRef.current
          && entry.side === 'me'
          && entry.discardedCard
          && entry.discardedInstanceId
        )
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        lastHandledNibelungDrawSeqRef.current = Math.max(
          lastHandledNibelungDrawSeqRef.current,
          ev.seq
        );
        const currentMeHand = workingGame?.hand?.me || [];
        const hasCardInHand = currentMeHand.some(
          (card) => card?.instance_id === ev.discardedInstanceId
        );
        const stagedMeHand = hasCardInHand
          ? currentMeHand
          : [
              ...currentMeHand,
              {
                ...ev.discardedCard,
                _motion: `${ev.discardedInstanceId}-${Date.now()}-draw`,
                _motionDelay: DUEL_DRAW_STAGGER_MS
              }
            ];
        const preDiscardGame = {
          ...targetGame,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null,
          hand: {
            ...targetGame.hand,
            me: stagedMeHand
          },
          grave: {
            ...targetGame.grave,
            me: (targetGame.grave?.me || []).filter(
              (card) => card?.instance_id !== ev.discardedInstanceId
            )
          }
        };
        syncDisplayedGame(preDiscardGame);
        workingGame = preDiscardGame;
        await new Promise((resolve) => {
          window.setTimeout(resolve, getDrawSequenceDuration(ev.drawnCount || 2) + 120);
        });
        await new Promise((resolve) => {
          window.requestAnimationFrame(resolve);
        });
        const discardIdx = stagedMeHand.findIndex(
          (card) => card?.instance_id === ev.discardedInstanceId
        );
        const discardEl = discardIdx >= 0
          ? wrapRef.current?.querySelector(`[data-js="hand-me"] [data-hand="${discardIdx}"]`)
          : null;
        const discardAnim = discardEl
          ? createDuelHandDiscardMotion([discardEl], 'me', { direct: true })
          : null;
        const postDiscardGame = {
          ...targetGame,
          busy: true,
          hand: {
            ...targetGame.hand,
            me: stagedMeHand.filter(
              (card) => card?.instance_id !== ev.discardedInstanceId
            )
          },
          grave: targetGame.grave
        };
        if (discardAnim) {
          const runningAnim = discardAnim();
          syncDisplayedGame(postDiscardGame);
          workingGame = postDiscardGame;
          try {
            await runningAnim;
          } catch (error) {
            console.error('Không thể phát hiệu ứng bỏ Quái Thú do Chiếc Nhẫn Của Nibelung:', error);
          }
        } else {
          syncDisplayedGame(postDiscardGame);
          workingGame = postDiscardGame;
        }
      }
      return workingGame;
    };

    const playPostResolutionNewEffects = async (targetGame, currentDisplayedGame) => {
      let workingGame = currentDisplayedGame || targetGame;
      workingGame = await playPendingNibelungDrawEvents(targetGame, workingGame);
      workingGame = await playPendingLacoodaEvents(targetGame, workingGame);
      workingGame = await playPendingRebornEvents(targetGame, workingGame);
      workingGame = await playPendingKuribohLifeShieldEvents(targetGame, workingGame);
      workingGame = await playPendingSpellCounterEvents(targetGame, workingGame);
      return workingGame;
    };

    const clearScarecrowChainsOnStageTurnChange = async (stage, stageBeforeTrapFlip) => {
      if ((stage?.type === 'end' || stage?.game?.turnCount !== stageBeforeTrapFlip?.turnCount) && hasActiveScarecrowChains) {
        setScarecrowAttackLockChains([]);
        hasActiveScarecrowChains = false;
        await new Promise((resolve) => {
          window.setTimeout(resolve, 380);
        });
      }
    };

    const runActionStages = async (
      actionStages,
      initialPreviousGame,
      {
        activatedSourceIds = null,
        allowGraveTrapFlipForAllStages = false,
        runDicePerStage = false
      } = {}
    ) => {
      let aiStagePreviousGame = initialPreviousGame;
      let lastRevealedBattleKey = '';
      for (const [stageIndex, stage] of actionStages.entries()) {
        const isLastAiStage = stageIndex === actionStages.length - 1;
        const stageBeforeTrapFlip = aiStagePreviousGame;
        const stageRebornSeqFloor = lastHandledRebornSeqRef.current;
        const stageAttackerSide = stage.attackerInstanceId
          ? (
            stageBeforeTrapFlip?.field?.me?.mon?.some(
              (card) => card?.instance_id === stage.attackerInstanceId
            )
              ? 'me'
              : stageBeforeTrapFlip?.field?.opp?.mon?.some(
                (card) => card?.instance_id === stage.attackerInstanceId
              )
                ? 'opp'
                : (stageBeforeTrapFlip?.pendingBattleAttackerSide || 'opp')
          )
          : 'opp';
        const isAiAttackReveal = stage.type === 'attack_reveal';
        const battleKey = stage.attackerInstanceId
          ? `${stage.attackerInstanceId}:${stage.defenderInstanceId || ''}`
          : '';
        const alreadyRevealedInStage = Boolean(
          battleKey
          && lastRevealedBattleKey === battleKey
          && !isAiAttackReveal
        );
        const isAiAttackStage = (stage.type === 'attack' || isAiAttackReveal) && !alreadyRevealedInStage;
        const isAiAttackResolution = (
          ['attack', 'attack_result'].includes(stage.type)
          && !alreadyRevealedInStage
        ) || isAiAttackReveal;
        if (isAiAttackStage && stage.attackerInstanceId && stageAttackerSide === 'opp') {
          await showAttackDeclarationArrow({
            attackerSide: stageAttackerSide,
            attackerInstanceId: stage.attackerInstanceId,
            defenderInstanceId: stage.defenderInstanceId,
            sourceGame: stageBeforeTrapFlip,
            durationMs: 680
          });
        }
        if (isAiAttackStage && stage.game.chain?.status !== 'open') {
          setAiAttackArrow(null);
        }
        const stageRingPreTrigger = stageRingOfDefensePreTriggerResolution(
          stageBeforeTrapFlip,
          stage.game,
          lastHandledRingOfDefenseSeqRef.current
        );
        const stagePreRingGame = stageRingPreTrigger || stage.game;
        aiStagePreviousGame = await animateTrapFlipsBetweenGames(
          stageBeforeTrapFlip,
          stagePreRingGame,
          {
            activatedSourceIds,
            allowGraveTrapFlip: isAiAttackResolution || allowGraveTrapFlipForAllStages
          }
        );
        const scarecrowSeqBeforeStage = lastHandledScarecrowSeqRef.current;
        aiStagePreviousGame = await playPendingScarecrowEvents(
          aiStagePreviousGame,
          stage.game
        );
        const scarecrowNegatedInStage =
          lastHandledScarecrowSeqRef.current > scarecrowSeqBeforeStage;
        if (isAiAttackReveal) {
          if (stage.attackerInstanceId) {
            try {
              await playBattleMotionForAction(
                {
                  type: 'attack',
                  attacker_instance_id: stage.attackerInstanceId,
                  defender_instance_id: stage.defenderInstanceId
                },
                stageBeforeTrapFlip,
                stage.game,
                stageAttackerSide,
                true,
                true,
                () => applyBattleImpactLp(stage.game)
              );
            } catch (error) {
              console.error('Không thể phát hiệu ứng tấn công lật bài của AI:', error);
            }
          }
          const revealedStageGame = { ...stage.game, busy: true };
          syncDisplayedGame(revealedStageGame);
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          const revealedDefenderSide = ['me', 'opp'].find((side) =>
            revealedStageGame.field?.[side]?.mon?.some(
              (card) => card?.instance_id === stage.defenderInstanceId
            )
          );
          const revealedDefenderIndex = revealedDefenderSide
            ? revealedStageGame.field[revealedDefenderSide].mon.findIndex(
              (card) => card?.instance_id === stage.defenderInstanceId
            )
            : -1;
          const revealedDefender = revealedDefenderSide && revealedDefenderIndex >= 0
            ? revealedStageGame.field[revealedDefenderSide].mon[revealedDefenderIndex]
            : null;
          const revealedDefenderZone = revealedDefenderSide && revealedDefenderIndex >= 0
            ? boardRef.current?.querySelector(
              `[data-zone="${revealedDefenderSide}-mon-${revealedDefenderIndex}"]`
            )
            : null;
          if (
            revealedDefenderZone
            && revealedDefender
            && !revealedDefender.faceDown
            && FLIP_ACTIVATION_MONSTER_IDS.has(revealedDefender.id)
          ) {
            try {
              await playDuelEffectActivationGlow(revealedDefenderZone, 620);
            } catch (error) {
              console.error('Không thể phát sáng kích hoạt quái thú lật:', error);
            }
          } else {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 450);
            });
          }
          if (battleKey) {
            lastRevealedBattleKey = battleKey;
          }
          aiStagePreviousGame = stage.game;
          continue;
        }
        const activatedCard = ['spell', 'effect'].includes(stage.type)
          ? getAiActivatedSpellTrap(aiStagePreviousGame, stage.game)
          : null;
        const isAiCardDestruction =
          activatedCard?.card?.id === 's-card-destruction';
        const isAiMorphingJar = didResolveMorphingJar(aiStagePreviousGame, stage.game);
        const isAiHandReset = isAiCardDestruction || isAiMorphingJar;
        const equipSpellStage = ['spell', 'effect'].includes(stage.type)
          ? stageEquipSpellResolution(
            aiStagePreviousGame,
            stage.game,
            'opp'
          )
          : null;
        const aiReloadStages = stage.type === 'effect'
          && activatedCard?.card?.id === 's-reload'
          ? stageAiReloadResolution(
            aiStagePreviousGame,
            stage.game,
            activatedCard?.source === 'hand' ? activatedCard.index : null
          )
          : null;
        const existingAiSpellStIndex = (
          ['spell', 'effect'].includes(stage.type)
          && activatedCard?.source === 'hand'
          && activatedCard.card
          && !isTrapCard(activatedCard.card)
          && !equipSpellStage
          && !aiReloadStages
        )
          ? stage.game.field.opp.st.findIndex(
            (card) => card?.instance_id === activatedCard.card.instance_id
          )
          : -1;
        const aiHandSpellPlacementIndex = (
          ['spell', 'effect'].includes(stage.type)
          && activatedCard?.source === 'hand'
          && activatedCard.card
          && !isTrapCard(activatedCard.card)
          && !equipSpellStage
          && !aiReloadStages
        )
          ? (
            existingAiSpellStIndex >= 0
              ? existingAiSpellStIndex
              : aiStagePreviousGame.field.opp.st.findIndex((card) => !card)
          )
          : -1;
        const stageOrichalcosNewlyActive = Boolean(
          !isOrichalcosActiveInGame(stageBeforeTrapFlip)
          && isOrichalcosActiveInGame(stage.game)
        );
        if (stageOrichalcosNewlyActive) {
          beginOrichalcosSequenceGate();
        }
        const existingAiFieldSpellPlaced = Boolean(
          ['spell', 'effect'].includes(stage.type)
          && !isOrichalcosActiveInGame(stageBeforeTrapFlip)
          && !aiStagePreviousGame?.field?.opp?.fieldZone?.[0]
          && stage.game?.field?.opp?.fieldZone?.[0]
          && !stage.game.field.opp.fieldZone[0].faceDown
        );
        let aiSpellActivationZone = null;
        let aiFieldSpellActivated = false;
        let placedAiSpellMotion = null;
        if (existingAiFieldSpellPlaced) {
          const placedFieldCard = stage.game.field.opp.fieldZone[0];
          const fieldPlaceStage = holdOrichalcosMonstersStats(
            stagePreNewEffects(
              {
                ...aiStagePreviousGame,
                busy: true,
                hand: {
                  ...aiStagePreviousGame.hand,
                  opp: aiStagePreviousGame.hand.opp.slice(
                    0,
                    Math.max(0, aiStagePreviousGame.hand.opp.length - 1)
                  )
                },
                field: {
                  ...aiStagePreviousGame.field,
                  opp: {
                    ...aiStagePreviousGame.field.opp,
                    fieldZone: [
                      {
                        ...placedFieldCard,
                        faceDown: false,
                        _motion: placedFieldCard._motion || `${placedFieldCard.instance_id}-${Date.now()}-summon`
                      }
                    ]
                  }
                }
              },
              aiStagePreviousGame
            ),
            aiStagePreviousGame
          );
          await preloadCardArtworkImage(placedFieldCard);
          syncDisplayedGame(fieldPlaceStage);
          aiStagePreviousGame = fieldPlaceStage;
          aiFieldSpellActivated = true;
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          await new Promise((resolve) => {
            window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
          });
          const fieldZoneEl = boardRef.current?.querySelector('[data-field-zone="opp"]');
          if (fieldZoneEl) {
            try {
              await playDuelEffectActivationGlow(fieldZoneEl, 680);
            } catch (error) {
              console.error('Không thể phát sáng kích hoạt lá Phép Môi Trường:', error);
            }
          }
          if (stageOrichalcosNewlyActive && stage.game?.chain?.status === 'closed') {
            await releaseAndWaitOrichalcosIntro();
          }
        } else if (aiHandSpellPlacementIndex >= 0) {
          placedAiSpellMotion = existingAiSpellStIndex >= 0 && activatedCard.card._motion
            ? activatedCard.card._motion
            : `${activatedCard.card.instance_id}-${Date.now()}-summon`;
          const placedOppSt = aiStagePreviousGame.field.opp.st.slice();
          placedOppSt[aiHandSpellPlacementIndex] = {
            ...activatedCard.card,
            faceDown: false,
            _motion: placedAiSpellMotion
          };
          const aiSpellPlacementStage = holdOrichalcosMonstersStats(
            stagePreNewEffects(
              {
                ...aiStagePreviousGame,
                busy: true,
                hand: {
                  ...aiStagePreviousGame.hand,
                  opp: aiStagePreviousGame.hand.opp.slice(
                    0,
                    Math.max(0, aiStagePreviousGame.hand.opp.length - 1)
                  )
                },
                field: {
                  ...aiStagePreviousGame.field,
                  opp: {
                    ...aiStagePreviousGame.field.opp,
                    st: placedOppSt
                  }
                }
              },
              aiStagePreviousGame
            ),
            aiStagePreviousGame
          );
          await preloadCardArtworkImage(activatedCard.card);
          syncDisplayedGame(aiSpellPlacementStage);
          aiStagePreviousGame = aiSpellPlacementStage;
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          const oppSpellZoneWrapper = boardRef.current?.querySelector(
            `[data-zone="opp-st-${aiHandSpellPlacementIndex}"]`
          );
          aiSpellActivationZone = oppSpellZoneWrapper?.querySelector(
            '.duel-field-monster-motion, .duel-field-monster, .card'
          );
          await new Promise((resolve) => {
            window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
          });
          if (oppSpellZoneWrapper) {
            try {
              await playDuelEffectActivationGlow(oppSpellZoneWrapper, 680);
            } catch (error) {
              console.error('Không thể phát sáng kích hoạt lá Phép đối thủ:', error);
            }
          }
        }
        if (
          ['spell', 'effect'].includes(stage.type)
          && Array.isArray(stage.targetInstanceIds)
          && stage.targetInstanceIds.length > 0
        ) {
          await showEffectTargetArrow({
            sourceSide: 'opp',
            sourceInstanceId: stage.sourceInstanceId || activatedCard?.card?.instance_id || null,
            targetInstanceIds: stage.targetInstanceIds,
            sourceGame: aiStagePreviousGame,
            durationMs: 640
          });
          setAiAttackArrow(null);
        }
        if (['spell', 'effect'].includes(stage.type) && !aiSpellActivationZone && !aiFieldSpellActivated && equipSpellStage) {
          const oppEquipIdx = equipSpellStage.field?.opp?.st?.findIndex(
            (card, idx) => card && !card.faceDown && !aiStagePreviousGame?.field?.opp?.st?.[idx]
          ) ?? -1;
          const meEquipIdx = oppEquipIdx < 0
            ? (equipSpellStage.field?.me?.st?.findIndex(
              (card, idx) => card?.id === 's-nibelungs-ring' && !card.faceDown && !aiStagePreviousGame?.field?.me?.st?.[idx]
            ) ?? -1)
            : -1;
          const equipZoneEl = oppEquipIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="opp-st-${oppEquipIdx}"]`)
            : meEquipIdx >= 0
              ? boardRef.current?.querySelector(`[data-zone="me-st-${meEquipIdx}"]`)
              : null;
          if (equipZoneEl) {
            try {
              await playDuelEffectActivationGlow(equipZoneEl, 680);
            } catch (error) {
              console.error('Không thể phát sáng kích hoạt lá Phép Trang Bị:', error);
            }
          }
        }
        if (['spell', 'effect'].includes(stage.type) && aiSpellActivationZone && !aiFieldSpellActivated) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, Math.max(0, DUEL_SUMMON_DURATION_MS - DUEL_PLACEMENT_DURATION_MS));
          });
        }
        const resolvedOppKuribohLink = isAiAttackResolution
          ? (stageBeforeTrapFlip?.chain?.links || []).find(
            (link) =>
              link?.card_id === 'm-kuriboh'
              && link?.player === 'ai'
              && (stage.game?.grave?.opp || []).some(
                (graveCard) => graveCard?.instance_id === link.source_instance_id
              )
          )
          : null;
        if (resolvedOppKuribohLink) {
          const oppHandCards = Array.from(
            wrapRef.current?.querySelectorAll(
              '[data-js="hand-opp"] .hand__opponent-list .card'
            ) || []
          );
          const oppKuribohEl = oppHandCards.length
            ? oppHandCards[oppHandCards.length - 1]
            : null;
          const oppKuribohDiscardAnim = oppKuribohEl
            ? createDuelHandDiscardMotion([oppKuribohEl], 'opp', {
                jumpDuration: 420,
                flightDuration: 440
              })
            : null;
          const preOppShieldGame = {
            ...aiStagePreviousGame,
            busy: true,
            chain: { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 },
            hand: {
              ...aiStagePreviousGame.hand,
              opp: aiStagePreviousGame.hand.opp.slice(
                0,
                Math.max(0, aiStagePreviousGame.hand.opp.length - 1)
              )
            },
            grave: {
              ...aiStagePreviousGame.grave,
              opp: stage.game.grave.opp
            }
          };
          syncDisplayedGame(preOppShieldGame);
          aiStagePreviousGame = preOppShieldGame;
          if (oppKuribohDiscardAnim) {
            try {
              await oppKuribohDiscardAnim();
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ Kuriboh của đối thủ xuống Mộ:', error);
            }
          }
          setTransientKuribohShieldOpp(true);
          setKuribohFormationKey(Date.now());
          await new Promise((resolve) => window.setTimeout(resolve, 960));
        }
        if (
          isAiAttackResolution
          && !scarecrowNegatedInStage
          && stage.attackerInstanceId
          && stage.game.chain?.status !== 'open'
        ) {
          await playTransientNegateAttackChain({
            previousGame: stageBeforeTrapFlip,
            nextGame: stage.game,
            attackerSide: stageAttackerSide,
            attackerInstanceId: stage.attackerInstanceId
          });
        }
        aiStagePreviousGame = await playDiceRollAndStatCount(
          stage.game,
          aiStagePreviousGame
        );
        let preBattleStageSevenToolsHandled = false;
        const aiAttackWillProceed = Boolean(
          isAiAttackResolution
          && stage.attackerInstanceId
          && stage.game.chain?.status !== 'open'
          && !stage.game.pendingBattle?.awaitingResolution
          && (() => {
            const updatedAttacker = (stage.game.field?.[stageAttackerSide]?.mon || []).find(
              (card) => card?.instance_id === stage.attackerInstanceId
            );
            return Boolean(
              updatedAttacker
              && updatedAttacker.position !== 'defense'
              && !isMonsterAttackLockedBySpellTrap(stage.game, stageAttackerSide, updatedAttacker)
            );
          })()
        );
        if (aiAttackWillProceed) {
          const preBattleSevenTools = detectSevenToolsResolution(
            aiStagePreviousGame,
            stage.game,
            aiStagePreviousGame?.chain?.links || []
          );
          if (preBattleSevenTools) {
            await playSevenToolsActivationSequence(preBattleSevenTools, stage.game);
            preBattleStageSevenToolsHandled = true;
          }
          const aiElmaReturningIds = new Set(
            getElmaReturningCards(aiStagePreviousGame, stage.game).map(
              (entry) => entry.instanceId
            )
          );
          const preBattleMagicCylinder = getMagicCylinderRedirect(
            stageBeforeTrapFlip,
            stage.game,
            {
              type: 'attack',
              attacker_instance_id: stage.attackerInstanceId,
              defender_instance_id: stage.defenderInstanceId
            }
          );
          const preBattleStDestroyed = getAiDestroyedFieldCards(
            aiStagePreviousGame,
            stagePreRingGame
          ).filter((entry) => {
            if (entry.kind !== 'st') return false;
            const previousCard = aiStagePreviousGame?.field?.[entry.side]?.st?.[entry.index];
            if (
              EQUIP_SPELL_CARD_IDS.has(previousCard?.id)
              || aiElmaReturningIds.has(entry.instanceId)
              || (
                previousCard?.id === 's-divine-shield'
                && Boolean(stage.game?.battleDestructionProtection?.[entry.side])
              )
              || (
                preBattleMagicCylinder
                && (
                  entry.instanceId === preBattleMagicCylinder.trapInstanceId
                  || previousCard?.id === 't-magic-cylinder'
                )
              )
            ) {
              return false;
            }
            return true;
          });
          const preBattleStZones = preBattleStDestroyed
            .map(({ side, kind, index }) =>
              boardRef.current?.querySelector(`[data-zone="${side}-${kind}-${index}"]`)
            )
            .filter(Boolean);
          if (preBattleStZones.length) {
            const preBattleStIds = preBattleStZones
              .map((zone) => zone?.dataset?.cardInstanceId)
              .filter(Boolean);
            if (preBattleStIds.length) {
              setBurstingDestructionIds(preBattleStIds);
            }
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDestructionMotion({
                destroyedZones: preBattleStZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy Bẫy trước trận chiến:', error);
            } finally {
              hideDestroyedZones(preBattleStZones);
            }
            const preBattleIdSet = new Set(preBattleStDestroyed.map((entry) => entry.instanceId));
            const preBattleClearedGame = {
              ...aiStagePreviousGame,
              busy: true,
              ...(preBattleSevenTools ? {
                lp: {
                  ...aiStagePreviousGame.lp,
                  [preBattleSevenTools.side]: stage.game.lp[preBattleSevenTools.side]
                }
              } : {}),
              field: {
                ...aiStagePreviousGame.field,
                me: {
                  ...aiStagePreviousGame.field.me,
                  st: aiStagePreviousGame.field.me.st.map((card) =>
                    card && preBattleIdSet.has(card.instance_id) ? null : card
                  )
                },
                opp: {
                  ...aiStagePreviousGame.field.opp,
                  st: aiStagePreviousGame.field.opp.st.map((card) =>
                    card && preBattleIdSet.has(card.instance_id) ? null : card
                  )
                }
              }
            };
            syncDisplayedGame(preBattleClearedGame);
            aiStagePreviousGame = preBattleClearedGame;
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(resolve);
              });
            });
          }
          await playNewBattleShieldFormationIfNeeded(stageBeforeTrapFlip, stage.game);
          const shieldDestroyResult = await destroyResolvedDivineShields(aiStagePreviousGame, stage.game);
          aiStagePreviousGame = shieldDestroyResult.nextGame;
        }
        if (
          isAiAttackResolution
          && !scarecrowNegatedInStage
          && stage.attackerInstanceId
          && stage.game.chain?.status !== 'open'
          && !stage.game.pendingBattle?.awaitingResolution
        ) {
          setAiAttackArrow(null);
          const battleImpact = createBattleImpactHandlers(
            stage.game,
            (settledRingGame) => { aiStagePreviousGame = settledRingGame; }
          );
          try {
            await playBattleMotionForAction(
              {
                type: 'attack',
                attacker_instance_id: stage.attackerInstanceId,
                defender_instance_id: stage.defenderInstanceId
              },
              stageBeforeTrapFlip,
              stage.game,
              stageAttackerSide,
              true,
              true,
              battleImpact.onImpact
            );
            await battleImpact.awaitPendingRing();
          } catch (error) {
            console.error('Không thể phát hiệu ứng tấn công của đối thủ:', error);
          }
        }
        const stageCyberJarPlan = buildCyberJarPresentationStages(
          aiStagePreviousGame,
          stage.game,
          lastHandledCyberJarSeqRef.current
        );
        const mobiusPreStage = stageMobiusPreTriggerResolution(
          aiStagePreviousGame,
          stage.game,
          lastHandledMobiusSeqRef.current
        );
        const blackLusterPreStage = stageBlackLusterPreTriggerResolution(
          aiStagePreviousGame,
          mobiusPreStage || stage.game,
          lastHandledBlackLusterSeqRef.current
        );
        const chaosEmperorPreStage = stageChaosEmperorPreTriggerResolution(
          aiStagePreviousGame,
          blackLusterPreStage || mobiusPreStage || stage.game,
          lastHandledChaosEmperorSeqRef.current
        );
        const ringPreStage = stageRingOfDefensePreTriggerResolution(
          aiStagePreviousGame,
          chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || stage.game,
          lastHandledRingOfDefenseSeqRef.current
        );
        const preTriggerStage = ringPreStage || chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage;
        const sliferPreStage = stageSliferPreTriggerResolution(
          aiStagePreviousGame,
          preTriggerStage || stage.game,
          lastHandledSliferSeqRef.current
        );
        const heldNewEffectsStage = stagePreNewEffects(
          sliferPreStage || preTriggerStage || stage.game,
          aiStagePreviousGame
        );
        const stagePreCatapultSource = stageCyberJarPlan?.preDrawGame || heldNewEffectsStage || stage.game;
        const catapultPreStage = stagePreCatapultImpact(
          stagePreCatapultSource,
          aiStagePreviousGame,
          lastHandledCatapultSeqRef.current
        );
        const stageSevenToolsResolution = preBattleStageSevenToolsHandled
          ? null
          : detectSevenToolsResolution(
            aiStagePreviousGame,
            stage.game,
            aiStagePreviousGame?.chain?.links || []
          );
        const stageEffectiveTarget = catapultPreStage || stagePreCatapultSource;
        const destroyedCards = getAiDestroyedFieldCards(
          aiStagePreviousGame,
          stageEffectiveTarget
        );
        const revivedJamCards = getRevivedJamCards(
          aiStagePreviousGame,
          stageEffectiveTarget
        );
        const destroyedZones = [
          ...destroyedCards,
          ...revivedJamCards.map(({ side, prevIndex, instanceId }) => ({
            side,
            kind: 'mon',
            index: prevIndex,
            instanceId
          }))
        ].map(({ side, kind, index }) =>
          kind === 'fieldZone'
            ? boardRef.current?.querySelector(`[data-field-zone="${side}"]`)
            : boardRef.current?.querySelector(
              `[data-zone="${side}-${kind}-${index}"]`
            )
        ).filter(Boolean);
        const hasDestroyedMonster = destroyedCards.some((card) => card.kind === 'mon');
        const hasSummonedMonster = hasNewlySummonedMonster(
          aiStagePreviousGame,
          stageEffectiveTarget,
          { includeFaceDown: hasDestroyedMonster }
        );
        const summonStage = hasDestroyedMonster
          ? stageMonsterSummonResolution(aiStagePreviousGame, stageEffectiveTarget, {
            includeFaceDown: true
          })
          : null;
        const baseDestructionStage = (destroyedCards.length || revivedJamCards.length)
          ? stageFieldDestructionResolution(
            aiStagePreviousGame,
            summonStage || stageEffectiveTarget
          ) || {
            ...stageEffectiveTarget,
            busy: true,
            field: {
              ...stageEffectiveTarget.field,
              me: { ...stageEffectiveTarget.field.me, mon: stageEffectiveTarget.field.me.mon.slice() },
              opp: { ...stageEffectiveTarget.field.opp, mon: stageEffectiveTarget.field.opp.mon.slice() }
            }
          }
          : null;
        if (baseDestructionStage && revivedJamCards.length) {
          revivedJamCards.forEach(({ side, prevIndex, nextIndex }) => {
            const prevCard = aiStagePreviousGame.field[side]?.mon?.[prevIndex] || null;
            if (nextIndex !== prevIndex) {
              baseDestructionStage.field[side].mon[nextIndex] = null;
            }
            baseDestructionStage.field[side].mon[prevIndex] = prevCard;
          });
        }
        const destructionStage = baseDestructionStage;
        const stageDisplayGame = equipSpellStage
          || aiReloadStages?.activationStage
          || destructionStage
          || stageEffectiveTarget;
        if (equipSpellStage) {
          const targetInstanceId = equipSpellStage.field.opp.st.find((card) =>
            EQUIP_SPELL_CARD_IDS.has(card?.id)
            && !aiStagePreviousGame.field.opp.st.some(
              (previousCard) =>
                previousCard?.instance_id === card.instance_id
                && !previousCard.faceDown
            )
          )?.target_instance_id;
          const targetSide = ['me', 'opp'].find((side) =>
            equipSpellStage.field[side].mon.some(
              (card) => card?.instance_id === targetInstanceId
            )
          );
          const targetIndex = targetSide
            ? equipSpellStage.field[targetSide].mon.findIndex(
              (card) => card?.instance_id === targetInstanceId
            )
            : -1;
          setAiEquipTargetZoneKey(
            targetIndex >= 0 ? `${targetSide}-mon-${targetIndex}` : null
          );
        }
        const aiDiscardedCards = stage.type === 'discard'
          ? getAiDiscardedCards(aiStagePreviousGame, stage.game)
          : [];
        const aiDiscardElements = aiDiscardedCards.length
          ? Array.from(
            wrapRef.current?.querySelectorAll(
              '[data-js="hand-opp"] .hand__opponent-list .card'
            ) || []
          ).slice(-aiDiscardedCards.length)
          : [];
        const aiHandDiscardMotion = aiDiscardElements.length
          && aiDiscardElements.length === aiDiscardedCards.length
          ? createDuelHandDiscardMotion(
            aiDiscardElements,
            'opp',
            {
              jumpDuration: DUEL_TRICKY_DISCARD_JUMP_DURATION_MS,
              flightDuration: DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS
            }
          )
          : null;
        let animatedControlTransfer = false;
        let delayedDiscardSummonStage = false;
        if (aiHandDiscardMotion) {
          const discardedInstanceIds = new Set(
            aiDiscardedCards.map((card) => card.instance_id)
          );
          const rawDiscardBase = destructionStage || stage.game;
          const summonHeldBase = stageMonsterSummonResolution(
            aiStagePreviousGame,
            rawDiscardBase
          );
          delayedDiscardSummonStage = Boolean(summonHeldBase);
          const discardBaseGame = summonHeldBase || rawDiscardBase;
          const discardStage = {
            ...discardBaseGame,
            busy: true,
            grave: {
              ...discardBaseGame.grave,
              opp: discardBaseGame.grave.opp.filter(
                (card) => !discardedInstanceIds.has(card?.instance_id)
              )
            }
          };
          const discardAnimation = aiHandDiscardMotion();
          syncDisplayedGame(discardStage);
          try {
            await discardAnimation;
          } catch (error) {
            console.error('Không thể phát hiệu ứng bỏ bài của AI vào Mộ:', error);
          }
          const afterDiscardStage =
            destructionStage ||
            (stage.game?.exodiaWinner
              ? {
                  ...stage.game,
                  lp: {
                    ...stage.game.lp,
                    [stage.game.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.lp[
                        stage.game.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  field: {
                    ...stage.game.field,
                    [stage.game.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.field[
                        stage.game.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  grave:
                    stage.game.grave && aiStagePreviousGame.grave
                      ? {
                          ...stage.game.grave,
                          [stage.game.exodiaWinner === 'me' ? 'opp' : 'me']:
                            aiStagePreviousGame.grave[
                              stage.game.exodiaWinner === 'me' ? 'opp' : 'me'
                            ]
                        }
                      : stage.game.grave
                }
              : stage.game);
          syncDisplayedGame(afterDiscardStage);
          if (delayedDiscardSummonStage) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 200);
            });
          }
        } else if (isAiHandReset) {
          if (isAiMorphingJar && destroyedZones.length) {
            const destroyedInstanceIds = destroyedZones
              .map((zone) => zone?.dataset?.cardInstanceId)
              .filter(Boolean);
            if (destroyedInstanceIds.length) {
              setBurstingDestructionIds(destroyedInstanceIds);
            }
            try {
              await playDuelDestructionMotion({
                destroyedZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy Bình Biến Hóa:', error);
            } finally {
              hideDestroyedZones(destroyedZones);
            }
          }
          const playerDiscardSources = Array.from(
            wrapRef.current?.querySelectorAll('[data-js="hand-me"] .card') || []
          );
          const opponentDiscardSources = Array.from(
            wrapRef.current?.querySelectorAll(
              '[data-js="hand-opp"] .hand__opponent-list .card'
            ) || []
          );
          const discardAnimations = [
            ...(playerDiscardSources.length ? [createDuelHandDiscardMotion(playerDiscardSources, 'me')()] : []),
            ...(opponentDiscardSources.length ? [createDuelHandDiscardMotion(opponentDiscardSources, 'opp')()] : [])
          ];
          const handResetBase = isAiMorphingJar ? stage.game : (destructionStage || stage.game);
          const cardDestructionBase = stageCardDestructionResolution(handResetBase);
          syncDisplayedGame(cardDestructionBase);
          if (discardAnimations.length) {
            try {
              await Promise.all(discardAnimations);
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ bài trên tay:', error);
            }
          }
          const redrawnStage = applyOppHandDrawMotions(
            { ...handResetBase, busy: true },
            0,
            true
          );
          syncDisplayedGame(redrawnStage);
          if (isAiMorphingJar) {
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        } else {
          const stageMillExcluded = isAiHandReset ? ['me', 'opp'] : [];
          const holdAiStageMills = (candidate) => (
            !stageCyberJarPlan && !isAiCardDestruction && candidate
              ? holdMilledCardsForStaging(aiStagePreviousGame, candidate, stageMillExcluded).stagedGame
              : candidate
          );
          const rawVisibleStageDisplayGame = stageDisplayGame?.exodiaWinner
            ? {
                ...stageDisplayGame,
                lp: {
                  ...stageDisplayGame.lp,
                  [stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                    aiStagePreviousGame.lp[
                      stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me'
                    ]
                },
                field: {
                  ...stageDisplayGame.field,
                  [stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                    aiStagePreviousGame.field[
                      stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me'
                    ]
                },
                grave:
                  stageDisplayGame.grave && aiStagePreviousGame.grave
                    ? {
                        ...stageDisplayGame.grave,
                        [stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                          aiStagePreviousGame.grave[
                            stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me'
                          ]
                      }
                    : stageDisplayGame.grave
              }
            : stageDisplayGame;
          const visibleStageDisplayGame = holdAiStageMills(rawVisibleStageDisplayGame);
          let drawnStageOppHand = null;
          await animateFieldToHandReturns(
            aiStagePreviousGame,
            visibleStageDisplayGame
          );
          animatedControlTransfer = await animateControlTransfers(
            aiStagePreviousGame,
            visibleStageDisplayGame
          );
          if (!animatedControlTransfer) {
            if (orichalcosGateRef.current.holdMount || orichalcosGateRef.current.waitPromise) {
              const heldBeforeOrichalcos = holdOrichalcosMonstersStats(
                visibleStageDisplayGame,
                aiStagePreviousGame
              );
              syncDisplayedGame(heldBeforeOrichalcos);
              await releaseAndWaitOrichalcosIntro();
            }
            const aiOrichalcosPreBoost = holdPreBuffNewMonsters(
              visibleStageDisplayGame,
              aiStagePreviousGame
            );
            if (aiOrichalcosPreBoost) {
              syncDisplayedGame(aiOrichalcosPreBoost);
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
              });
            }
            const rawSyncedStageDisplayGame = visibleStageDisplayGame?.busy
              ? visibleStageDisplayGame
              : { ...visibleStageDisplayGame, busy: true };
            const syncedStageDisplayGame = (
              existingAiSpellStIndex >= 0
              && placedAiSpellMotion
              && rawSyncedStageDisplayGame?.field?.opp?.st?.[existingAiSpellStIndex]
              && rawSyncedStageDisplayGame.field.opp.st[existingAiSpellStIndex]._motion !== placedAiSpellMotion
            )
              ? {
                  ...rawSyncedStageDisplayGame,
                  field: {
                    ...rawSyncedStageDisplayGame.field,
                    opp: {
                      ...rawSyncedStageDisplayGame.field.opp,
                      st: rawSyncedStageDisplayGame.field.opp.st.map((card, idx) => (
                        idx === existingAiSpellStIndex && card
                          ? { ...card, _motion: placedAiSpellMotion }
                          : card
                      ))
                    }
                  }
                }
              : rawSyncedStageDisplayGame;
            const oppDeckDrawnBySpell = (
              aiHandSpellPlacementIndex >= 0
              || ['s-pot-of-greed', 's-card-of-sanctity'].includes(activatedCard?.card?.id)
            )
              ? Math.max(
                0,
                (stageBeforeTrapFlip?.deck?.opp?.length || 0) - (stage.game?.deck?.opp?.length || 0)
              )
              : 0;
            const syncedStageWithDraws = oppDeckDrawnBySpell > 0
              ? applyOppHandDrawMotions(syncedStageDisplayGame, oppDeckDrawnBySpell)
              : syncedStageDisplayGame;
            drawnStageOppHand = (
              oppDeckDrawnBySpell > 0
              && !stageCyberJarPlan
              && !isAiHandReset
            )
              ? (syncedStageWithDraws.hand?.opp || null)
              : null;
            const stageRebornPreHoldEvents = (stage.game?.lastRebornEvents || []).filter(
              (entry) => entry?.seq > lastHandledRebornSeqRef.current
            );
            const syncedStageReady = (
              stageRebornPreHoldEvents.length
              && !stageCyberJarPlan
              && !isAiMorphingJar
              && !sliferPreStage
            )
              ? holdUnseenRebornEntities(
                syncedStageWithDraws,
                stageRebornPreHoldEvents,
                aiStagePreviousGame
              )
              : syncedStageWithDraws;
            syncDisplayedGame(syncedStageReady);
          }
        }
        const drawnCount = stageCyberJarPlan
          ? 0
          : Math.max(
            0,
            stage.game.hand.me.length - aiStagePreviousGame.hand.me.length,
            stage.game.hand.opp.length - aiStagePreviousGame.hand.opp.length,
            isAiHandReset
              ? Math.max(stage.game.hand.me.length, stage.game.hand.opp.length)
              : 0,
            (
              aiHandSpellPlacementIndex >= 0
              || ['s-pot-of-greed', 's-card-of-sanctity'].includes(activatedCard?.card?.id)
            )
              ? Math.max(
                0,
                (stageBeforeTrapFlip?.deck?.opp?.length || 0) - (stage.game?.deck?.opp?.length || 0)
              )
              : 0
          );
        const hasStatChange = ['me', 'opp'].some((side) =>
          (stageEffectiveTarget?.field?.[side]?.mon || []).some((nextMon) => {
            if (!nextMon?.instance_id || nextMon.faceDown) return false;
            const prevMon = (aiStagePreviousGame?.field?.[side]?.mon || []).find(
              (card) => card?.instance_id === nextMon.instance_id
            );
            if (!prevMon || prevMon.faceDown) return false;
            return prevMon.atk !== nextMon.atk || prevMon.def !== nextMon.def;
          })
        );
        const hasLpChange = Boolean(
          stageEffectiveTarget?.lp
          && aiStagePreviousGame?.lp
          && (
            stageEffectiveTarget.lp.me !== aiStagePreviousGame.lp.me
            || stageEffectiveTarget.lp.opp !== aiStagePreviousGame.lp.opp
          )
        );
        const drawEffectDelay = drawnCount > 0 && stage.type !== 'draw'
          ? getDrawSequenceDuration(drawnCount) + 160
          : 0;
        const summonEffectDelay = hasSummonedMonster && !summonStage && !aiHandDiscardMotion
          ? DUEL_SUMMON_DURATION_MS + 200
          : 0;
        const statOrLpEffectDelay = Math.max(
          hasStatChange ? 740 : 0,
          hasLpChange && !hasDestroyedMonster && !hasSummonedMonster ? 550 : 0
        );
        const preDestructionEffectDelay = summonStage
          ? 0
          : Math.max(drawEffectDelay, summonEffectDelay, statOrLpEffectDelay);
        const stageDelay = stage.type === 'abandon'
          ? 0
          : stage.type === 'phase'
          ? 120
          : aiReloadStages
          ? 0
          : equipSpellStage
          ? DUEL_PLACEMENT_DURATION_MS + 120
          : stage.type === 'draw'
          ? getDrawSequenceDuration(Math.max(1, drawnCount)) + 180
          : stage.type === 'set'
            ? Math.max(600, DUEL_PLACEMENT_DURATION_MS + 140)
          : stage.type === 'summon'
            ? (summonStage ? 0 : DUEL_SUMMON_DURATION_MS + 200)
            : stage.type === 'discard'
              ? 0
              : destructionStage
                ? Math.max(110, preDestructionEffectDelay)
                : Math.max(550, preDestructionEffectDelay);
        const sequencedStageDelay = Math.max(
          stageDelay,
          summonEffectDelay
        );
        if (sequencedStageDelay > 0) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, sequencedStageDelay);
          });
        }
        if (aiReloadStages) {
          const returnSources = Array.from(
            wrapRef.current?.querySelectorAll(
              '[data-js="hand-opp"] .hand__opponent-list .card'
            ) || []
          );
          const returnAnimation = createDuelHandReturnMotion(
            returnSources,
            'opp'
          );
          try {
            await returnAnimation();
          } catch (error) {
            console.error('Không thể phát hiệu ứng AI đưa bài về Bộ bài:', error);
          }

          syncDisplayedGame(aiReloadStages.shuffleStage);
          await new Promise((resolve) => {
            window.requestAnimationFrame(resolve);
          });
          try {
            await playDuelDeckShuffleMotion('opp');
          } catch (error) {
            console.error('Không thể phát hiệu ứng AI xáo trộn Bộ bài:', error);
          }

          syncDisplayedGame(aiReloadStages.drawStage);
          await new Promise((resolve) => {
            window.setTimeout(
              resolve,
              getDrawSequenceDuration(aiReloadStages.drawnCount) + 80
            );
          });
        }
        if (equipSpellStage && !animatedControlTransfer && !destructionStage) {
          const heldEquipStage = (!stageCyberJarPlan && !isAiCardDestruction)
            ? holdMilledCardsForStaging(aiStagePreviousGame, stage.game).stagedGame
            : stage.game;
          syncDisplayedGame(heldEquipStage);
        }
        if (equipSpellStage) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 740);
          });
          setAiEquipTargetZoneKey(null);
        }
        const unseenStageRebornEvents = (stage.game?.lastRebornEvents || []).filter(
          (entry) => entry?.seq > lastHandledRebornSeqRef.current
        );
        let activeStageDestructionZones = destroyedZones;
        if (unseenStageRebornEvents.length && !isAiMorphingJar) {
          const rawPreRebornBase = preserveOppDrawnHand(
            holdMilledCardsForStaging(
              aiStagePreviousGame,
              destructionStage || stageEffectiveTarget
            ).stagedGame,
            drawnStageOppHand
          );
          const preRebornBase = (!sliferPreStage && !stageCyberJarPlan)
            ? holdUnseenRebornEntities(
              rawPreRebornBase,
              unseenStageRebornEvents,
              aiStagePreviousGame
            )
            : rawPreRebornBase;
          if (preRebornBase && getDisplayedGame() !== preRebornBase) {
            syncDisplayedGame(preRebornBase);
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
          }
          const postRebornStage = await playPendingRebornEvents(
            stage.game,
            getDisplayedGame()
          );
          aiStagePreviousGame = postRebornStage;
          if (destroyedZones.length) {
            for (const rebornEv of unseenStageRebornEvents) {
              if (rebornEv?.card?.id !== 'm-night-assailant') continue;
              const assailantZone = boardRef.current?.querySelector(
                `[data-zone="${rebornEv.side}-mon-${rebornEv.zoneIndex}"]`
              );
              if (assailantZone) {
                try {
                  await playDuelEffectActivationGlow(assailantZone, 560);
                } catch (error) {
                  console.error('Không thể phát sáng kích hoạt Kẻ Tấn Công Bóng Đêm:', error);
                }
              }
            }
          }
        }
        if (!isAiMorphingJar && (destructionStage || revivedJamCards.length)) {
          const refreshedDestructionCards = unseenStageRebornEvents.length
            ? getAiDestroyedFieldCards(aiStagePreviousGame, stageEffectiveTarget)
            : destroyedCards;
          activeStageDestructionZones = refreshedDestructionCards
            .concat(
              revivedJamCards.map(({ side, prevIndex, instanceId }) => ({
                side,
                kind: 'mon',
                index: prevIndex,
                instanceId
              }))
            )
            .map(({ side, kind, index }) =>
              kind === 'fieldZone'
                ? boardRef.current?.querySelector(`[data-field-zone="${side}"]`)
                : boardRef.current?.querySelector(`[data-zone="${side}-${kind}-${index}"]`)
            )
            .filter(Boolean);
          const effectiveDestructionSource = unseenStageRebornEvents.length
            ? (stageFieldDestructionResolution(
              aiStagePreviousGame,
              summonStage || stageEffectiveTarget
            ) || null)
            : destructionStage;
          const baseVisibleDestructionStage = effectiveDestructionSource?.exodiaWinner
            ? {
                ...effectiveDestructionSource,
                lp: {
                  ...effectiveDestructionSource.lp,
                  [effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me']:
                    aiStagePreviousGame.lp[
                      effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me'
                    ]
                },
                field: {
                  ...effectiveDestructionSource.field,
                  [effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me']:
                    aiStagePreviousGame.field[
                      effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me'
                    ]
                },
                grave:
                  effectiveDestructionSource.grave && aiStagePreviousGame.grave
                    ? {
                        ...effectiveDestructionSource.grave,
                        [effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me']:
                          aiStagePreviousGame.grave[
                            effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me'
                          ]
                      }
                    : effectiveDestructionSource.grave
              }
            : effectiveDestructionSource;
          const rawVisibleDestructionStage = (
            baseVisibleDestructionStage
            && stageSevenToolsResolution
          )
            ? {
                ...baseVisibleDestructionStage,
                lp: {
                  ...baseVisibleDestructionStage.lp,
                  [stageSevenToolsResolution.side]:
                    aiStagePreviousGame.lp[stageSevenToolsResolution.side]
                }
              }
            : baseVisibleDestructionStage;
          const millHeldDestructionStage = (!stageCyberJarPlan && !isAiCardDestruction && rawVisibleDestructionStage)
            ? holdMilledCardsForStaging(aiStagePreviousGame, rawVisibleDestructionStage).stagedGame
            : rawVisibleDestructionStage;
          const visibleDestructionStage = preserveOppDrawnHand(
            (
              millHeldDestructionStage
              && holdPreDestructionMonsterStats(millHeldDestructionStage, aiStagePreviousGame)
            ) || millHeldDestructionStage,
            drawnStageOppHand
          );
          if (
            visibleDestructionStage
            && getDisplayedGame() !== visibleDestructionStage
          ) {
            syncDisplayedGame(visibleDestructionStage);
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
          }
          if (!stage.game?.exodiaWinner && stageSevenToolsResolution) {
            await playSevenToolsActivationSequence(stageSevenToolsResolution, stage.game);
          }
          if (!stage.game?.exodiaWinner && activeStageDestructionZones.length) {
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDestructionMotion({
                destroyedZones: activeStageDestructionZones,
                board: boardRef.current,
                onTargetStart: (targetEl) => {
                  const targetId = resolveTargetInstanceId(targetEl);
                  if (targetId) {
                    setBurstingDestructionIds((prev) => (
                      prev.includes(targetId) ? prev : [...prev, targetId]
                    ));
                  }
                }
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy bài của AI:', error);
            } finally {
              hideDestroyedZones(activeStageDestructionZones);
            }
          }
          if (
            destructionStage
            && !revivedJamCards.length
            && !stageCyberJarPlan
            && !isAiCardDestruction
            && getMillEventsBetweenStages(aiStagePreviousGame, stage.game).length > 0
          ) {
            const postAiDestructionPreMill = preserveOppDrawnHand(
              holdMilledCardsForStaging(
                aiStagePreviousGame,
                { ...stage.game, busy: true }
              ).stagedGame,
              drawnStageOppHand
            );
            syncDisplayedGame(postAiDestructionPreMill);
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            setTransientAttackLockChains([]);
            await new Promise((resolve) => window.setTimeout(resolve, 260));
          }
          if (revivedJamCards.length) {
            const preRevivalField = {
              me: { ...stage.game.field.me, mon: stage.game.field.me.mon.slice() },
              opp: { ...stage.game.field.opp, mon: stage.game.field.opp.mon.slice() }
            };
            const revivalSummonField = {
              me: { ...stage.game.field.me, mon: stage.game.field.me.mon.slice() },
              opp: { ...stage.game.field.opp, mon: stage.game.field.opp.mon.slice() }
            };
            revivedJamCards.forEach(({ side, nextIndex, card }) => {
              preRevivalField[side].mon[nextIndex] = null;
              revivalSummonField[side].mon[nextIndex] = {
                ...card,
                _motion: `${card.instance_id}-revival-${Date.now()}-summon`
              };
            });
            dispatch({
              type: 'serverSync',
              game: { ...stage.game, busy: true, field: preRevivalField }
            });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(resolve);
              });
            });
            syncDisplayedGame({ ...stage.game, field: revivalSummonField });
            setTransientAttackLockChains([]);
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 80);
            });
          } else {
            const visibleStageGame = stageEffectiveTarget?.exodiaWinner
              ? {
                  ...stageEffectiveTarget,
                  lp: {
                    ...stageEffectiveTarget.lp,
                    [stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.lp[
                        stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  field: {
                    ...stageEffectiveTarget.field,
                    [stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.field[
                        stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  grave:
                    stageEffectiveTarget.grave && aiStagePreviousGame.grave
                      ? {
                          ...stageEffectiveTarget.grave,
                          [stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me']:
                            aiStagePreviousGame.grave[
                              stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me'
                            ]
                        }
                      : stageEffectiveTarget.grave
                }
              : stageEffectiveTarget;
            const syncedStageGame = visibleStageGame?.busy
              ? visibleStageGame
              : { ...visibleStageGame, busy: true };
            setBurstingDestructionIds([]);
            setTransientAttackLockChains([]);
            const elmaTargetStage = preserveOppDrawnHand(
              (!stageCyberJarPlan && !isAiCardDestruction)
                ? holdMilledCardsForStaging(aiStagePreviousGame, syncedStageGame).stagedGame
                : syncedStageGame,
              drawnStageOppHand
            );
            const postDestructionPreBuff = (
              (summonStage ? holdPreBuffNewMonsters(elmaTargetStage, aiStagePreviousGame) : null)
              || (activeStageDestructionZones.length ? holdPreDestructionMonsterStats(elmaTargetStage, aiStagePreviousGame) : null)
            );
            await playElmaGraveToHandReturn(aiStagePreviousGame, postDestructionPreBuff || elmaTargetStage);
            if (!visibleStageGame?.exodiaWinner) {
              setDestroyedFieldIds([]);
            }
            if (visibleStageGame?.pendingDecision?.type === 'select_graveyard_card') {
              await new Promise((resolve) => {
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(resolve);
                });
              });
            }
            if (summonStage) {
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 200);
              });
            } else if (activeStageDestructionZones.length && !visibleStageGame?.exodiaWinner && !isLastAiStage) {
              await new Promise((resolve) => {
                window.setTimeout(resolve, 350);
              });
            }
            if (postDestructionPreBuff) {
              syncDisplayedGame(elmaTargetStage);
              await new Promise((resolve) => {
                window.setTimeout(resolve, 740);
              });
            }
          }
        }
        let settledStageGame = stripHandledRebornMotionsSince(
          stageCyberJarPlan
            ? (await playPendingCyberJarEvents(stageCyberJarPlan, stage.game) || stage.game)
            : preserveOppDrawnHand(stage.game, drawnStageOppHand),
          stageRebornSeqFloor
        );
        await animateMillTransition(
          aiStagePreviousGame,
          settledStageGame,
          isAiHandReset ? ['me', 'opp'] : [],
          getDisplayedGame()
        );
        if (sliferPreStage) {
          await playPendingSliferTriggers(settledStageGame, getDisplayedGame());
          if (!settledStageGame?.exodiaWinner) {
            syncDisplayedGame({ ...settledStageGame, busy: true });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
        if (catapultPreStage) {
          settledStageGame = await playPendingCatapultFireballs(
            settledStageGame,
            getDisplayedGame()
          );
        }
        settledStageGame = stripHandledRebornMotionsSince(
          await playPostResolutionNewEffects(
            settledStageGame,
            getDisplayedGame()
          ),
          stageRebornSeqFloor
        );
        if (mobiusPreStage) {
          settledStageGame = await playPendingMobiusTriggers(
            settledStageGame,
            getDisplayedGame()
          );
          if (!settledStageGame?.exodiaWinner) {
            syncDisplayedGame({ ...settledStageGame, busy: true });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
        const hasUnseenBlackLuster = (settledStageGame?.lastBlackLusterTriggers || []).some(
          (entry) => entry?.seq > lastHandledBlackLusterSeqRef.current
        );
        if (blackLusterPreStage || hasUnseenBlackLuster) {
          settledStageGame = await playPendingBlackLusterTriggers(
            settledStageGame,
            getDisplayedGame()
          );
          if (!settledStageGame?.exodiaWinner) {
            syncDisplayedGame({ ...settledStageGame, busy: true });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
        const hasUnseenChaosEmperor = (settledStageGame?.lastChaosEmperorTriggers || []).some(
          (entry) => entry?.seq > lastHandledChaosEmperorSeqRef.current
        );
        if (chaosEmperorPreStage || hasUnseenChaosEmperor) {
          settledStageGame = await playPendingChaosEmperorTriggers(
            settledStageGame,
            getDisplayedGame()
          );
          if (!settledStageGame?.exodiaWinner) {
            syncDisplayedGame({ ...settledStageGame, busy: true });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
        const hasUnseenRingOfDefense = (stage.game?.lastRingOfDefenseEvents || []).some(
          (entry) => entry?.seq > lastHandledRingOfDefenseSeqRef.current
        );
        if (hasUnseenRingOfDefense) {
          settledStageGame = await playPendingRingOfDefenseEvents(
            stage.game,
            getDisplayedGame()
          );
          if (!settledStageGame?.exodiaWinner) {
            syncDisplayedGame({ ...settledStageGame, busy: true });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
        if (runDicePerStage) {
          settledStageGame = await playDiceRollAndStatCount(
            settledStageGame,
            getDisplayedGame()
          );
        }
        aiStagePreviousGame = settledStageGame?.exodiaWinner
          ? {
              ...settledStageGame,
              lp: {
                ...settledStageGame.lp,
                [settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                  aiStagePreviousGame.lp[
                    settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me'
                  ]
              },
              field: {
                ...settledStageGame.field,
                [settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                  aiStagePreviousGame.field[
                    settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me'
                  ]
              },
              grave:
                settledStageGame.grave && aiStagePreviousGame.grave
                  ? {
                      ...settledStageGame.grave,
                      [settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                        aiStagePreviousGame.grave[
                          settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me'
                        ]
                    }
                  : settledStageGame.grave
            }
          : settledStageGame;
        exodiaBaseline = aiStagePreviousGame;
        await clearScarecrowChainsOnStageTurnChange(stage, stageBeforeTrapFlip);
        const waitingForPlayerInput = Boolean(
          stage.game?.over
          || stage.game?.pendingDecision
          || (
            stage.game?.chain?.status === 'open'
            && stage.game?.chain?.priority_player === 'player'
          )
        );
        if (!isLastAiStage && !waitingForPlayerInput && stage.type !== 'phase' && stage.type !== 'abandon') {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 420);
          });
        }
      }
      return aiStagePreviousGame;
    };

    return {
      animatedTrapFlipIds,
      isTrapCard,
      isFlippableSpellTrapCard,
      findTrapZoneElement,
      setExodiaBaseline: (nextBaseline) => { exodiaBaseline = nextBaseline; },
      maskExodiaOutcomeForVideo,
      animateFieldToHandReturns,
      animateControlTransfers,
      playElmaGraveToHandReturn,
      animateTrapFlipsBetweenGames,
      playPendingScarecrowEvents,
      revealNewChainLinks,
      animateMillTransition,
      playDiceRollAndStatCount,
      playPendingCyberJarEvents,
      playPendingSliferTriggers,
      playPendingMobiusTriggers,
      playPendingBlackLusterTriggers,
      playPendingChaosEmperorTriggers,
      playNewBattleShieldFormationIfNeeded,
      destroyResolvedDivineShields,
      playPendingRingOfDefenseEvents,
      createBattleImpactHandlers,
      stagePreCatapultImpact,
      playPendingCatapultFireballs,
      playPendingRebornEvents,
      stagePreNewEffects,
      playPendingNibelungDrawEvents,
      playPostResolutionNewEffects,
      detectSevenToolsResolution,
      playSevenToolsActivationSequence,
      applyBattleImpactLp,
      clearScarecrowChainsOnStageTurnChange,
      runActionStages
    };
  };

  useEffect(() => {
    if (!matchId || !game?.authoritative || game.mode !== 'pvp' || game.over) {
      return undefined;
    }
    let cancelled = false;
    let pollTimer = null;
    let queuedWsResponse = null;

    const mergeQueuedPvpResponse = (existing, incoming) => {
      if (!existing) return incoming;
      const mergedMap = new Map();
      [...(existing.pvp_events || []), ...(incoming.pvp_events || [])].forEach((ev) => {
        if (ev?.version != null) mergedMap.set(ev.version, ev);
      });
      const mergedEvents = Array.from(mergedMap.values()).sort((a, b) => a.version - b.version);
      return Number(incoming.version || 0) >= Number(existing.version || 0)
        ? { ...incoming, ...(mergedEvents.length ? { pvp_events: mergedEvents } : {}) }
        : { ...existing, ...(mergedEvents.length ? { pvp_events: mergedEvents } : {}) };
    };

    let socket = null;
    let consecutiveSyncErrors = 0;
    let terminalSyncStopped = false;
    let lastSyncWarningKey = '';
    const scheduleNext = (delay) => {
      if (cancelled || terminalSyncStopped) return;
      if (pollTimer) window.clearTimeout(pollTimer);
      const effectiveDelay = delay ?? getPvpPollRetryDelayMs(
        consecutiveSyncErrors,
        Boolean(socket?.isOpen())
      );
      pollTimer = window.setTimeout(pollMatchState, effectiveDelay);
    };

    const applyIncomingPvpResponse = async (res, socketRef) => {
      if (cancelled || res?.unchanged || !res?.match) return false;
      const currentDisplayed = latestGameRef.current || game;
      const pvpPlan = createPvpPollStages(
        currentDisplayed,
        res.pvp_events,
        res.match,
        lastSyncedVersionRef.current
      );
      if (!pvpPlan) return false;
      if (actionBusyRef.current) {
        queuedWsResponse = mergeQueuedPvpResponse(queuedWsResponse, res);
        scheduleNext(140);
        return false;
      }
      actionBusyRef.current = true;
      try {
          let displayedGame = pvpPlan.initialPreviousGame || currentDisplayed;
          if (displayedGame !== currentDisplayed) {
            dispatch({ type: 'serverSync', game: displayedGame });
          }
          if (pvpPlan.finalGame?.exodiaWinner) {
            exodiaFinalGameRef.current = pvpPlan.finalGame;
          } else {
            exodiaFinalGameRef.current = null;
          }
          const anim = createDuelStageSession({
            getDisplayedGame: () => displayedGame,
            setDisplayedGame: (nextGame) => { displayedGame = nextGame; },
            initialExodiaBaseline: displayedGame
          });
          let settledGame = displayedGame;
          try {
            if (pvpPlan.actionStages.length) {
              const activatedSourceIds = new Set(
                [
                  displayedGame?.pendingDecision?.source_instance_id,
                  ...(displayedGame?.chain?.links || []).map((link) => link?.source_instance_id),
                  ...(res.match?.chain?.links || []).map((link) => link?.source_instance_id)
                ].filter((id) => typeof id === 'string' && id)
              );
              settledGame = await anim.runActionStages(
                pvpPlan.actionStages,
                displayedGame,
                {
                  activatedSourceIds,
                  allowGraveTrapFlipForAllStages: true,
                  runDicePerStage: true
                }
              );
            }
          } catch (stageError) {
            console.error('Lỗi khi phát hiệu ứng PvP:', stageError);
          } finally {
            const finalSyncedGame = mapDuelMatch(res.match, settledGame);
            const maskedFinalGame = anim.maskExodiaOutcomeForVideo(
              finalSyncedGame,
              displayedGame
            );
            dispatch({ type: 'serverSync', game: maskedFinalGame });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            setTransientAttackLockChains([]);
            setTransientKuribohShield(false);
            setTransientKuribohShieldOpp(false);
            if (!(maskedFinalGame?.chain?.status === 'open' && maskedFinalGame?.pendingBattle?.attackerInstanceId)) {
              setAiAttackArrow(null);
            }
            lastSyncedVersionRef.current = Math.max(
              lastSyncedVersionRef.current,
              pvpPlan.incomingVersion
            );
          }
      } finally {
        actionBusyRef.current = false;
      }
      socketRef?.sendJson?.({
        type: 'duel_ack',
        match_id: matchId,
        version: lastSyncedVersionRef.current
      });
      if (queuedWsResponse && !cancelled) {
        const nextQueued = queuedWsResponse;
        queuedWsResponse = null;
        if (Number(nextQueued?.version || 0) > lastSyncedVersionRef.current) {
          await applyIncomingPvpResponse(nextQueued, socketRef);
        }
      }
      return true;
    };

    socket = createRealtimeSocket({
      params: {
        channel: 'duel',
        match_id: matchId,
        since_version: lastSyncedVersionRef.current
      },
      onOpen: () => {
        if (cancelled) return;
        pvpWsSocketRef.current = socket;
        consecutiveSyncErrors = 0;
        lastSyncWarningKey = '';
        socket.sendJson({
          type: 'subscribe_duel',
          match_id: matchId,
          since_version: lastSyncedVersionRef.current
        });
        scheduleNext(4500);
      },
      onMessage: (msg) => {
        if (cancelled) return;
        if (msg?.type === 'duel_drag_arrow' && msg.match_id === matchId) {
          if (!msg.active) {
            setPvpRemoteArrow(null);
          } else {
            setPvpRemoteArrow({
              sourceKind: msg.source_kind || null,
              sourceIndex: msg.source_index,
              sourceInstanceId: msg.source_instance_id || null,
              targetZoneKey: msg.target_zone_key || null,
              directTarget: Boolean(msg.direct_target),
              normX: typeof msg.norm_x === 'number' ? msg.norm_x : null,
              normY: typeof msg.norm_y === 'number' ? msg.norm_y : null
            });
          }
          return;
        }
        if (msg?.type !== 'duel_state' || msg.match_id !== matchId) return;
        setPvpRemoteArrow(null);
        const incomingVer = Number(msg.version || 0);
        if (incomingVer <= lastSyncedVersionRef.current) return;
        const firstEventVer = msg.pvp_events?.[0]?.version;
        if (firstEventVer && firstEventVer > lastSyncedVersionRef.current + 1) {
          scheduleNext(0);
          return;
        }
        applyIncomingPvpResponse(msg, socket);
      },
      onClose: () => {
        if (pvpWsSocketRef.current === socket) {
          pvpWsSocketRef.current = null;
        }
        setPvpRemoteArrow(null);
        if (!cancelled && !terminalSyncStopped && consecutiveSyncErrors === 0) {
          scheduleNext(600);
        }
      }
    });
    pvpWsSocketRef.current = socket;

    async function pollMatchState() {
      if (cancelled || terminalSyncStopped) return;
      if (actionBusyRef.current) {
        scheduleNext(queuedWsResponse ? 120 : 350);
        return;
      }
      if (queuedWsResponse) {
        const pendingRes = queuedWsResponse;
        queuedWsResponse = null;
        if (Number(pendingRes?.version || 0) > lastSyncedVersionRef.current) {
          await applyIncomingPvpResponse(pendingRes, socket);
          consecutiveSyncErrors = 0;
          lastSyncWarningKey = '';
          scheduleNext();
          return;
        }
      }
      try {
        const res = await getDuelState(matchId, lastSyncedVersionRef.current);
        await applyIncomingPvpResponse(res, socket);
        consecutiveSyncErrors = 0;
        lastSyncWarningKey = '';
      } catch (error) {
        const warningKey = `${error?.status || 'network'}:${error?.message || ''}`;
        if (warningKey !== lastSyncWarningKey) {
          lastSyncWarningKey = warningKey;
          console.warn('PvP state sync warning:', error);
        }
        if ([401, 403, 404].includes(error?.status)) {
          terminalSyncStopped = true;
          socket?.close?.();
          dispatch({
            type: 'serverError',
            message: error.message || 'Phiên đấu PvP không còn tồn tại.'
          });
          return;
        }
        consecutiveSyncErrors += 1;
      }
      scheduleNext();
    }

    pollTimer = window.setTimeout(pollMatchState, 1200);
    return () => {
      cancelled = true;
      if (pollTimer) window.clearTimeout(pollTimer);
      if (pvpWsSocketRef.current === socket) {
        pvpWsSocketRef.current = null;
      }
      setPvpRemoteArrow(null);
      socket.close();
    };
  }, [matchId, game?.authoritative, game?.mode, game?.over]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const tracks = ['/assets/music/bgm/duel1.mp3', '/assets/music/bgm/duel2.mp3'];
    let trackIndex = Math.floor(Math.random() * tracks.length);
    let wantsPlayback = true;
    let disposed = false;
    try {
      wantsPlayback = window.localStorage.getItem('yugioh.music') !== 'off';
    } catch (error) {
      console.error('Không thể đọc tùy chọn nhạc nền:', error);
    }

    audio.preload = 'auto';
    audio.volume = 0.55;
    audio.src = tracks[trackIndex];

    function removeGestureListeners() {
      document.removeEventListener('pointerdown', onUserGesture, true);
      document.removeEventListener('keydown', onUserGesture, true);
    }
    function startPlayback() {
      if (disposed || bgmStoppedForResultRef.current) return;
      const request = audio.play();
      if (!request || typeof request.then !== 'function') return;
      request.then(removeGestureListeners).catch((error) => {
        console.warn('Nhạc nền duel đang chờ tương tác để phát:', error);
        document.addEventListener('pointerdown', onUserGesture, true);
        document.addEventListener('keydown', onUserGesture, true);
      });
    }
    function onUserGesture() {
      if (bgmStoppedForResultRef.current) {
        removeGestureListeners();
        return;
      }
      if (wantsPlayback && audio.paused) startPlayback();
    }
    function handleEnded() {
      if (bgmStoppedForResultRef.current || orichalcosBgmSwitchedRef.current) return;
      trackIndex = (trackIndex + 1) % tracks.length;
      audio.src = tracks[trackIndex];
      if (wantsPlayback) startPlayback();
    }
    function handleError() {
      console.error('Không tải được nhạc nền duel:', audio.currentSrc || audio.src);
    }
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('error', handleError);
    if (wantsPlayback) {
      document.addEventListener('pointerdown', onUserGesture, true);
      document.addEventListener('keydown', onUserGesture, true);
      startPlayback();
    }
    return () => {
      disposed = true;
      removeGestureListeners();
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('error', handleError);
      audio.pause();
    };
  }, []);

  const orichalcosBgmSwitchedRef = useRef(false);
  const orichalcosEffectStartedRef = useRef(false);
  const orichalcosEffectHandleRef = useRef(null);
  const orichalcosGateRef = useRef({
    holdMount: false,
    waitPromise: null,
    resolveWait: null
  });
  const [orichalcosMountTick, setOrichalcosMountTick] = useState(0);
  const isOrichalcosActiveInGame = (candidate) => Boolean(
    candidate?.field?.me?.fieldZone?.[0]?.id === 's-the-seal-of-orichalcos'
    || candidate?.field?.opp?.fieldZone?.[0]?.id === 's-the-seal-of-orichalcos'
  );
  const hasMonsterStatDiff = (prevGame, nextGame) => ['me', 'opp'].some((side) =>
    (nextGame?.field?.[side]?.mon || []).some((nextMon) => {
      if (!nextMon?.instance_id || nextMon.faceDown) return false;
      const prevMon = (prevGame?.field?.[side]?.mon || []).find(
        (card) => card?.instance_id === nextMon.instance_id
      );
      if (!prevMon || prevMon.faceDown) return false;
      return prevMon.atk !== nextMon.atk || prevMon.def !== nextMon.def;
    })
  );
  const holdOrichalcosMonstersStats = (candidateGame, baselineGame) => {
    if (!candidateGame?.field || !isOrichalcosActiveInGame(candidateGame) || isOrichalcosActiveInGame(baselineGame)) {
      return candidateGame;
    }
    let changed = false;
    const nextField = { ...candidateGame.field };
    ['me', 'opp'].forEach((side) => {
      const prevMonById = new Map(
        (baselineGame?.field?.[side]?.mon || [])
          .filter((card) => card?.instance_id)
          .map((card) => [card.instance_id, card])
      );
      const nextMon = (candidateGame.field[side]?.mon || []).map((card) => {
        if (!card || card.faceDown) return card;
        const prevCard = prevMonById.get(card.instance_id);
        if (prevCard && !prevCard.faceDown) {
          if (card.atk !== prevCard.atk || card.def !== prevCard.def) {
            changed = true;
            return { ...card, atk: prevCard.atk, def: prevCard.def };
          }
          return card;
        }
        const numericAtk = Number(card.atk);
        if (Number.isFinite(numericAtk)) {
          changed = true;
          return { ...card, atk: Math.max(0, numericAtk - 500) };
        }
        return card;
      });
      nextField[side] = { ...candidateGame.field[side], mon: nextMon };
    });
    return changed ? { ...candidateGame, busy: true, field: nextField } : candidateGame;
  };
  const holdPreBuffNewMonsters = (candidateGame, previousDisplayedGame) => {
    if (!candidateGame?.field) return null;
    let staged = false;
    const nextField = { ...candidateGame.field };
    ['me', 'opp'].forEach((side) => {
      const prevIds = new Set(
        (previousDisplayedGame?.field?.[side]?.mon || [])
          .filter((card) => card && !card.faceDown)
          .map((card) => card.instance_id)
      );
      const nextMon = (candidateGame.field[side]?.mon || []).map((card) => {
        if (!card || card.faceDown || prevIds.has(card.instance_id)) return card;
        const baseAtk = Number(card.baseAtk ?? card.base_atk);
        const baseDef = Number(card.baseDef ?? card.base_def);
        const nextAtk = Number(card.atk);
        const nextDef = Number(card.def);
        const holdAtk = Number.isFinite(baseAtk) && baseAtk > 0 && Number.isFinite(nextAtk) && nextAtk > baseAtk;
        const holdDef = Number.isFinite(baseDef) && baseDef > 0 && Number.isFinite(nextDef) && nextDef > baseDef;
        if (!holdAtk && !holdDef) return card;
        staged = true;
        return {
          ...card,
          ...(holdAtk ? { atk: baseAtk } : {}),
          ...(holdDef ? { def: baseDef } : {})
        };
      });
      nextField[side] = { ...candidateGame.field[side], mon: nextMon };
    });
    return staged ? { ...candidateGame, busy: true, field: nextField } : null;
  };
  const holdPreDestructionMonsterStats = (candidateGame, baselineGame) => {
    if (!candidateGame?.field || !baselineGame?.field) return null;
    let staged = false;
    const nextField = { ...candidateGame.field };
    ['me', 'opp'].forEach((side) => {
      const prevById = new Map(
        (baselineGame.field[side]?.mon || [])
          .filter((card) => card?.instance_id && !card.faceDown)
          .map((card) => [card.instance_id, card])
      );
      const nextMon = (candidateGame.field[side]?.mon || []).map((card) => {
        if (!card || card.faceDown) return card;
        const prevCard = prevById.get(card.instance_id);
        if (!prevCard) return card;
        if (card.atk === prevCard.atk && card.def === prevCard.def) return card;
        staged = true;
        return {
          ...card,
          atk: prevCard.atk,
          def: prevCard.def
        };
      });
      nextField[side] = { ...candidateGame.field[side], mon: nextMon };
    });
    return staged ? { ...candidateGame, busy: true, field: nextField } : null;
  };
  const resolveTargetInstanceId = (targetEl) => (
    targetEl?.closest?.('[data-card-instance-id]')?.dataset?.cardInstanceId
    || targetEl?.dataset?.cardInstanceId
    || targetEl?.closest?.('[data-zone]')?.dataset?.cardInstanceId
    || null
  );
  const markBurstingTarget = (targetEl) => {
    const targetId = resolveTargetInstanceId(targetEl);
    if (!targetId) return;
    setBurstingDestructionIds((prev) => (
      prev.includes(targetId) ? prev : [...prev, targetId]
    ));
  };
  const preserveOppDrawnHand = (targetGame, drawnOppHand) => (
    drawnOppHand && targetGame?.hand
      ? { ...targetGame, hand: { ...targetGame.hand, opp: drawnOppHand } }
      : targetGame
  );
  const holdUnseenRebornEntities = (candidateGame, events, baselineGame) => {
    if (!events?.length || !candidateGame?.field) return candidateGame;
    const nextField = {
      ...candidateGame.field,
      me: {
        ...candidateGame.field.me,
        mon: candidateGame.field.me.mon.slice(),
        st: candidateGame.field.me.st.slice()
      },
      opp: {
        ...candidateGame.field.opp,
        mon: candidateGame.field.opp.mon.slice(),
        st: candidateGame.field.opp.st.slice()
      }
    };
    const nextGrave = candidateGame.grave
      ? {
          ...candidateGame.grave,
          me: candidateGame.grave.me.slice(),
          opp: candidateGame.grave.opp.slice()
        }
      : candidateGame.grave;
    for (const ev of events) {
      const baselineHadTarget = (baselineGame?.field?.[ev.side]?.mon || []).some(
        (c) => c?.instance_id === ev.targetInstanceId
      );
      if (!baselineHadTarget) {
        nextField[ev.side].mon = nextField[ev.side].mon.map((c) => (
          c?.instance_id === ev.targetInstanceId ? null : c
        ));
        if (nextGrave && ev.graveSide) {
          const alreadyInGrave = nextGrave[ev.graveSide].some(
            (c) => c?.instance_id === ev.targetInstanceId
          );
          if (!alreadyInGrave) {
            const prevGraveCard = (baselineGame?.grave?.[ev.graveSide] || []).find(
              (c) => c?.instance_id === ev.targetInstanceId
            ) || ev.card;
            if (prevGraveCard) {
              nextGrave[ev.graveSide].push(prevGraveCard);
            }
          }
        }
      }
      if (ev.sourceInstanceId) {
        const prevStIdx = (baselineGame?.field?.[ev.side]?.st || []).findIndex(
          (c) => c?.instance_id === ev.sourceInstanceId
        );
        const currentlyOnSt = nextField[ev.side].st.some(
          (c) => c?.instance_id === ev.sourceInstanceId
        );
        if (prevStIdx >= 0 && !currentlyOnSt && !nextField[ev.side].st[prevStIdx]) {
          nextField[ev.side].st[prevStIdx] = {
            ...baselineGame.field[ev.side].st[prevStIdx],
            faceDown: false,
            _motion: undefined
          };
          if (nextGrave) {
            nextGrave[ev.side] = nextGrave[ev.side].filter(
              (c) => c?.instance_id !== ev.sourceInstanceId
            );
          }
        }
      }
    }
    return {
      ...candidateGame,
      field: nextField,
      ...(nextGrave ? { grave: nextGrave } : {})
    };
  };
  const stripRebornMonsterMotions = (candidateGame, events = []) => {
    if (!events?.length || !candidateGame?.field) return candidateGame;
    const targetIds = new Set(
      events.map((ev) => ev?.targetInstanceId).filter(Boolean)
    );
    if (!targetIds.size) return candidateGame;
    let changed = false;
    const stripSide = (monList = []) => monList.map((card) => {
      if (!card || !targetIds.has(card.instance_id) || !card._motion) return card;
      changed = true;
      return { ...card, _motion: undefined };
    });
    const nextMeMon = stripSide(candidateGame.field.me?.mon);
    const nextOppMon = stripSide(candidateGame.field.opp?.mon);
    if (!changed) return candidateGame;
    return {
      ...candidateGame,
      field: {
        ...candidateGame.field,
        me: { ...candidateGame.field.me, mon: nextMeMon },
        opp: { ...candidateGame.field.opp, mon: nextOppMon }
      }
    };
  };
  const stripHandledRebornMotionsSince = (candidateGame, minSeq) => stripRebornMonsterMotions(
    candidateGame,
    (candidateGame?.lastRebornEvents || []).filter(
      (entry) => entry?.seq > minSeq && entry?.seq <= lastHandledRebornSeqRef.current
    )
  );
  const beginOrichalcosSequenceGate = () => {
    orichalcosGateRef.current.holdMount = true;
    if (!orichalcosGateRef.current.waitPromise) {
      let resolveFn = null;
      const waitPromise = new Promise((resolve) => {
        resolveFn = resolve;
      });
      orichalcosGateRef.current.waitPromise = waitPromise;
      orichalcosGateRef.current.resolveWait = resolveFn;
    }
  };
  const releaseAndWaitOrichalcosIntro = async () => {
    orichalcosGateRef.current.holdMount = false;
    setOrichalcosMountTick((tick) => tick + 1);
    const waitPromise = orichalcosGateRef.current.waitPromise;
    if (!waitPromise) return;
    await Promise.race([
      waitPromise,
      new Promise((resolve) => window.setTimeout(resolve, 8200))
    ]);
  };
  const cancelOrichalcosSequenceGate = () => {
    orichalcosGateRef.current.holdMount = false;
    orichalcosGateRef.current.resolveWait?.();
    orichalcosGateRef.current.resolveWait = null;
    orichalcosGateRef.current.waitPromise = null;
  };
  const orichalcosActive = isOrichalcosActiveInGame(game);

  useEffect(() => {
    if (!orichalcosActive) {
      cancelOrichalcosSequenceGate();
      return undefined;
    }
    if (orichalcosGateRef.current.holdMount) return undefined;
    const audio = audioRef.current;

    const startSealAnimation = () => {
      if (orichalcosEffectStartedRef.current || !boardRef.current) {
        if (!boardRef.current) cancelOrichalcosSequenceGate();
        return;
      }
      orichalcosEffectStartedRef.current = true;
      mountOrichalcosBoardEffect(boardRef.current, {
        onIntroComplete: () => {
          orichalcosGateRef.current.resolveWait?.();
          orichalcosGateRef.current.resolveWait = null;
          orichalcosGateRef.current.waitPromise = null;
        }
      }).then((handle) => {
        if (!orichalcosEffectStartedRef.current) {
          handle?.destroy?.();
          return;
        }
        orichalcosEffectHandleRef.current = handle;
      });
    };

    if (!orichalcosBgmSwitchedRef.current) {
      orichalcosBgmSwitchedRef.current = true;
      if (audio) {
        audio.loop = true;
        audio.src = '/assets/music/bgm/Orichalcosbgm.mp3';
        try {
          audio.currentTime = 0;
        } catch {
          // ignore seek errors
        }
        let musicOn = true;
        try {
          musicOn = window.localStorage.getItem('yugioh.music') !== 'off';
        } catch {
          // ignore storage errors
        }
        if (musicOn && !bgmStoppedForResultRef.current) {
          const onPlaying = () => {
            audio.removeEventListener('playing', onPlaying);
            audio.removeEventListener('error', onAudioError);
            startSealAnimation();
          };
          const onAudioError = () => {
            audio.removeEventListener('playing', onPlaying);
            audio.removeEventListener('error', onAudioError);
            startSealAnimation();
          };
          audio.addEventListener('playing', onPlaying);
          audio.addEventListener('error', onAudioError);
          const req = audio.play();
          if (req && typeof req.catch === 'function') {
            req.catch((error) => {
              console.warn('Không phát được nhạc Orichalcos:', error);
              audio.removeEventListener('playing', onPlaying);
              audio.removeEventListener('error', onAudioError);
              startSealAnimation();
            });
          }
          return () => {
            audio.removeEventListener('playing', onPlaying);
            audio.removeEventListener('error', onAudioError);
          };
        }
      }
      startSealAnimation();
    } else if (!orichalcosEffectStartedRef.current) {
      startSealAnimation();
    }
    return undefined;
  }, [orichalcosActive, orichalcosMountTick]);

  useEffect(() => () => {
    orichalcosEffectStartedRef.current = false;
    orichalcosEffectHandleRef.current?.destroy?.();
    orichalcosEffectHandleRef.current = null;
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('yugioh.music', musicEnabled ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
    const audio = audioRef.current;
    if (!audio) return;
    if (musicEnabled && !bgmStoppedForResultRef.current) {
      const req = audio.play();
      if (req && typeof req.catch === 'function') req.catch(() => {});
    } else {
      audio.pause();
    }
  }, [musicEnabled]);

  useEffect(() => {
    sfxEnabledRef.current = sfxEnabled;
    try {
      window.localStorage.setItem('yugioh.sfx', sfxEnabled ? 'on' : 'off');
    } catch {
      // ignore storage errors
    }
    if (!sfxEnabled && cardSetSfxRef.current && !cardSetSfxRef.current.paused) {
      cardSetSfxRef.current.pause();
      cardSetSfxRef.current.currentTime = 0;
    }
  }, [sfxEnabled]);

  useEffect(() => {
    const sfx = new Audio('/assets/music/sfx/card_set.mp3');
    sfx.preload = 'auto';
    sfx.volume = 0.75;
    cardSetSfxRef.current = sfx;
    const clickPreload = new Audio('/assets/music/sfx/click.mp3');
    clickPreload.preload = 'auto';
    const handleDocumentButtonClick = (event) => {
      if (!event.isTrusted || suppressAttackClickRef.current) return;
      const target = event.target instanceof Element ? event.target : null;
      const button = target?.closest('button');
      if (!button || button.disabled || !sfxEnabledRef.current) return;
      playDuelSfx('click.mp3', 0.65);
    };
    document.addEventListener('click', handleDocumentButtonClick, true);
    return () => {
      document.removeEventListener('click', handleDocumentButtonClick, true);
      if (resultActionTimerRef.current) {
        window.clearTimeout(resultActionTimerRef.current);
        resultActionTimerRef.current = 0;
      }
      sfx.pause();
      cardSetSfxRef.current = null;
    };
  }, []);

  useEffect(() => {
    const activeMatchKey = matchId || 'local';
    if (prevMatchIdForSfxRef.current !== activeMatchKey) {
      prevMatchIdForSfxRef.current = activeMatchKey;
      prevFieldSfxSnapshotRef.current = null;
      lastHandledDiceSeqRef.current = 0;
      lastHandledSliferSeqRef.current = 0;
      lastHandledMobiusSeqRef.current = 0;
      lastHandledBlackLusterSeqRef.current = 0;
      lastHandledChaosEmperorSeqRef.current = 0;
      lastHandledRingOfDefenseSeqRef.current = 0;
      lastHandledLacoodaSeqRef.current = 0;
      lastHandledNibelungDrawSeqRef.current = 0;
      lastHandledCyberJarSeqRef.current = 0;
      lastHandledCatapultSeqRef.current = 0;
      lastHandledScarecrowSeqRef.current = 0;
      lastHandledKuribohLifeShieldSeqRef.current = 0;
      lastHandledLifeShieldBreakSeqRef.current = 0;
      lastHandledSpellCounterSeqRef.current = 0;
      lastHandledRebornSeqRef.current = 0;
      orichalcosGateRef.current.holdMount = false;
      orichalcosGateRef.current.resolveWait?.();
      orichalcosGateRef.current.resolveWait = null;
      orichalcosGateRef.current.waitPromise = null;
      setOrichalcosMountTick(0);
      setDisplayedKuribohLifeShield({ me: 0, opp: 0 });
      setKuribohLifeShieldLayerActive(false);
      setScarecrowAttackLockChains([]);
      prevAttackLockKeysRef.current = new Set();
      bgmStoppedForResultRef.current = false;
      resultSfxPlayedRef.current = false;
    }
    const field = game?.field;
    if (!field) return;

    const toSlotSnapshot = (card) => (
      card
        ? {
            key: card.instance_id || card.instanceId || card.uid || card.id || '',
            faceDown: Boolean(card.faceDown)
          }
        : null
    );
    const snapshot = {
      meMon: (field.me?.mon || []).map(toSlotSnapshot),
      meSt: (field.me?.st || []).map(toSlotSnapshot),
      meField: toSlotSnapshot(field.me?.fieldSpell),
      oppMon: (field.opp?.mon || []).map(toSlotSnapshot),
      oppSt: (field.opp?.st || []).map(toSlotSnapshot),
      oppField: toSlotSnapshot(field.opp?.fieldSpell)
    };

    const prev = prevFieldSfxSnapshotRef.current;
    prevFieldSfxSnapshotRef.current = snapshot;
    if (!prev) return;

    const prevFaceDownKeys = new Set();
    [...prev.meMon, ...prev.meSt, prev.meField, ...prev.oppMon, ...prev.oppSt, prev.oppField]
      .forEach((slot) => {
        if (slot?.faceDown && slot.key) prevFaceDownKeys.add(slot.key);
      });

    const isNewlySetSlot = (curSlot, prevSlot) => {
      if (!curSlot?.faceDown) return false;
      if (curSlot.key && prevFaceDownKeys.has(curSlot.key)) return false;
      // Flipping the same card already in this slot back face-down (e.g. Scrap-Iron Scarecrow)
      // should not replay the hand-to-field card_set SFX.
      if (prevSlot && curSlot.key && prevSlot.key === curSlot.key) return false;
      return !prevSlot || !prevSlot.faceDown || (curSlot.key && prevSlot.key !== curSlot.key);
    };

    const hasNewlySetCard = [
      [snapshot.meMon, prev.meMon],
      [snapshot.meSt, prev.meSt],
      [snapshot.oppMon, prev.oppMon],
      [snapshot.oppSt, prev.oppSt]
    ].some(([curZone, prevZone]) =>
      curZone.some((curSlot, idx) => isNewlySetSlot(curSlot, prevZone[idx]))
    )
      || isNewlySetSlot(snapshot.meField, prev.meField)
      || isNewlySetSlot(snapshot.oppField, prev.oppField);

    if (!hasNewlySetCard || !sfxEnabledRef.current) return;
    playDuelSfx('card_set.mp3', 1.0);
  }, [game?.field, matchId]);

  const attackLockKeySignature = attackLockedChains
    .map((chain) => `${chain.instanceId}:${chain.zoneKey}`)
    .sort()
    .join('|');

  useEffect(() => {
    const nextKeys = new Set(
      attackLockKeySignature ? attackLockKeySignature.split('|') : []
    );
    const prevKeys = prevAttackLockKeysRef.current;
    let hasNewLock = false;
    nextKeys.forEach((key) => {
      if (!prevKeys.has(key)) hasNewLock = true;
    });
    prevAttackLockKeysRef.current = nextKeys;
    if (hasNewLock && sfxEnabledRef.current) {
      playDuelSfx('block.mp3', 1.0);
    }
  }, [attackLockKeySignature]);

  useEffect(() => {
    if (!game?.over || game?.busy) return undefined;
    if (resultExplosionStartedRef.current) return undefined;
    resultExplosionStartedRef.current = true;
    let cancelled = false;
    const isExodiaWin = Boolean(
      game.exodiaWinner
      || hasAllExodiaPieces(game.hand?.me)
    );
    (async () => {
      try {
        if (isExodiaWin) {
          const drawnMotions = [...(game.hand?.me || []), ...(game.hand?.opp || [])]
            .filter((card) => card?._motion?.endsWith('-draw'));
          const maxDrawDelay = drawnMotions.reduce(
            (max, card) => Math.max(max, Number(card?._motionDelay) || 0),
            0
          );
          const drawWaitMs = drawnMotions.length
            ? maxDrawDelay + getDrawSequenceDuration(1) + 180
            : 0;
          if (drawWaitMs > 0) {
            await new Promise((resolve) => window.setTimeout(resolve, drawWaitMs));
            if (cancelled) return;
          }
          await playDuelExodiaFinish(boardRef.current, {
            onVideoCovered: () => {
              if (exodiaFinalGameRef.current) {
                const finalExodiaGame = exodiaFinalGameRef.current;
                exodiaFinalGameRef.current = null;
                dispatch({ type: 'serverSync', game: finalExodiaGame });
              }
            }
          });
        } else {
          await playDuelSurrenderExplosion(boardRef.current);
        }
      } catch (error) {
        console.error('Không thể phát hiệu ứng kết thúc trận:', error);
      }
      if (!cancelled) setResultExplosionDone(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [game?.over, game?.busy]);

  const resultPopupOpen = Boolean(game?.over && resultExplosionDone);

  useEffect(() => {
    if (!resultPopupOpen) return;
    bgmStoppedForResultRef.current = true;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // ignore seek errors
      }
    }
    if (!resultSfxPlayedRef.current) {
      resultSfxPlayedRef.current = true;
      if (sfxEnabledRef.current) {
        if (game?.winner === 'me') {
          playDuelSfx('win.mp3', 1.0);
        } else if (game?.winner === 'opp') {
          playDuelSfx('lose.mp3', 1.0);
        }
      }
    }
  }, [resultPopupOpen, game?.winner]);

  async function sendServerAction(action, targetFallback = null) {
    if (!matchId || !game || actionBusyRef.current) return;
    if (
      game.pendingBattle?.awaitingResolution
      && action.type !== 'resolve_battle'
    ) return;
    actionBusyRef.current = true;
    dispatch({ type: 'serverBusy', busy: true });
    let displayedGame = game;
    const activatedHandCard = action.type === 'activate_effect'
      ? game.hand.me.find(
        (card) => card?.instance_id === action.source_instance_id
      )
      : null;
    const reloadSourceInstanceId = activatedHandCard?.id === 's-reload'
      ? activatedHandCard.instance_id || null
      : null;
    const trickySummonInstanceId = action.type === 'complete_discard'
      && game.pendingDecision?.type === 'tricky_discard'
      ? game.pendingDecision.source_instance_id
      : null;
    const discardSources = action.type === 'complete_discard'
      && Array.isArray(action.instance_ids)
      ? action.instance_ids.flatMap((instanceId) => {
        const index = game.hand.me.findIndex(
          (card) => card?.instance_id === instanceId
        );
        if (index < 0) return [];
        const source = wrapRef.current?.querySelector(
          `[data-js="hand-me"] [data-hand="${index}"]`
        );
        return source ? [source] : [];
      })
      : [];
    const handDiscardMotion = discardSources.length
      ? createDuelHandDiscardMotion(
        discardSources,
        'me',
        trickySummonInstanceId
          ? {
            jumpDuration: DUEL_TRICKY_DISCARD_JUMP_DURATION_MS,
            flightDuration: DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS,
            direct: true
          }
          : { direct: true }
      )
      : null;
    const {
      animatedTrapFlipIds,
      isTrapCard,
      isFlippableSpellTrapCard,
      findTrapZoneElement,
      setExodiaBaseline,
      maskExodiaOutcomeForVideo,
      animateFieldToHandReturns,
      animateControlTransfers,
      playElmaGraveToHandReturn,
      animateTrapFlipsBetweenGames,
      playPendingScarecrowEvents,
      revealNewChainLinks,
      animateMillTransition,
      playDiceRollAndStatCount,
      playPendingCyberJarEvents,
      playPendingSliferTriggers,
      playPendingMobiusTriggers,
      playPendingBlackLusterTriggers,
      playPendingChaosEmperorTriggers,
      playNewBattleShieldFormationIfNeeded,
      destroyResolvedDivineShields,
      playPendingRingOfDefenseEvents,
      createBattleImpactHandlers,
      stagePreCatapultImpact,
      playPendingCatapultFireballs,
      playPendingRebornEvents,
      stagePreNewEffects,
      playPendingNibelungDrawEvents,
      playPostResolutionNewEffects,
      detectSevenToolsResolution,
      playSevenToolsActivationSequence,
      applyBattleImpactLp,
      clearScarecrowChainsOnStageTurnChange,
      runActionStages
    } = createDuelStageSession({
      getDisplayedGame: () => displayedGame,
      setDisplayedGame: (next) => { displayedGame = next; },
      initialExodiaBaseline: game
    });
    const actionRebornSeqFloor = lastHandledRebornSeqRef.current;
    let latestServerMatch = null;
    try {
      let result = await postDuelAction(matchId, action);
      if (result?.match) {
        latestServerMatch = result.match;
      }
      if (result?.match?.version) {
        lastSyncedVersionRef.current = Math.max(
          lastSyncedVersionRef.current,
          Number(result.match.version)
        );
      }
      const mySeatForDiscard = result.match?.viewer_side === 'ai' ? 'ai' : 'player';
      let handledCompleteDiscardFlight = false;
      if (
        action.type === 'complete_discard'
        && handDiscardMotion
        && Array.isArray(action.instance_ids)
        && action.instance_ids.some((instanceId) =>
          (result.match?.players?.[mySeatForDiscard]?.graveyard || []).some(
            (card) => card?.instance_id === instanceId
          )
        )
      ) {
        handledCompleteDiscardFlight = true;
        try {
          await handDiscardMotion();
        } catch (error) {
          console.error('Không thể phát hiệu ứng bỏ bài từ tay vào Mộ:', error);
        }
        const discardedIdSet = new Set(action.instance_ids);
        const discardedCards = (displayedGame?.hand?.me || []).filter(
          (card) => card && discardedIdSet.has(card.instance_id)
        );
        const postDiscardFlightGame = {
          ...displayedGame,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null,
          hand: {
            ...displayedGame.hand,
            me: (displayedGame.hand?.me || []).filter(
              (card) => card && !discardedIdSet.has(card.instance_id)
            )
          },
          grave: {
            ...displayedGame.grave,
            me: [...(displayedGame.grave?.me || []), ...discardedCards]
          }
        };
        dispatch({ type: 'serverSync', game: postDiscardFlightGame });
        displayedGame = postDiscardFlightGame;
      }
      const revealedChainLinks = new Set(
        (game?.chain?.links || []).map((link) => [
          link.source_instance_id,
          link.card_id,
          link.effect_id,
          link.player
        ].join(':'))
      );
      const preTrapSummonStage = stagePlayerSummonBeforeTrapHole(displayedGame, result.match);
      if (preTrapSummonStage) {
        dispatch({ type: 'serverSync', game: preTrapSummonStage });
        displayedGame = preTrapSummonStage;
        const hasFaceUpNewSummon = preTrapSummonStage.field.me.mon.some(
          (card) => card && !card.faceDown && !game.field.me.mon.some(
            (prev) => prev?.instance_id === card.instance_id && !prev.faceDown
          )
        );
        await new Promise((resolve) => {
          window.setTimeout(
            resolve,
            (hasFaceUpNewSummon ? DUEL_SUMMON_DURATION_MS : DUEL_PLACEMENT_DURATION_MS) + 140
          );
        });
      }
      const hasPendingAiStages = Array.isArray(result.ai_stages) && result.ai_stages.length > 0;
      if (!(result.match?.chain?.status === 'open' && result.match?.pending_battle?.attacker_instance_id)) {
        setAiAttackArrow(null);
      }
      const skipRepeatActivationGlow = Boolean(
        action.type === 'complete_discard'
        && game.pendingDecision?.type === 'discard'
      );
      const initialSpellTrapActivationStage = (hasPendingAiStages || skipRepeatActivationGlow)
        ? null
        : stageSpellTrapActivation(
          game,
          result.match,
          action
        );
      const rawSpellTrapActivationStage = reloadSourceInstanceId
        ? stageReloadActivation(
          game,
          initialSpellTrapActivationStage,
          reloadSourceInstanceId
        ) || initialSpellTrapActivationStage
        : initialSpellTrapActivationStage;
      const pendingDiscardIdsForStage = !handledCompleteDiscardFlight && handDiscardMotion && Array.isArray(action.instance_ids)
        ? new Set(action.instance_ids)
        : null;
      const spellTrapActivationStage = rawSpellTrapActivationStage && pendingDiscardIdsForStage
        ? {
          ...rawSpellTrapActivationStage,
          grave: {
            ...rawSpellTrapActivationStage.grave,
            me: rawSpellTrapActivationStage.grave.me.filter(
              (card) => !pendingDiscardIdsForStage.has(card?.instance_id)
            )
          }
        }
        : rawSpellTrapActivationStage;
      const playerOrichalcosActivatingNow = Boolean(
        spellTrapActivationStage
        && !isOrichalcosActiveInGame(game)
        && isOrichalcosActiveInGame(spellTrapActivationStage)
      );
      if (playerOrichalcosActivatingNow) {
        beginOrichalcosSequenceGate();
      }
      if (spellTrapActivationStage) {
        const glowCountersHeld = stagePreNewEffects(spellTrapActivationStage, game);
        const glowStatsHeld = holdOrichalcosMonstersStats(glowCountersHeld, game);
        const prevHandIdSet = new Set((game?.hand?.me || []).map((c) => c?.instance_id).filter(Boolean));
        const spellSourceIdForGlow = action.type === 'activate_effect'
          ? action.source_instance_id
          : action.type === 'complete_discard'
            ? game?.pendingDecision?.source_instance_id
            : null;
        const placedNibelungOnOppSt = Boolean(
          typeof spellSourceIdForGlow === 'string'
          && spellTrapActivationStage.field?.opp?.st?.some(
            (card) => card?.instance_id === spellSourceIdForGlow && card?.id === 's-nibelungs-ring' && !card.faceDown
          )
          && !game?.field?.opp?.st?.some(
            (card) => card?.instance_id === spellSourceIdForGlow && !card.faceDown
          )
        );
        if (placedNibelungOnOppSt) {
          setNibelungGlowingIds((prev) => [...new Set([...prev, spellSourceIdForGlow])]);
        }
        const baseGlowStageGame = (
          action.type === 'activate_effect'
          && typeof spellSourceIdForGlow === 'string'
          && game?.hand?.me?.some((c) => c?.instance_id === spellSourceIdForGlow)
          && glowStatsHeld?.hand?.me?.some((c) => c?.instance_id && !prevHandIdSet.has(c.instance_id))
        )
          ? {
              ...glowStatsHeld,
              hand: {
                ...glowStatsHeld.hand,
                me: game.hand.me.filter((c) => c?.instance_id !== spellSourceIdForGlow)
              }
            }
          : glowStatsHeld;
        const holdUnrevealedOppBackrowForChain = Boolean(
          !hasPendingAiStages
          && Array.isArray(game?.field?.opp?.st)
          && baseGlowStageGame?.field?.opp?.st?.some((stagedCard, idx) => {
            const prevOppCard = game.field.opp.st[idx];
            return prevOppCard?.faceDown && stagedCard?.instance_id === prevOppCard.instance_id && !stagedCard.faceDown;
          })
        );
        const glowStageGame = holdUnrevealedOppBackrowForChain
          ? {
              ...baseGlowStageGame,
              chain: game?.chain || baseGlowStageGame.chain,
              field: {
                ...baseGlowStageGame.field,
                opp: {
                  ...baseGlowStageGame.field.opp,
                  st: baseGlowStageGame.field.opp.st.map((stagedCard, idx) => {
                    const prevOppCard = game.field.opp.st[idx];
                    return (
                      prevOppCard?.faceDown
                      && stagedCard?.instance_id === prevOppCard.instance_id
                      && !stagedCard.faceDown
                    )
                      ? prevOppCard
                      : stagedCard;
                  })
                }
              }
            }
          : baseGlowStageGame;
        const preloadMeStCard = glowStageGame.field?.me?.st?.find(
          (card) => card?.instance_id === spellSourceIdForGlow
        );
        if (preloadMeStCard) {
          await preloadCardArtworkImage(preloadMeStCard);
        }
        dispatch({ type: 'serverSync', game: glowStageGame });
        displayedGame = glowStageGame;
        const activatedTrapIndex = game?.field?.me?.st?.findIndex((card) =>
          card?.faceDown
          && isFlippableSpellTrapCard(card)
          && !animatedTrapFlipIds.has(card.instance_id)
          && glowStageGame.field?.me?.st?.some(
            (stagedCard) => stagedCard?.instance_id === card.instance_id && !stagedCard.faceDown
          )
        ) ?? -1;
        if (activatedTrapIndex >= 0) {
          const trapCard = glowStageGame.field.me.st[activatedTrapIndex];
          animatedTrapFlipIds.add(trapCard.instance_id);
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          const trapZone = findTrapZoneElement('me', activatedTrapIndex);
          if (trapZone) {
            setTrapFlippingIds((prev) => [
              ...new Set([...prev, trapCard.instance_id])
            ]);
            try {
              await playDuelTrapActivationMotion({
                card: trapCard,
                sourceZone: trapZone
              });
            } finally {
              setTrapFlippingIds((prev) =>
                prev.filter((id) => id !== trapCard.instance_id)
              );
            }
          }
        } else {
          const spellSourceId = spellSourceIdForGlow;
          const activatedSpellIndex = typeof spellSourceId === 'string'
            ? (glowStageGame.field?.me?.st?.findIndex(
              (card) => card?.instance_id === spellSourceId && !card.faceDown
            ) ?? -1)
            : -1;
          const activatedOppSpellIndex = (
            activatedSpellIndex < 0 && typeof spellSourceId === 'string'
          )
            ? (glowStageGame.field?.opp?.st?.findIndex(
              (card) => card?.instance_id === spellSourceId && card?.id === 's-nibelungs-ring' && !card.faceDown
            ) ?? -1)
            : -1;
          const activatedFieldZone = Boolean(
            typeof spellSourceId === 'string'
            && glowStageGame.field?.me?.fieldZone?.some(
              (card) => card?.instance_id === spellSourceId && !card.faceDown
            )
          );
          const placedSpellFromHand = Boolean(
            typeof spellSourceId === 'string'
            && (
              game?.hand?.me?.some((card) => card?.instance_id === spellSourceId)
              || activatedOppSpellIndex >= 0
            )
            && !game?.field?.me?.st?.some((card) => card?.instance_id === spellSourceId && !card.faceDown)
            && !game?.field?.opp?.st?.some((card) => card?.instance_id === spellSourceId && !card.faceDown)
            && !game?.field?.me?.fieldZone?.some((card) => card?.instance_id === spellSourceId)
          );
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          if (placedSpellFromHand) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
            });
            const spellZone = activatedSpellIndex >= 0
              ? boardRef.current?.querySelector(`[data-zone="me-st-${activatedSpellIndex}"]`)
              : activatedOppSpellIndex >= 0
                ? boardRef.current?.querySelector(`[data-zone="opp-st-${activatedOppSpellIndex}"]`)
                : activatedFieldZone
                  ? boardRef.current?.querySelector('[data-field-zone="me"]')
                  : null;
            if (spellZone) {
              try {
                await playDuelEffectActivationGlow(spellZone, 680);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt lá Phép:', error);
              }
            } else {
              await new Promise((resolve) => {
                window.setTimeout(resolve, 680);
              });
            }
            if (activatedOppSpellIndex >= 0) {
              setNibelungGlowingIds((prev) => prev.filter((id) => id !== spellSourceId));
              setAttackLockChainLayerActive(true);
              await new Promise((resolve) => {
                window.setTimeout(resolve, 780);
              });
            }
          } else if (placedNibelungOnOppSt) {
            setNibelungGlowingIds((prev) => prev.filter((id) => id !== spellSourceId));
          }
        }
        if (playerOrichalcosActivatingNow && result.match?.chain?.status === 'closed') {
          await releaseAndWaitOrichalcosIntro();
        }
      }
      if (!hasPendingAiStages) {
        await revealNewChainLinks(result.match, revealedChainLinks);
      }
      const accumulatedAiStages = Array.isArray(result.ai_stages)
        ? [...result.ai_stages]
        : [];
      let lastOpenChainLinks = result.match.chain?.links?.length
        ? result.match.chain.links
        : (game?.chain?.links || []);
      for (let chainPassIndex = 0; chainPassIndex < 16; chainPassIndex += 1) {
        if (result.match.chain?.links?.length) {
          lastOpenChainLinks = result.match.chain.links;
        }
        const mySeat = result.match.viewer_side === 'ai' ? 'ai' : 'player';
        const oppSeat = mySeat === 'player' ? 'ai' : 'player';
        if (
          result.match.chain?.status !== 'open'
          || result.match.chain.priority_player !== mySeat
        ) break;
        const responseOptions = result.match.chain.response_options || [];
        const chainLinks = result.match.chain.links || [];
        const latestLinkPlayer = chainLinks[chainLinks.length - 1]?.player;
        const isPvpMatch = result.match.mode === 'pvp';
        const hasAiChainLink = chainLinks.some((link) => link?.player === oppSeat);
        const isTrapHoleChain = chainLinks[0]?.card_id === 't-trap-hole';
        const getPlayerChainCardId = (option) => {
          const card = [
            ...(result.match.players?.[mySeat]?.spell_trap_zone || []),
            ...(result.match.players?.[mySeat]?.hand || []),
            ...(result.match.players?.[mySeat]?.graveyard || [])
          ].find((item) => item?.instance_id === option?.source_instance_id);
          return card?.card_id || card?.id || option?.card_id || '';
        };
        const spellTrapCounterOptions = filterVisibleChainOptions(
          responseOptions,
          chainLinks,
          oppSeat,
          getPlayerChainCardId
        );
        const latestOppLinkForMst = hasAiChainLink && latestLinkPlayer === oppSeat
          ? [...chainLinks].reverse().find((link) => link?.player === oppSeat)
          : null;
        const latestOppCardForMst = latestOppLinkForMst
          ? [
              ...(result.match.players?.[oppSeat]?.spell_trap_zone || []),
              ...(result.match.players?.[oppSeat]?.field_zone || []),
              ...(result.match.players?.[oppSeat]?.graveyard || [])
            ].find((item) => item?.instance_id === latestOppLinkForMst.source_instance_id)
          : null;
        const suppressMstChainPrompt = Boolean(
          latestOppLinkForMst
          && !shouldPromptMstOnOpponentActivation(latestOppCardForMst, latestOppLinkForMst.card_id)
        );
        const effectiveChainOptions = suppressMstChainPrompt
          ? spellTrapCounterOptions.filter(
              (option) => getPlayerChainCardId(option) !== 's-mystical-space-typhoon'
            )
          : spellTrapCounterOptions;
        if (isPvpMatch && effectiveChainOptions.length > 0 && latestLinkPlayer !== mySeat) {
          break;
        }
        const sevenToolsOption = hasAiChainLink && latestLinkPlayer === oppSeat
          ? effectiveChainOptions.find(
            (option) => getPlayerChainCardId(option) === 't-seven-tools-of-the-bandit'
          )
          : null;
        if (sevenToolsOption) {
          break;
        }
        const mysticalSpaceTyphoonOption = hasAiChainLink && latestLinkPlayer === oppSeat
          ? effectiveChainOptions.find(
            (option) => getPlayerChainCardId(option) === 's-mystical-space-typhoon'
          )
          : null;
        if (mysticalSpaceTyphoonOption) {
          break;
        }
        const electromagneticTurtleOption = effectiveChainOptions.find(
          (option) => getPlayerChainCardId(option) === 'm-electromagnetic-turtle'
        );
        if (electromagneticTurtleOption && latestLinkPlayer !== mySeat) {
          break;
        }
        const distinctCounterSources = new Set(
          effectiveChainOptions.map((option) => option.source_instance_id).filter(Boolean)
        );
        const hasPendingPlayerKuriboh = chainLinks.some(
          (link) => link?.card_id === 'm-kuriboh' && link?.player === mySeat
        );
        if (hasPendingPlayerKuriboh && action.type === 'activate_effect') {
          break;
        }
        if (
          !responseOptions.length
          || latestLinkPlayer === mySeat
          || (hasAiChainLink && distinctCounterSources.size === 0)
        ) {
          result = await postDuelAction(matchId, { type: 'pass_chain' });
          if (result?.match) {
            latestServerMatch = result.match;
          }
          if (result?.match?.version) {
            lastSyncedVersionRef.current = Math.max(
              lastSyncedVersionRef.current,
              Number(result.match.version)
            );
          }
          if (Array.isArray(result.ai_stages) && result.ai_stages.length) {
            accumulatedAiStages.push(...result.ai_stages);
          }
        } else if (
          !isPvpMatch
          && hasAiChainLink
          && latestLinkPlayer === oppSeat
          && !['m-kuriboh', 'm-electromagnetic-turtle', 's-mystical-space-typhoon'].includes(
            getPlayerChainCardId(effectiveChainOptions[0])
          )
          && (
            (distinctCounterSources.size === 1 && effectiveChainOptions.length === 1)
            || (isTrapHoleChain && effectiveChainOptions.length >= 1)
          )
        ) {
          const singleOption = effectiveChainOptions[0];
          result = await postDuelAction(matchId, {
            type: 'activate_effect',
            source_instance_id: singleOption.source_instance_id,
            effect_id: singleOption.effect_id,
            ...(singleOption.target_instance_ids?.length
              ? { target_instance_ids: singleOption.target_instance_ids }
              : {})
          });
          if (result?.match) {
            latestServerMatch = result.match;
          }
          if (result?.match?.version) {
            lastSyncedVersionRef.current = Math.max(
              lastSyncedVersionRef.current,
              Number(result.match.version)
            );
          }
          if (accumulatedAiStages.length) {
            accumulatedAiStages.push({ type: 'effect', match: result.match });
          }
          if (Array.isArray(result.ai_stages) && result.ai_stages.length) {
            accumulatedAiStages.push(...result.ai_stages);
          }
        } else {
          break;
        }
        if (result.match.chain?.links?.length) {
          lastOpenChainLinks = result.match.chain.links;
        }
        if (!accumulatedAiStages.length) {
          await revealNewChainLinks(result.match, revealedChainLinks);
        }
        if (!(result.match?.chain?.status === 'open' && result.match?.pending_battle?.attacker_instance_id)) {
          setAiAttackArrow(null);
        }
        if (result.match.chain?.status === 'closed') break;
      }
      let aiTurnBaseGame = handledCompleteDiscardFlight ? displayedGame : game;
      if (
        !handledCompleteDiscardFlight
        && action.type === 'complete_discard'
        && game.pendingDecision?.type === 'end_phase_discard'
        && Array.isArray(action.instance_ids)
        && action.instance_ids.length
      ) {
        const discardedIdSet = new Set(action.instance_ids);
        const discardedCards = (displayedGame?.hand?.me || []).filter(
          (card) => card && discardedIdSet.has(card.instance_id)
        );
        const preEndDiscardGame = {
          ...displayedGame,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null,
          hand: {
            ...displayedGame.hand,
            me: (displayedGame.hand?.me || []).filter(
              (card) => card && !discardedIdSet.has(card.instance_id)
            )
          },
          grave: {
            ...displayedGame.grave,
            me: [...(displayedGame.grave?.me || []), ...discardedCards]
          }
        };
        dispatch({ type: 'serverSync', game: preEndDiscardGame });
        displayedGame = preEndDiscardGame;
        aiTurnBaseGame = preEndDiscardGame;
        if (handDiscardMotion) {
          try {
            await handDiscardMotion();
          } catch (error) {
            console.error('Không thể phát hiệu ứng bỏ bài cuối lượt xuống Mộ:', error);
          }
        }
      }
      const kuribohSeat = result.match?.viewer_side === 'ai' ? 'ai' : 'player';
      const resolvedKuribohLink = action.type === 'pass_chain'
        ? (game?.chain?.links || []).find(
          (link) =>
            link?.card_id === 'm-kuriboh'
            && link?.player === 'player'
            && (result.match?.players?.[kuribohSeat]?.graveyard || []).some(
              (graveCard) => graveCard?.instance_id === link.source_instance_id
            )
        )
        : null;
      if (resolvedKuribohLink) {
        const kuribohCard = (displayedGame?.hand?.me || []).find(
          (card) => card?.instance_id === resolvedKuribohLink.source_instance_id
        );
        const kuribohHandIndex = (displayedGame?.hand?.me || []).findIndex(
          (card) => card?.instance_id === resolvedKuribohLink.source_instance_id
        );
        const kuribohHandEl = kuribohHandIndex >= 0
          ? wrapRef.current?.querySelector(`[data-js="hand-me"] [data-hand="${kuribohHandIndex}"]`)
          : null;
        const kuribohDiscardAnim = kuribohHandEl
          ? createDuelHandDiscardMotion([kuribohHandEl], 'me', {
              jumpDuration: 420,
              flightDuration: 440
            })
          : null;
        const preShieldGraveGame = {
          ...displayedGame,
          busy: true,
          chain: { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 },
          hand: {
            ...displayedGame.hand,
            me: (displayedGame.hand?.me || []).filter(
              (card) => card?.instance_id !== resolvedKuribohLink.source_instance_id
            )
          },
          grave: {
            ...displayedGame.grave,
            me: kuribohCard
              ? [...(displayedGame.grave?.me || []), kuribohCard]
              : displayedGame.grave?.me || []
          }
        };
        dispatch({ type: 'serverSync', game: preShieldGraveGame });
        displayedGame = preShieldGraveGame;
        aiTurnBaseGame = preShieldGraveGame;
        if (kuribohDiscardAnim) {
          try {
            await kuribohDiscardAnim();
          } catch (error) {
            console.error('Không thể phát hiệu ứng bỏ Kuriboh xuống Mộ:', error);
          }
        }
        setTransientKuribohShield(true);
        setKuribohFormationKey(Date.now());
        await new Promise((resolve) => window.setTimeout(resolve, 1080));
      }
      const aiTurnStages = createAiTurnStages(
        aiTurnBaseGame,
        result.match,
        accumulatedAiStages.length ? accumulatedAiStages : result.ai_stages
      );
      const cardDestructionResolved = didResolveCardDestruction(game, result.match, action);
      const forceRedrawSides = cardDestructionResolved
        ? ['opp']
        : [];
      let aiStagePreviousGame = displayedGame;
      const hasHandledAiActionStages = Boolean(aiTurnStages?.actionStages?.length);
      if (hasHandledAiActionStages) {
        const aiStageActivatedSourceIds = new Set(
          [
            action.source_instance_id,
            game?.pendingDecision?.source_instance_id,
            ...(game?.chain?.links || []).map((link) => link?.source_instance_id),
            ...(result.match?.chain?.links || []).map((link) => link?.source_instance_id),
            ...Array.from(revealedChainLinks, (linkKey) => linkKey.split(':')[0])
          ].filter((id) => typeof id === 'string' && id)
        );
        let lastRevealedBattleKey = '';
        for (const [stageIndex, stage] of aiTurnStages.actionStages.entries()) {
          const isLastAiStage = stageIndex === aiTurnStages.actionStages.length - 1;
          const stageBeforeTrapFlip = aiStagePreviousGame;
          const stageRebornSeqFloor = lastHandledRebornSeqRef.current;
          const isAiAttackReveal = stage.type === 'attack_reveal';
          const battleKey = stage.attackerInstanceId
            ? `${stage.attackerInstanceId}:${stage.defenderInstanceId || ''}`
            : '';
          const alreadyRevealedInStage = Boolean(
            battleKey
            && lastRevealedBattleKey === battleKey
            && !isAiAttackReveal
          );
          const isAiAttackStage = (stage.type === 'attack' || isAiAttackReveal) && !alreadyRevealedInStage;
          const isAiAttackResolution = (
            ['attack', 'attack_result'].includes(stage.type)
            && !alreadyRevealedInStage
          ) || isAiAttackReveal;
          if (isAiAttackStage && stage.attackerInstanceId) {
            await showAttackDeclarationArrow({
              attackerSide: 'opp',
              attackerInstanceId: stage.attackerInstanceId,
              defenderInstanceId: stage.defenderInstanceId,
              sourceGame: stageBeforeTrapFlip,
              durationMs: 420
            });
          }
          if (isAiAttackStage && stage.game.chain?.status !== 'open') {
            setAiAttackArrow(null);
          }
          const stageRingPreTrigger = stageRingOfDefensePreTriggerResolution(
            stageBeforeTrapFlip,
            stage.game,
            lastHandledRingOfDefenseSeqRef.current
          );
          const stagePreRingGame = stageRingPreTrigger || stage.game;
          aiStagePreviousGame = await animateTrapFlipsBetweenGames(
            stageBeforeTrapFlip,
            stagePreRingGame,
            {
              activatedSourceIds: aiStageActivatedSourceIds,
              allowGraveTrapFlip: isAiAttackResolution
            }
          );
          const scarecrowSeqBeforeStage = lastHandledScarecrowSeqRef.current;
          aiStagePreviousGame = await playPendingScarecrowEvents(
            aiStagePreviousGame,
            stage.game
          );
          const scarecrowNegatedInStage =
            lastHandledScarecrowSeqRef.current > scarecrowSeqBeforeStage;
          if (isAiAttackReveal) {
            if (stage.attackerInstanceId) {
              try {
                await playBattleMotionForAction(
                  {
                    type: 'attack',
                    attacker_instance_id: stage.attackerInstanceId,
                    defender_instance_id: stage.defenderInstanceId
                  },
                  stageBeforeTrapFlip,
                  stage.game,
                  'opp',
                  true,
                  true,
                  () => applyBattleImpactLp(stage.game)
                );
              } catch (error) {
                console.error('Không thể phát hiệu ứng tấn công lật bài của AI:', error);
              }
            }
            const revealedStageGame = { ...stage.game, busy: true };
            dispatch({ type: 'serverSync', game: revealedStageGame });
            displayedGame = revealedStageGame;
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(resolve);
              });
            });
            const revealedDefenderSide = ['me', 'opp'].find((side) =>
              revealedStageGame.field?.[side]?.mon?.some(
                (card) => card?.instance_id === stage.defenderInstanceId
              )
            );
            const revealedDefenderIndex = revealedDefenderSide
              ? revealedStageGame.field[revealedDefenderSide].mon.findIndex(
                (card) => card?.instance_id === stage.defenderInstanceId
              )
              : -1;
            const revealedDefender = revealedDefenderSide && revealedDefenderIndex >= 0
              ? revealedStageGame.field[revealedDefenderSide].mon[revealedDefenderIndex]
              : null;
            const revealedDefenderZone = revealedDefenderSide && revealedDefenderIndex >= 0
              ? boardRef.current?.querySelector(
                `[data-zone="${revealedDefenderSide}-mon-${revealedDefenderIndex}"]`
              )
              : null;
            if (
              revealedDefenderZone
              && revealedDefender
              && !revealedDefender.faceDown
              && FLIP_ACTIVATION_MONSTER_IDS.has(revealedDefender.id)
            ) {
              try {
                await playDuelEffectActivationGlow(revealedDefenderZone, 620);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt quái thú lật:', error);
              }
            } else {
              await new Promise((resolve) => {
                window.setTimeout(resolve, 450);
              });
            }
            if (battleKey) {
              lastRevealedBattleKey = battleKey;
            }
            aiStagePreviousGame = stage.game;
            continue;
          }
          const activatedCard = ['spell', 'effect'].includes(stage.type)
            ? getAiActivatedSpellTrap(aiStagePreviousGame, stage.game)
            : null;
          const isAiCardDestruction =
            activatedCard?.card?.id === 's-card-destruction';
          const isAiMorphingJar = didResolveMorphingJar(aiStagePreviousGame, stage.game);
          const isAiHandReset = isAiCardDestruction || isAiMorphingJar;
          const equipSpellStage = ['spell', 'effect'].includes(stage.type)
            ? stageEquipSpellResolution(
              aiStagePreviousGame,
              stage.game,
              'opp'
            )
            : null;
          const aiReloadStages = stage.type === 'effect'
            && activatedCard?.source === 'hand'
            && activatedCard.card?.id === 's-reload'
            ? stageAiReloadResolution(
              aiStagePreviousGame,
              stage.game,
              activatedCard.index
            )
            : null;
          const existingAiSpellStIndex = (
            ['spell', 'effect'].includes(stage.type)
            && activatedCard?.source === 'hand'
            && activatedCard.card
            && !isTrapCard(activatedCard.card)
            && !equipSpellStage
            && !aiReloadStages
          )
            ? stage.game.field.opp.st.findIndex(
              (card) => card?.instance_id === activatedCard.card.instance_id
            )
            : -1;
          const aiHandSpellPlacementIndex = (
            ['spell', 'effect'].includes(stage.type)
            && activatedCard?.source === 'hand'
            && activatedCard.card
            && !isTrapCard(activatedCard.card)
            && !equipSpellStage
            && !aiReloadStages
          )
            ? (
              existingAiSpellStIndex >= 0
                ? existingAiSpellStIndex
                : aiStagePreviousGame.field.opp.st.findIndex((card) => !card)
            )
            : -1;
          const stageOrichalcosNewlyActive = Boolean(
            !isOrichalcosActiveInGame(stageBeforeTrapFlip)
            && isOrichalcosActiveInGame(stage.game)
          );
          if (stageOrichalcosNewlyActive) {
            beginOrichalcosSequenceGate();
          }
          const existingAiFieldSpellPlaced = Boolean(
            ['spell', 'effect'].includes(stage.type)
            && !isOrichalcosActiveInGame(stageBeforeTrapFlip)
            && !aiStagePreviousGame?.field?.opp?.fieldZone?.[0]
            && stage.game?.field?.opp?.fieldZone?.[0]
            && !stage.game.field.opp.fieldZone[0].faceDown
          );
          let aiSpellActivationZone = null;
          let aiFieldSpellActivated = false;
          let placedAiSpellMotion = null;
          if (existingAiFieldSpellPlaced) {
            const placedFieldCard = stage.game.field.opp.fieldZone[0];
            const fieldPlaceStage = holdOrichalcosMonstersStats(
              stagePreNewEffects(
                {
                  ...aiStagePreviousGame,
                  busy: true,
                  hand: {
                    ...aiStagePreviousGame.hand,
                    opp: aiStagePreviousGame.hand.opp.slice(
                      0,
                      Math.max(0, aiStagePreviousGame.hand.opp.length - 1)
                    )
                  },
                  field: {
                    ...aiStagePreviousGame.field,
                    opp: {
                      ...aiStagePreviousGame.field.opp,
                      fieldZone: [
                        {
                          ...placedFieldCard,
                          faceDown: false,
                          _motion: placedFieldCard._motion || `${placedFieldCard.instance_id}-${Date.now()}-summon`
                        }
                      ]
                    }
                  }
                },
                aiStagePreviousGame
              ),
              aiStagePreviousGame
            );
            dispatch({ type: 'serverSync', game: fieldPlaceStage });
            displayedGame = fieldPlaceStage;
            aiStagePreviousGame = fieldPlaceStage;
            aiFieldSpellActivated = true;
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(resolve);
              });
            });
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
            });
            const fieldZoneEl = boardRef.current?.querySelector('[data-field-zone="opp"]');
            if (fieldZoneEl) {
              try {
                await playDuelEffectActivationGlow(fieldZoneEl, 680);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt lá Phép Môi Trường của AI:', error);
              }
            }
            if (stageOrichalcosNewlyActive && stage.game?.chain?.status === 'closed') {
              await releaseAndWaitOrichalcosIntro();
            }
          } else if (aiHandSpellPlacementIndex >= 0) {
            placedAiSpellMotion = existingAiSpellStIndex >= 0 && activatedCard.card._motion
              ? activatedCard.card._motion
              : `${activatedCard.card.instance_id}-${Date.now()}-summon`;
            const placedOppSt = aiStagePreviousGame.field.opp.st.slice();
            placedOppSt[aiHandSpellPlacementIndex] = {
              ...activatedCard.card,
              faceDown: false,
              _motion: placedAiSpellMotion
            };
            const aiSpellPlacementStage = holdOrichalcosMonstersStats(
              stagePreNewEffects(
                {
                  ...aiStagePreviousGame,
                  busy: true,
                  hand: {
                    ...aiStagePreviousGame.hand,
                    opp: aiStagePreviousGame.hand.opp.slice(
                      0,
                      Math.max(0, aiStagePreviousGame.hand.opp.length - 1)
                    )
                  },
                  field: {
                    ...aiStagePreviousGame.field,
                    opp: {
                      ...aiStagePreviousGame.field.opp,
                      st: placedOppSt
                    }
                  }
                },
                aiStagePreviousGame
              ),
              aiStagePreviousGame
            );
            dispatch({ type: 'serverSync', game: aiSpellPlacementStage });
            displayedGame = aiSpellPlacementStage;
            aiStagePreviousGame = aiSpellPlacementStage;
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(resolve);
              });
            });
            const oppSpellZoneWrapper = boardRef.current?.querySelector(
              `[data-zone="opp-st-${aiHandSpellPlacementIndex}"]`
            );
            aiSpellActivationZone = oppSpellZoneWrapper?.querySelector(
              '.duel-field-monster-motion, .duel-field-monster, .card'
            );
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
            });
            if (oppSpellZoneWrapper) {
              try {
                await playDuelEffectActivationGlow(oppSpellZoneWrapper, 680);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt lá Phép của AI:', error);
              }
            }
          }
          if (['spell', 'effect'].includes(stage.type) && !aiSpellActivationZone && !aiFieldSpellActivated && equipSpellStage) {
            const oppEquipIdx = equipSpellStage.field?.opp?.st?.findIndex(
              (card, idx) => card && !card.faceDown && !aiStagePreviousGame?.field?.opp?.st?.[idx]
            ) ?? -1;
            const meEquipIdx = oppEquipIdx < 0
              ? (equipSpellStage.field?.me?.st?.findIndex(
                (card, idx) => card?.id === 's-nibelungs-ring' && !card.faceDown && !aiStagePreviousGame?.field?.me?.st?.[idx]
              ) ?? -1)
              : -1;
            const equipZoneEl = oppEquipIdx >= 0
              ? boardRef.current?.querySelector(`[data-zone="opp-st-${oppEquipIdx}"]`)
              : meEquipIdx >= 0
                ? boardRef.current?.querySelector(`[data-zone="me-st-${meEquipIdx}"]`)
                : null;
            if (equipZoneEl) {
              try {
                await playDuelEffectActivationGlow(equipZoneEl, 680);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt lá Phép Trang Bị của AI:', error);
              }
            }
          }
          if (['spell', 'effect'].includes(stage.type) && aiSpellActivationZone && !aiFieldSpellActivated) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, Math.max(0, DUEL_SUMMON_DURATION_MS - DUEL_PLACEMENT_DURATION_MS));
            });
          }
          if (
            isAiAttackResolution
            && !scarecrowNegatedInStage
            && stage.attackerInstanceId
            && stage.game.chain?.status !== 'open'
          ) {
            await playTransientNegateAttackChain({
              previousGame: stageBeforeTrapFlip,
              nextGame: stage.game,
              attackerSide: 'opp',
              attackerInstanceId: stage.attackerInstanceId
            });
          }
          aiStagePreviousGame = await playDiceRollAndStatCount(
            stage.game,
            aiStagePreviousGame
          );
          let preBattleStageSevenToolsHandled = false;
          const aiAttackWillProceed = Boolean(
            isAiAttackResolution
            && stage.attackerInstanceId
            && stage.game.chain?.status !== 'open'
            && (() => {
              const updatedAttacker = (stage.game.field?.opp?.mon || []).find(
                (card) => card?.instance_id === stage.attackerInstanceId
              );
              return Boolean(
                updatedAttacker
                && updatedAttacker.position !== 'defense'
                && !isMonsterAttackLockedBySpellTrap(stage.game, 'opp', updatedAttacker)
              );
            })()
          );
          if (aiAttackWillProceed) {
            const preBattleSevenTools = detectSevenToolsResolution(
              aiStagePreviousGame,
              stage.game,
              aiStagePreviousGame?.chain?.links || []
            );
            if (preBattleSevenTools) {
              await playSevenToolsActivationSequence(preBattleSevenTools, stage.game);
              preBattleStageSevenToolsHandled = true;
            }
            const aiElmaReturningIds = new Set(
              getElmaReturningCards(aiStagePreviousGame, stage.game).map(
                (entry) => entry.instanceId
              )
            );
            const preBattleMagicCylinder = getMagicCylinderRedirect(
              stageBeforeTrapFlip,
              stage.game,
              {
                type: 'attack',
                attacker_instance_id: stage.attackerInstanceId,
                defender_instance_id: stage.defenderInstanceId
              }
            );
            const preBattleStDestroyed = getAiDestroyedFieldCards(
              aiStagePreviousGame,
              stagePreRingGame
            ).filter((entry) => {
              if (entry.kind !== 'st') return false;
              const previousCard = aiStagePreviousGame?.field?.[entry.side]?.st?.[entry.index];
              if (
                EQUIP_SPELL_CARD_IDS.has(previousCard?.id)
                || aiElmaReturningIds.has(entry.instanceId)
                || (
                  previousCard?.id === 's-divine-shield'
                  && Boolean(stage.game?.battleDestructionProtection?.[entry.side])
                )
                || (
                  preBattleMagicCylinder
                  && (
                    entry.instanceId === preBattleMagicCylinder.trapInstanceId
                    || previousCard?.id === 't-magic-cylinder'
                  )
                )
              ) {
                return false;
              }
              return true;
            });
            const preBattleStZones = preBattleStDestroyed
              .map(({ side, kind, index }) =>
                boardRef.current?.querySelector(`[data-zone="${side}-${kind}-${index}"]`)
              )
              .filter(Boolean);
            if (preBattleStZones.length) {
              const preBattleStIds = preBattleStZones
                .map((zone) => zone?.dataset?.cardInstanceId)
                .filter(Boolean);
              if (preBattleStIds.length) {
                setBurstingDestructionIds(preBattleStIds);
              }
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
              try {
                await playDuelDestructionMotion({
                  destroyedZones: preBattleStZones,
                  board: boardRef.current
                });
              } catch (error) {
                console.error('Không thể phát hiệu ứng phá hủy Bẫy trước trận chiến:', error);
              } finally {
                hideDestroyedZones(preBattleStZones);
              }
              const preBattleIdSet = new Set(preBattleStDestroyed.map((entry) => entry.instanceId));
              const preBattleClearedGame = {
                ...aiStagePreviousGame,
                busy: true,
                ...(preBattleSevenTools ? {
                  lp: {
                    ...aiStagePreviousGame.lp,
                    [preBattleSevenTools.side]: stage.game.lp[preBattleSevenTools.side]
                  }
                } : {}),
                field: {
                  ...aiStagePreviousGame.field,
                  me: {
                    ...aiStagePreviousGame.field.me,
                    st: aiStagePreviousGame.field.me.st.map((card) =>
                      card && preBattleIdSet.has(card.instance_id) ? null : card
                    )
                  },
                  opp: {
                    ...aiStagePreviousGame.field.opp,
                    st: aiStagePreviousGame.field.opp.st.map((card) =>
                      card && preBattleIdSet.has(card.instance_id) ? null : card
                    )
                  }
                }
              };
              dispatch({ type: 'serverSync', game: preBattleClearedGame });
              displayedGame = preBattleClearedGame;
              aiStagePreviousGame = preBattleClearedGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
              await new Promise((resolve) => {
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(resolve);
                });
              });
            }
          }
          await playNewBattleShieldFormationIfNeeded(stageBeforeTrapFlip, stage.game);
          const shieldDestroyResult = await destroyResolvedDivineShields(aiStagePreviousGame, stage.game);
          aiStagePreviousGame = shieldDestroyResult.nextGame;
          if (
            isAiAttackResolution
            && !scarecrowNegatedInStage
            && stage.attackerInstanceId
            && stage.game.chain?.status !== 'open'
          ) {
            setAiAttackArrow(null);
            const battleImpact = createBattleImpactHandlers(
              stage.game,
              (settledRingGame) => { aiStagePreviousGame = settledRingGame; }
            );
            try {
              await playBattleMotionForAction(
                {
                  type: 'attack',
                  attacker_instance_id: stage.attackerInstanceId,
                  defender_instance_id: stage.defenderInstanceId
                },
                stageBeforeTrapFlip,
                stage.game,
                'opp',
                true,
                true,
                battleImpact.onImpact
              );
              await battleImpact.awaitPendingRing();
            } catch (error) {
              console.error('Không thể phát hiệu ứng tấn công của AI:', error);
            }
          }
          const stageCyberJarPlan = buildCyberJarPresentationStages(
            aiStagePreviousGame,
            stage.game,
            lastHandledCyberJarSeqRef.current
          );
          const mobiusPreStage = stageMobiusPreTriggerResolution(
            aiStagePreviousGame,
            stage.game,
            lastHandledMobiusSeqRef.current
          );
          const blackLusterPreStage = stageBlackLusterPreTriggerResolution(
            aiStagePreviousGame,
            mobiusPreStage || stage.game,
            lastHandledBlackLusterSeqRef.current
          );
          const chaosEmperorPreStage = stageChaosEmperorPreTriggerResolution(
            aiStagePreviousGame,
            blackLusterPreStage || mobiusPreStage || stage.game,
            lastHandledChaosEmperorSeqRef.current
          );
          const ringPreStage = stageRingOfDefensePreTriggerResolution(
            aiStagePreviousGame,
            chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || stage.game,
            lastHandledRingOfDefenseSeqRef.current
          );
          const preTriggerStage = ringPreStage || chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage;
          const sliferPreStage = stageSliferPreTriggerResolution(
            aiStagePreviousGame,
            preTriggerStage || stage.game,
            lastHandledSliferSeqRef.current
          );
          const heldNewEffectsStage = stagePreNewEffects(
            sliferPreStage || preTriggerStage || stage.game,
            aiStagePreviousGame
          );
          const stagePreCatapultSource = stageCyberJarPlan?.preDrawGame || heldNewEffectsStage || stage.game;
          const catapultPreStage = stagePreCatapultImpact(
            stagePreCatapultSource,
            aiStagePreviousGame,
            lastHandledCatapultSeqRef.current
          );
          const stageSevenToolsResolution = preBattleStageSevenToolsHandled
            ? null
            : detectSevenToolsResolution(
              aiStagePreviousGame,
              stage.game,
              aiStagePreviousGame?.chain?.links || []
            );
          const stageEffectiveTarget = catapultPreStage || stagePreCatapultSource;
          const destroyedCards = getAiDestroyedFieldCards(
            aiStagePreviousGame,
            stageEffectiveTarget
          );
          const revivedJamCards = getRevivedJamCards(
            aiStagePreviousGame,
            stageEffectiveTarget
          );
          const destroyedZones = [
            ...destroyedCards,
            ...revivedJamCards.map(({ side, prevIndex, instanceId }) => ({
              side,
              kind: 'mon',
              index: prevIndex,
              instanceId
            }))
          ].map(({ side, kind, index }) =>
            kind === 'fieldZone'
              ? boardRef.current?.querySelector(`[data-field-zone="${side}"]`)
              : boardRef.current?.querySelector(
                `[data-zone="${side}-${kind}-${index}"]`
              )
          ).filter(Boolean);
          const hasDestroyedMonster = destroyedCards.some((card) => card.kind === 'mon');
          const hasSummonedMonster = hasNewlySummonedMonster(
            aiStagePreviousGame,
            stageEffectiveTarget,
            { includeFaceDown: hasDestroyedMonster }
          );
          const summonStage = hasDestroyedMonster
            ? stageMonsterSummonResolution(aiStagePreviousGame, stageEffectiveTarget, {
              includeFaceDown: true
            })
            : null;
          const baseDestructionStage = (destroyedCards.length || revivedJamCards.length)
            ? stageFieldDestructionResolution(
              aiStagePreviousGame,
              summonStage || stageEffectiveTarget
            ) || {
              ...stageEffectiveTarget,
              busy: true,
              field: {
                ...stageEffectiveTarget.field,
                me: { ...stageEffectiveTarget.field.me, mon: stageEffectiveTarget.field.me.mon.slice() },
                opp: { ...stageEffectiveTarget.field.opp, mon: stageEffectiveTarget.field.opp.mon.slice() }
              }
            }
            : null;
          if (baseDestructionStage && revivedJamCards.length) {
            revivedJamCards.forEach(({ side, prevIndex, nextIndex }) => {
              const prevCard = aiStagePreviousGame.field[side]?.mon?.[prevIndex] || null;
              if (nextIndex !== prevIndex) {
                baseDestructionStage.field[side].mon[nextIndex] = null;
              }
              baseDestructionStage.field[side].mon[prevIndex] = prevCard;
            });
          }
          const destructionStage = baseDestructionStage;
          const stageDisplayGame = equipSpellStage
            || aiReloadStages?.activationStage
            || destructionStage
            || stageEffectiveTarget;
          if (equipSpellStage) {
            const targetInstanceId = equipSpellStage.field.opp.st.find((card) =>
              EQUIP_SPELL_CARD_IDS.has(card?.id)
              && !aiStagePreviousGame.field.opp.st.some(
                (previousCard) =>
                  previousCard?.instance_id === card.instance_id
                  && !previousCard.faceDown
              )
            )?.target_instance_id;
            const targetSide = ['me', 'opp'].find((side) =>
              equipSpellStage.field[side].mon.some(
                (card) => card?.instance_id === targetInstanceId
              )
            );
            const targetIndex = targetSide
              ? equipSpellStage.field[targetSide].mon.findIndex(
                (card) => card?.instance_id === targetInstanceId
              )
              : -1;
            setAiEquipTargetZoneKey(
              targetIndex >= 0 ? `${targetSide}-mon-${targetIndex}` : null
            );
          }
          const aiDiscardedCards = stage.type === 'discard'
            ? getAiDiscardedCards(aiStagePreviousGame, stage.game)
            : [];
          const aiDiscardElements = aiDiscardedCards.length
            ? Array.from(
              wrapRef.current?.querySelectorAll(
                '[data-js="hand-opp"] .hand__opponent-list .card'
              ) || []
            ).slice(-aiDiscardedCards.length)
            : [];
          const aiHandDiscardMotion = aiDiscardElements.length
            && aiDiscardElements.length === aiDiscardedCards.length
            ? createDuelHandDiscardMotion(
              aiDiscardElements,
              'opp',
              {
                jumpDuration: DUEL_TRICKY_DISCARD_JUMP_DURATION_MS,
                flightDuration: DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS
              }
            )
            : null;
          let animatedControlTransfer = false;
          let drawnStageOppHand = null;
          if (aiHandDiscardMotion) {
            const discardedInstanceIds = new Set(
              aiDiscardedCards.map((card) => card.instance_id)
            );
            const discardBaseGame = destructionStage || stage.game;
            const discardStage = {
              ...discardBaseGame,
              busy: true,
              grave: {
                ...discardBaseGame.grave,
                opp: discardBaseGame.grave.opp.filter(
                  (card) => !discardedInstanceIds.has(card?.instance_id)
                )
              }
            };
            const discardAnimation = aiHandDiscardMotion();
            dispatch({ type: 'serverSync', game: discardStage });
            displayedGame = discardStage;
            try {
              await discardAnimation;
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ bài của AI vào Mộ:', error);
            }
            const afterDiscardStage =
              destructionStage ||
              (stage.game?.exodiaWinner
                ? {
                    ...stage.game,
                    lp: {
                      ...stage.game.lp,
                      [stage.game.exodiaWinner === 'me' ? 'opp' : 'me']:
                        aiStagePreviousGame.lp[
                          stage.game.exodiaWinner === 'me' ? 'opp' : 'me'
                        ]
                    },
                    field: {
                      ...stage.game.field,
                      [stage.game.exodiaWinner === 'me' ? 'opp' : 'me']:
                        aiStagePreviousGame.field[
                          stage.game.exodiaWinner === 'me' ? 'opp' : 'me'
                        ]
                    },
                    grave:
                      stage.game.grave && aiStagePreviousGame.grave
                        ? {
                            ...stage.game.grave,
                            [stage.game.exodiaWinner === 'me' ? 'opp' : 'me']:
                              aiStagePreviousGame.grave[
                                stage.game.exodiaWinner === 'me' ? 'opp' : 'me'
                              ]
                          }
                        : stage.game.grave
                  }
                : stage.game);
            dispatch({ type: 'serverSync', game: afterDiscardStage });
            displayedGame = afterDiscardStage;
          } else if (isAiHandReset) {
            if (isAiMorphingJar && destroyedZones.length) {
              const destroyedInstanceIds = destroyedZones
                .map((zone) => zone?.dataset?.cardInstanceId)
                .filter(Boolean);
              if (destroyedInstanceIds.length) {
                setBurstingDestructionIds(destroyedInstanceIds);
              }
              try {
                await playDuelDestructionMotion({
                  destroyedZones,
                  board: boardRef.current
                });
              } catch (error) {
                console.error('Không thể phát hiệu ứng phá hủy Bình Biến Hóa:', error);
              } finally {
                hideDestroyedZones(destroyedZones);
              }
            }
            const playerDiscardSources = Array.from(
              wrapRef.current?.querySelectorAll('[data-js="hand-me"] .card') || []
            );
            const opponentDiscardSources = Array.from(
              wrapRef.current?.querySelectorAll(
                '[data-js="hand-opp"] .hand__opponent-list .card'
              ) || []
            );
            const discardAnimations = [
              ...(playerDiscardSources.length ? [createDuelHandDiscardMotion(playerDiscardSources, 'me')()] : []),
              ...(opponentDiscardSources.length ? [createDuelHandDiscardMotion(opponentDiscardSources, 'opp')()] : [])
            ];
            const handResetBase = isAiMorphingJar ? stage.game : (destructionStage || stage.game);
            const cardDestructionBase = stageCardDestructionResolution(handResetBase);
            dispatch({ type: 'serverSync', game: cardDestructionBase });
            displayedGame = cardDestructionBase;
            if (discardAnimations.length) {
              try {
                await Promise.all(discardAnimations);
              } catch (error) {
                console.error('Không thể phát hiệu ứng bỏ bài trên tay:', error);
              }
            }
            const redrawnStage = applyOppHandDrawMotions(
              { ...handResetBase, busy: true },
              0,
              true
            );
            dispatch({ type: 'serverSync', game: redrawnStage });
            displayedGame = redrawnStage;
            if (isAiMorphingJar) {
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          } else {
            const stageMillExcluded = isAiHandReset ? ['me', 'opp'] : [];
            const holdAiStageMills = (candidate) => (
              !stageCyberJarPlan && !isAiHandReset && candidate
                ? holdMilledCardsForStaging(aiStagePreviousGame, candidate, stageMillExcluded).stagedGame
                : candidate
            );
            const rawVisibleStageDisplayGame = stageDisplayGame?.exodiaWinner
              ? {
                  ...stageDisplayGame,
                  lp: {
                    ...stageDisplayGame.lp,
                    [stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.lp[
                        stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  field: {
                    ...stageDisplayGame.field,
                    [stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.field[
                        stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  grave:
                    stageDisplayGame.grave && aiStagePreviousGame.grave
                      ? {
                          ...stageDisplayGame.grave,
                          [stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                            aiStagePreviousGame.grave[
                              stageDisplayGame.exodiaWinner === 'me' ? 'opp' : 'me'
                            ]
                        }
                      : stageDisplayGame.grave
                }
              : stageDisplayGame;
            const visibleStageDisplayGame = holdAiStageMills(rawVisibleStageDisplayGame);
            await animateFieldToHandReturns(
              aiStagePreviousGame,
              visibleStageDisplayGame
            );
            animatedControlTransfer = await animateControlTransfers(
              aiStagePreviousGame,
              visibleStageDisplayGame
            );
            if (!animatedControlTransfer) {
              if (orichalcosGateRef.current.holdMount || orichalcosGateRef.current.waitPromise) {
                const heldBeforeOrichalcos = holdOrichalcosMonstersStats(
                  visibleStageDisplayGame,
                  aiStagePreviousGame
                );
                dispatch({ type: 'serverSync', game: heldBeforeOrichalcos });
                displayedGame = heldBeforeOrichalcos;
                await releaseAndWaitOrichalcosIntro();
              }
              const aiOrichalcosPreBoost = holdPreBuffNewMonsters(
                visibleStageDisplayGame,
                aiStagePreviousGame
              );
              if (aiOrichalcosPreBoost) {
                dispatch({ type: 'serverSync', game: aiOrichalcosPreBoost });
                displayedGame = aiOrichalcosPreBoost;
                await new Promise((resolve) => {
                  window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
                });
              }
              const rawSyncedStageDisplayGame = visibleStageDisplayGame?.busy
                ? visibleStageDisplayGame
                : { ...visibleStageDisplayGame, busy: true };
              const syncedStageDisplayGame = (
                existingAiSpellStIndex >= 0
                && placedAiSpellMotion
                && rawSyncedStageDisplayGame?.field?.opp?.st?.[existingAiSpellStIndex]
                && rawSyncedStageDisplayGame.field.opp.st[existingAiSpellStIndex]._motion !== placedAiSpellMotion
              )
                ? {
                    ...rawSyncedStageDisplayGame,
                    field: {
                      ...rawSyncedStageDisplayGame.field,
                      opp: {
                        ...rawSyncedStageDisplayGame.field.opp,
                        st: rawSyncedStageDisplayGame.field.opp.st.map((card, idx) => (
                          idx === existingAiSpellStIndex && card
                            ? { ...card, _motion: placedAiSpellMotion }
                            : card
                        ))
                      }
                    }
                  }
                : rawSyncedStageDisplayGame;
              const oppDeckDrawnBySpell = (
                aiHandSpellPlacementIndex >= 0
                || ['s-pot-of-greed', 's-card-of-sanctity'].includes(activatedCard?.card?.id)
              )
                ? Math.max(
                  0,
                  (stageBeforeTrapFlip?.deck?.opp?.length || 0) - (stage.game?.deck?.opp?.length || 0)
                )
                : 0;
              const syncedStageWithDraws = oppDeckDrawnBySpell > 0
                ? applyOppHandDrawMotions(syncedStageDisplayGame, oppDeckDrawnBySpell)
                : syncedStageDisplayGame;
              drawnStageOppHand = (
                oppDeckDrawnBySpell > 0
                && !stageCyberJarPlan
                && !isAiHandReset
              )
                ? (syncedStageWithDraws.hand?.opp || null)
                : null;
              const stageRebornPreHoldEvents = (stage.game?.lastRebornEvents || []).filter(
                (entry) => entry?.seq > lastHandledRebornSeqRef.current
              );
              const syncedStageReady = (
                stageRebornPreHoldEvents.length
                && !stageCyberJarPlan
                && !isAiMorphingJar
                && !sliferPreStage
              )
                ? holdUnseenRebornEntities(
                  syncedStageWithDraws,
                  stageRebornPreHoldEvents,
                  aiStagePreviousGame
                )
                : syncedStageWithDraws;
              dispatch({ type: 'serverSync', game: syncedStageReady });
              displayedGame = syncedStageReady;
            }
          }
          const drawnCount = stageCyberJarPlan
            ? 0
            : Math.max(
              0,
              stage.game.hand.me.length - aiStagePreviousGame.hand.me.length,
              stage.game.hand.opp.length - aiStagePreviousGame.hand.opp.length,
              isAiHandReset
                ? Math.max(stage.game.hand.me.length, stage.game.hand.opp.length)
                : 0,
              (
                aiHandSpellPlacementIndex >= 0
                || ['s-pot-of-greed', 's-card-of-sanctity'].includes(activatedCard?.card?.id)
              )
                ? Math.max(
                  0,
                  (stageBeforeTrapFlip?.deck?.opp?.length || 0) - (stage.game?.deck?.opp?.length || 0)
                )
                : 0
            );
          const hasStatChange = ['me', 'opp'].some((side) =>
            (stageEffectiveTarget?.field?.[side]?.mon || []).some((nextMon) => {
              if (!nextMon?.instance_id || nextMon.faceDown) return false;
              const prevMon = (aiStagePreviousGame?.field?.[side]?.mon || []).find(
                (card) => card?.instance_id === nextMon.instance_id
              );
              if (!prevMon || prevMon.faceDown) return false;
              return prevMon.atk !== nextMon.atk || prevMon.def !== nextMon.def;
            })
          );
          const hasLpChange = Boolean(
            stageEffectiveTarget?.lp
            && aiStagePreviousGame?.lp
            && (
              stageEffectiveTarget.lp.me !== aiStagePreviousGame.lp.me
              || stageEffectiveTarget.lp.opp !== aiStagePreviousGame.lp.opp
            )
          );
          const drawEffectDelay = drawnCount > 0 && stage.type !== 'draw'
            ? getDrawSequenceDuration(drawnCount) + 160
            : 0;
          const summonEffectDelay = hasSummonedMonster && !summonStage && !aiHandDiscardMotion
            ? DUEL_SUMMON_DURATION_MS + 200
            : 0;
          const statOrLpEffectDelay = Math.max(
            hasStatChange ? 740 : 0,
            hasLpChange && !hasDestroyedMonster && !hasSummonedMonster ? 550 : 0
          );
          const preDestructionEffectDelay = summonStage
            ? 0
            : Math.max(drawEffectDelay, summonEffectDelay, statOrLpEffectDelay);
          const stageDelay = aiReloadStages
            ? 0
            : equipSpellStage
            ? DUEL_PLACEMENT_DURATION_MS + 120
            : stage.type === 'draw'
            ? getDrawSequenceDuration(Math.max(1, drawnCount)) + 180
            : stage.type === 'set'
              ? Math.max(600, DUEL_PLACEMENT_DURATION_MS + 140)
            : stage.type === 'summon'
              ? (summonStage ? 0 : DUEL_SUMMON_DURATION_MS + 200)
              : stage.type === 'discard'
                ? 0
                : destructionStage
                  ? Math.max(110, preDestructionEffectDelay)
                  : Math.max(550, preDestructionEffectDelay);
          const sequencedStageDelay = Math.max(
            stageDelay,
            summonEffectDelay
          );
          await new Promise((resolve) => {
            window.setTimeout(resolve, sequencedStageDelay);
          });
          if (aiReloadStages) {
            const returnSources = Array.from(
              wrapRef.current?.querySelectorAll(
                '[data-js="hand-opp"] .hand__opponent-list .card'
              ) || []
            );
            const returnAnimation = createDuelHandReturnMotion(
              returnSources,
              'opp'
            );
            try {
              await returnAnimation();
            } catch (error) {
              console.error('Không thể phát hiệu ứng AI đưa bài về Bộ bài:', error);
            }

            dispatch({ type: 'serverSync', game: aiReloadStages.shuffleStage });
            displayedGame = aiReloadStages.shuffleStage;
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDeckShuffleMotion('opp');
            } catch (error) {
              console.error('Không thể phát hiệu ứng AI xáo trộn Bộ bài:', error);
            }

            dispatch({ type: 'serverSync', game: aiReloadStages.drawStage });
            displayedGame = aiReloadStages.drawStage;
            await new Promise((resolve) => {
              window.setTimeout(
                resolve,
                getDrawSequenceDuration(aiReloadStages.drawnCount) + 80
              );
            });
          }
          if (equipSpellStage && !animatedControlTransfer && !destructionStage) {
            const heldEquipStage = (!stageCyberJarPlan && !isAiCardDestruction)
              ? holdMilledCardsForStaging(aiStagePreviousGame, stage.game).stagedGame
              : stage.game;
            dispatch({ type: 'serverSync', game: heldEquipStage });
            displayedGame = heldEquipStage;
          }
          if (equipSpellStage) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 740);
            });
            setAiEquipTargetZoneKey(null);
          }
          const unseenStageRebornEvents = (stage.game?.lastRebornEvents || []).filter(
            (entry) => entry?.seq > lastHandledRebornSeqRef.current
          );
          let activeStageDestructionZones = destroyedZones;
          if (unseenStageRebornEvents.length && !isAiMorphingJar) {
            const rawPreRebornBase = preserveOppDrawnHand(
              holdMilledCardsForStaging(
                aiStagePreviousGame,
                destructionStage || stageEffectiveTarget
              ).stagedGame,
              drawnStageOppHand
            );
            const preRebornBase = (!sliferPreStage && !stageCyberJarPlan)
              ? holdUnseenRebornEntities(
                rawPreRebornBase,
                unseenStageRebornEvents,
                aiStagePreviousGame
              )
              : rawPreRebornBase;
            if (preRebornBase && displayedGame !== preRebornBase) {
              dispatch({ type: 'serverSync', game: preRebornBase });
              displayedGame = preRebornBase;
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
            }
            const postRebornStage = await playPendingRebornEvents(
              stage.game,
              displayedGame
            );
            displayedGame = postRebornStage;
            aiStagePreviousGame = postRebornStage;
            if (destroyedZones.length) {
              for (const rebornEv of unseenStageRebornEvents) {
                if (rebornEv?.card?.id !== 'm-night-assailant') continue;
                const assailantZone = boardRef.current?.querySelector(
                  `[data-zone="${rebornEv.side}-mon-${rebornEv.zoneIndex}"]`
                );
                if (assailantZone) {
                  try {
                    await playDuelEffectActivationGlow(assailantZone, 560);
                  } catch (error) {
                    console.error('Không thể phát sáng kích hoạt Kẻ Tấn Công Bóng Đêm:', error);
                  }
                }
              }
            }
          }
          if (!isAiMorphingJar && (destructionStage || revivedJamCards.length)) {
            const refreshedDestructionCards = unseenStageRebornEvents.length
              ? getAiDestroyedFieldCards(aiStagePreviousGame, stageEffectiveTarget)
              : destroyedCards;
            activeStageDestructionZones = refreshedDestructionCards
              .concat(
                revivedJamCards.map(({ side, prevIndex, instanceId }) => ({
                  side,
                  kind: 'mon',
                  index: prevIndex,
                  instanceId
                }))
              )
              .map(({ side, kind, index }) =>
                kind === 'fieldZone'
                  ? boardRef.current?.querySelector(`[data-field-zone="${side}"]`)
                  : boardRef.current?.querySelector(`[data-zone="${side}-${kind}-${index}"]`)
              )
              .filter(Boolean);
            const effectiveDestructionSource = unseenStageRebornEvents.length
              ? (stageFieldDestructionResolution(
                aiStagePreviousGame,
                summonStage || stageEffectiveTarget
              ) || null)
              : destructionStage;
            const baseVisibleDestructionStage = effectiveDestructionSource?.exodiaWinner
              ? {
                  ...effectiveDestructionSource,
                  lp: {
                    ...effectiveDestructionSource.lp,
                    [effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.lp[
                        effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  field: {
                    ...effectiveDestructionSource.field,
                    [effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me']:
                      aiStagePreviousGame.field[
                        effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me'
                      ]
                  },
                  grave:
                    effectiveDestructionSource.grave && aiStagePreviousGame.grave
                      ? {
                          ...effectiveDestructionSource.grave,
                          [effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me']:
                            aiStagePreviousGame.grave[
                              effectiveDestructionSource.exodiaWinner === 'me' ? 'opp' : 'me'
                            ]
                        }
                      : effectiveDestructionSource.grave
                }
              : effectiveDestructionSource;
            const rawVisibleDestructionStage = (
              baseVisibleDestructionStage
              && stageSevenToolsResolution
            )
              ? {
                  ...baseVisibleDestructionStage,
                  lp: {
                    ...baseVisibleDestructionStage.lp,
                    [stageSevenToolsResolution.side]:
                      aiStagePreviousGame.lp[stageSevenToolsResolution.side]
                  }
                }
              : baseVisibleDestructionStage;
            const millHeldDestructionStage = (!stageCyberJarPlan && !isAiCardDestruction && rawVisibleDestructionStage)
              ? holdMilledCardsForStaging(aiStagePreviousGame, rawVisibleDestructionStage).stagedGame
              : rawVisibleDestructionStage;
            const visibleDestructionStage = preserveOppDrawnHand(
              (
                millHeldDestructionStage
                && holdPreDestructionMonsterStats(millHeldDestructionStage, aiStagePreviousGame)
              ) || millHeldDestructionStage,
              drawnStageOppHand
            );
            if (
              visibleDestructionStage
              && displayedGame !== visibleDestructionStage
            ) {
              dispatch({ type: 'serverSync', game: visibleDestructionStage });
              displayedGame = visibleDestructionStage;
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
            }
            if (!stage.game?.exodiaWinner && stageSevenToolsResolution) {
              await playSevenToolsActivationSequence(stageSevenToolsResolution, stage.game);
            }
            if (!stage.game?.exodiaWinner && activeStageDestructionZones.length) {
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
              try {
                await playDuelDestructionMotion({
                  destroyedZones: activeStageDestructionZones,
                  board: boardRef.current,
                  onTargetStart: markBurstingTarget
                });
              } catch (error) {
                console.error('Không thể phát hiệu ứng phá hủy bài của AI:', error);
              } finally {
                hideDestroyedZones(activeStageDestructionZones);
              }
            }
            if (
              destructionStage
              && !revivedJamCards.length
              && !stageCyberJarPlan
              && !isAiCardDestruction
              && getMillEventsBetweenStages(aiStagePreviousGame, stage.game).length > 0
            ) {
              const postAiDestructionPreMill = preserveOppDrawnHand(
                holdMilledCardsForStaging(
                  aiStagePreviousGame,
                  { ...stage.game, busy: true }
                ).stagedGame,
                drawnStageOppHand
              );
              dispatch({ type: 'serverSync', game: postAiDestructionPreMill });
              displayedGame = postAiDestructionPreMill;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
              setTransientAttackLockChains([]);
              await new Promise((resolve) => window.setTimeout(resolve, 260));
            }
            if (revivedJamCards.length) {
              const preRevivalField = {
                me: { ...stage.game.field.me, mon: stage.game.field.me.mon.slice() },
                opp: { ...stage.game.field.opp, mon: stage.game.field.opp.mon.slice() }
              };
              const revivalSummonField = {
                me: { ...stage.game.field.me, mon: stage.game.field.me.mon.slice() },
                opp: { ...stage.game.field.opp, mon: stage.game.field.opp.mon.slice() }
              };
              revivedJamCards.forEach(({ side, nextIndex, card }) => {
                preRevivalField[side].mon[nextIndex] = null;
                revivalSummonField[side].mon[nextIndex] = {
                  ...card,
                  _motion: `${card.instance_id}-revival-${Date.now()}-summon`
                };
              });
              dispatch({
                type: 'serverSync',
                game: { ...stage.game, busy: true, field: preRevivalField }
              });
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
              await new Promise((resolve) => {
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(resolve);
                });
              });
              const revivedStage = { ...stage.game, field: revivalSummonField };
              dispatch({ type: 'serverSync', game: revivedStage });
              displayedGame = revivedStage;
              setTransientAttackLockChains([]);
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 80);
              });
            } else {
              const visibleStageGame = stageEffectiveTarget?.exodiaWinner
                ? {
                    ...stageEffectiveTarget,
                    lp: {
                      ...stageEffectiveTarget.lp,
                      [stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me']:
                        aiStagePreviousGame.lp[
                          stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me'
                        ]
                    },
                    field: {
                      ...stageEffectiveTarget.field,
                      [stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me']:
                        aiStagePreviousGame.field[
                          stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me'
                        ]
                    },
                    grave:
                      stageEffectiveTarget.grave && aiStagePreviousGame.grave
                        ? {
                            ...stageEffectiveTarget.grave,
                            [stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me']:
                              aiStagePreviousGame.grave[
                                stageEffectiveTarget.exodiaWinner === 'me' ? 'opp' : 'me'
                              ]
                          }
                        : stageEffectiveTarget.grave
                  }
                : stageEffectiveTarget;
              const syncedStageGame = preserveOppDrawnHand(
                visibleStageGame?.busy
                  ? visibleStageGame
                  : { ...visibleStageGame, busy: true },
                drawnStageOppHand
              );
              setBurstingDestructionIds([]);
              setTransientAttackLockChains([]);
              const postDestructionPreBuff = (
                (summonStage ? holdPreBuffNewMonsters(syncedStageGame, aiStagePreviousGame) : null)
                || (activeStageDestructionZones.length ? holdPreDestructionMonsterStats(syncedStageGame, aiStagePreviousGame) : null)
              );
              await playElmaGraveToHandReturn(aiStagePreviousGame, postDestructionPreBuff || syncedStageGame);
              if (!visibleStageGame?.exodiaWinner) {
                setDestroyedFieldIds([]);
              }
              if (visibleStageGame?.pendingDecision?.type === 'select_graveyard_card') {
                await new Promise((resolve) => {
                  window.requestAnimationFrame(() => {
                    window.requestAnimationFrame(resolve);
                  });
                });
              }
              if (summonStage) {
                await new Promise((resolve) => {
                  window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 200);
                });
              } else if (activeStageDestructionZones.length && !visibleStageGame?.exodiaWinner && !isLastAiStage) {
                await new Promise((resolve) => {
                  window.setTimeout(resolve, 350);
                });
              }
              if (postDestructionPreBuff) {
                dispatch({ type: 'serverSync', game: syncedStageGame });
                displayedGame = syncedStageGame;
                await new Promise((resolve) => {
                  window.setTimeout(resolve, 740);
                });
              }
            }
          }
          let settledStageGame = stripHandledRebornMotionsSince(
            stageCyberJarPlan
              ? (await playPendingCyberJarEvents(stageCyberJarPlan, stage.game) || stage.game)
              : preserveOppDrawnHand(stage.game, drawnStageOppHand),
            stageRebornSeqFloor
          );
          await animateMillTransition(
            aiStagePreviousGame,
            settledStageGame,
            isAiHandReset ? ['me', 'opp'] : [],
            displayedGame
          );
          if (sliferPreStage) {
            await playPendingSliferTriggers(settledStageGame, displayedGame);
            if (!settledStageGame?.exodiaWinner) {
              const afterSliferStageGame = { ...settledStageGame, busy: true };
              dispatch({ type: 'serverSync', game: afterSliferStageGame });
              displayedGame = afterSliferStageGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          }
          if (catapultPreStage) {
            settledStageGame = await playPendingCatapultFireballs(
              settledStageGame,
              displayedGame
            );
          }
          settledStageGame = stripHandledRebornMotionsSince(
            await playPostResolutionNewEffects(
              settledStageGame,
              displayedGame
            ),
            stageRebornSeqFloor
          );
          if (mobiusPreStage) {
            settledStageGame = await playPendingMobiusTriggers(
              settledStageGame,
              displayedGame
            );
            if (!settledStageGame?.exodiaWinner) {
              const afterMobiusStageGame = { ...settledStageGame, busy: true };
              dispatch({ type: 'serverSync', game: afterMobiusStageGame });
              displayedGame = afterMobiusStageGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          }
          const hasUnseenBlackLuster = (settledStageGame?.lastBlackLusterTriggers || []).some(
            (entry) => entry?.seq > lastHandledBlackLusterSeqRef.current
          );
          if (blackLusterPreStage || hasUnseenBlackLuster) {
            settledStageGame = await playPendingBlackLusterTriggers(
              settledStageGame,
              displayedGame
            );
            if (!settledStageGame?.exodiaWinner) {
              const afterBlsStageGame = { ...settledStageGame, busy: true };
              dispatch({ type: 'serverSync', game: afterBlsStageGame });
              displayedGame = afterBlsStageGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          }
          const hasUnseenChaosEmperor = (settledStageGame?.lastChaosEmperorTriggers || []).some(
            (entry) => entry?.seq > lastHandledChaosEmperorSeqRef.current
          );
          if (chaosEmperorPreStage || hasUnseenChaosEmperor) {
            settledStageGame = await playPendingChaosEmperorTriggers(
              settledStageGame,
              displayedGame
            );
            if (!settledStageGame?.exodiaWinner) {
              const afterCedStageGame = { ...settledStageGame, busy: true };
              dispatch({ type: 'serverSync', game: afterCedStageGame });
              displayedGame = afterCedStageGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          }
          const hasUnseenRingOfDefense = (stage.game?.lastRingOfDefenseEvents || []).some(
            (entry) => entry?.seq > lastHandledRingOfDefenseSeqRef.current
          );
          if (hasUnseenRingOfDefense) {
            settledStageGame = await playPendingRingOfDefenseEvents(
              stage.game,
              displayedGame
            );
            if (!settledStageGame?.exodiaWinner) {
              const afterRingStageGame = { ...settledStageGame, busy: true };
              dispatch({ type: 'serverSync', game: afterRingStageGame });
              displayedGame = afterRingStageGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          }
          aiStagePreviousGame = settledStageGame?.exodiaWinner
            ? {
                ...settledStageGame,
                lp: {
                  ...settledStageGame.lp,
                  [settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                    aiStagePreviousGame.lp[
                      settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me'
                    ]
                },
                field: {
                  ...settledStageGame.field,
                  [settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                    aiStagePreviousGame.field[
                      settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me'
                    ]
                },
                grave:
                  settledStageGame.grave && aiStagePreviousGame.grave
                    ? {
                        ...settledStageGame.grave,
                        [settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me']:
                          aiStagePreviousGame.grave[
                            settledStageGame.exodiaWinner === 'me' ? 'opp' : 'me'
                          ]
                      }
                    : settledStageGame.grave
              }
            : settledStageGame;
          await clearScarecrowChainsOnStageTurnChange(stage, stageBeforeTrapFlip);
          const waitingForPlayerInput = Boolean(
            stage.game?.over
            || stage.game?.pendingDecision
            || (
              stage.game?.chain?.status === 'open'
              && stage.game?.chain?.priority_player === 'player'
            )
          );
          if (!isLastAiStage && !waitingForPlayerInput) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 420);
            });
          }
        }
      } else if (aiTurnStages) {
        dispatch({ type: 'serverSync', game: aiTurnStages.drawStage });
        displayedGame = aiTurnStages.drawStage;
        await new Promise((resolve) => {
          window.setTimeout(resolve, getDrawSequenceDuration(1) + 180);
        });
        const animatedControlTransfer = await animateControlTransfers(
          aiTurnStages.drawStage,
          aiTurnStages.boardStage
        );
        if (!animatedControlTransfer) {
          dispatch({ type: 'serverSync', game: aiTurnStages.boardStage });
          displayedGame = aiTurnStages.boardStage;
        }
        await new Promise((resolve) => {
          window.setTimeout(
            resolve,
            (aiTurnStages.hasSummon ? DUEL_SUMMON_DURATION_MS : 480) + 200
          );
        });
      }
      let updatedGame = mapDuelMatch(
        result.match,
        aiTurnStages?.actionStages?.length
          ? aiStagePreviousGame
          : aiTurnStages?.boardStage || spellTrapActivationStage || displayedGame,
        { forceRedrawSides }
      );
      if (hasHandledAiActionStages) {
        updatedGame = stripHandledRebornMotionsSince(updatedGame, actionRebornSeqFloor);
      }
      const exodiaBaselineGame = aiTurnStages?.actionStages?.length
        ? aiStagePreviousGame
        : game;
      setExodiaBaseline(exodiaBaselineGame);
      const maskExodiaOutcomeForVideo = (targetGame, _baselineGame) => {
        const baselineGame = exodiaBaselineGame;
        if (!targetGame?.exodiaWinner || !baselineGame?.lp || !baselineGame?.field) {
          return targetGame;
        }
        const loserSide = targetGame.exodiaWinner === 'me' ? 'opp' : 'me';
        return {
          ...targetGame,
          lp: {
            ...targetGame.lp,
            [loserSide]: baselineGame.lp[loserSide]
          },
          field: {
            ...targetGame.field,
            [loserSide]: baselineGame.field[loserSide]
          },
          grave:
            targetGame.grave && baselineGame.grave
              ? {
                  ...targetGame.grave,
                  [loserSide]: baselineGame.grave[loserSide]
                }
              : targetGame.grave
        };
      };
      if (updatedGame?.exodiaWinner) {
        exodiaFinalGameRef.current = updatedGame;
      } else {
        exodiaFinalGameRef.current = null;
      }
      if (!hasHandledAiActionStages) {
        const activatedSourceIds = new Set(
        [
          action.source_instance_id,
          game?.pendingDecision?.source_instance_id,
          ...(game?.chain?.links || []).map((link) => link?.source_instance_id),
          ...(result.match?.chain?.links || []).map((link) => link?.source_instance_id),
          ...Array.from(revealedChainLinks, (linkKey) => linkKey.split(':')[0])
        ].filter((id) => typeof id === 'string' && id)
      );
      const preFlipRingStage = stageRingOfDefensePreTriggerResolution(
        displayedGame,
        updatedGame,
        lastHandledRingOfDefenseSeqRef.current
      );
      displayedGame = await animateTrapFlipsBetweenGames(
        displayedGame,
        preFlipRingStage || updatedGame,
        {
          activatedSourceIds,
          allowGraveTrapFlip: action.type === 'attack'
        }
      );
      const unseenDiceRoll = (
        updatedGame?.lastDiceRoll?.seq
        && updatedGame.lastDiceRoll.seq > lastHandledDiceSeqRef.current
      )
        ? updatedGame.lastDiceRoll
        : null;
      const diceChainIndex = unseenDiceRoll?.sourceInstanceId
        ? lastOpenChainLinks.findIndex(
            (link) => link?.source_instance_id === unseenDiceRoll.sourceInstanceId
          )
        : -1;
      const higherChainLinkMayDestroy = Boolean(
        unseenDiceRoll
        && diceChainIndex >= 0
        && diceChainIndex < lastOpenChainLinks.length - 1
        && unseenDiceRoll.card_id === 's-dicephoon'
        && updatedGame?.pendingDecision?.source_instance_id === unseenDiceRoll.sourceInstanceId
        && ['me', 'opp'].some((side) =>
          ['mon', 'st', 'fieldZone'].some((kind) =>
            (displayedGame?.field?.[side]?.[kind] || []).some((card) =>
              card?.instance_id
              && !['me', 'opp'].some((checkSide) =>
                (updatedGame?.field?.[checkSide]?.[kind] || []).some(
                  (nextCard) => nextCard?.instance_id === card.instance_id
                )
              )
            )
          )
        )
      );
      if (!higherChainLinkMayDestroy) {
        displayedGame = await playDiceRollAndStatCount(updatedGame, displayedGame);
      }
      const scarecrowSeqBeforeAction = lastHandledScarecrowSeqRef.current;
      displayedGame = await playPendingScarecrowEvents(displayedGame, updatedGame);
      const scarecrowNegatedInAction =
        lastHandledScarecrowSeqRef.current > scarecrowSeqBeforeAction;
      if (
        action.type === 'complete_card_selection'
        && game?.pendingDecision?.effect_card_id === 'm-night-assailant'
        && Array.isArray(action.instance_ids)
      ) {
        const reduceMotion = window.matchMedia
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        for (const targetId of action.instance_ids) {
          const prevOppIndex = (displayedGame?.field?.opp?.mon || []).findIndex(
            (card) => card?.instance_id === targetId && card.faceDown
          );
          if (prevOppIndex < 0) continue;
          const prevOppCard = displayedGame.field.opp.mon[prevOppIndex];
          const revealedTarget = [
            ...(updatedGame?.grave?.opp || []),
            ...(updatedGame?.banished?.opp || []),
            ...(updatedGame?.grave?.me || []),
            ...(updatedGame?.banished?.me || [])
          ].find((card) => card?.instance_id === targetId);
          if (!revealedTarget) continue;
          const resolvedImage = revealedTarget.image || getDuelCardArtwork(revealedTarget).fallback;
          const flipCard = {
            ...revealedTarget,
            image: resolvedImage,
            position: prevOppCard?.position || 'defense',
            faceDown: false,
            _motion: undefined
          };
          if (resolvedImage && typeof Image === 'function') {
            const preload = new Image();
            preload.src = resolvedImage.startsWith('assets/')
              ? `/${resolvedImage}`
              : resolvedImage;
          }
          const commitFlippedMonster = () => {
            const nextOppMon = displayedGame.field.opp.mon.slice();
            nextOppMon[prevOppIndex] = flipCard;
            const flippedGame = {
              ...displayedGame,
              busy: true,
              pendingDecision: null,
              pendingEffect: null,
              effectMode: null,
              field: {
                ...displayedGame.field,
                opp: {
                  ...displayedGame.field.opp,
                  mon: nextOppMon
                }
              }
            };
            dispatch({ type: 'serverSync', game: flippedGame });
            displayedGame = flippedGame;
          };
          const zoneWrapper = boardRef.current?.querySelector(
            `[data-zone="opp-mon-${prevOppIndex}"]`
          );
          const faceDownEl = zoneWrapper?.querySelector('.card');
          if (!reduceMotion && faceDownEl?.animate) {
            try {
              const halfFlipIn = faceDownEl.animate([
                { transform: 'perspective(700px) rotateX(0deg) scale(1)' },
                { transform: 'perspective(700px) rotateX(90deg) scale(1.06)' }
              ], {
                duration: 160,
                easing: 'ease-in',
                fill: 'forwards'
              });
              await halfFlipIn.finished;
            } catch (error) {
              console.error('Không thể phát pha úp lật quái thú của Kẻ Tấn Công Bóng Đêm:', error);
            }
          }
          commitFlippedMonster();
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          const faceUpEl = boardRef.current
            ?.querySelector(`[data-zone="opp-mon-${prevOppIndex}"]`)
            ?.querySelector('.duel-field-monster-motion, .duel-field-monster');
          if (!reduceMotion && faceUpEl?.animate) {
            try {
              const halfFlipOut = faceUpEl.animate([
                { transform: 'perspective(700px) rotateX(-90deg) scale(1.06)' },
                { transform: 'perspective(700px) rotateX(0deg) scale(1)' }
              ], {
                duration: 190,
                easing: 'ease-out',
                fill: 'forwards'
              });
              await halfFlipOut.finished;
            } catch (error) {
              console.error('Không thể phát pha ngửa quái thú của Kẻ Tấn Công Bóng Đêm:', error);
            }
          }
          if (!reduceMotion) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 320);
            });
          }
        }
      }
      const cyberJarPlan = buildCyberJarPresentationStages(
        displayedGame,
        updatedGame,
        lastHandledCyberJarSeqRef.current
      );
      const mobiusPreStage = stageMobiusPreTriggerResolution(
        displayedGame,
        updatedGame,
        lastHandledMobiusSeqRef.current
      );
      const blackLusterPreStage = stageBlackLusterPreTriggerResolution(
        displayedGame,
        mobiusPreStage || updatedGame,
        lastHandledBlackLusterSeqRef.current
      );
      const chaosEmperorPreStage = stageChaosEmperorPreTriggerResolution(
        displayedGame,
        blackLusterPreStage || mobiusPreStage || updatedGame,
        lastHandledChaosEmperorSeqRef.current
      );
      const ringPreStage = stageRingOfDefensePreTriggerResolution(
        displayedGame,
        chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || updatedGame,
        lastHandledRingOfDefenseSeqRef.current
      );
      const preTriggerStage = ringPreStage || chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage;
      const sliferPreStage = stageSliferPreTriggerResolution(
        displayedGame,
        preTriggerStage || updatedGame,
        lastHandledSliferSeqRef.current
      );
      const heldNewEffectsStage = stagePreNewEffects(
        sliferPreStage || preTriggerStage || updatedGame,
        displayedGame
      );
      const preCatapultSource = cyberJarPlan?.preDrawGame || heldNewEffectsStage || updatedGame;
      const catapultPreStage = stagePreCatapultImpact(
        preCatapultSource,
        displayedGame,
        lastHandledCatapultSeqRef.current
      );
      const effectiveUpdatedGame = catapultPreStage || preCatapultSource;
      const destructionBaseline = displayedGame;
      const genericDestroyedKinds = ['mon', 'st', 'fieldZone'];
      const targetInstanceIds = new Set(
        (action.target_instance_ids || []).filter((id) => typeof id === 'string' && id)
      );
      const unseenRebornSourceIds = new Set(
        (updatedGame?.lastRebornEvents || [])
          .filter((entry) => entry?.seq > lastHandledRebornSeqRef.current)
          .map((entry) => entry?.sourceInstanceId)
          .filter((id) => typeof id === 'string' && id)
      );
      const triggerFirstDestroyedZones = [];
      const effectDestroyedZones = [];
      const sourceSpellTrapDestroyedZones = [];
      const topChainSourceId = lastOpenChainLinks.length
        ? lastOpenChainLinks[lastOpenChainLinks.length - 1]?.source_instance_id || null
        : null;
      const lowerChainSourceIds = new Set(
        lastOpenChainLinks
          .slice(0, -1)
          .map((link) => link?.source_instance_id)
          .filter(Boolean)
      );
      const graveOrBanishedById = new Map(
        [
          ...(effectiveUpdatedGame.grave?.me || []),
          ...(effectiveUpdatedGame.grave?.opp || []),
          ...(effectiveUpdatedGame.banished?.me || []),
          ...(effectiveUpdatedGame.banished?.opp || [])
        ]
          .filter((card) => card?.instance_id)
          .map((card) => [card.instance_id, card])
      );
      const elmaReturningIds = new Set(
        getElmaReturningCards(destructionBaseline, effectiveUpdatedGame).map(
          (entry) => entry.instanceId
        )
      );
      for (const kind of genericDestroyedKinds) {
        for (const side of ['opp', 'me']) {
          destructionBaseline.field[side][kind].forEach((previousCard, index) => {
            if (!previousCard?.instance_id) return;
            const remainsOnField = ['me', 'opp'].some((checkSide) =>
              (effectiveUpdatedGame.field[checkSide][kind] || []).some(
                (card) => card?.instance_id === previousCard.instance_id
              )
            );
            const isElmaReturning = elmaReturningIds.has(previousCard.instance_id);
            const reachedGraveOrBanished = graveOrBanishedById.has(previousCard.instance_id);
            const isRemovedToken = kind === 'mon' && isTokenCard(previousCard);
            if (
              remainsOnField
              || (!reachedGraveOrBanished && !isElmaReturning && !isRemovedToken)
            ) return;
            const zone = kind === 'fieldZone'
              ? boardRef.current?.querySelector(`[data-field-zone="${side}"]`)
              : boardRef.current?.querySelector(
                `[data-zone="${side}-${kind}-${index}"]`
              );
            if (!zone) return;
            if (isElmaReturning) {
              sourceSpellTrapDestroyedZones.push(zone);
              return;
            }
            const resolvedDestroyedCard = graveOrBanishedById.get(previousCard.instance_id);
            const wasPlacedFromHand = (game?.hand?.[side] || []).some(
              (card) => card?.instance_id === previousCard.instance_id
            );
            const wasFlippedFromFaceDown = kind === 'st'
              && !previousCard.faceDown
              && Boolean(game?.field?.[side]?.st?.[index]?.faceDown);
            const isLowerNegatedChainSource = kind === 'st'
              && lowerChainSourceIds.has(previousCard.instance_id);
            const isTopChainSource = kind === 'st'
              && previousCard.instance_id === topChainSourceId;
            const isActivatedSourceSpellTrap = kind === 'st'
              && !isLowerNegatedChainSource
              && !targetInstanceIds.has(previousCard.instance_id)
              && (
                isTopChainSource
                || activatedSourceIds.has(previousCard.instance_id)
                || wasPlacedFromHand
                || wasFlippedFromFaceDown
              );
            const isTriggerFirstMonster = kind === 'mon'
              && (
                previousCard.id === 'm-cyber-jar'
                || resolvedDestroyedCard?.id === 'm-cyber-jar'
              );
            if (isTriggerFirstMonster) {
              triggerFirstDestroyedZones.push(zone);
            } else if (isActivatedSourceSpellTrap) {
              if (!unseenRebornSourceIds.has(previousCard.instance_id)) {
                sourceSpellTrapDestroyedZones.push(zone);
              }
            } else {
              effectDestroyedZones.push(zone);
            }
          });
        }
      }
      if (action.type === 'activate_effect' && typeof action.source_instance_id === 'string') {
        const activatedFromHand = destructionBaseline.hand.me.find(
          (card) => card?.instance_id === action.source_instance_id
        );
        if (
          activatedFromHand
          && !reloadSourceInstanceId
          && !unseenRebornSourceIds.has(action.source_instance_id)
          && (
            effectiveUpdatedGame.grave.me.some(
              (card) => card?.instance_id === action.source_instance_id
            )
            || effectiveUpdatedGame.banished.me.some(
              (card) => card?.instance_id === action.source_instance_id
            )
          )
        ) {
          const activationIndex = (
            Number.isInteger(action.zone_index)
            && !destructionBaseline.field.me.st[action.zone_index]
          )
            ? action.zone_index
            : destructionBaseline.field.me.st.findIndex((card) => !card);
          if (activationIndex >= 0) {
            const zone = boardRef.current?.querySelector(
              `[data-zone="me-st-${activationIndex}"]`
            );
            if (zone) sourceSpellTrapDestroyedZones.push(zone);
          }
        }
      }
      const playerTurnRevivedJams = getRevivedJamCards(
        destructionBaseline,
        updatedGame
      );
      playerTurnRevivedJams.forEach(({ side, prevIndex }) => {
        const zone = boardRef.current?.querySelector(
          `[data-zone="${side}-mon-${prevIndex}"]`
        );
        if (zone) effectDestroyedZones.push(zone);
      });
      const genericDestroyedZones = [
        ...triggerFirstDestroyedZones,
        ...effectDestroyedZones,
        ...sourceSpellTrapDestroyedZones
      ];
      const lightningStormDestroyedZones = getLightningStormDestroyedZones(
        destructionBaseline,
        updatedGame,
        action
      ).map(({ side, kind, index }) =>
        boardRef.current?.querySelector(`[data-zone="${side}-${kind}-${index}"]`)
      ).filter(Boolean);
      const destructionZones = updatedGame.exodiaWinner
        ? []
        : genericDestroyedZones.length
          ? genericDestroyedZones
          : lightningStormDestroyedZones;
      const playPendingDestruction = async () => {
        const remainingZones = preBattleDestroyedZones.length
          ? destructionZones.filter((zone) => !preBattleDestroyedZones.includes(zone))
          : destructionZones;
        if (!remainingZones.length) return;
        await new Promise((resolve) => {
          window.requestAnimationFrame(resolve);
        });
        try {
          await playDuelDestructionMotion({
            destroyedZones: remainingZones,
            board: boardRef.current,
            onTargetStart: markBurstingTarget
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng phá hủy bài:', error);
        } finally {
          hideDestroyedZones(remainingZones);
        }
      };
      const hasDestroyedMonster = (
        triggerFirstDestroyedZones.length > 0
        || effectDestroyedZones.length > 0
      );
      const summonStage = hasDestroyedMonster
        ? stageMonsterSummonResolution(destructionBaseline, effectiveUpdatedGame, {
          includeFaceDown: true
        })
        : null;
      let resolvedDisplayStage = destructionZones.length
        ? stageFieldDestructionResolution(
          destructionBaseline,
          summonStage || effectiveUpdatedGame
        ) || (playerTurnRevivedJams.length ? {
          ...effectiveUpdatedGame,
          busy: true,
          field: {
            ...effectiveUpdatedGame.field,
            me: { ...effectiveUpdatedGame.field.me, mon: effectiveUpdatedGame.field.me.mon.slice() },
            opp: { ...effectiveUpdatedGame.field.opp, mon: effectiveUpdatedGame.field.opp.mon.slice() }
          }
        } : null)
        : null;
      if (resolvedDisplayStage && playerTurnRevivedJams.length) {
        playerTurnRevivedJams.forEach(({ side, prevIndex, nextIndex }) => {
          const prevCard = destructionBaseline.field[side]?.mon?.[prevIndex] || null;
          if (nextIndex !== prevIndex) {
            resolvedDisplayStage.field[side].mon[nextIndex] = null;
          }
          resolvedDisplayStage.field[side].mon[prevIndex] = prevCard;
        });
      }
      const sevenToolsResolution = detectSevenToolsResolution(
        displayedGame,
        updatedGame,
        lastOpenChainLinks,
        action.type === 'activate_effect' ? action.source_instance_id : null
      );
      let sevenToolsPlayedPreBattle = false;
      let preBattleDestroyedZones = [];
      let battleShieldPlayedPreBattle = false;
      const handledAiAttackResult = Boolean(
        aiTurnStages?.actionStages?.some((stage) => stage.type === 'attack_result')
      );
      const resolvedChainBattle = Boolean(
        !handledAiAttackResult
        && game?.pendingBattle?.attackerInstanceId
        && updatedGame.chain?.status === 'closed'
        && !updatedGame.pendingBattle?.awaitingResolution
      );
      if (
        action.type === 'attack'
        || action.type === 'resolve_battle'
        || resolvedChainBattle
        || getMagicCylinderRedirect(game, updatedGame, action)
      ) {
        const COUNTER_NEGATE_PRE_BATTLE_IDS = new Set([
          't-trap-jammer',
          't-dark-bribe',
          't-seven-tools-of-the-bandit',
          't-solemn-judgment'
        ]);
        const resolvedAttackCounterChain = Boolean(
          !handledAiAttackResult
          && action.type === 'attack'
          && updatedGame.chain?.status === 'closed'
          && !updatedGame.pendingBattle?.awaitingResolution
        );
        const activatedFieldCard = (
          action.type === 'activate_effect'
          && typeof action.source_instance_id === 'string'
        )
          ? [
              ...(game?.field?.me?.st || []),
              ...(displayedGame?.field?.me?.st || [])
            ].find((card) => card?.instance_id === action.source_instance_id)
          : null;
        const hasCounterNegateTrapPreBattle = Boolean(sevenToolsResolution) || (
          (resolvedChainBattle || resolvedAttackCounterChain)
          && (
            lastOpenChainLinks.some((link) => COUNTER_NEGATE_PRE_BATTLE_IDS.has(link?.card_id))
            || COUNTER_NEGATE_PRE_BATTLE_IDS.has(activatedFieldCard?.id)
          )
        );
        if (hasCounterNegateTrapPreBattle) {
          if (sevenToolsResolution) {
            await playSevenToolsActivationSequence(sevenToolsResolution, updatedGame);
            sevenToolsPlayedPreBattle = true;
          }
          const preBattleMagicCylinder = getMagicCylinderRedirect(game, updatedGame, action);
          const stDestructionTargets = destructionZones
            .map((zone) => {
              const match = /^((?:me|opp))-st-(\d+)$/.exec(
                zone?.getAttribute?.('data-zone') || ''
              );
              if (!match) return null;
              const side = match[1];
              const index = Number(match[2]);
              const zoneCard = destructionBaseline?.field?.[side]?.st?.[index];
              if (
                !zoneCard
                || EQUIP_SPELL_CARD_IDS.has(zoneCard?.id)
                || elmaReturningIds.has(zoneCard?.instance_id)
                || (
                  zoneCard?.id === 's-divine-shield'
                  && Boolean(updatedGame?.battleDestructionProtection?.[side])
                )
                || (
                  preBattleMagicCylinder
                  && (
                    zoneCard?.instance_id === preBattleMagicCylinder.trapInstanceId
                    || zoneCard?.id === 't-magic-cylinder'
                  )
                )
              ) {
                return null;
              }
              return { zone, side, index, zoneCard };
            })
            .filter(Boolean);
          if (stDestructionTargets.length) {
            const hasFaceDownStTrap = stDestructionTargets.some(
              ({ side, index }) => Boolean(displayedGame?.field?.[side]?.st?.[index]?.faceDown)
            );
            if (hasFaceDownStTrap) {
              const revealedField = {
                ...displayedGame.field,
                me: {
                  ...displayedGame.field.me,
                  st: (displayedGame.field.me?.st || []).slice()
                },
                opp: {
                  ...displayedGame.field.opp,
                  st: (displayedGame.field.opp?.st || []).slice()
                }
              };
              stDestructionTargets.forEach(({ side, index }) => {
                const currentCard = revealedField[side]?.st?.[index];
                if (!currentCard?.faceDown) return;
                const resolvedCard = currentCard.instance_id
                  ? graveOrBanishedById.get(currentCard.instance_id)
                  : null;
                revealedField[side].st[index] = {
                  ...currentCard,
                  ...(resolvedCard || {}),
                  faceDown: false,
                  _motion: undefined
                };
              });
              const revealedStGame = maskExodiaOutcomeForVideo(
                {
                  ...displayedGame,
                  busy: true,
                  field: revealedField
                },
                game
              );
              dispatch({ type: 'serverSync', game: revealedStGame });
              displayedGame = revealedStGame;
              await new Promise((resolve) => {
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(resolve);
                });
              });
              if (!reduceMotion) {
                await new Promise((resolve) => {
                  window.setTimeout(resolve, 280);
                });
              }
            }
            const activeStDestructionZones = stDestructionTargets
              .map(({ side, index, zone }) => (
                boardRef.current?.querySelector(`[data-zone="${side}-st-${index}"]`) || zone
              ))
              .filter(Boolean);
            const stDestroyedIds = stDestructionTargets
              .map(({ zoneCard, zone }) => zoneCard?.instance_id || zone?.dataset?.cardInstanceId)
              .filter(Boolean);
            if (stDestroyedIds.length) {
              setBurstingDestructionIds(stDestroyedIds);
            }
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDestructionMotion({
                destroyedZones: activeStDestructionZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy Bẫy đối thủ:', error);
            } finally {
              hideDestroyedZones(activeStDestructionZones);
            }
            preBattleDestroyedZones = stDestructionTargets.map(({ zone }) => zone);
            const stDestroyedIdSet = new Set(stDestroyedIds);
            const afterTrapDestroyGame = maskExodiaOutcomeForVideo(
              {
                ...displayedGame,
                busy: true,
                field: {
                  ...displayedGame.field,
                  me: {
                    ...displayedGame.field.me,
                    st: displayedGame.field.me.st.map((card) =>
                      card && stDestroyedIdSet.has(card.instance_id) ? null : card
                    )
                  },
                  opp: {
                    ...displayedGame.field.opp,
                    st: displayedGame.field.opp.st.map((card) =>
                      card && stDestroyedIdSet.has(card.instance_id) ? null : card
                    )
                  }
                }
              },
              game
            );
            if (resolvedDisplayStage?.field) {
              resolvedDisplayStage = {
                ...resolvedDisplayStage,
                field: {
                  ...resolvedDisplayStage.field,
                  me: {
                    ...resolvedDisplayStage.field.me,
                    st: (resolvedDisplayStage.field.me?.st || []).map((card) =>
                      card && stDestroyedIdSet.has(card.instance_id) ? null : card
                    )
                  },
                  opp: {
                    ...resolvedDisplayStage.field.opp,
                    st: (resolvedDisplayStage.field.opp?.st || []).map((card) =>
                      card && stDestroyedIdSet.has(card.instance_id) ? null : card
                    )
                  }
                }
              };
            }
            dispatch({ type: 'serverSync', game: afterTrapDestroyGame });
            displayedGame = afterTrapDestroyGame;
            setBurstingDestructionIds([]);
          }
        }
        await playNewBattleShieldFormationIfNeeded(game, updatedGame);
        battleShieldPlayedPreBattle = true;
        const shieldDestroyResult = await destroyResolvedDivineShields(displayedGame, updatedGame);
        if (shieldDestroyResult.destroyedZones.length) {
          preBattleDestroyedZones.push(...shieldDestroyResult.destroyedZones);
        }
        if (shieldDestroyResult.destroyedIds.length && resolvedDisplayStage?.field) {
          const shieldIdSet = new Set(shieldDestroyResult.destroyedIds);
          resolvedDisplayStage = {
            ...resolvedDisplayStage,
            field: {
              ...resolvedDisplayStage.field,
              me: {
                ...resolvedDisplayStage.field.me,
                st: (resolvedDisplayStage.field.me?.st || []).map((card) =>
                  card && shieldIdSet.has(card.instance_id) ? null : card
                )
              },
              opp: {
                ...resolvedDisplayStage.field.opp,
                st: (resolvedDisplayStage.field.opp?.st || []).map((card) =>
                  card && shieldIdSet.has(card.instance_id) ? null : card
                )
              }
            }
          };
        }
        const battleMotionAction = (
          resolvedChainBattle
          && !['attack', 'resolve_battle'].includes(action.type)
        )
          ? { type: 'resolve_battle' }
          : action;
        const battleAttackerId = battleMotionAction.type === 'attack'
          ? battleMotionAction.attacker_instance_id
          : game?.pendingBattle?.attackerInstanceId;
        const resolvedAttackerSide = battleAttackerId
          && game?.field?.opp?.mon?.some((card) => card?.instance_id === battleAttackerId)
          ? 'opp'
          : 'me';
        if ((action.type === 'attack' || resolvedChainBattle) && battleAttackerId) {
          await playTransientNegateAttackChain({
            previousGame: game,
            nextGame: updatedGame,
            attackerSide: resolvedAttackerSide,
            attackerInstanceId: battleAttackerId
          });
        }
        const playerBattleImpact = createBattleImpactHandlers(updatedGame);
        try {
          if (!scarecrowNegatedInAction) {
            await playBattleMotionForAction(
              battleMotionAction,
              game,
              updatedGame,
              resolvedAttackerSide,
              false,
              false,
              playerBattleImpact.onImpact
            );
            await playerBattleImpact.awaitPendingRing();
          }
          if (action.type === 'resolve_battle' && game.pendingBattle?.defenderInstanceId) {
            const flipDefenderIndex = (game.field?.opp?.mon || []).findIndex(
              (card) => card?.instance_id === game.pendingBattle.defenderInstanceId
            );
            const flipDefender = flipDefenderIndex >= 0
              ? game.field.opp.mon[flipDefenderIndex]
              : null;
            const flipDefenderZone = flipDefenderIndex >= 0
              ? boardRef.current?.querySelector(`[data-zone="opp-mon-${flipDefenderIndex}"]`)
              : null;
            if (
              flipDefender
              && !flipDefender.faceDown
              && game.pendingBattle.revealedFaceDown
              && FLIP_ACTIVATION_MONSTER_IDS.has(flipDefender.id)
              && flipDefenderZone
            ) {
              await playDuelEffectActivationGlow(flipDefenderZone, 620);
            }
          }
        } catch (error) {
          console.error('Không thể phát hiệu ứng chiến đấu:', error);
        }
      }
      if (
        !handledCompleteDiscardFlight
        && handDiscardMotion
        && action.instance_ids.some((instanceId) =>
          updatedGame.grave.me.some((card) => card?.instance_id === instanceId)
        )
      ) {
        const delayTrickySummon = trickySummonInstanceId
          && updatedGame.field.me.mon.some(
            (card) => card?.instance_id === trickySummonInstanceId
          );
        const discardedInstanceIds = new Set(action.instance_ids);
        const discardBaseGame = resolvedDisplayStage || updatedGame;
        const discardStage = {
          ...discardBaseGame,
          busy: true,
          ...(delayTrickySummon && !resolvedDisplayStage ? {
            field: {
              ...discardBaseGame.field,
              me: {
                ...discardBaseGame.field.me,
                mon: discardBaseGame.field.me.mon.map((card) =>
                  card?.instance_id === trickySummonInstanceId ? null : card
                )
              }
            }
          } : {}),
          grave: {
            ...discardBaseGame.grave,
            me: discardBaseGame.grave.me.filter(
              (card) => !discardedInstanceIds.has(card?.instance_id)
            )
          }
        };
        const discardAnimation = handDiscardMotion();
        dispatch({ type: 'serverSync', game: discardStage });
        displayedGame = discardStage;
        try {
          await discardAnimation;
        } catch (error) {
          console.error('Không thể phát hiệu ứng bỏ bài từ tay vào Mộ:', error);
        }
      }
      const reloadStages = stageReloadResolution(
        spellTrapActivationStage,
        updatedGame,
        activatedHandCard?.id
      );
      if (reloadStages) {
        const returnSources = spellTrapActivationStage.hand.me
          .map((_, index) => wrapRef.current?.querySelector(
            `[data-js="hand-me"] [data-hand="${index}"]`
          ))
          .filter(Boolean);
        const returnAnimation = createDuelHandReturnMotion(returnSources, 'me');
        try {
          await returnAnimation();
        } catch (error) {
          console.error('Không thể phát hiệu ứng đưa bài trên tay về Bộ bài:', error);
        }

        dispatch({ type: 'serverSync', game: reloadStages.shuffleStage });
        displayedGame = reloadStages.shuffleStage;
        await new Promise((resolve) => {
          window.requestAnimationFrame(resolve);
        });
        try {
          await playDuelDeckShuffleMotion('me');
        } catch (error) {
          console.error('Không thể phát hiệu ứng xáo trộn Bộ bài:', error);
        }

        dispatch({ type: 'serverSync', game: reloadStages.drawStage });
        displayedGame = reloadStages.drawStage;
        await new Promise((resolve) => {
          window.setTimeout(
            resolve,
            getDrawSequenceDuration(reloadStages.drawnCount) + 80
          );
        });
      }
      const potOfGreedStage = (
        stagePotOfGreedResolution(game, updatedGame)
        || stagePotOfGreedResolution(destructionBaseline, updatedGame)
      );
      const morphingJarResolved = !potOfGreedStage && didResolveMorphingJar(
        destructionBaseline,
        updatedGame
      );
      const handResetResolved = cardDestructionResolved || morphingJarResolved;
      if (potOfGreedStage) {
        const potDisplayStage = stagePreNewEffects(
          maskExodiaOutcomeForVideo(
            stageFieldDestructionResolution(destructionBaseline, potOfGreedStage) ||
              potOfGreedStage,
            game
          ),
          displayedGame
        );
        const potDrawnCount = Math.max(
          2,
          (potDisplayStage.hand?.me?.length || 0) - (displayedGame?.hand?.me?.length || 0),
          (potDisplayStage.hand?.opp?.length || 0) - (displayedGame?.hand?.opp?.length || 0)
        );
        dispatch({ type: 'serverSync', game: potDisplayStage });
        displayedGame = potDisplayStage;
        await new Promise((resolve) => {
          window.setTimeout(resolve, getDrawSequenceDuration(potDrawnCount) + 80);
        });
        await playPendingDestruction();
        const maskedPotFinal = stagePreNewEffects(
          maskExodiaOutcomeForVideo({ ...updatedGame, busy: true }, game),
          displayedGame
        );
        const potHasStatDiff = hasMonsterStatDiff(displayedGame, maskedPotFinal);
        dispatch({
          type: 'serverSync',
          game: maskedPotFinal
        });
        displayedGame = maskedPotFinal;
        setBurstingDestructionIds([]);
        setDestroyedFieldIds([]);
        if (potHasStatDiff) {
          await new Promise((resolve) => window.setTimeout(resolve, 740));
        }
      } else if (handResetResolved) {
        if (morphingJarResolved && destructionZones.length) {
          await playPendingDestruction();
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
        }
        const playerDiscardSources = Array.from(
          wrapRef.current?.querySelectorAll('[data-js="hand-me"] .card') || []
        );
        const opponentDiscardSources = Array.from(
          wrapRef.current?.querySelectorAll(
            '[data-js="hand-opp"] .hand__opponent-list .card'
          ) || []
        );
        const discardAnimations = [
          ...(playerDiscardSources.length ? [createDuelHandDiscardMotion(playerDiscardSources, 'me')()] : []),
          ...(opponentDiscardSources.length ? [createDuelHandDiscardMotion(opponentDiscardSources, 'opp')()] : [])
        ];
        const discardBase = morphingJarResolved
          ? { ...updatedGame, busy: true }
          : updatedGame;
        const discardStage = stageCardDestructionResolution(discardBase);
        const discardDisplayStage = stagePreNewEffects(
          maskExodiaOutcomeForVideo(
            morphingJarResolved
              ? discardStage
              : (stageFieldDestructionResolution(destructionBaseline, discardStage) || discardStage),
            game
          ),
          displayedGame
        );
        dispatch({ type: 'serverSync', game: discardDisplayStage });
        displayedGame = discardDisplayStage;
        if (discardAnimations.length) {
          try {
            await Promise.all(discardAnimations);
          } catch (error) {
            console.error(
              'Không thể phát hiệu ứng bỏ bài trên tay:',
              error
            );
          }
        }
        const nextResolvedDisplayStage = morphingJarResolved
          ? null
          : stageFieldDestructionResolution(destructionBaseline, updatedGame);
        if (nextResolvedDisplayStage) {
          const maskedResolvedStage = stagePreNewEffects(
            maskExodiaOutcomeForVideo(nextResolvedDisplayStage, game),
            displayedGame
          );
          dispatch({ type: 'serverSync', game: maskedResolvedStage });
          displayedGame = maskedResolvedStage;
        } else {
          const maskedUpdatedGame = stagePreNewEffects(
            maskExodiaOutcomeForVideo({ ...updatedGame, busy: true }, game),
            displayedGame
          );
          dispatch({
            type: 'serverSync',
            game: maskedUpdatedGame
          });
          displayedGame = maskedUpdatedGame;
        }
        await new Promise((resolve) => {
          window.setTimeout(
            resolve,
            getDrawSequenceDuration(
              Math.max(updatedGame.hand.me.length, updatedGame.hand.opp.length)
            ) + 80
          );
        });
        if (!morphingJarResolved) {
          await playPendingDestruction();
        }
        const maskedFinalDiscardGame = stagePreNewEffects(
          maskExodiaOutcomeForVideo({ ...updatedGame, busy: true }, game),
          displayedGame
        );
        const discardHasStatDiff = hasMonsterStatDiff(displayedGame, maskedFinalDiscardGame);
        dispatch({
          type: 'serverSync',
          game: maskedFinalDiscardGame
        });
        displayedGame = maskedFinalDiscardGame;
        setBurstingDestructionIds([]);
        setDestroyedFieldIds([]);
        if (discardHasStatDiff) {
          await new Promise((resolve) => window.setTimeout(resolve, 740));
        }
      } else {
        if (destructionZones.length && !resolvedDisplayStage)
          await playPendingDestruction();
        const playerMillBaseline = aiTurnStages?.actionStages?.length
          ? aiStagePreviousGame
          : game;
        const holdPlayerMills = (candidate) => (
          !cyberJarPlan && !handResetResolved && candidate
            ? holdMilledCardsForStaging(playerMillBaseline, candidate).stagedGame
            : candidate
        );
        const baseNextVisible = holdPlayerMills(
          resolvedDisplayStage || effectiveUpdatedGame
        );
        const nextVisibleGame = maskExodiaOutcomeForVideo(
          sevenToolsResolution && !sevenToolsPlayedPreBattle
            ? {
                ...baseNextVisible,
                busy: true,
                lp: {
                  ...baseNextVisible.lp,
                  [sevenToolsResolution.side]: displayedGame.lp[sevenToolsResolution.side]
                }
              }
            : baseNextVisible,
          game
        );
        const preDestructionDisplayNextVisible = resolvedDisplayStage
          ? (holdPreDestructionMonsterStats(nextVisibleGame, destructionBaseline) || nextVisibleGame)
          : nextVisibleGame;
        await animateFieldToHandReturns(
          displayedGame,
          preDestructionDisplayNextVisible
        );
        const animatedControlTransfer = await animateControlTransfers(
          displayedGame,
          preDestructionDisplayNextVisible
        );
        let waitedOrichalcosSummon = false;
        let resolvedBranchStatChanged = hasMonsterStatDiff(
          displayedGame,
          preDestructionDisplayNextVisible
        );
        const hasUnseenKuribohGrant = (updatedGame?.lastKuribohLifeShieldEvents || []).some(
          (e) => e?.seq > lastHandledKuribohLifeShieldSeqRef.current
        );
        const unseenRebornEventsForPlayer = (updatedGame?.lastRebornEvents || []).filter(
          (e) => e?.seq > lastHandledRebornSeqRef.current
        );
        const hasUnseenPlayerReborn = unseenRebornEventsForPlayer.length > 0;
        const holdUnseenRebornForFx = (candidateGame) => (
          !hasUnseenPlayerReborn || sliferPreStage || cyberJarPlan
            ? candidateGame
            : holdUnseenRebornEntities(
              candidateGame,
              unseenRebornEventsForPlayer,
              destructionBaseline
            )
        );
        const waitForGracefulDraw = Boolean(
          ['discard', 'nibelung_draw_discard'].includes(nextVisibleGame?.pendingDecision?.type)
          && updatedGame.hand.me.length > destructionBaseline.hand.me.length
        );
        const gracefulDrawnCount = waitForGracefulDraw
          ? Math.max(0, updatedGame.hand.me.length - destructionBaseline.hand.me.length)
          : 0;
        const shouldWaitSummonBeforeNightAssailant = Boolean(
          !resolvedDisplayStage
          && !waitedOrichalcosSummon
          && !hasUnseenPlayerReborn
          && nextVisibleGame?.pendingDecision?.type === 'select_field_cards'
          && ['m-night-assailant', 'm-crass-clown'].includes(nextVisibleGame.pendingDecision.effect_card_id)
          && (
            hasNewlySummonedMonster(destructionBaseline, nextVisibleGame)
            || action.type === 'flip_summon'
          )
        );
        const deferPendingDecisionUntilAfterFx = Boolean(
          hasUnseenPlayerReborn
          || (waitForGracefulDraw && gracefulDrawnCount > 0)
          || shouldWaitSummonBeforeNightAssailant
          || higherChainLinkMayDestroy
        );
        const maskPendingDecisionWhileBusy = (candidateGame) => {
          const heldRebornGame = holdUnseenRebornForFx(candidateGame);
          return deferPendingDecisionUntilAfterFx && heldRebornGame
            ? {
                ...heldRebornGame,
                busy: true,
                pendingDecision: null,
                pendingEffect: null,
                effectMode: null
              }
            : heldRebornGame;
        };
        if (!animatedControlTransfer) {
          const orichalcosPendingIntro = Boolean(
            orichalcosGateRef.current.holdMount
            || orichalcosGateRef.current.waitPromise
          );
          const orichalcosPreBoost = (
            orichalcosPendingIntro
            || (!isOrichalcosActiveInGame(displayedGame) && isOrichalcosActiveInGame(preDestructionDisplayNextVisible))
          )
            ? holdOrichalcosMonstersStats(preDestructionDisplayNextVisible, game)
            : holdPreBuffNewMonsters(preDestructionDisplayNextVisible, displayedGame);
          if (orichalcosPreBoost && orichalcosPreBoost !== preDestructionDisplayNextVisible) {
            const maskedPreBoost = maskPendingDecisionWhileBusy(orichalcosPreBoost);
            dispatch({
              type: 'serverSync',
              game: maskedPreBoost
            });
            displayedGame = maskedPreBoost;
            waitedOrichalcosSummon = true;
            if (orichalcosGateRef.current.holdMount || orichalcosGateRef.current.waitPromise) {
              await releaseAndWaitOrichalcosIntro();
            } else {
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
              });
            }
          } else if (orichalcosGateRef.current.holdMount || orichalcosGateRef.current.waitPromise) {
            await releaseAndWaitOrichalcosIntro();
          }
          resolvedBranchStatChanged = hasMonsterStatDiff(
            displayedGame,
            preDestructionDisplayNextVisible
          );
          const hasUnseenNewFx = Boolean(
            hasUnseenPlayerReborn
            || hasUnseenKuribohGrant
            || (updatedGame?.lastSpellCounterEvents || []).some((e) => e?.seq > lastHandledSpellCounterSeqRef.current)
            || (updatedGame?.lastBlackLusterTriggers || []).some((e) => e?.seq > lastHandledBlackLusterSeqRef.current)
            || (updatedGame?.lastChaosEmperorTriggers || []).some((e) => e?.seq > lastHandledChaosEmperorSeqRef.current)
            || (updatedGame?.lastRingOfDefenseEvents || []).some((e) => e?.seq > lastHandledRingOfDefenseSeqRef.current)
            || (updatedGame?.lastLacoodaEvents || []).some((e) => e?.kind !== 'battle' && e?.seq > lastHandledLacoodaSeqRef.current)
            || (updatedGame?.lastNibelungDrawEvents || []).some((e) => e?.seq > lastHandledNibelungDrawSeqRef.current)
          );
          if (shouldWaitSummonBeforeNightAssailant && !waitedOrichalcosSummon && !sliferPreStage) {
            const summonOnlyGame = {
              ...preDestructionDisplayNextVisible,
              busy: true,
              pendingDecision: null,
              pendingEffect: null,
              effectMode: null
            };
            dispatch({
              type: 'serverSync',
              game: summonOnlyGame
            });
            displayedGame = summonOnlyGame;
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
            });
            dispatch({
              type: 'serverSync',
              game: preDestructionDisplayNextVisible
            });
            displayedGame = preDestructionDisplayNextVisible;
          } else {
            const hasFaceUpPlayerSummon = Boolean(
              !preTrapSummonStage
              && !resolvedDisplayStage
              && !waitedOrichalcosSummon
              && !hasHandledAiActionStages
              && !aiTurnStages
              && !sliferPreStage
              && !mobiusPreStage
              && !hasUnseenKuribohGrant
              && (result.match?.mode === 'pvp' || updatedGame?.chain?.status === 'open')
              && (
                action.type === 'summon'
                || action.type === 'flip_summon'
                || action.type?.startsWith('special_summon_')
              )
              && (
                hasNewlySummonedMonster(destructionBaseline, effectiveUpdatedGame)
                || action.type === 'flip_summon'
              )
            );
            const hasFaceDownPlayerSet = Boolean(
              !preTrapSummonStage
              && !resolvedDisplayStage
              && !waitedOrichalcosSummon
              && !hasHandledAiActionStages
              && !aiTurnStages
              && (result.match?.mode === 'pvp' || updatedGame?.chain?.status === 'open')
              && action.type === 'summon'
              && !hasFaceUpPlayerSummon
              && (effectiveUpdatedGame.field?.me?.mon || []).some((card, idxPos) => {
                const prevCard = destructionBaseline.field?.me?.mon?.[idxPos];
                return card && card.faceDown && prevCard?.instance_id !== card.instance_id;
              })
            );
            const waitPvpSummonDuration = hasFaceUpPlayerSummon
              ? DUEL_SUMMON_DURATION_MS + 140
              : hasFaceDownPlayerSet
                ? DUEL_PLACEMENT_DURATION_MS + 140
                : 0;
            const visibleStepGame = maskPendingDecisionWhileBusy(
              gracefulDrawnCount > 0 || sliferPreStage || mobiusPreStage || blackLusterPreStage || chaosEmperorPreStage || ringPreStage || catapultPreStage || hasUnseenNewFx || waitPvpSummonDuration > 0
                ? { ...preDestructionDisplayNextVisible, busy: true }
                : preDestructionDisplayNextVisible
            );
            dispatch({
              type: 'serverSync',
              game: visibleStepGame
            });
            displayedGame = visibleStepGame;
            if (waitPvpSummonDuration > 0) {
              await new Promise((resolve) => {
                window.setTimeout(resolve, waitPvpSummonDuration);
              });
              dispatch({
                type: 'serverSync',
                game: maskPendingDecisionWhileBusy(preDestructionDisplayNextVisible)
              });
            }
          }
          if (gracefulDrawnCount > 0 && !resolvedDisplayStage) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, getDrawSequenceDuration(gracefulDrawnCount) + 120);
            });
            const revealedGracefulGame = {
              ...preDestructionDisplayNextVisible,
              busy: true
            };
            dispatch({
              type: 'serverSync',
              game: revealedGracefulGame
            });
            displayedGame = revealedGracefulGame;
          }
        }
        if (!resolvedDisplayStage) {
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
          setTransientAttackLockChains([]);
          if (
            (sliferPreStage || mobiusPreStage || hasUnseenKuribohGrant)
            && !waitedOrichalcosSummon
            && (
              hasNewlySummonedMonster(destructionBaseline, effectiveUpdatedGame)
              || action.type === 'flip_summon'
            )
          ) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
            });
          } else if (resolvedBranchStatChanged) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, 740);
            });
          }
        }
        if (resolvedDisplayStage) {
          const drawnCount = cyberJarPlan
            ? 0
            : Math.max(
              0,
              updatedGame.hand.me.length - destructionBaseline.hand.me.length,
              updatedGame.hand.opp.length - destructionBaseline.hand.opp.length
            );
          const hasSummonedMonster = cyberJarPlan
            ? false
            : hasNewlySummonedMonster(
              destructionBaseline,
              preDestructionDisplayNextVisible
            );
          const hasStatChange = ['me', 'opp'].some((side) =>
            (preDestructionDisplayNextVisible.field?.[side]?.mon || []).some((nextMon) => {
              if (!nextMon?.instance_id || nextMon.faceDown) return false;
              const prevMon = (destructionBaseline.field?.[side]?.mon || []).find(
                (card) => card?.instance_id === nextMon.instance_id
              );
              if (!prevMon || prevMon.faceDown) return false;
              return prevMon.atk !== nextMon.atk || prevMon.def !== nextMon.def;
            })
          );
          const effectAnimationDuration = Math.max(
            getDrawSequenceDuration(drawnCount),
            hasSummonedMonster && !summonStage
              ? DUEL_SUMMON_DURATION_MS + 450
              : 0,
            hasStatChange ? 740 : 0
          );
          if (effectAnimationDuration) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, effectAnimationDuration + 80);
            });
          }
          if (sevenToolsResolution && !sevenToolsPlayedPreBattle) {
            await playSevenToolsActivationSequence(sevenToolsResolution, updatedGame);
          }
          if (!battleShieldPlayedPreBattle && !handledAiAttackResult) {
            await playNewBattleShieldFormationIfNeeded(game, updatedGame);
            battleShieldPlayedPreBattle = true;
          }
          await playPendingDestruction();
          setBurstingDestructionIds([]);
          setTransientAttackLockChains([]);
          if (!playerTurnRevivedJams.length) {
            const rawMaskedResolvedUpdated = maskExodiaOutcomeForVideo(
              { ...effectiveUpdatedGame, busy: true },
              game
            );
            const maskedResolvedUpdated = (hasUnseenPlayerReborn || higherChainLinkMayDestroy)
              ? {
                  ...rawMaskedResolvedUpdated,
                  pendingDecision: null,
                  pendingEffect: null,
                  effectMode: null
                }
              : rawMaskedResolvedUpdated;
            if (
              !cyberJarPlan
              && !cardDestructionResolved
              && getMillEventsBetweenStages(playerMillBaseline, updatedGame).length > 0
            ) {
              const postDestructionPreMill = holdPlayerMills(maskedResolvedUpdated);
              dispatch({ type: 'serverSync', game: postDestructionPreMill });
              displayedGame = postDestructionPreMill;
              setDestroyedFieldIds([]);
              await new Promise((resolve) => window.setTimeout(resolve, 260));
            }
            const resolvedWithMills = holdUnseenRebornForFx(holdPlayerMills(maskedResolvedUpdated));
            const preBuffResolved = summonStage
              ? holdPreBuffNewMonsters(resolvedWithMills, displayedGame)
              : null;
            const postDestructionStatHold = !summonStage
              ? holdPreDestructionMonsterStats(resolvedWithMills, displayedGame)
              : null;
            const syncedPostDestructionGame = preBuffResolved || postDestructionStatHold || resolvedWithMills;
            await playElmaGraveToHandReturn(destructionBaseline, syncedPostDestructionGame);
            dispatch({ type: 'serverSync', game: syncedPostDestructionGame });
            displayedGame = syncedPostDestructionGame;
            setDestroyedFieldIds([]);
            if (maskedResolvedUpdated?.pendingDecision?.type === 'select_graveyard_card') {
              await new Promise((resolve) => {
                window.requestAnimationFrame(() => {
                  window.requestAnimationFrame(resolve);
                });
              });
            }
            if (summonStage) {
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 80);
              });
              if (preBuffResolved) {
                dispatch({ type: 'serverSync', game: resolvedWithMills });
                displayedGame = resolvedWithMills;
                await new Promise((resolve) => {
                  window.setTimeout(resolve, 740);
                });
              }
            } else if (postDestructionStatHold) {
              dispatch({ type: 'serverSync', game: resolvedWithMills });
              displayedGame = resolvedWithMills;
              await new Promise((resolve) => {
                window.setTimeout(resolve, 740);
              });
            }
          }
        }
        let resolvedAfterCyberJarGame = updatedGame;
        if (cyberJarPlan) {
          resolvedAfterCyberJarGame =
            await playPendingCyberJarEvents(cyberJarPlan, updatedGame) || updatedGame;
        }
        if (sliferPreStage) {
          await playPendingSliferTriggers(resolvedAfterCyberJarGame, displayedGame);
          const afterSliferGame = maskExodiaOutcomeForVideo(
            { ...resolvedAfterCyberJarGame, busy: true },
            game
          );
          dispatch({ type: 'serverSync', game: afterSliferGame });
          displayedGame = afterSliferGame;
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
        }
        if (catapultPreStage) {
          resolvedAfterCyberJarGame = await playPendingCatapultFireballs(
            resolvedAfterCyberJarGame,
            displayedGame
          );
        }
      }
      const millBaseline = aiTurnStages?.actionStages?.length
        ? aiStagePreviousGame
        : game;
      let settledPlayerTurnGame = cyberJarPlan?.settledGame || updatedGame;
      await animateMillTransition(
        millBaseline,
        settledPlayerTurnGame,
        handResetResolved ? ['me', 'opp'] : [],
        displayedGame
      );
      if (
        higherChainLinkMayDestroy
        && updatedGame?.lastDiceRoll?.seq > lastHandledDiceSeqRef.current
      ) {
        const preDiceFieldSync = maskExodiaOutcomeForVideo(
          {
            ...settledPlayerTurnGame,
            busy: true,
            pendingDecision: null,
            pendingEffect: null,
            effectMode: null
          },
          game
        );
        dispatch({ type: 'serverSync', game: preDiceFieldSync });
        displayedGame = preDiceFieldSync;
        setBurstingDestructionIds([]);
        setDestroyedFieldIds([]);
        displayedGame = await playDiceRollAndStatCount(updatedGame, displayedGame);
        if (updatedGame?.pendingDecision) {
          const afterDiceGame = maskExodiaOutcomeForVideo(
            { ...updatedGame, busy: true },
            game
          );
          dispatch({ type: 'serverSync', game: afterDiceGame });
          displayedGame = afterDiceGame;
        }
      }
      const unseenRebornBeforePostFx = (settledPlayerTurnGame?.lastRebornEvents || []).filter(
        (entry) => entry?.seq > lastHandledRebornSeqRef.current
      );
      const hadUnseenRebornBeforePostFx = unseenRebornBeforePostFx.length > 0;
      displayedGame = await playPostResolutionNewEffects(
        settledPlayerTurnGame,
        displayedGame
      );
      settledPlayerTurnGame = stripHandledRebornMotionsSince(
        settledPlayerTurnGame,
        actionRebornSeqFloor
      );
      updatedGame = stripHandledRebornMotionsSince(
        updatedGame,
        actionRebornSeqFloor
      );
      if (hadUnseenRebornBeforePostFx) {
        const rebornSpellZones = unseenRebornBeforePostFx.flatMap((ev) => {
          const idx = (displayedGame?.field?.[ev.side]?.st || []).findIndex((card) => (
            ev.sourceInstanceId
              ? card?.instance_id === ev.sourceInstanceId
              : card?.id === 's-monster-reborn'
          ));
          if (idx < 0) return [];
          const spellCard = displayedGame.field[ev.side].st[idx];
          const stillOnSettledField = (settledPlayerTurnGame?.field?.[ev.side]?.st || []).some(
            (card) => card?.instance_id === spellCard?.instance_id
          );
          if (stillOnSettledField) return [];
          const zoneEl = boardRef.current?.querySelector(`[data-zone="${ev.side}-st-${idx}"]`);
          return zoneEl ? [zoneEl] : [];
        });
        if (rebornSpellZones.length) {
          await new Promise((resolve) => {
            window.requestAnimationFrame(resolve);
          });
          try {
            await playDuelDestructionMotion({
              destroyedZones: rebornSpellZones,
              board: boardRef.current
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng phá hủy Hồi Sinh Quái Thú:', error);
          } finally {
            hideDestroyedZones(rebornSpellZones);
          }
        }
        const postRebornCleanupGame = settledPlayerTurnGame?.pendingDecision
          ? {
              ...settledPlayerTurnGame,
              busy: true,
              pendingDecision: null,
              pendingEffect: null,
              effectMode: null
            }
          : { ...settledPlayerTurnGame, busy: true };
        dispatch({ type: 'serverSync', game: postRebornCleanupGame });
        displayedGame = postRebornCleanupGame;
        setDestroyedFieldIds([]);
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(resolve);
          });
        });
        if (settledPlayerTurnGame?.pendingDecision) {
          if (['m-night-assailant', 'm-crass-clown'].includes(settledPlayerTurnGame.pendingDecision.effect_card_id)) {
            const assailantIdx = (displayedGame?.field?.me?.mon || []).findIndex(
              (card) => card?.instance_id === settledPlayerTurnGame.pendingDecision.source_instance_id
            );
            const assailantZone = assailantIdx >= 0
              ? boardRef.current?.querySelector(`[data-zone="me-mon-${assailantIdx}"]`)
              : null;
            if (assailantZone) {
              try {
                await playDuelEffectActivationGlow(assailantZone, 520);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt hiệu ứng quái thú:', error);
              }
            }
          }
          const revealedAfterRebornGame = {
            ...settledPlayerTurnGame,
            busy: true
          };
          dispatch({ type: 'serverSync', game: revealedAfterRebornGame });
          displayedGame = revealedAfterRebornGame;
        }
      }
      if (mobiusPreStage) {
        displayedGame = await playPendingMobiusTriggers(
          settledPlayerTurnGame,
          displayedGame
        );
      }
      if (
        blackLusterPreStage
        || (settledPlayerTurnGame?.lastBlackLusterTriggers || []).some(
          (entry) => entry?.seq > lastHandledBlackLusterSeqRef.current
        )
      ) {
        displayedGame = await playPendingBlackLusterTriggers(
          settledPlayerTurnGame,
          displayedGame
        );
      }
      if (
        chaosEmperorPreStage
        || (settledPlayerTurnGame?.lastChaosEmperorTriggers || []).some(
          (entry) => entry?.seq > lastHandledChaosEmperorSeqRef.current
        )
      ) {
        displayedGame = await playPendingChaosEmperorTriggers(
          settledPlayerTurnGame,
          displayedGame
        );
      }
      if (
        (updatedGame?.lastRingOfDefenseEvents || []).some(
          (entry) => entry?.seq > lastHandledRingOfDefenseSeqRef.current
        )
      ) {
        displayedGame = await playPendingRingOfDefenseEvents(
          updatedGame,
          displayedGame
        );
      }
      if (!battleShieldPlayedPreBattle && !handledAiAttackResult) {
        await playNewBattleShieldFormationIfNeeded(game, updatedGame);
      }
      if (playerTurnRevivedJams.length) {
        const preRevivalField = {
          me: { ...updatedGame.field.me, mon: updatedGame.field.me.mon.slice() },
          opp: { ...updatedGame.field.opp, mon: updatedGame.field.opp.mon.slice() }
        };
        const revivalSummonField = {
          me: { ...updatedGame.field.me, mon: updatedGame.field.me.mon.slice() },
          opp: { ...updatedGame.field.opp, mon: updatedGame.field.opp.mon.slice() }
        };
        playerTurnRevivedJams.forEach(({ side, nextIndex, card }) => {
          preRevivalField[side].mon[nextIndex] = null;
          revivalSummonField[side].mon[nextIndex] = {
            ...card,
            _motion: `${card.instance_id}-revival-${Date.now()}-summon`
          };
        });
        dispatch({
          type: 'serverSync',
          game: { ...updatedGame, busy: true, field: preRevivalField }
        });
        setBurstingDestructionIds([]);
        setDestroyedFieldIds([]);
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(resolve);
          });
        });
        const revivedGame = { ...updatedGame, field: revivalSummonField };
        dispatch({ type: 'serverSync', game: revivedGame });
        displayedGame = revivedGame;
        await new Promise((resolve) => {
          window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 80);
        });
      }
      } else {
        const hasAutoFlippedSolemn = (displayedGame?.field?.me?.st || []).some(
          (prevCard, stIdx) => {
            const nextCard = updatedGame?.field?.me?.st?.[stIdx];
            return Boolean(
              prevCard?.faceDown
              && nextCard?.instance_id === prevCard.instance_id
              && !nextCard.faceDown
              && nextCard.id === 't-solemn-wishes'
            );
          }
        );
        if (hasAutoFlippedSolemn) {
          await animateTrapFlipsBetweenGames(displayedGame, updatedGame);
        }
        displayedGame = await playPendingNibelungDrawEvents(updatedGame, displayedGame);
        const finalAiVisibleGame = maskExodiaOutcomeForVideo(
          { ...updatedGame, busy: true },
          game
        );
        dispatch({ type: 'serverSync', game: finalAiVisibleGame });
        displayedGame = finalAiVisibleGame;
        setBurstingDestructionIds([]);
        setDestroyedFieldIds([]);
        setTransientAttackLockChains([]);
      }
      const { instanceId: battleDefenderId, faceDown: defenderWasFaceDown } =
        getBattleDefenderState(game, action);
      if (battleDefenderId && defenderWasFaceDown) {
        const revealedCard = [
          ...updatedGame.field.opp.mon,
          ...updatedGame.grave.opp,
          ...updatedGame.banished.opp
        ].find((card) => card?.instance_id === battleDefenderId)
          || game.field.opp.mon.find(
            (card) => card?.instance_id === battleDefenderId
          );
        if (revealedCard && !revealedCard.faceDown) {
          const attackerId = action.type === 'attack'
            ? action.attacker_instance_id
            : game.pendingBattle?.attackerInstanceId;
          const attacker = game.field.me.mon.find(
            (card) => card?.instance_id === attackerId
          );
          const attackValue = attacker?.atk ?? attacker?.current_atk ?? 0;
          const defenseValue = revealedCard.def ?? revealedCard.current_def ?? 0;
          const comparison = attackValue > defenseValue
            ? '>'
            : attackValue < defenseValue ? '<' : '=';

          if (updatedGame.pendingBattle?.awaitingResolution) {
            dispatch({
              type: 'serverLog',
              message: `Quái thú úp được lật ngửa: <b>${revealedCard.name}</b> (ATK ${formatLP(revealedCard.atk ?? 0)} / DEF ${formatLP(defenseValue)}). So sánh: ATK ${formatLP(attackValue)} ${comparison} DEF ${formatLP(defenseValue)}.`
            });
          } else if (action.type === 'resolve_battle') {
            const stillOnField = updatedGame.field.opp.mon.some(
              (card) => card?.instance_id === battleDefenderId
            );
            const inGrave = updatedGame.grave.opp.some(
              (card) => card?.instance_id === battleDefenderId
            );
            const banished = updatedGame.banished.opp.some(
              (card) => card?.instance_id === battleDefenderId
            );
            const outcome = inGrave
              ? 'bị đưa vào Mộ.'
              : banished
                ? 'bị loại bỏ khỏi trận đấu.'
                : stillOnField
                  ? 'sống sót sau trận chiến.'
                  : 'rời sân sau hiệu ứng chiến đấu.';
            const playerLpLoss = Math.max(0, game.lp.me - updatedGame.lp.me);
            const damageSummary = playerLpLoss
              ? ` Bạn mất ${formatLP(playerLpLoss)} LP.`
              : '';
            dispatch({
              type: 'serverLog',
              message: `Kết quả chiến đấu với <b>${revealedCard.name}</b>: ATK ${formatLP(attackValue)} ${comparison} DEF ${formatLP(defenseValue)}; quái thú ${outcome}${damageSummary}`
            });
          }
        }
      }
    } catch (error) {
      if (latestServerMatch) {
        console.error('Lỗi khi phát hiệu ứng sau hành động Duel:', error);
        const settledRecoveryGame = {
          ...mapDuelMatch(latestServerMatch, displayedGame),
          busy: false
        };
        dispatch({ type: 'serverSync', game: settledRecoveryGame });
      } else if (
        targetFallback
        && /cần .*mục tiêu/i.test(error.message || '')
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: targetFallback
        });
      } else {
        dispatch({
          type: 'serverError',
          message: error.message || 'Hành động không được Backend chấp nhận.',
          silent: action.type === 'advance_phase'
        });
      }
    } finally {
      actionBusyRef.current = false;
      setBurstingDestructionIds([]);
      setDestroyedFieldIds([]);
      setTransientKuribohShield(false);
      setTransientKuribohShieldOpp(false);
      setPendingHandPlacementId(null);
      dispatch({ type: 'serverBusy', busy: false });
    }
  }

  sendServerActionRef.current = sendServerAction;

  useEffect(() => {
    if (
      !matchId
      || !game?.authoritative
      || game.over
      || game.turn !== 'me'
      || game.busy
      || game.pendingBattle?.awaitingResolution
      || game.pendingDecision
      || game.pendingEffect
      || game.chain?.status !== 'closed'
      || ![0, 1, 5].includes(game.phaseIndex)
    ) return undefined;

    const phaseKey = `${matchId}:${game.turnCount}:${game.phaseIndex}`;
    if (autoPhaseTransitionRef.current === phaseKey) return undefined;
    const drawMotionCount = Math.max(
      1,
      (game.hand?.me || []).filter((card) => card?._motion?.endsWith('-draw')).length
    );
    const phaseDelay = game.phaseIndex === 0
      ? (game.drawnThisTurn ? getDrawSequenceDuration(drawMotionCount) + 80 : 0)
      : game.phaseIndex === 5
        ? 180
        : 500;
    return scheduleAutoPhaseAdvance({
      delay: phaseDelay,
      isActionBusy: () => actionBusyRef.current,
      advance: () => {
        if (autoPhaseTransitionRef.current === phaseKey) return;
        autoPhaseTransitionRef.current = phaseKey;
        sendServerActionRef.current?.({ type: 'advance_phase' });
      }
    });
  }, [
    matchId,
    game?.authoritative,
    game?.over,
    game?.turn,
    game?.busy,
    game?.pendingBattle?.awaitingResolution,
    game?.pendingDecision,
    game?.pendingEffect,
    game?.chain?.status,
    game?.phaseIndex,
    game?.turnCount
  ]);

  useEffect(() => {
    if (!shouldSchedulePendingBattleResolution(game, matchId)) {
      return undefined;
    }
    return scheduleAutoPhaseAdvance({
      delay: 2200,
      isActionBusy: () => actionBusyRef.current,
      advance: () => {
        sendServerActionRef.current?.({ type: 'resolve_battle' });
      }
    });
  }, [
    matchId,
    game?.busy,
    game?.over,
    game?.chain?.status,
    game?.pendingDecision,
    game?.pendingEffect,
    game?.waitingForOpponentDecision,
    game?.pendingBattle?.awaitingResolution,
    game?.pendingBattleAttackerSide,
    game?.pendingBattle?.attackerInstanceId,
    game?.pendingBattle?.defenderInstanceId
  ]);

  function getEffectTargetFallback(sourceInstanceId) {
    const card = [
      ...game.hand.me,
      ...game.field.me.st,
      ...game.field.me.mon
    ].find((candidate) => candidate?.instance_id === sourceInstanceId);
    const targetMode = getTargetMode(card);
    return {
      sourceInstanceId,
      card,
      targetMode,
      singleTarget: ['friendly-monster', 'face-up-monster', 'face-up-spell', 'face-up-trap'].includes(targetMode)
        || targetMode === 'field-opponent-monster',
      ...(card?.id === 'm-blue-eyes-alternative-white-dragon'
        ? { minTargets: 1, maxTargets: 1 }
        : {}),
      ...(['friendly-monster', 'face-up-monster', 'face-up-spell', 'face-up-trap'].includes(targetMode)
        ? { minTargets: 1, maxTargets: 1 }
        : {}),
      ...(targetMode === 'field-spell-trap'
        ? { minTargets: 1, maxTargets: 2 }
        : {}),
      ...(targetMode === 'field-opponent-spell-trap'
        ? { minTargets: 1, maxTargets: 2 }
        : {})
    };
  }

  function openMstChoice(sourceInstanceId, zoneIndex = null) {
    dispatch({ type: 'uiClearSelection' });
    setMstChoiceSelection('');
    setMstChoice({
      sourceInstanceId,
      zoneIndex: Number.isInteger(zoneIndex) ? zoneIndex : null
    });
  }

  function activateEffect(sourceInstanceId, effectId = 'activate', targetInstanceIds = []) {
    const targetFallback = getEffectTargetFallback(sourceInstanceId);
    if (
      targetFallback.card?.id === 's-mystical-space-typhoon'
      && !targetInstanceIds.length
      && game.chain?.status !== 'open'
    ) {
      openMstChoice(sourceInstanceId);
      return;
    }
    if (targetFallback.card?.id === 't-graverobber' && !targetInstanceIds.length) {
      if (!game.grave.opp.some((card) => card?.instance_id)) {
        dispatch({
          type: 'serverError',
          message: 'Mộ đối thủ không có lá bài để chọn; không thể kích hoạt Kẻ Trộm Mộ.'
        });
        return;
      }
      dispatch({
        type: 'uiBeginTarget',
        pendingEffect: targetFallback
      });
      return;
    }

    sendServerAction(
      {
        type: 'activate_effect',
        source_instance_id: sourceInstanceId,
        effect_id: effectId,
        target_instance_ids: targetInstanceIds
      },
      targetFallback
    );
  }

  function activateSpellFromHand(card, zoneIndex = null) {
    if (!card) return;
    const zonePayload = Number.isInteger(zoneIndex) ? { zone_index: zoneIndex } : {};
    if (EQUIP_SPELL_CARD_IDS.has(card.id)) {
      dispatch({
        type: 'serverError',
        message: 'Kéo lá Trang bị từ tay tới một quái thú ngửa hợp lệ.'
      });
      return;
    }
    if (HAND_TARGET_DRAG_SPELL_IDS.has(card.id)) {
      dispatch({
        type: 'serverError',
        message: card.id === 's-shrink'
          ? 'Kéo lá Kính Hiển Vi từ tay tới một quái thú ngửa trên sân.'
          : card.id === 's-de-spell'
            ? 'Kéo lá Giải Trừ Ma Pháp từ tay tới một lá Phép ngửa trên sân.'
            : card.id === 's-remove-trap'
              ? 'Kéo lá Giải Trừ Cạm Bẫy từ tay tới một lá Bẫy ngửa trên sân.'
              : 'Kéo lá bài từ tay tới một quái thú đối thủ hợp lệ.'
      });
      return;
    }
    if (['s-change-of-heart', 's-brain-control'].includes(card.id)) {
      const hasTarget = card.id === 's-brain-control'
        ? hasFaceUpOpponentMonster(game)
        : game.field.opp.mon.some(Boolean);
      if (!hasTarget) {
        dispatch({
          type: 'serverError',
          message: card.id === 's-brain-control'
            ? 'Tẩy Não chỉ có thể kích hoạt khi đối thủ có quái thú ngửa trên sân.'
            : 'Trái Tim Hoán Đổi chỉ có thể kích hoạt khi đối thủ có quái thú trên sân.'
        });
        return;
      }
      if (!game.field.me.mon.some((monster) => !monster)) {
        dispatch({
          type: 'serverError',
          message: `${card.name} cần một ô Quái thú trống trên sân của bạn.`
        });
        return;
      }
    }
    if (
      card.id === 's-twin-twisters'
      && !game.field.opp.st.some((opponentCard) => opponentCard?.instance_id)
    ) {
      dispatch({
        type: 'serverError',
        message: 'Song Bão chỉ có thể kích hoạt khi đối thủ có Lá Phép/Bẫy trên sân.'
      });
      return;
    }
    if (card.id === 's-the-seal-of-orichalcos' && orichalcosActive) {
      dispatch({
        type: 'serverError',
        message: 'Phong Ấn Orichalcos đã được kích hoạt trong trận đấu này.'
      });
      return;
    }
    if (card.id === 's-lightning-storm') {
      dispatch({ type: 'uiClearSelection' });
      setLightningStormChoiceSourceId(card.instance_id);
      return;
    }
    if (card.id === 's-mystical-space-typhoon') {
      openMstChoice(card.instance_id, zoneIndex);
      return;
    }
    if (['s-spell-reproduction', 's-magical-stone-excavation'].includes(card.id)) {
      setPendingHandPlacementId(card.instance_id);
      sendServerAction({
        type: 'begin_spell_recovery',
        source_instance_id: card.instance_id,
        ...zonePayload
      });
      return;
    }
    setPendingHandPlacementId(card.instance_id);
    sendServerAction(
      {
        type: 'activate_effect',
        source_instance_id: card.instance_id,
        ...zonePayload
      },
      getEffectTargetFallback(card.instance_id)
    );
  }

  function playSelectedCard(kind, index) {
    const card = game.hand.me[game.selected];
    if (!card) return;
    if (kind === 'mon' && card.type === 'monster') {
      if (card.id === 'm-burning-dragon') {
        sendServerAction({
          type: 'activate_effect',
          source_instance_id: card.instance_id
        });
        return;
      }
      if (card.id === VALKYRION_ID) {
        dispatch({
          type: 'serverError',
          message: 'Chiến Binh Kim Loại chỉ có thể được Triệu hồi Đặc biệt bằng hiệu ứng riêng.'
        });
        return;
      }
      if (!isMainPhase(game.phaseIndex)) {
        dispatch({
          type: 'serverError',
          message: 'Chỉ có thể Triệu hồi quái thú trong Main Phase 1 hoặc Main Phase 2.'
        });
        return;
      }
      const tributeInstanceIds = getRequiredTributes(card) > 0
        ? game.selectedTributes
          .map((tributeIndex) => game.field.me.mon[tributeIndex]?.instance_id)
          .filter(Boolean)
        : [];
      const setMonster = game.selectedPosition === 'defense';
      sendServerAction({
        type: setMonster ? 'set_card' : 'summon',
        instance_id: card.instance_id,
        zone_index: index,
        ...(setMonster ? {} : { position: 'attack' }),
        tribute_instance_ids: tributeInstanceIds
      });
      return;
    }
    if (kind === 'st' && card.type === 'trap') {
      sendServerAction({
        type: 'set_card',
        instance_id: card.instance_id,
        zone_index: index
      });
      return;
    }
    if (kind === 'st' && card.type === 'spell') {
      activateSpellFromHand(card, index);
      return;
    }
    dispatch({
      type: 'serverError',
      message: 'Chỉ có thể đặt quái thú ở Monster Zone và Bẫy ở Spell/Trap Zone.'
    });
  }

  function handleZoneAction({ who, kind, index }) {
    if (
      !game?.authoritative
      || game.busy
      || game.over
      || game.pendingBattle?.awaitingResolution
    ) return;
    const card = game.field[who][kind][index];
    if (game.effectMode === 'targeted-effect' && game.pendingEffect) {
      if (game.pendingEffect.card?.id === 's-dicephoon') {
        const isValidTarget = (
          game.pendingEffect.targetMode === 'field-opponent-spell-trap'
          && who === 'opp'
          && kind === 'st'
          && Boolean(card?.instance_id)
        ) || (
          game.pendingEffect.targetMode === 'field-opponent-monster'
          && who === 'opp'
          && kind === 'mon'
          && Boolean(card?.instance_id)
        );
        if (!isValidTarget) return;
        const alreadySelected = game.selectedTargets.includes(card.instance_id);
        const nextTargets = alreadySelected
          ? game.selectedTargets.filter((id) => id !== card.instance_id)
          : [...game.selectedTargets, card.instance_id];
        dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
        const maxTargets = game.pendingEffect.maxTargets ?? 1;
        if (!alreadySelected && nextTargets.length >= maxTargets) {
          handleAction({
            type: 'resolveSelectedEffect',
            targetInstanceIds: nextTargets
          });
        }
        return;
      }
      if (DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect.targetMode)) return;
      if (game.pendingEffect.targetMode === 'field-opponent-spell-trap') {
        if (who !== 'opp' || kind !== 'st' || !card?.instance_id) return;
        dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
        return;
      }
      if (game.pendingEffect.targetMode === 'field-opponent-monster') {
        if (who !== 'opp' || kind !== 'mon' || !card?.instance_id) return;
        if (
          game.pendingEffect.card?.id === 's-brain-control'
          && card.faceDown
        ) {
          dispatch({
            type: 'serverError',
            message: 'Tẩy Não chỉ có thể chọn quái thú ngửa của đối thủ.'
          });
          return;
        }
        if (
          game.pendingEffect.card?.id === 's-brain-control'
          && !game.field.me.mon.some((monster) => !monster)
        ) {
          dispatch({
            type: 'serverError',
            message: 'Tẩy Não cần một ô Quái thú trống trên sân của bạn.'
          });
          return;
        }
        dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
        return;
      }
      if (game.pendingEffect.targetMode === 'clone-dragon-field-monster') {
        const eligibleIds = game.pendingDecision?.eligible_target_instance_ids;
        if (
          kind !== 'mon'
          || !card?.instance_id
          || card.faceDown
          || !eligibleIds?.includes(card.instance_id)
        ) return;
        dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
        return;
      }
      if (game.pendingEffect.targetMode === 'hand-spellcaster') return;
      if (
        game.pendingEffect.targetMode === 'field-spell-trap'
        && (kind !== 'st' || !card?.instance_id)
      ) return;
      if (
        ['field-card', 'field-card-any'].includes(game.pendingEffect.targetMode)
        && (
          !['mon', 'st'].includes(kind)
          || !card?.instance_id
          || (game.pendingEffect.targetSide && who !== game.pendingEffect.targetSide)
        )
      ) return;
      if (
        game.pendingEffect.targetMode === 'friendly-monster'
        && (who !== 'me' || kind !== 'mon' || !card)
      ) return;
      if (
        game.pendingEffect.card?.id === 's-multiply'
        && (card.id !== 'm-kuriboh' || card.faceDown)
      ) return;
      const unionRule = getUnionRule(game.pendingEffect.card);
      if (
        unionRule
        && (
          who !== 'me'
          || kind !== 'mon'
          || !unionRule.targetIds.includes(card?.id)
          || card.faceDown
        )
      ) return;
      if (card?.instance_id) {
        dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
      }
      return;
    }
    if (game.chain?.status === 'open') {
      if (who === 'me' && card?.instance_id) {
        if (
          card.id === 's-shrink'
          && game.chain.priority_player === 'player'
          && game.chain.response_options?.some(
            (option) => option.source_instance_id === card.instance_id
          )
        ) {
          dispatch({
            type: 'uiBeginTarget',
            pendingEffect: getEffectTargetFallback(card.instance_id)
          });
          return;
        }
        const response = game.chain.response_options?.find(
          (option) => option.source_instance_id === card.instance_id
            && !option.target_instance_ids?.length
        );
        if (response) {
          activateEffect(
            response.source_instance_id,
            response.effect_id,
            response.target_instance_ids || []
          );
        }
      }
      return;
    }

    if (game.phaseIndex === 3) {
      if (
        who === 'me'
        && kind === 'st'
        && game.turn === 'me'
        && card?.faceDown
        && card.id === 's-mystical-space-typhoon'
      ) {
        openMstChoice(card.instance_id);
        return;
      }
      if (
        who === 'me'
        && kind === 'st'
        && canDragSetTargetSpell(card, who, kind)
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: getEffectTargetFallback(card.instance_id)
        });
      }
      return;
    }

    if (game.turn !== 'me') return;
    if (who === 'me' && kind === 'mon') {
      if (monsterDropChoice) {
        const requiredTributes = getRequiredTributes(monsterDropChoice.card);
        if (card && requiredTributes > 0) {
          setMonsterDropChoice((prev) => {
            if (!prev) return prev;
            const current = prev.tributeIndexes || [];
            if (current.includes(index)) {
              return {
                ...prev,
                tributeIndexes: current.filter((slotIndex) => slotIndex !== index)
              };
            }
            const fieldMonsters = game?.field?.me?.mon || [];
            const currentValue = getSelectedTributeValue(
              fieldMonsters,
              current,
              prev.card
            );
            const candidateValue = getTributeValue(card, prev.card, requiredTributes);
            if (currentValue + candidateValue <= requiredTributes) {
              return {
                ...prev,
                tributeIndexes: [...current, index]
              };
            }
            if (candidateValue === requiredTributes) {
              return {
                ...prev,
                tributeIndexes: [index]
              };
            }
            return prev;
          });
        }
        return;
      }
      if (card?.faceDown) {
        sendServerAction({
          type: 'flip_summon',
          instance_id: card.instance_id
        });
        return;
      }
      if (card) {
        dispatch({ type: 'uiToggleTribute', index });
        return;
      }
      if (!card && game.selected !== null && game.hand.me[game.selected]?.type !== 'monster') {
        playSelectedCard(kind, index);
      }
      return;
    }

    if (who === 'me' && kind === 'st') {
      if (
        card?.faceDown
        && (card.type === 'trap' || (card.type === 'spell' && card.spellType === 'Tức Thời'))
      ) {
        activateEffect(card.instance_id);
      } else if (!card && game.selected !== null) {
        playSelectedCard(kind, index);
      }
    }
  }

  function handleAction(action) {
    if (!game?.authoritative) return;
    if (
      game.pendingBattle?.awaitingResolution
      && action.type !== 'resolveBattle'
    ) return;
    if (action.type === 'toggleSummonPosition') {
      const card = game.hand.me[game.selected];
      if (card?.type === 'monster' && isMainPhase(game.phaseIndex)) {
        dispatch({
          type: 'uiSetSummonPosition',
          position: game.selectedPosition === 'attack' ? 'defense' : 'attack'
        });
      }
      return;
    }
    if (action.type === 'select') {
      const card = game.hand.me[action.index];
      if (!card) return;
      if (game.pendingEffect?.targetMode === 'hand-spellcaster') {
        if (
          card.type !== 'monster'
          && card.type !== 'fusion'
        ) return;
        if (!/spellcaster|phù thủy/i.test(card.race || card.monsterType || '')) return;
        dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
        return;
      }
      if (game.effectMode === 'discard-for-effect') {
        if (
          ['tricky_discard', 'spell_recovery_discard', 'twin_twisters_discard', 'burning_dragon_discard'].includes(game.pendingDecision?.type)
          && card.instance_id === game.pendingDecision.source_instance_id
        ) return;
        if (
          game.pendingDecision?.discard_category
          && card.type !== game.pendingDecision.discard_category
        ) return;
        const nextIds = game.pendingDiscardIds.includes(card.instance_id)
          ? game.pendingDiscardIds.filter((id) => id !== card.instance_id)
          : [...game.pendingDiscardIds, card.instance_id];
        dispatch({ type: 'uiDiscardSelection', instanceId: card.instance_id });
        if (nextIds.length === game.pendingDiscardCount) {
          sendServerAction({
            type: 'complete_discard',
            instance_ids: nextIds
          });
        }
        return;
      }
      if (game.phaseIndex === 5 && game.hand.me.length > MAX_END_PHASE_HAND_SIZE) {
        sendServerAction({
          type: 'discard',
          instance_id: card.instance_id
        });
        return;
      }
      dispatch(action);
      return;
    }
    if (action.type === 'lightningStormEffect') {
      const card = game.hand.me[action.index];
      if (
        card?.id === 's-lightning-storm'
        && ['destroy_attack_monsters', 'destroy_spell_traps'].includes(action.mode)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        sendServerAction({
          type: 'activate_effect',
          source_instance_id: card.instance_id,
          payload: { mode: action.mode }
        });
      }
      return;
    }
    if (action.type === 'theTrickyEffect') {
      const card = game.hand.me[action.index];
      if (
        card?.id === 'm-the-tricky'
        && !game.busy
        && !game.over
        && !game.pendingDecision
        && !game.pendingEffect
        && !game.pendingBattle?.awaitingResolution
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && game.hand.me.length > 1
        && game.field.me.mon.some((fieldCard) => !fieldCard)
      ) {
        sendServerAction({
          type: 'begin_tricky_summon',
          source_instance_id: card.instance_id
        });
      }
      return;
    }
    if (action.type === 'valkyrionSummon') {
      const card = game.hand.me[action.index];
      if (
        canSummonValkyrionFromHand(game, card)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: card.instance_id,
            card,
            targetMode: 'valkyrion-tributes',
            minTargets: 3,
            maxTargets: 3
          }
        });
      }
      return;
    }
    if (action.type === 'valkyrionSplitEffect') {
      const card = game.field.me.mon[action.index];
      if (
        canSplitValkyrion(game, card)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: card.instance_id,
            card,
            targetMode: 'grave-valkyrion',
            minTargets: 3,
            maxTargets: 3
          }
        });
      }
      return;
    }
    if (action.type === 'blizzardDragonEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-blizzard-dragon'
        && !card.faceDown
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && [2, 4].includes(game.phaseIndex)
      ) {
        const oppMonsters = (game.field.opp.mon || []).filter(Boolean);
        if (!oppMonsters.length) {
          dispatch({
            type: 'serverError',
            message: 'Đối thủ chưa có quái thú trên sân để chọn.'
          });
          return;
        }
        setBlizzardPromptSourceId(card.instance_id);
        setBlizzardTargetSelection('');
      }
      return;
    }
    if (action.type === 'zone') {
      handleZoneAction(action);
      return;
    }
    if (action.type === 'advancePhase') {
      sendServerAction({ type: 'advance_phase' });
      return;
    }
    if (action.type === 'draw') {
      sendServerAction({ type: 'draw' });
      return;
    }
    if (action.type === 'changePosition') {
      const card = game.field.me.mon[action.index];
      if (card) sendServerAction({
        type: 'change_position',
        instance_id: card.instance_id
      });
      return;
    }
    if (action.type === 'raBoost') {
      const card = game.field.me.mon[action.index];
      if (card) activateEffect(card.instance_id);
      return;
    }
    if (action.type === 'kaibamanEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-kaibaman'
        && !card.faceDown
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && [2, 4].includes(game.phaseIndex)
      ) {
        activateEffect(card.instance_id);
      }
      return;
    }
    if (action.type === 'blackLusterEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-black-luster-soldier-envoy-of-the-beginning'
        && canActivateFieldMonsterAction(game, card, 'blackLusterEffect')
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: card.instance_id,
            effectId: 'banish_monster',
            card,
            targetMode: 'field-bls-opponent-monster',
            minTargets: 1,
            maxTargets: 1
          }
        });
      }
      return;
    }
    if (action.type === 'chaosEmperorEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-chaos-emperor-dragon-envoy-of-the-end'
        && canActivateFieldMonsterAction(game, card, 'chaosEmperorEffect')
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        setChaosEmperorConfirmSourceId(card.instance_id);
      }
      return;
    }
    if (action.type === 'catapultTurtleEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-catapult-turtle'
        && !card.faceDown
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && [2, 4].includes(game.phaseIndex)
      ) {
        const hasOtherFriendlyMonster = game.field.me.mon.some(
          (monCard, monIndex) => Boolean(monCard) && monIndex !== action.index
        );
        if (!hasOtherFriendlyMonster) {
          dispatch({
            type: 'serverError',
            message: 'Cần có ít nhất 1 quái thú khác trên sân để hiến tế.'
          });
          return;
        }
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: card.instance_id,
            card,
            targetMode: 'friendly-monster',
            minTargets: 1,
            maxTargets: 1,
            singleTarget: true
          }
        });
      }
      return;
    }
    if (action.type === 'gandoraEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-gandora-the-dragon-of-destruction'
        && !card.faceDown
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && [2, 4].includes(game.phaseIndex)
      ) {
        activateEffect(card.instance_id);
      }
      return;
    }
    if (action.type === 'timeWizardEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-time-wizard'
        && !card.faceDown
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        sendServerAction({
          type: 'activate_effect',
          source_instance_id: card.instance_id
        });
      }
      return;
    }
    if (action.type === 'blueEyesAlternativeEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-blue-eyes-alternative-white-dragon'
        && !card.faceDown
        && game.field.opp.mon.some(Boolean)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        activateEffect(card.instance_id);
      }
      return;
    }
    if (action.type === 'maidenQuickEffect') {
      const card = game.field.me.mon.find(
        (candidate) => candidate?.instance_id === action.sourceInstanceId
      );
      const lastLink = game.chain?.links?.[game.chain.links.length - 1];
      if (
        card?.id === 'm-maiden-with-eyes-of-blue'
        && !card.faceDown
        && !game.maidenEffectUsed
        && lastLink?.player === 'ai'
        && lastLink.target_instance_ids?.includes(card.instance_id)
        && !game.busy
        && !game.over
        && game.chain?.status === 'open'
        && game.chain.priority_player === 'player'
      ) {
        sendServerAction({
          type: 'activate_effect',
          source_instance_id: card.instance_id,
          effect_id: 'quick_summon'
        });
      }
      return;
    }
    if (action.type === 'maidenAttackEffect') {
      sendServerAction({ type: 'maiden_attack_effect' });
      return;
    }
    if (action.type === 'skipMaidenAttackEffect') {
      sendServerAction({ type: 'skip_maiden_attack_effect' });
      return;
    }
    if (action.type === 'activateCloning') {
      sendServerAction({ type: 'activate_cloning' });
      return;
    }
    if (action.type === 'skipCloning') {
      sendServerAction({ type: 'skip_cloning' });
      return;
    }
    if (action.type === 'whiteStoneRecover') {
      const source = game.grave.me.find(
        (card) => card?.instance_id === action.sourceInstanceId
      );
      if (
        source?.id === 'm-the-white-stone-of-ancients'
        && game.grave.me.some((card) => card?.id === 'm-blue-eyes-white-dragon')
        && !game.whiteStoneEffectUsed
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: source.instance_id,
            card: source,
            player: 'me',
            effectId: 'grave_recover',
            targetMode: 'grave-white-stone',
            minTargets: 1,
            maxTargets: 1,
            singleTarget: true
          }
        });
      }
      return;
    }
    if (action.type === 'kaiserVorseEffect') {
      const card = game.hand.me[action.index];
      if (
        card?.id === 'm-kaiser-vorse-raider'
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
        && !game.field.me.mon.some(Boolean)
      ) {
        sendServerAction({
          type: 'special_summon_kaiser_vorse',
          source_instance_id: card.instance_id
        });
      }
      return;
    }
    if (action.type === 'blueEyesAlternativeSummon') {
      const card = game.hand.me[action.index];
      if (
        card?.id === 'm-blue-eyes-alternative-white-dragon'
        && game.hand.me.some((handCard) =>
          handCard.id === 'm-blue-eyes-white-dragon'
          && handCard.instance_id !== card.instance_id
        )
        && game.field.me.mon.some((fieldCard) => !fieldCard)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        sendServerAction({
          type: 'special_summon_blue_eyes_alternative',
          source_instance_id: card.instance_id
        });
      }
      return;
    }
    if (action.type === 'chaosEmperorSummon') {
      const card = game.hand.me[action.index];
      if (
        canSummonChaosMonsterFromHand(game, card)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: card.instance_id,
            card,
            targetMode: 'grave-chaos-emperor',
            minTargets: 2,
            maxTargets: 2
          }
        });
      }
      return;
    }
    if (action.type === 'unionEquip') {
      const sourceInstanceId = action.sourceInstanceId;
      const card = [...game.hand.me, ...game.field.me.mon].find(
        (candidate) => candidate?.instance_id === sourceInstanceId
      );
      if (
        canEquipUnionMonster(game, card)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId,
            card,
            targetMode: 'field-card',
            targetSide: 'me',
            minTargets: 1,
            maxTargets: 1,
            unionMode: 'equip'
          }
        });
      }
      return;
    }
    if (action.type === 'unionDetach') {
      const sourceInstanceId = action.sourceInstanceId;
      const card = game.field.me.st.find(
        (candidate) => candidate?.instance_id === sourceInstanceId
      );
      if (
        canDetachUnionMonster(game, card)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        sendServerAction({
          type: 'union_effect',
          mode: 'detach',
          source_instance_id: sourceInstanceId
        });
      }
      return;
    }
    if (action.type === 'levianeerSummon') {
      const card = game.hand.me[action.index];
      if (
        canSummonLevianeerFromHand(game, card)
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && isMainPhase(game.phaseIndex)
        && game.chain?.status === 'closed'
        && !game.pendingEffect
      ) {
        dispatch({
          type: 'uiBeginTarget',
          pendingEffect: {
            sourceInstanceId: card.instance_id,
            card,
            targetMode: 'grave-levianeer',
            minTargets: 2,
            maxTargets: 2
          }
        });
      }
      return;
    }
    if (action.type === 'cancelEffect') {
      if (game.pendingDecision) return;
      dispatch({ type: 'uiCancelTarget' });
      return;
    }
    if (action.type === 'resolveSelectedEffect') {
      const targetInstanceIds = Array.isArray(action.targetInstanceIds)
        ? action.targetInstanceIds
        : game.selectedTargets;
      if (
        ['select_field_cards', 'select_graveyard_card', 'select_deck_card', 'select_blue_eyes_summon'].includes(
          game.pendingDecision?.type
        )
      ) {
        sendServerAction({
          type: 'complete_card_selection',
          instance_ids: targetInstanceIds
        });
        return;
      }
      if (!game.pendingEffect?.sourceInstanceId || !targetInstanceIds.length) return;
      if (game.pendingEffect.targetMode === 'valkyrion-tributes') {
        sendServerAction({
          type: 'special_summon_valkyrion',
          source_instance_id: game.pendingEffect.sourceInstanceId,
          tribute_instance_ids: targetInstanceIds
        });
        return;
      }
      if (game.pendingEffect.targetMode === 'grave-valkyrion') {
        sendServerAction({
          type: 'split_valkyrion',
          source_instance_id: game.pendingEffect.sourceInstanceId,
          material_instance_ids: targetInstanceIds
        });
        return;
      }
      if (game.pendingEffect.targetMode === 'grave-chaos-emperor') {
        const summonActionType = game.pendingEffect.card?.id === 'm-black-luster-soldier-envoy-of-the-beginning'
          ? 'special_summon_black_luster_soldier'
          : 'special_summon_chaos_emperor';
        sendServerAction({
          type: summonActionType,
          source_instance_id: game.pendingEffect.sourceInstanceId,
          tribute_instance_ids: targetInstanceIds,
          ...(Number.isInteger(game.pendingEffect.summonZoneIndex)
            ? { zone_index: game.pendingEffect.summonZoneIndex }
            : {})
        });
        return;
      }
      if (game.pendingEffect.targetMode === 'grave-levianeer') {
        sendServerAction({
          type: 'special_summon_levianeer',
          source_instance_id: game.pendingEffect.sourceInstanceId,
          tribute_instance_ids: targetInstanceIds
        });
        return;
      }
      if (game.pendingEffect.unionMode === 'equip') {
        sendServerAction({
          type: 'union_effect',
          mode: 'equip',
          source_instance_id: game.pendingEffect.sourceInstanceId,
          target_instance_id: targetInstanceIds[0]
        });
        return;
      }
      if (game.pendingEffect.card?.id === 'm-lava-golem') {
        sendServerAction({
          type: 'special_summon_lava_golem',
          source_instance_id: game.pendingEffect.sourceInstanceId,
          tribute_instance_ids: targetInstanceIds
        });
        return;
      }
      sendServerAction({
        type: 'activate_effect',
        source_instance_id: game.pendingEffect.sourceInstanceId,
        ...(game.pendingEffect.effectId
          ? { effect_id: game.pendingEffect.effectId }
          : {}),
        target_instance_ids: targetInstanceIds
      });
      return;
    }
    if (action.type === 'passChain') {
      sendServerAction({ type: 'pass_chain' });
      return;
    }
    if (action.type === 'resolveBattle') {
      sendServerAction({ type: 'resolve_battle' });
      return;
    }
    if (action.type === 'autoPlace') {
      dispatch({
        type: 'serverError',
        message: 'Đặt bài tự động chưa được hỗ trợ; hãy chọn bài và ô đặt cụ thể.'
      });
    }
  }

  function renderSideRail(side) {
    const isOpp = side === 'opp';
    const extraCount = game?.extraDeck?.[side]?.length ?? 0;
    const graveCards = game?.grave?.[side] || [];
    const graveCount = graveCards.length;
    const topGraveCard = graveCount > 0 ? graveCards[graveCount - 1] : null;
    const showExtraBack = isOpp || extraCount > 0;
    const graveTitle = isOpp ? 'Mở Mộ Bài đối thủ' : 'Mở Mộ Bài của bạn';

    return (
      <div className="rail">
        <div
          className={`slot slot--extra${showExtraBack ? ' has-card' : ' is-empty'}`}
          title="Extra Deck"
        >
          {showExtraBack ? (
            <div className="slot__card slot__card--back">
              <CardBack />
            </div>
          ) : null}
          <b className="slot__sr-only" data-js={`extra-${side}`}>{extraCount}</b>
        </div>
        <button
          type="button"
          className={`slot slot--grave${topGraveCard ? ' has-card' : ' is-empty'}`}
          title={graveTitle}
          data-js={`grave-${side}`}
          onClick={() => setZoneViewer({ side, zone: 'grave' })}
        >
          {topGraveCard ? (
            <div className="slot__card card card--shared-face">
              <CardFace
                card={topGraveCard.monsterType ? topGraveCard : { ...topGraveCard, monsterType: 'Thường' }}
                className="duel-card-face"
              />
            </div>
          ) : null}
          {graveCount > 0 ? (
            <span className="slot__grave-count">{graveCount}</span>
          ) : null}
          <i className={`slot__sr-only${graveCount ? '' : ' is-zero'}`} data-js={`grave-badge-${side}`}>{graveCount}</i>
        </button>
      </div>
    );
  }

  function renderZone(who, kind, index) {
    const zoneKey = `${who}-${kind}-${index}`;
    const card = game?.field[who][kind][index];
    const category = String(card?.category || card?.type || '').toLowerCase();
    const isFaceUpMonster = Boolean(
      kind === 'mon'
      && card
      && !card.faceDown
      && ['monster', 'fusion'].includes(category)
    );
    const isAttackTarget = Boolean(
      attackDrag?.targetZoneKey === zoneKey
      || aiAttackArrow?.targetZoneKey === zoneKey
      || aiEquipTargetZoneKey === zoneKey
    );
    const isSelected = Boolean(
      card?.instance_id
      && game?.selectedTargets.includes(card.instance_id)
    ) || Boolean(
      who === 'me'
      && kind === 'mon'
      && (
        game?.selectedTributes.includes(index)
        || monsterDropChoice?.tributeIndexes?.includes(index)
      )
    );
    const isEffectSource = Boolean(
      (
        game?.effectMode === 'targeted-effect'
        && !['m-night-assailant', 'm-crass-clown', 's-emergency-provisions', 's-twin-twisters', 's-dicephoon'].includes(
          game.pendingDecision?.effect_card_id
        )
        && DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect?.targetMode)
        && game.pendingEffect.sourceInstanceId
        && card?.instance_id
        && card?.instance_id === game.pendingEffect.sourceInstanceId
      )
      || canDragSetTargetSpell(card, who, kind)
    );
    const canDragAttack = Boolean(
      who === 'me'
      && kind === 'mon'
      && card
      && game?.turn === 'me'
      && game.phaseIndex === 3
      && !game.busy
      && !game.over
      && !game.pendingBattle?.awaitingResolution
      && !game.pendingEffect
      && game.chain?.status === 'closed'
      && !game.attacked.me.includes(card.instance_id)
      && getLegalActions(game).some((action) =>
        action.type === 'attack' && action.attackerIndex === index
      )
    );
    const actionType = card ? getFieldMonsterActionType(card) : 'changePosition';
    const canDragPositionChange = Boolean(
      who === 'me'
      && kind === 'mon'
      && canMonsterChangeBattlePosition(card)
    );
    const canChangePosition = Boolean(
      isFaceUpMonster
      && who === 'me'
      && game?.turn === 'me'
      && [2, 4].includes(game?.phaseIndex)
      && !game?.busy
      && !game?.pendingEffect
      && game?.chain?.status === 'closed'
      && canActivateFieldMonsterAction(game, card, actionType)
    );
    const handleFieldCardClick = (event) => {
      event.stopPropagation();
      const canInspect = who === 'me' || !card.faceDown;
      if (!canInspect) {
        handleZoneAction({ who, kind, index });
        return;
      }
      const needsGameAction = Boolean(
        game?.effectMode === 'targeted-effect'
        || game?.chain?.status === 'open'
      );
      if (needsGameAction) handleZoneAction({ who, kind, index });
      else openCardPreview(card);
    };
    const handleMonsterArtworkClick = (event) => {
      event.stopPropagation();
      const needsGameAction = Boolean(
        game?.effectMode === 'targeted-effect'
        || game?.chain?.status === 'open'
        || (
          who === 'me'
          && game?.turn === 'me'
          && game?.selected !== null
          && [2, 4].includes(game?.phaseIndex)
        )
      );
      if (needsGameAction) handleZoneAction({ who, kind, index });
      else openCardPreview(card);
    };
    const handleMonsterActionClick = (event) => {
      event.stopPropagation();
      handleAction({ type: actionType, index });
    };
    const isMonsterDropTarget = Boolean(
      kind === 'mon'
      && attackDrag?.kind === 'monster-place'
      && (
        (who === 'me' && isValidMonsterDropIndex(index, attackDrag.card))
        || (
          who === 'opp'
          && Boolean(card)
          && attackDrag.card?.id === 'm-lava-golem'
          && attackDrag.targetZoneKey === 'lava-golem-board'
        )
      )
    );
    const hasMonsterDropChoice = Boolean(
      who === 'me'
      && kind === 'mon'
      && monsterDropChoice?.zoneIndex === index
    );
    const isSpellDropTarget = Boolean(
      who === 'me'
      && kind === 'st'
      && !card
      && (
        (
          attackDrag?.kind === 'spell-trap-place'
          && attackDrag?.card?.id !== 's-the-seal-of-orichalcos'
        )
        || (
          attackDrag?.kind === 'targeted-spell'
          && attackDrag?.fromHand
          && attackDrag?.card?.id === 's-shrink'
        )
      )
    );
    const hasSpellDropChoice = Boolean(
      who === 'me'
      && kind === 'st'
      && !card
      && spellDropChoice?.zoneIndex === index
    );
    const isZoneHovered = (game?.selected != null && hoveredZone === zoneKey)
      || isSpellDropTarget
      || isMonsterDropTarget
      || hasMonsterDropChoice;
    return (
      <div
        key={zoneKey}
        className={`zone${kind === 'st' ? ' zone--st' : ' zone--mon'}${isZoneHovered ? ' is-hover' : ''}${isAttackTarget ? ' is-attack-target' : ''}${isEffectSource ? ' is-effect-source' : ''}`}
        data-zone={zoneKey}
        data-occupied={card ? '1' : '0'}
        data-card-instance-id={card?.instance_id || undefined}
        onPointerDown={(event) =>
          handleAttackPointerDown(event, who, kind, index, card)
        }
        onClick={(event) => {
          handleAction({ type: 'zone', who, kind, index });
        }}
        onDoubleClick={() => {
          if (who !== 'me' || kind !== 'mon' || !card) return;
          if (![2, 4].includes(game?.phaseIndex)) return;
          if (!canActivateFieldMonsterAction(game, card, actionType)) return;
          handleAction({ type: actionType, index });
        }}
        onMouseEnter={() => setHoveredZone(zoneKey)}
        onMouseLeave={() => setHoveredZone('')}
      >
        {kind === 'mon' && (
          <MonsterZoneFrame
            occupied={Boolean(card)}
            hovered={isZoneHovered}
            attackTarget={isAttackTarget}
          />
        )}
        {isFaceUpMonster ? (
          <BattlefieldMonster
            key={card.instance_id || card.id}
            card={card}
            onArtClick={handleMonsterArtworkClick}
            onPositionAction={handleMonsterActionClick}
            canChangePosition={canChangePosition}
            canDragAttack={canDragAttack || canDragPositionChange}
            actionLabel="Kích hoạt hiệu ứng"
            actionGlyph="✦"
            animation={
              card._motion?.endsWith('-clone')
                ? 'clone'
                : card._motion?.endsWith('-summon')
                  ? 'summon'
                  : undefined
            }
            selected={isSelected}
            hidden={Boolean(card?.instance_id && destroyedFieldIds.includes(card.instance_id))}
          />
        ) : card ? (
          <DuelCard
            key={card.instance_id || card.id}
            card={card}
            faceDown={card.faceDown}
            selected={isSelected}
            effectDragSource={isEffectSource}
            animation={card._motion?.endsWith('-summon') ? 'summon' : undefined}
            hidden={Boolean(card?.instance_id && destroyedFieldIds.includes(card.instance_id))}
            onClick={handleFieldCardClick}
          />
        ) : hasSpellDropChoice && (
          <div
            style={{
              position: 'relative',
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              className="duel-field-monster duel-field-monster--attack"
              style={{ pointerEvents: 'none', opacity: 0.88 }}
            >
              <div className="duel-field-monster__frame" aria-hidden="true"></div>
              <div className="duel-field-monster__art">
                <img
                  src={
                    spellDropChoice.card?.image?.startsWith('assets/')
                      ? `/${spellDropChoice.card.image}`
                      : (spellDropChoice.card?.image || getDuelCardArtwork(spellDropChoice.card).fallback)
                  }
                  alt=""
                  draggable={false}
                />
              </div>
            </div>
            <div
              style={{
                position: 'absolute',
                top: '-38px',
                left: '50%',
                transform: 'translateX(-50%)',
                display: 'flex',
                gap: '6px',
                zIndex: 60,
                padding: '4px 6px',
                borderRadius: '8px',
                background: 'rgba(10, 14, 24, 0.94)',
                border: '1px solid rgba(255, 215, 112, 0.45)',
                boxShadow: '0 8px 20px rgba(0, 0, 0, 0.55)',
                whiteSpace: 'nowrap'
              }}
            >
              <button
                type="button"
                className="btn btn--sm btn--gold"
                onClick={(event) => {
                  event.stopPropagation();
                  const { card: chosenCard, zoneIndex: chosenZoneIndex } = spellDropChoice;
                  setSpellDropChoice(null);
                  activateSpellFromHand(chosenCard, chosenZoneIndex);
                }}
              >
                Kích hoạt
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={(event) => {
                  event.stopPropagation();
                  const { instanceId, zoneIndex } = spellDropChoice;
                  setSpellDropChoice(null);
                  setPendingHandPlacementId(instanceId);
                  sendServerAction({
                    type: 'set_card',
                    instance_id: instanceId,
                    zone_index: zoneIndex
                  });
                }}
              >
                Úp
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const hasQueuedKuribohInChain = Boolean(
    game?.chain?.links?.some(
      (link) => link?.card_id === 'm-kuriboh' && link?.player === 'player'
    )
  );
  const resolvedRemoteArrow = (() => {
    if (!pvpRemoteArrow || aiAttackArrow || game?.mode !== 'pvp' || game?.over) return null;
    const mirrorZoneKey = (zoneKey) => {
      if (typeof zoneKey !== 'string') return null;
      if (zoneKey.startsWith('opp-')) return `me-${zoneKey.slice(4)}`;
      if (zoneKey.startsWith('me-')) return `opp-${zoneKey.slice(3)}`;
      return zoneKey;
    };
    let sourceElement = null;
    if (pvpRemoteArrow.sourceKind === 'mon' && Number.isInteger(pvpRemoteArrow.sourceIndex)) {
      sourceElement = boardRef.current?.querySelector(
        `[data-zone="opp-mon-${pvpRemoteArrow.sourceIndex}"] .duel-field-monster, [data-zone="opp-mon-${pvpRemoteArrow.sourceIndex}"] .card`
      );
    } else if (pvpRemoteArrow.sourceKind === 'st' && pvpRemoteArrow.sourceInstanceId) {
      sourceElement = boardRef.current
        ?.querySelector(`[data-card-instance-id="${pvpRemoteArrow.sourceInstanceId}"]`)
        ?.closest('[data-zone]')
        ?.querySelector('.card');
    } else if (pvpRemoteArrow.sourceKind === 'hand') {
      sourceElement = wrapRef.current?.querySelector('[data-js="hand-opp"] .hand__opponent-list .card');
    }
    if (!sourceElement && pvpRemoteArrow.sourceInstanceId) {
      sourceElement = boardRef.current?.querySelector(
        `[data-card-instance-id="${pvpRemoteArrow.sourceInstanceId}"]`
      );
    }
    const sourceRect = sourceElement?.getBoundingClientRect?.();
    if (!sourceRect?.width || !sourceRect?.height) return null;

    const mirroredTargetZoneKey = mirrorZoneKey(pvpRemoteArrow.targetZoneKey);
    let end = null;
    if (pvpRemoteArrow.directTarget) {
      const myProfile = wrapRef.current?.querySelector('[data-js="pinfo-me"]');
      const profileRect = myProfile?.getBoundingClientRect?.();
      if (profileRect?.width) {
        end = {
          x: profileRect.left + profileRect.width / 2,
          y: profileRect.top + profileRect.height / 2
        };
      }
    } else if (mirroredTargetZoneKey) {
      const targetZoneEl = boardRef.current?.querySelector(`[data-zone="${mirroredTargetZoneKey}"]`);
      const targetVisual = targetZoneEl?.querySelector('.duel-field-monster, .card') || targetZoneEl;
      const targetRect = targetVisual?.getBoundingClientRect?.();
      if (targetRect?.width) {
        end = {
          x: targetRect.left + targetRect.width / 2,
          y: targetRect.top + targetRect.height / 2
        };
      }
    }
    if (!end && pvpRemoteArrow.normX != null && pvpRemoteArrow.normY != null) {
      const boardRect = boardRef.current?.getBoundingClientRect?.();
      if (boardRect?.width && boardRect?.height) {
        end = {
          x: boardRect.left + pvpRemoteArrow.normX * boardRect.width,
          y: boardRect.top + (1 - pvpRemoteArrow.normY) * boardRect.height
        };
      }
    }
    if (!end) return null;
    return {
      start: getAttackArrowStart(sourceRect, end.x, end.y),
      end,
      directTarget: Boolean(pvpRemoteArrow.directTarget),
      directTargetSide: pvpRemoteArrow.directTarget ? 'me' : null,
      targetZoneKey: mirroredTargetZoneKey
    };
  })();
  const displayedOppArrow = aiAttackArrow || resolvedRemoteArrow;
  const attackArrowStart = attackDrag
    ? getAttackArrowStart(
      attackDrag.sourceRect,
      attackDrag.clientX,
      attackDrag.clientY
    )
    : displayedOppArrow?.start || null;
  const attackArrowEnd = attackDrag
    ? { x: attackDrag.clientX, y: attackDrag.clientY }
    : displayedOppArrow?.end || null;
  const attackArrowHead = attackArrowStart && attackArrowEnd
    ? getAttackArrowHeadPoints(attackArrowStart, {
      x: attackArrowEnd.x,
      y: attackArrowEnd.y
    })
    : '';
  const battleRevealAttacker = game?.pendingBattle?.awaitingResolution
    ? game.field.me.mon.find(
      (card) => card?.instance_id === game.pendingBattle.attackerInstanceId
    )
    : null;
  const battleRevealDefender = game?.pendingBattle?.awaitingResolution
    ? game.field.opp.mon.find(
      (card) => card?.instance_id === game.pendingBattle.defenderInstanceId
    )
    : null;
  const battleRevealAttackValue = battleRevealAttacker?.atk ?? 0;
  const battleRevealDefenseValue = battleRevealDefender?.def ?? 0;
  const battleRevealComparison = battleRevealAttackValue > battleRevealDefenseValue
    ? '>'
    : battleRevealAttackValue < battleRevealDefenseValue ? '<' : '=';
  const battleRevealInstruction = battleRevealDefender
    ? `Đã lật ${battleRevealDefender.name}: ATK ${formatLP(battleRevealDefender.atk ?? 0)} / DEF ${formatLP(battleRevealDefenseValue)} · ATK ${formatLP(battleRevealAttackValue)} ${battleRevealComparison} DEF · tự giải quyết sau 2 giây`
    : 'Quái thú đã lật ngửa; đang chờ giải quyết chiến đấu.';
  const trickyDiscardDecision = Boolean(
    game?.pendingDecision?.type === 'tricky_discard' && !game?.busy
  );
  const trickyDiscardCards = trickyDiscardDecision
    ? game.hand.me.filter(
      (card) => card?.instance_id !== game.pendingDecision.source_instance_id
    )
    : [];
  const selectedTrickyDiscard = trickyDiscardCards.find(
    (card) => card?.instance_id === trickyDiscardSelection
  );
  const isEndPhaseDiscardDecision = game?.pendingDecision?.type === 'end_phase_discard';
  const gracefulDiscardDecision = Boolean(
    ['discard', 'end_phase_discard'].includes(game?.pendingDecision?.type) && !game?.busy
  );
  const gracefulDiscardTargetCount = game?.pendingDecision?.count || 2;
  const gracefulDiscardCards = gracefulDiscardDecision ? game.hand.me : [];
  const selectedGracefulDiscardCards = gracefulDiscardSelection
    .map((id) => gracefulDiscardCards.find((card) => card?.instance_id === id))
    .filter(Boolean);
  useEffect(() => {
    if (!gracefulDiscardDecision) {
      setGracefulDiscardSelection((prev) => (prev.length ? [] : prev));
    }
  }, [gracefulDiscardDecision]);
  const effectDiscardType = game?.pendingDecision?.type;
  const effectDiscardDecision = Boolean(
    !game?.busy
    && ['spell_recovery_discard', 'twin_twisters_discard', 'burning_dragon_discard'].includes(effectDiscardType)
  );
  const effectDiscardTargetCount = game?.pendingDecision?.count || 1;
  const effectDiscardCards = effectDiscardDecision
    ? game.hand.me.filter((card) => {
      if (!card || card.instance_id === game.pendingDecision.source_instance_id) return false;
      if (game.pendingDecision.discard_category) {
        const cardCategory = String(card.category || card.type || '').toLowerCase();
        return cardCategory === String(game.pendingDecision.discard_category).toLowerCase();
      }
      return true;
    })
    : [];
  const selectedEffectDiscardCards = effectDiscardSelection
    .map((id) => effectDiscardCards.find((card) => card?.instance_id === id))
    .filter(Boolean);
  useEffect(() => {
    setEffectDiscardSelection([]);
  }, [effectDiscardDecision, effectDiscardType, game?.pendingDecision?.source_instance_id]);
  const whiteStonePromptTurnKey = `${matchId || 'duel'}:${game?.turnCount ?? 1}`;
  const whiteStoneSourceCard = game?.grave?.me?.find(
    (card) => card?.id === 'm-the-white-stone-of-ancients'
  ) || null;
  const whiteStoneBlueEyesTargets = (game?.grave?.me || []).filter(
    (card) => card?.id === 'm-blue-eyes-white-dragon'
  );
  const whiteStoneRecoverPromptOpen = Boolean(
    game?.turn === 'me'
    && isMainPhase(game?.phaseIndex)
    && !game?.busy
    && !game?.over
    && game?.chain?.status === 'closed'
    && !game?.pendingEffect
    && !game?.pendingDecision
    && !game?.pendingBattle?.awaitingResolution
    && !game?.whiteStoneEffectUsed
    && whiteStoneSourceCard
    && whiteStoneBlueEyesTargets.length > 0
    && dismissedWhiteStoneKey !== whiteStonePromptTurnKey
    && !trickyPromptSourceId
    && !blizzardPromptSourceId
    && !lightningStormChoiceSourceId
    && !spellDropChoice
    && !monsterDropChoice
  );
  useEffect(() => {
    if (!whiteStoneRecoverPromptOpen) {
      setWhiteStoneTargetSelection('');
      return;
    }
    setWhiteStoneTargetSelection((prev) => (
      whiteStoneBlueEyesTargets.some((card) => card?.instance_id === prev)
        ? prev
        : (whiteStoneBlueEyesTargets[0]?.instance_id || '')
    ));
  }, [whiteStoneRecoverPromptOpen, whiteStoneBlueEyesTargets.map((card) => card?.instance_id).join(',')]);
  const trickyPromptCard = game?.hand?.me?.find(
    (card) => card?.instance_id === trickyPromptSourceId
  );
  const trickyPromptIndex = trickyPromptSourceId
    ? game?.hand?.me?.findIndex((card) => card?.instance_id === trickyPromptSourceId) ?? -1
    : -1;
  const canNormalSummonTricky = Boolean(
    game
    && trickyPromptIndex >= 0
    && getLegalActions(game).some(
      (action) => action.type === 'normalSummon' && action.handIndex === trickyPromptIndex
    )
  );
  const canSpecialSummonTricky = Boolean(
    game
    && trickyPromptIndex >= 0
    && game.turn === 'me'
    && !game.busy
    && !game.over
    && !game.pendingDecision
    && !game.pendingEffect
    && !game.pendingBattle?.awaitingResolution
    && game.chain?.status === 'closed'
    && isMainPhase(game.phaseIndex)
    && game.hand.me.length > 1
    && game.field.me.mon.some((fieldCard) => !fieldCard)
  );
  const lightningStormChoiceCard = game?.hand?.me?.find(
    (card) => card?.instance_id === lightningStormChoiceSourceId
  );
  const canChooseLightningStormMode = Boolean(
    game
    && game.turn === 'me'
    && !game.busy
    && !game.over
    && isMainPhase(game.phaseIndex)
    && game.chain?.status === 'closed'
    && !game.pendingEffect
    && (game.field.opp.mon.some(Boolean) || game.field.opp.st.some(Boolean))
  );

  if (duelInitError) {
    return (
      <main className="duel-init-error" role="alert">
        <section>
          <span>KHÔNG THỂ BẮT ĐẦU TRẬN ĐẤU</span>
          <h1>Bộ bài chưa sẵn sàng</h1>
          <p>{duelInitError}</p>
          <a href="/index.html">Quay lại sảnh để chọn hoặc chỉnh sửa bộ bài</a>
        </section>
      </main>
    );
  }

  return (
    <>
      <div className="bg-image bg-image--duel" aria-hidden="true"></div>
      <div className="bg-layer"></div>
      <div className="bg-grid"></div>

      <div className="rotate-hint" role="status" aria-live="polite">
        <div className="rotate-hint__card">
          <div className="rotate-hint__device" aria-hidden="true"></div>
          <p className="rotate-hint__eyebrow">TRẬN ĐẤU TOÀN MÀN HÌNH</p>
          <h1>Hãy xoay ngang thiết bị</h1>
          <p>Bàn đấu sẽ hiển thị đầy đủ và dễ thao tác hơn ở chế độ ngang.</p>
        </div>
      </div>

      <div
        ref={wrapRef}
        className="wrap"
        onPointerMove={handleAttackPointerMove}
        onPointerUp={handleAttackPointerUp}
        onPointerCancel={(event) => clearAttackPointer(event.pointerId)}
        onClickCapture={handleAttackClickCapture}
        onClick={handleBlankClick}
      >
        {((attackDrag && !['spell-trap-place', 'monster-place'].includes(attackDrag.kind)) || displayedOppArrow) && attackArrowStart && attackArrowEnd && (
          <AttackArrowCanvas
            start={attackArrowStart}
            end={attackArrowEnd}
            locked={Boolean(
              displayedOppArrow
              || attackDrag?.targetZoneKey
              || attackDrag?.directTarget
              || attackDrag?.positionSwitchLocked
            )}
          />
        )}
        {kuribohLifeShieldLayerActive && (
          <KuribohShieldOverlay
            boardRef={wrapRef}
            containerRef={wrapRef}
            playerFrames={kuribohLifeShieldPlayerFrames}
            formationKey={kuribohLifeShieldFormationKey}
            impactKey={kuribohLifeShieldImpactKey}
            layerStyle={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 25 }}
            onFinished={() => setKuribohLifeShieldLayerActive(false)}
          />
        )}
        {['spell-trap-place', 'monster-place'].includes(attackDrag?.kind) && attackDrag.card && (
          <div
            aria-hidden="true"
            style={{
              position: 'fixed',
              left: `${attackDrag.clientX}px`,
              top: `${attackDrag.clientY}px`,
              transform: 'translate(-50%, -50%) scale(1.08)',
              pointerEvents: 'none',
              zIndex: 90,
              filter: 'drop-shadow(0 12px 24px rgba(0, 0, 0, 0.65))'
            }}
          >
            <DuelCard card={attackDrag.card} size="sm" />
          </div>
        )}
        <header className="hud">
          <div className={`pinfo pinfo--me pinfo--canvas-hud${game?.turn === 'me' ? ' is-turn' : ''}${displayedOppArrow?.directTarget && displayedOppArrow?.directTargetSide !== 'opp' ? ' is-direct-attack-target' : ''}`} data-js="pinfo-me">
            <DuelistHudFrame
              side="me"
              characterId={game?.profile?.me?.selectedCharacterId || ''}
              avatarUrl={DUEL_CHARACTER_AVATARS[game?.profile?.me?.selectedCharacterId] || ''}
              fallbackInitial={game?.profile?.me?.name?.trim().charAt(0).toLocaleUpperCase('vi-VN') || 'D'}
              isTurn={game?.turn === 'me'}
              isDirectTarget={Boolean(displayedOppArrow?.directTarget && displayedOppArrow?.directTargetSide !== 'opp')}
              lpRatio={Math.max(0, Math.min(1, (game?.lp.me ?? STARTING_LP) / STARTING_LP))}
            />
            <div className="pinfo__body pinfo__body--hud">
              <div className="pinfo__stats">
                <span className="pinfo__stat-label">LP:</span>
                <AnimatedLifePoints
                  value={game?.lp.me ?? STARTING_LP}
                  side="me"
                  instant={Boolean(game?.exodiaWinner)}
                />
              </div>
              <div
                className="bar bar--hp pinfo__bar pinfo__bar--sr"
                data-js="lpbar-me"
                role="progressbar"
                aria-label={`LP người chơi: ${formatLP(game?.lp.me ?? STARTING_LP)}`}
                aria-valuemin="0"
                aria-valuemax={STARTING_LP}
                aria-valuenow={Math.max(0, Math.min(STARTING_LP, game?.lp.me ?? STARTING_LP))}
              >
                <i
                  style={{
                    width: `${Math.max(0, Math.min(100, (game?.lp.me ?? STARTING_LP) / STARTING_LP * 100))}%`,
                    ...(game?.exodiaWinner ? { transition: 'none' } : {})
                  }}
                ></i>
              </div>
              <div className="pinfo__identity">
                <span
                  className="pinfo__name"
                  title={game?.profile?.me?.name || undefined}
                >
                  {game?.profile?.me?.name || '...'}
                </span>
              </div>
            </div>
          </div>
          <div className="hud__spacer"></div>
          <div className="phases" data-js="phases">
            {PHASES.map((phase, index) => <span key={phase.id} className={`phase${(game?.phaseIndex ?? 0) === index ? ' is-active' : ''}`}>{phase.label}</span>)}
          </div>
          <div className="turnflag turnflag--canvas" data-js="turn-flag" role="status" aria-live="polite">
            <TurnBannerFrame />
            <span className="turnflag__text">
              {game?.turn === 'opp' ? '🔴 LƯỢT ĐỐI THỦ' : '🟢 LƯỢT CỦA BẠN'} &nbsp;·&nbsp; Lượt {game?.turnCount ?? 1}
            </span>
            <span className="turnflag__phase" data-js="current-phase">
              GIAI ĐOẠN: {PHASES[game?.phaseIndex]?.label ?? 'ĐANG TẢI'}
            </span>
          </div>
          <div className="hud__spacer"></div>
          <div
            className={`pinfo pinfo--opp pinfo--canvas-hud${game?.turn === 'opp' ? ' is-turn' : ''}${attackDrag?.directTarget ? ' is-direct-attack-target' : ''}`}
            data-js="pinfo-opp"
          >
            <DuelistHudFrame
              side="opp"
              characterId={game?.profile?.opp?.selectedCharacterId || 'npc'}
              avatarUrl={DUEL_CHARACTER_AVATARS[game?.profile?.opp?.selectedCharacterId] || DUEL_AI_AVATAR}
              fallbackInitial="AI"
              isTurn={game?.turn === 'opp'}
              isDirectTarget={Boolean(attackDrag?.directTarget)}
              lpRatio={Math.max(0, Math.min(1, (game?.lp.opp ?? STARTING_LP) / STARTING_LP))}
            />
            <div className="pinfo__body pinfo__body--hud">
              <div className="pinfo__identity">
                <span className="pinfo__name" title={game?.profile?.opp?.name || undefined}>
                  {game?.profile?.opp?.name || 'Đối thủ AI'}
                </span>
              </div>
              <div className="pinfo__stats">
                <span className="pinfo__stat-label">LP:</span>
                <AnimatedLifePoints
                  value={game?.lp.opp ?? STARTING_LP}
                  side="opp"
                  instant={Boolean(game?.exodiaWinner)}
                />
              </div>
              <div
                className="bar bar--hp pinfo__bar pinfo__bar--sr"
                data-js="lpbar-opp"
                role="progressbar"
                aria-label={`LP đối thủ: ${formatLP(game?.lp.opp ?? STARTING_LP)}`}
                aria-valuemin="0"
                aria-valuemax={STARTING_LP}
                aria-valuenow={Math.max(0, Math.min(STARTING_LP, game?.lp.opp ?? STARTING_LP))}
              >
                <i
                  style={{
                    width: `${Math.max(0, Math.min(100, (game?.lp.opp ?? STARTING_LP) / STARTING_LP * 100))}%`,
                    ...(game?.exodiaWinner ? { transition: 'none' } : {})
                  }}
                ></i>
              </div>
            </div>
          </div>
          <div className="duel-top-left-controls">
            <div className="duel-settings-row">
              <button
                type="button"
                className={`duel-hex-btn${settingsMenuOpen ? ' is-open' : ''}`}
                data-js="btn-settings"
                title="Cài đặt"
                aria-expanded={settingsMenuOpen}
                aria-label="Cài đặt"
                onClick={() => setSettingsMenuOpen((prev) => !prev)}
              >
                <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.61-.22l-2.39.96a7.1 7.1 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.61.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94L2.83 14.52a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .61.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.41.48.41h3.84c.23 0 .43-.17.48-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96a.5.5 0 0 0 .61-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"
                  />
                </svg>
              </button>
              <div
                className={`duel-settings-drawer${settingsMenuOpen ? ' is-open' : ''}`}
                role="menu"
                aria-label="Menu cài đặt"
                aria-hidden={!settingsMenuOpen}
              >
                <button
                  type="button"
                  className={`duel-hex-option${musicEnabled ? ' is-on' : ' is-off'}`}
                  role="menuitem"
                  tabIndex={settingsMenuOpen ? 0 : -1}
                  onClick={() => setMusicEnabled((prev) => !prev)}
                >
                  <span className="duel-hex-btn">
                    <span className="duel-hex-btn__state">{musicEnabled ? 'Mở' : 'Tắt'}</span>
                  </span>
                  <span className="duel-hex-option__label">Âm nhạc</span>
                </button>
                <button
                  type="button"
                  className={`duel-hex-option${sfxEnabled ? ' is-on' : ' is-off'}`}
                  role="menuitem"
                  tabIndex={settingsMenuOpen ? 0 : -1}
                  onClick={() => setSfxEnabled((prev) => !prev)}
                >
                  <span className="duel-hex-btn">
                    <span className="duel-hex-btn__state">{sfxEnabled ? 'Mở' : 'Tắt'}</span>
                  </span>
                  <span className="duel-hex-option__label">Âm thanh</span>
                </button>
                <button
                  type="button"
                  className="duel-hex-option duel-hex-option--surrender"
                  role="menuitem"
                  tabIndex={settingsMenuOpen ? 0 : -1}
                  onClick={() => {
                    setSettingsMenuOpen(false);
                    setSurrenderClosing(false);
                    setSurrenderConfirmOpen(true);
                  }}
                >
                  <span className="duel-hex-btn">
                    <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
                      <path
                        fill="currentColor"
                        d="M19 11H9.83l4.58-4.59L13 5l-7 7 7 7 1.41-1.41L9.83 13H19v-2Z"
                      />
                    </svg>
                  </span>
                  <span className="duel-hex-option__label">Chịu thua</span>
                </button>
              </div>
            </div>
            <div className="slot slot--deck duel-top-deck" data-js="deck-opp">
              <span className="slot__deck-art" aria-hidden="true"><CardBack /></span>
              <div>
                BỘ BÀI
                <AnimatedDeckCount
                  value={game?.deck?.opp?.length}
                  hand={game?.hand?.opp}
                  matchId={game?.matchId}
                />
              </div>
            </div>
          </div>
        </header>

        <main ref={boardRef} className={`board${cocosFallback ? ' cocos-fallback' : ''}`}>
          <canvas ref={canvasRef} id="cocosDuelCanvas" width="960" height="640" aria-label="Bàn đấu Cocos2d Canvas"></canvas>
          <div className="cocos-error" data-js="cocos-error" role="status" hidden={!cocosError}>{cocosError}</div>
          <section className="side side--opp">
            {renderSideRail('opp')}
            <div className="side__playmat">
              <div className="side__field">
                <div className="row row--mon">{Array.from({ length: 5 }, (_, index) => renderZone('opp', 'mon', index))}</div>
              </div>
              <div className="side__backrow">
                <div className="row row--st">
                  {Array.from({ length: 5 }, (_, index) => renderZone('opp', 'st', index))}
                  <div
                    className={`zone zone--field field-zone--opp${game?.field?.opp?.fieldZone?.[0] ? ' is-occupied' : ''}`}
                    data-field-zone="opp"
                    data-occupied={game?.field?.opp?.fieldZone?.[0] ? '1' : '0'}
                    data-card-instance-id={game?.field?.opp?.fieldZone?.[0]?.instance_id || undefined}
                    aria-label="Ô Phép Môi Trường đối thủ"
                  >
                    {!game?.field?.opp?.fieldZone?.[0] && <FieldZoneEmblem />}
                    {game?.field?.opp?.fieldZone?.[0] && (
                      <DuelCard
                        card={game.field.opp.fieldZone[0]}
                        size="sm"
                        hidden={Boolean(
                          game.field.opp.fieldZone[0].instance_id
                          && destroyedFieldIds.includes(game.field.opp.fieldZone[0].instance_id)
                        )}
                        animation={
                          game.field.opp.fieldZone[0]._motion?.endsWith('-summon')
                            ? 'summon'
                            : undefined
                        }
                        onClick={() => setPreviewCard(game.field.opp.fieldZone[0])}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
          <div className="midline" aria-hidden="true">
            <MidlineExDivider />
          </div>
          <section className="side side--me">
            <div className="side__playmat">
              <div className="side__field">
                <div className="row row--mon">{Array.from({ length: 5 }, (_, index) => renderZone('me', 'mon', index))}</div>
              </div>
              <div className="side__backrow">
                <div className="row row--st">
                  {Array.from({ length: 5 }, (_, index) => renderZone('me', 'st', index))}
                  <div
                    className={`zone zone--field field-zone--me${game?.field?.me?.fieldZone?.[0] ? ' is-occupied' : ''}${
                      attackDrag?.kind === 'spell-trap-place'
                      && attackDrag?.card?.id === 's-the-seal-of-orichalcos'
                      && !orichalcosActive
                      && !game?.field?.me?.fieldZone?.[0]
                        ? ' is-hover'
                        : ''
                    }${attackDrag?.targetZoneKey === 'me-field-0' ? ' is-attack-target' : ''}`}
                    data-field-zone="me"
                    data-occupied={game?.field?.me?.fieldZone?.[0] ? '1' : '0'}
                    data-card-instance-id={game?.field?.me?.fieldZone?.[0]?.instance_id || undefined}
                    aria-label="Ô Phép Môi Trường của bạn"
                    onClick={() => {
                      const selectedCard = game?.selected != null ? game.hand.me[game.selected] : null;
                      if (selectedCard?.id === 's-the-seal-of-orichalcos' && !game?.field?.me?.fieldZone?.[0]) {
                        playSelectedCard('st', 0);
                      }
                    }}
                  >
                    {!game?.field?.me?.fieldZone?.[0] && <FieldZoneEmblem />}
                    {game?.field?.me?.fieldZone?.[0] && (
                      <DuelCard
                        card={game.field.me.fieldZone[0]}
                        size="sm"
                        hidden={Boolean(
                          game.field.me.fieldZone[0].instance_id
                          && destroyedFieldIds.includes(game.field.me.fieldZone[0].instance_id)
                        )}
                        animation={
                          game.field.me.fieldZone[0]._motion?.endsWith('-summon')
                            ? 'summon'
                            : undefined
                        }
                        onClick={() => setPreviewCard(game.field.me.fieldZone[0])}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
            {renderSideRail('me')}
          </section>
          {kuribohShieldLayerActive && (
            <KuribohShieldOverlay
              boardRef={boardRef}
              monsters={kuribohShieldedMonsters}
              formationKey={kuribohFormationKey}
              impactKey={kuribohImpactKey}
              onFinished={() => setKuribohShieldLayerActive(false)}
            />
          )}
          {attackLockChainLayerActive && (
            <AttackLockChainOverlay
              boardRef={boardRef}
              chains={attackLockedChains}
              onFinished={() => setAttackLockChainLayerActive(false)}
            />
          )}
        </main>

        {zoneViewer && (
          <DuelGraveModal
            zoneViewer={zoneViewer}
            setZoneViewer={setZoneViewer}
            game={game}
            openCardPreview={openCardPreview}
            getDuelCardArtwork={getDuelCardArtwork}
          />
        )}

        <CardDetailDialog
          card={previewCard}
          onClose={() => setPreviewCard(null)}
        />

        {handHoldPreview && createPortal(
          <div className="duel-hand-hold-overlay" aria-hidden="true">
            <div className="duel-hand-hold-stage">
              <div className="duel-hand-hold-card card-detail__preview" ref={handHoldCardRef}>
                <CardFace card={handHoldPreview.card} />
              </div>
              <aside className="duel-hand-hold-skills" ref={handHoldPanelRef}>
                <header className="duel-hand-hold-skills__head">
                  <h4>{handHoldPreview.card?.name || 'Thông tin lá bài'}</h4>
                  <span>Kỹ năng</span>
                </header>
                <div className="duel-hand-hold-skills__body">
                  {(handHoldPreview.card?.skills || []).length ? (
                    handHoldPreview.card.skills.map((skill, skillIndex) => (
                      <article
                        className="duel-hand-hold-skills__item"
                        key={`${skill.name || 'skill'}-${skillIndex}`}
                      >
                        <div className="duel-hand-hold-skills__title">
                          <span className="duel-hand-hold-skills__star">✦</span>
                          <strong>{skill.name || 'Kỹ năng'}</strong>
                        </div>
                        {skill.description && <p>{skill.description}</p>}
                        {Array.isArray(skill.effects) && skill.effects.map((effect, effectIndex) => (
                          <div className="duel-hand-hold-skills__effect" key={`${effect.name}-${effectIndex}`}>
                            <strong>{effect.name}</strong>
                            {effect.condition && <p className="is-condition">{effect.condition}</p>}
                            {effect.description && <p>{effect.description}</p>}
                            {effect.restriction && <p className="is-restriction">{effect.restriction}</p>}
                          </div>
                        ))}
                      </article>
                    ))
                  ) : (
                    <p className="duel-hand-hold-skills__desc">
                      {handHoldPreview.card?.description || 'Không có mô tả kỹ năng.'}
                    </p>
                  )}
                </div>
              </aside>
            </div>
          </div>,
          document.body
        )}

        <div className="hand hand--opponent">
          <div data-js="hand-opp">
            {!!game?.hand.opp.length && (
              <div className="hand__opponent-list" aria-label={`Đối thủ đang giữ ${game.hand.opp.length} lá bài`}>
                {game.hand.opp.map((card, index) => (
                  <DuelCard
                    key={card.instance_id || `${card.id}-${index}`}
                    card={card}
                    size="sm"
                    faceDown
                    animation={card._motion?.endsWith('-draw') ? 'draw' : undefined}
                  />
                ))}
              </div>
            )}
          </div>
        </div>

        <DuelCardPickerModal
          open={game?.pendingEffect?.targetMode === 'valkyrion-tributes'}
          titleId="valkyrion-tributes-title"
          eyebrow="CHIẾN BINH NAM CHÂM"
          title={`Chọn đúng một Alpha, một Beta và một Gamma để Hiến tế (${game?.selectedTargets?.length || 0}/3)`}
          groups={[{
            key: 'valkyrion-tributes',
            items: getValkyrionMaterialCandidates(game || { hand: { me: [] }, field: { me: { mon: [] } } }).map(({ card, zone }) => {
              const selected = game.selectedTargets.includes(card.instance_id);
              const duplicateTypeSelected = hasValkyrionMaterialTypeSelected(
                game,
                game.selectedTargets,
                card.id
              );
              return {
                key: card.instance_id,
                card,
                selected,
                disabled: !selected && (
                  game.selectedTargets.length >= VALKYRION_MATERIAL_IDS.length
                  || duplicateTypeSelected
                ),
                badge: zone === 'hand' ? 'Trên tay' : 'Trên sân',
                onSelect: () => dispatch({
                  type: 'uiToggleTarget',
                  instanceId: card.instance_id
                })
              };
            })
          }]}
          confirmLabel="Triệu hồi Chiến Binh Kim Loại"
          confirmDisabled={
            !hasCompleteValkyrionMaterialSet(game, game?.selectedTargets || [])
            || !hasValkyrionSummonSpaceForSelection(game, game?.selectedTargets || [])
          }
          onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
          secondaryLabel="Hủy"
          onSecondary={() => handleAction({ type: 'cancelEffect' })}
          getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
        />

        {!game?.busy && game?.pendingEffect?.targetMode?.startsWith('grave-') && (() => {
          const targetMode = game.pendingEffect.targetMode;
          const graveChoices = getPendingGraveChoices(game);
          const isMultiSelect = [
            'grave-any',
            'grave-valkyrion',
            'grave-chaos-emperor',
            'grave-levianeer'
          ].includes(targetMode);
          const maxTargets = targetMode === 'grave-any'
            ? 5
            : targetMode === 'grave-chaos-emperor' || targetMode === 'grave-levianeer'
              ? 2
              : targetMode === 'grave-valkyrion'
                ? VALKYRION_MATERIAL_IDS.length
                : 1;
          const eyebrow = game.pendingEffect.card?.name
            ? game.pendingEffect.card.name.toUpperCase()
            : 'MỘ BÀI';
          const title = targetMode === 'grave-any'
            ? `Chọn tối đa 5 lá trong Mộ (${game.selectedTargets.length}/5)`
            : targetMode === 'grave-valkyrion'
              ? `Chọn một Alpha, một Beta và một Gamma trong Mộ (${game.selectedTargets.length}/3)`
              : targetMode === 'grave-chaos-emperor'
                ? `Chọn một quái thú ÁNH SÁNG và một quái thú BÓNG TỐI (${game.selectedTargets.length}/2)`
                : targetMode === 'grave-levianeer'
                  ? `Chọn hai quái thú ÁNH SÁNG và/hoặc BÓNG TỐI (${game.selectedTargets.length}/2)`
                  : targetMode === 'grave-opponent-any'
                    ? 'Chọn 1 lá trong Mộ đối thủ'
                    : targetMode === 'grave-own-spell'
                      ? 'Chọn 1 Lá Phép trong Mộ của bạn'
                      : targetMode === 'grave-white-stone'
                        ? 'Chọn 1 Rồng Trắng Mắt Xanh trong Mộ của bạn'
                        : targetMode === 'grave-own-any'
                          ? 'Chọn 1 lá bài trong Mộ của bạn'
                          : 'Chọn quái thú trong Mộ';
          const toGroupItems = (entries) => entries.map(({ card, owner, index }) => {
            const selected = game.selectedTargets.includes(card.instance_id);
            const duplicateValkyrionMaterial = targetMode === 'grave-valkyrion'
              && hasGraveValkyrionMaterialTypeSelected(game, game.selectedTargets, card.id);
            const duplicateChaosEmperorAttribute = targetMode === 'grave-chaos-emperor'
              && hasChaosEmperorAttributeSelected(
                game,
                game.selectedTargets,
                String(card.attribute || '').toUpperCase()
              );
            return {
              key: `${owner}-${card.instance_id || card.id}-${index}`,
              card,
              selected,
              disabled: isMultiSelect && !selected && (
                game.selectedTargets.length >= maxTargets
                || duplicateValkyrionMaterial
                || duplicateChaosEmperorAttribute
              ),
              ariaLabel: `${owner === 'me' ? 'Mộ của bạn' : 'Mộ đối thủ'} — ${card.name}`,
              onSelect: () => dispatch({
                type: 'uiToggleTarget',
                instanceId: card.instance_id
              })
            };
          });
          const myEntries = graveChoices.filter((entry) => entry.owner === 'me');
          const oppEntries = graveChoices.filter((entry) => entry.owner === 'opp');
          const groups = [
            ...(oppEntries.length ? [{ key: 'opp', label: 'Mộ đối thủ', items: toGroupItems(oppEntries) }] : []),
            ...(myEntries.length ? [{ key: 'me', label: 'Mộ của bạn', items: toGroupItems(myEntries) }] : [])
          ];
          const confirmDisabled = game.busy || (
            targetMode === 'grave-valkyrion'
              ? !hasCompleteGraveValkyrionMaterialSet(game, game.selectedTargets)
              : targetMode === 'grave-chaos-emperor'
                ? !hasCompleteChaosEmperorMaterialSet(game, game.selectedTargets)
                : targetMode === 'grave-levianeer'
                  ? !hasCompleteLevianeerMaterialSet(game, game.selectedTargets)
                  : game.selectedTargets.length < 1
          );
          const confirmLabel = targetMode === 'grave-valkyrion'
            ? `Tách hợp thể (${game.selectedTargets.length}/3)`
            : targetMode === 'grave-chaos-emperor'
              ? `Triệu hồi ${game.pendingEffect.card?.name || 'quái thú'} (${game.selectedTargets.length}/2)`
              : targetMode === 'grave-levianeer'
                ? `Triệu hồi Levianeer (${game.selectedTargets.length}/2)`
                : 'OK';
          return (
            <DuelCardPickerModal
              open
              titleId="grave-picker-title"
              eyebrow={eyebrow}
              title={title}
              groups={groups}
              emptyText="Không có mục tiêu hợp lệ trong Mộ."
              wide={oppEntries.length > 0 && myEntries.length > 0}
              confirmLabel={confirmLabel}
              confirmDisabled={confirmDisabled}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              secondaryLabel={!game.pendingDecision ? 'Hủy' : ''}
              onSecondary={!game.pendingDecision ? () => handleAction({ type: 'cancelEffect' }) : undefined}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            />
          );
        })()}

        {!game?.busy && [
          'deck-own-spell',
          'deck-or-hand-blue-eyes-summon',
          'hand-deck-grave-blue-eyes',
          'mana-dark-magician-girl-summon'
        ].includes(game?.pendingEffect?.targetMode) && (() => {
          const targetMode = game.pendingEffect.targetMode;
          const canSkip = (game.pendingDecision?.min_count ?? 0) === 0;
          const eyebrow = game.pendingEffect.card?.name
            ? game.pendingEffect.card.name.toUpperCase()
            : 'HIỆU ỨNG TÌM BÀI';
          const title = targetMode === 'mana-dark-magician-girl-summon'
            ? 'Thần Quan Mana: bạn có thể Triệu hồi Đặc biệt 1 Nữ Phù Thủy Bóng Đêm từ tay, Bộ bài hoặc Mộ'
            : targetMode === 'hand-deck-grave-blue-eyes'
              ? game.pendingDecision.effect_id === 'attack_summon'
                ? 'Thiếu Nữ Mắt Xanh: có thể Triệu hồi Đặc biệt 1 Rồng Trắng Mắt Xanh từ tay, Bộ bài hoặc Mộ'
                : 'Thiếu Nữ Mắt Xanh: Triệu hồi Đặc biệt 1 Rồng Trắng Mắt Xanh từ tay, Bộ bài hoặc Mộ'
              : targetMode === 'deck-or-hand-blue-eyes-summon'
                ? 'Bạch Thạch Cổ Đại: bạn có thể Triệu hồi Đặc biệt 1 Rồng Trắng Mắt Xanh từ Bộ bài hoặc tay'
                : 'Mèo Ma Thuật: bạn có thể thêm 1 Lá Phép từ Bộ bài lên tay';
          const zoneBadgeLabel = (zone) => (
            zone === 'hand'
              ? 'Trên tay'
              : zone === 'graveyard'
                ? 'Trong Mộ'
                : zone === 'deck'
                  ? 'Trong Bộ bài'
                  : zone === 'banished'
                    ? 'Bị loại bỏ'
                    : ''
          );
          const items = (game.pendingDecision?.eligible_cards || []).map((card) => {
            const selected = game.selectedTargets.includes(card.instance_id);
            const badge = zoneBadgeLabel(card.zone);
            return {
              key: card.instance_id,
              card,
              selected,
              badge,
              ariaLabel: badge ? `${card.name} — ${badge}` : card.name,
              onSelect: () => dispatch({
                type: 'uiToggleTarget',
                instanceId: card.instance_id
              })
            };
          });
          const confirmLabel = ['deck-or-hand-blue-eyes-summon', 'hand-deck-grave-blue-eyes', 'mana-dark-magician-girl-summon'].includes(targetMode)
            ? 'Triệu hồi Đặc biệt'
            : 'Thêm Lá Phép lên tay';
          return (
            <DuelCardPickerModal
              open
              titleId="deck-picker-title"
              eyebrow={eyebrow}
              title={title}
              groups={[{ key: 'eligible', items }]}
              confirmLabel={confirmLabel}
              confirmDisabled={!game.selectedTargets.length}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              secondaryLabel={canSkip ? 'Bỏ qua hiệu ứng' : ''}
              onSecondary={canSkip ? () => handleAction({ type: 'resolveSelectedEffect', targetInstanceIds: [] }) : undefined}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            />
          );
        })()}

        {!game?.busy
          && game?.pendingDecision?.type === 'select_field_cards'
          && (
            (
              game.pendingDecision.effect_card_id === 's-emergency-provisions'
              && game.pendingDecision.target_mode === 'field-spell-trap'
            )
            || (
              game.pendingDecision.effect_card_id === 's-twin-twisters'
              && game.pendingDecision.target_mode === 'field-opponent-spell-trap'
            )
            || (
              game.pendingDecision.effect_card_id === 's-dicephoon'
              && ['field-opponent-spell-trap', 'field-opponent-monster'].includes(
                game.pendingDecision.target_mode
              )
            )
          )
          && (() => {
            const isTwinTwisters = game.pendingDecision.effect_card_id === 's-twin-twisters';
            const isDicephoon = game.pendingDecision.effect_card_id === 's-dicephoon';
            const isOpponentMonsterTarget = game.pendingDecision.target_mode === 'field-opponent-monster';
            const eligibleIds = game.pendingDecision.eligible_target_instance_ids;
            const sourceId = game.pendingDecision.source_instance_id;
            const filterEligible = (cards) => cards
              .map((card, index) => ({ card, index }))
              .filter(({ card }) => (
                card?.instance_id
                && card.instance_id !== sourceId
                && (!Array.isArray(eligibleIds) || eligibleIds.includes(card.instance_id))
              ));
            const opponentTargets = filterEligible(
              isOpponentMonsterTarget ? game.field.opp.mon : game.field.opp.st
            );
            const playerSpellTraps = (isTwinTwisters || isDicephoon)
              ? []
              : filterEligible(game.field.me.st);
            const rawMinCount = game.pendingDecision.min_count ?? 1;
            const rawMaxCount = game.pendingDecision.max_count ?? rawMinCount;
            const totalEligibleCount = opponentTargets.length + playerSpellTraps.length;
            const maxCount = totalEligibleCount > 0
              ? Math.min(rawMaxCount, totalEligibleCount)
              : rawMaxCount;
            const minCount = Math.min(rawMinCount, maxCount);
            const diceRoll = game.pendingDecision.dice_roll ?? (isDicephoon ? game.lastDiceRoll?.value : undefined);
            const isReady = (
              game.selectedTargets.length >= minCount
              && game.selectedTargets.length <= maxCount
            );
            const renderGroup = (title, ownerSide, items) => {
              if (!items.length) return null;
              const fallbackTargetLabel = isOpponentMonsterTarget ? 'Quái thú úp' : 'Phép/Bẫy úp';
              return (
                <div className="duel-emergency-provisions-group">
                  {title && <span className="duel-emergency-provisions-group__label">{title}</span>}
                  <div className="duel-night-assailant-popup__cards">
                    {items.map(({ card, index }) => {
                      const selected = game.selectedTargets.includes(card.instance_id);
                      const isFaceDown = Boolean(card.faceDown);
                      const displayLabel = isFaceDown
                        ? ownerSide === 'me'
                          ? `${card.name || fallbackTargetLabel} (Úp)`
                          : `${fallbackTargetLabel} (Ô ${index + 1})`
                        : card.name;
                      const faceCard = isOpponentMonsterTarget && !card.monsterType
                        ? { ...card, monsterType: 'Thường' }
                        : card;
                      return (
                        <button
                          type="button"
                          key={card.instance_id || `${ownerSide}-${isOpponentMonsterTarget ? 'mon' : 'st'}-${index}`}
                          className={[
                            'duel-night-assailant-popup__card',
                            selected ? 'is-selected' : ''
                          ].filter(Boolean).join(' ')}
                          disabled={game.busy}
                          aria-label={displayLabel}
                          title={displayLabel}
                          onClick={() => dispatch({
                            type: 'uiToggleTarget',
                            instanceId: card.instance_id
                          })}
                          aria-pressed={selected}
                        >
                          <div className="duel-night-assailant-popup__card-frame">
                            {isFaceDown ? (
                              <div
                                className="card card--back duel-night-assailant-popup__card-back"
                                aria-label={displayLabel}
                              >
                                <CardBack />
                              </div>
                            ) : (
                              <CardFace
                                card={faceCard}
                                className="duel-card-face duel-night-assailant-popup__card-face"
                                fallbackImage={getDuelCardArtwork(card).fallback}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            };
            const titleId = isTwinTwisters
              ? 'twin-twisters-title'
              : isDicephoon
                ? 'dicephoon-title'
                : 'emergency-provisions-title';
            const eyebrowText = isTwinTwisters
              ? 'SONG BÃO'
              : isDicephoon
                ? Number.isInteger(diceRoll)
                  ? `XÚC XẮC SẤM SÉT · XÚC XẮC: ${diceRoll}`
                  : 'XÚC XẮC SẤM SÉT'
                : Number.isInteger(diceRoll)
                  ? `THỨC ĂN DỰ PHÒNG · XÚC XẮC: ${diceRoll}`
                  : 'THỨC ĂN DỰ PHÒNG';
            const titleText = isTwinTwisters
              ? maxCount > minCount
                ? `Chọn ${minCount}–${maxCount} lá Phép/Bẫy của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                : `Chọn ${minCount} lá Phép/Bẫy của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
              : isDicephoon
                ? isOpponentMonsterTarget
                  ? maxCount > minCount
                    ? `Chọn ${minCount}–${maxCount} quái thú của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                    : `Chọn ${minCount} quái thú của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                  : `Chọn ${minCount} lá Phép/Bẫy của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                : `Chọn ${maxCount} lá Phép/Bẫy gửi vào Mộ (${game.selectedTargets.length}/${maxCount})`;
            return createPortal(
              <div className="duel-night-assailant-overlay">
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  className="duel-night-assailant-popup duel-emergency-provisions-popup"
                >
                  <span className="duel-night-assailant-popup__eyebrow">
                    {eyebrowText}
                  </span>
                  <h2 id={titleId} className="duel-night-assailant-popup__title">
                    {titleText}
                  </h2>
                  <div className="duel-emergency-provisions-groups">
                    {renderGroup(
                      (isTwinTwisters || isDicephoon) ? '' : 'Bài Phép/Bẫy của Đối thủ',
                      'opp',
                      opponentTargets
                    )}
                    {renderGroup('Bài Phép/Bẫy của Bạn', 'me', playerSpellTraps)}
                  </div>
                  <button
                    type="button"
                    className={`btn btn--sm duel-night-assailant-popup__confirm${isReady ? ' btn--gold' : ''}`}
                    disabled={game.busy || !isReady}
                    onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
                  >
                    OK
                  </button>
                </section>
              </div>,
              document.body
            );
          })()}

        {!game?.busy
          && (() => {
            const isNightAssailantPopup = Boolean(
              game?.pendingDecision?.type === 'select_field_cards'
              && game.pendingDecision.effect_card_id === 'm-night-assailant'
              && game.pendingDecision.target_mode === 'field-opponent-monster'
            );
            const isCrassClownPopup = Boolean(
              game?.pendingDecision?.type === 'select_field_cards'
              && game.pendingDecision.effect_card_id === 'm-crass-clown'
              && game.pendingDecision.target_mode === 'field-opponent-monster'
            );
            const isBlsPopup = Boolean(
              !isNightAssailantPopup
              && !isCrassClownPopup
              && game?.pendingEffect?.targetMode === 'field-bls-opponent-monster'
            );
            if (!isNightAssailantPopup && !isCrassClownPopup && !isBlsPopup) return null;
            return createPortal(
              <div className="duel-night-assailant-overlay">
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="night-assailant-title"
                  className="duel-night-assailant-popup"
                >
                  <span className="duel-night-assailant-popup__eyebrow">
                    {isBlsPopup
                      ? 'CHIẾN BINH GIÁP ĐEN'
                      : isCrassClownPopup
                        ? 'CHÚ HỀ MA QUÁI'
                        : 'KẺ TẤN CÔNG BÓNG ĐÊM'}
                  </span>
                  <h2 id="night-assailant-title" className="duel-night-assailant-popup__title">
                    {isBlsPopup
                      ? 'Chọn 1 quái thú trên sân đối thủ để loại bỏ'
                      : isCrassClownPopup
                        ? 'Chọn 1 quái thú trên sân đối thủ để trả về tay'
                        : 'Chọn 1 quái thú đối thủ để phá hủy'}
                  </h2>
                  <div className="duel-night-assailant-popup__cards">
                    {game.field.opp.mon.map((card, index) => {
                      if (!card) return null;
                      const selected = game.selectedTargets.includes(card.instance_id);
                      return (
                        <button
                          type="button"
                          key={card.instance_id || `${card.id}-${index}`}
                          className={[
                            'duel-night-assailant-popup__card',
                            selected ? 'is-selected' : ''
                          ].filter(Boolean).join(' ')}
                          disabled={game.busy}
                          aria-label={card.faceDown ? `Quái thú úp (Ô ${index + 1})` : card.name}
                          title={card.faceDown ? `Quái thú úp (Ô ${index + 1})` : card.name}
                          onClick={() => dispatch({
                            type: 'uiToggleTarget',
                            instanceId: card.instance_id
                          })}
                          aria-pressed={selected}
                        >
                          <div className="duel-night-assailant-popup__card-frame">
                            {card.faceDown ? (
                              <div
                                className="card card--back duel-night-assailant-popup__card-back"
                                aria-label={`Quái thú úp (Ô ${index + 1})`}
                              >
                                <CardBack />
                              </div>
                            ) : (
                              <CardFace
                                card={card.monsterType ? card : { ...card, monsterType: 'Thường' }}
                                className="duel-card-face duel-night-assailant-popup__card-face"
                                fallbackImage={getDuelCardArtwork(card).fallback}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="duel-night-assailant-popup__actions">
                    <button
                      type="button"
                      className={`btn btn--sm duel-night-assailant-popup__confirm${game.selectedTargets.length === 1 ? ' btn--gold' : ''}`}
                      disabled={game.busy || game.selectedTargets.length !== 1}
                      onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
                    >
                      OK
                    </button>
                    {isBlsPopup && (
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={game.busy}
                        onClick={() => handleAction({ type: 'cancelEffect' })}
                      >
                        Hủy
                      </button>
                    )}
                  </div>
                </section>
              </div>,
              document.body
            );
          })()}

        {!game?.busy && lavaGolemPrompt && (() => {
          const oppMonsters = (game?.field?.opp?.mon || [])
            .map((card, index) => ({ card, index }))
            .filter(({ card }) => Boolean(card?.instance_id));
          if (oppMonsters.length < 2) return null;
          const isReady = lavaGolemSelectedIds.length === 2;
          return createPortal(
            <div className="duel-night-assailant-overlay">
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="lava-golem-tribute-title"
                className="duel-night-assailant-popup"
              >
                <span className="duel-night-assailant-popup__eyebrow">
                  NGƯỜI ĐÁ DUNG NHAM
                </span>
                <h2 id="lava-golem-tribute-title" className="duel-night-assailant-popup__title">
                  Chọn 2 quái thú đối thủ để Hiến tế ({lavaGolemSelectedIds.length}/2)
                </h2>
                <div className="duel-night-assailant-popup__cards">
                  {oppMonsters.map(({ card, index }) => {
                    const selected = lavaGolemSelectedIds.includes(card.instance_id);
                    const displayLabel = card.faceDown ? `Quái thú úp (Ô ${index + 1})` : card.name;
                    return (
                      <button
                        type="button"
                        key={card.instance_id || `lava-opp-${index}`}
                        className={[
                          'duel-night-assailant-popup__card',
                          selected ? 'is-selected' : ''
                        ].filter(Boolean).join(' ')}
                        disabled={game.busy}
                        aria-label={displayLabel}
                        title={displayLabel}
                        aria-pressed={selected}
                        onClick={() => setLavaGolemSelectedIds((prev) => (
                          prev.includes(card.instance_id)
                            ? prev.filter((id) => id !== card.instance_id)
                            : prev.length >= 2
                              ? prev
                              : [...prev, card.instance_id]
                        ))}
                      >
                        <div className="duel-night-assailant-popup__card-frame">
                          {card.faceDown ? (
                            <div
                              className="card card--back duel-night-assailant-popup__card-back"
                              aria-label={displayLabel}
                            >
                              <CardBack />
                            </div>
                          ) : (
                            <CardFace
                              card={card.monsterType ? card : { ...card, monsterType: 'Thường' }}
                              className="duel-card-face duel-night-assailant-popup__card-face"
                              fallbackImage={getDuelCardArtwork(card).fallback}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="duel-night-assailant-popup__actions">
                  <button
                    type="button"
                    className={`btn btn--sm duel-night-assailant-popup__confirm${isReady ? ' btn--gold' : ''}`}
                    disabled={game.busy || !isReady}
                    onClick={() => {
                      const sourceInstanceId = lavaGolemPrompt.sourceInstanceId;
                      const tributeIds = lavaGolemSelectedIds.slice(0, 2);
                      setLavaGolemPrompt(null);
                      setLavaGolemSelectedIds([]);
                      sendServerAction({
                        type: 'special_summon_lava_golem',
                        source_instance_id: sourceInstanceId,
                        tribute_instance_ids: tributeIds
                      });
                    }}
                  >
                    OK
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={game.busy}
                    onClick={() => {
                      setLavaGolemPrompt(null);
                      setLavaGolemSelectedIds([]);
                    }}
                  >
                    Hủy
                  </button>
                </div>
              </section>
            </div>,
            document.body
          );
        })()}

        {!game?.busy && chaosEmperorConfirmSourceId && createPortal(
          <div className="duel-night-assailant-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="chaos-emperor-confirm-title"
              className="duel-night-assailant-popup"
            >
              <span className="duel-night-assailant-popup__eyebrow">
                CHÚA RỒNG HÙNG MẠNH
              </span>
              <h2 id="chaos-emperor-confirm-title" className="duel-night-assailant-popup__title">
                Bạn có muốn kích hoạt hiệu ứng
              </h2>
              <div className="duel-night-assailant-popup__actions">
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                  disabled={game.busy}
                  onClick={() => {
                    const sourceId = chaosEmperorConfirmSourceId;
                    setChaosEmperorConfirmSourceId(null);
                    activateEffect(sourceId);
                  }}
                >
                  OK
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={game.busy}
                  onClick={() => setChaosEmperorConfirmSourceId(null)}
                >
                  Hủy
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

        {game?.pendingDecision?.type === 'nibelung_draw_offer' && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chiếc Nhẫn Của Nibelung - Rút bài"
            style={{
              position: 'fixed',
              zIndex: 1000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 8,
              maxWidth: 'min(90vw, 460px)',
              padding: 16,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 8
            }}
          >
            <strong>Chiếc Nhẫn Của Nibelung</strong>
            <span>
              Bạn có muốn rút {game.pendingDecision.max_draw || 5} lá bài từ Bộ bài không?
            </span>
            <button
              className="btn btn--sm"
              disabled={game.busy}
              onClick={() => sendServerAction({ type: 'nibelung_draw_accept' })}
            >
              Rút {game.pendingDecision.max_draw || 5} lá
            </button>
            <button
              className="btn btn--sm"
              disabled={game.busy}
              onClick={() => sendServerAction({ type: 'nibelung_draw_decline' })}
            >
              Không rút
            </button>
          </div>
        )}

        {!game?.busy && game?.pendingDecision?.type === 'nibelung_draw_discard' && (() => {
          const drawnMonsterCandidates = (game.pendingDecision.eligible_cards || []).filter(Boolean);
          return (
            <DuelCardPickerModal
              open
              titleId="nibelung-draw-discard-title"
              eyebrow="CHIẾC NHẪN CỦA NIBELUNG"
              title="Bạn vừa rút trúng 2 Quái Thú. Chọn 1 lá để bỏ vào Mộ"
              groups={[{
                key: 'nibelung-drawn-monsters',
                items: drawnMonsterCandidates.map((card) => ({
                  key: card.instance_id,
                  card,
                  selected: nibelungDrawSelection.includes(card.instance_id),
                  onSelect: () => setNibelungDrawSelection([card.instance_id])
                }))
              }]}
              confirmLabel="OK"
              confirmDisabled={nibelungDrawSelection.length !== 1}
              onConfirm={() => {
                const chosenId = nibelungDrawSelection[0];
                if (!chosenId) return;
                setNibelungDrawSelection([]);
                sendServerAction({
                  type: 'complete_discard',
                  instance_ids: [chosenId]
                });
              }}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            />
          );
        })()}

        {game?.pendingDecision?.type === 'maiden_attack' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thiếu Nữ Mắt Xanh bị chọn làm mục tiêu tấn công"
            style={{
              position: 'fixed',
              zIndex: 1000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 8,
              maxWidth: 'min(90vw, 460px)',
              padding: 16,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 8
            }}
          >
            <strong>
              Thiếu Nữ Mắt Xanh bị chọn làm mục tiêu tấn công. Bạn có thể ngăn đòn tấn công và đổi tư thế chiến đấu.
            </strong>
            <button
              className="btn btn--sm"
              disabled={game.busy}
              onClick={() => handleAction({ type: 'maidenAttackEffect' })}
            >
              Ngăn đòn tấn công và đổi tư thế
            </button>
            <button
              className="btn btn--sm"
              disabled={game.busy}
              onClick={() => handleAction({ type: 'skipMaidenAttackEffect' })}
            >
              Bỏ qua hiệu ứng
            </button>
          </div>
        )}

        {game?.pendingDecision?.type === 'ordeal_traveler_guess' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Đoán loại bài cho Thử Thách Kẻ Du Hành"
            style={{
              position: 'fixed',
              zIndex: 1000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 8,
              maxWidth: 'min(90vw, 460px)',
              padding: 16,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 8
            }}
          >
            <strong>Thử Thách Kẻ Du Hành</strong>
            <span>Một lá trên tay đối thủ đã được chọn ngẫu nhiên. Hãy đoán loại bài:</span>
            {[
              ['monster', 'Quái thú'],
              ['spell', 'Phép'],
              ['trap', 'Bẫy']
            ].map(([guess, label]) => (
              <button
                key={guess}
                className="btn btn--sm"
                disabled={game.busy}
                onClick={() => sendServerAction({
                  type: 'complete_ordeal_traveler_guess',
                  guess
                })}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {game?.pendingDecision?.type === 'cloning_offer' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Kích hoạt Nhân Bản Quái Thú"
            style={{
              position: 'fixed',
              zIndex: 1000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 8,
              maxWidth: 'min(90vw, 460px)',
              padding: 16,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 8
            }}
          >
            <strong>Đối thủ vừa Triệu hồi {game.pendingDecision.target_name} ngửa.</strong>
            <span>
              Bạn có thể kích hoạt Nhân Bản Quái Thú để Triệu hồi Clone Token có cùng Loại, Thuộc tính, Cấp, ATK và DEF ban đầu.
            </span>
            <button
              className="btn btn--sm"
              disabled={game.busy}
              onClick={() => handleAction({ type: 'activateCloning' })}
            >
              Kích hoạt Nhân Bản Quái Thú
            </button>
            <button
              className="btn btn--sm"
              disabled={game.busy}
              onClick={() => handleAction({ type: 'skipCloning' })}
            >
              Bỏ qua
            </button>
          </div>
        )}

        {!game?.busy && game?.pendingEffect?.targetMode === 'hand-spellcaster' && (() => {
          const spellcasterCandidates = (game.hand?.me || []).filter((card) => (
            card
            && ['monster', 'fusion'].includes(String(card.category || card.type || '').toLowerCase())
            && /spellcaster|phù thủy/i.test(card.race || card.monsterType || '')
          ));
          return (
            <DuelCardPickerModal
              open
              titleId="hand-spellcaster-picker-title"
              eyebrow="QUAN TÀI CỦA PHÙ THỦY"
              title="Chọn 1 Phù thủy trên tay để Triệu hồi Đặc biệt"
              groups={[{
                key: 'hand-spellcasters',
                items: spellcasterCandidates.map((card) => ({
                  key: card.instance_id,
                  card,
                  selected: game.selectedTargets.includes(card.instance_id),
                  onSelect: () => dispatch({
                    type: 'uiToggleTarget',
                    instanceId: card.instance_id
                  })
                }))
              }]}
              confirmLabel="Triệu hồi Đặc biệt"
              confirmDisabled={game.selectedTargets.length < 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              secondaryLabel={!game.pendingDecision ? 'Hủy' : ''}
              onSecondary={!game.pendingDecision ? () => handleAction({ type: 'cancelEffect' }) : undefined}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            />
          );
        })()}

        {['field-spell-trap', 'field-opponent-spell-trap', 'field-card', 'field-card-any', 'field-opponent-monster', 'clone-dragon-field-monster'].includes(game?.pendingEffect?.targetMode)
          && !DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect.targetMode)
          && !['m-night-assailant', 'm-crass-clown', 's-emergency-provisions', 's-twin-twisters', 's-dicephoon'].includes(
            game.pendingDecision?.effect_card_id
          )
          && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={
              game.pendingEffect.targetMode === 'clone-dragon-field-monster'
                ? 'Chọn một quái thú ngửa để Rồng Vô Tính sao chép hoặc bỏ qua'
                : game.pendingEffect.targetMode === 'hand-spellcaster'
                ? 'Chọn một Phù thủy trên tay để Triệu hồi Đặc biệt'
                : game.pendingEffect.targetMode === 'field-opponent-monster'
                  ? game.pendingEffect.card?.id === 'm-night-assailant'
                    ? 'Chọn một quái thú trên sân đối thủ để Kẻ Tấn Công Bóng Đêm phá hủy'
                    : game.pendingEffect.card?.id === 's-magical-dimension'
                    ? 'Chọn một quái thú trên sân đối thủ để phá hủy'
                    : game.pendingEffect.card?.id === 'm-blue-eyes-alternative-white-dragon'
                      ? 'Chọn một quái thú đối thủ để Rồng Trắng Mắt Xanh Thay Thế phá hủy'
                      : 'Chọn một quái thú trên sân đối thủ'
                : game.pendingEffect.targetMode === 'field-opponent-spell-trap'
                  ? 'Chọn tối đa hai Lá Phép/Bẫy của đối thủ'
                : game.pendingEffect.targetMode === 'field-card'
                  ? game.pendingEffect.card?.id === 'm-y-dragon-head'
                    ? 'Chọn ĐẠI BÁC Cannon X ngửa bạn điều khiển'
                    : game.pendingEffect.card?.id === 'm-z-metal-tank'
                      ? 'Chọn ĐẠI BÁC Cannon X hoặc Rồng Chữ Y ngửa bạn điều khiển'
                    : 'Chọn một lá bài trên sân đối thủ'
                  : game.pendingEffect.targetMode === 'field-card-any'
                      ? game.pendingEffect.card?.id === 'm-chaos-dragon-levianeer'
                        ? 'Chọn tối đa hai lá bài trên sân cho Levianeer'
                        : 'Chọn một lá bài trên sân'
                    : 'Chọn tối đa hai lá Phép hoặc Bẫy trên sân'
            }
            style={{
              position: 'fixed',
              zIndex: 1000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 8,
              maxWidth: 'min(90vw, 460px)',
              padding: 16,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 8
            }}
          >
            <strong>
              {game.pendingEffect.targetMode === 'clone-dragon-field-monster'
                ? 'Rồng Vô Tính: chọn quái thú ngửa có hiệu ứng được hỗ trợ để sao chép và Triệu hồi Đặc biệt, hoặc bỏ qua'
                : game.pendingEffect.targetMode === 'hand-spellcaster'
                ? 'Quan Tài Của Phù Thủy: chọn 1 Phù thủy trên tay để Triệu hồi Đặc biệt'
                : game.pendingEffect.targetMode === 'field-opponent-monster'
                  ? game.pendingEffect.card?.id === 'm-night-assailant'
                    ? 'Kẻ Tấn Công Bóng Đêm: chọn 1 quái thú đối thủ để phá hủy'
                    : game.pendingEffect.card?.id === 's-magical-dimension'
                    ? 'Quan Tài Của Phù Thủy: chọn 1 quái thú đối thủ để phá hủy'
                    : game.pendingEffect.card?.id === 'm-blue-eyes-alternative-white-dragon'
                      ? 'Rồng Trắng Mắt Xanh Thay Thế: chọn 1 quái thú đối thủ để phá hủy'
                      : 'Chú Hề Ma Quái: chọn 1 quái thú đối thủ để trả về tay chủ sở hữu'
                : game.pendingEffect.targetMode === 'field-card'
                  ? game.pendingEffect.card?.id === 'm-y-dragon-head'
                    ? 'Rồng Chữ Y: chọn ĐẠI BÁC Cannon X ngửa bạn điều khiển'
                    : game.pendingEffect.card?.id === 'm-z-metal-tank'
                      ? 'Xe Tăng Bọc Thép Z: chọn Cannon X hoặc Rồng Chữ Y ngửa bạn điều khiển'
                      : 'Monarch Bóng Tối: chọn 1 lá của đối thủ để loại bỏ'
                  : game.pendingEffect.targetMode === 'field-card-any'
                      ? game.pendingEffect.card?.id === 'm-chaos-dragon-levianeer'
                        ? 'Levianeer: chọn tối đa 2 lá trên sân để phá hủy (có thể bỏ qua)'
                        : 'Ryko: chọn 1 lá trên sân để phá hủy'
                    : game.pendingEffect.card?.id === 't-heavy-storm-duster'
                      ? 'Cơn Bão Lớn: chọn 1 hoặc 2 Lá Phép/Bẫy trên sân'
                      : 'Chọn tối đa 2 lá Phép/Bẫy trên sân'}
            </strong>
            <span aria-live="polite">
              Đã chọn {game.selectedTargets.length}/{game.pendingEffect.maxTargets}.
              {game.pendingEffect.minTargets === 0 ? ' Có thể bỏ qua.' : ''}
            </span>
            <button
              className="btn btn--sm"
              disabled={game.selectedTargets.length < game.pendingEffect.minTargets}
              onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
            >
              {game.selectedTargets.length
                ? `Xác nhận ${game.selectedTargets.length} mục tiêu`
                : 'Bỏ qua hiệu ứng'}
            </button>
            {!game.pendingDecision && (
              <button
                className="btn btn--sm"
                onClick={() => handleAction({ type: 'cancelEffect' })}
              >
                Hủy chọn mục tiêu
              </button>
            )}
          </div>
        )}

        <section className="hud hud--bottom">
          {attackWarningBubble && (
            <EffectPromptSpeechBubble
              wrapRef={wrapRef}
              sourceInstanceId={attackWarningBubble.sourceInstanceId}
              viewportSize={viewportSize}
              forceTop
              fading={attackWarningBubble.fading}
              ariaLive="polite"
            >
              {attackWarningBubble.message}
            </EffectPromptSpeechBubble>
          )}
          {game?.pendingEffect
            && game.effectMode === 'targeted-effect'
            && game.pendingEffect.card?.id !== 's-dicephoon'
            && game.pendingDecision?.effect_card_id !== 's-dicephoon'
            && game.pendingEffect.card?.id !== 's-emergency-provisions'
            && game.pendingEffect.card?.id !== 's-twin-twisters'
            && game.pendingDecision?.effect_card_id !== 's-twin-twisters'
            && game.pendingEffect.card?.id !== 'm-night-assailant'
            && game.pendingDecision?.effect_card_id !== 'm-night-assailant'
            && game.pendingEffect.card?.id !== 'm-crass-clown'
            && game.pendingDecision?.effect_card_id !== 'm-crass-clown'
            && DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect.targetMode) && (
            <EffectPromptSpeechBubble
              wrapRef={wrapRef}
              sourceInstanceId={game.pendingEffect.sourceInstanceId}
              viewportSize={viewportSize}
              ariaLive="polite"
            >
              Kéo lá {game.pendingEffect.card?.name || 'hiệu ứng'} đến mục tiêu.
              {' '}Đã chọn {game.selectedTargets.length}/{game.pendingEffect.maxTargets ?? 'nhiều nhất'}.
              {game.selectedTargets.length > 0
                && (
                  !Number.isInteger(game.pendingEffect.maxTargets)
                  || game.selectedTargets.length < game.pendingEffect.maxTargets
                )
                ? ' Kéo tiếp hoặc nhấn Enter để xác nhận.'
                : ''}
              {!game.pendingDecision ? ' Nhấn Esc để hủy.' : ''}
              {game.pendingEffect.minTargets === 0 && (
                <button
                  className="btn btn--sm"
                  disabled={game.busy}
                  onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
                >
                  {game.selectedTargets.length
                    ? `Xác nhận ${game.selectedTargets.length} mục tiêu`
                    : 'Bỏ qua hiệu ứng'}
                </button>
              )}
            </EffectPromptSpeechBubble>
          )}
          {game?.pendingEffect
            && game.effectMode === 'targeted-effect'
            && !DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect.targetMode) && (
            ['field-spell-trap', 'field-opponent-spell-trap', 'field-card', 'field-card-any', 'field-opponent-monster', 'clone-dragon-field-monster'].includes(game.pendingEffect.targetMode) ? (
              <EffectPromptSpeechBubble
                wrapRef={wrapRef}
                sourceInstanceId={game.pendingEffect.sourceInstanceId}
                viewportSize={viewportSize}
              >
                {game.pendingEffect.targetMode === 'clone-dragon-field-monster'
                  ? 'Chọn quái thú ngửa để Rồng Vô Tính sao chép hoặc bỏ qua'
                  : game.pendingEffect.targetMode === 'mana-dark-magician-girl-summon'
                  ? 'Thần Quan Mana: có thể Triệu hồi Nữ Phù Thủy Bóng Đêm hoặc bỏ qua'
                  : game.pendingEffect.targetMode === 'deck-own-spell'
                  ? 'Mèo Ma Thuật: bạn có thể thêm Lá Phép từ Bộ bài hoặc bỏ qua'
                  : game.pendingEffect.targetMode === 'field-opponent-monster'
                  ? game.pendingEffect.card?.id === 's-magical-dimension'
                    ? 'Chọn 1 quái thú đối thủ để phá hủy'
                    : game.pendingEffect.card?.id === 'm-blue-eyes-alternative-white-dragon'
                      ? 'Chọn 1 quái thú đối thủ để phá hủy'
                      : 'Chọn 1 quái thú đối thủ'
                  : game.pendingEffect.targetMode === 'field-card'
                    ? game.pendingEffect.card?.id === 'm-y-dragon-head'
                      ? 'Chọn ĐẠI BÁC Cannon X ngửa để trang bị Rồng Chữ Y'
                      : 'Chọn 1 lá bài trên sân đối thủ'
                    : game.pendingEffect.targetMode === 'field-card-any'
                      ? 'Chọn 1 lá bài trên sân'
                      : game.pendingEffect.targetMode === 'hand-spellcaster'
                        ? 'Chọn 1 Phù thủy trên tay để Triệu hồi Đặc biệt'
                      : game.pendingEffect.targetMode === 'field-opponent-spell-trap'
                        ? 'Chọn tối đa 2 Lá Phép/Bẫy của đối thủ'
                      : `Chọn tối đa ${game.pendingEffect.maxTargets} lá Phép/Bẫy trên sân`}
              </EffectPromptSpeechBubble>
            ) : game.pendingEffect.targetMode === 'friendly-monster' ? (
              <EffectPromptSpeechBubble
                wrapRef={wrapRef}
                sourceInstanceId={game.pendingEffect.sourceInstanceId}
                viewportSize={viewportSize}
              >
                {game.pendingEffect.card?.id === 's-magical-dimension'
                  ? 'Quan Tài Của Phù Thủy: chọn quái thú bạn điều khiển để Hiến tế'
                  : 'Chọn quái thú bạn điều khiển'}
              </EffectPromptSpeechBubble>
            ) : <>
              {game.selectedTargets.length > 0 && (
                <button
                  className="btn btn--sm"
                  disabled={
                    game.pendingEffect.targetMode === 'grave-valkyrion'
                      ? !hasCompleteGraveValkyrionMaterialSet(game, game.selectedTargets)
                      : game.pendingEffect.targetMode === 'grave-chaos-emperor'
                        ? !hasCompleteChaosEmperorMaterialSet(
                          game,
                          game.selectedTargets
                        )
                        : game.pendingEffect.targetMode === 'grave-levianeer'
                          ? !hasCompleteLevianeerMaterialSet(
                            game,
                            game.selectedTargets
                          )
                      : false
                  }
                  onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
                >
                  {game.pendingEffect.targetMode === 'grave-valkyrion'
                    ? `Tách hợp thể (${game.selectedTargets.length}/3)`
                    : game.pendingEffect.targetMode === 'grave-chaos-emperor'
                      ? `Triệu hồi Chúa Rồng Hùng Mạnh (${game.selectedTargets.length}/2)`
                      : game.pendingEffect.targetMode === 'grave-levianeer'
                        ? `Triệu hồi Levianeer (${game.selectedTargets.length}/2)`
                    : `Kích hoạt với ${game.selectedTargets.length} mục tiêu`}
                </button>
              )}
              {!game.pendingDecision && (
                <button className="btn btn--sm" onClick={() => handleAction({ type: 'cancelEffect' })}>
                  Hủy chọn mục tiêu
                </button>
              )}
            </>
          )}
          {!game?.busy
            && game?.chain?.status === 'open'
            && game.chain.priority_player === 'player'
            && (() => {
              const hasAiLink = Boolean(game.chain.links?.some((link) => link?.player === 'ai'));
              const visibleChainOptions = filterVisibleChainOptions(
                game.chain.response_options || [],
                game.chain.links || [],
                'ai'
              );
              if (!visibleChainOptions.length && !hasQueuedKuribohInChain) return null;
              const turtlePromptKey = `${game.version || ''}:${game.pendingBattle?.attackerInstanceId || ''}:${game.chain?.links?.length || 0}`;
              const electromagneticTurtleOption = visibleChainOptions.find(
                (option) => option.card_id === 'm-electromagnetic-turtle'
              ) || null;
              if (electromagneticTurtleOption && dismissedTurtleChainKey !== turtlePromptKey) {
                const hasOtherChainOptions = visibleChainOptions.some(
                  (option) => option !== electromagneticTurtleOption
                );
                return createPortal(
                  <div className="duel-night-assailant-overlay">
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="electromagnetic-turtle-chain-title"
                      className="duel-night-assailant-popup"
                    >
                      <span className="duel-night-assailant-popup__eyebrow">
                        RÙA ĐIỆN NAM CHÂM
                      </span>
                      <h2
                        id="electromagnetic-turtle-chain-title"
                        className="duel-night-assailant-popup__title"
                      >
                        Bạn có muốn kích hoạt hiệu ứng của Rùa Điện Nam Châm không?
                      </h2>
                      <div className="duel-night-assailant-popup__actions">
                        <button
                          type="button"
                          className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                          disabled={game.busy}
                          onClick={() => activateEffect(
                            electromagneticTurtleOption.source_instance_id,
                            electromagneticTurtleOption.effect_id,
                            electromagneticTurtleOption.target_instance_ids || []
                          )}
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={game.busy || game.chain.priority_player !== 'player'}
                          onClick={() => {
                            if (hasOtherChainOptions) {
                              setDismissedTurtleChainKey(turtlePromptKey);
                            } else {
                              handleAction({ type: 'passChain' });
                            }
                          }}
                        >
                          Hủy
                        </button>
                      </div>
                    </section>
                  </div>,
                  document.body
                );
              }
              const allKnownCards = [
                ...game.hand.me,
                ...game.field.me.mon,
                ...game.field.me.st,
                ...(game.field.me.fieldZone || []),
                ...game.grave.me,
                ...game.banished.me,
                ...game.field.opp.mon,
                ...game.field.opp.st,
                ...(game.field.opp.fieldZone || []),
                ...game.grave.opp,
                ...game.banished.opp
              ];
              const latestOppLink = hasAiLink
                ? [...(game.chain.links || [])]
                  .reverse()
                  .find((link) => link?.player === 'ai')
                : null;
              const mstChainOptions = hasAiLink && latestOppLink
                ? visibleChainOptions.filter((option) => {
                  const sourceCard = allKnownCards.find(
                    (card) => card?.instance_id === option.source_instance_id
                  );
                  return (sourceCard?.id || option.card_id) === 's-mystical-space-typhoon';
                })
                : [];
              const mstTargetOption = latestOppLink
                ? (mstChainOptions.find(
                  (option) => option.target_instance_ids?.[0] === latestOppLink.source_instance_id
                ) || null)
                : null;
              const oppActivatedCard = allKnownCards.find(
                (card) => card?.instance_id === latestOppLink?.source_instance_id
              );
              const mstChainPromptKey = `${game.version || ''}:${latestOppLink?.source_instance_id || ''}:${game.chain?.links?.length || 0}`;
              if (
                mstTargetOption
                && shouldPromptMstOnOpponentActivation(oppActivatedCard, latestOppLink?.card_id)
                && dismissedMstChainKey !== mstChainPromptKey
              ) {
                const oppActivatedName = oppActivatedCard?.name || 'lá Phép/Bẫy';
                const hasOtherNonMstChainOptions = visibleChainOptions.some(
                  (option) => {
                    const sourceCard = allKnownCards.find(
                      (card) => card?.instance_id === option.source_instance_id
                    );
                    return (sourceCard?.id || option.card_id) !== 's-mystical-space-typhoon';
                  }
                );
                return createPortal(
                  <div className="duel-night-assailant-overlay">
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="mst-chain-title"
                      className="duel-night-assailant-popup"
                    >
                      <span className="duel-night-assailant-popup__eyebrow">
                        LỐC XOÁY
                      </span>
                      <h2
                        id="mst-chain-title"
                        className="duel-night-assailant-popup__title"
                      >
                        {`Bạn có muốn kích hoạt Lốc Xoáy để phá hủy ${oppActivatedName} đối thủ vừa kích hoạt không?`}
                      </h2>
                      <div className="duel-night-assailant-popup__actions">
                        <button
                          type="button"
                          className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                          disabled={game.busy}
                          onClick={() => activateEffect(
                            mstTargetOption.source_instance_id,
                            mstTargetOption.effect_id,
                            mstTargetOption.target_instance_ids || []
                          )}
                        >
                          OK
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={game.busy || game.chain.priority_player !== 'player'}
                          onClick={() => {
                            if (hasOtherNonMstChainOptions) {
                              setDismissedMstChainKey(mstChainPromptKey);
                            } else {
                              handleAction({ type: 'passChain' });
                            }
                          }}
                        >
                          Hủy
                        </button>
                      </div>
                    </section>
                  </div>,
                  document.body
                );
              }
              const aiChainNames = hasAiLink
                ? (game.chain.links || [])
                  .filter((link) => link?.player === 'ai')
                  .map((link) => allKnownCards.find(
                    (card) => card?.instance_id === link.source_instance_id
                  )?.name || link.card_id)
                  .filter(Boolean)
                : [];
              const latestLinkPlayer = game.chain.links?.[game.chain.links.length - 1]?.player;
              const sevenToolsOption = hasAiLink && latestLinkPlayer === 'ai'
                ? visibleChainOptions.find((option) => {
                  const sourceCard = allKnownCards.find(
                    (card) => card?.instance_id === option.source_instance_id
                  );
                  return (sourceCard?.id || option.card_id) === 't-seven-tools-of-the-bandit';
                })
                : null;
              if (sevenToolsOption) {
                return (
                  <div className="duel-chain-notice" role="status" aria-live="polite">
                    <div className="duel-chain-notice__title">Bảy Món Đồ Của Tên Trộm</div>
                    <div className="duel-chain-notice__hint">
                      {aiChainNames.length
                        ? `Đối thủ kích hoạt ${aiChainNames.join(', ')}. Trả 500 LP để vô hiệu hóa và phá hủy lá Bẫy này?`
                        : 'Trả 500 LP để vô hiệu hóa và phá hủy lá Bẫy đối thủ?'}
                    </div>
                    <button
                      className="btn btn--sm duel-chain-notice__action"
                      disabled={game.busy}
                      onClick={() => activateEffect(
                        sevenToolsOption.source_instance_id,
                        sevenToolsOption.effect_id,
                        sevenToolsOption.target_instance_ids || []
                      )}
                    >
                      Giải quyết
                    </button>
                    <button
                      className="btn btn--sm duel-chain-notice__resolve"
                      disabled={game.busy || game.chain.priority_player !== 'player'}
                      onClick={() => handleAction({ type: 'passChain' })}
                    >
                      Hủy
                    </button>
                  </div>
                );
              }
              return (
                <div className="duel-chain-notice" role="status" aria-live="polite">
                  <div className="duel-chain-notice__title">Chain đang mở</div>
                  {hasQueuedKuribohInChain ? (
                    <div className="duel-chain-notice__queued">
                      Chain 1: Kuriboh · Nhấn Giải quyết để bỏ xuống Mộ và dựng Lá Chắn.
                    </div>
                  ) : (
                    <div className="duel-chain-notice__hint">
                      {visibleChainOptions.some((option) => option.card_id === 'm-kuriboh')
                        ? 'Đối thủ phát động tấn công. Có thể bỏ Kuriboh hoặc Giải quyết.'
                        : aiChainNames.length
                          ? `Đối thủ kích hoạt ${aiChainNames.join(', ')}. Chọn phản hồi hoặc giải quyết.`
                          : 'Chọn phản hồi hoặc giải quyết.'}
                    </div>
                  )}
                  {visibleChainOptions.map((option) => {
                    const sourceCard = allKnownCards.find(
                      (card) => card?.instance_id === option.source_instance_id
                    );
                    const targetNames = (option.target_instance_ids || []).map((targetId) => {
                      const targetCard = allKnownCards.find((card) => card?.instance_id === targetId);
                      if (targetCard && !targetCard.faceDown && targetCard.name) {
                        return targetCard.name;
                      }
                      const oppStIndex = game.field.opp.st.findIndex(
                        (card) => card?.instance_id === targetId
                      );
                      if (oppStIndex >= 0) return `Bài úp đối thủ (Ô ${oppStIndex + 1})`;
                      const oppMonIndex = game.field.opp.mon.findIndex(
                        (card) => card?.instance_id === targetId
                      );
                      if (oppMonIndex >= 0) return `Quái úp đối thủ (Ô ${oppMonIndex + 1})`;
                      return targetCard?.name || 'Mục tiêu';
                    });
                    return (
                      <button
                        key={`${option.source_instance_id}:${option.effect_id}:${option.target_instance_ids?.join(',') || ''}`}
                        className="btn btn--sm duel-chain-notice__action"
                        disabled={game.busy}
                        onClick={() => activateEffect(
                          option.source_instance_id,
                          option.effect_id,
                          option.target_instance_ids || []
                        )}
                      >
                        {sourceCard?.name || option.card_id}
                        {targetNames.length ? ` · ${targetNames.join(', ')}` : ''}
                      </button>
                    );
                  })}
                  <button
                    className="btn btn--sm duel-chain-notice__resolve"
                    disabled={game.busy || game.chain.priority_player !== 'player'}
                    onClick={() => handleAction({ type: 'passChain' })}
                  >
                    Giải quyết
                  </button>
                </div>
              );
            })()}
          {!game?.over && game?.mode === 'pvp' && (() => {
            const waitingMessage = game.waitingForOpponentDecision
              ? { title: 'Đang chờ đối thủ', hint: 'Đối thủ đang chọn bài hoặc xử lý hiệu ứng...' }
              : game.chain?.status === 'open' && game.chain.priority_player !== 'player'
                ? { title: 'Chain đang mở', hint: 'Đang chờ đối thủ phản hồi Chain...' }
                : game.pendingBattle?.awaitingResolution && game.pendingBattleAttackerSide === 'opp'
                  ? { title: 'Đang chờ chiến đấu', hint: 'Đối thủ đang kiểm tra kết quả lật bài...' }
                  : null;
            if (!waitingMessage) return null;
            return (
              <div className="duel-chain-notice" role="status" aria-live="polite">
                <div className="duel-chain-notice__title">{waitingMessage.title}</div>
                <div className="duel-chain-notice__hint">{waitingMessage.hint}</div>
              </div>
            );
          })()}
          {game?.effectMode === 'discard-for-effect'
            && !trickyDiscardDecision
            && !effectDiscardDecision
            && !['discard', 'end_phase_discard', 'spell_recovery_discard', 'twin_twisters_discard', 'burning_dragon_discard'].includes(game?.pendingDecision?.type) && (
            <span className="hud__effect-prompt">
              {game.pendingDecision?.type === 'tricky_discard'
                ? 'Tricky: chọn 1 lá khác trên tay để bỏ'
                : game.pendingDecision?.type === 'twin_twisters_discard'
                  ? 'Song Bão: chọn 1 lá trên tay để bỏ làm chi phí'
                : game.pendingDecision?.type === 'burning_dragon_discard'
                  ? 'Rồng Hỏa Diệm: có thể bỏ 1 Lá Phép để phá hủy toàn bộ Phép/Bẫy của đối thủ'
                : game.pendingDecision?.effect_card_id === 's-spell-reproduction'
                  ? 'Sao Chép Ma Thuật: chọn 2 Lá Phép khác trên tay để bỏ'
                  : 'Đá Ma Thuật Phát Sáng: chọn 2 lá khác trên tay để bỏ'}
              {' '}({game.pendingDiscardIds.length}/{game.pendingDiscardCount})
              {game.pendingDecision?.type === 'burning_dragon_discard' && (
                <button
                  className="btn btn--sm"
                  type="button"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'skip_burning_dragon_effect' })}
                >
                  Bỏ qua
                </button>
              )}
            </span>
          )}
          {game?.turn === 'me'
            && isMainPhase(game.phaseIndex)
            && !game.busy
            && !game.over
            && game.chain?.status === 'closed'
            && !game.pendingEffect
            && game.field.me.mon.map((card, index) => (
              card?.id === 'm-time-wizard' && !card.faceDown ? (
                <span key={card.instance_id} className="hud__effect-prompt">
                  Phù Thủy Thời Gian:
                  <button
                    className="btn btn--sm"
                    aria-label={`Tung đồng xu cho Phù Thủy Thời Gian ${index + 1}`}
                    onClick={() => handleAction({
                      type: 'timeWizardEffect',
                      index
                    })}
                  >
                    Tung đồng xu
                  </button>
                </span>
              ) : null
            ))}
          {game?.turn === 'me'
            && isMainPhase(game.phaseIndex)
            && !game.busy
            && !game.over
            && game.chain?.status === 'closed'
            && !game.pendingEffect
            && game.field.me.mon.map((card) => (
              canEquipUnionMonster(game, card) ? (
                <span key={card.instance_id} className="hud__effect-prompt">
                  {card.id === 'm-y-dragon-head' ? 'Rồng Chữ Y' : 'Xe Tăng Bọc Thép Z'}:
                  <button
                    className="btn btn--sm"
                    onClick={() => handleAction({
                      type: 'unionEquip',
                      sourceInstanceId: card.instance_id
                    })}
                  >
                    {card.id === 'm-y-dragon-head'
                      ? 'Trang bị cho ĐẠI BÁC Cannon X'
                      : 'Trang bị cho ĐẠI BÁC Cannon X hoặc Rồng Chữ Y'}
                  </button>
                </span>
              ) : null
            ))}
          {game?.turn === 'me'
            && isMainPhase(game.phaseIndex)
            && !game.busy
            && !game.over
            && game.chain?.status === 'closed'
            && !game.pendingEffect
            && game.field.me.st.map((card) => (
              canDetachUnionMonster(game, card) ? (
                <span key={card.instance_id} className="hud__effect-prompt">
                  {card.id === 'm-y-dragon-head' ? 'Rồng Chữ Y' : 'Xe Tăng Bọc Thép Z'}:
                  <button
                    className="btn btn--sm"
                    onClick={() => handleAction({
                      type: 'unionDetach',
                      sourceInstanceId: card.instance_id
                    })}
                  >
                    Tháo trang bị và Triệu hồi Đặc biệt
                  </button>
                </span>
              ) : null
            ))}
          {game?.turn === 'me'
            && isMainPhase(game.phaseIndex)
            && !game.busy
            && !game.over
            && game.chain?.status === 'closed'
            && !game.pendingEffect
            && game.field.me.mon.map((card, index) => (
              card?.id === 'm-blue-eyes-alternative-white-dragon'
                && !card.faceDown
                && game.field.opp.mon.some(Boolean) ? (
                  <span key={card.instance_id} className="hud__effect-prompt">
                    Rồng Trắng Mắt Xanh Thay Thế:
                    <button
                      className="btn btn--sm"
                      aria-label={`Phá hủy quái thú đối thủ bằng Rồng Trắng Mắt Xanh Thay Thế ${index + 1}`}
                      onClick={() => handleAction({
                        type: 'blueEyesAlternativeEffect',
                        index
                      })}
                    >
                      Phá hủy quái thú đối thủ
                    </button>
                  </span>
                ) : null
            ))}
          {game?.turn === 'me'
            && isMainPhase(game.phaseIndex)
            && !game.busy
            && !game.over
            && game.chain?.status === 'closed'
            && !game.pendingEffect
            && game.field.me.mon.map((card, index) => (
              canSplitValkyrion(game, card) ? (
                <span key={card.instance_id} className="hud__effect-prompt">
                  Chiến Binh Kim Loại:
                  <button
                    className="btn btn--sm"
                    onClick={() => handleAction({
                      type: 'valkyrionSplitEffect',
                      index
                    })}
                  >
                    Tách hợp thể
                  </button>
                </span>
              ) : null
            ))}
          <div className="hand">
            {game?.selected != null
              && game?.hand.me[game.selected]?.id === 'm-kaiser-vorse-raider'
              && game.turn === 'me'
              && !game.busy
              && !game.over
              && isMainPhase(game.phaseIndex)
              && game.chain?.status === 'closed'
              && !game.pendingEffect
              && !game.field.me.mon.some(Boolean)
              && (
                <button
                  className="btn btn--sm"
                  onClick={() => handleAction({
                    type: 'kaiserVorseEffect',
                    index: game.selected
                  })}
                >
                  Triệu hồi Đặc biệt Hoàng Đế Raider
                </button>
              )}
            {game?.selected != null
              && game?.hand.me[game.selected]?.id === 'm-blue-eyes-alternative-white-dragon'
              && game.hand.me.some((card) =>
                card.id === 'm-blue-eyes-white-dragon'
                && card.instance_id !== game.hand.me[game.selected].instance_id
              )
              && game.field.me.mon.some((card) => !card)
              && game.turn === 'me'
              && !game.busy
              && !game.over
              && isMainPhase(game.phaseIndex)
              && game.chain?.status === 'closed'
              && !game.pendingEffect
              && (
                <button
                  className="btn btn--sm"
                  onClick={() => handleAction({
                    type: 'blueEyesAlternativeSummon',
                    index: game.selected
                  })}
                >
                  Triệu hồi Đặc biệt (lộ Rồng Trắng Mắt Xanh)
                </button>
              )}
            {game?.selected != null
              && canSummonChaosMonsterFromHand(
                game,
                game?.hand.me[game.selected]
              )
              && game.turn === 'me'
              && !game.busy
              && !game.over
              && isMainPhase(game.phaseIndex)
              && game.chain?.status === 'closed'
              && !game.pendingEffect
              && (
                <button
                  className="btn btn--sm"
                  onClick={() => handleAction({
                    type: 'chaosEmperorSummon',
                    index: game.selected
                  })}
                >
                  Triệu hồi Đặc biệt (loại bỏ 1 ÁNH SÁNG và 1 BÓNG TỐI trong Mộ)
                </button>
              )}
            {game?.selected != null
              && canEquipUnionMonster(game, game?.hand.me[game.selected])
              && game.turn === 'me'
              && !game.busy
              && !game.over
              && isMainPhase(game.phaseIndex)
              && game.chain?.status === 'closed'
              && !game.pendingEffect
              && (
                <button
                  className="btn btn--sm"
                  onClick={() => handleAction({
                    type: 'unionEquip',
                    sourceInstanceId: game.hand.me[game.selected].instance_id
                  })}
                >
                  {game.hand.me[game.selected].id === 'm-y-dragon-head'
                    ? 'Trang bị Rồng Chữ Y cho ĐẠI BÁC Cannon X'
                    : 'Trang bị Xe Tăng Bọc Thép Z cho Cannon X hoặc Rồng Chữ Y'}
                </button>
              )}
            {game?.selected != null
              && canSummonLevianeerFromHand(
                game,
                game?.hand.me[game.selected]
              )
              && game.turn === 'me'
              && !game.busy
              && !game.over
              && isMainPhase(game.phaseIndex)
              && game.chain?.status === 'closed'
              && !game.pendingEffect
              && (
                <button
                  className="btn btn--sm"
                  onClick={() => handleAction({
                    type: 'levianeerSummon',
                    index: game.selected
                  })}
                >
                  Triệu hồi Levianeer (loại bỏ 2 quái thú ÁNH SÁNG/BÓNG TỐI trong Mộ)
                </button>
              )}
            {game?.selected != null
                && canSummonValkyrionFromHand(game, game?.hand.me[game.selected])
                && game.turn === 'me'
                && !game.busy
                && !game.over
                && isMainPhase(game.phaseIndex)
                && game.chain?.status === 'closed'
                && !game.pendingEffect
                && (
                  <button
                    className="btn btn--sm"
                    onClick={() => handleAction({
                      type: 'valkyrionSummon',
                      index: game.selected
                    })}
                  >
                    Triệu hồi Chiến Binh Kim Loại (Hiến tế Alpha, Beta, Gamma)
                  </button>
                )}
            {game?.turn === 'me'
              && !game.busy
              && !game.over
              && game.chain?.status === 'closed'
              && !game.pendingDecision
              && game.field.me.mon.flatMap((card) =>
                (card?.copy_effect_options || []).map((option) => {
                  const target = option.target_instance_ids?.length
                    ? [
                      ...game.hand.me,
                      ...game.field.me.mon,
                      ...game.field.me.st,
                      ...game.grave.me,
                      ...game.banished.me,
                      ...game.field.opp.mon,
                      ...game.grave.opp,
                      ...game.banished.opp
                    ].find(
                      (candidate) => candidate?.instance_id
                        === option.target_instance_ids[0]
                    )
                    : null;
                  return (
                    <span
                      key={`${option.source_instance_id}:${option.effect_id}:${option.target_instance_ids?.join(',') || ''}`}
                      className="hud__effect-prompt"
                    >
                      {card.name}:
                      <button
                        className="btn btn--sm"
                        disabled={game.busy}
                        onClick={() => activateEffect(
                          option.source_instance_id,
                          option.effect_id,
                          option.target_instance_ids || []
                        )}
                      >
                        Kích hoạt hiệu ứng đã sao chép
                        {target ? ` → ${target.name}` : ''}
                      </button>
                    </span>
                  );
                })
              )}
            <div className="hand__list" data-js="hand-me">
              {game?.ready && !game.hand.me.length && <div className="hand__empty">Tay bài trống</div>}
              {game?.hand.me.map((card, index) => (
                <DuelCard
                  key={card.instance_id || `${card.id}-${index}`}
                  card={card}
                  size="sm"
                  handIndex={index}
                  hidden={Boolean(
                    (['spell-trap-place', 'monster-place'].includes(attackDrag?.kind)
                      && attackDrag.sourceInstanceId === card.instance_id)
                    || spellDropChoice?.instanceId === card.instance_id
                    || pendingHandPlacementId === card.instance_id
                    || handHoldPreview?.instanceId === card.instance_id
                  )}
                  selected={
                    game.selected === index
                    || game.pendingDiscardIds.includes(card.instance_id)
                    || game.selectedTargets.includes(card.instance_id)
                  }
                  animation={card._motion?.endsWith('-draw') ? 'draw' : undefined}
                  onClick={() => {
                    if (suppressAttackClickRef.current) return;
                    if (
                      EQUIP_SPELL_CARD_IDS.has(card.id)
                      || HAND_TARGET_DRAG_SPELL_IDS.has(card.id)
                    ) return;
                    if (
                      card.id === 's-lightning-storm'
                      && game.turn === 'me'
                      && !game.busy
                      && !game.over
                      && isMainPhase(game.phaseIndex)
                      && game.chain?.status === 'closed'
                      && !game.pendingEffect
                      && (game.field.opp.mon.some(Boolean) || game.field.opp.st.some(Boolean))
                    ) {
                      dispatch({ type: 'uiClearSelection' });
                      setLightningStormChoiceSourceId(card.instance_id);
                      return;
                    }
                    if (
                      game.effectMode === 'targeted-effect'
                      && DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect?.targetMode)
                      && game.pendingEffect.sourceInstanceId
                      && card.instance_id === game.pendingEffect.sourceInstanceId
                    ) return;
                    if (
                      card.id === 'm-the-tricky'
                      && game.turn === 'me'
                      && !game.busy
                      && !game.over
                      && !game.pendingDecision
                      && !game.pendingEffect
                      && !game.pendingBattle?.awaitingResolution
                      && game.chain?.status === 'closed'
                      && isMainPhase(game.phaseIndex)
                    ) {
                      const canNormalSummon = getLegalActions(game).some(
                        (action) => action.type === 'normalSummon' && action.handIndex === index
                      );
                      const canSpecialSummon = game.hand.me.length > 1
                        && game.field.me.mon.some((fieldCard) => !fieldCard);
                      if (canNormalSummon || canSpecialSummon) {
                        dispatch({ type: 'uiClearSelection' });
                        setTrickyDiscardSelection('');
                        setTrickyPromptSourceId(card.instance_id);
                        return;
                      }
                    }
                    handleAction({ type: 'select', index });
                  }}
                  onPointerDown={(event) => {
                    startHandHoldPreview(event, card, index, event.currentTarget);
                    return (
                      startEquipSpellPointer(event, card, event.currentTarget)
                      || startEffectTargetPointer(event, card, event.currentTarget)
                      || startMonsterDragPointer(event, card, event.currentTarget)
                      || startSpellTrapDragPointer(event, card, event.currentTarget)
                    );
                  }}
                  effectDragSource={
                    canDragEquipSpell(card)
                    || canDragTargetSpell(card)
                    || canDragMonsterCard(card)
                    || canDragSpellTrapCard(card)
                    || (
                      game?.effectMode === 'targeted-effect'
                      && DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect?.targetMode)
                      && game.pendingEffect.sourceInstanceId
                      && card.instance_id === game.pendingEffect.sourceInstanceId
                    )
                  }
                />
              ))}
            </div>
          </div>
          <div className="slot slot--deck duel-bottom-deck" data-js="deck-me">
            <span className="slot__deck-art" aria-hidden="true"><CardBack /></span>
            <div>
              BỘ BÀI
              <AnimatedDeckCount
                value={game?.deck?.me?.length}
                hand={game?.hand?.me}
                matchId={game?.matchId}
              />
            </div>
          </div>
          <button
            className="btn btn--gold"
            data-js="btn-end"
            aria-label={
              game?.pendingBattle?.awaitingResolution && game?.pendingBattleAttackerSide !== 'opp'
                ? 'Xác nhận kết quả chiến đấu'
                : game?.phaseIndex === 5
                  ? 'Kết thúc lượt'
                  : 'Chuyển sang giai đoạn tiếp theo'
            }
            title={
              game?.pendingBattle?.awaitingResolution && game?.pendingBattleAttackerSide !== 'opp'
                ? 'Giải quyết chiến đấu ngay'
                : undefined
            }
            disabled={
              !game
              || game.turn !== 'me'
              || game.busy
              || game.over
              || Boolean(game.pendingEffect)
              || game.chain?.status === 'open'
              || Boolean(game.waitingForOpponentDecision)
            }
            onClick={() => handleAction({
              type: game?.pendingBattle?.awaitingResolution && game?.pendingBattleAttackerSide !== 'opp'
                ? 'resolveBattle'
                : 'advancePhase'
            })}
          >
            <span className="duel-phase-button__icon" aria-hidden="true">
              {game?.pendingBattle?.awaitingResolution && game?.pendingBattleAttackerSide !== 'opp' ? '⚔' : '⏭'}
            </span>
          </button>
        </section>
      </div>

      <audio ref={audioRef} id="duelMusic" preload="auto" aria-hidden="true"></audio>

      {surrenderConfirmOpen && createPortal(
        <div
          className={`duel-surrender-overlay${surrenderClosing ? ' is-closing' : ''}`}
          role="presentation"
          onMouseDown={async (event) => {
            if (event.target !== event.currentTarget || surrenderClosing) return;
            setSurrenderClosing(true);
            await new Promise((resolve) => window.setTimeout(resolve, 260));
            setSurrenderClosing(false);
            setSurrenderConfirmOpen(false);
          }}
        >
          <section
            className={`duel-surrender-dialog${surrenderClosing ? ' is-closing' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận chịu thua"
          >
            <p className="duel-surrender-dialog__message">
              Chịu thua xem như chiến đấu thất bại, đồng ý không?
            </p>
            <div className="duel-surrender-dialog__actions">
              <button
                type="button"
                className="duel-surrender-btn duel-surrender-btn--cancel"
                disabled={surrenderClosing}
                onClick={async () => {
                  if (surrenderClosing) return;
                  setSurrenderClosing(true);
                  await new Promise((resolve) => window.setTimeout(resolve, 260));
                  setSurrenderClosing(false);
                  setSurrenderConfirmOpen(false);
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="duel-surrender-btn duel-surrender-btn--confirm"
                disabled={surrenderClosing}
                onClick={async () => {
                  if (surrenderClosing) return;
                  setSurrenderClosing(true);
                  await new Promise((resolve) => window.setTimeout(resolve, 260));
                  setSurrenderClosing(false);
                  setSurrenderConfirmOpen(false);
                  resultExplosionStartedRef.current = true;
                  try {
                    await playDuelSurrenderExplosion(boardRef.current);
                  } catch (error) {
                    console.error('Không thể phát hiệu ứng nổ đầu hàng:', error);
                  }
                  if (matchId) {
                    try {
                      await fetch('/api/duel/abandon', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ match_id: matchId })
                      });
                    } catch {
                      // ignore abandon errors
                    }
                  }
                  setResultExplosionDone(true);
                  dispatch({
                    type: 'serverSync',
                    game: {
                      ...game,
                      busy: false,
                      over: true,
                      winner: 'opp',
                      lp: { ...game.lp, me: 0 }
                    }
                  });
                }}
              >
                Đồng ý
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      <DuelResultModal
        open={resultPopupOpen}
        winner={game?.winner}
        showRematch={game?.mode !== 'pvp'}
        lpText={`LP còn lại: ${formatLP(game?.lp.me ?? STARTING_LP)}`}
        onRematch={() => {
          if (resultActionTimerRef.current) return;
          const nextUrl = game?.mode === 'pvp' ? getArenaReturnUrl(game?.mode) : null;
          const finish = () => {
            if (nextUrl) {
              window.location.href = nextUrl;
            } else {
              window.location.reload();
            }
          };
          if (sfxEnabledRef.current) {
            resultActionTimerRef.current = window.setTimeout(finish, 160);
          } else {
            finish();
          }
        }}
        onExit={() => {
          if (resultActionTimerRef.current) return;
          const arenaUrl = getArenaReturnUrl(game?.mode);
          if (sfxEnabledRef.current) {
            resultActionTimerRef.current = window.setTimeout(() => {
              window.location.href = arenaUrl;
            }, 160);
          } else {
            window.location.href = arenaUrl;
          }
        }}
      />

      {trickyPromptSourceId && trickyPromptCard && createPortal(
        <div
          className="duel-tricky-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTrickyPromptSourceId(null);
          }}
        >
          <section
            className="duel-tricky-dialog duel-tricky-dialog--prompt"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tricky-prompt-title"
          >
            <span className="duel-tricky-dialog__eyebrow">HIỆU ỨNG QUÁI THÚ</span>
            <h2 id="tricky-prompt-title">Chọn cách Triệu hồi Tricky</h2>
            <p>
              Triệu hồi thường cần hiến tế 1 quái thú. Triệu hồi Đặc biệt cần bỏ
              1 lá bài khác trên tay.
            </p>
            <div className="duel-tricky-dialog__actions duel-lightning-dialog__actions">
              <button
                type="button"
                disabled={!canNormalSummonTricky}
                className="duel-tricky-dialog__confirm"
                onClick={() => {
                  const index = game.hand.me.findIndex(
                    (card) => card?.instance_id === trickyPromptSourceId
                  );
                  if (index < 0 || !canNormalSummonTricky) return;
                  setTrickyPromptSourceId(null);
                  handleAction({ type: 'select', index });
                }}
              >
                Triệu hồi thường
              </button>
              <button
                type="button"
                disabled={!canSpecialSummonTricky}
                className="duel-tricky-dialog__confirm"
                onClick={() => {
                  const index = game.hand.me.findIndex(
                    (card) => card?.instance_id === trickyPromptSourceId
                  );
                  if (index < 0 || !canSpecialSummonTricky) return;
                  setTrickyPromptSourceId(null);
                  handleAction({ type: 'theTrickyEffect', index });
                }}
              >
                Triệu hồi đặc biệt
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setTrickyPromptSourceId(null)}
              >
                Hủy
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {lightningStormChoiceSourceId
        && lightningStormChoiceCard
        && canChooseLightningStormMode
        && createPortal(
          <div
            className="duel-tricky-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setLightningStormChoiceSourceId(null);
              }
            }}
          >
            <section
              className="duel-tricky-dialog duel-lightning-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="lightning-storm-choice-title"
            >
              <span className="duel-tricky-dialog__eyebrow">CHỌN HIỆU ỨNG</span>
              <h2 id="lightning-storm-choice-title">Tia Sét Hủy Diệt</h2>
              <p>Chọn một hiệu ứng để kích hoạt.</p>
              <div className="duel-tricky-dialog__actions duel-lightning-dialog__actions">
                <button
                  type="button"
                  className="duel-tricky-dialog__confirm"
                  onClick={() => {
                    const index = game.hand.me.findIndex(
                      (card) => card?.instance_id === lightningStormChoiceSourceId
                    );
                    setLightningStormChoiceSourceId(null);
                    if (index >= 0) {
                      handleAction({
                        type: 'lightningStormEffect',
                        index,
                        mode: 'destroy_attack_monsters'
                      });
                    }
                  }}
                >
                  Phá quái thú ngửa Công kích
                </button>
                <button
                  type="button"
                  className="duel-tricky-dialog__confirm"
                  onClick={() => {
                    const index = game.hand.me.findIndex(
                      (card) => card?.instance_id === lightningStormChoiceSourceId
                    );
                    setLightningStormChoiceSourceId(null);
                    if (index >= 0) {
                      handleAction({
                        type: 'lightningStormEffect',
                        index,
                        mode: 'destroy_spell_traps'
                      });
                    }
                  }}
                >
                  Phá Lá Phép/Bẫy
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => setLightningStormChoiceSourceId(null)}
                >
                  Hủy
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

      {mstChoice && (() => {
        const oppStItems = (game?.field?.opp?.st || [])
          .map((card, index) => ({ card, index }))
          .filter(({ card }) => Boolean(card?.instance_id))
          .map(({ card, index }) => {
            const isFaceDown = Boolean(card.faceDown);
            const displayName = isFaceDown
              ? `Phép/Bẫy úp (Ô ${index + 1})`
              : card.name;
            return {
              key: card.instance_id,
              card,
              faceDown: isFaceDown,
              displayName,
              badge: `Ô ${index + 1}`,
              selected: mstChoiceSelection === card.instance_id,
              ariaLabel: isFaceDown
                ? displayName
                : `${card.name} (Ô ${index + 1})`,
              onSelect: () => setMstChoiceSelection(card.instance_id)
            };
          });
        const oppFieldItems = (game?.field?.opp?.fieldZone || [])
          .filter((card) => (
            Boolean(card?.instance_id)
            && !(card.id === 's-the-seal-of-orichalcos' && !card.faceDown)
          ))
          .map((card) => {
            const isFaceDown = Boolean(card.faceDown);
            const displayName = isFaceDown ? 'Phép Môi Trường úp' : card.name;
            return {
              key: card.instance_id,
              card,
              faceDown: isFaceDown,
              displayName,
              badge: 'Môi Trường',
              selected: mstChoiceSelection === card.instance_id,
              ariaLabel: isFaceDown ? displayName : `${card.name} (Môi Trường)`,
              onSelect: () => setMstChoiceSelection(card.instance_id)
            };
          });
        const mstTargetItems = [...oppStItems, ...oppFieldItems];
        const selectedMstItem = mstTargetItems.find(
          (item) => item.key === mstChoiceSelection
        ) || null;
        return (
          <DuelCardPickerModal
            open
            titleId="mst-target-picker-title"
            eyebrow="LỐC XOÁY"
            title="Chọn 1 Lá Phép hoặc Bẫy của đối thủ để phá hủy"
            groups={[{ key: 'opp-spell-traps', items: mstTargetItems }]}
            emptyText="Đối thủ không có Lá Phép/Bẫy hợp lệ nào để phá hủy."
            statusText={selectedMstItem
              ? `Đã chọn: ${selectedMstItem.displayName}`
              : 'Chưa chọn lá bài'}
            confirmLabel="OK"
            confirmDisabled={!selectedMstItem || game?.busy}
            onConfirm={() => {
              if (!selectedMstItem || !mstChoice?.sourceInstanceId) return;
              const sourceInstanceId = mstChoice.sourceInstanceId;
              const zoneIndex = mstChoice.zoneIndex;
              const targetInstanceId = selectedMstItem.key;
              const isFromHand = Boolean(
                game?.hand?.me?.some((card) => card?.instance_id === sourceInstanceId)
              );
              setMstChoice(null);
              setMstChoiceSelection('');
              if (isFromHand) {
                setPendingHandPlacementId(sourceInstanceId);
              }
              sendServerAction({
                type: 'activate_effect',
                source_instance_id: sourceInstanceId,
                effect_id: 'activate',
                target_instance_ids: [targetInstanceId],
                ...(Number.isInteger(zoneIndex) ? { zone_index: zoneIndex } : {})
              });
            }}
            secondaryLabel="Hủy"
            secondaryDisabled={game?.busy}
            onSecondary={() => {
              setMstChoice(null);
              setMstChoiceSelection('');
            }}
            getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            renderCardBack={() => <CardBack />}
          />
        );
      })()}

      {blizzardPromptSourceId && game?.field?.opp?.mon && createPortal(
        <div
          className="duel-tricky-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setBlizzardPromptSourceId(null);
              setBlizzardTargetSelection('');
            }
          }}
        >
          <section
            className="duel-tricky-dialog duel-tricky-dialog--discard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="blizzard-target-title"
          >
            <span className="duel-tricky-dialog__eyebrow">RỒNG BĂNG GIÁ</span>
            <h2 id="blizzard-target-title">Chọn 1 quái thú đối thủ</h2>
            <p>Chọn 1 quái thú trên sân đối thủ để đóng băng và khóa tấn công.</p>
            <div className="duel-tricky-dialog__cards">
              {(game.field.opp.mon || []).map((oppCard, index) => {
                if (!oppCard?.instance_id) return null;
                const selected = oppCard.instance_id === blizzardTargetSelection;
                const displayName = oppCard.faceDown
                  ? `Quái thú úp (Ô ${index + 1})`
                  : oppCard.name;
                return (
                  <button
                    key={oppCard.instance_id}
                    type="button"
                    className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                    aria-label={`Chọn ${displayName}`}
                    title={displayName}
                    aria-pressed={selected}
                    onClick={() => setBlizzardTargetSelection(
                      selected ? '' : oppCard.instance_id
                    )}
                  >
                    <DuelCard card={oppCard} size="sm" selected={selected} />
                  </button>
                );
              })}
            </div>
            <div className="duel-tricky-dialog__actions">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setBlizzardPromptSourceId(null);
                  setBlizzardTargetSelection('');
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={!blizzardTargetSelection || game.busy}
                onClick={() => {
                  if (!blizzardTargetSelection || !blizzardPromptSourceId) return;
                  const sourceId = blizzardPromptSourceId;
                  const targetId = blizzardTargetSelection;
                  setBlizzardPromptSourceId(null);
                  setBlizzardTargetSelection('');
                  activateEffect(sourceId, 'activate', [targetId]);
                }}
              >
                OK
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {trickyDiscardDecision && createPortal(
        <div className="duel-tricky-overlay">
          <section
            className="duel-tricky-dialog duel-tricky-dialog--discard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tricky-discard-title"
          >
            <span className="duel-tricky-dialog__eyebrow">CHI PHÍ TRIỆU HỒI</span>
            <h2 id="tricky-discard-title">Chọn 1 lá bài để bỏ</h2>
            <p>Chọn một lá trên tay, không bao gồm Tricky.</p>
            <div className="duel-tricky-dialog__cards">
              {trickyDiscardCards.map((card) => {
                const selected = card.instance_id === trickyDiscardSelection;
                return (
                  <button
                    key={card.instance_id}
                    type="button"
                    className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                    aria-label={`Chọn ${card.name} để bỏ`}
                    title={card.name}
                    aria-pressed={selected}
                    onClick={() => setTrickyDiscardSelection(
                      selected ? '' : card.instance_id
                    )}
                  >
                    <DuelCard card={card} size="sm" selected={selected} />
                  </button>
                );
              })}
            </div>
            <div className="duel-tricky-dialog__actions">
              <span className="duel-tricky-dialog__selection" role="status">
                {selectedTrickyDiscard
                  ? `Bỏ: ${selectedTrickyDiscard.name}`
                  : 'Chưa chọn lá bài'}
              </span>
              <button
                type="button"
                className="duel-tricky-dialog__cancel"
                disabled={game.busy}
                onClick={() => {
                  setTrickyDiscardSelection('');
                  sendServerAction({
                    type: 'cancel_tricky_summon'
                  });
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={!selectedTrickyDiscard || game.busy}
                onClick={() => {
                  if (!selectedTrickyDiscard) return;
                  const instanceId = selectedTrickyDiscard.instance_id;
                  setTrickyDiscardSelection('');
                  sendServerAction({
                    type: 'complete_discard',
                    instance_ids: [instanceId]
                  });
                }}
              >
                OK
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {gracefulDiscardDecision && createPortal(
        <div className="duel-tricky-overlay">
          <section
            className="duel-tricky-dialog duel-tricky-dialog--discard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="graceful-discard-title"
          >
            <span className="duel-tricky-dialog__eyebrow">
              {isEndPhaseDiscardDecision ? 'GIỚI HẠN BÀI TRÊN TAY' : 'MÓN QUÀ TỪ THIÊN THẦN'}
            </span>
            <h2 id="graceful-discard-title">
              Chọn {gracefulDiscardTargetCount} lá bài để bỏ
            </h2>
            <p>
              {isEndPhaseDiscardDecision
                ? `Bạn đang có quá 6 lá trên tay. Chọn ${gracefulDiscardTargetCount} lá để bỏ xuống Mộ bài (${selectedGracefulDiscardCards.length}/${gracefulDiscardTargetCount}).`
                : `Chọn ${gracefulDiscardTargetCount} lá trên tay để bỏ xuống Mộ (${selectedGracefulDiscardCards.length}/${gracefulDiscardTargetCount}).`}
            </p>
            <div className="duel-tricky-dialog__cards">
              {gracefulDiscardCards.map((card) => {
                const selected = gracefulDiscardSelection.includes(card.instance_id);
                return (
                  <button
                    key={card.instance_id}
                    type="button"
                    className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                    aria-label={`Chọn ${card.name} để bỏ`}
                    title={card.name}
                    aria-pressed={selected}
                    onClick={() => setGracefulDiscardSelection((prev) => {
                      if (prev.includes(card.instance_id)) {
                        return prev.filter((id) => id !== card.instance_id);
                      }
                      if (prev.length >= gracefulDiscardTargetCount) return prev;
                      return [...prev, card.instance_id];
                    })}
                  >
                    <DuelCard card={card} size="sm" selected={selected} />
                  </button>
                );
              })}
            </div>
            <div className="duel-tricky-dialog__actions">
              <span className="duel-tricky-dialog__selection" role="status">
                {selectedGracefulDiscardCards.length
                  ? `Bỏ (${selectedGracefulDiscardCards.length}/${gracefulDiscardTargetCount}): ${selectedGracefulDiscardCards.map((card) => card.name).join(', ')}`
                  : `Chưa chọn đủ ${gracefulDiscardTargetCount} lá bài`}
              </span>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={
                  selectedGracefulDiscardCards.length !== gracefulDiscardTargetCount
                  || game.busy
                }
                onClick={() => {
                  if (selectedGracefulDiscardCards.length !== gracefulDiscardTargetCount) {
                    return;
                  }
                  const instanceIds = selectedGracefulDiscardCards.map(
                    (card) => card.instance_id
                  );
                  setGracefulDiscardSelection([]);
                  sendServerAction({
                    type: 'complete_discard',
                    instance_ids: instanceIds
                  });
                }}
              >
                OK
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}
      {effectDiscardDecision && (() => {
        const isTwinTwisters = effectDiscardType === 'twin_twisters_discard';
        const isBurningDragon = effectDiscardType === 'burning_dragon_discard';
        const isSpellReproduction = game?.pendingDecision?.effect_card_id === 's-spell-reproduction';
        const eyebrow = isTwinTwisters
          ? 'SONG BÃO'
          : isBurningDragon
            ? 'RỒNG HỎA DIỆM'
            : isSpellReproduction
              ? 'SAO CHÉP MA THUẬT'
              : 'ĐÁ MA THUẬT PHÁT SÁNG';
        const title = isBurningDragon
          ? 'Chọn 1 Lá Phép trên tay để bỏ (hoặc bỏ qua)'
          : `Chọn ${effectDiscardTargetCount} ${isSpellReproduction ? 'Lá Phép' : 'lá bài'} trên tay để bỏ`;
        const subtitle = isTwinTwisters
          ? `Chọn ${effectDiscardTargetCount} lá trên tay bỏ làm chi phí kích hoạt Song Bão.`
          : isBurningDragon
            ? 'Có thể bỏ 1 Lá Phép để phá hủy toàn bộ Phép/Bẫy của đối thủ.'
            : isSpellReproduction
              ? `Chọn ${effectDiscardTargetCount} Lá Phép khác trên tay để bỏ xuống Mộ trước khi chọn Lá Phép thu hồi.`
              : `Chọn ${effectDiscardTargetCount} lá khác trên tay để bỏ xuống Mộ trước khi chọn Lá Phép thu hồi.`;
        const toggleDiscardCard = (instanceId) => {
          if (effectDiscardTargetCount === 1) {
            setEffectDiscardSelection((prev) => (
              prev[0] === instanceId ? [] : [instanceId]
            ));
            return;
          }
          setEffectDiscardSelection((prev) => {
            if (prev.includes(instanceId)) {
              return prev.filter((id) => id !== instanceId);
            }
            if (prev.length >= effectDiscardTargetCount) return prev;
            return [...prev, instanceId];
          });
        };
        const statusText = selectedEffectDiscardCards.length
          ? `Bỏ (${selectedEffectDiscardCards.length}/${effectDiscardTargetCount}): ${selectedEffectDiscardCards.map((card) => card.name).join(', ')}`
          : `Chưa chọn đủ ${effectDiscardTargetCount} lá bài`;
        return (
          <DuelCardPickerModal
            open
            titleId="effect-discard-title"
            eyebrow={eyebrow}
            title={title}
            subtitle={subtitle}
            groups={[{
              key: 'effect-discard-hand',
              items: effectDiscardCards.map((card) => {
                const selected = effectDiscardSelection.includes(card.instance_id);
                return {
                  key: card.instance_id,
                  card,
                  selected,
                  ariaLabel: `Chọn ${card.name} để bỏ`,
                  onSelect: () => toggleDiscardCard(card.instance_id)
                };
              })
            }]}
            statusText={statusText}
            confirmLabel="OK"
            confirmDisabled={
              selectedEffectDiscardCards.length !== effectDiscardTargetCount
              || game.busy
            }
            onConfirm={() => {
              if (selectedEffectDiscardCards.length !== effectDiscardTargetCount) return;
              const instanceIds = selectedEffectDiscardCards.map((card) => card.instance_id);
              setEffectDiscardSelection([]);
              sendServerAction({
                type: 'complete_discard',
                instance_ids: instanceIds
              });
            }}
            secondaryLabel={isBurningDragon ? 'Bỏ qua' : 'Hủy'}
            secondaryDisabled={game.busy}
            onSecondary={() => {
              if (isBurningDragon) {
                sendServerAction({ type: 'skip_burning_dragon_effect' });
                return;
              }
              setEffectDiscardSelection([]);
              sendServerAction({ type: 'cancel_effect_discard' });
            }}
            getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
          />
        );
      })()}
      {whiteStoneRecoverPromptOpen && (
        <DuelCardPickerModal
          open
          titleId="white-stone-recover-title"
          eyebrow="BẠCH THẠCH CỔ ĐẠI"
          title="Loại bỏ Bạch Thạch Cổ Đại khỏi Mộ để lấy 1 Rồng Trắng Mắt Xanh lên tay?"
          subtitle="Chọn Rồng Trắng Mắt Xanh trong Mộ của bạn để thêm lên tay, hoặc bấm Bỏ qua nếu chưa muốn kích hoạt."
          groups={[{
            key: 'white-stone-blue-eyes',
            label: 'Mộ của bạn',
            items: whiteStoneBlueEyesTargets.map((card) => ({
              key: card.instance_id,
              card,
              selected: card.instance_id === whiteStoneTargetSelection,
              onSelect: () => setWhiteStoneTargetSelection(card.instance_id)
            }))
          }]}
          confirmLabel="Kích hoạt"
          confirmDisabled={!whiteStoneTargetSelection || game.busy}
          onConfirm={() => {
            if (!whiteStoneSourceCard?.instance_id || !whiteStoneTargetSelection) return;
            const sourceInstanceId = whiteStoneSourceCard.instance_id;
            const targetInstanceId = whiteStoneTargetSelection;
            setDismissedWhiteStoneKey(whiteStonePromptTurnKey);
            sendServerAction({
              type: 'activate_effect',
              source_instance_id: sourceInstanceId,
              effect_id: 'grave_recover',
              target_instance_ids: [targetInstanceId]
            });
          }}
          secondaryLabel="Bỏ qua"
          secondaryDisabled={game.busy}
          onSecondary={() => setDismissedWhiteStoneKey(whiteStonePromptTurnKey)}
          getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
        />
      )}
      {monsterDropChoice && createPortal(
        (() => {
          const requiredTributes = getRequiredTributes(monsterDropChoice.card);
          const selectedTributeIndexes = monsterDropChoice.tributeIndexes || [];
          const selectedTributeValue = getSelectedTributeValue(
            game?.field?.me?.mon || [],
            selectedTributeIndexes,
            monsterDropChoice.card
          );
          const tributesReady = selectedTributeValue === requiredTributes;
          const isGodCard = GOD_MONSTER_IDS.has(monsterDropChoice.card?.id);
          const isHorakhty = monsterDropChoice.card?.id === HORAKHTY_ID;
          const submitMonsterDrop = (mode) => {
            if (!tributesReady || game?.busy) return;
            const tributeInstanceIds = selectedTributeIndexes
              .map((slotIndex) => game?.field?.me?.mon?.[slotIndex]?.instance_id)
              .filter(Boolean);
            const { instanceId, zoneIndex } = monsterDropChoice;
            setMonsterDropChoice(null);
            setPendingHandPlacementId(instanceId);
            if (mode === 'set') {
              sendServerAction({
                type: 'set_card',
                instance_id: instanceId,
                zone_index: zoneIndex,
                tribute_instance_ids: tributeInstanceIds
              });
            } else {
              sendServerAction({
                type: 'summon',
                instance_id: instanceId,
                zone_index: zoneIndex,
                position: mode,
                tribute_instance_ids: tributeInstanceIds
              });
            }
          };

          return (
            <div
              className="duel-monster-drop-bar"
              role="dialog"
              aria-label={`Chọn thế triệu hồi cho ${monsterDropChoice.card?.name || 'quái thú'}`}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="duel-monster-drop-bar__header">
                <span>{monsterDropChoice.card?.name}</span>
                {requiredTributes > 0 && (
                  <span className="duel-monster-drop-bar__tribute-hint">
                    Hiến tế: {selectedTributeValue}/{requiredTributes}
                    {!tributesReady ? ' (chọn thêm quái thú trên sân)' : ''}
                  </span>
                )}
              </div>
              <div className="duel-monster-drop-bar__actions">
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-monster-drop-bar__btn"
                  disabled={!tributesReady || game?.busy}
                  onClick={() => submitMonsterDrop('attack')}
                >
                  Thế Công
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-monster-drop-bar__btn"
                  disabled={!tributesReady || isHorakhty || game?.busy}
                  onClick={() => submitMonsterDrop('defense')}
                >
                  Thế Thủ
                </button>
                <button
                  type="button"
                  className="btn btn--sm duel-monster-drop-bar__btn"
                  disabled={!tributesReady || isGodCard || game?.busy}
                  title={isGodCard ? 'Quái thú Thần không thể đặt úp' : undefined}
                  onClick={() => submitMonsterDrop('set')}
                >
                  Thế Thủ Úp
                </button>
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => setMonsterDropChoice(null)}
                >
                  Hủy
                </button>
              </div>
            </div>
          );
        })(),
        document.body
      )}

    </>
  );
}

export default DuelPage;