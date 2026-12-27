import {
  getDuelCardArtwork
} from './duelCardArt.js';
import { EQUIP_SPELL_CARD_IDS } from './duelTargetDrag.js';
import {
  DUEL_PLACEMENT_DURATION_MS,
  DUEL_SUMMON_DURATION_MS,
  DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS,
  DUEL_TRICKY_DISCARD_JUMP_DURATION_MS,
  getDrawSequenceDuration,
  createDuelHandReturnMotion,
  playDuelTrapActivationMotion,
  playDuelMonsterFlipMotion,
  playDuelGraveTriggerRevealMotion,
  playDuelEffectActivationGlow,
  playDuelFieldCardReturnToDeckMotion,
  playDuelDestructionMotion,
  playDuelDeckShuffleMotion,
  createDuelHandDiscardMotion
} from './duelMotion.js';
import {
  getBattleDefenderState,
  getMagicCylinderRedirect,
  createAiTurnStages,
  hasNewlySummonedMonster,
  getAiActivatedSpellTrap,
  getAiDiscardedCards,
  getAiDestroyedFieldCards,
  getElmaReturningCards,
  isDeckReturningEquipCard,
  getMillEventsBetweenStages,
  holdMilledCardsForStaging,
  didResolveMorphingJar,
  getRevivedJamCards,
  isTokenCard,
  isMonsterAttackLockedBySpellTrap,
  getLightningStormDestroyedZones,
  didResolveCardDestruction,
  mapDuelMatch,
  postDuelAction as rawPostDuelAction,
  filterVisibleChainOptions,
  applyOppHandDrawMotions,
  stageCardDestructionResolution,
  stageDiceStatModification,
  stageEquipSpellResolution,
  stageSpellTrapActivation,
  stagePotOfGreedResolution,
  stageFieldDestructionResolution,
  stageMonsterSummonResolution,
  stagePlayerSummonBeforeTrapHole,
  stageAiReloadResolution,
  stageReloadActivation,
  stageReloadResolution,
  stageSliferPreTriggerResolution,
  stageDiffusionPreTriggerResolution,
  stageMobiusPreTriggerResolution,
  stageBlackLusterPreTriggerResolution,
  stageChaosEmperorPreTriggerResolution,
  stageRingOfDefensePreTriggerResolution,
  buildCyberJarPresentationStages,
  detectDeferredBondSetCards,
  holdDeferredBondSetCards
} from './duelApi.js';
import {
  FLIP_ACTIVATION_MONSTER_IDS,
  formatLP,
  shouldPromptMstOnOpponentActivation
} from './duelConstantsAndReducer.js';

