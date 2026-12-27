import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from '../../components/CardFace.jsx';
import CardDetailDialog from '../../components/CardDetailDialog.jsx';
import { warmupThousandKnivesRenderer } from '../../renderers/thousandKnivesRenderer.js';
import { warmupDarkBurningMagicRenderer } from '../../renderers/darkBurningMagicRenderer.js';
import { warmupCloneDragonRenderer } from '../../renderers/cloneDragonRenderer.js';
import { warmupBurstStreamRenderer } from '../../renderers/burstStreamRenderer.js';
import { mountOrichalcosBoardEffect } from '../../renderers/orichalcosRenderer.js';
import { playSliferLightningMotion } from '../../renderers/sliferLightningRenderer.js';
import { playCatapultTurtleFireball } from '../../renderers/catapultFireballRenderer.js';
import { drawSpellCounterBadge, playSpellCounterStream } from '../../renderers/spellCounterRenderer.js';
import { playKuribohLifeShieldBeam, playKuribohLifeShieldBreak } from '../../renderers/kuribohLifeShieldRenderer.js';
import { playMonsterRebornRevival } from '../../renderers/monsterRebornRenderer.js';
import { createRealtimeSocket } from '../../realtimeSocket.js';
import { getMaskedSearch, maskAddressBarToRoot, navigateMasked } from '../../utils/doubleTapFullscreen.js';
import { resolvePlayerAvatarImage } from '../../utils/avatarCatalog.js';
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
import PvpTurnTimerCanvas from '../../components/PvpTurnTimerCanvas.jsx';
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
  getBattleReportDetail,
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
import { useOnlinePresence } from '../../useOnlinePresence.js';

import DuelTargetFieldPopups from './DuelTargetFieldPopups.jsx';
import { createDuelPointerHandlers } from './duelPointerHandlers.js';
import { createDuelActionHandlers } from './duelActionHandlers.js';
import DuelDecisionModals from './DuelDecisionModals.jsx';
import { sendDuelServerAction } from './duelServerAction.js';
import { createDuelStageSession as createDuelStageSessionModule } from './duelStageSession.js';
import DuelChainPopups from './DuelChainPopups.jsx';
import {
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
} from './duelConstantsAndReducer.js';
import {
  FieldZoneEmblem,
  TurnBannerFrame,
  CardBack,
  BattlefieldMonster,
  DuelCard,
  AnimatedStatValue,
  AnimatedLifePoints,
  AnimatedDeckCount,
  EffectPromptSpeechBubble
} from './DuelWidgets.jsx';

