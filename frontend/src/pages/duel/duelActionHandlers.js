import {
  DRAGGABLE_EFFECT_TARGET_MODES,
  EQUIP_SPELL_CARD_IDS,
  getTargetMode
} from './duelTargetDrag.js';
import {
  MAX_END_PHASE_HAND_SIZE,
  getRequiredTributes,
  getSelectedTributeValue,
  getTributeValue,
  hasFaceUpOpponentMonster
} from './duelRules.js';
import {
  HAND_TARGET_DRAG_SPELL_IDS,
  VALKYRION_ID,
  canActivateFieldMonsterAction,
  canDetachUnionMonster,
  canEquipUnionMonster,
  canSplitValkyrion,
  canSummonChaosMonsterFromHand,
  canSummonLevianeerFromHand,
  canSummonValkyrionFromHand,
  getUnionRule,
  isMainPhase
} from './duelConstantsAndReducer.js';

export function createDuelActionHandlers(deps) {
  const {
    canDragSetTargetSpell,
    dispatch,
    game,
    monsterDropChoice,
    orichalcosActive,
    sendServerAction,
    setBlizzardPromptSourceId,
    setBlizzardTargetSelection,
    setChaosEmperorConfirmSourceId,
    setLightningStormChoiceSourceId,
    setMonsterDropChoice,
    setMstChoice,
    setMstChoiceSelection,
    setPendingHandPlacementId,
  } = deps;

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
      singleTarget: ['friendly-monster', 'face-up-monster', 'face-up-spell', 'face-up-trap', 'grave-monster'].includes(targetMode)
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

  function activateEffect(
    sourceInstanceId,
    effectId = 'activate',
    targetInstanceIds = [],
    options = {}
  ) {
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
      sendServerAction(
        {
          type: 'activate_effect',
          source_instance_id: sourceInstanceId,
          effect_id: effectId,
          target_instance_ids: [],
          ...(options?.autoPassChain ? { auto_pass_chain: true } : {})
        },
        targetFallback
      );
      return;
    }

    sendServerAction(
      {
        type: 'activate_effect',
        source_instance_id: sourceInstanceId,
        effect_id: effectId,
        target_instance_ids: targetInstanceIds,
        ...(options?.autoPassChain ? { auto_pass_chain: true } : {})
      },
      targetFallback
    );
  }

  function activateSpellFromHand(card, zoneIndex = null) {
    if (!card) return;
    if (card.id === 't-graverobber' && !game.grave.opp.some((entry) => entry?.instance_id)) {
      dispatch({
        type: 'serverError',
        message: 'Mộ đối thủ không có lá bài để chọn; không thể kích hoạt Kẻ Trộm Mộ.'
      });
      return;
    }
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
              : card.id === 's-diffusion-wave-motion'
                ? 'Kéo lá Sóng Khuếch Tán Năng Lượng từ tay tới 1 Phù Thủy cấp 7 trở lên trên sân của bạn.'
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
      const setMonster = game.selectedPosition === 'defense';
      if (
        card.id === 'm-burning-dragon'
        && (game.field?.opp?.mon || []).filter(Boolean).length >= 2
        && !game.field?.me?.mon?.[index]
      ) {
        sendServerAction({
          type: 'special_summon_burning_dragon',
          source_instance_id: card.instance_id,
          zone_index: index,
          position: setMonster ? 'defense' : 'attack',
          face_down: setMonster
        });
        return;
      }
      const cardRaceLower = String(card.race || '').toLowerCase();
      if (
        (game.fluteDragonSummonsRemaining?.me || 0) > 0
        && (cardRaceLower.includes('rồng') || cardRaceLower.includes('dragon'))
        && !game.field?.me?.mon?.[index]
      ) {
        sendServerAction({
          type: 'special_summon_flute_dragon',
          source_instance_id: card.instance_id,
          zone_index: index,
          position: setMonster ? 'defense' : 'attack',
          face_down: setMonster
        });
        return;
      }
      sendServerAction({
        type: setMonster ? 'set_card' : 'summon',
        instance_id: card.instance_id,
        zone_index: index,
        ...(setMonster ? {} : { position: 'attack' }),
        tribute_instance_ids: []
      });
      return;
    }
    const activatesDirectlyFromHand = (
      card.type === 'spell'
      || card.id === 't-robbin-goblin'
      || card.id === 't-graverobber'
      || card.id === 't-dragon-capture-jar'
    );
    if (kind === 'st' && card.type === 'trap' && !activatesDirectlyFromHand) {
      sendServerAction({
        type: 'set_card',
        instance_id: card.instance_id,
        zone_index: index
      });
      return;
    }
    if (kind === 'st' && activatesDirectlyFromHand) {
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
      if (card?.faceDown) {
        sendServerAction({
          type: 'flip_summon',
          instance_id: card.instance_id
        });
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
        sendServerAction({
          type: 'split_valkyrion',
          source_instance_id: card.instance_id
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
    if (action.type === 'blueFlameSwordsmanEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-blue-flame-swordsman'
        && !card.faceDown
        && !game.busy
        && !game.over
        && game.turn === 'me'
        && game.phaseIndex === 3
        && canActivateFieldMonsterAction(game, card, 'blueFlameSwordsmanEffect')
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
    if (action.type === 'blueEyesAlternativeEffect') {
      const card = game.field.me.mon[action.index];
      if (
        card?.id === 'm-blue-eyes-alternative-white-dragon'
        && !card.faceDown
        && !card.monster_effects_negated
        && game.field.opp.mon.some(Boolean)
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
            effectId: 'activate',
            card,
            targetMode: 'field-blue-eyes-alt-opponent-monster',
            minTargets: 1,
            maxTargets: 1
          }
        });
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
    if (action.type === 'blueFlameSwordsmanAttackAccept') {
      sendServerAction({ type: 'blue_flame_swordsman_attack_accept' });
      return;
    }
    if (action.type === 'blueFlameSwordsmanAttackDecline') {
      sendServerAction({ type: 'blue_flame_swordsman_attack_decline' });
      return;
    }
    if (action.type === 'blueFlameSwordsmanSelectConfirm') {
      sendServerAction({
        type: 'complete_card_selection',
        instance_ids: action.targetInstanceId ? [action.targetInstanceId] : []
      });
      return;
    }
    if (action.type === 'blueFlameSwordsmanSelectCancel') {
      sendServerAction({
        type: 'complete_card_selection',
        instance_ids: []
      });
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

  return {
    getEffectTargetFallback,
    openMstChoice,
    activateEffect,
    activateSpellFromHand,
    playSelectedCard,
    handleZoneAction,
    handleAction
  };
}