export async function sendDuelServerAction(action, targetFallback = null, deps) {
  const {
    actionBusyRef,
    beginOrichalcosSequenceGate,
    boardRef,
    createDuelStageSession,
    dispatch: rawDispatch,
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
    preserveOppDrawnHand,
    releaseAndWaitOrichalcosIntro,
    setAiAttackArrow,
    setAiEquipTargetZoneKey,
    setAttackLockChainLayerActive,
    setBurstingDestructionIds,
    setDestroyedFieldIds,
    setKuribohFormationKey,
    setNibelungGlowingIds,
    setRevealedHandBackId = () => {},
    setPendingHandPlacementId,
    setTransientAttackLockChains,
    setTransientKuribohShield,
    setTransientKuribohShieldOpp,
    setTrapFlippingIds,
    showAttackDeclarationArrow,
    stripHandledRebornMotionsSince,
    surrenderedRef,
    wrapRef,
  } = deps;
    const isSurrendered = () => Boolean(surrenderedRef?.current);
    const dispatch = (payload) => {
      if (isSurrendered()) return;
      rawDispatch(payload);
    };
    const playPendingMirrorSpellEvents = async (targetGame, currentDisplayed, syncFn) => {
      const events = (targetGame?.lastMirrorSpellEvents || [])
        .filter((entry) => entry?.seq > (lastHandledMirrorSpellSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return false;
      if (lastHandledMirrorSpellSeqRef) {
        lastHandledMirrorSpellSeqRef.current = Math.max(
          lastHandledMirrorSpellSeqRef.current || 0,
          events[events.length - 1].seq
        );
      }
      let base = currentDisplayed || targetGame;
      const playedEvents = [];
      for (const ev of events) {
        if (!ev?.spellCard) continue;
        const side = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = side === 'me' ? 'opp' : 'me';
        const nextSt = [...(base.field?.[side]?.st || [])];
        const nextFieldZone = [...(base.field?.[side]?.fieldZone || [null])];
        const trapIndex = nextSt.findIndex((c) => c?.instance_id === ev.trapInstanceId);
        let removedTrap = null;
        if (ev.zoneKind !== 'field' && trapIndex === ev.zoneIndex) {
          removedTrap = nextSt[trapIndex];
          nextSt[trapIndex] = null;
        }
        const placedCard = {
          ...ev.spellCard,
          faceDown: false,
          _motion: `${ev.spellInstanceId}-mirror-${Date.now()}-summon`
        };
        if (ev.zoneKind === 'field') {
          nextFieldZone[0] = placedCard;
        } else {
          nextSt[ev.zoneIndex] = placedCard;
        }
        const stageGame = {
          ...base,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null,
          selectedTargets: [],
          field: {
            ...base.field,
            [side]: {
              ...base.field?.[side],
              st: nextSt,
              fieldZone: nextFieldZone
            }
          },
          grave: {
            ...base.grave,
            [side]: removedTrap
              ? [...(base.grave?.[side] || []), { ...removedTrap, faceDown: false }]
              : (base.grave?.[side] || []),
            [oppSide]: (base.grave?.[oppSide] || []).filter(
              (c) => c?.instance_id !== ev.spellInstanceId
            )
          }
        };
        syncFn(stageGame);
        base = stageGame;
        await new Promise((resolve) => {
          window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 60);
        });
        const zoneSelector = ev.zoneKind === 'field'
          ? `[data-zone="${side}-field-0"]`
          : `[data-zone="${side}-st-${ev.zoneIndex}"]`;
        const spellZoneEl = boardRef.current?.querySelector(zoneSelector);
        if (spellZoneEl) {
          try {
            await playDuelEffectActivationGlow(spellZoneEl, 680);
          } catch (error) {
            console.error('Không thể phát sáng lá Phép kích hoạt từ Cỗ Máy Gương Ma Thuật:', error);
          }
        }
        playedEvents.push({
          ...ev,
          side,
          oppSide,
          trapIndex: removedTrap ? -1 : trapIndex
        });
      }
      return playedEvents;
    };

    const playPendingGraveRevealEvents = async (
      targetGame,
      currentDisplayed,
      syncFn,
      { filter = 'all' } = {}
    ) => {
      const events = (targetGame?.lastGraveRevealEvents || [])
        .filter((entry) => {
          if (!entry || entry.seq <= (lastHandledGraveRevealSeqRef?.current || 0)) {
            return false;
          }
          if (filter === 'banish') return entry.operation === 'banish';
          if (filter === 'grave') return entry.operation !== 'banish';
          return true;
        })
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return false;
      if (lastHandledGraveRevealSeqRef) {
        lastHandledGraveRevealSeqRef.current = Math.max(
          lastHandledGraveRevealSeqRef.current || 0,
          events[events.length - 1].seq
        );
      }
      for (const ev of events) {
        if (!ev?.card) continue;
        if (ev.operation !== 'banish') {
          const base = currentDisplayed || targetGame;
          const side = ev.side === 'opp' ? 'opp' : 'me';
          const prevGrave = Array.isArray(base?.grave?.[side]) ? base.grave[side] : [];
          const alreadyInGrave = prevGrave.some((c) => c?.instance_id === ev.instanceId);
          const graveEnteredStage = {
            ...base,
            busy: true,
            field: {
              ...base.field,
              [side]: {
                ...base.field?.[side],
                mon: (base.field?.[side]?.mon || []).map((c) =>
                  c?.instance_id === ev.instanceId ? null : c
                )
              }
            },
            grave: {
              ...base.grave,
              [side]: alreadyInGrave
                ? prevGrave
                : [...prevGrave, { ...ev.card, faceDown: false }]
            }
          };
          syncFn(graveEnteredStage);
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
          });
        }
        try {
          if (playGraveRevealOverlay) {
            await playGraveRevealOverlay({
              card: ev.card,
              board: boardRef.current
            });
          } else {
            await playDuelGraveTriggerRevealMotion({
              card: ev.card,
              board: boardRef.current
            });
          }
        } catch (error) {
          console.error('Không thể phát hiệu ứng hiện lá kích hoạt từ Mộ:', error);
        }
      }
      return true;
    };
    const playFaceDownMonsterFlips = async (previousGame, nextGame, {
      toAttack = false,
      onFirstFlipped = null
    } = {}) => {
      if (!previousGame?.field || !nextGame?.field) return [];
      const flipped = [];
      let committed = false;
      const commitOnce = () => {
        if (committed) return;
        committed = true;
        onFirstFlipped?.();
      };
      for (const side of ['me', 'opp']) {
        const prevMons = previousGame.field?.[side]?.mon || [];
        const nextMons = nextGame.field?.[side]?.mon || [];
        for (let idx = 0; idx < Math.max(prevMons.length, nextMons.length); idx += 1) {
          const prevCard = prevMons[idx];
          const nextCard = nextMons[idx];
          if (
            prevCard?.instance_id
            && prevCard.faceDown
            && nextCard?.instance_id === prevCard.instance_id
            && !nextCard.faceDown
          ) {
            const zoneEl = boardRef.current?.querySelector(`[data-zone="${side}-mon-${idx}"]`);
            if (zoneEl) {
              const commitFlippedCard = () => {
                if (onFirstFlipped) {
                  commitOnce();
                  return;
                }
                const live = displayedGame || previousGame;
                if (!live?.field?.[side]?.mon) return;
                const flippedGame = {
                  ...live,
                  busy: true,
                  field: {
                    ...live.field,
                    [side]: {
                      ...live.field[side],
                      mon: live.field[side].mon.map((c, i) =>
                        i === idx && c?.instance_id === nextCard.instance_id
                          ? { ...nextCard, faceDown: false }
                          : c
                      )
                    }
                  }
                };
                dispatch({ type: 'serverSync', game: flippedGame });
                displayedGame = flippedGame;
              };
              try {
                await playDuelMonsterFlipMotion({
                  card: nextCard,
                  sourceZone: zoneEl,
                  toAttack: toAttack || nextCard.position === 'attack',
                  onFlipped: commitFlippedCard
                });
              } catch (error) {
                console.error('Không thể phát hiệu ứng lật quái thú 3D:', error);
                commitFlippedCard();
              }
            }
            flipped.push({ side, index: idx, card: nextCard, zoneEl });
          }
        }
      }
      return flipped;
    };
    const postDuelAction = async (targetMatchId, nextAction) => {
      if (isSurrendered()) return null;
      const res = await rawPostDuelAction(targetMatchId, nextAction);
      if (isSurrendered()) return null;
      return res;
    };
    if (!matchId || !game || actionBusyRef.current || isSurrendered()) return;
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
    const valkyrionHandTributeIds = action.type === 'special_summon_valkyrion'
      && Array.isArray(action.tribute_instance_ids)
      ? action.tribute_instance_ids.filter((instanceId) =>
        game.hand.me.some((card) => card?.instance_id === instanceId)
      )
      : [];
    const discardInstanceIdsForMotion = action.type === 'complete_discard'
      && Array.isArray(action.instance_ids)
      ? action.instance_ids
      : valkyrionHandTributeIds;
    const discardSources = discardInstanceIdsForMotion.length
      ? discardInstanceIdsForMotion.flatMap((instanceId) => {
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
      playCoinTossAndSequentialDestruction,
      playPendingCyberJarEvents,
      playPendingSliferTriggers,
      playPendingDiffusionEvents,
      playPendingMobiusTriggers,
      playPendingBlackLusterTriggers,
      playPendingChaosEmperorTriggers,
      playNewBattleShieldFormationIfNeeded: playNewBattleShieldFormationRaw,
      destroyResolvedDivineShields,
      playPendingRingOfDefenseEvents,
      preservePendingRobbinGoblinDiscards,
      playPendingRobbinGoblinEvents,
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
      waitForActiveDuelAnimations,
      runActionStages
    } = createDuelStageSession({
      getDisplayedGame: () => displayedGame,
      setDisplayedGame: (next) => { displayedGame = next; },
      initialExodiaBaseline: game
    });
    let battleShieldPlayedInAction = false;
    const playNewBattleShieldFormationIfNeeded = async (previousGame, nextGame) => {
      if (battleShieldPlayedInAction) return false;
      const played = await playNewBattleShieldFormationRaw(previousGame, nextGame);
      if (played) {
        battleShieldPlayedInAction = true;
      }
      return played;
    };
    const actionRebornSeqFloor = lastHandledRebornSeqRef.current;
    let latestServerMatch = null;
    try {
      const outgoingAction = (
        game?.mode !== 'pvp'
        && action?.type === 'advance_phase'
        && !action?.step_ai
      )
        ? { ...action, step_ai: true }
        : action;
      let result = await postDuelAction(matchId, outgoingAction);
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
      if (action.type === 'special_summon_blue_eyes_alternative') {
        const revealEvents = Array.isArray(result.match?.last_hand_reveal_events)
          ? result.match.last_hand_reveal_events
          : [];
        const latestReveal = revealEvents.length ? revealEvents[revealEvents.length - 1] : null;
        const revealedId = latestReveal?.revealed_instance_id;
        if (revealedId) {
          const getHandEl = () => wrapRef.current?.querySelector(
            `[data-js="hand-me"] [data-card-instance-id="${revealedId}"]`
          );
          const handElStart = getHandEl();
          if (handElStart && typeof handElStart.animate === 'function') {
            const activeAnims = [];
            try {
              const a1 = handElStart.animate(
                [
                  { transform: 'perspective(700px) rotateY(0deg)' },
                  { transform: 'perspective(700px) rotateY(90deg)' }
                ],
                { duration: 150, easing: 'ease-in', fill: 'forwards' }
              );
              activeAnims.push(a1);
              await a1.finished;
              setRevealedHandBackId(revealedId);
              await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
              const backEl = getHandEl();
              if (backEl && typeof backEl.animate === 'function') {
                const a2 = backEl.animate(
                  [
                    { transform: 'perspective(700px) rotateY(-90deg)' },
                    { transform: 'perspective(700px) rotateY(0deg)' }
                  ],
                  { duration: 150, easing: 'ease-out', fill: 'forwards' }
                );
                activeAnims.push(a2);
                await a2.finished;
              }
              await new Promise((resolve) => window.setTimeout(resolve, 1000));
              const backElEnd = getHandEl();
              if (backElEnd && typeof backElEnd.animate === 'function') {
                const a3 = backElEnd.animate(
                  [
                    { transform: 'perspective(700px) rotateY(0deg)' },
                    { transform: 'perspective(700px) rotateY(90deg)' }
                  ],
                  { duration: 140, easing: 'ease-in', fill: 'forwards' }
                );
                activeAnims.push(a3);
                await a3.finished;
              }
              setRevealedHandBackId(null);
              await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
              const frontElEnd = getHandEl();
              if (frontElEnd && typeof frontElEnd.animate === 'function') {
                const a4 = frontElEnd.animate(
                  [
                    { transform: 'perspective(700px) rotateY(-90deg)' },
                    { transform: 'perspective(700px) rotateY(0deg)' }
                  ],
                  { duration: 140, easing: 'ease-out', fill: 'none' }
                );
                activeAnims.push(a4);
                await a4.finished;
              }
            } catch {
              // bỏ qua nếu animation bị hủy
            } finally {
              activeAnims.forEach((anim) => {
                try { anim.cancel(); } catch {}
              });
              setRevealedHandBackId(null);
            }
          }
        }
      }
      let handledCompleteDiscardFlight = false;
      if (
        (action.type === 'complete_discard' || action.type === 'special_summon_valkyrion')
        && handDiscardMotion
        && discardInstanceIdsForMotion.length > 0
        && discardInstanceIdsForMotion.some((instanceId) =>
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
        const discardedIdSet = new Set(discardInstanceIdsForMotion);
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
      const preTrapSummonStage = stagePlayerSummonBeforeTrapHole(displayedGame, result.match, action);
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
      if (action.type === 'union_effect' && result?.match) {
        const unionMappedGame = mapDuelMatch(result.match, displayedGame);
        const unionSourceId = action.source_instance_id;
        if (action.mode === 'equip') {
          const preBuffEquipGame = holdPreDestructionMonsterStats(unionMappedGame, displayedGame)
            || unionMappedGame;
          const eqSyncGame = { ...preBuffEquipGame, busy: true };
          dispatch({ type: 'serverSync', game: eqSyncGame });
          displayedGame = eqSyncGame;
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          await new Promise((resolve) => {
            window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 100);
          });
          const eqStIdx = (unionMappedGame?.field?.me?.st || []).findIndex(
            (card) => card?.instance_id === unionSourceId
          );
          const eqStZone = eqStIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="me-st-${eqStIdx}"]`)
            : null;
          if (eqStZone) {
            try {
              await playDuelEffectActivationGlow(eqStZone, 620);
            } catch (error) {
              console.error('Không thể phát sáng trang bị Rồng Y / Xe Tăng Z:', error);
            }
          }
          const boostedUnionGame = { ...unionMappedGame, busy: true };
          dispatch({ type: 'serverSync', game: boostedUnionGame });
          displayedGame = boostedUnionGame;
          await new Promise((resolve) => window.setTimeout(resolve, 680));
        } else if (action.mode === 'detach') {
          const preDropDetachBase = holdPreDestructionMonsterStats(unionMappedGame, displayedGame)
            || unionMappedGame;
          const detachSummonGame = {
            ...preDropDetachBase,
            busy: true,
            field: {
              ...preDropDetachBase.field,
              me: {
                ...preDropDetachBase.field.me,
                mon: (preDropDetachBase.field.me?.mon || []).map((card) => (
                  card?.instance_id === unionSourceId
                    ? { ...card, _motion: `${card.instance_id}-${Date.now()}-summon` }
                    : card
                ))
              }
            }
          };
          dispatch({ type: 'serverSync', game: detachSummonGame });
          displayedGame = detachSummonGame;
          await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100));
          const droppedUnionGame = {
            ...unionMappedGame,
            busy: true,
            field: {
              ...unionMappedGame.field,
              me: {
                ...unionMappedGame.field.me,
                mon: (unionMappedGame.field.me?.mon || []).map((card) => (
                  card?.instance_id === unionSourceId
                    ? { ...card, _motion: undefined }
                    : card
                ))
              }
            }
          };
          dispatch({ type: 'serverSync', game: droppedUnionGame });
          displayedGame = droppedUnionGame;
          await new Promise((resolve) => window.setTimeout(resolve, 680));
        }
      }
      const hasPendingAiStages = Array.isArray(result.ai_stages) && result.ai_stages.length > 0;
      const isPendingBattleDecision = (pendingType) => (
        pendingType === 'blue_flame_swordsman_attack'
        || pendingType === 'blue_flame_swordsman_select'
        || pendingType === 'maiden_attack'
      );
      const shouldKeepAiAttackArrow = (matchObj) => Boolean(
        matchObj?.pending_battle?.attacker_instance_id
        && (
          matchObj?.chain?.status === 'open'
          || isPendingBattleDecision(matchObj?.pending_decision?.type)
        )
      );
      const isBlueFlameBattleSelectResolve = Boolean(
        action.type === 'complete_card_selection'
        && game.pendingDecision?.type === 'blue_flame_swordsman_select'
        && Array.isArray(action.instance_ids)
        && action.instance_ids.length === 1
      );
      if (isBlueFlameBattleSelectResolve) {
        const bfsSourceId = game.pendingDecision.source_instance_id;
        const bfsTargetId = action.instance_ids[0];
        const prevSource = (displayedGame?.field?.me?.mon || []).find(
          (c) => c?.instance_id === bfsSourceId
        );
        const prevTarget = (displayedGame?.field?.me?.mon || []).find(
          (c) => c?.instance_id === bfsTargetId
        );
        // Step 1: close popup immediately while keeping attack arrow frozen
        const closedPopupGame = {
          ...displayedGame,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null
        };
        dispatch({ type: 'serverSync', game: closedPopupGame });
        displayedGame = closedPopupGame;
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(resolve);
          });
        });
        if (prevSource && prevTarget) {
          // Step 2: -600 ATK on Tay Kiếm Lửa Xanh
          const dropAtkGame = {
            ...displayedGame,
            busy: true,
            pendingDecision: null,
            field: {
              ...displayedGame.field,
              me: {
                ...displayedGame.field.me,
                mon: displayedGame.field.me.mon.map((c) =>
                  c?.instance_id === bfsSourceId
                    ? { ...c, atk: Math.max(0, Number(prevSource.atk || 0) - 600) }
                    : c
                )
              }
            }
          };
          dispatch({ type: 'serverSync', game: dropAtkGame });
          displayedGame = dropAtkGame;
          await new Promise((resolve) => window.setTimeout(resolve, 680));
          // Step 3: +600 ATK on chosen monster
          const boostAtkGame = {
            ...dropAtkGame,
            field: {
              ...dropAtkGame.field,
              me: {
                ...dropAtkGame.field.me,
                mon: dropAtkGame.field.me.mon.map((c) =>
                  c?.instance_id === bfsTargetId
                    ? { ...c, atk: Number(prevTarget.atk || 0) + 600 }
                    : c
                )
              }
            }
          };
          dispatch({ type: 'serverSync', game: boostAtkGame });
          displayedGame = boostAtkGame;
          await new Promise((resolve) => window.setTimeout(resolve, 680));
        }
        // Step 4: clear arrow right before the single lunge continues
        setAiAttackArrow(null);
      } else if (!shouldKeepAiAttackArrow(result.match)) {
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
        const isCostSpellGlow = Boolean(
          typeof spellSourceIdForGlow === 'string'
          && (
            game?.hand?.me?.some(
              (c) => c?.instance_id === spellSourceIdForGlow
                && ['s-diffusion-wave-motion', 's-dimension-fusion', 's-the-melody-of-awakening-dragon', 's-summon-dice'].includes(c?.id)
            )
            || rawSpellTrapActivationStage?.field?.me?.st?.some(
              (c) => c?.instance_id === spellSourceIdForGlow
                && ['s-diffusion-wave-motion', 's-dimension-fusion', 's-the-melody-of-awakening-dragon', 's-summon-dice'].includes(c?.id)
            )
          )
        );
        const isDimensionFusionGlow = Boolean(
          typeof spellSourceIdForGlow === 'string'
          && (
            game?.hand?.me?.some(
              (c) => c?.instance_id === spellSourceIdForGlow && ['s-dimension-fusion', 's-the-melody-of-awakening-dragon', 's-summon-dice'].includes(c?.id)
            )
            || rawSpellTrapActivationStage?.field?.me?.st?.some(
              (c) => c?.instance_id === spellSourceIdForGlow && ['s-dimension-fusion', 's-the-melody-of-awakening-dragon', 's-summon-dice'].includes(c?.id)
            )
          )
        );
        const baseGlowStageGameRaw = (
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
        const baseGlowStageGame = isCostSpellGlow && game?.lp
          ? {
              ...baseGlowStageGameRaw,
              lp: { ...game.lp },
              ...(isDimensionFusionGlow ? { pendingDecision: null } : {})
            }
          : baseGlowStageGameRaw;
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
            }
            if (isDimensionFusionGlow && rawSpellTrapActivationStage?.lp) {
              const lpDeductedStage = {
                ...glowStageGame,
                lp: { ...rawSpellTrapActivationStage.lp },
                pendingDecision: null
              };
              dispatch({ type: 'serverSync', game: lpDeductedStage });
              displayedGame = lpDeductedStage;
              await new Promise((resolve) => {
                window.setTimeout(resolve, 680);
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
        const heavyStormDusterOption = hasAiChainLink && latestLinkPlayer === oppSeat
          ? effectiveChainOptions.find(
            (option) => getPlayerChainCardId(option) === 't-heavy-storm-duster'
          )
          : null;
        if (heavyStormDusterOption) {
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
          && !['m-kuriboh', 'm-electromagnetic-turtle', 's-mystical-space-typhoon', 't-heavy-storm-duster', 'm-blue-eyes-solid-dragon'].includes(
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
        if (!shouldKeepAiAttackArrow(result.match)) {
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
      // Xử lý trình tự Rồng Trắng Mắt Xanh Thể Rắn ngay từ đầu, đúng 1 nơi duy nhất (không để lọt sang cuối gây hiện lại lá bài):
      // - Nếu after_destruction=true (Raigeki / Tia Sét Hủy Diệt / Gương Phản Chiếu / Trái Tim Hoán Đổi / Tẩy Não):
      //   Bước 1: Lá phá hủy đối thủ (và quái thú khác bị ảnh hưởng nếu có) phát nổ vào Mộ TRƯỚC
      //   Bước 2: Thể Rắn phát sáng -> bay thẳng về nút Bộ bài -> xáo Bộ bài
      //   Bước 3: Triệu hồi Đặc biệt Rồng Trắng Mắt Xanh lên sân (rồi Hầm Bẫy nếu có mới kích hoạt sau đó)
      const rawReturnEvents = result.match?.chain?.status === 'open'
        ? []
        : (result.match?.last_solid_dragon_return_events || [])
            .filter((entry) => Number(entry?.seq || 0) > (lastHandledSolidDragonReturnSeqRef?.current || 0))
            .sort((a, b) => Number(a.seq || 0) - Number(b.seq || 0));
      if (rawReturnEvents.length) {
        const viewerSeat = result.match?.viewer_side === 'ai' ? 'ai' : 'player';
        if (lastHandledSolidDragonReturnSeqRef) {
          lastHandledSolidDragonReturnSeqRef.current = Math.max(
            lastHandledSolidDragonReturnSeqRef.current,
            ...rawReturnEvents.map((e) => Number(e.seq || 0))
          );
        }
        const mappedAfter = mapDuelMatch(result.match, displayedGame);
        for (const ev of rawReturnEvents) {
          const ownerSide = ev.player === viewerSeat ? 'me' : 'opp';
          const oppSide = ownerSide === 'me' ? 'opp' : 'me';
          const foundSlotIdx = (displayedGame?.field?.[ownerSide]?.mon || []).findIndex(
            (c) => c?.instance_id && c.instance_id === ev.source_instance_id
          );
          const slotIdx = foundSlotIdx >= 0
            ? foundSlotIdx
            : (Number.isInteger(ev.source_zone_index) ? ev.source_zone_index : 0);

          // Bước 1 (chỉ khi after_destruction=true): phát nổ lá bài phá hủy của đối thủ vào Mộ TRƯỚC
          if (ev.after_destruction && displayedGame?.field) {
            const chainLinkSourceIds = new Set(
              (game?.chain?.links || [])
                .map((link) => link?.source_instance_id)
                .filter((id) => typeof id === 'string' && id && id !== ev.source_instance_id)
            );
            const afterOppGraveIds = new Set(
              (mappedAfter?.grave?.[oppSide] || []).map((c) => c?.instance_id).filter(Boolean)
            );
            const afterOwnerGraveIds = new Set(
              (mappedAfter?.grave?.[ownerSide] || []).map((c) => c?.instance_id).filter(Boolean)
            );
            const oppStDestroyedIdxs = [];
            const oppStDestroyedCards = [];
            (displayedGame.field[oppSide]?.st || []).forEach((c, idx) => {
              if (!c?.instance_id) return;
              if (chainLinkSourceIds.has(c.instance_id) && afterOppGraveIds.has(c.instance_id)) {
                oppStDestroyedIdxs.push(idx);
                oppStDestroyedCards.push(c);
              }
            });
            const otherOwnerMonDestroyedIdxs = [];
            const otherOwnerMonDestroyedCards = [];
            (displayedGame.field[ownerSide]?.mon || []).forEach((c, idx) => {
              if (!c?.instance_id || c.instance_id === ev.source_instance_id) return;
              if (afterOwnerGraveIds.has(c.instance_id)) {
                otherOwnerMonDestroyedIdxs.push(idx);
                otherOwnerMonDestroyedCards.push(c);
              }
            });

            const otherOwnerMonZones = otherOwnerMonDestroyedIdxs
              .map((idx) => boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${idx}"]`))
              .filter(Boolean);
            const oppStZones = oppStDestroyedIdxs
              .map((idx) => boardRef.current?.querySelector(`[data-zone="${oppSide}-st-${idx}"]`))
              .filter(Boolean);

            // Bước 1a: Nếu có các quái thú khác bị lá phá hủy tiêu diệt, cho chúng phát nổ vào Mộ TRƯỚC
            if (otherOwnerMonZones.length) {
              setBurstingDestructionIds(otherOwnerMonDestroyedCards.map((c) => c.instance_id));
              try {
                await playDuelDestructionMotion({
                  destroyedZones: otherOwnerMonZones,
                  board: boardRef.current
                });
              } catch (error) {
                console.error('Không thể phát nổ các quái thú bị phá hủy:', error);
              }
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);

              const removedOwnerSet = new Set(otherOwnerMonDestroyedCards.map((c) => c.instance_id));
              const existingOwnerGraveIds = new Set((displayedGame.grave?.[ownerSide] || []).map((c) => c?.instance_id));
              const afterMonstersDestroyedGame = {
                ...displayedGame,
                busy: true,
                field: {
                  ...displayedGame.field,
                  [ownerSide]: {
                    ...displayedGame.field[ownerSide],
                    mon: (displayedGame.field[ownerSide]?.mon || []).map((c) => (
                      c && removedOwnerSet.has(c.instance_id) ? null : c
                    ))
                  }
                },
                grave: {
                  ...displayedGame.grave,
                  [ownerSide]: [
                    ...(displayedGame.grave?.[ownerSide] || []),
                    ...otherOwnerMonDestroyedCards.filter((c) => !existingOwnerGraveIds.has(c.instance_id))
                  ]
                }
              };
              dispatch({ type: 'serverSync', game: afterMonstersDestroyedGame });
              displayedGame = afterMonstersDestroyedGame;
              aiTurnBaseGame = afterMonstersDestroyedGame;
              await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
            }

            // Bước 1b: Sau khi hiệu ứng phá hủy đã xong, lá Phép/Bẫy phá hủy của đối thủ mới phát nổ vào Mộ
            if (oppStZones.length) {
              setBurstingDestructionIds(oppStDestroyedCards.map((c) => c.instance_id));
              try {
                await playDuelDestructionMotion({
                  destroyedZones: oppStZones,
                  board: boardRef.current
                });
              } catch (error) {
                console.error('Không thể phát nổ lá phá hủy đối thủ vào Mộ:', error);
              }
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);

              const removedOppSet = new Set(oppStDestroyedCards.map((c) => c.instance_id));
              const existingOppGraveIds = new Set((displayedGame.grave?.[oppSide] || []).map((c) => c?.instance_id));
              const afterDestructionGame = {
                ...displayedGame,
                busy: true,
                chain: { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 },
                field: {
                  ...displayedGame.field,
                  [oppSide]: {
                    ...displayedGame.field[oppSide],
                    st: (displayedGame.field[oppSide]?.st || []).map((c) => (
                      c && removedOppSet.has(c.instance_id) ? null : c
                    ))
                  }
                },
                grave: {
                  ...displayedGame.grave,
                  [oppSide]: [
                    ...(displayedGame.grave?.[oppSide] || []),
                    ...oppStDestroyedCards.filter((c) => !existingOppGraveIds.has(c.instance_id))
                  ]
                }
              };
              dispatch({ type: 'serverSync', game: afterDestructionGame });
              displayedGame = afterDestructionGame;
              aiTurnBaseGame = afterDestructionGame;
              await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
            }
          }

          // Bước 2: Rồng Trắng Mắt Xanh Thể Rắn phát sáng -> bay thẳng về nút Bộ bài -> xáo Bộ bài
          let clearedFromField = false;
          const clearReturnedCardFromField = () => {
            if (clearedFromField || !displayedGame?.field?.[ownerSide]) return;
            clearedFromField = true;
            const clearedMon = (displayedGame.field[ownerSide].mon || []).map((c, idx) => (
              (c?.instance_id === ev.source_instance_id || idx === slotIdx) ? null : c
            ));
            const afterReturnGame = {
              ...displayedGame,
              busy: true,
              field: {
                ...displayedGame.field,
                [ownerSide]: {
                  ...displayedGame.field[ownerSide],
                  mon: clearedMon
                }
              }
            };
            dispatch({ type: 'serverSync', game: afterReturnGame });
            displayedGame = afterReturnGame;
            aiTurnBaseGame = afterReturnGame;
          };

          const sourceZoneEl = boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${slotIdx}"]`);
          if (sourceZoneEl) {
            try {
              await playDuelEffectActivationGlow(sourceZoneEl, 420);
            } catch (error) {
              console.error('Không thể phát sáng Rồng Trắng Mắt Xanh Thể Rắn:', error);
            }
            try {
              await playDuelFieldCardReturnToDeckMotion(sourceZoneEl, ownerSide, {
                duration: 620,
                onLift: clearReturnedCardFromField
              });
            } catch (error) {
              console.error('Không thể phát animation bay về Bộ bài:', error);
            }
          }
          clearReturnedCardFromField();
          try {
            await playDuelDeckShuffleMotion(ownerSide);
          } catch {
            // bỏ qua
          }

          // Bước 3: Triệu hồi Đặc biệt Rồng Trắng Mắt Xanh lên sân (kể cả trường hợp sau đó bị Hầm Bẫy phá hủy!)
          const prevFieldIds = new Set(
            (displayedGame?.field?.[ownerSide]?.mon || []).map((c) => c?.instance_id).filter(Boolean)
          );
          const prevGraveIds = new Set(
            (displayedGame?.grave?.[ownerSide] || []).map((c) => c?.instance_id).filter(Boolean)
          );
          const onFieldBlueEyes = (mappedAfter?.field?.[ownerSide]?.mon || []).find(
            (c) => c?.id === 'm-blue-eyes-white-dragon' && c?.instance_id && !prevFieldIds.has(c.instance_id)
          );
          const onFieldBlueEyesIdx = onFieldBlueEyes
            ? (mappedAfter?.field?.[ownerSide]?.mon || []).findIndex((c) => c?.instance_id === onFieldBlueEyes.instance_id)
            : -1;
          const destroyedBlueEyes = !onFieldBlueEyes
            ? (mappedAfter?.grave?.[ownerSide] || []).find(
                (c) => c?.id === 'm-blue-eyes-white-dragon' && c?.instance_id && !prevGraveIds.has(c.instance_id)
              )
            : null;
          const summonedBlueEyes = onFieldBlueEyes || destroyedBlueEyes;
          if (summonedBlueEyes && displayedGame?.field?.[ownerSide]) {
            const summonMon = (displayedGame.field[ownerSide].mon || []).slice();
            const targetSlot = onFieldBlueEyesIdx >= 0
              ? onFieldBlueEyesIdx
              : (summonMon[slotIdx] === null ? slotIdx : summonMon.findIndex((c) => c === null));
            if (targetSlot >= 0) {
              summonMon[targetSlot] = {
                ...summonedBlueEyes,
                faceDown: false,
                pos: 'atk',
                _motion: `${summonedBlueEyes.instance_id}-${Date.now()}-summon`
              };
              const summonedBlueEyesGame = {
                ...displayedGame,
                busy: true,
                field: {
                  ...displayedGame.field,
                  [ownerSide]: {
                    ...displayedGame.field[ownerSide],
                    mon: summonMon
                  }
                },
                deck: mappedAfter?.deck || displayedGame.deck,
                deckCount: mappedAfter?.deckCount || displayedGame.deckCount
              };
              dispatch({ type: 'serverSync', game: summonedBlueEyesGame });
              displayedGame = summonedBlueEyesGame;
              aiTurnBaseGame = summonedBlueEyesGame;
              await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 140));
              // Gỡ _motion để các bước sync tiếp theo không phát lại animation triệu hồi lần 2
              const settledBlueEyesGame = {
                ...displayedGame,
                field: {
                  ...displayedGame.field,
                  [ownerSide]: {
                    ...displayedGame.field[ownerSide],
                    mon: (displayedGame.field[ownerSide].mon || []).map((c) => (
                      c?.instance_id === summonedBlueEyes.instance_id ? { ...c, _motion: undefined } : c
                    ))
                  }
                }
              };
              displayedGame = settledBlueEyesGame;
              aiTurnBaseGame = settledBlueEyesGame;
            }
          }
        }
      }

      const kuribohSeat = result.match?.viewer_side === 'ai' ? 'ai' : 'player';
      const kuribohOppSeat = kuribohSeat === 'player' ? 'ai' : 'player';
      const activatedPlayerKuribohCard = action.type === 'activate_effect'
        ? (game?.hand?.me || []).find(
          (card) => card?.instance_id === action.source_instance_id && card?.id === 'm-kuriboh'
        )
        : null;
      const resolvedKuribohLink = (
        action.type === 'pass_chain'
          ? (game?.chain?.links || []).find(
            (link) =>
              link?.card_id === 'm-kuriboh'
              && (
                (link?.player === 'player' && (result.match?.players?.[kuribohSeat]?.graveyard || []).some(
                  (graveCard) => graveCard?.instance_id === link.source_instance_id
                ))
                || (link?.player === 'ai' && (result.match?.players?.[kuribohOppSeat]?.graveyard || []).some(
                  (graveCard) => graveCard?.instance_id === link.source_instance_id
                ))
              )
          )
          : null
      ) || (
        activatedPlayerKuribohCard
        && (result.match?.players?.[kuribohSeat]?.graveyard || []).some(
          (graveCard) => graveCard?.instance_id === activatedPlayerKuribohCard.instance_id
        )
          ? {
              card_id: 'm-kuriboh',
              player: 'player',
              source_instance_id: activatedPlayerKuribohCard.instance_id
            }
          : null
      );
      if (resolvedKuribohLink) {
        const kuribohSide = resolvedKuribohLink.player === 'ai' ? 'opp' : 'me';
        if (kuribohSide === 'me') {
          const kuribohCard = (displayedGame?.hand?.me || []).find(
            (card) => card?.instance_id === resolvedKuribohLink.source_instance_id
          );
          const kuribohHandIndex = (displayedGame?.hand?.me || []).findIndex(
            (card) => card?.instance_id === resolvedKuribohLink.source_instance_id
          );
          const kuribohHandEl = (
            wrapRef.current?.querySelector(
              `[data-js="hand-me"] [data-card-instance-id="${resolvedKuribohLink.source_instance_id}"]`
            )
            || (kuribohHandIndex >= 0
              ? wrapRef.current?.querySelector(`[data-js="hand-me"] [data-hand="${kuribohHandIndex}"]`)
              : null)
          );
          if (kuribohCard) {
            const kuribohDiscardAnim = kuribohHandEl
              ? createDuelHandDiscardMotion([kuribohHandEl], 'me', {
                  jumpDuration: 420,
                  flightDuration: 440,
                  direct: true
                })
              : null;
            if (kuribohDiscardAnim) {
              try {
                await kuribohDiscardAnim();
              } catch (error) {
                console.error('Không thể phát hiệu ứng bỏ Kuriboh xuống Mộ:', error);
              }
            }
            const preShieldGraveGame = {
              ...displayedGame,
              busy: true,
              chain: result.match?.chain?.status === 'open'
                ? result.match.chain
                : { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 },
              hand: {
                ...displayedGame.hand,
                me: (displayedGame.hand?.me || []).filter(
                  (card) => card?.instance_id !== resolvedKuribohLink.source_instance_id
                )
              },
              grave: {
                ...displayedGame.grave,
                me: [...(displayedGame.grave?.me || []), kuribohCard]
              }
            };
            dispatch({ type: 'serverSync', game: preShieldGraveGame });
            displayedGame = preShieldGraveGame;
            aiTurnBaseGame = preShieldGraveGame;
          }
          if (result.match?.chain?.status !== 'open') {
            battleShieldPlayedInAction = true;
            setTransientKuribohShield(true);
            setKuribohFormationKey(Date.now());
            await new Promise((resolve) => window.setTimeout(resolve, 1080));
          }
        } else {
          const oppHandCards = Array.from(
            wrapRef.current?.querySelectorAll('[data-js="hand-opp"] .hand__opponent-list .card') || []
          );
          const oppKuribohEl = oppHandCards.length ? oppHandCards[oppHandCards.length - 1] : null;
          const oppNeedDiscard = (displayedGame?.hand?.opp?.length || 0) > (result.match?.players?.[kuribohOppSeat]?.hand_count ?? (result.match?.players?.[kuribohOppSeat]?.hand?.length ?? 0));
          if (oppNeedDiscard && oppKuribohEl) {
            try {
              await createDuelHandDiscardMotion([oppKuribohEl], 'opp', {
                jumpDuration: 420,
                flightDuration: 440,
                direct: true
              })();
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ Kuriboh đối thủ xuống Mộ:', error);
            }
            const preOppShieldGame = {
              ...displayedGame,
              busy: true,
              hand: {
                ...displayedGame.hand,
                opp: displayedGame.hand.opp.slice(0, Math.max(0, displayedGame.hand.opp.length - 1))
              }
            };
            dispatch({ type: 'serverSync', game: preOppShieldGame });
            displayedGame = preOppShieldGame;
            aiTurnBaseGame = preOppShieldGame;
          }
          if (result.match?.chain?.status !== 'open') {
            battleShieldPlayedInAction = true;
            setTransientKuribohShieldOpp(true);
            setKuribohFormationKey(Date.now());
            await new Promise((resolve) => window.setTimeout(resolve, 1080));
          }
        }
      }
      const rawMirrorMatchGame = result?.match ? mapDuelMatch(result.match, displayedGame) : null;
      if (
        action.type === 'complete_card_selection'
        && game?.pendingDecision?.effect_card_id === 't-magical-trick-mirror'
        && rawMirrorMatchGame
      ) {
        const playedMirrorEvents = await playPendingMirrorSpellEvents(
          rawMirrorMatchGame,
          displayedGame,
          (g) => {
            dispatch({ type: 'serverSync', game: g });
            displayedGame = g;
            aiTurnBaseGame = g;
          }
        );
        if (Array.isArray(playedMirrorEvents) && playedMirrorEvents.length) {
          const mirrorDestructionCheckGame = accumulatedAiStages.length
            ? mapDuelMatch(accumulatedAiStages[0].match, displayedGame)
            : (Array.isArray(result.ai_stages) && result.ai_stages.length
              ? mapDuelMatch(result.ai_stages[0].match, displayedGame)
              : rawMirrorMatchGame);
          const mirrorDestroyedCards = getAiDestroyedFieldCards(
            displayedGame,
            mirrorDestructionCheckGame
          ).filter((item) => item.kind === 'mon');
          const mirrorDestroyedZones = mirrorDestroyedCards
            .map(({ side, index }) =>
              boardRef.current?.querySelector(`[data-zone="${side}-mon-${index}"]`)
            )
            .filter(Boolean);
          if (mirrorDestroyedZones.length) {
            try {
              await playDuelDestructionMotion({
                destroyedZones: mirrorDestroyedZones,
                board: boardRef.current,
                onTargetStart: markBurstingTarget
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy từ Cỗ Máy Gương Ma Thuật:', error);
            } finally {
              hideDestroyedZones(mirrorDestroyedZones);
              setBurstingDestructionIds([]);
            }
            const destroyedMonIdSet = new Set(
              mirrorDestroyedCards.map((c) => c.instanceId).filter(Boolean)
            );
            const postMonDestroyGame = {
              ...displayedGame,
              busy: true,
              field: {
                ...displayedGame.field,
                me: {
                  ...displayedGame.field.me,
                  mon: displayedGame.field.me.mon.map((c) =>
                    c && destroyedMonIdSet.has(c.instance_id) ? null : c
                  )
                },
                opp: {
                  ...displayedGame.field.opp,
                  mon: displayedGame.field.opp.mon.map((c) =>
                    c && destroyedMonIdSet.has(c.instance_id) ? null : c
                  )
                }
              },
              grave: mirrorDestructionCheckGame.grave
            };
            dispatch({ type: 'serverSync', game: postMonDestroyGame });
            displayedGame = postMonDestroyGame;
            aiTurnBaseGame = postMonDestroyGame;
            setDestroyedFieldIds([]);
          }
          for (const ev of playedMirrorEvents) {
            if (!ev.staysOnField && ev.zoneKind === 'st') {
              const spellEl = boardRef.current?.querySelector(`[data-zone="${ev.side}-st-${ev.zoneIndex}"]`);
              if (spellEl) {
                try {
                  await playDuelDestructionMotion({
                    destroyedZones: [spellEl],
                    board: boardRef.current,
                    onTargetStart: markBurstingTarget
                  });
                } catch (error) {
                  console.error('Không thể phát hiệu ứng nổ lá Phép:', error);
                } finally {
                  hideDestroyedZones([spellEl]);
                  setBurstingDestructionIds([]);
                }
                const afterSpellGame = {
                  ...displayedGame,
                  busy: true,
                  field: {
                    ...displayedGame.field,
                    [ev.side]: {
                      ...displayedGame.field[ev.side],
                      st: displayedGame.field[ev.side].st.map((c, i) =>
                        i === ev.zoneIndex ? null : c
                      )
                    }
                  },
                  grave: {
                    ...displayedGame.grave,
                    [ev.oppSide]: (displayedGame.grave?.[ev.oppSide] || []).some(
                      (c) => c?.instance_id === ev.spellInstanceId
                    )
                      ? displayedGame.grave[ev.oppSide]
                      : [...(displayedGame.grave?.[ev.oppSide] || []), { ...ev.spellCard, faceDown: false }]
                  }
                };
                dispatch({ type: 'serverSync', game: afterSpellGame });
                displayedGame = afterSpellGame;
                aiTurnBaseGame = afterSpellGame;
                setDestroyedFieldIds([]);
              }
            }
            if (ev.trapIndex >= 0) {
              const trapEl = boardRef.current?.querySelector(`[data-zone="${ev.side}-st-${ev.trapIndex}"]`);
              if (trapEl) {
                const trapCard = displayedGame.field?.[ev.side]?.st?.[ev.trapIndex];
                try {
                  await playDuelDestructionMotion({
                    destroyedZones: [trapEl],
                    board: boardRef.current,
                    onTargetStart: markBurstingTarget
                  });
                } catch (error) {
                  console.error('Không thể phát hiệu ứng nổ Cỗ Máy Gương Ma Thuật:', error);
                } finally {
                  hideDestroyedZones([trapEl]);
                  setBurstingDestructionIds([]);
                }
                const afterTrapGame = {
                  ...displayedGame,
                  busy: true,
                  field: {
                    ...displayedGame.field,
                    [ev.side]: {
                      ...displayedGame.field[ev.side],
                      st: displayedGame.field[ev.side].st.map((c, i) =>
                        i === ev.trapIndex ? null : c
                      )
                    }
                  },
                  grave: {
                    ...displayedGame.grave,
                    [ev.side]: trapCard && !(displayedGame.grave?.[ev.side] || []).some(
                      (c) => c?.instance_id === trapCard.instance_id
                    )
                      ? [...(displayedGame.grave?.[ev.side] || []), { ...trapCard, faceDown: false }]
                      : (displayedGame.grave?.[ev.side] || [])
                  }
                };
                dispatch({ type: 'serverSync', game: afterTrapGame });
                displayedGame = afterTrapGame;
                aiTurnBaseGame = afterTrapGame;
                setDestroyedFieldIds([]);
              }
            }
          }
        }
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
      let pendingAiStep = Boolean(result.ai_step_pending);
      let aiStepCount = 0;
      const MAX_AI_STEPS = 80;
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
        let lastArrowShownBattleKey = '';
        for (let stageIndex = 0; stageIndex < aiTurnStages.actionStages.length; stageIndex += 1) {
          const stage = aiTurnStages.actionStages[stageIndex];
          const isLastAiStage = stageIndex === aiTurnStages.actionStages.length - 1;
          const canPrefetchNextAiStep = Boolean(
            isLastAiStage
            && pendingAiStep
            && aiStepCount < MAX_AI_STEPS
            && !result.match?.over
            && !result.match?.pending_decision
            && result.match?.chain?.status === 'closed'
          );
          const prefetchedAiStepPromise = canPrefetchNextAiStep
            ? postDuelAction(matchId, { type: 'ai_step' }).catch((error) => ({ __stepError: error }))
            : null;
          const unionIds = ['m-y-dragon-head', 'm-z-metal-tank'];
          let unionEquipMatch = null;
          let unionDetachMatch = null;
          if (aiStagePreviousGame?.field && stage.game?.field) {
            for (const side of ['me', 'opp']) {
              const nextSt = stage.game.field[side]?.st || [];
              const prevSt = aiStagePreviousGame.field[side]?.st || [];
              const nextMon = stage.game.field[side]?.mon || [];
              for (let i = 0; i < nextSt.length; i += 1) {
                const card = nextSt[i];
                if (
                  card
                  && !card.faceDown
                  && unionIds.includes(card.id)
                  && (card.union_equipped || card.unionEquipped)
                  && !prevSt.some((p) => p?.instance_id === card.instance_id && (p.union_equipped || p.unionEquipped))
                ) {
                  unionEquipMatch = { side, stIndex: i, card };
                  break;
                }
              }
              if (unionEquipMatch) break;
              for (let i = 0; i < prevSt.length; i += 1) {
                const prevCard = prevSt[i];
                if (
                  prevCard
                  && !prevCard.faceDown
                  && unionIds.includes(prevCard.id)
                  && (prevCard.union_equipped || prevCard.unionEquipped)
                  && !nextSt.some((n) => n?.instance_id === prevCard.instance_id)
                  && nextMon.some((m) => m?.instance_id === prevCard.instance_id)
                ) {
                  unionDetachMatch = { side, card: prevCard };
                  break;
                }
              }
              if (unionDetachMatch) break;
            }
          }
          if (unionEquipMatch) {
            const preBuffGame = holdPreDestructionMonsterStats(stage.game, aiStagePreviousGame) || stage.game;
            const eqGame = { ...preBuffGame, busy: true };
            dispatch({ type: 'serverSync', game: eqGame });
            displayedGame = eqGame;
            await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
            await new Promise((resolve) => window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 100));
            const stZone = boardRef.current?.querySelector(
              `[data-zone="${unionEquipMatch.side}-st-${unionEquipMatch.stIndex}"]`
            );
            if (stZone) {
              try {
                await playDuelEffectActivationGlow(stZone, 620);
              } catch (error) {
                console.error('Không thể phát sáng trang bị Rồng Y / Xe Tăng Z của AI:', error);
              }
            }
            const boostedGame = { ...stage.game, busy: true };
            dispatch({ type: 'serverSync', game: boostedGame });
            displayedGame = boostedGame;
            aiStagePreviousGame = boostedGame;
            await new Promise((resolve) => window.setTimeout(resolve, 680));
            continue;
          }
          if (unionDetachMatch) {
            const unionId = unionDetachMatch.card.instance_id;
            const preDropBase = holdPreDestructionMonsterStats(stage.game, aiStagePreviousGame) || stage.game;
            const detSummonGame = {
              ...preDropBase,
              busy: true,
              field: {
                ...preDropBase.field,
                [unionDetachMatch.side]: {
                  ...preDropBase.field[unionDetachMatch.side],
                  mon: (preDropBase.field[unionDetachMatch.side]?.mon || []).map((c) => (
                    c?.instance_id === unionId
                      ? { ...c, _motion: `${c.instance_id}-${Date.now()}-summon` }
                      : c
                  ))
                }
              }
            };
            dispatch({ type: 'serverSync', game: detSummonGame });
            displayedGame = detSummonGame;
            await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100));
            const settledDetach = {
              ...stage.game,
              busy: true,
              field: {
                ...stage.game.field,
                [unionDetachMatch.side]: {
                  ...stage.game.field[unionDetachMatch.side],
                  mon: (stage.game.field[unionDetachMatch.side]?.mon || []).map((c) => (
                    c?.instance_id === unionId ? { ...c, _motion: undefined } : c
                  ))
                }
              }
            };
            dispatch({ type: 'serverSync', game: settledDetach });
            displayedGame = settledDetach;
            aiStagePreviousGame = settledDetach;
            await new Promise((resolve) => window.setTimeout(resolve, 680));
            continue;
          }
          if (
            stage.type !== 'end'
            && stage.game?.phaseIndex != null
            && stage.game.turn === aiStagePreviousGame?.turn
            && stage.game.turnCount === aiStagePreviousGame?.turnCount
            && stage.game.phaseIndex !== aiStagePreviousGame?.phaseIndex
          ) {
            const phaseSyncedGame = {
              ...aiStagePreviousGame,
              busy: true,
              phase: stage.game.phase,
              phaseIndex: stage.game.phaseIndex
            };
            dispatch({ type: 'serverSync', game: phaseSyncedGame });
            displayedGame = phaseSyncedGame;
            aiStagePreviousGame = phaseSyncedGame;
          }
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
          const isAiAttackTrapStage = stage.type === 'trap' && Boolean(stage.attackerInstanceId);
          const isAiAttackResolution = (
            ['attack', 'attack_result'].includes(stage.type)
            && !alreadyRevealedInStage
          ) || isAiAttackReveal;
          if (
            !isBlueFlameBattleSelectResolve
            && (isAiAttackStage || isAiAttackTrapStage)
            && stage.attackerInstanceId
            && (!battleKey || lastArrowShownBattleKey !== battleKey)
          ) {
            if (battleKey) lastArrowShownBattleKey = battleKey;
            await showAttackDeclarationArrow({
              attackerSide: 'opp',
              attackerInstanceId: stage.attackerInstanceId,
              defenderInstanceId: stage.defenderInstanceId,
              sourceGame: stageBeforeTrapFlip,
              durationMs: 680
            });
          }
          if (
            (isAiAttackStage || isAiAttackTrapStage)
            && stage.game.chain?.status !== 'open'
            && !isPendingBattleDecision(stage.game.pendingDecision?.type)
          ) {
            setAiAttackArrow(null);
          }
          const stageRingPreTrigger = stageRingOfDefensePreTriggerResolution(
            stageBeforeTrapFlip,
            stage.game,
            lastHandledRingOfDefenseSeqRef.current
          );
          const stagePreRingGame = stageRingPreTrigger || stage.game;
          const isAttackLikeStage = ['attack', 'attack_reveal', 'attack_result'].includes(stage.type);
          const stageActivatedSourceIds = new Set(
            [
              ...aiStageActivatedSourceIds,
              stage.sourceInstanceId,
              stage.game?.lastDiceRoll?.seq > lastHandledDiceSeqRef.current
                ? stage.game.lastDiceRoll.sourceInstanceId
                : null,
              stage.game?.lastCoinToss?.seq > lastHandledCoinSeqRef.current
                ? stage.game.lastCoinToss.sourceInstanceId
                : null
            ].filter((id) => typeof id === 'string' && id)
          );
          aiStagePreviousGame = await animateTrapFlipsBetweenGames(
            stageBeforeTrapFlip,
            stagePreRingGame,
            {
              activatedSourceIds: stageActivatedSourceIds,
              allowGraveTrapFlip: isAiAttackResolution || isAttackLikeStage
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
            const prevDefenderFaceDown = Boolean(
              revealedDefenderSide && revealedDefenderIndex >= 0
              && stageBeforeTrapFlip?.field?.[revealedDefenderSide]?.mon?.[revealedDefenderIndex]?.faceDown
            );
            const preFlipZone = revealedDefenderSide && revealedDefenderIndex >= 0
              ? boardRef.current?.querySelector(
                `[data-zone="${revealedDefenderSide}-mon-${revealedDefenderIndex}"]`
              )
              : null;
            if (prevDefenderFaceDown && revealedDefender && !revealedDefender.faceDown && preFlipZone) {
              try {
                await playDuelMonsterFlipMotion({
                  card: revealedDefender,
                  sourceZone: preFlipZone,
                  toAttack: false,
                  onFlipped: () => {
                    dispatch({ type: 'serverSync', game: revealedStageGame });
                    displayedGame = revealedStageGame;
                  }
                });
              } catch (error) {
                console.error('Không thể phát hiệu ứng lật quái thú bị tấn công:', error);
                dispatch({ type: 'serverSync', game: revealedStageGame });
                displayedGame = revealedStageGame;
              }
            } else {
              dispatch({ type: 'serverSync', game: revealedStageGame });
              displayedGame = revealedStageGame;
            }
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                window.requestAnimationFrame(resolve);
              });
            });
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
          const isAiCardDestruction = Boolean(
            activatedCard?.card?.id === 's-card-destruction'
            && stage.game.chain?.status === 'closed'
          );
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
            && (!isTrapCard(activatedCard.card) || activatedCard.card.id === 't-robbin-goblin' || activatedCard.card.id === 't-graverobber' || activatedCard.card.id === 't-dragon-capture-jar')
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
            && (!isTrapCard(activatedCard.card) || activatedCard.card.id === 't-robbin-goblin' || activatedCard.card.id === 't-graverobber' || activatedCard.card.id === 't-dragon-capture-jar')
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
            if (activatedCard?.card?.id === 's-shrink') {
              const shrinkStatDropStage = {
                ...aiStagePreviousGame,
                busy: true,
                field: {
                  ...aiStagePreviousGame.field,
                  me: {
                    ...aiStagePreviousGame.field.me,
                    mon: stage.game.field.me.mon.slice()
                  },
                  opp: {
                    ...aiStagePreviousGame.field.opp,
                    mon: stage.game.field.opp.mon.slice()
                  }
                }
              };
              dispatch({ type: 'serverSync', game: shrinkStatDropStage });
              displayedGame = shrinkStatDropStage;
              aiStagePreviousGame = shrinkStatDropStage;
              await new Promise((resolve) => {
                window.setTimeout(resolve, 740);
              });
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
            const placedNibelungCard = meEquipIdx >= 0
              ? equipSpellStage.field.me.st[meEquipIdx]
              : null;
            if (placedNibelungCard?.instance_id) {
              setNibelungGlowingIds((prev) => [...new Set([...prev, placedNibelungCard.instance_id])]);
            }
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
            if (placedNibelungCard?.instance_id) {
              setNibelungGlowingIds((prev) => prev.filter((id) => id !== placedNibelungCard.instance_id));
              setAttackLockChainLayerActive(true);
              await new Promise((resolve) => {
                window.setTimeout(resolve, 820);
              });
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
            && !isPendingBattleDecision(stage.game.pendingDecision?.type)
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
          const aiCoinResult = await playCoinTossAndSequentialDestruction(
            stage.game,
            aiStagePreviousGame
          );
          aiStagePreviousGame = aiCoinResult.displayedGame;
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
                  previousCard?.id === 't-silent-commander'
                  || previousCard?.id === 't-negate-attack'
                )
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
              const hasPreBattleShrink = preBattleStDestroyed.some(({ side, index }) =>
                aiStagePreviousGame?.field?.[side]?.st?.[index]?.id === 's-shrink'
              );
              if (hasPreBattleShrink && stage.attackerInstanceId) {
                const updatedOppAttacker = (stage.game.field?.opp?.mon || []).find(
                  (card) => card?.instance_id === stage.attackerInstanceId
                );
                const displayedOppAttacker = (aiStagePreviousGame.field?.opp?.mon || []).find(
                  (card) => card?.instance_id === stage.attackerInstanceId
                );
                const resolvedShrinkStats = updatedOppAttacker
                  ? { atk: updatedOppAttacker.atk, def: updatedOppAttacker.def }
                  : displayedOppAttacker
                    ? (() => {
                        const baseAtk = Number(displayedOppAttacker.baseAtk ?? displayedOppAttacker.atk ?? 0);
                        const currentAtk = Number(displayedOppAttacker.atk ?? baseAtk);
                        return {
                          atk: Math.max(0, Math.floor(baseAtk / 2) + (currentAtk - baseAtk)),
                          def: displayedOppAttacker.def
                        };
                      })()
                    : null;
                if (resolvedShrinkStats) {
                  const shrinkStatGame = {
                    ...aiStagePreviousGame,
                    busy: true,
                    field: {
                      ...aiStagePreviousGame.field,
                      opp: {
                        ...aiStagePreviousGame.field.opp,
                        mon: aiStagePreviousGame.field.opp.mon.map((card) =>
                          card?.instance_id === stage.attackerInstanceId
                            ? { ...card, atk: resolvedShrinkStats.atk, def: resolvedShrinkStats.def }
                            : card
                        )
                      }
                    }
                  };
                  dispatch({ type: 'serverSync', game: shrinkStatGame });
                  displayedGame = shrinkStatGame;
                  aiStagePreviousGame = shrinkStatGame;
                  await new Promise((resolve) => window.setTimeout(resolve, 740));
                }
              }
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
              const appendPreBattleGrave = (side) => {
                const existing = aiStagePreviousGame.grave?.[side] || [];
                const existingIds = new Set(existing.map((c) => c?.instance_id).filter(Boolean));
                const moved = (stage.game.grave?.[side] || []).filter(
                  (c) => c?.instance_id && preBattleIdSet.has(c.instance_id) && !existingIds.has(c.instance_id)
                );
                return moved.length ? [...existing, ...moved] : existing;
              };
              const preBattleClearedGame = {
                ...aiStagePreviousGame,
                busy: true,
                ...(preBattleSevenTools ? {
                  lp: {
                    ...aiStagePreviousGame.lp,
                    [preBattleSevenTools.side]: stage.game.lp[preBattleSevenTools.side]
                  }
                } : {}),
                grave: {
                  ...aiStagePreviousGame.grave,
                  me: appendPreBattleGrave('me'),
                  opp: appendPreBattleGrave('opp')
                },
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
            && !isPendingBattleDecision(stage.game.pendingDecision?.type)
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
          const diffusionPreStage = stageDiffusionPreTriggerResolution(
            aiStagePreviousGame,
            stage.game,
            lastHandledDiffusionSeqRef.current
          );
          const mobiusPreStage = stageMobiusPreTriggerResolution(
            aiStagePreviousGame,
            diffusionPreStage || stage.game,
            lastHandledMobiusSeqRef.current
          );
          const blackLusterPreStage = stageBlackLusterPreTriggerResolution(
            aiStagePreviousGame,
            mobiusPreStage || diffusionPreStage || stage.game,
            lastHandledBlackLusterSeqRef.current
          );
          const chaosEmperorPreStage = stageChaosEmperorPreTriggerResolution(
            aiStagePreviousGame,
            blackLusterPreStage || mobiusPreStage || diffusionPreStage || stage.game,
            lastHandledChaosEmperorSeqRef.current
          );
          const ringPreStage = stageRingOfDefensePreTriggerResolution(
            aiStagePreviousGame,
            chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || diffusionPreStage || stage.game,
            lastHandledRingOfDefenseSeqRef.current
          );
          const preTriggerStage = ringPreStage || chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || diffusionPreStage;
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
            ...revivedJamCards.map(({ side, prevIndex, instanceId }) => ({
              side,
              kind: 'mon',
              index: prevIndex,
              instanceId
            })),
            ...destroyedCards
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
          const isAiTrickyDiscard = Boolean(
            (stage.game?.field?.opp?.mon || []).some(
              (card) => card?.id === 'm-the-tricky'
                && !(aiStagePreviousGame?.field?.opp?.mon || []).some(
                  (prev) => prev?.instance_id === card.instance_id
                )
            )
          );
          const aiHandDiscardMotion = aiDiscardElements.length
            && aiDiscardElements.length === aiDiscardedCards.length
            ? createDuelHandDiscardMotion(
              aiDiscardElements,
              'opp',
              {
                jumpDuration: isAiTrickyDiscard ? DUEL_TRICKY_DISCARD_JUMP_DURATION_MS : 0,
                flightDuration: DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS,
                direct: true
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
            try {
              await aiHandDiscardMotion();
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ bài của AI vào Mộ:', error);
            }
            dispatch({ type: 'serverSync', game: discardStage });
            displayedGame = discardStage;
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
            await playPendingGraveRevealEvents(
              stage.game,
              displayedGame,
              (g) => {
                dispatch({ type: 'serverSync', game: g });
                displayedGame = g;
              }
            );
            const playerDiscardSources = Array.from(
              wrapRef.current?.querySelectorAll('[data-js="hand-me"] .card') || []
            );
            const opponentDiscardSources = Array.from(
              wrapRef.current?.querySelectorAll(
                '[data-js="hand-opp"] .hand__opponent-list .card'
              ) || []
            );
            const discardAnimations = [
              ...(playerDiscardSources.length ? [createDuelHandDiscardMotion(playerDiscardSources, 'me', { direct: true })()] : []),
              ...(opponentDiscardSources.length ? [createDuelHandDiscardMotion(opponentDiscardSources, 'opp', { direct: true })()] : [])
            ];
            if (discardAnimations.length) {
              try {
                await Promise.all(discardAnimations);
              } catch (error) {
                console.error('Không thể phát hiệu ứng bỏ bài trên tay:', error);
              }
            }
            const handResetBase = isAiMorphingJar ? stage.game : (destructionStage || stage.game);
            const cardDestructionBase = stageCardDestructionResolution(handResetBase);
            dispatch({ type: 'serverSync', game: cardDestructionBase });
            displayedGame = cardDestructionBase;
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
            await playPendingMirrorSpellEvents(
              stage.game,
              displayedGame,
              (g) => {
                dispatch({ type: 'serverSync', game: g });
                displayedGame = g;
              }
            );
            await playPendingGraveRevealEvents(
              stage.game,
              displayedGame,
              (g) => {
                dispatch({ type: 'serverSync', game: g });
                displayedGame = g;
              },
              { filter: 'banish' }
            );
            await playFaceDownMonsterFlips(aiStagePreviousGame, stage.game);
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
              const syncedStageStatHeld = (
                destructionStage && !summonStage
                  ? (holdPreDestructionMonsterStats(syncedStageReady, aiStagePreviousGame) || syncedStageReady)
                  : syncedStageReady
              );
              dispatch({ type: 'serverSync', game: syncedStageStatHeld });
              displayedGame = syncedStageStatHeld;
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
            activeStageDestructionZones = revivedJamCards
              .map(({ side, prevIndex, instanceId }) => ({
                side,
                kind: 'mon',
                index: prevIndex,
                instanceId
              }))
              .concat(refreshedDestructionCards)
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
              const hasDestroyingShrink = activeStageDestructionZones.some((zoneEl) => {
                const match = zoneEl?.dataset?.zone?.match(/^(me|opp)-st-(\d+)$/);
                if (!match) return false;
                const [, s, idx] = match;
                return displayedGame?.field?.[s]?.st?.[Number(idx)]?.id === 's-shrink';
              });
              if (hasDestroyingShrink && displayedGame?.field && stage.game?.field) {
                const shrinkStatChanged = ['me', 'opp'].some((side) =>
                  (displayedGame.field[side]?.mon || []).some((prevCard) => {
                    if (!prevCard?.instance_id || prevCard.faceDown) return false;
                    const nextCard = (stage.game.field[side]?.mon || []).find(
                      (c) => c?.instance_id === prevCard.instance_id
                    );
                    return Boolean(nextCard && (nextCard.atk !== prevCard.atk || nextCard.def !== prevCard.def));
                  })
                );
                if (shrinkStatChanged) {
                  const shrinkPreExplodeGame = {
                    ...displayedGame,
                    busy: true,
                    field: {
                      ...displayedGame.field,
                      me: {
                        ...displayedGame.field.me,
                        mon: (displayedGame.field.me?.mon || []).map((prevCard) => {
                          const nextCard = prevCard?.instance_id
                            ? (stage.game.field.me?.mon || []).find((c) => c?.instance_id === prevCard.instance_id)
                            : null;
                          return nextCard ? { ...prevCard, atk: nextCard.atk, def: nextCard.def } : prevCard;
                        })
                      },
                      opp: {
                        ...displayedGame.field.opp,
                        mon: (displayedGame.field.opp?.mon || []).map((prevCard) => {
                          const nextCard = prevCard?.instance_id
                            ? (stage.game.field.opp?.mon || []).find((c) => c?.instance_id === prevCard.instance_id)
                            : null;
                          return nextCard ? { ...prevCard, atk: nextCard.atk, def: nextCard.def } : prevCard;
                        })
                      }
                    }
                  };
                  dispatch({ type: 'serverSync', game: shrinkPreExplodeGame });
                  displayedGame = shrinkPreExplodeGame;
                  aiStagePreviousGame = shrinkPreExplodeGame;
                  await new Promise((resolve) => window.setTimeout(resolve, 740));
                }
              }
              const shouldSplitCyberJar = Boolean(
                (stage.game?.lastGraveRevealEvents || []).some(
                  (ev) => ev?.seq > (lastHandledGraveRevealSeqRef?.current || 0)
                    && ev.operation !== 'banish'
                    && (ev.card?.id === 'm-cyber-jar' || ev.card?.card_id === 'm-cyber-jar')
                )
              );
              const cyberJarFirstZones = [];
              const trapSourceZones = [];
              const cyberJarEffectZones = [];
              if (shouldSplitCyberJar) {
                activeStageDestructionZones.forEach((zoneEl) => {
                  const zoneKey = zoneEl?.dataset?.zone || zoneEl?.getAttribute?.('data-zone') || '';
                  const match = /^(me|opp)-(mon|st)-(\d+)$/.exec(zoneKey);
                  if (!match) {
                    cyberJarEffectZones.push(zoneEl);
                    return;
                  }
                  const [, s, kind, idx] = match;
                  const zCard = displayedGame?.field?.[s]?.[kind]?.[Number(idx)];
                  if (kind === 'mon' && zCard?.id === 'm-cyber-jar') {
                    cyberJarFirstZones.push(zoneEl);
                  } else if (kind === 'st') {
                    trapSourceZones.push(zoneEl);
                  } else {
                    cyberJarEffectZones.push(zoneEl);
                  }
                });
              }
              await new Promise((resolve) => {
                window.requestAnimationFrame(resolve);
              });
              try {
                if (shouldSplitCyberJar && cyberJarFirstZones.length && cyberJarEffectZones.length) {
                  await playDuelDestructionMotion({
                    destroyedZones: cyberJarFirstZones,
                    board: boardRef.current,
                    onTargetStart: markBurstingTarget
                  });
                  hideDestroyedZones(cyberJarFirstZones);
                  if (trapSourceZones.length) {
                    await playDuelDestructionMotion({
                      destroyedZones: trapSourceZones,
                      board: boardRef.current,
                      onTargetStart: markBurstingTarget
                    });
                    hideDestroyedZones(trapSourceZones);
                  }
                  await playPendingGraveRevealEvents(
                    stage.game,
                    displayedGame,
                    (g) => {
                      dispatch({ type: 'serverSync', game: g });
                      displayedGame = g;
                    },
                    { filter: 'grave' }
                  );
                  await playDuelDestructionMotion({
                    destroyedZones: cyberJarEffectZones,
                    board: boardRef.current,
                    onTargetStart: markBurstingTarget
                  });
                } else {
                  await playDuelDestructionMotion({
                    destroyedZones: activeStageDestructionZones,
                    board: boardRef.current,
                    onTargetStart: markBurstingTarget
                  });
                }
              } catch (error) {
                console.error('Không thể phát hiệu ứng phá hủy bài của AI:', error);
              } finally {
                hideDestroyedZones(activeStageDestructionZones);
              }
            }
            await playPendingGraveRevealEvents(
              stage.game,
              displayedGame,
              (g) => {
                dispatch({ type: 'serverSync', game: g });
                displayedGame = g;
              },
              { filter: 'grave' }
            );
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
              const rawSyncedStageGame = preserveOppDrawnHand(
                visibleStageGame?.busy
                  ? visibleStageGame
                  : { ...visibleStageGame, busy: true },
                drawnStageOppHand
              );
              const syncedStageGame = (!stageCyberJarPlan && !isAiCardDestruction && rawSyncedStageGame)
                ? holdMilledCardsForStaging(aiStagePreviousGame, rawSyncedStageGame).stagedGame
                : rawSyncedStageGame;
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
          await playPendingGraveRevealEvents(
            stage.game,
            displayedGame,
            (g) => {
              dispatch({ type: 'serverSync', game: g });
              displayedGame = g;
            },
            { filter: 'grave' }
          );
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
              const strippedField = {
                ...settledStageGame.field,
                me: {
                  ...settledStageGame.field.me,
                  mon: (settledStageGame.field.me?.mon || []).map((card) => (
                    card?._motion?.endsWith('-summon') || card?._motion?.endsWith('-clone')
                      ? { ...card, _motion: undefined }
                      : card
                  ))
                },
                opp: {
                  ...settledStageGame.field.opp,
                  mon: (settledStageGame.field.opp?.mon || []).map((card) => (
                    card?._motion?.endsWith('-summon') || card?._motion?.endsWith('-clone')
                      ? { ...card, _motion: undefined }
                      : card
                  ))
                }
              };
              const afterSliferStageGame = { ...settledStageGame, field: strippedField, busy: true };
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
          if (diffusionPreStage) {
            settledStageGame = await playPendingDiffusionEvents(
              settledStageGame,
              displayedGame
            );
            if (!settledStageGame?.exodiaWinner) {
              const afterDiffusionStageGame = { ...settledStageGame, busy: true };
              dispatch({ type: 'serverSync', game: afterDiffusionStageGame });
              displayedGame = afterDiffusionStageGame;
              setBurstingDestructionIds([]);
              setDestroyedFieldIds([]);
            }
          }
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
          await playPendingRobbinGoblinEvents(stage.game, displayedGame);
          if (stage.type !== 'abandon' && stage.type !== 'phase') {
            await waitForActiveDuelAnimations(1200);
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
          const waitingForPlayerInput = isLastAiStage
            ? Boolean(
              result.match?.over
              || result.match?.pending_decision
              || (
                result.match?.chain?.status === 'open'
                && result.match?.chain?.priority_player === 'player'
              )
            )
            : Boolean(
              stage.game?.over
              || stage.game?.pendingDecision
              || (
                stage.game?.chain?.status === 'open'
                && stage.game?.chain?.priority_player === 'player'
              )
            );
          if (prefetchedAiStepPromise && !waitingForPlayerInput) {
            const nextStep = await prefetchedAiStepPromise;
            if (nextStep?.__stepError) {
              throw nextStep.__stepError;
            }
            if (nextStep?.match) {
              aiStepCount += 1;
              result = nextStep;
              latestServerMatch = nextStep.match;
              if (nextStep.match.version) {
                lastSyncedVersionRef.current = Math.max(
                  lastSyncedVersionRef.current,
                  Number(nextStep.match.version)
                );
              }
              pendingAiStep = Boolean(nextStep.ai_step_pending);
              const nextStepStages = createAiTurnStages(
                aiStagePreviousGame,
                nextStep.match,
                nextStep.ai_stages || []
              );
              if (nextStepStages?.actionStages?.length) {
                aiTurnStages.actionStages.push(...nextStepStages.actionStages);
              }
            } else {
              pendingAiStep = false;
            }
          }
          const hasMoreStages = stageIndex < aiTurnStages.actionStages.length - 1;
          if (hasMoreStages && !waitingForPlayerInput) {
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
      // Fallback: if AI turn is still pending in step mode even when no stages were returned
      // (e.g. after passing a chain or declining an optional prompt), keep stepping until done.
      if (
        !hasHandledAiActionStages
        && pendingAiStep
        && aiStepCount < MAX_AI_STEPS
        && !result.match?.over
        && !result.match?.pending_decision
        && result.match?.chain?.status === 'closed'
      ) {
        let pumpPrev = displayedGame;
        while (
          pendingAiStep
          && aiStepCount < MAX_AI_STEPS
          && !result.match?.over
          && !result.match?.pending_decision
          && result.match?.chain?.status === 'closed'
        ) {
          const nextStep = await postDuelAction(matchId, { type: 'ai_step' });
          if (!nextStep?.match) {
            pendingAiStep = false;
            break;
          }
          aiStepCount += 1;
          result = nextStep;
          latestServerMatch = nextStep.match;
          if (nextStep.match.version) {
            lastSyncedVersionRef.current = Math.max(
              lastSyncedVersionRef.current,
              Number(nextStep.match.version)
            );
          }
          pendingAiStep = Boolean(nextStep.ai_step_pending);
          const nextStages = createAiTurnStages(
            pumpPrev,
            nextStep.match,
            nextStep.ai_stages || []
          );
          if (nextStages?.actionStages?.length) {
            pumpPrev = await runActionStages(
              nextStages.actionStages,
              pumpPrev,
              {
                allowGraveTrapFlipForAllStages: true,
                runDicePerStage: true
              }
            );
            displayedGame = pumpPrev;
          } else {
            pumpPrev = mapDuelMatch(nextStep.match, pumpPrev);
          }
        }
        aiStagePreviousGame = pumpPrev;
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
          updatedGame?.lastDiceRoll?.seq > lastHandledDiceSeqRef.current
            ? updatedGame.lastDiceRoll.sourceInstanceId
            : null,
          updatedGame?.lastCoinToss?.seq > lastHandledCoinSeqRef.current
            ? updatedGame.lastCoinToss.sourceInstanceId
            : null,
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
      const deferredBondSetEntries = detectDeferredBondSetCards(game, updatedGame);
      const holdBondSets = (candidateGame) => (
        deferredBondSetEntries.length
          ? holdDeferredBondSetCards(candidateGame, deferredBondSetEntries)
          : candidateGame
      );
      const oppHasNewCloneToken = (updatedGame?.field?.opp?.mon || []).some(
        (card) => (
          card?.instance_id
          && (card.id === 'token-clone' || card.is_token)
          && !(game?.field?.opp?.mon || []).some(
            (prev) => prev?.instance_id === card.instance_id
          )
        )
      );
      const oppActivatedChainIds = new Set([
        ...(updatedGame?.lastResolvedChain?.links || []).map((l) => l?.source_instance_id),
        ...(updatedGame?.chain?.links || []).map((l) => l?.source_instance_id)
      ].filter(Boolean));
      const deferredOppCloningIds = (displayedGame?.field?.opp?.st || [])
        .filter((prevCard) => {
          if (!prevCard?.instance_id || !prevCard.faceDown) return false;
          const faceUpOnField = (updatedGame?.field?.opp?.st || []).find(
            (c) => c?.instance_id === prevCard.instance_id && !c.faceDown
          );
          if (faceUpOnField?.id === 't-cloning') return true;
          const inGrave = (updatedGame?.grave?.opp || []).find(
            (c) => c?.instance_id === prevCard.instance_id
          );
          if (inGrave?.id !== 't-cloning') return false;
          // Chỉ coi là đã kích hoạt nếu thực sự có trong Chain hoặc đã tạo bản sao Clone Token (không phải bị phá hủy khi đang úp)
          return oppHasNewCloneToken || oppActivatedChainIds.has(prevCard.instance_id);
        })
        .map((c) => c.instance_id);
      const deferredOppCloneTokenIds = deferredOppCloningIds.length
        ? (updatedGame?.field?.opp?.mon || [])
          .filter((card) => (
            card?.instance_id
            && (card.id === 'token-clone' || card.is_token)
            && !(game?.field?.opp?.mon || []).some(
              (prev) => prev?.instance_id === card.instance_id
            )
          ))
          .map((card) => card.instance_id)
        : [];
      const holdOppCloneTokensOnly = (candidateGame) => {
        if (!deferredOppCloneTokenIds.length || !candidateGame?.field?.opp) {
          return candidateGame;
        }
        const cloneTokenIdSet = new Set(deferredOppCloneTokenIds);
        return {
          ...candidateGame,
          field: {
            ...candidateGame.field,
            opp: {
              ...candidateGame.field.opp,
              mon: (candidateGame.field.opp.mon || []).map((card) => (
                card?.instance_id && cloneTokenIdSet.has(card.instance_id) ? null : card
              ))
            }
          }
        };
      };
      const holdDeferredOppCloning = (candidateGame) => {
        if (!deferredOppCloningIds.length || !candidateGame?.field?.opp) {
          return candidateGame;
        }
        const prevOppSt = game?.field?.opp?.st || [];
        const cloningIdSet = new Set(deferredOppCloningIds);
        const withHiddenTokens = holdOppCloneTokensOnly(candidateGame);
        return {
          ...withHiddenTokens,
          field: {
            ...withHiddenTokens.field,
            opp: {
              ...withHiddenTokens.field.opp,
              st: (withHiddenTokens.field.opp.st || []).map((card, idx) => {
                const prevCard = prevOppSt[idx];
                if (
                  prevCard?.instance_id
                  && prevCard.faceDown
                  && cloningIdSet.has(prevCard.instance_id)
                ) {
                  return prevCard;
                }
                return card;
              })
            }
          },
          grave: withHiddenTokens.grave
            ? {
                ...withHiddenTokens.grave,
                opp: (withHiddenTokens.grave.opp || []).filter(
                  (card) => !(card?.instance_id && cloningIdSet.has(card.instance_id))
                )
              }
            : withHiddenTokens.grave
        };
      };
      displayedGame = await animateTrapFlipsBetweenGames(
        displayedGame,
        preFlipRingStage || updatedGame,
        {
          activatedSourceIds,
          excludedSourceIds: deferredOppCloningIds,
          allowGraveTrapFlip: (
            ['attack', 'pass_chain', 'resolve_battle'].includes(action.type)
            || Boolean(preTrapSummonStage)
          )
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
      let coinDestroyedZones = [];
      const unseenCoin = (
        updatedGame?.lastCoinToss?.seq
        && updatedGame.lastCoinToss.seq > lastHandledCoinSeqRef.current
      )
        ? updatedGame.lastCoinToss
        : null;
      const deferCoinUntilAfterReborn = Boolean(
        unseenCoin?.sourceInstanceId
        && (updatedGame?.lastRebornEvents || []).some(
          (ev) => ev?.seq > lastHandledRebornSeqRef.current && ev?.targetInstanceId === unseenCoin.sourceInstanceId
        )
      );
      const preCoinLp = deferCoinUntilAfterReborn ? displayedGame?.lp : null;
      if (!higherChainLinkMayDestroy && !deferCoinUntilAfterReborn) {
        displayedGame = await playDiceRollAndStatCount(updatedGame, displayedGame);
        if (unseenCoin?.sourceInstanceId) {
          const coinSide = unseenCoin.player === 'opp' ? 'opp' : 'me';
          const alreadyFaceUpOnField = (displayedGame?.field?.[coinSide]?.mon || []).some(
            (card) => card?.instance_id === unseenCoin.sourceInstanceId && !card.faceDown
          );
          if (!alreadyFaceUpOnField) {
            const summonedCard = [
              ...(updatedGame?.field?.[coinSide]?.mon || []),
              ...(updatedGame?.grave?.[coinSide] || []),
              ...(updatedGame?.banished?.[coinSide] || [])
            ].find((card) => card?.instance_id === unseenCoin.sourceInstanceId);
            if (summonedCard) {
              const nextMon = (displayedGame?.field?.[coinSide]?.mon || []).slice();
              const existingIdx = nextMon.findIndex(
                (card) => card?.instance_id === unseenCoin.sourceInstanceId
              );
              const preferredIdx = existingIdx >= 0
                ? existingIdx
                : (coinSide === 'me' && Number.isInteger(action.zone_index) && !nextMon[action.zone_index])
                  ? action.zone_index
                  : nextMon.findIndex((card) => !card);
              if (preferredIdx >= 0) {
                const summonMotionKey = (
                  typeof summonedCard._motion === 'string' && summonedCard._motion.endsWith('-summon')
                )
                  ? summonedCard._motion
                  : `${summonedCard.instance_id}-timewizard-${Date.now()}-summon`;
                nextMon[preferredIdx] = {
                  ...summonedCard,
                  faceDown: false,
                  position: summonedCard.position || action.position || 'attack',
                  _motion: summonMotionKey
                };
                const preCoinStage = {
                  ...displayedGame,
                  busy: true,
                  hand: {
                    ...displayedGame.hand,
                    [coinSide]: (displayedGame.hand?.[coinSide] || []).filter(
                      (card) => card?.instance_id !== unseenCoin.sourceInstanceId
                    )
                  },
                  field: {
                    ...displayedGame.field,
                    [coinSide]: {
                      ...displayedGame.field[coinSide],
                      mon: nextMon
                    }
                  }
                };
                dispatch({ type: 'serverSync', game: preCoinStage });
                displayedGame = preCoinStage;
                await new Promise((resolve) => {
                  window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
                });
              }
            }
          }
        }
        const coinResult = await playCoinTossAndSequentialDestruction(updatedGame, displayedGame);
        displayedGame = coinResult.displayedGame;
        coinDestroyedZones = coinResult.destroyedZones;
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
      const diffusionPreStage = stageDiffusionPreTriggerResolution(
        displayedGame,
        updatedGame,
        lastHandledDiffusionSeqRef.current
      );
      const mobiusPreStage = stageMobiusPreTriggerResolution(
        displayedGame,
        diffusionPreStage || updatedGame,
        lastHandledMobiusSeqRef.current
      );
      const blackLusterPreStage = stageBlackLusterPreTriggerResolution(
        displayedGame,
        mobiusPreStage || diffusionPreStage || updatedGame,
        lastHandledBlackLusterSeqRef.current
      );
      const chaosEmperorPreStage = stageChaosEmperorPreTriggerResolution(
        displayedGame,
        blackLusterPreStage || mobiusPreStage || diffusionPreStage || updatedGame,
        lastHandledChaosEmperorSeqRef.current
      );
      const ringPreStage = stageRingOfDefensePreTriggerResolution(
        displayedGame,
        chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || diffusionPreStage || updatedGame,
        lastHandledRingOfDefenseSeqRef.current
      );
      const preTriggerStage = ringPreStage || chaosEmperorPreStage || blackLusterPreStage || mobiusPreStage || diffusionPreStage;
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
            const isDeckReturningEquip = kind === 'st'
              && isDeckReturningEquipCard(previousCard, side, destructionBaseline, effectiveUpdatedGame);
            const reachedGraveOrBanished = graveOrBanishedById.has(previousCard.instance_id);
            const isRemovedToken = kind === 'mon' && isTokenCard(previousCard);
            if (
              remainsOnField
              || (!reachedGraveOrBanished && !isElmaReturning && !isDeckReturningEquip && !isRemovedToken)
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
        const hasDestroyingShrink = !shrinkStatAppliedPreBattle && remainingZones.some((zoneEl) => {
          const match = (zoneEl?.dataset?.zone || zoneEl?.getAttribute?.('data-zone') || '')
            .match(/^(me|opp)-st-(\d+)$/);
          if (!match) return false;
          const [, s, idx] = match;
          return displayedGame?.field?.[s]?.st?.[Number(idx)]?.id === 's-shrink';
        });
        if (hasDestroyingShrink && displayedGame?.field && effectiveUpdatedGame?.field) {
          const shrinkStatChanged = ['me', 'opp'].some((side) =>
            (displayedGame.field[side]?.mon || []).some((prevCard) => {
              if (!prevCard?.instance_id || prevCard.faceDown) return false;
              const nextCard = (effectiveUpdatedGame.field[side]?.mon || []).find(
                (c) => c?.instance_id === prevCard.instance_id
              );
              return Boolean(nextCard && (nextCard.atk !== prevCard.atk || nextCard.def !== prevCard.def));
            })
          );
          if (shrinkStatChanged) {
            const shrinkPreExplodeGame = maskExodiaOutcomeForVideo(
              {
                ...displayedGame,
                busy: true,
                field: {
                  ...displayedGame.field,
                  me: {
                    ...displayedGame.field.me,
                    mon: (displayedGame.field.me?.mon || []).map((prevCard) => {
                      const nextCard = prevCard?.instance_id
                        ? (effectiveUpdatedGame.field.me?.mon || []).find((c) => c?.instance_id === prevCard.instance_id)
                        : null;
                      return nextCard ? { ...prevCard, atk: nextCard.atk, def: nextCard.def } : prevCard;
                    })
                  },
                  opp: {
                    ...displayedGame.field.opp,
                    mon: (displayedGame.field.opp?.mon || []).map((prevCard) => {
                      const nextCard = prevCard?.instance_id
                        ? (effectiveUpdatedGame.field.opp?.mon || []).find((c) => c?.instance_id === prevCard.instance_id)
                        : null;
                      return nextCard ? { ...prevCard, atk: nextCard.atk, def: nextCard.def } : prevCard;
                    })
                  }
                }
              },
              game
            );
            dispatch({ type: 'serverSync', game: shrinkPreExplodeGame });
            displayedGame = shrinkPreExplodeGame;
            shrinkStatAppliedPreBattle = true;
            await new Promise((resolve) => window.setTimeout(resolve, 740));
          }
        }
        const shouldSplitCyberJar = Boolean(
          triggerFirstDestroyedZones.length > 0
          && effectDestroyedZones.length > 0
          && (updatedGame?.lastGraveRevealEvents || []).some(
            (ev) => ev?.seq > (lastHandledGraveRevealSeqRef?.current || 0)
              && ev.operation !== 'banish'
              && (ev.card?.id === 'm-cyber-jar' || ev.card?.card_id === 'm-cyber-jar')
          )
        );
        const remainingTriggerZones = preBattleDestroyedZones.length
          ? triggerFirstDestroyedZones.filter((zone) => !preBattleDestroyedZones.includes(zone))
          : triggerFirstDestroyedZones;
        const remainingTrapZones = preBattleDestroyedZones.length
          ? sourceSpellTrapDestroyedZones.filter((zone) => !preBattleDestroyedZones.includes(zone))
          : sourceSpellTrapDestroyedZones;
        const remainingEffectZones = preBattleDestroyedZones.length
          ? effectDestroyedZones.filter((zone) => !preBattleDestroyedZones.includes(zone))
          : effectDestroyedZones;
        await new Promise((resolve) => {
          window.requestAnimationFrame(resolve);
        });
        try {
          if (shouldSplitCyberJar && remainingTriggerZones.length && remainingEffectZones.length) {
            await playDuelDestructionMotion({
              destroyedZones: remainingTriggerZones,
              board: boardRef.current,
              onTargetStart: markBurstingTarget
            });
            hideDestroyedZones(remainingTriggerZones);
            if (remainingTrapZones.length) {
              await playDuelDestructionMotion({
                destroyedZones: remainingTrapZones,
                board: boardRef.current,
                onTargetStart: markBurstingTarget
              });
              hideDestroyedZones(remainingTrapZones);
            }
            await playPendingGraveRevealEvents(
              updatedGame,
              displayedGame,
              (g) => {
                dispatch({ type: 'serverSync', game: g });
                displayedGame = g;
              },
              { filter: 'grave' }
            );
            await playDuelDestructionMotion({
              destroyedZones: remainingEffectZones,
              board: boardRef.current,
              onTargetStart: markBurstingTarget
            });
          } else {
            await playDuelDestructionMotion({
              destroyedZones: remainingZones,
              board: boardRef.current,
              onTargetStart: markBurstingTarget
            });
          }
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
      let preBattleDestroyedZones = coinDestroyedZones.slice();
      if (deferCoinUntilAfterReborn && unseenCoin) {
        const coinActivatorSide = unseenCoin.player === 'opp' ? 'opp' : 'me';
        const coinAffectedSide = unseenCoin.heads
          ? (coinActivatorSide === 'me' ? 'opp' : 'me')
          : coinActivatorSide;
        const deferredCoinZones = (destructionBaseline.field?.[coinAffectedSide]?.mon || [])
          .map((card, index) => (
            card?.instance_id
              ? boardRef.current?.querySelector(`[data-zone="${coinAffectedSide}-mon-${index}"]`)
              : null
          ))
          .filter(Boolean);
        preBattleDestroyedZones.push(...deferredCoinZones);
      }
      let battleShieldPlayedPreBattle = false;
      let shrinkStatAppliedPreBattle = false;
      const handledAiAttackResult = Boolean(
        aiTurnStages?.actionStages?.some((stage) => stage.type === 'attack_result')
      );
      const resolvedChainBattle = Boolean(
        !handledAiAttackResult
        && action.type !== 'maiden_attack_effect'
        && action.type !== 'blue_flame_swordsman_attack_accept'
        && game?.pendingBattle?.attackerInstanceId
        && updatedGame.chain?.status === 'closed'
        && !updatedGame.pendingBattle?.awaitingResolution
        && updatedGame.pendingDecision?.type !== 'select_blue_eyes_summon'
        && updatedGame.pendingDecision?.type !== 'maiden_attack'
        && updatedGame.pendingDecision?.type !== 'blue_flame_swordsman_attack'
        && updatedGame.pendingDecision?.type !== 'blue_flame_swordsman_select'
      );
      const isBlueFlameBattleTransfer = isBlueFlameBattleSelectResolve;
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
          't-solemn-judgment',
          't-heavy-storm-duster',
          's-shrink'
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
              const reduceMotion = window.matchMedia
                && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
              if (!reduceMotion) {
                await new Promise((resolve) => {
                  window.setTimeout(resolve, 280);
                });
              }
            }
            const shrinkTargets = stDestructionTargets.filter(({ side, index }) =>
              displayedGame?.field?.[side]?.st?.[index]?.id === 's-shrink'
            );
            if (shrinkTargets.length) {
              for (const { side, index } of shrinkTargets) {
                const shrinkCard = displayedGame?.field?.[side]?.st?.[index];
                if (shrinkCard?.instance_id && animatedTrapFlipIds.has(shrinkCard.instance_id)) {
                  continue;
                }
                const shrinkZone = boardRef.current?.querySelector(`[data-zone="${side}-st-${index}"]`);
                if (shrinkZone) {
                  try {
                    await playDuelEffectActivationGlow(shrinkZone, 620);
                  } catch (error) {
                    console.error('Không thể phát sáng kích hoạt Kính Hiển Vi:', error);
                  }
                }
              }
              const atkId = action.type === 'attack'
                ? action.attacker_instance_id
                : game?.pendingBattle?.attackerInstanceId;
              const updatedAtkCard = atkId
                ? [...(updatedGame.field?.me?.mon || []), ...(updatedGame.field?.opp?.mon || [])]
                    .find((card) => card?.instance_id === atkId)
                : null;
              const displayedAtkCard = atkId
                ? [...(displayedGame.field?.me?.mon || []), ...(displayedGame.field?.opp?.mon || [])]
                    .find((card) => card?.instance_id === atkId)
                : null;
              const resolvedAtkShrinkStats = updatedAtkCard
                ? { atk: updatedAtkCard.atk, def: updatedAtkCard.def }
                : displayedAtkCard
                  ? (() => {
                      const baseAtk = Number(displayedAtkCard.baseAtk ?? displayedAtkCard.atk ?? 0);
                      const currentAtk = Number(displayedAtkCard.atk ?? baseAtk);
                      return {
                        atk: Math.max(0, Math.floor(baseAtk / 2) + (currentAtk - baseAtk)),
                        def: displayedAtkCard.def
                      };
                    })()
                  : null;
              const hasAnyShrinkStatDiff = !resolvedAtkShrinkStats && ['me', 'opp'].some((side) =>
                (displayedGame.field?.[side]?.mon || []).some((prevCard) => {
                  if (!prevCard?.instance_id || prevCard.faceDown) return false;
                  const nextCard = (updatedGame.field?.[side]?.mon || []).find(
                    (c) => c?.instance_id === prevCard.instance_id
                  );
                  return Boolean(nextCard && (nextCard.atk !== prevCard.atk || nextCard.def !== prevCard.def));
                })
              );
              if (resolvedAtkShrinkStats || hasAnyShrinkStatDiff) {
                const shrinkStatGame = maskExodiaOutcomeForVideo(
                  {
                    ...displayedGame,
                    busy: true,
                    field: {
                      ...displayedGame.field,
                      me: {
                        ...displayedGame.field.me,
                        mon: displayedGame.field.me.mon.map((card) => {
                          if (resolvedAtkShrinkStats) {
                            return card?.instance_id === atkId
                              ? { ...card, atk: resolvedAtkShrinkStats.atk, def: resolvedAtkShrinkStats.def }
                              : card;
                          }
                          const nextCard = card?.instance_id
                            ? (updatedGame.field.me?.mon || []).find((c) => c?.instance_id === card.instance_id)
                            : null;
                          return nextCard ? { ...card, atk: nextCard.atk, def: nextCard.def } : card;
                        })
                      },
                      opp: {
                        ...displayedGame.field.opp,
                        mon: displayedGame.field.opp.mon.map((card) => {
                          if (resolvedAtkShrinkStats) {
                            return card?.instance_id === atkId
                              ? { ...card, atk: resolvedAtkShrinkStats.atk, def: resolvedAtkShrinkStats.def }
                              : card;
                          }
                          const nextCard = card?.instance_id
                            ? (updatedGame.field.opp?.mon || []).find((c) => c?.instance_id === card.instance_id)
                            : null;
                          return nextCard ? { ...card, atk: nextCard.atk, def: nextCard.def } : card;
                        })
                      }
                    }
                  },
                  game
                );
                dispatch({ type: 'serverSync', game: shrinkStatGame });
                displayedGame = shrinkStatGame;
                shrinkStatAppliedPreBattle = true;
                await new Promise((resolve) => window.setTimeout(resolve, 740));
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
            const appendStDestroyedGrave = (side) => {
              const existing = displayedGame.grave?.[side] || [];
              const existingIds = new Set(existing.map((c) => c?.instance_id).filter(Boolean));
              const moved = (updatedGame.grave?.[side] || []).filter(
                (c) => c?.instance_id && stDestroyedIdSet.has(c.instance_id) && !existingIds.has(c.instance_id)
              );
              return moved.length ? [...existing, ...moved] : existing;
            };
            const afterTrapDestroyGame = maskExodiaOutcomeForVideo(
              {
                ...displayedGame,
                busy: true,
                grave: {
                  ...displayedGame.grave,
                  me: appendStDestroyedGrave('me'),
                  opp: appendStDestroyedGrave('opp')
                },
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
              const appendResolvedStGrave = (side) => {
                const existing = resolvedDisplayStage.grave?.[side] || [];
                const existingIds = new Set(existing.map((c) => c?.instance_id).filter(Boolean));
                const moved = (updatedGame.grave?.[side] || []).filter(
                  (c) => c?.instance_id && stDestroyedIdSet.has(c.instance_id) && !existingIds.has(c.instance_id)
                );
                return moved.length ? [...existing, ...moved] : existing;
              };
              resolvedDisplayStage = {
                ...resolvedDisplayStage,
                grave: {
                  ...resolvedDisplayStage.grave,
                  me: appendResolvedStGrave('me'),
                  opp: appendResolvedStGrave('opp')
                },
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
          if (action.type === 'attack') {
            await playFaceDownMonsterFlips(game, updatedGame, { toAttack: false });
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
      if (action.type === 'flip_summon') {
        const flippedMons = await playFaceDownMonsterFlips(game, updatedGame, {
          toAttack: true
        });
        for (const item of flippedMons) {
          if (item.card && FLIP_ACTIVATION_MONSTER_IDS.has(item.card.id) && item.zoneEl) {
            try {
              await playDuelEffectActivationGlow(item.zoneEl, 520);
            } catch (error) {
              console.error('Không thể phát sáng kích hoạt quái thú lật:', error);
            }
          }
        }
      }
      await playPendingMirrorSpellEvents(
        updatedGame,
        displayedGame,
        (g) => {
          dispatch({ type: 'serverSync', game: g });
          displayedGame = g;
        }
      );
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
        await playPendingGraveRevealEvents(
          updatedGame,
          displayedGame,
          (g) => {
            dispatch({ type: 'serverSync', game: g });
            displayedGame = g;
          }
        );
        const playerDiscardSources = Array.from(
          wrapRef.current?.querySelectorAll('[data-js="hand-me"] .card') || []
        );
        const opponentDiscardSources = Array.from(
          wrapRef.current?.querySelectorAll(
            '[data-js="hand-opp"] .hand__opponent-list .card'
          ) || []
        );
        const discardAnimations = [
          ...(playerDiscardSources.length ? [createDuelHandDiscardMotion(playerDiscardSources, 'me', { direct: true })()] : []),
          ...(opponentDiscardSources.length ? [createDuelHandDiscardMotion(opponentDiscardSources, 'opp', { direct: true })()] : [])
        ];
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
        await playPendingGraveRevealEvents(
          updatedGame,
          displayedGame,
          (g) => {
            dispatch({ type: 'serverSync', game: g });
            displayedGame = g;
          },
          { filter: 'banish' }
        );
        const playerMillBaseline = aiTurnStages?.actionStages?.length
          ? aiStagePreviousGame
          : game;
        const holdPlayerMills = (candidate) => (
          !cyberJarPlan && !handResetResolved && candidate
            ? holdMilledCardsForStaging(playerMillBaseline, candidate).stagedGame
            : candidate
        );
        const baseNextVisible = holdBondSets(
          holdDeferredOppCloning(
            holdPlayerMills(resolvedDisplayStage || effectiveUpdatedGame)
          )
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
        const skipPreDestructionStatHold = (
          shrinkStatAppliedPreBattle
          || activatedHandCard?.id === 's-shrink'
          || (action.type === 'activate_effect' && game?.field?.me?.st?.some(
            (card) => card?.instance_id === action.source_instance_id && card?.id === 's-shrink'
          ))
        );
        const preDestructionDisplayNextVisible = (resolvedDisplayStage && !skipPreDestructionStatHold)
          ? (holdPreDestructionMonsterStats(nextVisibleGame, destructionBaseline) || nextVisibleGame)
          : nextVisibleGame;
        const landedReturnGame = await animateFieldToHandReturns(
          displayedGame,
          preDestructionDisplayNextVisible
        );
        if (landedReturnGame) {
          displayedGame = landedReturnGame;
        }
        if (destructionZones.length && !resolvedDisplayStage)
          await playPendingDestruction();
        if (!resolvedDisplayStage) {
          await playPendingGraveRevealEvents(
            updatedGame,
            displayedGame,
            (g) => {
              dispatch({ type: 'serverSync', game: g });
              displayedGame = g;
            },
            { filter: 'grave' }
          );
        }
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
        const holdUnseenRebornForFx = (candidateGame) => {
          const baseHeld = (!hasUnseenPlayerReborn || sliferPreStage || cyberJarPlan)
            ? candidateGame
            : holdUnseenRebornEntities(
              candidateGame,
              unseenRebornEventsForPlayer,
              destructionBaseline
            );
          if (!deferCoinUntilAfterReborn || !baseHeld || !unseenCoin) return baseHeld;
          const coinActivatorSide = unseenCoin.player === 'opp' ? 'opp' : 'me';
          const coinAffectedSide = unseenCoin.heads
            ? (coinActivatorSide === 'me' ? 'opp' : 'me')
            : coinActivatorSide;
          return {
            ...baseHeld,
            ...(preCoinLp ? { lp: preCoinLp } : {}),
            field: {
              ...baseHeld.field,
              [coinAffectedSide]: {
                ...baseHeld.field[coinAffectedSide],
                mon: destructionBaseline.field[coinAffectedSide].mon
              }
            }
          };
        };
        const waitForGracefulDraw = Boolean(
          ['discard', 'nibelung_draw_discard'].includes(nextVisibleGame?.pendingDecision?.type)
          && updatedGame.hand.me.length > destructionBaseline.hand.me.length
        );
        const gracefulDrawnCount = waitForGracefulDraw
          ? Math.max(0, updatedGame.hand.me.length - destructionBaseline.hand.me.length)
          : 0;
        const summonPendingTargetGame = resolvedDisplayStage && summonStage
          ? effectiveUpdatedGame
          : nextVisibleGame;
        const isCaiusSummonPending = Boolean(
          (
            (
              summonPendingTargetGame?.pendingDecision?.type === 'select_field_cards'
              && ['m-caius-the-shadow-monarch', 'm-blue-eyes-solid-dragon', 'm-ryko-lightsworn-hunter', 'm-clone-dragon'].includes(
                summonPendingTargetGame.pendingDecision.effect_card_id
              )
            )
            || ['kings_knight_prompt', 'berfomet_prompt', 'burning_dragon_discard'].includes(
              summonPendingTargetGame?.pendingDecision?.type
            )
          )
          && hasNewlySummonedMonster(destructionBaseline, summonPendingTargetGame)
        );
        const shouldWaitSummonBeforeNightAssailant = Boolean(
          (
            (!resolvedDisplayStage && !waitedOrichalcosSummon)
            || isCaiusSummonPending
          )
          && !hasUnseenPlayerReborn
          && (
            (
              summonPendingTargetGame?.pendingDecision?.type === 'select_field_cards'
              && ['m-night-assailant', 'm-crass-clown', 'm-caius-the-shadow-monarch', 'm-blue-eyes-solid-dragon', 'm-ryko-lightsworn-hunter', 'm-clone-dragon'].includes(
                summonPendingTargetGame.pendingDecision.effect_card_id
              )
            )
            || ['kings_knight_prompt', 'berfomet_prompt', 'burning_dragon_discard'].includes(
              summonPendingTargetGame?.pendingDecision?.type
            )
          )
          && (
            hasNewlySummonedMonster(destructionBaseline, summonPendingTargetGame)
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
            || (updatedGame?.lastDangerousMachineEvents || []).some((e) => e?.seq > (lastHandledDangerousMachineSeqRef?.current || 0))
            || (updatedGame?.lastStandbyLpEvents || []).some((e) => e?.seq > (lastHandledStandbyLpSeqRef?.current || 0))
            || (updatedGame?.lastRykoAutoEvents || []).some((e) => e?.seq > (lastHandledRykoAutoSeqRef?.current || 0))
            || (updatedGame?.lastThousandKnivesEvents || []).some((e) => e?.seq > (lastHandledThousandKnivesSeqRef?.current || 0))
            || (updatedGame?.lastDarkBurningMagicEvents || []).some((e) => e?.seq > (lastHandledDarkBurningMagicSeqRef?.current || 0))
            || (updatedGame?.lastCloneDragonCopyEvents || []).some((e) => e?.seq > (lastHandledCloneDragonCopySeqRef?.current || 0))
            || (updatedGame?.lastBurstStreamEvents || []).some((e) => e?.seq > (lastHandledBurstStreamSeqRef?.current || 0))
            || (updatedGame?.lastSolidDragonNegateEvents || []).some((e) => e?.seq > (lastHandledSolidDragonNegateSeqRef?.current || 0))
            || (updatedGame?.lastSolidDragonReturnEvents || []).some((e) => e?.seq > (lastHandledSolidDragonReturnSeqRef?.current || 0))
          );
          if (shouldWaitSummonBeforeNightAssailant && !sliferPreStage && !(resolvedDisplayStage && summonStage)) {
            if (!waitedOrichalcosSummon && (!resolvedDisplayStage || isCaiusSummonPending)) {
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
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 120);
              });
            }
            const effectIdx = (displayedGame?.field?.me?.mon || []).findIndex(
              (card) => card?.instance_id === preDestructionDisplayNextVisible.pendingDecision?.source_instance_id
            );
            const effectZone = effectIdx >= 0
              ? boardRef.current?.querySelector(`[data-zone="me-mon-${effectIdx}"]`)
              : null;
            if (effectZone) {
              try {
                await playDuelEffectActivationGlow(effectZone, isCaiusSummonPending ? 620 : 520);
              } catch (error) {
                console.error('Không thể phát sáng kích hoạt hiệu ứng quái thú:', error);
              }
            }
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
            const waitDrawBeforeStandbyFx = Boolean(
              !resolvedDisplayStage
              && !hasHandledAiActionStages
              && !aiTurnStages
              && action.type === 'draw'
              && hasUnseenNewFx
            )
              ? getDrawSequenceDuration(1) + 80
              : 0;
            const waitPvpSummonDuration = hasFaceUpPlayerSummon
              ? DUEL_SUMMON_DURATION_MS + 140
              : hasFaceDownPlayerSet
                ? DUEL_PLACEMENT_DURATION_MS + 140
                : waitDrawBeforeStandbyFx;
            const visibleStepGame = maskPendingDecisionWhileBusy(
              gracefulDrawnCount > 0 || sliferPreStage || mobiusPreStage || blackLusterPreStage || chaosEmperorPreStage || ringPreStage || catapultPreStage || hasUnseenNewFx || waitPvpSummonDuration > 0
                ? { ...preDestructionDisplayNextVisible, busy: true }
                : preDestructionDisplayNextVisible
            );
            const isBlueFlameTransfer = Boolean(
              !isBlueFlameBattleTransfer
              && action.type === 'complete_card_selection'
              && game.pendingDecision?.type === 'blue_flame_swordsman_select'
              && Array.isArray(action.instance_ids)
              && action.instance_ids.length === 1
            );
            if (isBlueFlameTransfer) {
              const bfsSourceId = game.pendingDecision.source_instance_id;
              const bfsTargetId = action.instance_ids[0];
              const prevTarget = (game.field?.me?.mon || []).find(
                (c) => c?.instance_id === bfsTargetId
              );
              const nextSource = (visibleStepGame.field?.me?.mon || []).find(
                (c) => c?.instance_id === bfsSourceId
              );
              if (prevTarget && nextSource) {
                // Step 1: animate ATK -600 on Tay Kiếm Lửa Xanh first
                const decreaseFirstGame = {
                  ...visibleStepGame,
                  busy: true,
                  field: {
                    ...visibleStepGame.field,
                    me: {
                      ...visibleStepGame.field.me,
                      mon: (visibleStepGame.field.me.mon || []).map((c) =>
                        c?.instance_id === bfsTargetId
                          ? { ...c, atk: prevTarget.atk }
                          : c
                      )
                    }
                  }
                };
                dispatch({
                  type: 'serverSync',
                  game: decreaseFirstGame
                });
                displayedGame = decreaseFirstGame;
                await new Promise((resolve) => {
                  window.setTimeout(resolve, 760);
                });
              }
            }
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
            (
              sliferPreStage
              || mobiusPreStage
              || hasUnseenKuribohGrant
              || deferredBondSetEntries.length > 0
              || (deferredOppCloningIds.length > 0 && !hasUnseenPlayerReborn)
            )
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
          const hasLpChange = Boolean(
            preDestructionDisplayNextVisible?.lp
            && destructionBaseline?.lp
            && (
              preDestructionDisplayNextVisible.lp.me !== destructionBaseline.lp.me
              || preDestructionDisplayNextVisible.lp.opp !== destructionBaseline.lp.opp
            )
          );
          const effectAnimationDuration = Math.max(
            getDrawSequenceDuration(drawnCount),
            hasSummonedMonster && !summonStage
              ? DUEL_SUMMON_DURATION_MS + 450
              : 0,
            hasStatChange ? 740 : 0,
            hasLpChange && action.type === 'complete_card_selection' ? 760 : 0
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
          await playPendingGraveRevealEvents(
            updatedGame,
            displayedGame,
            (g) => {
              dispatch({ type: 'serverSync', game: g });
              displayedGame = g;
            },
            { filter: 'grave' }
          );
          if (!playerTurnRevivedJams.length) {
            const rawMaskedResolvedUpdated = maskExodiaOutcomeForVideo(
              { ...effectiveUpdatedGame, busy: true },
              game
            );
            const hasMaidenPositionChange = (
              action.type === 'maiden_attack_effect'
              && updatedGame?.pendingDecision?.type === 'select_blue_eyes_summon'
            );
            const deferTributeSummonPendingGlow = Boolean(
              summonStage
              && shouldWaitSummonBeforeNightAssailant
              && !sliferPreStage
              && rawMaskedResolvedUpdated?.pendingDecision
            );
            const maskedResolvedUpdated = (
              hasUnseenPlayerReborn
              || higherChainLinkMayDestroy
              || hasMaidenPositionChange
              || deferTributeSummonPendingGlow
            )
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
            const resolvedWithMills = holdBondSets(
              holdDeferredOppCloning(
                holdUnseenRebornForFx(holdPlayerMills(maskedResolvedUpdated))
              )
            );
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
              if (deferTributeSummonPendingGlow) {
                const tributeSourceId = rawMaskedResolvedUpdated.pendingDecision?.source_instance_id;
                const tributeEffectIdx = (displayedGame?.field?.me?.mon || []).findIndex(
                  (card) => card?.instance_id === tributeSourceId
                );
                const tributeEffectZone = tributeEffectIdx >= 0
                  ? boardRef.current?.querySelector(`[data-zone="me-mon-${tributeEffectIdx}"]`)
                  : null;
                if (tributeEffectZone) {
                  try {
                    await playDuelEffectActivationGlow(tributeEffectZone, 620);
                  } catch (error) {
                    console.error('Không thể phát sáng kích hoạt hiệu ứng quái thú sau Hiến tế:', error);
                  }
                }
                dispatch({ type: 'serverSync', game: rawMaskedResolvedUpdated });
                displayedGame = rawMaskedResolvedUpdated;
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
          const strippedAfterSlifer = {
            ...resolvedAfterCyberJarGame,
            field: {
              ...resolvedAfterCyberJarGame.field,
              me: {
                ...resolvedAfterCyberJarGame.field.me,
                mon: (resolvedAfterCyberJarGame.field.me?.mon || []).map((card) => (
                  card?._motion?.endsWith('-summon') || card?._motion?.endsWith('-clone')
                    ? { ...card, _motion: undefined }
                    : card
                ))
              },
              opp: {
                ...resolvedAfterCyberJarGame.field.opp,
                mon: (resolvedAfterCyberJarGame.field.opp?.mon || []).map((card) => (
                  card?._motion?.endsWith('-summon') || card?._motion?.endsWith('-clone')
                    ? { ...card, _motion: undefined }
                    : card
                ))
              }
            }
          };
          const afterSliferGame = maskExodiaOutcomeForVideo(
            { ...strippedAfterSlifer, busy: true },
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
      const postFxTargetGame = holdBondSets(
        holdDeferredOppCloning(
          deferCoinUntilAfterReborn && preCoinLp
            ? { ...settledPlayerTurnGame, lp: preCoinLp }
            : settledPlayerTurnGame
        )
      );
      displayedGame = await playPostResolutionNewEffects(
        postFxTargetGame,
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
        if (deferCoinUntilAfterReborn) {
          await playCoinTossAndSequentialDestruction(settledPlayerTurnGame, displayedGame);
        }
        const postRebornBaseGame = holdBondSets(
          holdDeferredOppCloning(
            preTriggerStage || settledPlayerTurnGame
          )
        );
        const postRebornCleanupGame = preservePendingRobbinGoblinDiscards(
          postRebornBaseGame?.pendingDecision
            ? {
                ...postRebornBaseGame,
                busy: true,
                pendingDecision: null,
                pendingEffect: null,
                effectMode: null
              }
            : { ...postRebornBaseGame, busy: true }
        );
        dispatch({ type: 'serverSync', game: postRebornCleanupGame });
        displayedGame = postRebornCleanupGame;
        setDestroyedFieldIds([]);
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(resolve);
          });
        });
        if (postRebornBaseGame?.pendingDecision) {
          if (['m-night-assailant', 'm-crass-clown'].includes(postRebornBaseGame.pendingDecision.effect_card_id)) {
            const assailantIdx = (displayedGame?.field?.me?.mon || []).findIndex(
              (card) => card?.instance_id === postRebornBaseGame.pendingDecision.source_instance_id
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
          const revealedAfterRebornGame = preservePendingRobbinGoblinDiscards({
            ...postRebornBaseGame,
            busy: true
          });
          dispatch({ type: 'serverSync', game: revealedAfterRebornGame });
          displayedGame = revealedAfterRebornGame;
        }
      }
      if (diffusionPreStage) {
        displayedGame = await playPendingDiffusionEvents(
          settledPlayerTurnGame,
          displayedGame
        );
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
      await playPendingRobbinGoblinEvents(updatedGame, displayedGame);
      if (deferredBondSetEntries.length) {
        const revealedBondBase = holdDeferredOppCloning({
          ...updatedGame,
          busy: true
        });
        const bondSetField = { ...revealedBondBase.field };
        deferredBondSetEntries.forEach(({ side, stInstanceIds }) => {
          const idSet = new Set(stInstanceIds);
          if (!bondSetField[side]?.st) return;
          bondSetField[side] = {
            ...bondSetField[side],
            st: bondSetField[side].st.map((card) => (
              card?.instance_id && idSet.has(card.instance_id)
                ? { ...card, _motion: `${card.instance_id}-bond-set-${Date.now()}-place` }
                : card
            ))
          };
        });
        const bondSetRevealGame = { ...revealedBondBase, field: bondSetField };
        dispatch({ type: 'serverSync', game: bondSetRevealGame });
        displayedGame = bondSetRevealGame;
        await new Promise((resolve) => {
          window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
        });
      }
      if (deferredOppCloningIds.length) {
        const oppCloningReadyGame = holdDeferredOppCloning({
          ...displayedGame,
          busy: true
        });
        displayedGame = await animateTrapFlipsBetweenGames(
          oppCloningReadyGame,
          holdOppCloneTokensOnly(updatedGame),
          {
            activatedSourceIds: new Set(deferredOppCloningIds),
            allowGraveTrapFlip: true
          }
        );
        if (deferredOppCloneTokenIds.length) {
          const cloneTokenIdSet = new Set(deferredOppCloneTokenIds);
          const cloneSummonGame = {
            ...updatedGame,
            busy: true,
            field: {
              ...updatedGame.field,
              opp: {
                ...updatedGame.field.opp,
                mon: (updatedGame.field?.opp?.mon || []).map((card) => (
                  card?.instance_id && cloneTokenIdSet.has(card.instance_id)
                    ? { ...card, _motion: `${card.instance_id}-clone-${Date.now()}-summon` }
                    : card
                ))
              }
            }
          };
          dispatch({ type: 'serverSync', game: cloneSummonGame });
          displayedGame = cloneSummonGame;
          await new Promise((resolve) => {
            window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 80);
          });
        }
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
      if (
        action.type === 'maiden_attack_effect'
        && updatedGame?.pendingDecision?.type === 'select_blue_eyes_summon'
      ) {
        const preMaidenModalGame = {
          ...updatedGame,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null
        };
        dispatch({ type: 'serverSync', game: preMaidenModalGame });
        displayedGame = preMaidenModalGame;
        await new Promise((resolve) => {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(resolve);
          });
        });
        const maidenSourceId = updatedGame.pendingDecision.source_instance_id;
        const maidenIdx = (updatedGame?.field?.me?.mon || []).findIndex(
          (card) => card?.instance_id === maidenSourceId
        );
        const maidenZone = maidenIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="me-mon-${maidenIdx}"]`)
          : null;
        if (maidenZone) {
          try {
            await playDuelEffectActivationGlow(maidenZone, 580);
          } catch (error) {
            console.error('Không thể phát sáng đổi tư thế Thiếu Nữ Mắt Xanh:', error);
          }
        } else {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 420);
          });
        }
        const readyMaidenModalGame = { ...updatedGame, busy: true };
        dispatch({ type: 'serverSync', game: readyMaidenModalGame });
        displayedGame = readyMaidenModalGame;
      }
      if (
        updatedGame?.pendingDecision?.type === 'nibelung_draw_offer'
        && updatedGame?.chain?.status === 'closed'
        && game?.pendingDecision?.type !== 'nibelung_draw_offer'
      ) {
        setNibelungGlowingIds([]);
        const preOfferChainGame = {
          ...updatedGame,
          busy: true,
          pendingDecision: null
        };
        dispatch({ type: 'serverSync', game: preOfferChainGame });
        displayedGame = preOfferChainGame;
        setAttackLockChainLayerActive(true);
        await new Promise((resolve) => {
          window.setTimeout(resolve, 900);
        });
        const readyOfferGame = { ...updatedGame, busy: true };
        dispatch({ type: 'serverSync', game: readyOfferGame });
        displayedGame = readyOfferGame;
      }
      } else {
        const hasAutoFlippedSolemn = (displayedGame?.field?.me?.st || []).some(
          (prevCard, stIdx) => {
            const nextCard = updatedGame?.field?.me?.st?.[stIdx];
            return Boolean(
              prevCard?.faceDown
              && nextCard?.instance_id === prevCard.instance_id
              && !nextCard.faceDown
              && (nextCard.id === 't-solemn-wishes' || nextCard.id === 't-heavy-storm-duster')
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
      if (isSurrendered()) return;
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
        const hasSubmittedTargets = Array.isArray(action.target_instance_ids)
          && action.target_instance_ids.length > 0;
        const isInvalidTargetError = /Mục tiêu hiệu ứng không hợp lệ/i.test(error.message || '');
        dispatch({
          type: 'serverError',
          message: error.message || 'Hành động không được Backend chấp nhận.',
          silent: action.type === 'advance_phase',
          clearPendingEffect: hasSubmittedTargets && !isInvalidTargetError
        });
      }
    } finally {
      actionBusyRef.current = false;
      setBurstingDestructionIds([]);
      setDestroyedFieldIds([]);
      setTransientKuribohShield(false);
      setTransientKuribohShieldOpp(false);
      setPendingHandPlacementId(null);
      if (!isSurrendered()) {
        dispatch({ type: 'serverBusy', busy: false });
      }
    }
  }