function DuelPage() {
  const [game, dispatch] = useReducer(reducer, null);
  const latestGameRef = useRef(null);
  latestGameRef.current = game;
  const lastSyncedVersionRef = useRef(0);
  const [duelInitError, setDuelInitError] = useState('');
  const [matchId, setMatchId] = useState('');
  const [initialLpSettled, setInitialLpSettled] = useState(false);
  const isPvpModeUrl = typeof window !== 'undefined'
    && new URLSearchParams(getMaskedSearch()).get('mode') === 'pvp';
  const isReplayModeUrl = typeof window !== 'undefined'
    && new URLSearchParams(getMaskedSearch()).get('mode') === 'replay';
  const [replayData, setReplayData] = useState(null);
  const [replayStepIndex, setReplayStepIndex] = useState(0);
  const [replayPaused, setReplayPaused] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const replayDataRef = useRef(null);
  const replayStepIndexRef = useRef(0);
  const lastRenderedReplaySideRef = useRef(null);
  replayDataRef.current = replayData;
  replayStepIndexRef.current = replayStepIndex;

  const stripReplayMotions = (mappedGame) => {
    if (!mappedGame) return mappedGame;
    const stripList = (list) => (list || []).map((card) => (
      card ? { ...card, _motion: undefined, _motionDelay: undefined } : card
    ));
    return {
      ...mappedGame,
      isReplay: true,
      hand: {
        me: stripList(mappedGame.hand?.me),
        opp: stripList(mappedGame.hand?.opp)
      },
      field: {
        me: {
          ...mappedGame.field?.me,
          mon: stripList(mappedGame.field?.me?.mon),
          st: stripList(mappedGame.field?.me?.st),
          fieldZone: stripList(mappedGame.field?.me?.fieldZone)
        },
        opp: {
          ...mappedGame.field?.opp,
          mon: stripList(mappedGame.field?.opp?.mon),
          st: stripList(mappedGame.field?.opp?.st),
          fieldZone: stripList(mappedGame.field?.opp?.fieldZone)
        }
      }
    };
  };
  const [hoveredZone, setHoveredZone] = useState('');
  const [cocosError, setCocosError] = useState('');
  const [cocosFallback, setCocosFallback] = useState(false);
  const [zoneViewer, setZoneViewer] = useState(null);
  const [previewCard, setPreviewCard] = useState(null);
  const [handHoldPreview, setHandHoldPreview] = useState(null);
  const [graveRevealOverlay, setGraveRevealOverlay] = useState(null);
  const graveRevealElRef = useRef(null);
  const graveRevealFlashRef = useRef(null);
  const graveRevealResolveRef = useRef(null);
  const playGraveRevealOverlay = useCallback(({ card, board, duration = 1450 } = {}) => {
    if (!card) return Promise.resolve();
    const reduceMotion = window.matchMedia
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return Promise.resolve();
    const targetBoard = board || boardRef.current;
    const boardRect = targetBoard?.getBoundingClientRect?.();
    const layoutW = window.innerWidth || 1280;
    const layoutH = window.innerHeight || 720;
    const centerX = boardRect && boardRect.width > 0
      ? boardRect.left + boardRect.width / 2
      : layoutW / 2;
    const centerY = boardRect && boardRect.height > 0
      ? boardRect.top + boardRect.height / 2
      : layoutH * 0.48;
    const targetWidth = Math.min(230, layoutW * 0.28);
    const targetHeight = targetWidth * 1.44;
    return new Promise((resolve) => {
      if (graveRevealResolveRef.current) {
        graveRevealResolveRef.current();
      }
      graveRevealResolveRef.current = resolve;
      setGraveRevealOverlay({
        card,
        centerX,
        centerY,
        width: targetWidth,
        height: targetHeight,
        duration,
        key: Date.now()
      });
    });
  }, []);

  useEffect(() => {
    if (!graveRevealOverlay) return undefined;
    const visual = graveRevealElRef.current;
    const flash = graveRevealFlashRef.current;
    if (!visual || !flash) {
      setGraveRevealOverlay(null);
      const done = graveRevealResolveRef.current;
      graveRevealResolveRef.current = null;
      done?.();
      return undefined;
    }
    let cancelled = false;
    const { duration = 1450 } = graveRevealOverlay;
    const revealAnimation = visual.animate([
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.74)', filter: 'brightness(1)' },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1)', filter: 'brightness(1)', offset: 0.2 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.08)', filter: 'brightness(2.05)', offset: 0.34 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.02)', filter: 'brightness(1.06)', offset: 0.48 },
      { opacity: 1, transform: 'translate(-50%, -50%) scale(1.02)', filter: 'brightness(1)', offset: 0.64 },
      { opacity: 0, transform: 'translate(-50%, -50%) scale(0.92)', filter: 'brightness(1)' }
    ], {
      duration,
      easing: 'cubic-bezier(0.22, 0.72, 0.25, 1)',
      fill: 'forwards'
    });
    const flashAnimation = flash.animate([
      { opacity: 0, transform: 'scale(0.8)' },
      { opacity: 0, transform: 'scale(0.84)', offset: 0.2 },
      { opacity: 0.95, transform: 'scale(1.16)', offset: 0.34 },
      { opacity: 0, transform: 'scale(1.42)', offset: 0.54 },
      { opacity: 0, transform: 'scale(1.42)' }
    ], {
      duration,
      easing: 'ease-out',
      fill: 'forwards'
    });
    Promise.all([revealAnimation.finished, flashAnimation.finished])
      .catch(() => {})
      .finally(() => {
        if (cancelled) return;
        setGraveRevealOverlay(null);
        const done = graveRevealResolveRef.current;
        graveRevealResolveRef.current = null;
        done?.();
      });
    return () => {
      cancelled = true;
      revealAnimation.cancel();
      flashAnimation.cancel();
    };
  }, [graveRevealOverlay]);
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
  const [completedSummonMotions, setCompletedSummonMotions] = useState([]);
  const [manaGlowPendingKeys, setManaGlowPendingKeys] = useState([]);
  const scheduledSummonMotionsRef = useRef(new Set());
  const handledManaSummonKeysRef = useRef(new Set());
  const manaShieldTimersRef = useRef([]);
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
  const [dimensionFusionSelection, setDimensionFusionSelection] = useState([]);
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
  const [dismissedKuribohChainKey, setDismissedKuribohChainKey] = useState(null);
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
  const surrenderedRef = useRef(false);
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
  const lastHandledCoinSeqRef = useRef(0);
  const lastHandledSliferSeqRef = useRef(0);
  const lastHandledMobiusSeqRef = useRef(0);
  const lastHandledDiffusionSeqRef = useRef(0);
  const lastHandledBlackLusterSeqRef = useRef(0);
  const lastHandledHandRevealSeqRef = useRef(0);
  const lastHandledChaosEmperorSeqRef = useRef(0);
  const lastHandledRingOfDefenseSeqRef = useRef(0);
  const lastHandledRobbinGoblinSeqRef = useRef(0);
  const lastHandledLacoodaSeqRef = useRef(0);
  const lastHandledNibelungDrawSeqRef = useRef(0);
  const lastHandledDangerousMachineSeqRef = useRef(0);
  const lastHandledStandbyLpSeqRef = useRef(0);
  const lastHandledRykoAutoSeqRef = useRef(0);
  const lastHandledThousandKnivesSeqRef = useRef(0);
  const lastHandledDarkBurningMagicSeqRef = useRef(0);
  const lastHandledCloneDragonCopySeqRef = useRef(0);
  const lastHandledBurstStreamSeqRef = useRef(0);
  const warmedSpecialRenderersRef = useRef(new Set());

  useEffect(() => {
    if (!game?.ready || typeof window === 'undefined') return undefined;
    const ownedCards = [
      ...(game.hand?.me || []),
      ...(game.field?.me?.st || []),
      ...(game.field?.me?.mon || [])
    ];
    const warmupMap = {
      's-thousand-knives': warmupThousandKnivesRenderer,
      's-dark-burning-magic': warmupDarkBurningMagicRenderer,
      'm-clone-dragon': warmupCloneDragonRenderer,
      's-burst-stream-of-destruction': warmupBurstStreamRenderer
    };
    const timers = [];
    let delayOffset = 0;
    const baseDelay = game.turnCount <= 1 ? 2600 : 250;
    ownedCards.forEach((card) => {
      const cid = card?.id;
      if (!cid || !warmupMap[cid] || warmedSpecialRenderersRef.current.has(cid)) return;
      warmedSpecialRenderersRef.current.add(cid);
      const fn = warmupMap[cid];
      const timerId = window.setTimeout(() => {
        const run = () => { fn().catch(() => {}); };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(run, { timeout: 2000 });
        } else {
          run();
        }
      }, baseDelay + delayOffset);
      timers.push(timerId);
      delayOffset += 350;
    });
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [game?.ready, game?.turnCount, game?.hand?.me, game?.field?.me?.st, game?.field?.me?.mon]);
  const lastHandledSolidDragonNegateSeqRef = useRef(0);
  const lastHandledSolidDragonReturnSeqRef = useRef(0);
  const lastHandledCyberJarSeqRef = useRef(0);
  const [blueFlameSelectedId, setBlueFlameSelectedId] = useState(null);
  const [unionDetachConfirmCard, setUnionDetachConfirmCard] = useState(null);
  const [blueEyesAltSummonCard, setBlueEyesAltSummonCard] = useState(null);
  const [revealedHandBackId, setRevealedHandBackId] = useState(null);
  const [revealedOppHandCard, setRevealedOppHandCard] = useState(null);
  const lastHandledCatapultSeqRef = useRef(0);
  const lastHandledGiantGermSeqRef = useRef(0);
  const lastHandledKunaiChainSeqRef = useRef(0);
  const lastHandledGraveRevealSeqRef = useRef(0);
  const lastHandledMirrorSpellSeqRef = useRef(0);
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
  const isSpellcasterMonsterCard = (card) => {
    const race = String(card?.race || card?.monsterType || card?.tribe || '').toLowerCase();
    return race.includes('spellcaster') || race.includes('phù thủy');
  };
  const isMonsterSummoningNow = (card) => {
    const motion = card?._motion;
    if (typeof motion !== 'string') return false;
    if (!motion.endsWith('-summon') && !motion.endsWith('-clone')) return false;
    return !completedSummonMotions.includes(motion);
  };
  const isProtectedByFriendlyMana = (side, card) => {
    if (!card?.instance_id || card.faceDown || !isSpellcasterMonsterCard(card)) return false;
    const friendlyMons = game?.field?.[side]?.mon || [];
    const cardSeq = Number(card.summonSeq ?? card.summon_seq ?? 0);
    return friendlyMons.some((other) => {
      if (
        !other
        || other.id !== 'm-palladium-oracle-mana'
        || other.faceDown
        || other.monster_effects_negated
        || other.instance_id === card.instance_id
      ) return false;
      const otherSeq = Number(other.summonSeq ?? other.summon_seq ?? 0);
      if (card.id === 'm-palladium-oracle-mana' && !(otherSeq > cardSeq)) return false;
      const otherManaKey = `${other.instance_id}:${otherSeq}`;
      if (isMonsterSummoningNow(other) || manaGlowPendingKeys.includes(otherManaKey)) {
        return false;
      }
      return true;
    });
  };
  const kuribohShieldedMonsters = ['me', 'opp'].flatMap((side) => {
    const sideAllShielded = side === 'me' ? kuribohShieldMeActive : kuribohShieldOppActive;
    return (game?.field?.[side]?.mon || []).map((card, index) => {
      if (!card?.instance_id || burstingDestructionIds.includes(card.instance_id)) return null;
      if (isMonsterSummoningNow(card)) return null;
      const hasIndividualShield = (
        !card.faceDown
        && (
          Boolean(card.cannot_be_destroyed_by_battle)
          || isProtectedByFriendlyMana(side, card)
        )
      );
      if (!sideAllShielded && !hasIndividualShield) return null;
      return {
        instanceId: card.instance_id,
        zoneKey: `${side}-mon-${index}`,
        position: card.position || 'attack'
      };
    });
  }).filter(Boolean);
  const kuribohShieldSignature = kuribohShieldedMonsters
    .map((entry) => `${entry.instanceId}:${entry.zoneKey}`)
    .join(',');
  useEffect(() => {
    if (kuribohShieldSignature) setKuribohShieldLayerActive(true);
  }, [kuribohShieldSignature]);

  useEffect(() => () => {
    manaShieldTimersRef.current.forEach((t) => window.clearTimeout(t));
    manaShieldTimersRef.current = [];
  }, []);

  useEffect(() => {
    if (!game?.field) return;
    ['me', 'opp'].forEach((side) => {
      const mons = game.field[side]?.mon || [];
      mons.forEach((card, index) => {
        if (!card?.instance_id) return;
        const motion = card._motion;
        if (
          typeof motion === 'string'
          && (motion.endsWith('-summon') || motion.endsWith('-clone'))
          && !scheduledSummonMotionsRef.current.has(motion)
        ) {
          scheduledSummonMotionsRef.current.add(motion);
          const summonTimer = window.setTimeout(() => {
            setCompletedSummonMotions((prev) => (
              prev.includes(motion) ? prev : [...prev.slice(-40), motion]
            ));
            setKuribohShieldLayerActive(true);
          }, DUEL_SUMMON_DURATION_MS + 100);
          manaShieldTimersRef.current.push(summonTimer);
        }
        if (card.faceDown) return;
        const seq = Number(card.summonSeq ?? card.summon_seq ?? 0);
        if (card.id === 'm-palladium-oracle-mana' && !card.monster_effects_negated) {
          const manaKey = `${card.instance_id}:${seq}`;
          if (!handledManaSummonKeysRef.current.has(manaKey)) {
            handledManaSummonKeysRef.current.add(manaKey);
            const isFreshSummon = (
              typeof motion === 'string'
              && (motion.endsWith('-summon') || motion.endsWith('-clone'))
            );
            if (isFreshSummon) {
              setManaGlowPendingKeys((prev) => (
                prev.includes(manaKey) ? prev : [...prev, manaKey]
              ));
              const t = window.setTimeout(async () => {
                const manaZone = boardRef.current?.querySelector(`[data-zone="${side}-mon-${index}"]`);
                if (manaZone) {
                  try {
                    await playDuelEffectActivationGlow(manaZone, 620);
                  } catch (error) {
                    console.error('Không thể phát sáng Thần Quan Mana:', error);
                  }
                }
                setManaGlowPendingKeys((prev) => prev.filter((key) => key !== manaKey));
                setKuribohShieldLayerActive(true);
              }, DUEL_SUMMON_DURATION_MS + 100);
              manaShieldTimersRef.current.push(t);
            }
          }
        }
      });
    });
  }, [game?.field]);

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
      setDismissedKuribohChainKey(null);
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

  const preloadedArtworkUrlsRef = useRef(new Set());

  async function preloadCardArtworkImage(card, timeoutMs = 450) {
    if (!card || typeof Image !== 'function') return;
    const rawSrc = card.image || getDuelCardArtwork(card).src;
    if (!rawSrc || rawSrc.startsWith('data:')) return;
    const resolvedSrc = rawSrc.startsWith('assets/') ? `/${rawSrc}` : rawSrc;
    if (preloadedArtworkUrlsRef.current.has(resolvedSrc)) return;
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
        preloadedArtworkUrlsRef.current.add(resolvedSrc);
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
        preloadedArtworkUrlsRef.current.add(resolvedSrc);
        done();
      }
    });
  }

  async function preloadNewlyRevealedArtworks(previousGame, nextGame, timeoutMs = 500) {
    if (!nextGame) return;
    const prevIds = new Set([
      ...(previousGame?.field?.me?.mon || []),
      ...(previousGame?.field?.me?.st || []),
      ...(previousGame?.field?.me?.fieldZone || []),
      ...(previousGame?.field?.opp?.mon || []),
      ...(previousGame?.field?.opp?.st || []),
      ...(previousGame?.field?.opp?.fieldZone || []),
      ...(previousGame?.grave?.me || []),
      ...(previousGame?.grave?.opp || [])
    ].filter((c) => c && !c.faceDown && c.instance_id).map((c) => c.instance_id));
    const candidates = [
      ...(nextGame?.field?.me?.mon || []),
      ...(nextGame?.field?.me?.st || []),
      ...(nextGame?.field?.me?.fieldZone || []),
      ...(nextGame?.field?.opp?.mon || []),
      ...(nextGame?.field?.opp?.st || []),
      ...(nextGame?.field?.opp?.fieldZone || []),
      nextGame?.grave?.me?.[nextGame.grave.me.length - 1],
      nextGame?.grave?.opp?.[nextGame.grave.opp.length - 1]
    ].filter((c) => c && !c.faceDown && c.instance_id && !prevIds.has(c.instance_id));
    if (!candidates.length) return;
    await Promise.all(candidates.map((c) => preloadCardArtworkImage(c, timeoutMs)));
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
      't-solemn-judgment',
      't-heavy-storm-duster'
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
      's-graceful-dice',
      's-shrink',
      't-waboku',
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
          && !((updatedAttacker.id === 'm-revival-jam' || updatedAttacker.id === 'token-kuriboh') && !noBattleImpactOnDefender)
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
          const search = getMaskedSearch();
          const params = new URLSearchParams(search);
          const mode = params.get('mode');
          const pvpMatchId = params.get('match_id');
          const replayReportId = params.get('report_id');
          maskAddressBarToRoot(`/duel.html${search}`);
          if (mode === 'replay') {
            if (!replayReportId) {
              throw new Error('Thiếu mã chiến báo để phát lại. Hãy quay lại Đấu Trường.');
            }
            const reportResult = await getBattleReportDetail(replayReportId);
            const report = reportResult?.report;
            const defaultSide = report?.default_viewer_side === 'ai' ? 'ai' : 'player';
            const perspective = report?.perspectives?.[defaultSide];
            if (!report || !perspective?.initial_match) {
              throw new Error('Dữ liệu chiến báo không hợp lệ hoặc đã bị xóa.');
            }
            return {
              isReplay: true,
              replayReport: report,
              activeSide: defaultSide,
              match: perspective.initial_match,
              version: perspective.initial_match.version || 1
            };
          }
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
        if (result.isReplay && result.replayReport) {
          setReplayData({
            report: result.replayReport,
            perspectives: result.replayReport.perspectives,
            activeSide: result.activeSide
          });
          lastRenderedReplaySideRef.current = result.activeSide;
          setReplayStepIndex(0);
          setReplayPaused(false);
        }
        lastSyncedVersionRef.current = Math.max(
          lastSyncedVersionRef.current,
          Number(result.match?.version || 1)
        );
        const initialGame = {
          ...mapDuelMatch(result.match),
          ...(result.isReplay ? { isReplay: true } : {})
        };
        orichalcosPreexistingOnLoadRef.current = isOrichalcosActiveInGame(initialGame);
        setMatchId(result.match.match_id);
        dispatch({ type: 'initialize', game: initialGame });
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

  const createDuelStageSession = (sessionArgs) => createDuelStageSessionModule({
    ...sessionArgs,
    deps: {
      beginOrichalcosSequenceGate,
      boardRef,
      dispatch,
      game,
      hasMonsterStatDiff,
      hideDestroyedZones,
      holdOrichalcosMonstersStats,
      holdPreBuffNewMonsters,
      holdPreDestructionMonsterStats,
      holdUnseenRebornEntities,
      isOrichalcosActiveInGame,
      lastHandledBlackLusterSeqRef,
      lastHandledHandRevealSeqRef,
      lastHandledCatapultSeqRef,
      lastHandledGiantGermSeqRef,
      lastHandledKunaiChainSeqRef,
      lastHandledGraveRevealSeqRef,
      lastHandledMirrorSpellSeqRef,
      playGraveRevealOverlay,
      lastHandledChaosEmperorSeqRef,
      lastHandledCoinSeqRef,
      lastHandledCyberJarSeqRef,
      lastHandledDiceSeqRef,
      lastHandledDiffusionSeqRef,
      lastHandledKuribohLifeShieldSeqRef,
      lastHandledLacoodaSeqRef,
      lastHandledLifeShieldBreakSeqRef,
      lastHandledMobiusSeqRef,
      lastHandledNibelungDrawSeqRef,
      lastHandledDangerousMachineSeqRef,
      lastHandledStandbyLpSeqRef,
      lastHandledRykoAutoSeqRef,
      lastHandledThousandKnivesSeqRef,
      lastHandledDarkBurningMagicSeqRef,
      lastHandledCloneDragonCopySeqRef,
      lastHandledBurstStreamSeqRef,
      lastHandledSolidDragonNegateSeqRef,
      lastHandledSolidDragonReturnSeqRef,
      lastHandledRebornSeqRef,
      lastHandledRingOfDefenseSeqRef,
      lastHandledRobbinGoblinSeqRef,
      lastHandledScarecrowSeqRef,
      lastHandledSliferSeqRef,
      lastHandledSpellCounterSeqRef,
      markBurstingTarget,
      orichalcosGateRef,
      playBattleMotionForAction,
      playTransientNegateAttackChain,
      preloadCardArtworkImage,
      preloadNewlyRevealedArtworks,
      preserveOppDrawnHand,
      releaseAndWaitOrichalcosIntro,
      resolveTargetInstanceId,
      scarecrowAttackLockChains,
      setAiAttackArrow,
      setAiEquipTargetZoneKey,
      setAttackLockChainLayerActive,
      setBurstingDestructionIds,
      setDestroyedFieldIds,
      setDisplayedKuribohLifeShield,
      setKuribohFormationKey,
      setKuribohLifeShieldFormationKey,
      setKuribohLifeShieldImpactKey,
      setKuribohLifeShieldLayerActive,
      setNibelungGlowingIds,
      setRevealedHandBackId,
      setRevealedOppHandCard,
      setScarecrowAttackLockChains,
      setTransientAttackLockChains,
      setTransientKuribohShield,
      setTransientKuribohShieldOpp,
      setTrapFlippingIds,
      showAttackDeclarationArrow,
      showEffectTargetArrow,
      stripHandledRebornMotionsSince,
      wrapRef,
    }
  });

  useEffect(() => {
    if (!matchId || !game?.authoritative || game.mode !== 'pvp' || game.over || isReplayModeUrl) {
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
      if (cancelled || res?.unchanged || !res?.match || resultExplosionStartedRef.current || surrenderedRef.current) return false;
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
        scheduleNext(25);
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
                  ...(res.match?.chain?.links || []).map((link) => link?.source_instance_id),
                  ...(pvpPlan.actionStages || []).map((stage) => stage?.sourceInstanceId)
                ].filter((id) => typeof id === 'string' && id)
              );
              settledGame = await anim.runActionStages(
                pvpPlan.actionStages,
                displayedGame,
                {
                  activatedSourceIds,
                  allowGraveTrapFlipForAllStages: false,
                  runDicePerStage: true
                }
              );
            }
          } catch (stageError) {
            console.error('Lỗi khi phát hiệu ứng PvP:', stageError);
          } finally {
            const rawFinalSyncedGame = mapDuelMatch(res.match, settledGame);
            const preserveNewZoneMotions = (zoneKey) => (side) => {
              const prevIds = new Set(
                (currentDisplayed?.field?.[side]?.[zoneKey] || [])
                  .map((c) => c?.instance_id)
                  .filter(Boolean)
              );
              const settledById = new Map(
                (settledGame?.field?.[side]?.[zoneKey] || [])
                  .filter((c) => c?.instance_id && c._motion)
                  .map((c) => [c.instance_id, c])
              );
              return (rawFinalSyncedGame?.field?.[side]?.[zoneKey] || []).map((c) => {
                if (!c?.instance_id || c._motion || prevIds.has(c.instance_id)) return c;
                const settledCard = settledById.get(c.instance_id);
                if (!settledCard?._motion) return c;
                return {
                  ...c,
                  _motion: settledCard._motion,
                  ...(settledCard._motionDelay != null ? { _motionDelay: settledCard._motionDelay } : {})
                };
              });
            };
            const finalSyncedGame = rawFinalSyncedGame?.field
              ? {
                  ...rawFinalSyncedGame,
                  field: {
                    me: {
                      ...rawFinalSyncedGame.field.me,
                      mon: preserveNewZoneMotions('mon')('me'),
                      st: preserveNewZoneMotions('st')('me'),
                      fieldZone: preserveNewZoneMotions('fieldZone')('me')
                    },
                    opp: {
                      ...rawFinalSyncedGame.field.opp,
                      mon: preserveNewZoneMotions('mon')('opp'),
                      st: preserveNewZoneMotions('st')('opp'),
                      fieldZone: preserveNewZoneMotions('fieldZone')('opp')
                    }
                  }
                }
              : rawFinalSyncedGame;
            const maskedFinalGame = anim.maskExodiaOutcomeForVideo(
              finalSyncedGame,
              displayedGame
            );
            if (!(maskedFinalGame?.over && maskedFinalGame?.abandonBy)) {
              await preloadNewlyRevealedArtworks(displayedGame, maskedFinalGame, 80);
            }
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
        scheduleNext(queuedWsResponse ? 25 : 200);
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
  }, [matchId, game?.authoritative, game?.mode, game?.over, isReplayModeUrl]);

  const handleExitReplay = () => {
    setSettingsMenuOpen(false);
    navigateMasked('/index.html?arena=pvp');
  };

  const handleToggleReplayPerspective = () => {
    const currentReplay = replayDataRef.current;
    if (!currentReplay) return;
    const nextSide = currentReplay.activeSide === 'player' ? 'ai' : 'player';
    const perspective = currentReplay.perspectives?.[nextSide];
    if (!perspective) return;
    const updatedReplay = { ...currentReplay, activeSide: nextSide };
    replayDataRef.current = updatedReplay;
    setReplayData(updatedReplay);
    if (actionBusyRef.current) return;
    const step = replayStepIndexRef.current;
    const rawMatch = step > 0 && perspective.events?.[step - 1]?.match
      ? perspective.events[step - 1].match
      : perspective.initial_match;
    if (!rawMatch) return;
    lastRenderedReplaySideRef.current = nextSide;
    lastSyncedVersionRef.current = Number(rawMatch.version || 1);
    dispatch({ type: 'serverSync', game: stripReplayMotions(mapDuelMatch(rawMatch)) });
  };

  const handleRestartReplay = () => {
    if (!replayData) return;
    const perspective = replayData.perspectives?.[replayData.activeSide];
    if (!perspective?.initial_match) return;
    resultExplosionStartedRef.current = false;
    setResultPopupOpen(false);
    setResultExplosionDone(false);
    setBurstingDestructionIds([]);
    setDestroyedFieldIds([]);
    setTransientAttackLockChains([]);
    setAiAttackArrow(null);
    const mapped = { ...mapDuelMatch(perspective.initial_match), isReplay: true };
    lastSyncedVersionRef.current = Number(perspective.initial_match.version || 1);
    setReplayStepIndex(0);
    setReplayPaused(false);
    dispatch({ type: 'serverSync', game: mapped });
  };

  const hasReplayData = Boolean(replayData);

  useEffect(() => {
    const currentReplay = replayDataRef.current;
    if (!isReplayModeUrl || !currentReplay || replayPaused) return undefined;
    const perspective = currentReplay.perspectives?.[currentReplay.activeSide];
    const events = perspective?.events || [];
    if (replayStepIndex >= events.length) return undefined;

    let cancelled = false;
    const stepDelay = Math.max(80, Math.round(520 / (replaySpeed || 1)));
    const timer = window.setTimeout(async () => {
      if (cancelled || actionBusyRef.current) return;
      const latestReplay = replayDataRef.current;
      const latestSide = latestReplay?.activeSide || currentReplay.activeSide;
      const activeEvents = latestReplay?.perspectives?.[latestSide]?.events || events;
      const ev = activeEvents[replayStepIndex];
      if (!ev?.match) {
        setReplayStepIndex((prev) => prev + 1);
        return;
      }
      const currentDisplayed = latestGameRef.current || game;
      const prevRawMatch = replayStepIndex > 0
        ? activeEvents[replayStepIndex - 1]?.match
        : latestReplay?.perspectives?.[latestSide]?.initial_match;
      const sideSwitchedBeforeStep = lastRenderedReplaySideRef.current !== latestSide;
      const normalizedDisplayed = sideSwitchedBeforeStep && prevRawMatch
        ? stripReplayMotions(mapDuelMatch(prevRawMatch))
        : currentDisplayed;
      if (sideSwitchedBeforeStep) {
        lastRenderedReplaySideRef.current = latestSide;
      }
      const pvpPlan = createPvpPollStages(
        normalizedDisplayed,
        [ev],
        ev.match,
        Number(normalizedDisplayed?.version || lastSyncedVersionRef.current || 0),
        { includeSelfActions: true }
      );
      if (!pvpPlan) {
        const directGame = { ...mapDuelMatch(ev.match, currentDisplayed), isReplay: true };
        lastSyncedVersionRef.current = Number(ev.match.version || lastSyncedVersionRef.current);
        dispatch({ type: 'serverSync', game: directGame });
        setReplayStepIndex((prev) => prev + 1);
        return;
      }
      actionBusyRef.current = true;
      try {
        let displayedGame = pvpPlan.initialPreviousGame || currentDisplayed;
        if (displayedGame !== currentDisplayed) {
          dispatch({ type: 'serverSync', game: { ...displayedGame, isReplay: true } });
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
                ...(ev.match?.chain?.links || []).map((link) => link?.source_instance_id),
                ...(pvpPlan.actionStages || []).map((stage) => stage?.sourceInstanceId)
              ].filter((id) => typeof id === 'string' && id)
            );
            settledGame = await anim.runActionStages(
              pvpPlan.actionStages,
              displayedGame,
              {
                activatedSourceIds,
                allowGraveTrapFlipForAllStages: false,
                runDicePerStage: true
              }
            );
          }
        } catch (stageError) {
          console.error('Lỗi khi phát lại diễn biến trận đấu:', stageError);
        } finally {
          if (!cancelled) {
            const afterReplay = replayDataRef.current;
            const afterSide = afterReplay?.activeSide || latestSide;
            const afterEvents = afterReplay?.perspectives?.[afterSide]?.events;
            const targetMatch = afterEvents?.[replayStepIndex]?.match || ev.match;
            const sideSwitchedDuringStep = afterSide !== latestSide || lastRenderedReplaySideRef.current !== afterSide;
            const finalSyncedGame = { ...mapDuelMatch(targetMatch, settledGame), isReplay: true };
            const maskedFinalGame = anim.maskExodiaOutcomeForVideo(finalSyncedGame, displayedGame);
            await preloadNewlyRevealedArtworks(displayedGame, maskedFinalGame);
            const nextFinalGame = sideSwitchedDuringStep
              ? stripReplayMotions(maskedFinalGame)
              : maskedFinalGame;
            lastRenderedReplaySideRef.current = afterSide;
            dispatch({ type: 'serverSync', game: { ...nextFinalGame, isReplay: true } });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            setTransientAttackLockChains([]);
            setTransientKuribohShield(false);
            setTransientKuribohShieldOpp(false);
            setAiAttackArrow(null);
            lastSyncedVersionRef.current = Math.max(
              lastSyncedVersionRef.current,
              pvpPlan.incomingVersion
            );
          }
        }
      } finally {
        actionBusyRef.current = false;
        if (!cancelled) {
          setReplayStepIndex((prev) => prev + 1);
        }
      }
    }, stepDelay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [isReplayModeUrl, hasReplayData, replayStepIndex, replayPaused, replaySpeed]);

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
  const orichalcosPreexistingOnLoadRef = useRef(false);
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
  const {
    getEffectTargetFallback,
    openMstChoice,
    activateEffect,
    activateSpellFromHand,
    playSelectedCard,
    handleZoneAction,
    handleAction
  } = createDuelActionHandlers({
    canDragSetTargetSpell: (...args) => canDragSetTargetSpell(...args),
    dispatch,
    game,
    monsterDropChoice,
    sendServerAction,
    setBlizzardPromptSourceId,
    setBlizzardTargetSelection,
    setChaosEmperorConfirmSourceId,
    setLightningStormChoiceSourceId,
    setMonsterDropChoice,
    setMstChoice,
    setMstChoiceSelection,
    setPendingHandPlacementId,
    orichalcosActive: isOrichalcosActiveInGame(game)
  });
  const {
    openCardPreview,
    canDragEquipSpell,
    canDragTargetSpell,
    canDragSetTargetSpell,
    startEquipSpellPointer,
    canDragSpellTrapCard,
    canDragMonsterCard,
    isValidMonsterDropIndex,
    startHandHoldPreview,
    closeHandHoldPreview,
    startMonsterDragPointer,
    startSpellTrapDragPointer,
    startEffectTargetPointer,
    canMonsterChangeBattlePosition,
    handleAttackPointerDown,
    handleAttackPointerMove,
    clearAttackPointer,
    handleAttackPointerUp,
    handleAttackClickCapture,
    handleBlankClick
  } = createDuelPointerHandlers({
    activateSpellFromHand,
    attackPointerRef,
    boardRef,
    dispatch,
    game,
    getEffectTargetFallback,
    handHoldCardRef,
    handHoldClosingRef,
    handHoldPanelRef,
    handHoldPendingRef,
    handHoldPreview,
    handHoldTimerRef,
    handleAction,
    lastDragArrowActiveRef,
    lastDragArrowEmitRef,
    matchId,
    monsterDropChoice,
    pvpWsSocketRef,
    sendServerAction,
    setAttackDrag,
    setAttackWarningBubble,
    setHandHoldPreview,
    setLavaGolemPrompt,
    setLavaGolemSelectedIds,
    setMonsterDropChoice,
    setPendingHandPlacementId,
    setPreviewCard,
    setSpellDropChoice,
    spellDropChoice,
    suppressAttackClickRef,
    wrapRef,
    orichalcosActive: isOrichalcosActiveInGame(game)
  });

  useEffect(() => {
    if (!handHoldPreview) return undefined;
    // Đảm bảo đóng xem trước khi thả tay hoặc bị hệ thống hủy chạm trên điện thoại
    const handleWindowPointerEnd = (event) => {
      if (
        event.type === 'pointerup'
        && event.pointerId != null
        && handHoldPreview.pointerId != null
        && event.pointerId !== handHoldPreview.pointerId
      ) {
        return;
      }
      closeHandHoldPreview();
    };
    const handleWindowTouchEnd = (event) => {
      if (!event.touches || event.touches.length === 0) {
        closeHandHoldPreview();
      }
    };
    const handleWindowBlur = () => {
      closeHandHoldPreview();
    };
    window.addEventListener('pointerup', handleWindowPointerEnd, true);
    window.addEventListener('pointercancel', handleWindowPointerEnd, true);
    window.addEventListener('touchend', handleWindowTouchEnd, true);
    window.addEventListener('touchcancel', handleWindowTouchEnd, true);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointerup', handleWindowPointerEnd, true);
      window.removeEventListener('pointercancel', handleWindowPointerEnd, true);
      window.removeEventListener('touchend', handleWindowTouchEnd, true);
      window.removeEventListener('touchcancel', handleWindowTouchEnd, true);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [handHoldPreview, closeHandHoldPreview]);

  useEffect(() => {
    if (game?.lp && !initialLpSettled) {
      setInitialLpSettled(true);
    }
  }, [Boolean(game?.lp), initialLpSettled]);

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
      const skipIntro = Boolean(orichalcosPreexistingOnLoadRef.current);
      orichalcosPreexistingOnLoadRef.current = false;
      mountOrichalcosBoardEffect(boardRef.current, {
        skipIntro,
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
      if (orichalcosPreexistingOnLoadRef.current) {
        startSealAnimation();
      }
      if (audio) {
        audio.loop = true;
        audio.src = '/assets/music/bgm/Orichalcosbgm.mp3';
        try {
          audio.currentTime = 0;
        } catch {
          // bỏ qua lỗi tua thời gian phát
        }
        let musicOn = true;
        try {
          musicOn = window.localStorage.getItem('yugioh.music') !== 'off';
        } catch {
          // bỏ qua lỗi lưu trữ cục bộ
        }
        if (musicOn && !bgmStoppedForResultRef.current) {
          if (orichalcosEffectStartedRef.current) {
            const req = audio.play();
            if (req && typeof req.catch === 'function') {
              req.catch((error) => {
                console.warn('Không phát được nhạc Orichalcos:', error);
              });
            }
            return undefined;
          }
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
      // bỏ qua lỗi lưu trữ cục bộ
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
      // bỏ qua lỗi lưu trữ cục bộ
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
      lastHandledCoinSeqRef.current = 0;
      lastHandledSliferSeqRef.current = 0;
      lastHandledMobiusSeqRef.current = 0;
      lastHandledDiffusionSeqRef.current = 0;
      lastHandledBlackLusterSeqRef.current = 0;
      lastHandledHandRevealSeqRef.current = 0;
      lastHandledChaosEmperorSeqRef.current = 0;
      lastHandledRingOfDefenseSeqRef.current = 0;
      lastHandledRobbinGoblinSeqRef.current = 0;
      lastHandledLacoodaSeqRef.current = 0;
      lastHandledNibelungDrawSeqRef.current = 0;
      lastHandledDangerousMachineSeqRef.current = 0;
      lastHandledStandbyLpSeqRef.current = 0;
      lastHandledRykoAutoSeqRef.current = 0;
      lastHandledThousandKnivesSeqRef.current = 0;
      lastHandledDarkBurningMagicSeqRef.current = 0;
      lastHandledCloneDragonCopySeqRef.current = 0;
      lastHandledBurstStreamSeqRef.current = 0;
      lastHandledSolidDragonNegateSeqRef.current = 0;
      lastHandledSolidDragonReturnSeqRef.current = 0;
      lastHandledCyberJarSeqRef.current = 0;
      lastHandledCatapultSeqRef.current = 0;
      lastHandledGiantGermSeqRef.current = 0;
      lastHandledKunaiChainSeqRef.current = 0;
      lastHandledGraveRevealSeqRef.current = 0;
      lastHandledMirrorSpellSeqRef.current = 0;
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
    if (!prev) {
      const maxSeq = (list) => (Array.isArray(list) ? list : []).reduce(
        (max, item) => Math.max(max, Number(item?.seq || 0)),
        0
      );
      lastHandledDiceSeqRef.current = Math.max(lastHandledDiceSeqRef.current, Number(game?.lastDiceRoll?.seq || 0));
      lastHandledCoinSeqRef.current = Math.max(lastHandledCoinSeqRef.current, Number(game?.lastCoinToss?.seq || 0));
      lastHandledSliferSeqRef.current = Math.max(lastHandledSliferSeqRef.current, maxSeq(game?.lastSliferTriggers));
      lastHandledMobiusSeqRef.current = Math.max(lastHandledMobiusSeqRef.current, maxSeq(game?.lastMobiusTriggers));
      lastHandledDiffusionSeqRef.current = Math.max(lastHandledDiffusionSeqRef.current, maxSeq(game?.lastDiffusionEvents));
      lastHandledBlackLusterSeqRef.current = Math.max(lastHandledBlackLusterSeqRef.current, maxSeq(game?.lastBlackLusterTriggers));
      lastHandledHandRevealSeqRef.current = Math.max(lastHandledHandRevealSeqRef.current, maxSeq(game?.lastHandRevealEvents));
      lastHandledChaosEmperorSeqRef.current = Math.max(lastHandledChaosEmperorSeqRef.current, maxSeq(game?.lastChaosEmperorTriggers));
      lastHandledRingOfDefenseSeqRef.current = Math.max(lastHandledRingOfDefenseSeqRef.current, maxSeq(game?.lastRingOfDefenseEvents));
      lastHandledRobbinGoblinSeqRef.current = Math.max(lastHandledRobbinGoblinSeqRef.current, maxSeq(game?.lastRobbinGoblinEvents));
      lastHandledLacoodaSeqRef.current = Math.max(lastHandledLacoodaSeqRef.current, maxSeq(game?.lastLacoodaEvents));
      lastHandledNibelungDrawSeqRef.current = Math.max(lastHandledNibelungDrawSeqRef.current, maxSeq(game?.lastNibelungDrawEvents));
      lastHandledDangerousMachineSeqRef.current = Math.max(lastHandledDangerousMachineSeqRef.current, maxSeq(game?.lastDangerousMachineEvents));
      lastHandledStandbyLpSeqRef.current = Math.max(lastHandledStandbyLpSeqRef.current, maxSeq(game?.lastStandbyLpEvents));
      lastHandledRykoAutoSeqRef.current = Math.max(lastHandledRykoAutoSeqRef.current, maxSeq(game?.lastRykoAutoEvents));
      lastHandledThousandKnivesSeqRef.current = Math.max(lastHandledThousandKnivesSeqRef.current, maxSeq(game?.lastThousandKnivesEvents));
      lastHandledDarkBurningMagicSeqRef.current = Math.max(lastHandledDarkBurningMagicSeqRef.current, maxSeq(game?.lastDarkBurningMagicEvents));
      lastHandledCloneDragonCopySeqRef.current = Math.max(lastHandledCloneDragonCopySeqRef.current, maxSeq(game?.lastCloneDragonCopyEvents));
      lastHandledBurstStreamSeqRef.current = Math.max(lastHandledBurstStreamSeqRef.current, maxSeq(game?.lastBurstStreamEvents));
      lastHandledSolidDragonNegateSeqRef.current = Math.max(lastHandledSolidDragonNegateSeqRef.current, maxSeq(game?.lastSolidDragonNegateEvents));
      lastHandledSolidDragonReturnSeqRef.current = Math.max(lastHandledSolidDragonReturnSeqRef.current, maxSeq(game?.lastSolidDragonReturnEvents));
      lastHandledCyberJarSeqRef.current = Math.max(lastHandledCyberJarSeqRef.current, maxSeq(game?.lastCyberJarEvents));
      lastHandledCatapultSeqRef.current = Math.max(lastHandledCatapultSeqRef.current, maxSeq(game?.lastCatapultEvents));
      lastHandledGiantGermSeqRef.current = Math.max(lastHandledGiantGermSeqRef.current, maxSeq(game?.lastGiantGermEvents));
      lastHandledKunaiChainSeqRef.current = Math.max(lastHandledKunaiChainSeqRef.current, maxSeq(game?.lastKunaiChainEvents));
      lastHandledGraveRevealSeqRef.current = Math.max(lastHandledGraveRevealSeqRef.current, maxSeq(game?.lastGraveRevealEvents));
      lastHandledMirrorSpellSeqRef.current = Math.max(lastHandledMirrorSpellSeqRef.current, maxSeq(game?.lastMirrorSpellEvents));
      lastHandledScarecrowSeqRef.current = Math.max(lastHandledScarecrowSeqRef.current, maxSeq(game?.lastScarecrowEvents));
      lastHandledKuribohLifeShieldSeqRef.current = Math.max(
        lastHandledKuribohLifeShieldSeqRef.current,
        maxSeq(game?.lastKuribohLifeShieldEvents)
      );
      lastHandledLifeShieldBreakSeqRef.current = Math.max(
        lastHandledLifeShieldBreakSeqRef.current,
        maxSeq(game?.lastLifeShieldBreakEvents)
      );
      lastHandledSpellCounterSeqRef.current = Math.max(
        lastHandledSpellCounterSeqRef.current,
        maxSeq(game?.lastSpellCounterEvents)
      );
      lastHandledRebornSeqRef.current = Math.max(lastHandledRebornSeqRef.current, maxSeq(game?.lastRebornEvents));
      if ((game?.kuribohLifeShield?.me || 0) > 0 || (game?.kuribohLifeShield?.opp || 0) > 0) {
        setDisplayedKuribohLifeShield({
          me: game.kuribohLifeShield.me || 0,
          opp: game.kuribohLifeShield.opp || 0
        });
        setKuribohLifeShieldLayerActive(true);
      }
      return;
    }

    const prevFaceDownKeys = new Set();
    [...prev.meMon, ...prev.meSt, prev.meField, ...prev.oppMon, ...prev.oppSt, prev.oppField]
      .forEach((slot) => {
        if (slot?.faceDown && slot.key) prevFaceDownKeys.add(slot.key);
      });

    const isNewlySetSlot = (curSlot, prevSlot) => {
      if (!curSlot?.faceDown) return false;
      if (curSlot.key && prevFaceDownKeys.has(curSlot.key)) return false;
      // Úp mặt lại cùng một lá bài đang ở ô này (ví dụ: Bù Nhìn Sắt)
      // thì không phát lại hiệu ứng âm thanh đặt bài từ tay xuống sân.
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
        // bỏ qua lỗi tua thời gian phát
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

  const stopAllAnimationsAndEffectsForSurrender = () => {
    surrenderedRef.current = true;
    actionBusyRef.current = false;
    exodiaFinalGameRef.current = null;
    setAiAttackArrow(null);
    setPvpRemoteArrow(null);
    setAttackDrag(null);
    setBurstingDestructionIds([]);
    setDestroyedFieldIds([]);
    setTrapFlippingIds([]);
    setNibelungGlowingIds([]);
    setTransientAttackLockChains([]);
    setScarecrowAttackLockChains([]);
    setTransientKuribohShield(false);
    setTransientKuribohShieldOpp(false);
    setPendingHandPlacementId(null);
    setMonsterDropChoice(null);
    setMstChoice(null);
    setBlizzardPromptSourceId(null);
    setWhiteStoneTargetSelection('');
    setTrickyPromptSourceId(null);
    setLightningStormChoiceSourceId(null);
    const boardEl = boardRef.current;
    const boardParent = boardEl?.parentElement;
    [boardEl, boardParent].forEach((container) => {
      if (!container?.querySelectorAll) return;
      container.querySelectorAll(
        '.duel-battle-impact, .duel-destruction-canvas, .duel-chain-reveal, .duel-chain-reveal__scrim, .duel-trap-flip, .duel-mill-flyer, .duel-counterbalance-aura'
      ).forEach((node) => node.remove());
    });
  };

  async function sendServerAction(action, targetFallback = null) {
    if (isReplayModeUrl || surrenderedRef.current) return null;
    return sendDuelServerAction(action, targetFallback, {
      actionBusyRef,
      beginOrichalcosSequenceGate,
      boardRef,
      createDuelStageSession,
      dispatch,
      exodiaFinalGameRef,
      game,
      hasMonsterStatDiff,
      hideDestroyedZones,
      holdOrichalcosMonstersStats,
      holdPreBuffNewMonsters,
      holdPreDestructionMonsterStats,
      holdUnseenRebornEntities,
      isOrichalcosActiveInGame,
      lastHandledBlackLusterSeqRef,
      lastHandledHandRevealSeqRef,
      lastHandledCatapultSeqRef,
      lastHandledGiantGermSeqRef,
      lastHandledKunaiChainSeqRef,
      lastHandledGraveRevealSeqRef,
      lastHandledMirrorSpellSeqRef,
      playGraveRevealOverlay,
      lastHandledChaosEmperorSeqRef,
      lastHandledCoinSeqRef,
      lastHandledCyberJarSeqRef,
      lastHandledDiceSeqRef,
      lastHandledDiffusionSeqRef,
      lastHandledKuribohLifeShieldSeqRef,
      lastHandledLacoodaSeqRef,
      lastHandledMobiusSeqRef,
      lastHandledNibelungDrawSeqRef,
      lastHandledDangerousMachineSeqRef,
      lastHandledStandbyLpSeqRef,
      lastHandledRykoAutoSeqRef,
      lastHandledThousandKnivesSeqRef,
      lastHandledDarkBurningMagicSeqRef,
      lastHandledCloneDragonCopySeqRef,
      lastHandledBurstStreamSeqRef,
      lastHandledSolidDragonNegateSeqRef,
      lastHandledSolidDragonReturnSeqRef,
      lastHandledRebornSeqRef,
      lastHandledRingOfDefenseSeqRef,
      lastHandledRobbinGoblinSeqRef,
      lastHandledScarecrowSeqRef,
      lastHandledSliferSeqRef,
      lastHandledSpellCounterSeqRef,
      lastSyncedVersionRef,
      markBurstingTarget,
      matchId,
      orichalcosGateRef,
      playBattleMotionForAction,
      playTransientNegateAttackChain,
      preloadCardArtworkImage,
      preloadNewlyRevealedArtworks,
      preserveOppDrawnHand,
      releaseAndWaitOrichalcosIntro,
      setAiAttackArrow,
      setAiEquipTargetZoneKey,
      setAttackLockChainLayerActive,
      setBurstingDestructionIds,
      setDestroyedFieldIds,
      setKuribohFormationKey,
      setNibelungGlowingIds,
      setRevealedHandBackId,
      setRevealedOppHandCard,
      setPendingHandPlacementId,
      setTransientAttackLockChains,
      setTransientKuribohShield,
      setTransientKuribohShieldOpp,
      setTrapFlippingIds,
      showAttackDeclarationArrow,
      stripHandledRebornMotionsSince,
      surrenderedRef,
      wrapRef,
    });
  }

  sendServerActionRef.current = sendServerAction;

  useEffect(() => {
    if (
      isReplayModeUrl
      || !matchId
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
    if (isReplayModeUrl || !shouldSchedulePendingBattleResolution(game, matchId)) {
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
                syncDecode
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
      && monsterDropChoice?.tributeIndexes?.includes(index)
    );
    const isEffectSource = Boolean(
      (
        game?.effectMode === 'targeted-effect'
        && !['m-night-assailant', 'm-crass-clown', 's-emergency-provisions', 's-twin-twisters', 's-dicephoon', 's-dangerous-machine-type-6', 'm-blue-eyes-solid-dragon', 'm-ryko-lightsworn-hunter', 's-thousand-knives', 'm-clone-dragon'].includes(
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
      && (
        actionType === 'blueFlameSwordsmanEffect'
          ? game?.phaseIndex === 3
          : [2, 4].includes(game?.phaseIndex)
      )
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
      if (actionType === 'cloneDragonCopiedEffect') {
        const opt = card?.copy_effect_options?.[0];
        if (opt) {
          activateEffect(
            opt.source_instance_id,
            opt.effect_id,
            opt.target_instance_ids || []
          );
        }
        return;
      }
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
            compactEquipFrame={Boolean(kind === 'st' && !card.faceDown && ['monster', 'fusion'].includes(category))}
            showUnionDetachButton={Boolean(
              who === 'me'
              && game?.turn === 'me'
              && isMainPhase(game.phaseIndex)
              && kind === 'st'
              && !card.faceDown
              && Boolean(card.union_equipped || card.unionEquipped)
              && ['m-y-dragon-head', 'm-z-metal-tank'].includes(card.id)
            )}
            unionDetachDisabled={!Boolean(
              canDetachUnionMonster(game, card)
              && !game?.busy
              && !game?.over
              && game?.chain?.status === 'closed'
              && !game?.pendingEffect
            )}
            onUnionDetachClick={() => setUnionDetachConfirmCard(card)}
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
        {who === 'me'
          && kind === 'st'
          && card?.faceDown
          && card.type === 'spell'
          && card.spellType === 'Tức Thời'
          && game?.turn === 'me'
          && [2, 3, 4].includes(game?.phaseIndex)
          && !game?.busy
          && !game?.over
          && !game?.pendingDecision
          && game?.chain?.status === 'closed'
          && (card.setTurn == null || card.setTurn < game.turnCount)
          && !(card?.instance_id && destroyedFieldIds.includes(card.instance_id)) && (
          <button
            type="button"
            className="btn btn--sm btn--gold"
            style={{
              position: 'absolute',
              top: '-28px',
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 55,
              padding: '2px 9px',
              fontSize: '11px',
              lineHeight: '1.3',
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(0, 0, 0, 0.55)'
            }}
            onClick={(event) => {
              event.stopPropagation();
              activateEffect(card.instance_id);
            }}
          >
            Kích hoạt
          </button>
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
  useEffect(() => {
    setDimensionFusionSelection([]);
  }, [game?.pendingDecision?.type, game?.pendingDecision?.stage, game?.pendingDecision?.source_instance_id]);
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
          <a
            href="/"
            onClick={(event) => {
              event.preventDefault();
              navigateMasked('/index.html');
            }}
          >
            Quay lại sảnh để chọn hoặc chỉnh sửa bộ bài
          </a>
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
        {((attackDrag && (!['spell-trap-place', 'monster-place'].includes(attackDrag.kind) || attackDrag.showArrow)) || displayedOppArrow) && attackArrowStart && attackArrowEnd && (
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
        {['spell-trap-place', 'monster-place'].includes(attackDrag?.kind) && !attackDrag.showArrow && attackDrag.card && (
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
              avatarUrl={resolvePlayerAvatarImage(
                game?.profile?.me?.selectedAvatarId,
                DUEL_CHARACTER_AVATARS[game?.profile?.me?.selectedCharacterId] || ''
              )}
              fallbackInitial={game?.profile?.me?.name?.trim().charAt(0).toLocaleUpperCase('vi-VN') || 'D'}
              isTurn={game?.turn === 'me'}
              isDirectTarget={Boolean(displayedOppArrow?.directTarget && displayedOppArrow?.directTargetSide !== 'opp')}
              lpRatio={Math.max(0, Math.min(1, (game?.lp.me ?? STARTING_LP) / STARTING_LP))}
              instant={Boolean(game?.exodiaWinner || !initialLpSettled)}
            />
            <div className="pinfo__body pinfo__body--hud">
              <div className="pinfo__stats">
                <span className="pinfo__stat-label">LP:</span>
                {game?.lp ? (
                  <AnimatedLifePoints
                    value={game.lp.me}
                    side="me"
                    instant={Boolean(game?.exodiaWinner || !initialLpSettled)}
                  />
                ) : (
                  <span className="pinfo__lp-value">...</span>
                )}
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
                    ...((game?.exodiaWinner || !initialLpSettled) ? { transition: 'none' } : {})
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
              characterId={game?.profile?.opp?.selectedCharacterId || ((game ? game.mode === 'pvp' : isPvpModeUrl) ? '' : 'npc')}
              avatarUrl={resolvePlayerAvatarImage(
                game?.profile?.opp?.selectedAvatarId,
                DUEL_CHARACTER_AVATARS[game?.profile?.opp?.selectedCharacterId]
                || ((game ? game.mode === 'pvp' : isPvpModeUrl) ? '' : DUEL_AI_AVATAR)
              )}
              fallbackInitial={
                game?.profile?.opp?.name?.trim().charAt(0).toLocaleUpperCase('vi-VN')
                || ((game ? game.mode === 'pvp' : isPvpModeUrl) ? 'D' : 'AI')
              }
              isTurn={game?.turn === 'opp'}
              isDirectTarget={Boolean(attackDrag?.directTarget)}
              lpRatio={Math.max(0, Math.min(1, (game?.lp.opp ?? STARTING_LP) / STARTING_LP))}
              instant={Boolean(game?.exodiaWinner || !initialLpSettled)}
            />
            <div className="pinfo__body pinfo__body--hud">
              <div className="pinfo__identity">
                <span className="pinfo__name" title={game?.profile?.opp?.name || undefined}>
                  {game?.profile?.opp?.name || ((game ? game.mode === 'pvp' : isPvpModeUrl) ? '...' : 'Đối thủ AI')}
                </span>
              </div>
              <div className="pinfo__stats">
                <span className="pinfo__stat-label">LP:</span>
                {game?.lp ? (
                  <AnimatedLifePoints
                    value={game.lp.opp}
                    side="opp"
                    instant={Boolean(game?.exodiaWinner || !initialLpSettled)}
                  />
                ) : (
                  <span className="pinfo__lp-value">...</span>
                )}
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
                    ...((game?.exodiaWinner || !initialLpSettled) ? { transition: 'none' } : {})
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
                {isReplayModeUrl ? (
                  <button
                    type="button"
                    className="duel-hex-option duel-hex-option--surrender"
                    role="menuitem"
                    tabIndex={settingsMenuOpen ? 0 : -1}
                    onClick={handleExitReplay}
                  >
                    <span className="duel-hex-btn">
                      <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
                        <path
                          fill="currentColor"
                          d="M19 11H9.83l4.58-4.59L13 5l-7 7 7 7 1.41-1.41L9.83 13H19v-2Z"
                        />
                      </svg>
                    </span>
                    <span className="duel-hex-option__label">Trở về</span>
                  </button>
                ) : (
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
                )}
              </div>
            </div>
            {isReplayModeUrl && replayData && (
              <div className="duel-replay-controls" role="toolbar" aria-label="Điều khiển phát lại">
                <button
                  type="button"
                  className="duel-replay-btn"
                  onClick={() => setReplaySpeed((prev) => (prev === 1 ? 2 : (prev === 2 ? 4 : 1)))}
                  title="Tốc độ phát"
                >
                  x{replaySpeed}
                </button>
                <button
                  type="button"
                  className="duel-replay-btn"
                  onClick={() => setReplayPaused((prev) => !prev)}
                  title={replayPaused ? 'Tiếp tục' : 'Tạm dừng'}
                >
                  {replayPaused ? '▶' : '⏸'}
                </button>
                <button
                  type="button"
                  className="duel-replay-btn duel-replay-btn--wide"
                  onClick={handleToggleReplayPerspective}
                  title="Đổi góc nhìn hai bên"
                >
                  ⇄ Đổi góc nhìn
                </button>
                <button
                  type="button"
                  className="duel-replay-btn"
                  onClick={handleRestartReplay}
                  title="Phát lại từ đầu"
                >
                  ↺
                </button>
              </div>
            )}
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
          {game?.mode === 'pvp' && !isReplayModeUrl && !game?.over && game?.turnTimer && (
            <PvpTurnTimerCanvas
              turnTimer={game.turnTimer}
              side={game?.turn === 'opp' ? 'opp' : 'me'}
            />
          )}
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
          card={
            previewCard?.cloneDragonCopied && previewCard?.cloneDragonOriginal
              ? {
                  ...previewCard,
                  ...previewCard.cloneDragonOriginal,
                  id: previewCard.cloneDragonOriginal.id || 'm-clone-dragon',
                  monsterType: previewCard.cloneDragonOriginal.monsterType || 'Hiệu quả',
                  skills: Array.isArray(previewCard.skills) ? previewCard.skills : []
                }
              : previewCard
          }
          previewCardOverride={previewCard?.cloneDragonCopied ? previewCard : null}
          onClose={() => setPreviewCard(null)}
        />

        {graveRevealOverlay && createPortal(
          <div
            key={graveRevealOverlay.key}
            ref={graveRevealElRef}
            className="duel-grave-reveal"
            aria-hidden="true"
            style={{
              left: `${graveRevealOverlay.centerX}px`,
              top: `${graveRevealOverlay.centerY}px`,
              width: `${graveRevealOverlay.width}px`,
              height: `${graveRevealOverlay.height}px`
            }}
          >
            <div className="duel-grave-reveal__frame card-detail__preview">
              <CardFace card={{ ...graveRevealOverlay.card, faceDown: false }} />
            </div>
            <div ref={graveRevealFlashRef} className="duel-grave-reveal__flash" />
          </div>,
          document.body
        )}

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
                {game.hand.opp.map((card, index) => {
                  const isRevealedOpp = revealedOppHandCard?.index === index && Boolean(revealedOppHandCard?.card);
                  return (
                    <DuelCard
                      key={card.instance_id || `${card.id}-${index}`}
                      card={isRevealedOpp ? { ...revealedOppHandCard.card, faceDown: false } : card}
                      size="sm"
                      faceDown={!isRevealedOpp}
                      animation={card._motion?.endsWith('-draw') ? 'draw' : undefined}
                    />
                  );
                })}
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
            ? (game.pendingEffect?.maxTargets || 5)
            : targetMode === 'grave-chaos-emperor' || targetMode === 'grave-levianeer'
              ? 2
              : targetMode === 'grave-valkyrion'
                ? VALKYRION_MATERIAL_IDS.length
                : 1;
          const eyebrow = game.pendingEffect.card?.name
            ? game.pendingEffect.card.name.toUpperCase()
            : 'MỘ BÀI';
          const title = targetMode === 'grave-any'
            ? `Chọn tối đa ${maxTargets} lá trong Mộ (${game.selectedTargets.length}/${maxTargets})`
            : targetMode === 'grave-valkyrion'
              ? `Chọn một Alpha, một Beta và một Gamma trong Mộ (${game.selectedTargets.length}/3)`
              : targetMode === 'grave-chaos-emperor'
                ? `Chọn một quái thú ÁNH SÁNG và một quái thú BÓNG TỐI (${game.selectedTargets.length}/2)`
                : targetMode === 'grave-levianeer'
                  ? `Chọn hai quái thú ÁNH SÁNG và/hoặc BÓNG TỐI (${game.selectedTargets.length}/2)`
                  : targetMode === 'grave-opponent-any'
                    ? 'Chọn 1 lá trong Mộ đối thủ'
                    : targetMode === 'grave-opponent-spell'
                      ? 'Chọn 1 Lá Phép trong Mộ đối thủ để kích hoạt'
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
                : 'Xác nhận';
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
              statusText={game.errorMessage || ''}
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
          'mana-dark-magician-girl-summon',
          'melody-awakening-dragon-summon',
          'summon-dice-summon'
        ].includes(game?.pendingEffect?.targetMode) && (() => {
          const targetMode = game.pendingEffect.targetMode;
          const canSkip = (game.pendingDecision?.min_count ?? 0) === 0;
          const eyebrow = game.pendingEffect.card?.name
            ? game.pendingEffect.card.name.toUpperCase()
            : 'HIỆU ỨNG TÌM BÀI';
          const summonDiceRoll = Number(game.pendingDecision?.dice_roll || game.pendingEffect?.diceRoll || 0);
          const title = targetMode === 'summon-dice-summon'
            ? summonDiceRoll <= 2
              ? `Xúc Xắc Triệu Hồi (Nút ${summonDiceRoll}): Có thể chọn 1 quái thú Cấp 4 trở xuống trong Bộ bài để Triệu hồi Đặc biệt`
              : summonDiceRoll <= 4
                ? `Xúc Xắc Triệu Hồi (Nút ${summonDiceRoll}): Có thể chọn 1 quái thú trong Mộ để Triệu hồi Đặc biệt`
                : `Xúc Xắc Triệu Hồi (Nút ${summonDiceRoll}): Có thể chọn 1 quái thú Cấp 5 trở lên từ Bộ bài hoặc trên tay để Triệu hồi Đặc biệt`
            : targetMode === 'melody-awakening-dragon-summon'
            ? `Giai Điệu Đánh Thức Rồng: chọn tối đa ${game.pendingDecision?.max_count ?? 2} quái thú Rồng để Triệu hồi Đặc biệt`
            : targetMode === 'mana-dark-magician-girl-summon'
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
          const toPickerItem = (card) => {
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
          };
          const eligibleList = game.pendingDecision?.eligible_cards || [];
          const groups = (targetMode === 'melody-awakening-dragon-summon' || (targetMode === 'summon-dice-summon' && summonDiceRoll >= 5))
            ? [
                ...(eligibleList.some((card) => card.zone === 'deck')
                  ? [{
                      key: 'deck',
                      label: 'Trong Bộ bài',
                      items: eligibleList.filter((card) => card.zone === 'deck').map(toPickerItem)
                    }]
                  : []),
                ...(eligibleList.some((card) => card.zone === 'hand')
                  ? [{
                      key: 'hand',
                      label: 'Trên tay',
                      items: eligibleList.filter((card) => card.zone === 'hand').map(toPickerItem)
                    }]
                  : [])
              ]
            : [{ key: 'eligible', items: eligibleList.map(toPickerItem) }];
          const confirmLabel = targetMode === 'summon-dice-summon'
            ? 'Xác nhận'
            : ['deck-or-hand-blue-eyes-summon', 'hand-deck-grave-blue-eyes', 'mana-dark-magician-girl-summon', 'melody-awakening-dragon-summon'].includes(targetMode)
              ? 'Triệu hồi Đặc biệt'
              : 'Thêm Lá Phép lên tay';
          return (
            <DuelCardPickerModal
              open
              titleId="deck-picker-title"
              eyebrow={eyebrow}
              title={title}
              groups={groups}
              confirmLabel={confirmLabel}
              confirmDisabled={!game.selectedTargets.length}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              secondaryLabel={canSkip ? (targetMode === 'summon-dice-summon' ? 'Hủy' : 'Bỏ qua hiệu ứng') : ''}
              onSecondary={canSkip ? () => handleAction({ type: 'resolveSelectedEffect', targetInstanceIds: [] }) : undefined}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            />
          );
        })()}

        <DuelTargetFieldPopups
          game={game}
          dispatch={dispatch}
          handleAction={handleAction}
        isReplayMode={isReplayModeUrl}
          chaosEmperorConfirmSourceId={chaosEmperorConfirmSourceId}
          setChaosEmperorConfirmSourceId={setChaosEmperorConfirmSourceId}
          activateEffect={activateEffect}
          lavaGolemPrompt={lavaGolemPrompt}
          setLavaGolemPrompt={setLavaGolemPrompt}
          lavaGolemSelectedIds={lavaGolemSelectedIds}
          setLavaGolemSelectedIds={setLavaGolemSelectedIds}
          sendServerAction={sendServerAction}
        />

        {blueEyesAltSummonCard && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận triệu hồi Rồng Trắng Mắt Xanh Thay Thế"
            style={{
              position: 'fixed',
              zIndex: 2000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 10,
              maxWidth: 'min(90vw, 440px)',
              padding: 18,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 10,
              textAlign: 'center'
            }}
          >
            <strong>Rồng Trắng Mắt Xanh Thay Thế</strong>
            <span>Bạn có muốn Triệu hồi Đặc biệt lá bài này bằng cách tiết lộ 1 Rồng Trắng Mắt Xanh trên tay không?</span>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 4 }}>
              <button
                className="btn btn--sm"
                disabled={game.busy}
                onClick={() => setBlueEyesAltSummonCard(null)}
              >
                Hủy
              </button>
              <button
                className="btn btn--sm btn--gold"
                disabled={game.busy}
                onClick={() => {
                  const sourceCard = blueEyesAltSummonCard;
                  setBlueEyesAltSummonCard(null);
                  const revealedBlueEyes = (game?.hand?.me || []).find(
                    (c) => c?.id === 'm-blue-eyes-white-dragon' && c.instance_id !== sourceCard.instance_id
                  );
                  const hasEmptyMonZone = (game?.field?.me?.mon || []).some((slot) => !slot);
                  if (!revealedBlueEyes || !hasEmptyMonZone) {
                    setAttackWarningBubble({
                      id: `${sourceCard.instance_id}-${Date.now()}`,
                      sourceInstanceId: sourceCard.instance_id,
                      message: 'Không thỏa điều kiện',
                      fading: false
                    });
                    return;
                  }
                  sendServerAction({
                    type: 'special_summon_blue_eyes_alternative',
                    source_instance_id: sourceCard.instance_id
                  });
                }}
              >
                Xác nhận
              </button>
            </div>
          </div>
        )}

        {unionDetachConfirmCard && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận tháo trang bị"
            style={{
              position: 'fixed',
              zIndex: 2000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 10,
              maxWidth: 'min(90vw, 440px)',
              padding: 18,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 10,
              textAlign: 'center'
            }}
          >
            <strong>{unionDetachConfirmCard.name}</strong>
            <span>Bạn có muốn tháo lá bài này ra không?</span>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 4 }}>
              <button
                className="btn btn--sm"
                disabled={game.busy}
                onClick={() => setUnionDetachConfirmCard(null)}
              >
                Hủy
              </button>
              <button
                className="btn btn--sm btn--gold"
                disabled={game.busy}
                onClick={() => {
                  const sourceId = unionDetachConfirmCard.instance_id;
                  setUnionDetachConfirmCard(null);
                  handleAction({
                    type: 'unionDetach',
                    sourceInstanceId: sourceId
                  });
                }}
              >
                Xác nhận
              </button>
            </div>
          </div>
        )}

        {game?.pendingDecision?.type === 'mana_hand_summon' && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thần Quan Mana - Triệu hồi Đặc biệt"
            style={{
              position: 'fixed',
              zIndex: 2000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 10,
              maxWidth: 'min(90vw, 460px)',
              padding: 18,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 10,
              textAlign: 'center'
            }}
          >
            <strong>Thần Quan Mana</strong>
            <span>Bạn có muốn triệu hồi đặc biệt lá Thần Quan Mana không?</span>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 4 }}>
              <button
                className="btn btn--sm"
                disabled={game.busy}
                onClick={() => sendServerAction({ type: 'mana_hand_summon_decline' })}
              >
                Hủy
              </button>
              <button
                className="btn btn--sm btn--gold"
                disabled={game.busy}
                onClick={() => sendServerAction({ type: 'mana_hand_summon_accept' })}
              >
                Xác nhận
              </button>
            </div>
          </div>
        )}

        {game?.pendingDecision?.type === 'mana_dmg_offer' && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Thần Quan Mana - Triệu hồi Nữ Phù Thủy Bóng Đêm"
            style={{
              position: 'fixed',
              zIndex: 2000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 10,
              maxWidth: 'min(90vw, 460px)',
              padding: 18,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 10,
              textAlign: 'center'
            }}
          >
            <strong>Thần Quan Mana</strong>
            <span>Bạn có muốn triệu hồi đặc biệt Nữ Phù Thủy Bóng Đêm không?</span>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 4 }}>
              <button
                className="btn btn--sm"
                disabled={game.busy}
                onClick={() => sendServerAction({ type: 'mana_dmg_decline' })}
              >
                Hủy
              </button>
              <button
                className="btn btn--sm btn--gold"
                disabled={game.busy}
                onClick={() => sendServerAction({ type: 'mana_dmg_accept' })}
              >
                Xác nhận
              </button>
            </div>
          </div>
        )}

        {game?.pendingDecision?.type === 'nibelung_draw_offer' && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chiếc Nhẫn Của Nibelung - Rút bài"
            style={{
              position: 'fixed',
              zIndex: 2000,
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
              confirmLabel="Xác nhận"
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
              zIndex: 2000,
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

        {game?.pendingDecision?.type === 'blue_flame_swordsman_attack' && !game?.busy && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Kích hoạt hiệu ứng Tay Kiếm Lửa Xanh"
            style={{
              position: 'fixed',
              zIndex: 2000,
              left: '50%',
              top: '50%',
              transform: 'translate(-50%, -50%)',
              display: 'grid',
              gap: 10,
              maxWidth: 'min(90vw, 460px)',
              padding: 18,
              color: '#fff',
              background: '#17120f',
              border: '2px solid #c9a45c',
              borderRadius: 10,
              textAlign: 'center'
            }}
          >
            <strong>Tay Kiếm Lửa Xanh</strong>
            <span>Bạn có muốn kích hoạt hiệu ứng của Tay Kiếm Lửa Xanh không?</span>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 4 }}>
              <button
                className="btn btn--sm"
                disabled={game.busy}
                onClick={() => handleAction({ type: 'blueFlameSwordsmanAttackDecline' })}
              >
                Hủy
              </button>
              <button
                className="btn btn--sm btn--gold"
                disabled={game.busy}
                onClick={() => {
                  setBlueFlameSelectedId(null);
                  handleAction({ type: 'blueFlameSwordsmanAttackAccept' });
                }}
              >
                Xác nhận
              </button>
            </div>
          </div>
        )}

        {game?.pendingDecision?.type === 'blue_flame_swordsman_select' && !game?.busy && (() => {
          const eligibleCards = Array.isArray(game.pendingDecision.eligible_cards)
            ? game.pendingDecision.eligible_cards
            : [];
          const effectiveSelectedId = eligibleCards.some((c) => c.instance_id === blueFlameSelectedId)
            ? blueFlameSelectedId
            : null;
          return (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Chọn quái thú tăng 600 ATK"
              style={{
                position: 'fixed',
                zIndex: 2000,
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                display: 'grid',
                gap: 12,
                width: 'min(92vw, 560px)',
                padding: 18,
                color: '#fff',
                background: '#17120f',
                border: '2px solid #c9a45c',
                borderRadius: 10,
                boxShadow: '0 16px 46px rgba(0,0,0,0.82)',
                textAlign: 'center'
              }}
            >
              <strong style={{ fontSize: 16 }}>
                Tay Kiếm Lửa Xanh — Chọn 1 quái thú ngửa trên sân bạn (+600 ATK đến hết lượt)
              </strong>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  justifyContent: 'center',
                  maxHeight: '50vh',
                  overflowY: 'auto',
                  padding: '4px 0'
                }}
              >
                {eligibleCards.map((entry) => {
                  const boardCard = (game.field?.me?.mon || []).find(
                    (c) => c?.instance_id === entry.instance_id
                  );
                  const isSelected = effectiveSelectedId === entry.instance_id;
                  const imgSrc = boardCard?.image || boardCard?.art || '';
                  return (
                    <button
                      key={entry.instance_id}
                      type="button"
                      disabled={game.busy}
                      onClick={() => setBlueFlameSelectedId(entry.instance_id)}
                      style={{
                        width: 118,
                        padding: 8,
                        borderRadius: 8,
                        border: isSelected ? '2.5px solid #ffd24c' : '1.5px solid rgba(201,164,92,0.45)',
                        background: isSelected ? 'rgba(201,164,92,0.22)' : 'rgba(28,22,18,0.9)',
                        color: '#fff',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 5,
                        cursor: 'pointer'
                      }}
                    >
                      {imgSrc && (
                        <img
                          src={imgSrc}
                          alt={entry.name}
                          style={{ width: 88, height: 88, objectFit: 'cover', borderRadius: 4 }}
                        />
                      )}
                      <span style={{ fontSize: 12, fontWeight: 700, textAlign: 'center', lineHeight: 1.25 }}>
                        {entry.name}
                      </span>
                      <span style={{ fontSize: 11, color: '#e6cf99' }}>
                        ATK {boardCard?.atk ?? entry.atk ?? 0} / DEF {boardCard?.def ?? entry.def ?? 0}
                      </span>
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button
                  className="btn btn--sm"
                  disabled={game.busy}
                  onClick={() => {
                    setBlueFlameSelectedId(null);
                    handleAction({ type: 'blueFlameSwordsmanSelectCancel' });
                  }}
                >
                  Hủy
                </button>
                <button
                  className="btn btn--sm btn--gold"
                  disabled={game.busy || !effectiveSelectedId}
                  onClick={() => {
                    const targetId = effectiveSelectedId;
                    setBlueFlameSelectedId(null);
                    handleAction({
                      type: 'blueFlameSwordsmanSelectConfirm',
                      targetInstanceId: targetId
                    });
                  }}
                >
                  Xác nhận
                </button>
              </div>
            </div>
          );
        })()}

        {game?.pendingDecision?.type === 'ordeal_traveler_guess' && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Đoán loại bài cho Thử Thách Kẻ Du Hành"
            style={{
              position: 'fixed',
              zIndex: 2000,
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
              zIndex: 2000,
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

        {!game?.busy && game?.pendingEffect?.targetMode === 'hand-monster' && (() => {
          const handMonsterCandidates = (game.hand?.me || []).filter((card) => (
            card
            && String(card.category || card.type || '').toLowerCase() === 'monster'
          ));
          return (
            <DuelCardPickerModal
              open
              titleId="hand-monster-picker-title"
              eyebrow="GIÁNG CẤP"
              title="Chọn 1 quái thú trên tay để giảm 2 sao"
              groups={[{
                key: 'hand-monsters',
                items: handMonsterCandidates.map((card) => ({
                  key: card.instance_id,
                  card,
                  selected: game.selectedTargets.includes(card.instance_id),
                  onSelect: () => dispatch({
                    type: 'uiToggleTarget',
                    instanceId: card.instance_id
                  })
                }))
              }]}
              confirmLabel="Giảm 2 sao"
              confirmDisabled={game.selectedTargets.length < 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              secondaryLabel={!game.pendingDecision ? 'Hủy' : ''}
              onSecondary={() => handleAction({ type: 'cancelEffect' })}
            />
          );
        })()}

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

        {!game?.busy && game?.pendingDecision?.type === 'berfomet_prompt' && createPortal(
          <div className="duel-night-assailant-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="berfomet-prompt-title"
              className="duel-night-assailant-popup"
            >
              <span className="duel-night-assailant-popup__eyebrow">
                BERFOMET
              </span>
              <h2
                id="berfomet-prompt-title"
                className="duel-night-assailant-popup__title"
              >
                Bạn có muốn kích hoạt hiệu ứng của lá bài này không?
              </h2>
              <div className="duel-card-picker__actions">
                <button
                  type="button"
                  className="btn btn--sm duel-card-picker__secondary"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'berfomet_decline' })}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'berfomet_accept' })}
                >
                  Xác nhận
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

        {!game?.busy && game?.pendingDecision?.type === 'kings_knight_prompt' && createPortal(
          <div className="duel-night-assailant-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="kings-knight-prompt-title"
              className="duel-night-assailant-popup"
            >
              <span className="duel-night-assailant-popup__eyebrow">
                NHÀ VUA HIỆP SĨ
              </span>
              <h2
                id="kings-knight-prompt-title"
                className="duel-night-assailant-popup__title"
              >
                Bạn có muốn triệu hồi lá Kỵ Sĩ Jack không?
              </h2>
              <div className="duel-card-picker__actions">
                <button
                  type="button"
                  className="btn btn--sm duel-card-picker__secondary"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'kings_knight_decline' })}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'kings_knight_accept' })}
                >
                  Xác nhận
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

        {!game?.busy && game?.pendingDecision?.type === 'solid_dragon_quick_prompt' && createPortal(
          <div className="duel-night-assailant-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="solid-dragon-post-prompt-title"
              className="duel-night-assailant-popup"
            >
              <span className="duel-night-assailant-popup__eyebrow">
                RỒNG TRẮNG MẮT XANH THỂ RẮN
              </span>
              <h2
                id="solid-dragon-post-prompt-title"
                className="duel-night-assailant-popup__title"
              >
                Bạn có muốn kích hoạt hiệu ứng của lá bài này không?
              </h2>
              <div className="duel-card-picker__actions">
                <button
                  type="button"
                  className="btn btn--sm duel-card-picker__secondary"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'solid_dragon_quick_decline' })}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                  disabled={game.busy}
                  onClick={() => sendServerAction({ type: 'solid_dragon_quick_accept' })}
                >
                  Xác nhận
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

        {!game?.busy
          && game?.pendingDecision?.effect_card_id === 'm-ryko-lightsworn-hunter'
          && game?.pendingEffect?.targetMode === 'field-opponent-card' && (() => {
          const oppMonsters = (game.field?.opp?.mon || [])
            .map((card, idx) => (
              card
                ? {
                    card,
                    badge: card.faceDown ? `Quái thú úp ${idx + 1}` : `Quái thú ${idx + 1}`,
                    key: card.instance_id || `ryko-opp-mon-${idx}`
                  }
                : null
            ))
            .filter(Boolean);
          const oppBackrow = [
            ...(game.field?.opp?.st || []).map((card, idx) => (
              card
                ? {
                    card,
                    badge: card.faceDown ? `Phép/Bẫy úp ${idx + 1}` : `Phép/Bẫy ${idx + 1}`,
                    key: card.instance_id || `ryko-opp-st-${idx}`
                  }
                : null
            )),
            ...(game.field?.opp?.fieldZone || []).map((card, idx) => (
              card
                ? {
                    card,
                    badge: 'Môi Trường',
                    key: card.instance_id || `ryko-opp-fz-${idx}`
                  }
                : null
            ))
          ].filter(Boolean);
          const buildRykoItem = ({ card, badge, key }) => {
            const selected = game.selectedTargets.includes(card.instance_id);
            return {
              key,
              card,
              faceDown: Boolean(card.faceDown),
              selected,
              badge,
              ariaLabel: `${card.faceDown ? 'Lá bài úp' : (card.name || 'Lá bài')} — ${badge}`,
              onSelect: () => {
                if (selected) {
                  dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
                  return;
                }
                if (game.selectedTargets.length) {
                  game.selectedTargets.forEach((prevId) => {
                    dispatch({ type: 'uiToggleTarget', instanceId: prevId });
                  });
                }
                dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
              }
            };
          };
          const groups = [
            ...(oppMonsters.length ? [{ key: 'ryko-opp-monsters', label: 'Quái thú đối thủ', items: oppMonsters.map(buildRykoItem) }] : []),
            ...(oppBackrow.length ? [{ key: 'ryko-opp-backrow', label: 'Phép / Bẫy đối thủ', items: oppBackrow.map(buildRykoItem) }] : [])
          ];
          return (
            <DuelCardPickerModal
              open
              titleId="ryko-destroy-title"
              eyebrow="RYKO, THỢ SĂN LIGHTSWORN"
              title="Chọn 1 lá bài trên sân đối thủ để phá hủy"
              groups={groups}
              secondaryLabel="Hủy"
              onSecondary={() => sendServerAction({ type: 'complete_card_selection', instance_ids: [] })}
              confirmLabel="Xác nhận"
              confirmDisabled={game.selectedTargets.length !== 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
              renderCardBack={() => <CardBack />}
            />
          );
        })()}

        {!game?.busy
          && game?.pendingDecision?.effect_card_id === 's-thousand-knives'
          && game?.pendingEffect?.targetMode === 'field-opponent-monster' && (() => {
          const oppMonsters = (game.field?.opp?.mon || [])
            .map((card, idx) => (
              card
                ? {
                    card,
                    badge: card.faceDown ? `Quái thú úp ${idx + 1}` : `Quái thú ${idx + 1}`,
                    key: card.instance_id || `tk-opp-mon-${idx}`
                  }
                : null
            ))
            .filter(Boolean);
          const items = oppMonsters.map(({ card, badge, key }) => {
            const selected = game.selectedTargets.includes(card.instance_id);
            return {
              key,
              card,
              faceDown: Boolean(card.faceDown),
              selected,
              badge,
              ariaLabel: `${card.faceDown ? 'Quái thú úp' : (card.name || 'Quái thú')} — ${badge}`,
              onSelect: () => {
                if (selected) {
                  dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
                  return;
                }
                if (game.selectedTargets.length) {
                  game.selectedTargets.forEach((prevId) => {
                    dispatch({ type: 'uiToggleTarget', instanceId: prevId });
                  });
                }
                dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
              }
            };
          });
          return (
            <DuelCardPickerModal
              open
              titleId="thousand-knives-destroy-title"
              eyebrow="NGÀN LƯỠI DAO GĂM"
              title="Chọn 1 quái thú trên sân đối thủ để phá hủy"
              groups={[{ key: 'tk-opp-monsters', label: 'Quái thú đối thủ', items }]}
              confirmLabel="Xác nhận"
              confirmDisabled={game.selectedTargets.length !== 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
              renderCardBack={() => <CardBack />}
            />
          );
        })()}

        {!game?.busy
          && game?.pendingDecision?.effect_card_id === 'm-blue-eyes-solid-dragon'
          && game?.pendingEffect?.targetMode === 'field-opponent-monster' && (() => {
          const faceUpOppMonsters = (game.field?.opp?.mon || [])
            .map((card, idx) => (
              card && !card.faceDown
                ? { card, badge: `Quái thú ${idx + 1}`, key: card.instance_id || `opp-mon-${idx}` }
                : null
            ))
            .filter(Boolean);
          const items = faceUpOppMonsters.map(({ card, badge, key }) => {
            const selected = game.selectedTargets.includes(card.instance_id);
            return {
              key,
              card,
              selected,
              badge,
              ariaLabel: `${card.name || 'Quái thú'} — ${badge}`,
              onSelect: () => {
                if (selected) {
                  dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
                  return;
                }
                if (game.selectedTargets.length && !game.pendingEffect?.singleTarget) {
                  game.selectedTargets.forEach((prevId) => {
                    dispatch({ type: 'uiToggleTarget', instanceId: prevId });
                  });
                }
                dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
              }
            };
          });
          return (
            <DuelCardPickerModal
              open
              titleId="solid-dragon-negate-title"
              eyebrow="RỒNG TRẮNG MẮT XANH THỂ RẮN"
              title="Chọn 1 quái thú ngửa mặt trên sân đối thủ để vô hiệu hóa hiệu ứng"
              groups={[{ key: 'solid-dragon-targets', items }]}
              confirmLabel="Xác nhận"
              confirmDisabled={game.selectedTargets.length !== 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
              renderCardBack={() => <CardBack />}
            />
          );
        })()}

        {!game?.busy
          && game?.pendingDecision?.effect_card_id === 's-dangerous-machine-type-6'
          && ['field-opponent-monster', 'field-opponent-spell-trap'].includes(game?.pendingEffect?.targetMode) && (() => {
          const isMonsterPick = game.pendingEffect.targetMode === 'field-opponent-monster';
          const rawTargets = isMonsterPick
            ? (game.field?.opp?.mon || [])
              .map((card, idx) => (card ? { card, badge: `Quái thú ${idx + 1}`, key: card.instance_id || `opp-mon-${idx}` } : null))
              .filter(Boolean)
            : [
                ...(game.field?.opp?.st || []).map((card, idx) => (
                  card ? { card, badge: `Phép/Bẫy ${idx + 1}`, key: card.instance_id || `opp-st-${idx}` } : null
                )),
                ...(game.field?.opp?.fieldZone || []).map((card, idx) => (
                  card && card.id !== 's-the-seal-of-orichalcos'
                    ? { card, badge: 'Môi Trường', key: card.instance_id || `opp-fz-${idx}` }
                    : null
                ))
              ].filter(Boolean);

          const items = rawTargets.map(({ card, badge, key }) => {
            const isFaceDown = Boolean(card.faceDown);
            const selected = game.selectedTargets.includes(card.instance_id);
            return {
              key,
              card,
              selected,
              faceDown: isFaceDown,
              displayName: isFaceDown ? `${badge} (Úp)` : (card.name || badge),
              badge,
              ariaLabel: isFaceDown ? `${badge} đang úp` : `${card.name || 'Lá bài'} — ${badge}`,
              onSelect: () => {
                if (selected) {
                  dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
                  return;
                }
                if (game.selectedTargets.length && !game.pendingEffect?.singleTarget) {
                  game.selectedTargets.forEach((prevId) => {
                    dispatch({ type: 'uiToggleTarget', instanceId: prevId });
                  });
                }
                dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
              }
            };
          });

          return (
            <DuelCardPickerModal
              open
              titleId="dangerous-machine-target-title"
              eyebrow="CỖ MÁY NGUY HIỂM LOẠI 6"
              title={
                isMonsterPick
                  ? 'Nút số 5: Chọn 1 Quái thú trên sân đối thủ để phá hủy'
                  : 'Nút số 6: Chọn 1 lá Phép/Bẫy trên sân đối thủ để phá hủy'
              }
              groups={[{ key: 'dm-targets', items }]}
              confirmLabel="Xác nhận"
              confirmDisabled={game.selectedTargets.length !== 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
              renderCardBack={() => <CardBack />}
            />
          );
        })()}

        {!game?.busy
          && game?.pendingDecision?.effect_card_id === 'm-clone-dragon'
          && game?.pendingEffect?.targetMode === 'clone-dragon-field-monster' && (() => {
          const sourceId = game.pendingDecision.source_instance_id;
          const eligibleIds = Array.isArray(game.pendingDecision.eligible_target_instance_ids)
            ? game.pendingDecision.eligible_target_instance_ids
            : null;
          const buildItems = (monsters, ownerSide) => (monsters || [])
            .map((card, idx) => {
              if (!card?.instance_id || card.faceDown || card.instance_id === sourceId) return null;
              if (eligibleIds && !eligibleIds.includes(card.instance_id)) return null;
              const selected = game.selectedTargets.includes(card.instance_id);
              const badge = `Quái thú ${idx + 1}`;
              return {
                key: card.instance_id || `clone-${ownerSide}-${idx}`,
                card,
                selected,
                badge,
                ariaLabel: `${ownerSide === 'opp' ? 'Quái thú đối thủ' : 'Quái thú của bạn'} — ${card.name || 'Quái thú'}`,
                onSelect: () => {
                  if (selected) {
                    dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
                    return;
                  }
                  if (game.selectedTargets.length) {
                    game.selectedTargets.forEach((prevId) => {
                      dispatch({ type: 'uiToggleTarget', instanceId: prevId });
                    });
                  }
                  dispatch({ type: 'uiToggleTarget', instanceId: card.instance_id });
                }
              };
            })
            .filter(Boolean);
          const oppItems = buildItems(game.field?.opp?.mon, 'opp');
          const ownItems = buildItems(game.field?.me?.mon, 'me');
          const groups = [
            ...(oppItems.length ? [{ key: 'clone-opp', label: 'Quái thú đối thủ', items: oppItems }] : []),
            ...(ownItems.length ? [{ key: 'clone-me', label: 'Quái thú của bạn', items: ownItems }] : [])
          ];
          return (
            <DuelCardPickerModal
              open
              titleId="clone-dragon-copy-title"
              eyebrow="RỒNG VÔ TÍNH"
              title="Chọn 1 quái thú trên sân để sao chép"
              groups={groups}
              wide={oppItems.length > 0 && ownItems.length > 0}
              confirmLabel="Xác nhận"
              confirmDisabled={game.selectedTargets.length !== 1}
              onConfirm={() => handleAction({ type: 'resolveSelectedEffect' })}
              getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
              renderCardBack={() => <CardBack />}
            />
          );
        })()}

        {['field-spell-trap', 'field-opponent-spell-trap', 'field-card', 'field-card-any', 'field-opponent-monster', 'clone-dragon-field-monster'].includes(game?.pendingEffect?.targetMode)
          && !DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect.targetMode)
          && !['m-night-assailant', 'm-crass-clown', 's-emergency-provisions', 's-twin-twisters', 's-dicephoon', 's-dangerous-machine-type-6', 's-thousand-knives', 'm-clone-dragon'].includes(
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
              zIndex: 2000,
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
            {!game.pendingDecision && (
              <button
                className="btn btn--sm"
                onClick={() => handleAction({ type: 'cancelEffect' })}
              >
                Hủy chọn mục tiêu
              </button>
            )}
            <button
              className="btn btn--sm"
              disabled={game.selectedTargets.length < game.pendingEffect.minTargets}
              onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
            >
              {game.selectedTargets.length
                ? `Xác nhận ${game.selectedTargets.length} mục tiêu`
                : 'Bỏ qua hiệu ứng'}
            </button>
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
            && game.pendingEffect.card?.id !== 's-dangerous-machine-type-6'
            && game.pendingDecision?.effect_card_id !== 's-dangerous-machine-type-6'
            && game.pendingEffect.card?.id !== 's-emergency-provisions'
            && game.pendingEffect.card?.id !== 's-twin-twisters'
            && game.pendingDecision?.effect_card_id !== 's-twin-twisters'
            && !['m-night-assailant', 'm-crass-clown', 'm-caius-the-shadow-monarch', 'm-blue-eyes-solid-dragon', 'm-ryko-lightsworn-hunter', 's-thousand-knives', 'm-clone-dragon'].includes(
              game.pendingEffect.card?.id
            )
            && !['m-night-assailant', 'm-crass-clown', 'm-caius-the-shadow-monarch', 'm-blue-eyes-solid-dragon', 'm-ryko-lightsworn-hunter', 's-thousand-knives', 'm-clone-dragon'].includes(
              game.pendingDecision?.effect_card_id
            )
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
            && !game?.busy
            && game.effectMode === 'targeted-effect'
            && game.pendingEffect.targetMode !== 'field-bls-opponent-monster'
            && game.pendingEffect.targetMode !== 'field-blue-eyes-alt-opponent-monster'
            && !DRAGGABLE_EFFECT_TARGET_MODES.has(game.pendingEffect.targetMode) && (
            ['field-spell-trap', 'field-opponent-spell-trap', 'field-card', 'field-card-any', 'field-opponent-monster'].includes(game.pendingEffect.targetMode) ? (
              <EffectPromptSpeechBubble
                wrapRef={wrapRef}
                sourceInstanceId={game.pendingEffect.sourceInstanceId}
                viewportSize={viewportSize}
              >
                {game.pendingEffect.targetMode === 'clone-dragon-field-monster'
                  ? 'Chọn quái thú ngửa để Rồng Vô Tính sao chép hoặc bỏ qua'
                  : game.pendingEffect.targetMode === 'melody-awakening-dragon-summon'
                  ? 'Giai Điệu Đánh Thức Rồng: chọn tối đa 2 quái thú Rồng hoặc bỏ qua'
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
          {!isReplayModeUrl && (
            <DuelChainPopups
              game={game}
              hasQueuedKuribohInChain={hasQueuedKuribohInChain}
              dismissedTurtleChainKey={dismissedTurtleChainKey}
              setDismissedTurtleChainKey={setDismissedTurtleChainKey}
              dismissedKuribohChainKey={dismissedKuribohChainKey}
              setDismissedKuribohChainKey={setDismissedKuribohChainKey}
              dismissedMstChainKey={dismissedMstChainKey}
              setDismissedMstChainKey={setDismissedMstChainKey}
              activateEffect={activateEffect}
              handleAction={handleAction}
        isReplayMode={isReplayModeUrl}
            />
          )}
          <div className="hand">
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
            <div className="hand__list" data-js="hand-me">
              {game?.ready && !game.hand.me.length && <div className="hand__empty">Tay bài trống</div>}
              {game?.hand.me.map((card, index) => (
                <DuelCard
                  key={card.instance_id || `${card.id}-${index}`}
                  card={
                    revealedHandBackId === card.instance_id
                      ? { ...card, faceDown: true }
                      : (card?.faceDown ? { ...card, faceDown: false } : card)
                  }
                  faceDown={revealedHandBackId === card.instance_id}
                  size="sm"
                  handIndex={index}
                  hidden={Boolean(
                    (['spell-trap-place', 'monster-place'].includes(attackDrag?.kind)
                      && !attackDrag.showArrow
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
                      card.id === 'm-blue-eyes-alternative-white-dragon'
                      && game.turn === 'me'
                      && !game.busy
                      && !game.over
                      && isMainPhase(game.phaseIndex)
                      && game.chain?.status === 'closed'
                      && !game.pendingEffect
                    ) {
                      dispatch({ type: 'uiClearSelection' });
                      setBlueEyesAltSummonCard(card);
                      return;
                    }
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
              isReplayModeUrl
              || !game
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

      <DuelDecisionModals
        activateEffect={activateEffect}
        blizzardPromptSourceId={blizzardPromptSourceId}
        blizzardTargetSelection={blizzardTargetSelection}
        boardRef={boardRef}
        canChooseLightningStormMode={canChooseLightningStormMode}
        canNormalSummonTricky={canNormalSummonTricky}
        canSpecialSummonTricky={canSpecialSummonTricky}
        dispatch={dispatch}
        dimensionFusionSelection={dimensionFusionSelection}
        effectDiscardCards={effectDiscardCards}
        effectDiscardDecision={effectDiscardDecision}
        effectDiscardSelection={effectDiscardSelection}
        effectDiscardTargetCount={effectDiscardTargetCount}
        effectDiscardType={effectDiscardType}
        game={game}
        gracefulDiscardCards={gracefulDiscardCards}
        gracefulDiscardDecision={gracefulDiscardDecision}
        gracefulDiscardSelection={gracefulDiscardSelection}
        gracefulDiscardTargetCount={gracefulDiscardTargetCount}
        handleAction={handleAction}
        isReplayMode={isReplayModeUrl}
        isEndPhaseDiscardDecision={isEndPhaseDiscardDecision}
        lightningStormChoiceCard={lightningStormChoiceCard}
        lightningStormChoiceSourceId={lightningStormChoiceSourceId}
        latestGameRef={latestGameRef}
        matchId={matchId}
        monsterDropChoice={monsterDropChoice}
        mstChoice={mstChoice}
        mstChoiceSelection={mstChoiceSelection}
        onForceStopForSurrender={stopAllAnimationsAndEffectsForSurrender}
        resultActionTimerRef={resultActionTimerRef}
        resultExplosionStartedRef={resultExplosionStartedRef}
        resultPopupOpen={resultPopupOpen}
        selectedEffectDiscardCards={selectedEffectDiscardCards}
        selectedGracefulDiscardCards={selectedGracefulDiscardCards}
        selectedTrickyDiscard={selectedTrickyDiscard}
        sendServerAction={sendServerAction}
        setBlizzardPromptSourceId={setBlizzardPromptSourceId}
        setBlizzardTargetSelection={setBlizzardTargetSelection}
        setDismissedWhiteStoneKey={setDismissedWhiteStoneKey}
        setDimensionFusionSelection={setDimensionFusionSelection}
        setEffectDiscardSelection={setEffectDiscardSelection}
        setGracefulDiscardSelection={setGracefulDiscardSelection}
        setLightningStormChoiceSourceId={setLightningStormChoiceSourceId}
        setMonsterDropChoice={setMonsterDropChoice}
        setMstChoice={setMstChoice}
        setMstChoiceSelection={setMstChoiceSelection}
        setPendingHandPlacementId={setPendingHandPlacementId}
        setResultExplosionDone={setResultExplosionDone}
        setSurrenderClosing={setSurrenderClosing}
        setSurrenderConfirmOpen={setSurrenderConfirmOpen}
        setTrickyDiscardSelection={setTrickyDiscardSelection}
        setTrickyPromptSourceId={setTrickyPromptSourceId}
        setWhiteStoneTargetSelection={setWhiteStoneTargetSelection}
        sfxEnabledRef={sfxEnabledRef}
        surrenderClosing={surrenderClosing}
        surrenderConfirmOpen={surrenderConfirmOpen}
        surrenderedRef={surrenderedRef}
        trickyDiscardCards={trickyDiscardCards}
        trickyDiscardDecision={trickyDiscardDecision}
        trickyDiscardSelection={trickyDiscardSelection}
        trickyPromptCard={trickyPromptCard}
        trickyPromptSourceId={trickyPromptSourceId}
        whiteStoneBlueEyesTargets={whiteStoneBlueEyesTargets}
        whiteStonePromptTurnKey={whiteStonePromptTurnKey}
        whiteStoneRecoverPromptOpen={whiteStoneRecoverPromptOpen}
        whiteStoneSourceCard={whiteStoneSourceCard}
        whiteStoneTargetSelection={whiteStoneTargetSelection}
      />
    </>
  );
}

export default DuelPage;