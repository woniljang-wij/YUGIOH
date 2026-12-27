import { playSliferLightningMotion } from '../../renderers/sliferLightningRenderer.js';
import { playCatapultTurtleFireball } from '../../renderers/catapultFireballRenderer.js';
import { playSpellCounterStream } from '../../renderers/spellCounterRenderer.js';
import { playKuribohLifeShieldBeam, playKuribohLifeShieldBreak } from '../../renderers/kuribohLifeShieldRenderer.js';
import { playMonsterRebornRevival } from '../../renderers/monsterRebornRenderer.js';
import { prepareDangerousMachineType6Motion } from '../../renderers/dangerousMachineRenderer.js';
import { playSolidDragonBlueBeamMotion } from '../../renderers/solidDragonBeamRenderer.js';
import { playThousandKnivesMotion } from '../../renderers/thousandKnivesRenderer.js';
import { playDarkBurningMagicMotion } from '../../renderers/darkBurningMagicRenderer.js';
import { playCloneDragonMorphMotion } from '../../renderers/cloneDragonRenderer.js';
import { playBurstStreamMotion } from '../../renderers/burstStreamRenderer.js';
import { warmupCardShatter3dRenderer } from '../../renderers/cardShatter3dRenderer.js';
import { getDuelCardArtwork } from './duelCardArt.js';
import { EQUIP_SPELL_CARD_IDS } from './duelTargetDrag.js';
import {
  DUEL_CONTROL_TRANSFER_DURATION_MS,
  DUEL_DRAW_STAGGER_MS,
  DUEL_MILL_DURATION_MS,
  DUEL_MILL_STAGGER_MS,
  DUEL_PLACEMENT_DURATION_MS,
  DUEL_SUMMON_DURATION_MS,
  DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS,
  DUEL_TRICKY_DISCARD_JUMP_DURATION_MS,
  getDrawSequenceDuration,
  createDuelHandReturnMotion,
  playDuelFieldToHandReturnMotion,
  playDuelFieldCardReturnToDeckMotion,
  playDuelGraveToHandMotion,
  playDuelControlTransferMotion,
  playDuelCounterbalanceMotion,
  playDuelTrapActivationMotion,
  playDuelTrapSetDownMotion,
  playDuelMonsterFlipMotion,
  playDuelGraveTriggerRevealMotion,
  playDuelEffectActivationGlow,
  playDuelDiceRoll,
  playDuelDestructionMotion,
  playSequentialDestructionTargets,
  playDuelDeckShuffleMotion,
  playDuelSingleMillCardMotion,
  playDuelSfx,
  createDuelHandDiscardMotion
} from './duelMotion.js';
import { playTimeWizardCoinToss } from '../../renderers/timeWizardCoinRenderer.js';
import {
  getMagicCylinderRedirect,
  hasNewlySummonedMonster,
  getFieldToHandReturns,
  getTemporaryControlTransfers,
  getAiActivatedSpellTrap,
  getAiDiscardedCards,
  getAiDestroyedFieldCards,
  getElmaReturningCards,
  stageElmaInGraveyard,
  getMillEventsBetweenStages,
  holdMilledCardsForStaging,
  applySingleMilledCard,
  didResolveMorphingJar,
  getRevivedJamCards,
  isMonsterAttackLockedBySpellTrap,
  mapDuelMatch,
  applyOppHandDrawMotions,
  stageCardDestructionResolution,
  stageDiceStatModification,
  stageEquipSpellResolution,
  stageTemporaryControlTransfers,
  stageFieldDestructionResolution,
  stageMonsterSummonResolution,
  stageAiReloadResolution,
  stageSliferPreTriggerResolution,
  stageDiffusionPreTriggerResolution,
  stageMobiusPreTriggerResolution,
  stageBlackLusterPreTriggerResolution,
  stageChaosEmperorPreTriggerResolution,
  stageRingOfDefensePreTriggerResolution,
  applySliferTriggerStatReduction,
  buildCyberJarPresentationStages,
  detectDeferredBondSetCards,
  holdDeferredBondSetCards
} from './duelApi.js';
import { FLIP_ACTIVATION_MONSTER_IDS } from './duelConstantsAndReducer.js';

export function createDuelStageSession({
  getDisplayedGame,
  setDisplayedGame,
  initialExodiaBaseline,
  deps
}) {
  const {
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
    preloadNewlyRevealedArtworks = async () => {},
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
    setNibelungGlowingIds = () => {},
    setRevealedOppHandCard = () => {},
    setScarecrowAttackLockChains,
    setTransientAttackLockChains,
    setTransientKuribohShield,
    setTransientKuribohShieldOpp,
    setTrapFlippingIds,
    showAttackDeclarationArrow,
    showEffectTargetArrow,
    stripHandledRebornMotionsSince,
    wrapRef,
  } = deps;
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
          's-magical-dimension'
        ].includes(cardId)
      );
    };
    const isFlippableSpellTrapCard = (card) => {
      const cardId = card?.id || card?.card_id || '';
      return isTrapCard(card)
        || isQuickPlaySpellCard(card)
        || [
          's-pot-of-greed',
          's-card-of-sanctity',
          's-card-destruction',
          's-graceful-charity',
          's-dice-of-destiny',
          's-soul-release'
        ].includes(cardId);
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

      const nextField = {
        ...previousGame.field,
        me: {
          ...previousGame.field.me,
          mon: (previousGame.field.me?.mon || []).slice(),
          st: (previousGame.field.me?.st || []).slice()
        },
        opp: {
          ...previousGame.field.opp,
          mon: (previousGame.field.opp?.mon || []).slice(),
          st: (previousGame.field.opp?.st || []).slice()
        }
      };
      const nextHand = {
        ...previousGame.hand,
        me: (previousGame.hand?.me || []).slice(),
        opp: (previousGame.hand?.opp || []).slice()
      };
      const returnTasks = returns.map((item) => {
        const prevCard = nextField[item.fromSide]?.[item.zoneKind]?.[item.fromIndex];
        if (!prevCard) return null;
        nextField[item.fromSide][item.zoneKind][item.fromIndex] = null;
        const targetHandCard = item.toSide === 'me'
          ? (updatedGame?.hand?.me || []).find((c) => c?.instance_id === prevCard.instance_id) || prevCard
          : { ...prevCard, faceDown: true };
        if (!nextHand[item.toSide].some((c) => c?.instance_id === targetHandCard.instance_id)) {
          nextHand[item.toSide].push({ ...targetHandCard, _motion: undefined });
        }
        const zone = boardRef.current?.querySelector(
          `[data-zone="${item.fromSide}-${item.zoneKind}-${item.fromIndex}"]`
        );
        const sourceElement = zone?.querySelector(
          '.duel-field-monster-motion, .duel-field-monster, .duel-spell-trap-motion, .card'
        ) || zone;
        return {
          item,
          instanceId: prevCard.instance_id,
          sourceElement,
          sourceRect: sourceElement ? sourceElement.getBoundingClientRect() : null
        };
      }).filter(Boolean);
      const landedGame = {
        ...previousGame,
        busy: true,
        field: nextField,
        hand: nextHand
      };
      let syncedOnLand = false;
      const commitLandedGame = () => {
        if (syncedOnLand) return;
        syncedOnLand = true;
        syncDisplayedGame(landedGame);
      };

      if (!returnTasks.length) {
        commitLandedGame();
        return landedGame;
      }

      await Promise.all(returnTasks.map(async ({ item, instanceId, sourceElement, sourceRect }) => {
        if (!sourceElement || !sourceRect?.width || !sourceRect?.height) {
          commitLandedGame();
          return;
        }
        try {
          await playDuelFieldToHandReturnMotion({
            sourceElement,
            sourceRect,
            toSide: item.toSide,
            targetInstanceId: instanceId,
            onLanded: commitLandedGame
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng trả bài từ sân về tay:', error);
          commitLandedGame();
        }
      }));
      return landedGame;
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
      {
        activatedSourceIds = null,
        allowGraveTrapFlip = false,
        excludedSourceIds = null
      } = {}
    ) => {
      if (!previousGame?.field || !nextGame?.field) return previousGame;
      const resolvedChainLinks = (
        nextGame?.lastResolvedChain?.seq
        && nextGame.lastResolvedChain.seq > Number(previousGame?.lastResolvedChain?.seq || 0)
        && Array.isArray(nextGame.lastResolvedChain.links)
      )
        ? nextGame.lastResolvedChain.links
        : [];
      const chainOrderById = new Map();
      resolvedChainLinks.forEach((link, idx) => {
        if (link?.sourceInstanceId && !chainOrderById.has(link.sourceInstanceId)) {
          chainOrderById.set(link.sourceInstanceId, idx);
        }
      });
      const effectiveActivatedIds = new Set(
        [
          ...(activatedSourceIds || []),
          ...(previousGame.chain?.links || []).map((link) => link?.source_instance_id),
          ...(nextGame.chain?.links || []).map((link) => link?.source_instance_id),
          ...resolvedChainLinks.map((link) => link?.sourceInstanceId)
        ].filter((id) => typeof id === 'string' && id)
      );
      const excludedIds = new Set(
        [...(excludedSourceIds || [])].filter((id) => typeof id === 'string' && id)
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
            && !excludedIds.has(previousCard.instance_id)
            && (
              effectiveActivatedIds.has(previousCard.instance_id)
              || allowGraveTrapFlip
            )
          );
          const resolvedCard = currentFieldCard && !currentFieldCard.faceDown && !excludedIds.has(previousCard.instance_id)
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
      if (chainOrderById.size > 0) {
        trapTransitions.sort((a, b) => {
          const orderA = chainOrderById.has(a.card.instance_id)
            ? chainOrderById.get(a.card.instance_id)
            : Number.MAX_SAFE_INTEGER;
          const orderB = chainOrderById.has(b.card.instance_id)
            ? chainOrderById.get(b.card.instance_id)
            : Number.MAX_SAFE_INTEGER;
          return orderA - orderB;
        });
      }

      let currentStageGame = previousGame;
      for (const { side, index, card, shouldAnimate } of trapTransitions) {
        animatedTrapFlipIds.add(card.instance_id);
        await preloadCardArtworkImage(card);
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
          const isDomFaceDown = Boolean(sourceZone?.classList?.contains('card--back'));
          const wasFaceDownSpellTrap = matchedKind === 'st'
            && matchedIndex >= 0
            && isSpellOrTrapCard(card)
            && (
              Boolean(liveDisplayed?.field?.[matchedSide]?.st?.[matchedIndex]?.faceDown)
              || isDomFaceDown
            );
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
          } else if (link.player === 'ai' && !animatedTrapFlipIds.has(sourceId) && !isDomFaceDown) {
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

      const baseForMill = currentDisplayed || nextGame;
      let steppedGame = holdMilledCardsForStaging(
        previousGame,
        baseForMill,
        excludedSides
      ).stagedGame;
      syncDisplayedGame({ ...steppedGame, busy: true });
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
      playDuelSfx('dice.mp3', 0.9);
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

    const playCoinTossAndSequentialDestruction = async (
      targetGame,
      currentDisplayedGame,
      { onTargetStart = null } = {}
    ) => {
      if (
        !lastHandledCoinSeqRef
        || !targetGame?.lastCoinToss?.seq
        || targetGame.lastCoinToss.seq <= lastHandledCoinSeqRef.current
      ) {
        return { displayedGame: currentDisplayedGame, destroyedZones: [] };
      }
      lastHandledCoinSeqRef.current = targetGame.lastCoinToss.seq;
      const coinToss = targetGame.lastCoinToss;
      const activatorSide = coinToss.player === 'opp' ? 'opp' : 'me';
      const sourceIndex = (currentDisplayedGame?.field?.[activatorSide]?.mon || []).findIndex(
        (card) => card?.instance_id && card.instance_id === coinToss.sourceInstanceId
      );
      const sourceZone = sourceIndex >= 0
        ? boardRef.current?.querySelector(`[data-zone="${activatorSide}-mon-${sourceIndex}"]`)
        : null;

      if (sourceZone) {
        try {
          await playDuelEffectActivationGlow(sourceZone, 560);
        } catch (error) {
          console.error('Không thể phát sáng kích hoạt Phù Thủy Thời Gian:', error);
        }
      }

      try {
        await playTimeWizardCoinToss(boardRef.current, {
          heads: Boolean(coinToss.heads),
          sourceZone
        });
      } catch (error) {
        console.error('Không thể phát hiệu ứng tung đồng xu 3D:', error);
      }

      const affectedSide = coinToss.heads
        ? (activatorSide === 'me' ? 'opp' : 'me')
        : activatorSide;
      const nextAffectedMonIds = new Set(
        (targetGame?.field?.[affectedSide]?.mon || [])
          .filter((card) => card?.instance_id)
          .map((card) => card.instance_id)
      );
      const destroyedEntries = (currentDisplayedGame?.field?.[affectedSide]?.mon || [])
        .map((card, index) => {
          if (!card?.instance_id || nextAffectedMonIds.has(card.instance_id)) return null;
          const zone = boardRef.current?.querySelector(`[data-zone="${affectedSide}-mon-${index}"]`);
          return zone ? { zone, instanceId: card.instance_id } : null;
        })
        .filter(Boolean);

      if (destroyedEntries.length) {
        await playSequentialDestructionTargets(destroyedEntries, async (entry) => {
          onTargetStart?.(entry.zone);
          try {
            await playDuelDestructionMotion({
              destroyedZones: [entry.zone],
              board: boardRef.current
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng phá hủy tuần tự Phù Thủy Thời Gian:', error);
          } finally {
            hideDestroyedZones([entry.zone]);
          }
        });
      }

      return {
        displayedGame: currentDisplayedGame,
        destroyedZones: destroyedEntries.map((entry) => entry.zone)
      };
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

    const playPendingDiffusionEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastDiffusionEvents || [])
        .filter((entry) => entry?.seq > lastHandledDiffusionSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return targetGame || currentDisplayedGame;

      lastHandledDiffusionSeqRef.current = events[events.length - 1].seq;
      let workingGame = currentDisplayedGame ? { ...currentDisplayedGame } : { ...targetGame };

      for (const ev of events) {
        const side = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = side === 'me' ? 'opp' : 'me';

        if (targetGame?.lp && workingGame?.lp?.[side] !== targetGame.lp[side]) {
          workingGame = {
            ...workingGame,
            busy: true,
            lp: {
              ...workingGame.lp,
              [side]: targetGame.lp[side]
            }
          };
          syncDisplayedGame(workingGame);
          await new Promise((resolve) => window.setTimeout(resolve, 950));
        }

        const targetMonIdx = ev.targetInstanceId
          ? (workingGame?.field?.[side]?.mon || []).findIndex(
              (card) => card?.instance_id === ev.targetInstanceId
            )
          : -1;
        const targetMonEl = targetMonIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${side}-mon-${targetMonIdx}"]`)
          : null;
        if (targetMonEl) {
          try {
            await playDuelEffectActivationGlow(targetMonEl, 620);
          } catch (error) {
            console.error('Không thể phát sáng quái thú mục tiêu:', error);
          }
        }

        const destroyedIds = (ev.destroyedInstanceIds || []).filter(Boolean);
        for (const destroyedId of destroyedIds) {
          const monIdx = (workingGame?.field?.[oppSide]?.mon || []).findIndex(
            (card) => card?.instance_id === destroyedId
          );
          const monZoneEl = monIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-${monIdx}"]`)
            : null;
          if (monZoneEl) {
            setBurstingDestructionIds([destroyedId]);
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              await playDuelDestructionMotion({
                destroyedZones: [monZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy quái thú đối thủ:', error);
            } finally {
              hideDestroyedZones([monZoneEl]);
            }
          }
          const destroyedCard = monIdx >= 0 ? workingGame.field[oppSide].mon[monIdx] : null;
          const nextOppGrave = [...(workingGame?.grave?.[oppSide] || [])];
          if (destroyedCard && !nextOppGrave.some((existing) => existing?.instance_id === destroyedId)) {
            nextOppGrave.push({ ...destroyedCard, faceDown: false, _motion: undefined });
          }
          workingGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [oppSide]: {
                ...workingGame.field[oppSide],
                mon: (workingGame.field?.[oppSide]?.mon || []).map((card) =>
                  card?.instance_id === destroyedId ? null : card
                )
              }
            },
            grave: {
              ...workingGame.grave,
              [oppSide]: nextOppGrave
            }
          };
          syncDisplayedGame(workingGame);
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
        }

        if (targetGame?.lp && workingGame?.lp?.[oppSide] !== targetGame.lp[oppSide]) {
          workingGame = {
            ...workingGame,
            lp: {
              ...workingGame.lp,
              [oppSide]: targetGame.lp[oppSide]
            },
            ...(targetGame.over ? { over: targetGame.over, winner: targetGame.winner } : {})
          };
          syncDisplayedGame(workingGame);
          await new Promise((resolve) => window.setTimeout(resolve, 950));
        }

        const currentSpellIdx = (workingGame?.field?.[side]?.st || []).findIndex(
          (card) => card?.instance_id && card.instance_id === ev.sourceInstanceId
        );
        const currentSpellZoneEl = currentSpellIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${side}-st-${currentSpellIdx}"]`)
          : null;
        if (currentSpellZoneEl && ev.sourceInstanceId) {
          setBurstingDestructionIds([ev.sourceInstanceId]);
          await new Promise((resolve) => {
            window.requestAnimationFrame(resolve);
          });
          try {
            await playDuelDestructionMotion({
              destroyedZones: [currentSpellZoneEl],
              board: boardRef.current
            });
          } catch (error) {
            console.error('Không thể phát hiệu ứng phá hủy Sóng Khuếch Tán Năng Lượng:', error);
          } finally {
            hideDestroyedZones([currentSpellZoneEl]);
          }
          const spellCard = workingGame.field[side].st[currentSpellIdx];
          const nextSideGrave = [...(workingGame.grave?.[side] || [])];
          if (spellCard && !nextSideGrave.some((c) => c?.instance_id === spellCard.instance_id)) {
            nextSideGrave.push({ ...spellCard, faceDown: false, _motion: undefined });
          }
          workingGame = {
            ...workingGame,
            field: {
              ...workingGame.field,
              [side]: {
                ...workingGame.field[side],
                st: workingGame.field[side].st.map((card, idx) => (idx === currentSpellIdx ? null : card))
              }
            },
            grave: {
              ...workingGame.grave,
              [side]: nextSideGrave
            }
          };
          syncDisplayedGame(workingGame);
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
        }
      }

      return targetGame || workingGame;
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
          const isGraveDest = trigger.destination === 'graveyard';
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
            ...(isGraveDest
              ? {
                  grave: {
                    ...workingGame.grave,
                    [side]: appendRemovedCardFromFinal(
                      workingGame.grave?.[side] || [],
                      targetGame?.grave?.[side],
                      trigger.targetInstanceId
                    )
                  }
                }
              : {
                  banished: {
                    ...workingGame.banished,
                    [side]: appendRemovedCardFromFinal(
                      workingGame.banished?.[side] || [],
                      targetGame?.banished?.[side],
                      trigger.targetInstanceId
                    )
                  }
                })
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
      if (!meActivated && !oppActivated) return false;
      const liveGame = getDisplayedGame() || previousGame;
      if (meActivated && liveGame?.hand?.me?.length) {
        const nextMeGraveIds = new Set(
          (nextGame?.grave?.me || []).map((c) => c?.instance_id).filter(Boolean)
        );
        const meKuribohIdx = liveGame.hand.me.findIndex(
          (c) => c?.id === 'm-kuriboh' && c?.instance_id && nextMeGraveIds.has(c.instance_id)
        );
        if (meKuribohIdx >= 0) {
          const meKuribohCard = liveGame.hand.me[meKuribohIdx];
          const meKuribohEl = (
            wrapRef.current?.querySelector(
              `[data-js="hand-me"] [data-card-instance-id="${meKuribohCard.instance_id}"]`
            )
            || wrapRef.current?.querySelector(`[data-js="hand-me"] [data-hand="${meKuribohIdx}"]`)
          );
          if (meKuribohEl) {
            try {
              await createDuelHandDiscardMotion([meKuribohEl], 'me', {
                jumpDuration: 420,
                flightDuration: 440,
                direct: true
              })();
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ Kuriboh xuống Mộ:', error);
            }
          }
          syncDisplayedGame({
            ...liveGame,
            busy: true,
            hand: {
              ...liveGame.hand,
              me: liveGame.hand.me.filter((c) => c?.instance_id !== meKuribohCard.instance_id)
            },
            grave: {
              ...liveGame.grave,
              me: [...(liveGame.grave?.me || []), meKuribohCard]
            }
          });
        }
      }
      if (oppActivated && (liveGame?.hand?.opp?.length || 0) > (nextGame?.hand?.opp?.length || 0)) {
        const prevOppGraveIds = new Set(
          (liveGame?.grave?.opp || []).map((c) => c?.instance_id).filter(Boolean)
        );
        const oppDiscardedKuriboh = (nextGame?.grave?.opp || []).some(
          (c) => c?.id === 'm-kuriboh' && c?.instance_id && !prevOppGraveIds.has(c.instance_id)
        );
        if (oppDiscardedKuriboh) {
          const oppHandCards = Array.from(
            wrapRef.current?.querySelectorAll('[data-js="hand-opp"] .hand__opponent-list .card') || []
          );
          const oppKuribohEl = oppHandCards.length ? oppHandCards[oppHandCards.length - 1] : null;
          if (oppKuribohEl) {
            try {
              await createDuelHandDiscardMotion([oppKuribohEl], 'opp', {
                jumpDuration: 420,
                flightDuration: 440,
                direct: true
              })();
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ Kuriboh đối thủ xuống Mộ:', error);
            }
          }
          syncDisplayedGame({
            ...liveGame,
            busy: true,
            hand: {
              ...liveGame.hand,
              opp: liveGame.hand.opp.slice(0, Math.max(0, liveGame.hand.opp.length - 1))
            },
            grave: {
              ...liveGame.grave,
              opp: nextGame.grave.opp
            }
          });
        }
      }
      if (meActivated) setTransientKuribohShield(true);
      if (oppActivated) setTransientKuribohShieldOpp(true);
      setKuribohFormationKey(Date.now());
      await new Promise((resolve) => window.setTimeout(resolve, 960));
      return true;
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

    const preservePendingRobbinGoblinDiscards = (game) => {
      if (!game) return game;
      const unseen = (game.lastRobbinGoblinEvents || []).filter(
        (entry) => entry?.seq > lastHandledRobbinGoblinSeqRef.current && entry?.discardedCard?.instance_id
      );
      if (!unseen.length) return game;
      const nextHand = { ...(game.hand || {}) };
      const nextGrave = { ...(game.grave || {}) };
      for (const ev of unseen) {
        const targetSide = ev.targetSide === 'opp' ? 'opp' : 'me';
        const curHand = Array.isArray(nextHand[targetSide]) ? [...nextHand[targetSide]] : [];
        if (!curHand.some((c) => c?.instance_id === ev.discardedCard.instance_id)) {
          curHand.push(
            targetSide === 'opp'
              ? { ...ev.discardedCard, faceDown: true }
              : ev.discardedCard
          );
          nextHand[targetSide] = curHand;
        }
        if (Array.isArray(nextGrave[targetSide])) {
          nextGrave[targetSide] = nextGrave[targetSide].filter(
            (c) => c?.instance_id !== ev.discardedCard.instance_id
          );
        }
      }
      return {
        ...game,
        hand: nextHand,
        grave: nextGrave
      };
    };

    const playPendingRobbinGoblinEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastRobbinGoblinEvents || [])
        .filter((entry) => entry?.seq > lastHandledRobbinGoblinSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return targetGame || currentDisplayedGame;

      lastHandledRobbinGoblinSeqRef.current = events[events.length - 1].seq;
      let workingGame = currentDisplayedGame ? { ...currentDisplayedGame } : { ...targetGame };
      for (const ev of events) {
        const side = ev.side === 'opp' ? 'opp' : 'me';
        const targetSide = ev.targetSide === 'opp' ? 'opp' : 'me';
        let needsPreSync = false;
        if (ev.discardedCard?.instance_id) {
          const curHand = Array.isArray(workingGame.hand?.[targetSide])
            ? [...workingGame.hand[targetSide]]
            : [];
          if (!curHand.some((c) => c?.instance_id === ev.discardedCard.instance_id)) {
            curHand.push(
              targetSide === 'opp'
                ? { ...ev.discardedCard, faceDown: true }
                : ev.discardedCard
            );
            workingGame = {
              ...workingGame,
              hand: { ...(workingGame.hand || {}), [targetSide]: curHand },
              grave: workingGame.grave
                ? {
                    ...workingGame.grave,
                    [targetSide]: (workingGame.grave[targetSide] || []).filter(
                      (c) => c?.instance_id !== ev.discardedCard.instance_id
                    )
                  }
                : workingGame.grave
            };
            needsPreSync = true;
          }
        }
        if (needsPreSync) {
          syncDisplayedGame({ ...workingGame, busy: true });
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
        }
        const stList = workingGame?.field?.[side]?.st || targetGame?.field?.[side]?.st || [];
        const zoneIndex = stList.findIndex(
          (card) => card?.instance_id && card.instance_id === ev.trapInstanceId
        );
        const trapZone = zoneIndex >= 0
          ? boardRef.current?.querySelector(`[data-zone="${side}-st-${zoneIndex}"]`)
          : null;
        if (trapZone) {
          try {
            await playDuelEffectActivationGlow(trapZone, 460);
          } catch (error) {
            console.error('Không thể phát hiệu ứng kích hoạt Tên Trộm Yêu Tinh:', error);
          }
        }
        const handTarget = targetSide === 'opp'
          ? (wrapRef.current?.querySelector('[data-js="hand-opp"] .hand__opponent-list')
            || wrapRef.current?.querySelector('[data-js="hand-opp"]'))
          : (wrapRef.current?.querySelector('[data-js="hand-me"] .hand__list')
            || wrapRef.current?.querySelector('[data-js="hand-me"]'));
        const discardSources = Array.from(handTarget?.querySelectorAll?.('.card') || []);
        const matchedCard = ev.discardedCard?.instance_id
          ? discardSources.find((el) => el.dataset?.cardInstanceId === ev.discardedCard.instance_id)
          : null;
        const directCardEl = targetSide === 'opp'
          ? (matchedCard || discardSources[discardSources.length - 1] || null)
          : (matchedCard || discardSources[0] || null);
        const fallbackEl = directCardEl || handTarget;
        if (fallbackEl) {
          try {
            // Di chuyển trực tiếp lá bài thật trên tay vào Mộ (không tạo bài ảo clone)
            await createDuelHandDiscardMotion([fallbackEl], targetSide, {
              direct: Boolean(directCardEl)
            })();
          } catch (error) {
            console.error('Không thể phát hiệu ứng bỏ bài Tên Trộm Yêu Tinh:', error);
          }
        }
        if (ev.discardedCard?.instance_id) {
          const siblingRects = new Map();
          discardSources.forEach((el) => {
            if (el !== directCardEl && el.isConnected) {
              siblingRects.set(el, el.getBoundingClientRect());
            }
          });
          const nextHandList = (workingGame.hand?.[targetSide] || []).filter(
            (c) => c?.instance_id !== ev.discardedCard.instance_id
          );
          const curGraveList = Array.isArray(workingGame.grave?.[targetSide])
            ? [...workingGame.grave[targetSide]]
            : [];
          if (!curGraveList.some((c) => c?.instance_id === ev.discardedCard.instance_id)) {
            curGraveList.push(ev.discardedCard);
          }
          workingGame = {
            ...workingGame,
            hand: { ...(workingGame.hand || {}), [targetSide]: nextHandList },
            grave: { ...(workingGame.grave || {}), [targetSide]: curGraveList }
          };
          syncDisplayedGame({ ...workingGame, busy: true });
          // Trượt mượt các lá bài còn lại trên tay vào vị trí căn giữa mới bằng FLIP
          if (siblingRects.size) {
            await new Promise((resolve) => {
              window.requestAnimationFrame(() => {
                siblingRects.forEach((oldRect, el) => {
                  if (!el.isConnected || typeof el.animate !== 'function') return;
                  const newRect = el.getBoundingClientRect();
                  const sdx = oldRect.left - newRect.left;
                  const sdy = oldRect.top - newRect.top;
                  if (Math.abs(sdx) > 0.5 || Math.abs(sdy) > 0.5) {
                    el.animate([
                      { transform: `translate3d(${sdx}px, ${sdy}px, 0)` },
                      { transform: 'translate3d(0, 0, 0)' }
                    ], {
                      duration: 280,
                      easing: 'cubic-bezier(0.22, 1, 0.36, 1)'
                    });
                  }
                });
                resolve();
              });
            });
          }
        }
      }
      return targetGame || workingGame;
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
        const prevStCards = prevGame?.field?.[side]?.st || [];
        const zoneIndex = stCards.findIndex((card, idx) => {
          if (card?.id !== 't-seven-tools-of-the-bandit' || card.faceDown) {
            return false;
          }
          if (candidateIds.size) {
            return candidateIds.has(card.instance_id);
          }
          const prevCard = prevStCards[idx];
          return !prevCard || prevCard.instance_id !== card.instance_id || prevCard.faceDown;
        });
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
          if (targetEl) {
            playKuribohLifeShieldBreak({ targetElement: targetEl }).catch((err) => {
              console.error('Không thể phát hiệu ứng vỡ Khiên Sinh Mệnh:', err);
            });
          }
        });
      }
      const currentDisplayed = getDisplayedGame();
      if (!targetLpGame?.lp || !currentDisplayed?.lp || targetLpGame?.exodiaWinner) return;
      const effectiveTargetLp = { ...targetLpGame.lp };
      const unseenGiantGerms = (targetLpGame.lastGiantGermEvents || [])
        .filter((entry) => entry?.seq > (lastHandledGiantGermSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      unseenGiantGerms.forEach((ev) => {
        if (ev.damagedSide && (ev.damage || 0) > 0) {
          if (ev.lpBefore != null && Number.isFinite(ev.lpBefore)) {
            effectiveTargetLp[ev.damagedSide] = Math.max(
              effectiveTargetLp[ev.damagedSide] ?? 0,
              ev.lpBefore
            );
          } else {
            effectiveTargetLp[ev.damagedSide] = (effectiveTargetLp[ev.damagedSide] ?? 0) + ev.damage;
          }
        }
      });
      if (
        effectiveTargetLp.me === currentDisplayed.lp.me
        && effectiveTargetLp.opp === currentDisplayed.lp.opp
      ) return;
      syncDisplayedGame({
        ...currentDisplayed,
        busy: true,
        over: false,
        winner: null,
        lp: effectiveTargetLp
      });
    };

    const stagePreNewEffects = (rawTargetGame, currentDisplayedGame) => {
      if (!rawTargetGame?.field) return rawTargetGame;
      const targetGame = preservePendingRobbinGoblinDiscards(rawTargetGame);
      const unseenReborn = (targetGame.lastRebornEvents || [])
        .filter((entry) => entry?.seq > lastHandledRebornSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      const unseenCounters = (targetGame.lastSpellCounterEvents || [])
        .filter((entry) => entry?.seq > lastHandledSpellCounterSeqRef.current)
        .sort((a, b) => a.seq - b.seq);
      const unseenGiantGerms = (targetGame.lastGiantGermEvents || [])
        .filter((entry) => entry?.seq > (lastHandledGiantGermSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenKunaiChains = (targetGame.lastKunaiChainEvents || [])
        .filter((entry) => entry?.seq > (lastHandledKunaiChainSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenDangerousMachines = (targetGame.lastDangerousMachineEvents || [])
        .filter((entry) => entry?.seq > (lastHandledDangerousMachineSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenStandbyLps = (targetGame.lastStandbyLpEvents || [])
        .filter((entry) => entry?.seq > (lastHandledStandbyLpSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenRykoAutos = (targetGame.lastRykoAutoEvents || [])
        .filter((entry) => entry?.seq > (lastHandledRykoAutoSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenThousandKnives = (targetGame.lastThousandKnivesEvents || [])
        .filter((entry) => entry?.seq > (lastHandledThousandKnivesSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenDarkBurningMagic = (targetGame.lastDarkBurningMagicEvents || [])
        .filter((entry) => entry?.seq > (lastHandledDarkBurningMagicSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenCloneDragonCopies = (targetGame.lastCloneDragonCopyEvents || [])
        .filter((entry) => entry?.seq > (lastHandledCloneDragonCopySeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenBurstStreams = (targetGame.lastBurstStreamEvents || [])
        .filter((entry) => entry?.seq > (lastHandledBurstStreamSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      const unseenSolidDragonReturns = (targetGame.lastSolidDragonReturnEvents || [])
        .filter((entry) => entry?.seq > (lastHandledSolidDragonReturnSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (
        !unseenReborn.length
        && !unseenCounters.length
        && !unseenGiantGerms.length
        && !unseenKunaiChains.length
        && !unseenDangerousMachines.length
        && !unseenStandbyLps.length
        && !unseenRykoAutos.length
        && !unseenThousandKnives.length
        && !unseenDarkBurningMagic.length
        && !unseenCloneDragonCopies.length
        && !unseenBurstStreams.length
        && !unseenSolidDragonReturns.length
      ) return targetGame;

      const nextLp = targetGame.lp ? { ...targetGame.lp } : undefined;
      const nextDeckCount = targetGame.deckCount ? { ...targetGame.deckCount } : undefined;
      const nextHand = targetGame.hand
        ? {
            ...targetGame.hand,
            me: (targetGame.hand.me || []).slice(),
            opp: (targetGame.hand.opp || []).slice()
          }
        : undefined;
      const nextDeck = targetGame.deck
        ? {
            ...targetGame.deck,
            me: (targetGame.deck.me || []).slice(),
            opp: (targetGame.deck.opp || []).slice()
          }
        : undefined;
      let holdOverForGiantGerm = false;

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

      unseenGiantGerms.forEach((ev) => {
        // Giữ lại sát thương -500 LP để chỉ trừ sau khi Virus Khổng Lồ nổ vào Mộ
        if (nextLp && ev.damagedSide && ev.damage > 0) {
          if (ev.lpBefore != null && Number.isFinite(ev.lpBefore)) {
            nextLp[ev.damagedSide] = Math.max(nextLp[ev.damagedSide] ?? 0, ev.lpBefore);
          } else {
            nextLp[ev.damagedSide] = (nextLp[ev.damagedSide] ?? 0) + ev.damage;
          }
          if (targetGame.over && (ev.lpAfter ?? 0) <= 0) {
            holdOverForGiantGerm = true;
          }
        }
        // Giữ ẩn các lá Virus Khổng Lồ mới triệu hồi từ Bộ bài để phát animation triệu hồi sau khi trừ LP
        const summonedSet = new Set(ev.summonedInstanceIds || []);
        const monList = nextField[ev.controllerSide]?.mon;
        if (monList && summonedSet.size) {
          let hiddenCount = 0;
          for (let idx = 0; idx < monList.length; idx += 1) {
            if (monList[idx]?.instance_id && summonedSet.has(monList[idx].instance_id)) {
              monList[idx] = null;
              hiddenCount += 1;
            }
          }
          if (nextDeckCount && hiddenCount > 0 && typeof nextDeckCount[ev.controllerSide] === 'number') {
            nextDeckCount[ev.controllerSide] += hiddenCount;
          }
        }
      });

      unseenKunaiChains.forEach((ev) => {
        // Giữ nguyên ATK cũ của quái thú đồng minh để phát hiệu ứng xiềng xích đối thủ trước, rồi mới tăng +500 ATK
        if (!ev.equipTargetInstanceId || ev.preBoostAtk == null) return;
        const monList = nextField[ev.side]?.mon;
        if (!monList) return;
        const idx = monList.findIndex((c) => c?.instance_id === ev.equipTargetInstanceId);
        if (idx >= 0 && monList[idx]) {
          monList[idx] = {
            ...monList[idx],
            atk: ev.preBoostAtk
          };
        }
      });

      unseenDangerousMachines.forEach((ev) => {
        const oppSide = ev.side === 'me' ? 'opp' : 'me';
        const affectedSet = new Set(ev.affectedInstanceIds || []);
        if (ev.outcome === 'mill' && affectedSet.size) {
          if (nextGrave?.[oppSide]) {
            const removed = nextGrave[oppSide].filter((c) => c && affectedSet.has(c.instance_id));
            nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || !affectedSet.has(c.instance_id));
            if (nextDeck?.[oppSide] && removed.length) {
              nextDeck[oppSide].push(...removed);
            }
            if (nextDeckCount && typeof nextDeckCount[oppSide] === 'number') {
              nextDeckCount[oppSide] += removed.length;
            }
          }
        } else if (ev.outcome === 'discard' && affectedSet.size) {
          if (nextGrave?.[oppSide]) {
            const removed = nextGrave[oppSide].filter((c) => c && affectedSet.has(c.instance_id));
            nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || !affectedSet.has(c.instance_id));
            if (nextHand?.[oppSide] && removed.length) {
              if (oppSide === 'me') {
                nextHand.me.push(...removed);
              } else {
                for (let k = 0; k < removed.length; k += 1) {
                  nextHand.opp.push({ id: `opp-hand-hold-${ev.seq}-${k}`, faceDown: true });
                }
              }
            }
          }
        } else if (ev.outcome === 'draw_self') {
          const drawSide = ev.side;
          const count = Math.max(affectedSet.size, 2);
          if (nextHand?.[drawSide]) {
            if (drawSide === 'me' && affectedSet.size) {
              nextHand.me = nextHand.me.filter((c) => !c || !affectedSet.has(c.instance_id));
            } else {
              nextHand[drawSide] = nextHand[drawSide].slice(0, Math.max(0, nextHand[drawSide].length - count));
            }
          }
          if (nextDeck?.[drawSide]) {
            for (let k = 0; k < count; k += 1) {
              nextDeck[drawSide].push({ id: `${drawSide}-deck-hold-${ev.seq}-${k}`, faceDown: true });
            }
          }
          if (nextDeckCount && typeof nextDeckCount[drawSide] === 'number') {
            nextDeckCount[drawSide] += count;
          }
        } else if (ev.outcome === 'draw_opp') {
          const count = Math.max(affectedSet.size, 1);
          if (nextHand?.[oppSide]) {
            if (oppSide === 'me' && affectedSet.size) {
              nextHand.me = nextHand.me.filter((c) => !c || !affectedSet.has(c.instance_id));
            } else {
              nextHand[oppSide] = nextHand[oppSide].slice(0, Math.max(0, nextHand[oppSide].length - count));
            }
          }
          if (nextDeck?.[oppSide]) {
            for (let k = 0; k < count; k += 1) {
              nextDeck[oppSide].push({ id: `${oppSide}-deck-hold-${ev.seq}-${k}`, faceDown: true });
            }
          }
          if (nextDeckCount && typeof nextDeckCount[oppSide] === 'number') {
            nextDeckCount[oppSide] += count;
          }
        } else if (
          (ev.outcome === 'destroy_monster' || ev.outcome === 'destroy_spell_trap')
          && ev.affectedZoneKind
          && Number.isInteger(ev.affectedZoneIndex)
          && affectedSet.size
        ) {
          const prevZoneList = currentDisplayedGame?.field?.[oppSide]?.[ev.affectedZoneKind];
          const prevCard = prevZoneList?.[ev.affectedZoneIndex] || null;
          if (prevCard && affectedSet.has(prevCard.instance_id)) {
            if (ev.affectedZoneKind === 'fieldZone') {
              nextField[oppSide] = {
                ...nextField[oppSide],
                fieldZone: [prevCard]
              };
            } else if (nextField[oppSide]?.[ev.affectedZoneKind]) {
              nextField[oppSide][ev.affectedZoneKind][ev.affectedZoneIndex] = prevCard;
            }
            if (nextGrave?.[oppSide]) {
              nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || !affectedSet.has(c.instance_id));
            }
          }
        }
      });

      // Giữ nguyên LP trước khi Người Đá Dung Nham / Mưa Ân Huệ phát sáng trong Giai đoạn Chờ
      unseenStandbyLps.forEach((ev) => {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        if (nextLp && ev.lpBefore != null) {
          nextLp[ownerSide] = currentDisplayedGame?.lp?.[ownerSide] ?? ev.lpBefore;
        }
        if (targetGame.over && !currentDisplayedGame?.over && !targetGame.exodiaWinner) {
          holdOverForGiantGerm = true;
        }
      });

      // Giữ nguyên toàn bộ bài bị Năng Lượng Hủy Diệt phá hủy + lá Phép nguồn trên sân để bắn tia 3D trước khi nổ đồng loạt
      unseenDarkBurningMagic.forEach((ev) => {
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const allDestroyedIds = new Set([
          ...(ev.destroyedMonsterIds || []),
          ...(ev.destroyedStIds || []),
          ...(ev.destroyedFieldIds || [])
        ]);
        ['mon', 'st', 'fieldZone'].forEach((zoneKey) => {
          const prevList = currentDisplayedGame?.field?.[oppSide]?.[zoneKey] || [];
          const nextList = nextField[oppSide]?.[zoneKey];
          if (!Array.isArray(nextList)) return;
          prevList.forEach((prevCard, idx) => {
            if (prevCard?.instance_id && allDestroyedIds.has(prevCard.instance_id) && !nextList[idx]) {
              nextList[idx] = { ...prevCard, _motion: undefined };
            }
          });
        });
        if (nextGrave?.[oppSide] && allDestroyedIds.size) {
          nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || !allDestroyedIds.has(c.instance_id));
        }
        if (nextField[ownerSide]?.mon) {
          const prevOwnerMon = currentDisplayedGame?.field?.[ownerSide]?.mon || [];
          nextField[ownerSide].mon = nextField[ownerSide].mon.map((card) => {
            if (!card?.instance_id) return card;
            const prevMon = prevOwnerMon.find((c) => c?.instance_id === card.instance_id);
            if (!prevMon) return card;
            return { ...card, atk: prevMon.atk, def: prevMon.def };
          });
        }
        if (nextField[ownerSide]?.st) {
          const prevSt = currentDisplayedGame?.field?.[ownerSide]?.st || [];
          prevSt.forEach((prevStCard, stIdx) => {
            if (!prevStCard?.instance_id || nextField[ownerSide].st[stIdx]) return;
            const attachedId = prevStCard.target_instance_id || prevStCard.equipped_to;
            if (
              prevStCard.instance_id === ev.sourceInstanceId
              || (attachedId && allDestroyedIds.has(attachedId))
            ) {
              nextField[ownerSide].st[stIdx] = { ...prevStCard, _motion: undefined };
              if (nextGrave?.[ownerSide]) {
                nextGrave[ownerSide] = nextGrave[ownerSide].filter(
                  (c) => !c || c.instance_id !== prevStCard.instance_id
                );
              }
            }
          });
        }
      });

      // Giữ nguyên quái thú địch, lá Khóa gắn lên chúng và lá Đạn Pháo Rồng Trắng để bắn Tia Sáng Xanh Hủy Diệt 3D trước khi nổ
      unseenBurstStreams.forEach((ev) => {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const destroyedSet = new Set(ev.destroyedMonsterIds || []);
        const prevOppMon = currentDisplayedGame?.field?.[oppSide]?.mon || [];
        if (nextField[oppSide]?.mon) {
          prevOppMon.forEach((prevCard, idx) => {
            if (!prevCard?.instance_id || !destroyedSet.has(prevCard.instance_id)) return;
            if (!nextField[oppSide].mon[idx]) {
              nextField[oppSide].mon[idx] = { ...prevCard, _motion: undefined };
              if (nextGrave?.[oppSide]) {
                nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || c.instance_id !== prevCard.instance_id);
              }
            }
          });
        }
        // Giữ nguyên trạng thái chưa khóa tấn công của Rồng Trắng Mắt Xanh trước khi bắn
        const prevOwnerMon = currentDisplayedGame?.field?.[ownerSide]?.mon || [];
        if (nextField[ownerSide]?.mon) {
          nextField[ownerSide].mon = nextField[ownerSide].mon.map((monCard) => {
            if (!monCard?.instance_id) return monCard;
            const prevMon = prevOwnerMon.find((c) => c?.instance_id === monCard.instance_id);
            return prevMon ? { ...monCard, cannotAttackTurn: prevMon.cannotAttackTurn } : monCard;
          });
        }
        if (nextField[ownerSide]?.st) {
          const prevOwnerSt = currentDisplayedGame?.field?.[ownerSide]?.st || [];
          prevOwnerSt.forEach((prevStCard, idx) => {
            if (!prevStCard?.instance_id) return;
            const attachedId = prevStCard.target_instance_id || prevStCard.equipped_to;
            const shouldHold = prevStCard.instance_id === ev.sourceInstanceId
              || (attachedId && destroyedSet.has(attachedId));
            if (shouldHold && !nextField[ownerSide].st[idx]) {
              nextField[ownerSide].st[idx] = { ...prevStCard, _motion: undefined };
              if (nextGrave?.[ownerSide]) {
                nextGrave[ownerSide] = nextGrave[ownerSide].filter((c) => !c || c.instance_id !== prevStCard.instance_id);
              }
            }
          });
        }
      });

      // Giữ nguyên hình dạng gốc của Rồng Vô Tính trước khi chiếu tia sáng và biến đổi 3D
      unseenCloneDragonCopies.forEach((ev) => {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const prevMonList = currentDisplayedGame?.field?.[ownerSide]?.mon || [];
        const prevClone = prevMonList.find((c) => c?.instance_id === ev.sourceInstanceId)
          || (ev.sourceZoneIndex >= 0 ? prevMonList[ev.sourceZoneIndex] : null);
        if (prevClone && nextField[ownerSide]?.mon) {
          const targetIdx = nextField[ownerSide].mon.findIndex(
            (c) => c?.instance_id === ev.sourceInstanceId
          );
          if (targetIdx >= 0) {
            nextField[ownerSide].mon[targetIdx] = { ...prevClone, _motion: undefined };
          }
        }
      });

      // Giữ nguyên mục tiêu của Ngàn Lưỡi Dao Găm trên sân để phóng hàng ngàn lưỡi dao 3D trước khi nổ
      unseenThousandKnives.forEach((ev) => {
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const zoneIdx = ev.targetZoneIndex;
        const prevTarget = currentDisplayedGame?.field?.[oppSide]?.mon?.[zoneIdx]
          || (currentDisplayedGame?.field?.[oppSide]?.mon || []).find(
            (c) => c?.instance_id === ev.targetInstanceId
          );
        if (prevTarget && nextField[oppSide]?.mon && zoneIdx >= 0 && zoneIdx < nextField[oppSide].mon.length) {
          nextField[oppSide].mon[zoneIdx] = { ...prevTarget, _motion: undefined };
          if (nextGrave?.[oppSide]) {
            nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || c.instance_id !== ev.targetInstanceId);
          }
        }
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        if (ev.sourceInstanceId && nextField[ownerSide]?.st) {
          const prevStList = currentDisplayedGame?.field?.[ownerSide]?.st || [];
          const prevSpellIdx = prevStList.findIndex((c) => c?.instance_id === ev.sourceInstanceId);
          if (prevSpellIdx >= 0 && !nextField[ownerSide].st[prevSpellIdx]) {
            nextField[ownerSide].st[prevSpellIdx] = { ...prevStList[prevSpellIdx], _motion: undefined };
            if (nextGrave?.[ownerSide]) {
              nextGrave[ownerSide] = nextGrave[ownerSide].filter((c) => !c || c.instance_id !== ev.sourceInstanceId);
            }
          }
        }
      });

      // Giữ nguyên mục tiêu duy nhất bị Ryko tự động phá hủy + 3 lá mill để chạy đúng trình tự:
      // Ryko triệu hồi xong -> phát sáng -> phát nổ lá đối thủ -> gửi lần lượt 3 lá vào Mộ
      unseenRykoAutos.forEach((ev) => {
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const zoneKind = ev.targetZoneKind === 'field' ? 'fieldZone' : (ev.targetZoneKind === 'st' ? 'st' : 'mon');
        const zoneIdx = ev.targetZoneKind === 'field' ? 0 : ev.targetZoneIndex;
        const prevTarget = currentDisplayedGame?.field?.[oppSide]?.[zoneKind]?.[zoneIdx];
        if (prevTarget && prevTarget.instance_id === ev.targetInstanceId && nextField[oppSide]?.[zoneKind]) {
          nextField[oppSide][zoneKind][zoneIdx] = { ...prevTarget, _motion: undefined };
          if (nextGrave?.[oppSide]) {
            nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || c.instance_id !== ev.targetInstanceId);
          }
        }
        const millEvents = getMillEventsBetweenStages(currentDisplayedGame, targetGame)
          .filter((m) => m.side === oppSide);
        if (millEvents.length && nextGrave?.[oppSide]) {
          const heldMillIds = new Set(millEvents.map((m) => m.card?.instance_id).filter(Boolean));
          nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || !heldMillIds.has(c.instance_id));
          if (nextDeckCount && Number.isFinite(currentDisplayedGame?.deckCount?.[oppSide])) {
            nextDeckCount[oppSide] = currentDisplayedGame.deckCount[oppSide];
          }
          if (nextDeck?.[oppSide] && Array.isArray(currentDisplayedGame?.deck?.[oppSide])) {
            nextDeck[oppSide] = currentDisplayedGame.deck[oppSide].slice();
          }
        }
      });

      // Giữ nguyên lá Rồng Trắng Mắt Xanh Thể Rắn (và các lá bị phá hủy trước đó nếu afterDestruction=true) trên sân
      // cho tới khi animation theo đúng trình tự chạy xong (đồng bộ cả 2 màn hình PvP & AI)
      if (targetGame?.chain?.status !== 'open') {
        unseenSolidDragonReturns.forEach((ev) => {
          const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
          const oppSide = ownerSide === 'me' ? 'opp' : 'me';
          const slotIdx = Number.isInteger(ev.sourceZoneIndex) ? ev.sourceZoneIndex : 0;
          const prevCard = currentDisplayedGame?.field?.[ownerSide]?.mon?.[slotIdx] || ev.card;
          if (prevCard && nextField[ownerSide]?.mon) {
            nextField[ownerSide].mon[slotIdx] = { ...prevCard, _motion: undefined };
          }
          if (ev.afterDestruction && currentDisplayedGame?.field) {
            const targetOwnerGraveIds = new Set(
              (targetGame?.grave?.[ownerSide] || []).map((c) => c?.instance_id).filter(Boolean)
            );
            const targetOppGraveIds = new Set(
              (targetGame?.grave?.[oppSide] || []).map((c) => c?.instance_id).filter(Boolean)
            );
            const heldOwnerIds = new Set();
            (currentDisplayedGame.field[ownerSide]?.mon || []).forEach((c, idx) => {
              if (!c?.instance_id || c.instance_id === ev.sourceInstanceId) return;
              if (targetOwnerGraveIds.has(c.instance_id) && nextField[ownerSide]?.mon) {
                nextField[ownerSide].mon[idx] = { ...c, _motion: undefined };
                heldOwnerIds.add(c.instance_id);
              }
            });
            const heldOppIds = new Set();
            (currentDisplayedGame.field[oppSide]?.st || []).forEach((c, idx) => {
              if (!c?.instance_id) return;
              if (targetOppGraveIds.has(c.instance_id) && nextField[oppSide]?.st) {
                nextField[oppSide].st[idx] = { ...c, _motion: undefined };
                heldOppIds.add(c.instance_id);
              }
            });
            if (heldOwnerIds.size && nextGrave?.[ownerSide]) {
              nextGrave[ownerSide] = nextGrave[ownerSide].filter((c) => !c || !heldOwnerIds.has(c.instance_id));
            }
            if (heldOppIds.size && nextGrave?.[oppSide]) {
              nextGrave[oppSide] = nextGrave[oppSide].filter((c) => !c || !heldOppIds.has(c.instance_id));
            }
          }
        });
      }

      return {
        ...targetGame,
        busy: true,
        field: nextField,
        ...(nextHand ? { hand: nextHand } : {}),
        ...(nextDeck ? { deck: nextDeck } : {}),
        ...(nextLp ? { lp: nextLp } : {}),
        ...(nextDeckCount ? { deckCount: nextDeckCount } : {}),
        ...(holdOverForGiantGerm ? { over: false, winner: null } : {}),
        ...(nextGrave ? { grave: nextGrave } : {})
      };
    };

    const playPendingGiantGermEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastGiantGermEvents || [])
        .filter((entry) => entry?.seq > (lastHandledGiantGermSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledGiantGermSeqRef) {
        lastHandledGiantGermSeqRef.current = events[events.length - 1].seq;
      }
      let workingGame = currentDisplayedGame || targetGame;

      for (const ev of events) {
        // Bước 2: Phát hiệu ứng trừ 500 LP đối thủ ngay sau khi Virus Khổng Lồ vào Mộ
        const damagedSide = ev.damagedSide || 'opp';
        const nextLpAfterBurn = {
          ...(workingGame?.lp || targetGame?.lp || {}),
          [damagedSide]: ev.lpAfter != null
            ? ev.lpAfter
            : Math.max(0, (workingGame?.lp?.[damagedSide] ?? targetGame?.lp?.[damagedSide] ?? 0) - (ev.damage || 0))
        };
        if ((ev.damage || 0) > 0) {
          playDuelSfx('attack_impact.mp3', 0.92);
          const lpFrameEl = wrapRef.current?.querySelector(`[data-js="pinfo-${damagedSide}"]`);
          if (lpFrameEl && typeof lpFrameEl.animate === 'function') {
            lpFrameEl.animate([
              { transform: 'translate3d(0, 0, 0)', filter: 'brightness(1)' },
              { transform: 'translate3d(-7px, 0, 0)', filter: 'brightness(1.45) drop-shadow(0 0 14px rgba(255, 72, 92, 0.85))', offset: 0.2 },
              { transform: 'translate3d(7px, 0, 0)', filter: 'brightness(1.35) drop-shadow(0 0 12px rgba(255, 72, 92, 0.75))', offset: 0.45 },
              { transform: 'translate3d(-4px, 0, 0)', filter: 'brightness(1.15)', offset: 0.7 },
              { transform: 'translate3d(0, 0, 0)', filter: 'brightness(1)' }
            ], {
              duration: 420,
              easing: 'ease-out'
            });
          }
        }
        const burnGame = maskExodiaOutcomeForVideo({
          ...workingGame,
          busy: true,
          lp: nextLpAfterBurn
        });
        syncDisplayedGame(burnGame);
        workingGame = burnGame;
        await new Promise((resolve) => {
          window.setTimeout(resolve, 580);
        });

        // Bước 3: Ngay sau khi trừ điểm xong, triệu hồi toàn bộ Virus Khổng Lồ còn lại trong Bộ bài ở thế Phòng thủ ngửa
        const summonedIds = Array.isArray(ev.summonedInstanceIds) ? ev.summonedInstanceIds : [];
        if (summonedIds.length > 0 && !targetGame?.over) {
          const summonedSet = new Set(summonedIds);
          const targetMonList = targetGame?.field?.[ev.controllerSide]?.mon || [];
          const nextMonList = (workingGame?.field?.[ev.controllerSide]?.mon || []).slice();
          const stamp = Date.now();
          let summonedAny = false;
          for (let idx = 0; idx < targetMonList.length; idx += 1) {
            const card = targetMonList[idx];
            if (card?.instance_id && summonedSet.has(card.instance_id)) {
              nextMonList[idx] = {
                ...card,
                faceDown: false,
                position: 'defense',
                _motion: `${card.instance_id}-giant-germ-${stamp}-${idx}-summon`
              };
              summonedAny = true;
            }
          }
          if (summonedAny) {
            const summonGame = maskExodiaOutcomeForVideo({
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [ev.controllerSide]: {
                  ...workingGame.field[ev.controllerSide],
                  mon: nextMonList
                }
              },
              ...(targetGame.deckCount ? { deckCount: { ...targetGame.deckCount } } : {})
            });
            syncDisplayedGame(summonGame);
            workingGame = summonGame;
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100);
            });
          }
        }
      }

      return workingGame;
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

        // Chỉ phá hủy & đưa Hồi Sinh Quái Thú (Monster Reborn) vào Mộ SAU KHI quái thú được hồi sinh đã lên sân.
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

    const playPendingKunaiChainEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastKunaiChainEvents || [])
        .filter((entry) => entry?.seq > (lastHandledKunaiChainSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledKunaiChainSeqRef) {
        lastHandledKunaiChainSeqRef.current = events[events.length - 1].seq;
      }
      let workingGame = currentDisplayedGame || targetGame;

      for (const ev of events) {
        // Nhịp 1: Đợi animation xiềng xích quấn khóa quái thú đối thủ hiển thị rõ trước
        if (ev.attackerInstanceId) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, 680);
          });
        }
        // Nhịp 2: Sau đó mới tăng +500 ATK cho quái thú đồng minh đã chọn
        if (ev.equipTargetInstanceId && ev.postBoostAtk != null) {
          const side = ev.side === 'opp' ? 'opp' : 'me';
          const curMonList = (workingGame?.field?.[side]?.mon || []).slice();
          const idx = curMonList.findIndex((c) => c?.instance_id === ev.equipTargetInstanceId);
          if (idx >= 0 && curMonList[idx]) {
            curMonList[idx] = {
              ...curMonList[idx],
              atk: ev.postBoostAtk
            };
            const boostedGame = maskExodiaOutcomeForVideo({
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [side]: {
                  ...workingGame.field[side],
                  mon: curMonList
                }
              }
            });
            syncDisplayedGame(boostedGame);
            workingGame = boostedGame;
            await new Promise((resolve) => {
              window.setTimeout(resolve, 650);
            });
          }
        }
      }

      return workingGame;
    };

    const playPendingMirrorSpellEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastMirrorSpellEvents || [])
        .filter((entry) => entry?.seq > (lastHandledMirrorSpellSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame || targetGame;
      if (lastHandledMirrorSpellSeqRef) {
        lastHandledMirrorSpellSeqRef.current = Math.max(
          lastHandledMirrorSpellSeqRef.current || 0,
          events[events.length - 1].seq
        );
      }
      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        if (!ev?.spellCard) continue;
        const side = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = side === 'me' ? 'opp' : 'me';
        const nextSt = [...(workingGame.field?.[side]?.st || [])];
        const nextFieldZone = [...(workingGame.field?.[side]?.fieldZone || [null])];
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
          ...workingGame,
          busy: true,
          pendingDecision: null,
          pendingEffect: null,
          effectMode: null,
          selectedTargets: [],
          field: {
            ...workingGame.field,
            [side]: {
              ...workingGame.field?.[side],
              st: nextSt,
              fieldZone: nextFieldZone
            }
          },
          grave: {
            ...workingGame.grave,
            [side]: removedTrap
              ? [...(workingGame.grave?.[side] || []), { ...removedTrap, faceDown: false }]
              : (workingGame.grave?.[side] || []),
            [oppSide]: (workingGame.grave?.[oppSide] || []).filter(
              (c) => c?.instance_id !== ev.spellInstanceId
            )
          }
        };
        syncDisplayedGame(stageGame);
        workingGame = stageGame;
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
      }
      return workingGame;
    };

    const playPendingGraveRevealEvents = async (
      targetGame,
      currentDisplayedGame,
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
      if (!events.length) return currentDisplayedGame || targetGame;
      if (lastHandledGraveRevealSeqRef) {
        lastHandledGraveRevealSeqRef.current = Math.max(
          lastHandledGraveRevealSeqRef.current || 0,
          events[events.length - 1].seq
        );
      }
      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        if (!ev?.card) continue;
        if (ev.operation !== 'banish') {
          const side = ev.side === 'opp' ? 'opp' : 'me';
          const prevGrave = Array.isArray(workingGame?.grave?.[side]) ? workingGame.grave[side] : [];
          const alreadyInGrave = prevGrave.some((c) => c?.instance_id === ev.instanceId);
          const graveEnteredStage = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [side]: {
                ...workingGame.field?.[side],
                mon: (workingGame.field?.[side]?.mon || []).map((c) =>
                  c?.instance_id === ev.instanceId ? null : c
                )
              }
            },
            grave: {
              ...workingGame.grave,
              [side]: alreadyInGrave
                ? prevGrave
                : [...prevGrave, { ...ev.card, faceDown: false }]
            }
          };
          syncDisplayedGame(graveEnteredStage);
          workingGame = graveEnteredStage;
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
      return workingGame;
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
                const live = getDisplayedGame() || previousGame;
                if (!live?.field?.[side]?.mon) return;
                syncDisplayedGame({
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
                });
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

    const playPendingStandbyLpEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastStandbyLpEvents || [])
        .filter((entry) => entry?.seq > (lastHandledStandbyLpSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledStandbyLpSeqRef) {
        lastHandledStandbyLpSeqRef.current = Math.max(
          lastHandledStandbyLpSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const listKey = ev.zoneKind === 'mon' ? 'mon' : 'st';
        const cards = workingGame?.field?.[ownerSide]?.[listKey] || [];
        const foundIdx = ev.sourceInstanceId
          ? cards.findIndex((c) => c?.instance_id === ev.sourceInstanceId)
          : -1;
        const zoneIdx = foundIdx >= 0 ? foundIdx : ev.zoneIndex;
        const zoneEl = zoneIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-${listKey}-${zoneIdx}"]`)
          : null;
        if (zoneEl) {
          try {
            await playDuelEffectActivationGlow(zoneEl, 520);
          } catch (error) {
            console.error('Không thể phát sáng hiệu ứng Giai đoạn Chờ:', error);
          }
        }
        const nextLpVal = ev.lpAfter != null
          ? ev.lpAfter
          : Math.max(0, (workingGame?.lp?.[ownerSide] ?? 0) + (ev.lpDelta || 0));
        const lpUpdatedGame = {
          ...workingGame,
          busy: true,
          lp: {
            ...(workingGame?.lp || targetGame?.lp || {}),
            [ownerSide]: nextLpVal
          },
          ...(nextLpVal <= 0 && targetGame?.over ? { over: true, winner: targetGame.winner } : {})
        };
        syncDisplayedGame(lpUpdatedGame);
        workingGame = lpUpdatedGame;
        await new Promise((resolve) => window.setTimeout(resolve, 460));
      }
      return workingGame;
    };

    const playPendingRykoAutoEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastRykoAutoEvents || [])
        .filter((entry) => entry?.seq > (lastHandledRykoAutoSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledRykoAutoSeqRef) {
        lastHandledRykoAutoSeqRef.current = Math.max(
          lastHandledRykoAutoSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const ownerMon = workingGame?.field?.[ownerSide]?.mon || [];
        const foundRykoIdx = ev.sourceInstanceId
          ? ownerMon.findIndex((c) => c?.instance_id === ev.sourceInstanceId)
          : -1;
        const rykoSlot = foundRykoIdx >= 0 ? foundRykoIdx : ev.sourceZoneIndex;
        // Chờ animation triệu hồi Ryko hoàn tất rồi mới phát sáng
        await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 120));

        const rykoZoneEl = rykoSlot >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${rykoSlot}"]`)
          : null;
        if (rykoZoneEl) {
          try {
            await playDuelEffectActivationGlow(rykoZoneEl, 520);
          } catch (error) {
            console.error('Không thể phát sáng Ryko:', error);
          }
        }

        // Phát nổ lá duy nhất trên sân đối thủ
        const zoneKind = ev.targetZoneKind === 'field' ? 'fieldZone' : (ev.targetZoneKind === 'st' ? 'st' : 'mon');
        const zoneAttr = ev.targetZoneKind === 'field' ? 'field' : (ev.targetZoneKind === 'st' ? 'st' : 'mon');
        const zoneIdx = ev.targetZoneKind === 'field' ? 0 : ev.targetZoneIndex;
        const targetZoneEl = boardRef.current?.querySelector(`[data-zone="${oppSide}-${zoneAttr}-${zoneIdx}"]`);
        const targetCard = workingGame?.field?.[oppSide]?.[zoneKind]?.[zoneIdx];
        if (targetZoneEl && targetCard) {
          setBurstingDestructionIds([targetCard.instance_id]);
          try {
            await playDuelDestructionMotion({
              destroyedZones: [targetZoneEl],
              board: boardRef.current
            });
          } catch (error) {
            console.error('Không thể phát nổ mục tiêu của Ryko:', error);
          }
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);

          const updatedZoneList = (workingGame.field[oppSide][zoneKind] || []).map((c, idx) => (
            (c?.instance_id === targetCard.instance_id || idx === zoneIdx) ? null : c
          ));
          const revealedRykoTarget = (targetGame?.grave?.[oppSide] || []).find(
            (c) => c?.instance_id === targetCard.instance_id
          ) || targetCard;
          const existingOppGraveIds = new Set((workingGame.grave?.[oppSide] || []).map((c) => c?.instance_id));
          const afterDestroyGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [oppSide]: {
                ...workingGame.field[oppSide],
                [zoneKind]: updatedZoneList
              }
            },
            grave: {
              ...workingGame.grave,
              [oppSide]: [
                ...(workingGame.grave?.[oppSide] || []),
                ...(!existingOppGraveIds.has(revealedRykoTarget.instance_id)
                  ? [{ ...revealedRykoTarget, faceDown: false }]
                  : [])
              ]
            }
          };
          syncDisplayedGame(afterDestroyGame);
          workingGame = afterDestroyGame;
          await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
        }

        // Sau khi mục tiêu phát nổ vào Mộ, gửi lần lượt 3 lá trên cùng Bộ bài đối thủ vào Mộ (cập nhật ngay từng lá)
        const millEvents = getMillEventsBetweenStages(workingGame, targetGame)
          .filter((m) => m.side === oppSide && m.card?.instance_id !== ev.targetInstanceId);
        for (const millEvent of millEvents) {
          try {
            await playDuelSingleMillCardMotion(oppSide, DUEL_MILL_DURATION_MS);
          } catch {
            // bỏ qua lỗi animation mill
          }
          workingGame = applySingleMilledCard(workingGame, millEvent);
          syncDisplayedGame({ ...workingGame, busy: true });
        }
      }
      return workingGame;
    };

    if (typeof window !== 'undefined' && !window.__duel3dShatterWarmupScheduled) {
      window.__duel3dShatterWarmupScheduled = true;
      // Chỉ pre-warm hiệu ứng nổ bài 3D (trận nào cũng dùng) sau khi rút xong 5 lá mở màn
      window.setTimeout(() => {
        const run = () => { warmupCardShatter3dRenderer().catch(() => {}); };
        if (typeof window.requestIdleCallback === 'function') {
          window.requestIdleCallback(run, { timeout: 2000 });
        } else {
          run();
        }
      }, 2500);
    }
    const playPendingThousandKnivesEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastThousandKnivesEvents || [])
        .filter((entry) => entry?.seq > (lastHandledThousandKnivesSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledThousandKnivesSeqRef) {
        lastHandledThousandKnivesSeqRef.current = Math.max(
          lastHandledThousandKnivesSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const oppMon = workingGame?.field?.[oppSide]?.mon || [];
        const foundIdx = ev.targetInstanceId
          ? oppMon.findIndex((c) => c?.instance_id === ev.targetInstanceId)
          : -1;
        const zoneIdx = foundIdx >= 0 ? foundIdx : ev.targetZoneIndex;
        const targetCard = oppMon[zoneIdx] || null;
        const targetZoneEl = zoneIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-${zoneIdx}"]`)
          : null;

        const ownerSt = workingGame?.field?.[ownerSide]?.st || [];
        const sourceStIdx = ev.sourceInstanceId
          ? ownerSt.findIndex((c) => c?.instance_id === ev.sourceInstanceId)
          : -1;
        const sourceZoneEl = sourceStIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${sourceStIdx}"]`)
          : null;

        let destructionPromise = Promise.resolve();
        const triggerImpactDestruction = () => {
          if (!targetCard || !targetZoneEl) return;
          setBurstingDestructionIds([targetCard.instance_id]);
          destructionPromise = (async () => {
            // Bước 1: Quái thú mục tiêu phát nổ vào Mộ ngay khi chạm lưỡi dao
            try {
              await playDuelDestructionMotion({
                destroyedZones: [targetZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy mục tiêu bởi Ngàn Lưỡi Dao Găm:', error);
            } finally {
              hideDestroyedZones([targetZoneEl]);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);

            const nextOppMon = (workingGame.field?.[oppSide]?.mon || []).map((c, idx) => (
              (c?.instance_id === targetCard.instance_id || idx === zoneIdx) ? null : c
            ));
            const revealedTargetInGrave = (targetGame?.grave?.[oppSide] || []).find(
              (c) => c?.instance_id === targetCard.instance_id
            ) || targetCard;
            const existingOppGraveIds = new Set(
              (workingGame.grave?.[oppSide] || []).map((c) => c?.instance_id)
            );
            const afterTargetDestroyedGame = {
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [oppSide]: {
                  ...workingGame.field[oppSide],
                  mon: nextOppMon
                }
              },
              grave: {
                ...workingGame.grave,
                [oppSide]: [
                  ...(workingGame.grave?.[oppSide] || []),
                  ...(!existingOppGraveIds.has(revealedTargetInGrave.instance_id)
                    ? [{ ...revealedTargetInGrave, faceDown: false }]
                    : [])
                ]
              }
            };
            syncDisplayedGame(afterTargetDestroyedGame);
            workingGame = afterTargetDestroyedGame;
          })();
        };

        try {
          await playThousandKnivesMotion({
            targetZoneEl,
            sourceZoneEl,
            onImpact: triggerImpactDestruction
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng 3D Ngàn Lưỡi Dao Găm:', error);
          triggerImpactDestruction();
        }
        await destructionPromise;

        // Bước 2: Sau khi quái thú mục tiêu đã nổ vào Mộ, lá phép nguồn Ngàn Lưỡi Dao Găm mới phát nổ vào Mộ sau cùng
        if (ev.sourceInstanceId) {
          const curOwnerSt = workingGame?.field?.[ownerSide]?.st || [];
          const curSpellIdx = curOwnerSt.findIndex((c) => c?.instance_id === ev.sourceInstanceId);
          const curSourceZoneEl = curSpellIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${curSpellIdx}"]`)
            : sourceZoneEl;
          if (curSourceZoneEl) {
            setBurstingDestructionIds([ev.sourceInstanceId]);
            try {
              await playDuelDestructionMotion({
                destroyedZones: [curSourceZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ lá Ngàn Lưỡi Dao Găm vào Mộ:', error);
            } finally {
              hideDestroyedZones([curSourceZoneEl]);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
          const nextOwnerSt = (workingGame.field?.[ownerSide]?.st || []).map((c) => (
            c?.instance_id === ev.sourceInstanceId ? null : c
          ));
          const revealedSpellInGrave = (targetGame?.grave?.[ownerSide] || []).find(
            (c) => c?.instance_id === ev.sourceInstanceId
          ) || (curSpellIdx >= 0 ? curOwnerSt[curSpellIdx] : null);
          const existingOwnerGraveIds = new Set(
            (workingGame.grave?.[ownerSide] || []).map((c) => c?.instance_id)
          );
          const afterSpellDestroyedGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                st: nextOwnerSt
              }
            },
            grave: {
              ...workingGame.grave,
              [ownerSide]: [
                ...(workingGame.grave?.[ownerSide] || []),
                ...(revealedSpellInGrave && !existingOwnerGraveIds.has(revealedSpellInGrave.instance_id)
                  ? [{ ...revealedSpellInGrave, faceDown: false }]
                  : [])
              ]
            }
          };
          syncDisplayedGame(afterSpellDestroyedGame);
          workingGame = afterSpellDestroyedGame;
        }
        await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      }
      return workingGame;
    };

    const playPendingDarkBurningMagicEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastDarkBurningMagicEvents || [])
        .filter((entry) => entry?.seq > (lastHandledDarkBurningMagicSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledDarkBurningMagicSeqRef) {
        lastHandledDarkBurningMagicSeqRef.current = Math.max(
          lastHandledDarkBurningMagicSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const ownerMon = workingGame?.field?.[ownerSide]?.mon || [];
        const dmIdx = ev.dmInstanceId
          ? ownerMon.findIndex((c) => c?.instance_id === ev.dmInstanceId)
          : ev.dmZoneIndex;
        const dmgIdx = ev.dmgInstanceId
          ? ownerMon.findIndex((c) => c?.instance_id === ev.dmgInstanceId)
          : ev.dmgZoneIndex;
        const dmZoneEl = dmIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${dmIdx}"]`)
          : null;
        const dmgZoneEl = dmgIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${dmgIdx}"]`)
          : null;
        const targetAreaEl = boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-2"]`)
          || boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-0"]`)
          || null;

        const allDestroyedIds = new Set([
          ...(ev.destroyedMonsterIds || []),
          ...(ev.destroyedStIds || []),
          ...(ev.destroyedFieldIds || [])
        ]);

        const destroyedZones = [];
        const destroyedCardIds = [];
        ['mon', 'st', 'fieldZone'].forEach((zoneKey) => {
          (workingGame?.field?.[oppSide]?.[zoneKey] || []).forEach((card, idx) => {
            if (!card?.instance_id || !allDestroyedIds.has(card.instance_id)) return;
            const zoneEl = zoneKey === 'fieldZone'
              ? boardRef.current?.querySelector(`[data-field-zone="${oppSide}"]`)
              : boardRef.current?.querySelector(`[data-zone="${oppSide}-${zoneKey}-${idx}"]`);
            if (zoneEl) destroyedZones.push(zoneEl);
            destroyedCardIds.push(card.instance_id);
          });
        });

        let destructionPromise = Promise.resolve();
        const triggerBoardWipe = () => {
          if (!destroyedZones.length) return;
          setBurstingDestructionIds(destroyedCardIds);
          destructionPromise = (async () => {
            // Kiểu B: Toàn bộ quái thú + Phép/Bẫy đối thủ nổ CÙNG LÚC ngay khi tia chạm sân địch
            try {
              await playDuelDestructionMotion({
                destroyedZones,
                board: boardRef.current,
                simultaneous: true
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ bởi Năng Lượng Hủy Diệt:', error);
            } finally {
              hideDestroyedZones(destroyedZones);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);

            const existingOppGraveIds = new Set(
              (workingGame.grave?.[oppSide] || []).map((c) => c?.instance_id)
            );
            const revealedDestroyed = (targetGame?.grave?.[oppSide] || []).filter(
              (c) => c?.instance_id && allDestroyedIds.has(c.instance_id) && !existingOppGraveIds.has(c.instance_id)
            );
            const targetOwnerMon = targetGame?.field?.[ownerSide]?.mon || [];
            const syncedOwnerMon = (workingGame.field?.[ownerSide]?.mon || []).map((c) => {
              if (!c?.instance_id) return c;
              const finalMon = targetOwnerMon.find((m) => m?.instance_id === c.instance_id);
              return finalMon ? { ...c, atk: finalMon.atk, def: finalMon.def } : c;
            });
            const afterOppWipe = {
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [ownerSide]: {
                  ...workingGame.field[ownerSide],
                  mon: syncedOwnerMon
                },
                [oppSide]: {
                  ...workingGame.field[oppSide],
                  mon: (workingGame.field?.[oppSide]?.mon || []).map((c) => (
                    c?.instance_id && allDestroyedIds.has(c.instance_id) ? null : c
                  )),
                  st: (workingGame.field?.[oppSide]?.st || []).map((c) => (
                    c?.instance_id && allDestroyedIds.has(c.instance_id) ? null : c
                  )),
                  fieldZone: (workingGame.field?.[oppSide]?.fieldZone || []).map((c) => (
                    c?.instance_id && allDestroyedIds.has(c.instance_id) ? null : c
                  ))
                }
              },
              grave: {
                ...workingGame.grave,
                [oppSide]: [
                  ...(workingGame.grave?.[oppSide] || []),
                  ...revealedDestroyed.map((c) => ({ ...c, faceDown: false }))
                ]
              }
            };
            syncDisplayedGame(afterOppWipe);
            workingGame = afterOppWipe;
          })();
        };

        try {
          await playDarkBurningMagicMotion({
            dmZoneEl,
            dmgZoneEl,
            targetAreaEl,
            targetSide: oppSide,
            onImpact: triggerBoardWipe
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng 3D Năng Lượng Hủy Diệt:', error);
          triggerBoardWipe();
        }
        await destructionPromise;

        // Bước 2: Các lá Khóa/Trang bị bên sân bạn gắn vào quái thú địch vừa bị phá hủy sẽ phát nổ vào Mộ TRƯỚC
        const freedLockCards = [];
        (workingGame?.field?.[ownerSide]?.st || []).forEach((stCard, stIdx) => {
          if (!stCard?.instance_id || stCard.instance_id === ev.sourceInstanceId) return;
          const attachedId = stCard.target_instance_id || stCard.equipped_to;
          if (!attachedId || !allDestroyedIds.has(attachedId)) return;
          const stillInTarget = (targetGame?.field?.[ownerSide]?.st || []).some(
            (c) => c?.instance_id === stCard.instance_id
          );
          if (stillInTarget) return;
          const zoneEl = boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${stIdx}"]`);
          freedLockCards.push({ card: stCard, zoneEl });
        });
        if (freedLockCards.length) {
          const freedIds = freedLockCards.map((entry) => entry.card.instance_id);
          const freedIdSet = new Set(freedIds);
          const freedZones = freedLockCards.map((entry) => entry.zoneEl).filter(Boolean);
          if (freedZones.length) {
            setBurstingDestructionIds(freedIds);
            try {
              await playDuelDestructionMotion({
                destroyedZones: freedZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ lá Khóa sau Năng Lượng Hủy Diệt:', error);
            } finally {
              hideDestroyedZones(freedZones);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
          const existingOwnerGraveIds = new Set(
            (workingGame.grave?.[ownerSide] || []).map((c) => c?.instance_id)
          );
          const revealedLocks = freedIds
            .filter((id) => !existingOwnerGraveIds.has(id))
            .map((id) => (
              (targetGame?.grave?.[ownerSide] || []).find((c) => c?.instance_id === id)
              || freedLockCards.find((entry) => entry.card.instance_id === id)?.card
            ))
            .filter(Boolean)
            .map((c) => ({ ...c, faceDown: false }));
          const afterLocks = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                st: (workingGame.field?.[ownerSide]?.st || []).map((c) => (
                  c?.instance_id && freedIdSet.has(c.instance_id) ? null : c
                ))
              }
            },
            grave: {
              ...workingGame.grave,
              [ownerSide]: [
                ...(workingGame.grave?.[ownerSide] || []),
                ...revealedLocks
              ]
            }
          };
          syncDisplayedGame(afterLocks);
          workingGame = afterLocks;
        }

        // Bước 3 (sau cùng): Lá phép nguồn Năng Lượng Hủy Diệt phát nổ vào Mộ sau cùng
        if (ev.sourceInstanceId) {
          const curOwnerSt = workingGame?.field?.[ownerSide]?.st || [];
          const curSpellIdx = curOwnerSt.findIndex((c) => c?.instance_id === ev.sourceInstanceId);
          const curSourceZoneEl = curSpellIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${curSpellIdx}"]`)
            : null;
          if (curSourceZoneEl) {
            setBurstingDestructionIds([ev.sourceInstanceId]);
            try {
              await playDuelDestructionMotion({
                destroyedZones: [curSourceZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ lá Năng Lượng Hủy Diệt vào Mộ:', error);
            } finally {
              hideDestroyedZones([curSourceZoneEl]);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
          const revealedSpell = (targetGame?.grave?.[ownerSide] || []).find(
            (c) => c?.instance_id === ev.sourceInstanceId
          ) || (curSpellIdx >= 0 ? curOwnerSt[curSpellIdx] : null);
          const existingOwnerGraveIds = new Set(
            (workingGame.grave?.[ownerSide] || []).map((c) => c?.instance_id)
          );
          const afterSpell = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                st: (workingGame.field?.[ownerSide]?.st || []).map((c) => (
                  c?.instance_id === ev.sourceInstanceId ? null : c
                ))
              }
            },
            grave: {
              ...workingGame.grave,
              [ownerSide]: [
                ...(workingGame.grave?.[ownerSide] || []),
                ...(revealedSpell && !existingOwnerGraveIds.has(revealedSpell.instance_id)
                  ? [{ ...revealedSpell, faceDown: false }]
                  : [])
              ]
            }
          };
          syncDisplayedGame(afterSpell);
          workingGame = afterSpell;
        }
        await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      }
      return workingGame;
    };

    const playPendingCloneDragonCopyEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastCloneDragonCopyEvents || [])
        .filter((entry) => entry?.seq > (lastHandledCloneDragonCopySeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledCloneDragonCopySeqRef) {
        lastHandledCloneDragonCopySeqRef.current = Math.max(
          lastHandledCloneDragonCopySeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const targetSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const ownerMon = workingGame?.field?.[ownerSide]?.mon || [];
        const targetMon = workingGame?.field?.[targetSide]?.mon || [];
        const srcIdx = ev.sourceInstanceId
          ? ownerMon.findIndex((c) => c?.instance_id === ev.sourceInstanceId)
          : ev.sourceZoneIndex;
        const dstIdx = ev.targetInstanceId
          ? targetMon.findIndex((c) => c?.instance_id === ev.targetInstanceId)
          : ev.targetZoneIndex;
        const sourceEl = srcIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${srcIdx}"]`)
          : null;
        const targetEl = dstIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${targetSide}-mon-${dstIdx}"]`)
          : null;

        const transformedCard = (targetGame?.field?.[ownerSide]?.mon || []).find(
          (c) => c?.instance_id === ev.sourceInstanceId
        );
        const applyMorphCard = () => {
          if (!transformedCard) return;
          const morphedGame = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                mon: (workingGame.field?.[ownerSide]?.mon || []).map((c) => (
                  c?.instance_id === ev.sourceInstanceId
                    ? { ...transformedCard, _motion: undefined }
                    : c
                ))
              }
            }
          };
          syncDisplayedGame(morphedGame);
          workingGame = morphedGame;
        };

        try {
          await playCloneDragonMorphMotion({
            sourceEl,
            targetEl,
            onMorphMidpoint: applyMorphCard
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng biến hình Rồng Vô Tính:', error);
          applyMorphCard();
        }
        await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      }
      return workingGame;
    };

    const playPendingBurstStreamEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastBurstStreamEvents || [])
        .filter((entry) => entry?.seq > (lastHandledBurstStreamSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledBurstStreamSeqRef) {
        lastHandledBurstStreamSeqRef.current = Math.max(
          lastHandledBurstStreamSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const ownerMon = workingGame?.field?.[ownerSide]?.mon || [];
        const beIdx = ev.blueEyesInstanceId
          ? ownerMon.findIndex((c) => c?.instance_id === ev.blueEyesInstanceId)
          : ev.blueEyesZoneIndex;
        const blueEyesZoneEl = beIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${beIdx}"]`)
          : null;
        const targetAreaEl = boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-2"]`)
          || boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-0"]`)
          || null;

        const destroyedSet = new Set(ev.destroyedMonsterIds || []);
        const destroyedZones = [];
        const destroyedCardIds = [];
        (workingGame?.field?.[oppSide]?.mon || []).forEach((card, idx) => {
          if (!card?.instance_id || !destroyedSet.has(card.instance_id)) return;
          const zoneEl = boardRef.current?.querySelector(`[data-zone="${oppSide}-mon-${idx}"]`);
          if (zoneEl) destroyedZones.push(zoneEl);
          destroyedCardIds.push(card.instance_id);
        });

        let destructionPromise = Promise.resolve();
        const triggerMonsterWipe = () => {
          if (!destroyedZones.length) return;
          setBurstingDestructionIds(destroyedCardIds);
          destructionPromise = (async () => {
            try {
              await playDuelDestructionMotion({
                destroyedZones,
                board: boardRef.current,
                simultaneous: true
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ bởi Đạn Pháo Rồng Trắng:', error);
            } finally {
              hideDestroyedZones(destroyedZones);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);

            const existingOppGraveIds = new Set(
              (workingGame.grave?.[oppSide] || []).map((c) => c?.instance_id)
            );
            const revealedDestroyed = (targetGame?.grave?.[oppSide] || []).filter(
              (c) => c?.instance_id && destroyedSet.has(c.instance_id) && !existingOppGraveIds.has(c.instance_id)
            );
            const afterOppWipe = {
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [oppSide]: {
                  ...workingGame.field[oppSide],
                  mon: (workingGame.field?.[oppSide]?.mon || []).map((c) => (
                    c?.instance_id && destroyedSet.has(c.instance_id) ? null : c
                  ))
                }
              },
              grave: {
                ...workingGame.grave,
                [oppSide]: [
                  ...(workingGame.grave?.[oppSide] || []),
                  ...revealedDestroyed.map((c) => ({ ...c, faceDown: false }))
                ]
              }
            };
            syncDisplayedGame(afterOppWipe);
            workingGame = afterOppWipe;
          })();
        };

        try {
          await playBurstStreamMotion({
            blueEyesZoneEl,
            targetAreaEl,
            onImpact: triggerMonsterWipe
          });
        } catch (error) {
          console.error('Không thể phát hiệu ứng 3D Đạn Pháo Rồng Trắng:', error);
          triggerMonsterWipe();
        }
        await destructionPromise;

        // Bước 2: Các lá Khóa/Trang bị bên sân bạn gắn vào quái thú địch vừa bị phá hủy sẽ nổ vào Mộ trước
        const freedLockCards = [];
        (workingGame?.field?.[ownerSide]?.st || []).forEach((stCard, stIdx) => {
          if (!stCard?.instance_id || stCard.instance_id === ev.sourceInstanceId) return;
          const attachedId = stCard.target_instance_id || stCard.equipped_to;
          if (!attachedId || !destroyedSet.has(attachedId)) return;
          const stillInTarget = (targetGame?.field?.[ownerSide]?.st || []).some(
            (c) => c?.instance_id === stCard.instance_id
          );
          if (stillInTarget) return;
          const zoneEl = boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${stIdx}"]`);
          freedLockCards.push({ card: stCard, zoneEl });
        });
        if (freedLockCards.length) {
          const freedIds = freedLockCards.map((entry) => entry.card.instance_id);
          const freedIdSet = new Set(freedIds);
          const freedZones = freedLockCards.map((entry) => entry.zoneEl).filter(Boolean);
          if (freedZones.length) {
            setBurstingDestructionIds(freedIds);
            try {
              await playDuelDestructionMotion({
                destroyedZones: freedZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ lá Khóa sau Đạn Pháo Rồng Trắng:', error);
            } finally {
              hideDestroyedZones(freedZones);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
          const existingOwnerGraveIds = new Set(
            (workingGame.grave?.[ownerSide] || []).map((c) => c?.instance_id)
          );
          const revealedLocks = freedIds
            .filter((id) => !existingOwnerGraveIds.has(id))
            .map((id) => (
              (targetGame?.grave?.[ownerSide] || []).find((c) => c?.instance_id === id)
              || freedLockCards.find((entry) => entry.card.instance_id === id)?.card
            ))
            .filter(Boolean)
            .map((c) => ({ ...c, faceDown: false }));
          const afterLocks = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                st: (workingGame.field?.[ownerSide]?.st || []).map((c) => (
                  c?.instance_id && freedIdSet.has(c.instance_id) ? null : c
                ))
              }
            },
            grave: {
              ...workingGame.grave,
              [ownerSide]: [
                ...(workingGame.grave?.[ownerSide] || []),
                ...revealedLocks
              ]
            }
          };
          syncDisplayedGame(afterLocks);
          workingGame = afterLocks;
        }

        // Bước 3 (sau cùng): Lá phép nguồn Đạn Pháo Rồng Trắng nổ vào Mộ sau cùng + cập nhật trạng thái Rồng Trắng Mắt Xanh
        if (ev.sourceInstanceId) {
          const curOwnerSt = workingGame?.field?.[ownerSide]?.st || [];
          const curSpellIdx = curOwnerSt.findIndex((c) => c?.instance_id === ev.sourceInstanceId);
          const curSourceZoneEl = curSpellIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${curSpellIdx}"]`)
            : null;
          if (curSourceZoneEl) {
            setBurstingDestructionIds([ev.sourceInstanceId]);
            try {
              await playDuelDestructionMotion({
                destroyedZones: [curSourceZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng nổ lá Đạn Pháo Rồng Trắng vào Mộ:', error);
            } finally {
              hideDestroyedZones([curSourceZoneEl]);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
          const revealedSpell = (targetGame?.grave?.[ownerSide] || []).find(
            (c) => c?.instance_id === ev.sourceInstanceId
          ) || (curSpellIdx >= 0 ? curOwnerSt[curSpellIdx] : null);
          const existingOwnerGraveIds = new Set(
            (workingGame.grave?.[ownerSide] || []).map((c) => c?.instance_id)
          );
          const targetOwnerMon = targetGame?.field?.[ownerSide]?.mon || [];
          const syncedOwnerMon = (workingGame.field?.[ownerSide]?.mon || []).map((c) => {
            if (!c?.instance_id) return c;
            const finalMon = targetOwnerMon.find((m) => m?.instance_id === c.instance_id);
            return finalMon ? { ...c, cannotAttackTurn: finalMon.cannotAttackTurn } : c;
          });
          const afterSpell = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                mon: syncedOwnerMon,
                st: (workingGame.field?.[ownerSide]?.st || []).map((c) => (
                  c?.instance_id === ev.sourceInstanceId ? null : c
                ))
              }
            },
            grave: {
              ...workingGame.grave,
              [ownerSide]: [
                ...(workingGame.grave?.[ownerSide] || []),
                ...(revealedSpell && !existingOwnerGraveIds.has(revealedSpell.instance_id)
                  ? [{ ...revealedSpell, faceDown: false }]
                  : [])
              ]
            }
          };
          syncDisplayedGame(afterSpell);
          workingGame = afterSpell;
        }
        await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
      }
      return workingGame;
    };

    const playPendingDangerousMachineEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastDangerousMachineEvents || [])
        .filter((entry) => entry?.seq > (lastHandledDangerousMachineSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledDangerousMachineSeqRef) {
        lastHandledDangerousMachineSeqRef.current = Math.max(
          lastHandledDangerousMachineSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ownerSide === 'me' ? 'opp' : 'me';
        const stList = workingGame?.field?.[ownerSide]?.st || [];
        const machineIdx = ev.sourceInstanceId
          ? stList.findIndex((c) => c?.instance_id === ev.sourceInstanceId)
          : ev.zoneIndex;
        const machineZoneEl = machineIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-st-${machineIdx}"]`)
          : null;

        // Bước 1 + Pre-warm Bước 2 song song: trong lúc lá bài phát sáng 620ms,
        // khởi tạo & compile WebGL model 3D ngầm sẵn để vừa tắt sáng là vụ nổ bùng ra ngay 0ms trễ!
        const preparedPromise = prepareDangerousMachineType6Motion({
          roll: ev.roll,
          outcome: ev.outcome
        }).catch((error) => {
          console.error('Không thể chuẩn bị hiệu ứng 3D Cỗ Máy Nguy Hiểm Loại 6:', error);
          return null;
        });

        if (machineZoneEl) {
          try {
            await playDuelEffectActivationGlow(machineZoneEl, 620);
          } catch (error) {
            console.error('Không thể phát sáng Cỗ Máy Nguy Hiểm Loại 6:', error);
          }
        }

        // Bước 2: Phát ngay model 3D cỗ máy Type-6 (đã pre-warm sẵn trong lúc lá bài phát sáng)
        const prepared = await preparedPromise;
        if (prepared) {
          try {
            await prepared.play();
          } catch (error) {
            console.error('Không thể phát hiệu ứng 3D Cỗ Máy Nguy Hiểm Loại 6:', error);
          }
        }

        // Chờ 0.5 giây sau khi cỗ máy nổ biến mất rồi mới kích hoạt hiệu ứng tiếp theo
        await new Promise((resolve) => {
          window.setTimeout(resolve, 500);
        });

        // Bước 3: Áp dụng hiệu ứng đúng theo số đã dừng
        const affectedSet = new Set(ev.affectedInstanceIds || []);
        if (ev.outcome === 'mill' && affectedSet.size) {
          await animateMillTransition(workingGame, targetGame, [ownerSide], workingGame);
          const nextState = {
            ...workingGame,
            busy: true,
            deck: targetGame.deck,
            deckCount: targetGame.deckCount,
            grave: targetGame.grave
          };
          syncDisplayedGame(nextState);
          workingGame = nextState;
        } else if (ev.outcome === 'discard' && affectedSet.size) {
          let discardEl = null;
          if (oppSide === 'me') {
            const handIdx = (workingGame?.hand?.me || []).findIndex((c) => c && affectedSet.has(c.instance_id));
            if (handIdx >= 0) {
              discardEl = wrapRef.current?.querySelector(`[data-js="hand-me"] [data-hand="${handIdx}"]`);
            }
          } else {
            const oppCards = Array.from(
              wrapRef.current?.querySelectorAll('[data-js="hand-opp"] .hand__opponent-list .card') || []
            );
            discardEl = oppCards.length ? oppCards[oppCards.length - 1] : null;
          }
          if (discardEl) {
            try {
              await createDuelHandDiscardMotion([discardEl], oppSide, { direct: true })();
            } catch (error) {
              console.error('Không thể phát hiệu ứng bỏ bài của Cỗ Máy Nguy Hiểm Loại 6:', error);
            }
          }
          const nextState = {
            ...workingGame,
            busy: true,
            hand: targetGame.hand,
            grave: targetGame.grave
          };
          syncDisplayedGame(nextState);
          workingGame = nextState;
        } else if (ev.outcome === 'draw_self' || ev.outcome === 'draw_opp') {
          const drawSide = ev.outcome === 'draw_self' ? ownerSide : oppSide;
          const drawnCount = ev.outcome === 'draw_self' ? 2 : 1;
          const prevLen = workingGame?.hand?.[drawSide]?.length || 0;
          const nextHandForSide = (targetGame.hand?.[drawSide] || []).map((card, idx) => {
            if (!card) return card;
            const isNewlyDrawn = drawSide === 'me' && affectedSet.size
              ? affectedSet.has(card.instance_id)
              : idx >= prevLen;
            if (!isNewlyDrawn) return card;
            const drawOrder = Math.max(0, idx - prevLen);
            return {
              ...card,
              _motion: `${card.instance_id || `${drawSide}-dm-${ev.seq}-${idx}`}-${Date.now()}-draw`,
              _motionDelay: drawOrder * DUEL_DRAW_STAGGER_MS
            };
          });
          const nextState = {
            ...workingGame,
            busy: true,
            hand: {
              ...workingGame.hand,
              [drawSide]: nextHandForSide
            },
            deck: targetGame.deck,
            deckCount: targetGame.deckCount
          };
          syncDisplayedGame(nextState);
          workingGame = nextState;
          await new Promise((resolve) => {
            window.setTimeout(resolve, getDrawSequenceDuration(drawnCount) + 120);
          });
        } else if (
          (ev.outcome === 'destroy_monster' || ev.outcome === 'destroy_spell_trap')
          && ev.affectedZoneKind
          && Number.isInteger(ev.affectedZoneIndex)
          && affectedSet.size
        ) {
          const targetZoneEl = ev.affectedZoneKind === 'fieldZone'
            ? boardRef.current?.querySelector(`[data-field-zone="${oppSide}"]`)
            : boardRef.current?.querySelector(`[data-zone="${oppSide}-${ev.affectedZoneKind}-${ev.affectedZoneIndex}"]`);
          if (targetZoneEl) {
            setBurstingDestructionIds(Array.from(affectedSet));
            try {
              await playDuelDestructionMotion({
                destroyedZones: [targetZoneEl],
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy của Cỗ Máy Nguy Hiểm Loại 6:', error);
            } finally {
              hideDestroyedZones([targetZoneEl]);
            }
          }
          const nextField = {
            ...workingGame.field,
            [oppSide]: {
              ...workingGame.field[oppSide],
              mon: (targetGame.field?.[oppSide]?.mon || []).slice(),
              st: (targetGame.field?.[oppSide]?.st || []).slice(),
              fieldZone: (targetGame.field?.[oppSide]?.fieldZone || []).slice()
            }
          };
          const nextState = {
            ...workingGame,
            busy: true,
            field: nextField,
            grave: targetGame.grave
          };
          syncDisplayedGame(nextState);
          workingGame = nextState;
          setBurstingDestructionIds([]);
          setDestroyedFieldIds([]);
        }
      }
      return workingGame;
    };

    const playPendingSolidDragonNegateEvents = async (targetGame, currentDisplayedGame) => {
      const events = (targetGame?.lastSolidDragonNegateEvents || [])
        .filter((entry) => entry?.seq > (lastHandledSolidDragonNegateSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledSolidDragonNegateSeqRef) {
        lastHandledSolidDragonNegateSeqRef.current = Math.max(
          lastHandledSolidDragonNegateSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      const workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        if (ev.autoTriggered) {
          // Trường hợp 1 quái thú đối thủ (tự động không mở popup) hoặc AI:
          // chờ hoàn tất animation triệu hồi rồi phát sáng Rồng Trắng Mắt Xanh Thể Rắn trước khi giật tia sáng xanh
          const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
          const ownerMon = workingGame?.field?.[ownerSide]?.mon || [];
          let srcIdx = ev.sourceInstanceId
            ? ownerMon.findIndex((c) => c?.instance_id === ev.sourceInstanceId)
            : -1;
          if (srcIdx < 0 && Number.isInteger(ev.sourceZoneIndex)) {
            srcIdx = ev.sourceZoneIndex;
          }
          await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 100));
          const sourceZoneEl = srcIdx >= 0
            ? boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${srcIdx}"]`)
            : null;
          if (sourceZoneEl) {
            try {
              await playDuelEffectActivationGlow(sourceZoneEl, 620);
            } catch (error) {
              console.error('Không thể phát sáng Rồng Trắng Mắt Xanh Thể Rắn:', error);
            }
          }
        }
        const targetSide = ev.targetSide === 'me' ? 'me' : 'opp';
        const monList = workingGame?.field?.[targetSide]?.mon || [];
        let targetIdx = ev.targetInstanceId
          ? monList.findIndex((c) => c?.instance_id === ev.targetInstanceId)
          : -1;
        if (targetIdx < 0 && Number.isInteger(ev.targetZoneIndex)) {
          targetIdx = ev.targetZoneIndex;
        }
        const targetZoneEl = targetIdx >= 0
          ? boardRef.current?.querySelector(`[data-zone="${targetSide}-mon-${targetIdx}"]`)
          : null;
        if (targetZoneEl) {
          try {
            await playSolidDragonBlueBeamMotion(targetZoneEl);
          } catch (error) {
            console.error('Không thể phát tia sáng xanh Rồng Trắng Mắt Xanh Thể Rắn:', error);
          }
        }
      }
      return workingGame;
    };

    const playPendingSolidDragonReturnEvents = async (targetGame, currentDisplayedGame) => {
      if (targetGame?.chain?.status === 'open') return currentDisplayedGame;
      const events = (targetGame?.lastSolidDragonReturnEvents || [])
        .filter((entry) => entry?.seq > (lastHandledSolidDragonReturnSeqRef?.current || 0))
        .sort((a, b) => a.seq - b.seq);
      if (!events.length) return currentDisplayedGame;

      if (lastHandledSolidDragonReturnSeqRef) {
        lastHandledSolidDragonReturnSeqRef.current = Math.max(
          lastHandledSolidDragonReturnSeqRef.current,
          ...events.map((entry) => entry.seq)
        );
      }

      let workingGame = currentDisplayedGame || targetGame;
      for (const ev of events) {
        const ownerSide = ev.side === 'opp' ? 'opp' : 'me';
        const oppSide = ownerSide === 'me' ? 'opp' : 'me';
        const currentMon = workingGame?.field?.[ownerSide]?.mon || [];
        const foundSlotIdx = currentMon.findIndex(
          (c) => c?.instance_id && c.instance_id === ev.sourceInstanceId
        );
        const slotIdx = foundSlotIdx >= 0
          ? foundSlotIdx
          : (Number.isInteger(ev.sourceZoneIndex) ? ev.sourceZoneIndex : 0);
        const hasSourceOnField = foundSlotIdx >= 0;
        if (!hasSourceOnField && ev.card && workingGame?.field?.[ownerSide]) {
          // Tạm đặt lại lá Rồng Trắng Mắt Xanh Thể Rắn vào đúng ô trên sân để phát animation bay về Bộ bài
          const restoredMon = currentMon.slice();
          while (restoredMon.length <= slotIdx) restoredMon.push(null);
          restoredMon[slotIdx] = { ...ev.card, _motion: undefined };
          const restoreState = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                mon: restoredMon
              }
            }
          };
          syncDisplayedGame(restoreState);
          workingGame = restoreState;
          await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
        }

        // Bước 1 (chỉ khi afterDestruction=true): đồng bộ 2 nhịp phát nổ trên cả màn hình đối thủ (PvP/AI)
        // Bước 1a: Các quái thú khác bị phá hủy nổ vào Mộ TRƯỚC -> Bước 1b: Lá Phép/Bẫy đối thủ nổ vào Mộ SAU
        if (ev.afterDestruction && workingGame?.field) {
          const targetOwnerGraveIds = new Set(
            (targetGame?.grave?.[ownerSide] || []).map((c) => c?.instance_id).filter(Boolean)
          );
          const targetOppGraveIds = new Set(
            (targetGame?.grave?.[oppSide] || []).map((c) => c?.instance_id).filter(Boolean)
          );
          const otherOwnerMonDestroyedIdxs = [];
          const otherOwnerMonDestroyedCards = [];
          (workingGame.field[ownerSide]?.mon || []).forEach((c, idx) => {
            if (!c?.instance_id || c.instance_id === ev.sourceInstanceId) return;
            if (targetOwnerGraveIds.has(c.instance_id)) {
              otherOwnerMonDestroyedIdxs.push(idx);
              otherOwnerMonDestroyedCards.push(c);
            }
          });
          const oppStDestroyedIdxs = [];
          const oppStDestroyedCards = [];
          (workingGame.field[oppSide]?.st || []).forEach((c, idx) => {
            if (!c?.instance_id) return;
            if (targetOppGraveIds.has(c.instance_id)) {
              oppStDestroyedIdxs.push(idx);
              oppStDestroyedCards.push(c);
            }
          });
          const otherOwnerMonZones = otherOwnerMonDestroyedIdxs
            .map((idx) => boardRef.current?.querySelector(`[data-zone="${ownerSide}-mon-${idx}"]`))
            .filter(Boolean);
          const oppStZones = oppStDestroyedIdxs
            .map((idx) => boardRef.current?.querySelector(`[data-zone="${oppSide}-st-${idx}"]`))
            .filter(Boolean);

          if (otherOwnerMonZones.length) {
            setBurstingDestructionIds(otherOwnerMonDestroyedCards.map((c) => c.instance_id));
            try {
              await playDuelDestructionMotion({
                destroyedZones: otherOwnerMonZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát nổ các quái thú bị phá hủy trước Thể Rắn:', error);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            const removedOwnerSet = new Set(otherOwnerMonDestroyedCards.map((c) => c.instance_id));
            const existingOwnerGraveIds = new Set((workingGame.grave?.[ownerSide] || []).map((c) => c?.instance_id));
            const afterMonstersState = {
              ...workingGame,
              busy: true,
              field: {
                ...workingGame.field,
                [ownerSide]: {
                  ...workingGame.field[ownerSide],
                  mon: (workingGame.field[ownerSide]?.mon || []).map((c) => (
                    c && removedOwnerSet.has(c.instance_id) ? null : c
                  ))
                }
              },
              grave: {
                ...workingGame.grave,
                [ownerSide]: [
                  ...(workingGame.grave?.[ownerSide] || []),
                  ...otherOwnerMonDestroyedCards.filter((c) => !existingOwnerGraveIds.has(c.instance_id))
                ]
              }
            };
            syncDisplayedGame(afterMonstersState);
            workingGame = afterMonstersState;
            await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
          }

          if (oppStZones.length) {
            setBurstingDestructionIds(oppStDestroyedCards.map((c) => c.instance_id));
            try {
              await playDuelDestructionMotion({
                destroyedZones: oppStZones,
                board: boardRef.current
              });
            } catch (error) {
              console.error('Không thể phát nổ lá phá hủy đối thủ trước Thể Rắn:', error);
            }
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
            const removedOppSet = new Set(oppStDestroyedCards.map((c) => c.instance_id));
            const existingOppGraveIds = new Set((workingGame.grave?.[oppSide] || []).map((c) => c?.instance_id));
            const afterOppStState = {
              ...workingGame,
              busy: true,
              chain: { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 },
              field: {
                ...workingGame.field,
                [oppSide]: {
                  ...workingGame.field[oppSide],
                  st: (workingGame.field[oppSide]?.st || []).map((c) => (
                    c && removedOppSet.has(c.instance_id) ? null : c
                  ))
                }
              },
              grave: {
                ...workingGame.grave,
                [oppSide]: [
                  ...(workingGame.grave?.[oppSide] || []),
                  ...oppStDestroyedCards.filter((c) => !existingOppGraveIds.has(c.instance_id))
                ]
              }
            };
            syncDisplayedGame(afterOppStState);
            workingGame = afterOppStState;
            await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
          }
        }

        let clearedFromField = false;
        const clearReturnedCardFromField = () => {
          if (clearedFromField || !workingGame?.field?.[ownerSide]) return;
          clearedFromField = true;
          const clearedMon = (workingGame.field[ownerSide].mon || []).map((c, idx) => (
            (c?.instance_id === ev.sourceInstanceId || idx === slotIdx) ? null : c
          ));
          const afterReturnState = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                mon: clearedMon
              }
            }
          };
          syncDisplayedGame(afterReturnState);
          workingGame = afterReturnState;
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
            console.error('Không thể phát animation bay về Bộ bài của Rồng Trắng Mắt Xanh Thể Rắn:', error);
          }
        }

        // Đảm bảo lá bài đã rời khỏi sân trước khi xáo Bộ bài (dự phòng khi không tìm thấy DOM)
        clearReturnedCardFromField();
        try {
          await playDuelDeckShuffleMotion(ownerSide);
        } catch {
          // bỏ qua lỗi animation xáo bài
        }

        // Sau khi xáo Bộ bài xong, triệu hồi Rồng Trắng Mắt Xanh mới từ targetGame lên sân
        const targetOwnerMon = targetGame?.field?.[ownerSide]?.mon || [];
        const hasNewSummonInTarget = targetOwnerMon.some(
          (c) => c?.instance_id && c.instance_id !== ev.sourceInstanceId
        );
        if (hasNewSummonInTarget && workingGame?.field?.[ownerSide]) {
          const prevMonIds = new Set(
            (workingGame.field[ownerSide].mon || [])
              .map((c) => c?.instance_id)
              .filter(Boolean)
          );
          const summonedMon = targetOwnerMon.map((c) => {
            if (!c?.instance_id || prevMonIds.has(c.instance_id)) return c;
            return {
              ...c,
              _motion: c._motion || `${c.instance_id}-${Date.now()}-summon`
            };
          });
          const afterSummonState = {
            ...workingGame,
            busy: true,
            field: {
              ...workingGame.field,
              [ownerSide]: {
                ...workingGame.field[ownerSide],
                mon: summonedMon
              }
            },
            deck: targetGame.deck || workingGame.deck,
            deckCount: targetGame.deckCount || workingGame.deckCount
          };
          syncDisplayedGame(afterSummonState);
          workingGame = afterSummonState;
          await new Promise((resolve) => window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 120));
        }
      }
      return workingGame;
    };

    const playPostResolutionNewEffects = async (targetGame, currentDisplayedGame) => {
      let workingGame = currentDisplayedGame || targetGame;
      workingGame = await playPendingGraveRevealEvents(targetGame, workingGame);
      workingGame = await playPendingKunaiChainEvents(targetGame, workingGame);
      workingGame = await playPendingGiantGermEvents(targetGame, workingGame);
      workingGame = await playPendingNibelungDrawEvents(targetGame, workingGame);
      workingGame = await playPendingStandbyLpEvents(targetGame, workingGame);
      workingGame = await playPendingDangerousMachineEvents(targetGame, workingGame);
      workingGame = await playPendingRykoAutoEvents(targetGame, workingGame);
      workingGame = await playPendingThousandKnivesEvents(targetGame, workingGame);
      workingGame = await playPendingDarkBurningMagicEvents(targetGame, workingGame);
      workingGame = await playPendingCloneDragonCopyEvents(targetGame, workingGame);
      workingGame = await playPendingBurstStreamEvents(targetGame, workingGame);
      workingGame = await playPendingSolidDragonReturnEvents(targetGame, workingGame);
      workingGame = await playPendingSolidDragonNegateEvents(targetGame, workingGame);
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

    const waitForActiveDuelAnimations = async (maxWaitMs = 1200) => {
      if (typeof document === 'undefined' || typeof document.getAnimations !== 'function') {
        return;
      }
      const rootEl = wrapRef.current || boardRef.current;
      if (!rootEl) return;
      const pending = document
        .getAnimations({ subtree: true })
        .filter((animation) => {
          if (!animation || animation.playState !== 'running') return false;
          const timing = animation.effect?.getComputedTiming?.();
          if (!timing || timing.iterations === Infinity) return false;
          const endTime = Number(timing.endTime);
          if (!Number.isFinite(endTime) || endTime <= 0) return false;
          const target = animation.effect?.target;
          if (!target || typeof rootEl.contains !== 'function') return false;
          return rootEl.contains(target);
        })
        .map((animation) => animation.finished.catch(() => {}));
      if (!pending.length) return;
      await Promise.race([
        Promise.allSettled(pending),
        new Promise((resolve) => {
          window.setTimeout(resolve, maxWaitMs);
        })
      ]);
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
      let lastArrowShownBattleKey = '';
      for (const [stageIndex, stage] of actionStages.entries()) {
        const isPvpStage = Boolean(stage.game?.mode === 'pvp' && !stage.game?.isReplay);
        const preloadTimeoutMs = isPvpStage ? 80 : 450;
        const preloadBatchTimeoutMs = isPvpStage ? 80 : 500;
        const unseenOppHandReveals = (stage.game?.lastHandRevealEvents || []).filter(
          (ev) => ev?.seq > (lastHandledHandRevealSeqRef?.current || 0)
            && ev.side === 'opp'
            && ev.card
        );
        if (unseenOppHandReveals.length) {
          if (lastHandledHandRevealSeqRef) {
            lastHandledHandRevealSeqRef.current = Math.max(
              lastHandledHandRevealSeqRef.current || 0,
              ...unseenOppHandReveals.map((ev) => ev.seq)
            );
          }
          for (const ev of unseenOppHandReveals) {
            await preloadCardArtworkImage(ev.card, preloadTimeoutMs);
            const oppCards = Array.from(
              wrapRef.current?.querySelectorAll('[data-js="hand-opp"] .hand__opponent-list .card') || []
            );
            const revealIdx = oppCards.length > 0 ? 0 : -1;
            const getOppCardEl = () => {
              const list = Array.from(
                wrapRef.current?.querySelectorAll('[data-js="hand-opp"] .hand__opponent-list .card') || []
              );
              return revealIdx >= 0 ? list[revealIdx] || null : null;
            };
            const oppElStart = getOppCardEl();
            if (oppElStart && typeof oppElStart.animate === 'function') {
              const activeAnims = [];
              try {
                const a1 = oppElStart.animate(
                  [
                    { transform: 'perspective(700px) rotateY(0deg)' },
                    { transform: 'perspective(700px) rotateY(90deg)' }
                  ],
                  { duration: 150, easing: 'ease-in', fill: 'forwards' }
                );
                activeAnims.push(a1);
                await a1.finished;
                setRevealedOppHandCard({ index: revealIdx, card: ev.card });
                await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
                const frontOppEl = getOppCardEl();
                if (frontOppEl && typeof frontOppEl.animate === 'function') {
                  const a2 = frontOppEl.animate(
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
                const frontOppEnd = getOppCardEl();
                if (frontOppEnd && typeof frontOppEnd.animate === 'function') {
                  const a3 = frontOppEnd.animate(
                    [
                      { transform: 'perspective(700px) rotateY(0deg)' },
                      { transform: 'perspective(700px) rotateY(90deg)' }
                    ],
                    { duration: 140, easing: 'ease-in', fill: 'forwards' }
                  );
                  activeAnims.push(a3);
                  await a3.finished;
                }
                setRevealedOppHandCard(null);
                await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
                const backOppEnd = getOppCardEl();
                if (backOppEnd && typeof backOppEnd.animate === 'function') {
                  const a4 = backOppEnd.animate(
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
                setRevealedOppHandCard(null);
              }
            }
          }
        }
        if (stage.type === 'abandon') {
          aiStagePreviousGame = stage.game;
          syncDisplayedGame({ ...stage.game, busy: false });
          break;
        }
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
          syncDisplayedGame({ ...preBuffGame, busy: true });
          await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
          await new Promise((resolve) => window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 100));
          const stZone = boardRef.current?.querySelector(
            `[data-zone="${unionEquipMatch.side}-st-${unionEquipMatch.stIndex}"]`
          );
          if (stZone) {
            try {
              await playDuelEffectActivationGlow(stZone, 620);
            } catch (error) {
              console.error('Không thể phát sáng trang bị Rồng Y / Xe Tăng Z:', error);
            }
          }
          syncDisplayedGame({ ...stage.game, busy: true });
          aiStagePreviousGame = stage.game;
          await new Promise((resolve) => window.setTimeout(resolve, 680));
          continue;
        }
        if (unionDetachMatch) {
          const unionId = unionDetachMatch.card.instance_id;
          const preDropBase = holdPreDestructionMonsterStats(stage.game, aiStagePreviousGame) || stage.game;
          syncDisplayedGame({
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
          });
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
          syncDisplayedGame(settledDetach);
          aiStagePreviousGame = settledDetach;
          await new Promise((resolve) => window.setTimeout(resolve, 680));
          continue;
        }
        let drawnStageOppHand = null;
        const isLastAiStage = stageIndex === actionStages.length - 1;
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
          syncDisplayedGame(phaseSyncedGame);
          aiStagePreviousGame = phaseSyncedGame;
        }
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
        const isAiAttackTrapStage = stage.type === 'trap' && Boolean(stage.attackerInstanceId);
        const isAiAttackResolution = (
          ['attack', 'attack_result'].includes(stage.type)
          && !alreadyRevealedInStage
        ) || isAiAttackReveal;
        if (
          (isAiAttackStage || isAiAttackTrapStage)
          && stage.attackerInstanceId
          && (!battleKey || lastArrowShownBattleKey !== battleKey)
          && (stage.game?.isReplay || (stageAttackerSide === 'opp' && stage.game?.mode !== 'pvp'))
        ) {
          if (battleKey) lastArrowShownBattleKey = battleKey;
          await showAttackDeclarationArrow({
            attackerSide: stageAttackerSide,
            attackerInstanceId: stage.attackerInstanceId,
            defenderInstanceId: stage.defenderInstanceId,
            sourceGame: stageBeforeTrapFlip,
            durationMs: 680
          });
        }
        if ((isAiAttackStage || isAiAttackTrapStage) && stage.game.chain?.status !== 'open') {
          setAiAttackArrow(null);
        }
        const stageRingPreTrigger = stageRingOfDefensePreTriggerResolution(
          stageBeforeTrapFlip,
          stage.game,
          lastHandledRingOfDefenseSeqRef.current
        );
        const stagePreRingGame = stageRingPreTrigger || stage.game;
        const isAttackLikeStage = ['attack', 'attack_reveal', 'attack_result'].includes(stage.type);
        const stageActivatedIds = new Set(
          [
            ...(activatedSourceIds || []),
            stage.sourceInstanceId,
            stage.game?.lastDiceRoll?.seq > lastHandledDiceSeqRef.current
              ? stage.game.lastDiceRoll.sourceInstanceId
              : null,
            lastHandledCoinSeqRef
              && stage.game?.lastCoinToss?.seq > lastHandledCoinSeqRef.current
              ? stage.game.lastCoinToss.sourceInstanceId
              : null
          ].filter((id) => typeof id === 'string' && id)
        );
        const deferredBondSetEntries = detectDeferredBondSetCards(
          stageBeforeTrapFlip,
          stage.game
        );
        const holdStageBondSets = (candidateGame) => (
          deferredBondSetEntries.length
            ? holdDeferredBondSetCards(candidateGame, deferredBondSetEntries)
            : candidateGame
        );
        const stageActivatedChainIds = new Set([
          ...(stage.game?.lastResolvedChain?.links || []).map((l) => l?.source_instance_id),
          ...(stage.game?.chain?.links || []).map((l) => l?.source_instance_id)
        ].filter(Boolean));
        const deferredStageCloningIds = ['me', 'opp'].flatMap((side) => {
          const hasNewCloneToken = (stage.game?.field?.[side]?.mon || []).some(
            (card) => (
              card?.instance_id
              && (card.id === 'token-clone' || card.is_token)
              && !(stageBeforeTrapFlip?.field?.[side]?.mon || []).some(
                (prev) => prev?.instance_id === card.instance_id
              )
            )
          );
          return (stageBeforeTrapFlip?.field?.[side]?.st || [])
            .filter((prevCard) => {
              if (!prevCard?.instance_id || !prevCard.faceDown) return false;
              const faceUpOnField = (stage.game?.field?.[side]?.st || []).find(
                (c) => c?.instance_id === prevCard.instance_id && !c.faceDown
              );
              if (faceUpOnField?.id === 't-cloning') return true;
              const inGrave = (stage.game?.grave?.[side] || []).find(
                (c) => c?.instance_id === prevCard.instance_id
              );
              if (inGrave?.id !== 't-cloning') return false;
              return hasNewCloneToken || stageActivatedChainIds.has(prevCard.instance_id);
            })
            .map((c) => c.instance_id);
        });
        const deferredStageCloneTokenIds = deferredStageCloningIds.length
          ? ['me', 'opp'].flatMap((side) =>
              (stage.game?.field?.[side]?.mon || [])
                .filter((card) => (
                  card?.instance_id
                  && (card.id === 'token-clone' || card.is_token)
                  && !(stageBeforeTrapFlip?.field?.[side]?.mon || []).some(
                    (prev) => prev?.instance_id === card.instance_id
                  )
                ))
                .map((card) => card.instance_id)
            )
          : [];
        const holdStageCloneTokensOnly = (candidateGame) => {
          if (!deferredStageCloneTokenIds.length || !candidateGame?.field) {
            return candidateGame;
          }
          const cloneTokenIdSet = new Set(deferredStageCloneTokenIds);
          return {
            ...candidateGame,
            field: {
              ...candidateGame.field,
              me: candidateGame.field.me
                ? {
                    ...candidateGame.field.me,
                    mon: (candidateGame.field.me.mon || []).map((card) => (
                      card?.instance_id && cloneTokenIdSet.has(card.instance_id) ? null : card
                    ))
                  }
                : candidateGame.field.me,
              opp: candidateGame.field.opp
                ? {
                    ...candidateGame.field.opp,
                    mon: (candidateGame.field.opp.mon || []).map((card) => (
                      card?.instance_id && cloneTokenIdSet.has(card.instance_id) ? null : card
                    ))
                  }
                : candidateGame.field.opp
            }
          };
        };
        const holdDeferredStageCloning = (candidateGame) => {
          if (!deferredStageCloningIds.length || !candidateGame?.field) {
            return candidateGame;
          }
          const cloningIdSet = new Set(deferredStageCloningIds);
          const withHiddenTokens = holdStageCloneTokensOnly(candidateGame);
          const holdSideSt = (side) => {
            const prevSt = stageBeforeTrapFlip?.field?.[side]?.st || [];
            return (withHiddenTokens.field?.[side]?.st || []).map((card, idx) => {
              const prevCard = prevSt[idx];
              if (
                prevCard?.instance_id
                && prevCard.faceDown
                && cloningIdSet.has(prevCard.instance_id)
              ) {
                return prevCard;
              }
              return card;
            });
          };
          return {
            ...withHiddenTokens,
            field: {
              ...withHiddenTokens.field,
              me: withHiddenTokens.field.me
                ? { ...withHiddenTokens.field.me, st: holdSideSt('me') }
                : withHiddenTokens.field.me,
              opp: withHiddenTokens.field.opp
                ? { ...withHiddenTokens.field.opp, st: holdSideSt('opp') }
                : withHiddenTokens.field.opp
            },
            grave: withHiddenTokens.grave
              ? {
                  ...withHiddenTokens.grave,
                  me: (withHiddenTokens.grave.me || []).filter(
                    (card) => !(card?.instance_id && cloningIdSet.has(card.instance_id))
                  ),
                  opp: (withHiddenTokens.grave.opp || []).filter(
                    (card) => !(card?.instance_id && cloningIdSet.has(card.instance_id))
                  )
                }
              : withHiddenTokens.grave
          };
        };
        const stageExcludedIds = new Set([
          ...(Array.isArray(stage.targetInstanceIds) ? stage.targetInstanceIds : []),
          ...deferredStageCloningIds
        ]);
        aiStagePreviousGame = await animateTrapFlipsBetweenGames(
          stageBeforeTrapFlip,
          stagePreRingGame,
          {
            activatedSourceIds: stageActivatedIds,
            excludedSourceIds: stageExcludedIds,
            allowGraveTrapFlip: isAiAttackResolution || isAttackLikeStage || allowGraveTrapFlipForAllStages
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
          const preFlipDefenderZone = revealedDefenderSide && revealedDefenderIndex >= 0
            ? boardRef.current?.querySelector(
              `[data-zone="${revealedDefenderSide}-mon-${revealedDefenderIndex}"]`
            )
            : null;
          if (prevDefenderFaceDown && revealedDefender && !revealedDefender.faceDown && preFlipDefenderZone) {
            try {
              await playDuelMonsterFlipMotion({
                card: revealedDefender,
                sourceZone: preFlipDefenderZone,
                toAttack: false,
                onFlipped: () => syncDisplayedGame(revealedStageGame)
              });
            } catch (error) {
              console.error('Không thể phát hiệu ứng lật quái thú bị tấn công:', error);
              syncDisplayedGame(revealedStageGame);
            }
          } else {
            syncDisplayedGame(revealedStageGame);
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
        const stageActorSide = stage.actorSide === 'me' ? 'me' : 'opp';
        const activatedCard = ['spell', 'effect'].includes(stage.type)
          ? getAiActivatedSpellTrap(aiStagePreviousGame, stage.game, stageActorSide)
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
            stageActorSide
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
          && (!isTrapCard(activatedCard.card) || activatedCard.card.id === 't-robbin-goblin' || activatedCard.card.id === 't-graverobber' || activatedCard.card.id === 't-dragon-capture-jar')
          && !equipSpellStage
          && !aiReloadStages
        )
          ? stage.game.field[stageActorSide].st.findIndex(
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
              : (
                Number.isInteger(stage.zoneIndex)
                && stage.zoneIndex >= 0
                && stage.zoneIndex < 5
                && !aiStagePreviousGame.field[stageActorSide].st[stage.zoneIndex]
              )
                ? stage.zoneIndex
                : aiStagePreviousGame.field[stageActorSide].st.findIndex((card) => !card)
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
          && !aiStagePreviousGame?.field?.[stageActorSide]?.fieldZone?.[0]
          && stage.game?.field?.[stageActorSide]?.fieldZone?.[0]
          && !stage.game.field[stageActorSide].fieldZone[0].faceDown
        );
        let aiSpellActivationZone = null;
        let aiFieldSpellActivated = false;
        let placedAiSpellMotion = null;
        if (existingAiFieldSpellPlaced) {
          const placedFieldCard = stage.game.field[stageActorSide].fieldZone[0];
          const fieldPlaceStage = holdOrichalcosMonstersStats(
            stagePreNewEffects(
              {
                ...aiStagePreviousGame,
                busy: true,
                hand: {
                  ...aiStagePreviousGame.hand,
                  [stageActorSide]: stageActorSide === 'me' && placedFieldCard?.instance_id
                    ? aiStagePreviousGame.hand[stageActorSide].filter(
                      (card) => card?.instance_id !== placedFieldCard.instance_id
                    )
                    : aiStagePreviousGame.hand[stageActorSide].slice(
                      0,
                      Math.max(0, aiStagePreviousGame.hand[stageActorSide].length - 1)
                    )
                },
                field: {
                  ...aiStagePreviousGame.field,
                  [stageActorSide]: {
                    ...aiStagePreviousGame.field[stageActorSide],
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
          await preloadCardArtworkImage(placedFieldCard, preloadTimeoutMs);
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
          const fieldZoneEl = boardRef.current?.querySelector(`[data-field-zone="${stageActorSide}"]`);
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
          const placedOppSt = aiStagePreviousGame.field[stageActorSide].st.slice();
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
                  [stageActorSide]: stageActorSide === 'me' && activatedCard.card?.instance_id
                    ? aiStagePreviousGame.hand[stageActorSide].filter(
                      (card) => card?.instance_id !== activatedCard.card.instance_id
                    )
                    : aiStagePreviousGame.hand[stageActorSide].slice(
                      0,
                      Math.max(0, aiStagePreviousGame.hand[stageActorSide].length - 1)
                    )
                },
                field: {
                  ...aiStagePreviousGame.field,
                  [stageActorSide]: {
                    ...aiStagePreviousGame.field[stageActorSide],
                    st: placedOppSt
                  }
                }
              },
              aiStagePreviousGame
            ),
            aiStagePreviousGame
          );
          await preloadCardArtworkImage(activatedCard.card, preloadTimeoutMs);
          syncDisplayedGame(aiSpellPlacementStage);
          aiStagePreviousGame = aiSpellPlacementStage;
          await new Promise((resolve) => {
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(resolve);
            });
          });
          const oppSpellZoneWrapper = boardRef.current?.querySelector(
            `[data-zone="${stageActorSide}-st-${aiHandSpellPlacementIndex}"]`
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
            syncDisplayedGame(shrinkStatDropStage);
            aiStagePreviousGame = shrinkStatDropStage;
            await new Promise((resolve) => {
              window.setTimeout(resolve, 740);
            });
          }
        }
        const hasUnseenBlackLusterInStage = (stage.game?.lastBlackLusterTriggers || []).some(
          (entry) => entry?.seq > lastHandledBlackLusterSeqRef.current
        );
        if (
          (stage.game?.isReplay || stage.game?.mode !== 'pvp')
          && ['spell', 'effect'].includes(stage.type)
          && !hasUnseenBlackLusterInStage
          && Array.isArray(stage.targetInstanceIds)
          && stage.targetInstanceIds.length > 0
        ) {
          await showEffectTargetArrow({
            sourceSide: stageActorSide,
            sourceInstanceId: stage.sourceInstanceId || activatedCard?.card?.instance_id || null,
            targetInstanceIds: stage.targetInstanceIds,
            sourceGame: aiStagePreviousGame,
            durationMs: 640
          });
          setAiAttackArrow(null);
        }
        if (['spell', 'effect'].includes(stage.type) && !aiSpellActivationZone && !aiFieldSpellActivated && equipSpellStage) {
          const oppEquipIdx = equipSpellStage.field?.opp?.st?.findIndex(
            (card, idx) => card && !card.faceDown && !stageBeforeTrapFlip?.field?.opp?.st?.[idx]
          ) ?? -1;
          const meEquipIdx = oppEquipIdx < 0
            ? (equipSpellStage.field?.me?.st?.findIndex(
              (card, idx) => card?.id === 's-nibelungs-ring' && !card.faceDown && !stageBeforeTrapFlip?.field?.me?.st?.[idx]
            ) ?? -1)
            : -1;
          const placedNibelungCard = meEquipIdx >= 0
            ? equipSpellStage.field.me.st[meEquipIdx]
            : null;
          if (placedNibelungCard?.instance_id) {
            setNibelungGlowingIds((prev) => [...new Set([...prev, placedNibelungCard.instance_id])]);
          }
          const preGlowEquipStage = stagePreNewEffects(
            holdPreDestructionMonsterStats(equipSpellStage, aiStagePreviousGame) || equipSpellStage,
            aiStagePreviousGame
          );
          await preloadNewlyRevealedArtworks(aiStagePreviousGame, preGlowEquipStage, preloadBatchTimeoutMs);
          syncDisplayedGame(preGlowEquipStage);
          aiStagePreviousGame = preGlowEquipStage;
          await new Promise((resolve) => {
            window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
          });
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
          if (placedNibelungCard?.instance_id) {
            setNibelungGlowingIds((prev) => prev.filter((id) => id !== placedNibelungCard.instance_id));
            setAttackLockChainLayerActive(true);
            if (!isPvpStage) {
              await new Promise((resolve) => {
                window.setTimeout(resolve, 780);
              });
            }
          }
        }
        if (
          ['spell', 'effect'].includes(stage.type)
          && aiSpellActivationZone
          && !aiFieldSpellActivated
          && stage.game?.mode !== 'pvp'
        ) {
          await new Promise((resolve) => {
            window.setTimeout(resolve, Math.max(0, DUEL_SUMMON_DURATION_MS - DUEL_PLACEMENT_DURATION_MS));
          });
        }
        const openOppKuribohActivation = Boolean(
          stage.game?.chain?.status === 'open'
          && (aiStagePreviousGame?.hand?.opp?.length || 0) > (stage.game?.hand?.opp?.length || 0)
          && (stage.game?.chain?.links || []).some(
            (link) =>
              link?.card_id === 'm-kuriboh'
              && link?.player === 'ai'
              && !(stageBeforeTrapFlip?.chain?.links || []).some(
                (prevLink) => prevLink?.source_instance_id === link.source_instance_id
              )
              && (stage.game?.grave?.opp || []).some(
                (graveCard) => graveCard?.instance_id === link.source_instance_id
              )
          )
        );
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
        const resolvedMeKuribohLink = isAiAttackResolution
          ? (stageBeforeTrapFlip?.chain?.links || []).find(
            (link) =>
              link?.card_id === 'm-kuriboh'
              && link?.player === 'player'
              && (stage.game?.grave?.me || []).some(
                (graveCard) => graveCard?.instance_id === link.source_instance_id
              )
          )
          : null;
        if (openOppKuribohActivation || resolvedOppKuribohLink) {
          const needOppDiscard = (aiStagePreviousGame?.hand?.opp?.length || 0) > (stage.game?.hand?.opp?.length || 0);
          if (needOppDiscard) {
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
                  flightDuration: 440,
                  direct: true
                })
              : null;
            if (oppKuribohDiscardAnim) {
              try {
                await oppKuribohDiscardAnim();
              } catch (error) {
                console.error('Không thể phát hiệu ứng bỏ Kuriboh của đối thủ xuống Mộ:', error);
              }
            }
            const preOppShieldGame = {
              ...aiStagePreviousGame,
              busy: true,
              chain: stage.game?.chain?.status === 'open'
                ? stage.game.chain
                : { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 },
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
          }
          if (resolvedOppKuribohLink) {
            setTransientKuribohShieldOpp(true);
            setKuribohFormationKey(Date.now());
            await new Promise((resolve) => window.setTimeout(resolve, 960));
          }
        }
        if (resolvedMeKuribohLink) {
          const meKuribohIdx = (aiStagePreviousGame?.hand?.me || []).findIndex(
            (card) => card?.instance_id === resolvedMeKuribohLink.source_instance_id
          );
          if (meKuribohIdx >= 0) {
            const meKuribohCard = aiStagePreviousGame.hand.me[meKuribohIdx];
            const meKuribohEl = (
              wrapRef.current?.querySelector(
                `[data-js="hand-me"] [data-card-instance-id="${resolvedMeKuribohLink.source_instance_id}"]`
              )
              || wrapRef.current?.querySelector(`[data-js="hand-me"] [data-hand="${meKuribohIdx}"]`)
            );
            if (meKuribohEl) {
              try {
                await createDuelHandDiscardMotion([meKuribohEl], 'me', {
                  jumpDuration: 420,
                  flightDuration: 440,
                  direct: true
                })();
              } catch (error) {
                console.error('Không thể phát hiệu ứng bỏ Kuriboh xuống Mộ:', error);
              }
            }
            const preMeShieldGame = {
              ...aiStagePreviousGame,
              busy: true,
              hand: {
                ...aiStagePreviousGame.hand,
                me: aiStagePreviousGame.hand.me.filter(
                  (card) => card?.instance_id !== resolvedMeKuribohLink.source_instance_id
                )
              },
              grave: {
                ...aiStagePreviousGame.grave,
                me: [...(aiStagePreviousGame.grave?.me || []), meKuribohCard]
              }
            };
            syncDisplayedGame(preMeShieldGame);
            aiStagePreviousGame = preMeShieldGame;
          }
          setTransientKuribohShield(true);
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
        const unseenCoinToss = (
          lastHandledCoinSeqRef
          && stage.game?.lastCoinToss?.seq
          && stage.game.lastCoinToss.seq > lastHandledCoinSeqRef.current
        )
          ? stage.game.lastCoinToss
          : null;
        if (unseenCoinToss?.sourceInstanceId) {
          const coinSide = unseenCoinToss.player === 'opp' ? 'opp' : 'me';
          const alreadyOnCoinField = (aiStagePreviousGame?.field?.[coinSide]?.mon || []).some(
            (card) => card?.instance_id === unseenCoinToss.sourceInstanceId
          );
          if (!alreadyOnCoinField) {
            const targetMonIdx = (stage.game?.field?.[coinSide]?.mon || []).findIndex(
              (card) => card?.instance_id === unseenCoinToss.sourceInstanceId
            );
            const resolvedMonCard = targetMonIdx >= 0
              ? stage.game.field[coinSide].mon[targetMonIdx]
              : (stage.game?.grave?.[coinSide] || []).find(
                (card) => card?.instance_id === unseenCoinToss.sourceInstanceId
              );
            const prevGraveHasCoinCard = (aiStagePreviousGame?.grave?.[coinSide] || []).some(
              (card) => card?.instance_id === unseenCoinToss.sourceInstanceId
            );
            const fallbackSlot = targetMonIdx >= 0
              ? targetMonIdx
              : (
                Number.isInteger(stage.zoneIndex)
                && stage.zoneIndex >= 0
                && stage.zoneIndex < 5
                && !aiStagePreviousGame?.field?.[coinSide]?.mon?.[stage.zoneIndex]
              )
                ? stage.zoneIndex
                : (aiStagePreviousGame?.field?.[coinSide]?.mon || []).findIndex((card) => !card);
            if (resolvedMonCard && !prevGraveHasCoinCard && fallbackSlot >= 0) {
              const nextMon = (aiStagePreviousGame.field[coinSide].mon || []).slice();
              nextMon[fallbackSlot] = {
                ...resolvedMonCard,
                faceDown: false,
                position: resolvedMonCard.position === 'defense' ? 'defense' : 'attack',
                _motion: resolvedMonCard._motion || `${resolvedMonCard.instance_id}-${Date.now()}-summon`
              };
              const nextOppHand = (
                coinSide === 'opp'
                && (aiStagePreviousGame?.hand?.opp?.length || 0) > 0
              )
                ? aiStagePreviousGame.hand.opp.slice(0, Math.max(0, aiStagePreviousGame.hand.opp.length - 1))
                : aiStagePreviousGame?.hand?.opp;
              const nextMeHand = coinSide === 'me'
                ? (aiStagePreviousGame?.hand?.me || []).filter(
                  (card) => card?.instance_id !== unseenCoinToss.sourceInstanceId
                )
                : aiStagePreviousGame?.hand?.me;
              const preCoinSummonGame = {
                ...aiStagePreviousGame,
                busy: true,
                hand: {
                  ...aiStagePreviousGame.hand,
                  ...(nextMeHand ? { me: nextMeHand } : {}),
                  ...(nextOppHand ? { opp: nextOppHand } : {})
                },
                field: {
                  ...aiStagePreviousGame.field,
                  [coinSide]: {
                    ...aiStagePreviousGame.field[coinSide],
                    mon: nextMon
                  }
                }
              };
              await preloadCardArtworkImage(resolvedMonCard, preloadTimeoutMs);
              syncDisplayedGame(preCoinSummonGame);
              aiStagePreviousGame = preCoinSummonGame;
              await new Promise((resolve) => {
                window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 140);
              });
            }
          }
        }
        const stageCoinResult = await playCoinTossAndSequentialDestruction(
          stage.game,
          aiStagePreviousGame,
          { onTargetStart: markBurstingTarget }
        );
        aiStagePreviousGame = stageCoinResult.displayedGame;
        const stageCoinDestroyedSet = new Set(stageCoinResult.destroyedZones || []);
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
              const updatedStageAttacker = (stage.game.field?.[stageAttackerSide]?.mon || []).find(
                (card) => card?.instance_id === stage.attackerInstanceId
              );
              const displayedStageAttacker = (aiStagePreviousGame.field?.[stageAttackerSide]?.mon || []).find(
                (card) => card?.instance_id === stage.attackerInstanceId
              );
              const resolvedStageShrinkStats = updatedStageAttacker
                ? { atk: updatedStageAttacker.atk, def: updatedStageAttacker.def }
                : displayedStageAttacker
                  ? (() => {
                      const baseAtk = Number(displayedStageAttacker.baseAtk ?? displayedStageAttacker.atk ?? 0);
                      const currentAtk = Number(displayedStageAttacker.atk ?? baseAtk);
                      return {
                        atk: Math.max(0, Math.floor(baseAtk / 2) + (currentAtk - baseAtk)),
                        def: displayedStageAttacker.def
                      };
                    })()
                  : null;
              if (resolvedStageShrinkStats) {
                const shrinkStatGame = {
                  ...aiStagePreviousGame,
                  busy: true,
                  field: {
                    ...aiStagePreviousGame.field,
                    [stageAttackerSide]: {
                      ...aiStagePreviousGame.field[stageAttackerSide],
                      mon: aiStagePreviousGame.field[stageAttackerSide].mon.map((card) =>
                        card?.instance_id === stage.attackerInstanceId
                          ? { ...card, atk: resolvedStageShrinkStats.atk, def: resolvedStageShrinkStats.def }
                          : card
                      )
                    }
                  }
                };
                syncDisplayedGame(shrinkStatGame);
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
        const stageEffectiveTarget = holdStageBondSets(
          holdDeferredStageCloning(
            catapultPreStage || stagePreCatapultSource
          )
        );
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
          ? getAiDiscardedCards(aiStagePreviousGame, stage.game, stageActorSide)
          : [];
        const aiDiscardElements = aiDiscardedCards.length
          ? (
            stageActorSide === 'me'
              ? (() => {
                const handCards = Array.from(
                  wrapRef.current?.querySelectorAll('[data-js="hand-me"] .card') || []
                );
                const matched = aiDiscardedCards
                  .map((card) => handCards.find((el) => el.dataset?.cardInstanceId === card.instance_id))
                  .filter(Boolean);
                return matched.length === aiDiscardedCards.length
                  ? matched
                  : handCards.slice(-aiDiscardedCards.length);
              })()
              : Array.from(
                wrapRef.current?.querySelectorAll(
                  '[data-js="hand-opp"] .hand__opponent-list .card'
                ) || []
              ).slice(-aiDiscardedCards.length)
          )
          : [];
        const isTrickyDiscardStage = Boolean(
          (stage.game?.field?.[stageActorSide]?.mon || []).some(
            (card) => card?.id === 'm-the-tricky'
              && !(aiStagePreviousGame?.field?.[stageActorSide]?.mon || []).some(
                (prev) => prev?.instance_id === card.instance_id
              )
          )
        );
        const aiHandDiscardMotion = aiDiscardElements.length
          && aiDiscardElements.length === aiDiscardedCards.length
          ? createDuelHandDiscardMotion(
            aiDiscardElements,
            stageActorSide,
            {
              jumpDuration: isTrickyDiscardStage ? DUEL_TRICKY_DISCARD_JUMP_DURATION_MS : 0,
              flightDuration: isTrickyDiscardStage
                ? DUEL_TRICKY_DISCARD_FLIGHT_DURATION_MS
                : DUEL_MILL_DURATION_MS,
              direct: true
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
              [stageActorSide]: discardBaseGame.grave[stageActorSide].filter(
                (card) => !discardedInstanceIds.has(card?.instance_id)
              )
            }
          };
          try {
            await aiHandDiscardMotion();
          } catch (error) {
            console.error('Không thể phát hiệu ứng bỏ bài của AI vào Mộ:', error);
          }
          syncDisplayedGame(discardStage);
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
              window.setTimeout(
                resolve,
                DUEL_SUMMON_DURATION_MS + (isPvpStage ? 140 : 200)
              );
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
          await playPendingGraveRevealEvents(stage.game, getDisplayedGame());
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
          await preloadNewlyRevealedArtworks(getDisplayedGame(), cardDestructionBase, preloadBatchTimeoutMs);
          syncDisplayedGame(cardDestructionBase);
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
          await playPendingMirrorSpellEvents(stage.game, getDisplayedGame());
          await playPendingGraveRevealEvents(stage.game, getDisplayedGame(), { filter: 'banish' });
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
              || [
                's-pot-of-greed',
                's-card-of-sanctity',
                's-graceful-charity',
                's-dice-of-destiny'
              ].includes(activatedCard?.card?.id)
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
            await preloadNewlyRevealedArtworks(aiStagePreviousGame, syncedStageReady, preloadBatchTimeoutMs);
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
              || [
                's-pot-of-greed',
                's-card-of-sanctity',
                's-graceful-charity',
                's-dice-of-destiny'
              ].includes(activatedCard?.card?.id)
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
        const hasFaceDownMonsterSet = Boolean(
          stage.type === 'set'
          && (stage.game?.field?.[stageActorSide]?.mon || []).some((card, idxPos) => {
            const prevCard = aiStagePreviousGame?.field?.[stageActorSide]?.mon?.[idxPos];
            return card && card.faceDown && prevCard?.instance_id !== card.instance_id;
          })
        );
        const drawEffectDelay = drawnCount > 0 && stage.type !== 'draw'
          ? getDrawSequenceDuration(drawnCount) + (isPvpStage ? 80 : 160)
          : 0;
        const summonEffectDelay = hasSummonedMonster && !summonStage && !aiHandDiscardMotion
          ? DUEL_SUMMON_DURATION_MS + (isPvpStage ? 140 : 200)
          : 0;
        const statOrLpEffectDelay = Math.max(
          hasStatChange ? 740 : 0,
          hasLpChange && !hasDestroyedMonster && !hasSummonedMonster ? (isPvpStage ? 0 : 550) : 0
        );
        const preDestructionEffectDelay = summonStage
          ? 0
          : Math.max(drawEffectDelay, summonEffectDelay, statOrLpEffectDelay);
        const stageDelay = stage.type === 'abandon'
          ? 0
          : stage.type === 'phase'
          ? (isPvpStage ? 0 : 120)
          : aiReloadStages
          ? 0
          : equipSpellStage
          ? (isPvpStage ? 0 : DUEL_PLACEMENT_DURATION_MS + 120)
          : stage.type === 'draw'
          ? getDrawSequenceDuration(Math.max(1, drawnCount)) + (isPvpStage ? 80 : 180)
          : stage.type === 'set'
            ? (
              isPvpStage
                ? (hasFaceDownMonsterSet ? DUEL_PLACEMENT_DURATION_MS + 140 : 0)
                : Math.max(600, DUEL_PLACEMENT_DURATION_MS + 140)
            )
          : stage.type === 'summon'
            ? (summonStage ? 0 : DUEL_SUMMON_DURATION_MS + (isPvpStage ? 140 : 200))
            : stage.type === 'discard'
              ? 0
              : destructionStage
                ? (isPvpStage ? preDestructionEffectDelay : Math.max(110, preDestructionEffectDelay))
                : (isPvpStage ? preDestructionEffectDelay : Math.max(550, preDestructionEffectDelay));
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
          const rawHeldEquipStage = (!stageCyberJarPlan && !isAiCardDestruction)
            ? holdMilledCardsForStaging(aiStagePreviousGame, stage.game).stagedGame
            : stage.game;
          const heldEquipStage = stagePreNewEffects(rawHeldEquipStage, aiStagePreviousGame);
          await preloadNewlyRevealedArtworks(getDisplayedGame(), heldEquipStage, preloadBatchTimeoutMs);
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
            .filter((zone) => zone && !stageCoinDestroyedSet.has(zone));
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
            const hasDestroyingShrink = activeStageDestructionZones.some((zoneEl) => {
              const match = zoneEl?.dataset?.zone?.match(/^(me|opp)-st-(\d+)$/);
              if (!match) return false;
              const [, s, idx] = match;
              return getDisplayedGame()?.field?.[s]?.st?.[Number(idx)]?.id === 's-shrink';
            });
            const currentPvpDisplayed = getDisplayedGame();
            if (hasDestroyingShrink && currentPvpDisplayed?.field && stage.game?.field) {
              const shrinkStatChanged = ['me', 'opp'].some((side) =>
                (currentPvpDisplayed.field[side]?.mon || []).some((prevCard) => {
                  if (!prevCard?.instance_id || prevCard.faceDown) return false;
                  const nextCard = (stage.game.field[side]?.mon || []).find(
                    (c) => c?.instance_id === prevCard.instance_id
                  );
                  return Boolean(nextCard && (nextCard.atk !== prevCard.atk || nextCard.def !== prevCard.def));
                })
              );
              if (shrinkStatChanged) {
                const shrinkPreExplodeGame = {
                  ...currentPvpDisplayed,
                  busy: true,
                  field: {
                    ...currentPvpDisplayed.field,
                    me: {
                      ...currentPvpDisplayed.field.me,
                      mon: (currentPvpDisplayed.field.me?.mon || []).map((prevCard) => {
                        const nextCard = prevCard?.instance_id
                          ? (stage.game.field.me?.mon || []).find((c) => c?.instance_id === prevCard.instance_id)
                          : null;
                        return nextCard ? { ...prevCard, atk: nextCard.atk, def: nextCard.def } : prevCard;
                      })
                    },
                    opp: {
                      ...currentPvpDisplayed.field.opp,
                      mon: (currentPvpDisplayed.field.opp?.mon || []).map((prevCard) => {
                        const nextCard = prevCard?.instance_id
                          ? (stage.game.field.opp?.mon || []).find((c) => c?.instance_id === prevCard.instance_id)
                          : null;
                        return nextCard ? { ...prevCard, atk: nextCard.atk, def: nextCard.def } : prevCard;
                      })
                    }
                  }
                };
                syncDisplayedGame(shrinkPreExplodeGame);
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
            const pvpDisplayed = getDisplayedGame();
            if (shouldSplitCyberJar) {
              activeStageDestructionZones.forEach((zoneEl) => {
                const zoneKey = zoneEl?.dataset?.zone || zoneEl?.getAttribute?.('data-zone') || '';
                const match = /^(me|opp)-(mon|st)-(\d+)$/.exec(zoneKey);
                if (!match) {
                  cyberJarEffectZones.push(zoneEl);
                  return;
                }
                const [, s, kind, idx] = match;
                const zCard = pvpDisplayed?.field?.[s]?.[kind]?.[Number(idx)];
                if (kind === 'mon' && zCard?.id === 'm-cyber-jar') {
                  cyberJarFirstZones.push(zoneEl);
                } else if (kind === 'st') {
                  trapSourceZones.push(zoneEl);
                } else {
                  cyberJarEffectZones.push(zoneEl);
                }
              });
            }
            const handleBurstStart = (targetEl) => {
              const targetId = resolveTargetInstanceId(targetEl);
              if (targetId) {
                setBurstingDestructionIds((prev) => (
                  prev.includes(targetId) ? prev : [...prev, targetId]
                ));
              }
            };
            await new Promise((resolve) => {
              window.requestAnimationFrame(resolve);
            });
            try {
              if (shouldSplitCyberJar && cyberJarFirstZones.length && cyberJarEffectZones.length) {
                await playDuelDestructionMotion({
                  destroyedZones: cyberJarFirstZones,
                  board: boardRef.current,
                  onTargetStart: handleBurstStart
                });
                hideDestroyedZones(cyberJarFirstZones);
                if (trapSourceZones.length) {
                  await playDuelDestructionMotion({
                    destroyedZones: trapSourceZones,
                    board: boardRef.current,
                    onTargetStart: handleBurstStart
                  });
                  hideDestroyedZones(trapSourceZones);
                }
                await playPendingGraveRevealEvents(stage.game, getDisplayedGame(), { filter: 'grave' });
                await playDuelDestructionMotion({
                  destroyedZones: cyberJarEffectZones,
                  board: boardRef.current,
                  onTargetStart: handleBurstStart
                });
              } else {
                await playDuelDestructionMotion({
                  destroyedZones: activeStageDestructionZones,
                  board: boardRef.current,
                  onTargetStart: handleBurstStart
                });
              }
            } catch (error) {
              console.error('Không thể phát hiệu ứng phá hủy bài của AI:', error);
            } finally {
              hideDestroyedZones(activeStageDestructionZones);
            }
          }
          await playPendingGraveRevealEvents(stage.game, getDisplayedGame(), { filter: 'grave' });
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
            await preloadNewlyRevealedArtworks(getDisplayedGame(), postAiDestructionPreMill, preloadBatchTimeoutMs);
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
            const rawSyncedStageGame = visibleStageGame?.busy
              ? visibleStageGame
              : { ...visibleStageGame, busy: true };
            const syncedStageGame = (
              existingAiSpellStIndex >= 0
              && placedAiSpellMotion
              && rawSyncedStageGame?.field?.opp?.st?.[existingAiSpellStIndex]
              && rawSyncedStageGame.field.opp.st[existingAiSpellStIndex]._motion !== placedAiSpellMotion
            )
              ? {
                  ...rawSyncedStageGame,
                  field: {
                    ...rawSyncedStageGame.field,
                    opp: {
                      ...rawSyncedStageGame.field.opp,
                      st: rawSyncedStageGame.field.opp.st.map((card, idx) => (
                        idx === existingAiSpellStIndex && card
                          ? { ...card, _motion: placedAiSpellMotion }
                          : card
                      ))
                    }
                  }
                }
              : rawSyncedStageGame;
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
              await preloadNewlyRevealedArtworks(getDisplayedGame(), elmaTargetStage, preloadBatchTimeoutMs);
              syncDisplayedGame(elmaTargetStage);
              await new Promise((resolve) => {
                window.setTimeout(resolve, 740);
              });
            }
          }
        }
        await playPendingGraveRevealEvents(stage.game, getDisplayedGame(), { filter: 'grave' });
        let settledStageGame = preservePendingRobbinGoblinDiscards(
          stripHandledRebornMotionsSince(
            stageCyberJarPlan
              ? (await playPendingCyberJarEvents(stageCyberJarPlan, stage.game) || stage.game)
              : preserveOppDrawnHand(stage.game, drawnStageOppHand),
            stageRebornSeqFloor
          )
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
            settledStageGame = {
              ...settledStageGame,
              field: {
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
              }
            };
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
        if (diffusionPreStage) {
          settledStageGame = await playPendingDiffusionEvents(
            settledStageGame,
            getDisplayedGame()
          );
          if (!settledStageGame?.exodiaWinner) {
            syncDisplayedGame({ ...settledStageGame, busy: true });
            setBurstingDestructionIds([]);
            setDestroyedFieldIds([]);
          }
        }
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
        const hasUnseenRobbinGoblin = (stage.game?.lastRobbinGoblinEvents || []).some(
          (entry) => entry?.seq > lastHandledRobbinGoblinSeqRef.current
        );
        if (hasUnseenRobbinGoblin) {
          settledStageGame = await playPendingRobbinGoblinEvents(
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
        if (!isPvpStage && stage.type !== 'abandon' && stage.type !== 'phase') {
          await waitForActiveDuelAnimations(1200);
        }
        if (deferredBondSetEntries.length) {
          if (!summonStage) {
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 120);
            });
          }
          const revealedStageBondBase = holdDeferredStageCloning({
            ...settledStageGame,
            busy: true
          });
          const bondSetField = { ...revealedStageBondBase.field };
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
          syncDisplayedGame({ ...revealedStageBondBase, field: bondSetField });
          await new Promise((resolve) => {
            window.setTimeout(resolve, DUEL_PLACEMENT_DURATION_MS + 80);
          });
        }
        if (deferredStageCloningIds.length) {
          const cloningReadyStageGame = holdDeferredStageCloning({
            ...(getDisplayedGame() || settledStageGame),
            busy: true
          });
          await animateTrapFlipsBetweenGames(
            cloningReadyStageGame,
            holdStageCloneTokensOnly(settledStageGame),
            {
              activatedSourceIds: new Set(deferredStageCloningIds),
              allowGraveTrapFlip: true
            }
          );
          if (deferredStageCloneTokenIds.length) {
            const cloneTokenIdSet = new Set(deferredStageCloneTokenIds);
            const cloneSummonStageGame = {
              ...settledStageGame,
              busy: true,
              field: {
                ...settledStageGame.field,
                me: {
                  ...settledStageGame.field.me,
                  mon: (settledStageGame.field?.me?.mon || []).map((card) => (
                    card?.instance_id && cloneTokenIdSet.has(card.instance_id)
                      ? { ...card, _motion: `${card.instance_id}-clone-${Date.now()}-summon` }
                      : card
                  ))
                },
                opp: {
                  ...settledStageGame.field.opp,
                  mon: (settledStageGame.field?.opp?.mon || []).map((card) => (
                    card?.instance_id && cloneTokenIdSet.has(card.instance_id)
                      ? { ...card, _motion: `${card.instance_id}-clone-${Date.now()}-summon` }
                      : card
                  ))
                }
              }
            };
            syncDisplayedGame(cloneSummonStageGame);
            await new Promise((resolve) => {
              window.setTimeout(resolve, DUEL_SUMMON_DURATION_MS + 80);
            });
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
        if (!isPvpStage && !isLastAiStage && !waitingForPlayerInput && stage.type !== 'phase' && stage.type !== 'abandon') {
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
      playCoinTossAndSequentialDestruction,
      playPendingCyberJarEvents,
      playPendingSliferTriggers,
      playPendingDiffusionEvents,
      playPendingMobiusTriggers,
      playPendingBlackLusterTriggers,
      playPendingChaosEmperorTriggers,
      playNewBattleShieldFormationIfNeeded,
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
    };
}
