import {
  DRAGGABLE_EFFECT_TARGET_MODES,
  EQUIP_SPELL_CARD_IDS,
  getEquipSpellTarget,
  getFieldEffectTarget
} from './duelTargetDrag.js';
import {
  canDirectAttackThroughNibelung,
  canSatisfyTributes,
  canSummonLavaGolemFromHand,
  getLegalActions,
  getRequiredTributes,
  getSelectedTributeValue,
  getTributeValue,
  getValidTributeCombinations,
  hasFaceUpOpponentMonster,
  isMonsterEquippedWithNibelung
} from './duelRules.js';
import { isMonsterAttackLockedBySpellTrap, isTrapDisabledByJinzo } from './duelApi.js';
import {
  CHAOS_SUMMON_MONSTER_IDS,
  HAND_TARGET_DRAG_SPELL_IDS,
  HORAKHTY_ID,
  NON_NORMAL_SUMMON_MONSTER_IDS,
  VALKYRION_ID,
  canEquipUnionMonster,
  canSummonChaosMonsterFromHand,
  canSummonValkyrionFromHand,
  getUnionRule,
  selectAutoValkyrionMaterials,
  isMainPhase
} from './duelConstantsAndReducer.js';

export function createDuelPointerHandlers(deps) {
  const {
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
    orichalcosActive,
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
  } = deps;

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
      card.cannotAttackTurn === game?.turnCount
      && card.cannotAttackReason === 'melody-awakening'
    ) {
      return 'Không thể tấn công khi được triệu hồi từ hiệu ứng này trong lượt này.';
    }
    if (
      card.cannotAttack
      || card.cannotAttackTurn === game?.turnCount
      || isMonsterAttackLockedBySpellTrap(game, 'me', card)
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

  function getUnionEquipDropTarget(clientX, clientY, card) {
    if (!canEquipUnionMonster(game, card)) return null;
    const rule = getUnionRule(card);
    if (!rule) return null;
    const hovered = document.elementFromPoint(clientX, clientY);
    const targetZone = hovered?.closest('[data-zone]');
    const targetMatch = targetZone?.dataset?.zone?.match(/^me-mon-(\d+)$/);
    if (!targetMatch) return null;
    const targetIndex = Number(targetMatch[1]);
    const targetCard = game?.field?.me?.mon?.[targetIndex];
    if (
      !targetCard
      || targetCard.faceDown
      || !rule.targetIds.includes(targetCard.id)
      || targetCard.instance_id === card.instance_id
    ) return null;
    return {
      zoneKey: `me-mon-${targetIndex}`,
      index: targetIndex,
      instanceId: targetCard.instance_id
    };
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
    if (card.id === 's-multiply') {
      return (
        game.field.me.st.some((stCard) => !stCard)
        && (game.field.me.mon || []).some(
          (monster) => monster?.instance_id && !monster.faceDown && monster.id === 'm-kuriboh'
        )
      );
    }
    if (card.id === 's-de-spell') {
      return hasFaceUpSpellOrTrapOnField(game, 'spell');
    }
    if (card.id === 's-remove-trap') {
      return hasFaceUpSpellOrTrapOnField(game, 'trap');
    }
    if (card.id === 's-diffusion-wave-motion') {
      return (
        (game.lp?.me ?? 0) >= 1000
        && game.field.me.st.some((stCard) => !stCard)
        && ['me', 'opp'].some((side) =>
          (game.field?.[side]?.mon || []).some((monster) => Boolean(monster?.instance_id))
        )
      );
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
    const z = window.__desktopZoomFactor || 1;
    const lx = clientX / z;
    const ly = clientY / z;
    const isInBackrowArea = Boolean(
      hovered?.closest('.side--me .side__backrow, .side--me .row--st, [data-field-zone="me"]')
      || (
        backrowRect
        && lx >= backrowRect.left - 40
        && lx <= backrowRect.right + 40
        && ly >= backrowRect.top - 52
        && ly <= backrowRect.bottom + 28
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

  function canSpecialSummonBurningDragon(card) {
    if (card?.id !== 'm-burning-dragon') return false;
    const oppMonsters = game?.field?.opp?.mon || [];
    const myMonsters = game?.field?.me?.mon || [];
    return oppMonsters.filter(Boolean).length >= 2 && myMonsters.some((fieldCard) => !fieldCard);
  }

  function canSpecialSummonFluteDragon(card) {
    if ((game?.fluteDragonSummonsRemaining?.me || 0) <= 0) return false;
    if (!card || card.type !== 'monster') return false;
    if (NON_NORMAL_SUMMON_MONSTER_IDS.has(card.id)) return false;
    const race = String(card.race || '').toLowerCase();
    if (!race.includes('rồng') && !race.includes('dragon')) return false;
    const myMonsters = game?.field?.me?.mon || [];
    return myMonsters.some((fieldCard) => !fieldCard);
  }

  function canSpecialSummonCloneDragon(card) {
    if (card?.id !== 'm-clone-dragon') return false;
    if (!game?.summonedMonsterThisTurn?.me) return false;
    const myMonsters = game?.field?.me?.mon || [];
    return myMonsters.some((fieldCard) => !fieldCard);
  }

  function canDragMonsterCard(card) {
    if (
      !card
      || card.type !== 'monster'
      || (NON_NORMAL_SUMMON_MONSTER_IDS.has(card.id) && card.id !== VALKYRION_ID)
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

    if (card.id === VALKYRION_ID) {
      return canSummonValkyrionFromHand(game, card);
    }
    if (card.id === 'm-lava-golem') {
      return canSummonLavaGolemFromHand(game, card);
    }
    if (CHAOS_SUMMON_MONSTER_IDS.has(card.id)) {
      return canSummonChaosMonsterFromHand(game, card);
    }
    const monsters = game.field?.me?.mon || [];
    if (card.id === 'm-kaiser-vorse-raider' && !monsters.some(Boolean)) {
      return true;
    }
    if (canSpecialSummonBurningDragon(card)) {
      return true;
    }
    if (canSpecialSummonFluteDragon(card)) {
      return true;
    }
    if (canSpecialSummonCloneDragon(card)) {
      return true;
    }
    if (game.normalSummonUsed?.me && card.id !== HORAKHTY_ID) return false;

    const required = getRequiredTributes(card);
    if (required === 0) return monsters.some((fieldCard) => !fieldCard);
    return canSatisfyTributes(monsters, card);
  }

  function isValidMonsterDropIndex(index, card) {
    const monsters = game?.field?.me?.mon || [];
    if (index < 0 || index >= monsters.length) return false;
    if (card?.id === VALKYRION_ID) {
      if (!canSummonValkyrionFromHand(game, card)) return false;
      if (!monsters[index]) return true;
      const autoIds = selectAutoValkyrionMaterials(game);
      return Boolean(monsters[index]?.instance_id && autoIds.includes(monsters[index].instance_id));
    }
    if (CHAOS_SUMMON_MONSTER_IDS.has(card?.id)) {
      return !monsters[index];
    }
    if (card?.id === 'm-kaiser-vorse-raider' && !monsters.some(Boolean)) {
      return !monsters[index];
    }
    if (canSpecialSummonBurningDragon(card)) {
      return !monsters[index];
    }
    if (canSpecialSummonFluteDragon(card)) {
      return !monsters[index];
    }
    if (canSpecialSummonCloneDragon(card)) {
      return !monsters[index];
    }
    const required = getRequiredTributes(card);
    if (required === 0) return !monsters[index];
    if (!canSatisfyTributes(monsters, card)) return false;

    const occupiedIndexes = monsters
      .map((fieldCard, slotIndex) => (fieldCard ? slotIndex : -1))
      .filter((slotIndex) => slotIndex >= 0);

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
          await Promise.race([
            Promise.all([
              cardAnim.finished,
              ...(panelAnim ? [panelAnim.finished] : [])
            ]),
            new Promise((resolve) => {
              window.setTimeout(resolve, 320);
            })
          ]);
        } catch {
          // bỏ qua hoạt ảnh đã bị hủy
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
    const z = window.__desktopZoomFactor || 1;
    const ly = clientY / z;
    const startLy = (pointer.startY || 0) / z;
    if (pointer.currentPosition === 'defense') {
      const maxUpY = Math.min(
        startLy - 28,
        (pointer.sourceRect?.top ?? startLy) + 10
      );
      return ly <= maxUpY;
    }
    const minDownY = Math.max(
      startLy + 28,
      (pointer.sourceRect?.bottom ?? startLy) - 10
    );
    return ly >= minDownY;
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
      && canEquipUnionMonster(game, card)
      && game?.turn === 'me'
      && isMainPhase(game.phaseIndex)
      && !game.busy
      && !game.over
      && game.chain?.status === 'closed'
      && !game.pendingEffect
      && !event.target.closest('.duel-field-monster__inspect, .duel-field-monster__position')
    ) {
      const source = event.currentTarget.querySelector('.duel-field-monster, .card');
      if (source) {
        attackPointerRef.current = {
          kind: 'union-equip',
          pointerId: event.pointerId,
          sourceInstanceId: card.instance_id,
          card,
          zoneIndex: index,
          sourceRect: source.getBoundingClientRect(),
          startX: event.clientX,
          startY: event.clientY,
          active: false
        };
        return;
      }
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
    const z = window.__desktopZoomFactor || 1;
    const boardRect = boardRef.current?.getBoundingClientRect();
    const normX = boardRect?.width && clientX != null
      ? ((clientX / z) - boardRect.left) / boardRect.width
      : null;
    const normY = boardRect?.height && clientY != null
      ? ((clientY / z) - boardRect.top) / boardRect.height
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

    const z = window.__desktopZoomFactor || 1;
    const dragX = event.clientX / z;
    const dragY = event.clientY / z;

    if (pointer.kind === 'union-equip') {
      const unionTarget = getUnionEquipDropTarget(event.clientX, event.clientY, pointer.card);
      setAttackDrag({
        ...pointer,
        clientX: dragX,
        clientY: dragY,
        targetZoneKey: unionTarget?.zoneKey || null,
        directTarget: false
      });
      event.preventDefault();
      return;
    }

    if (pointer.kind === 'spell-trap-place' || pointer.kind === 'monster-place') {
      const unionTarget = pointer.kind === 'monster-place'
        ? getUnionEquipDropTarget(event.clientX, event.clientY, pointer.card)
        : null;
      const target = unionTarget || (pointer.kind === 'monster-place'
        ? getMonsterZoneDropTarget(
          event.clientX,
          event.clientY,
          pointer.card
        )
        : getSpellTrapZoneDropTarget(
          event.clientX,
          event.clientY,
          pointer.card
        ));
      const showUnionArrow = pointer.kind === 'monster-place'
        && canEquipUnionMonster(game, pointer.card);
      setAttackDrag({
        ...pointer,
        clientX: dragX,
        clientY: dragY,
        targetZoneKey: target?.zoneKey || null,
        showArrow: showUnionArrow,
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
        clientX: dragX,
        clientY: dragY,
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
        clientX: dragX,
        clientY: dragY,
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
        clientX: dragX,
        clientY: dragY,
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
      clientX: dragX,
      clientY: dragY,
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
    if (pointerId == null || handHoldPendingRef.current?.pointerId === pointerId) {
      clearHandHoldPending();
    }
    if (handHoldPreview && (pointerId == null || handHoldPreview.pointerId === pointerId)) {
      closeHandHoldPreview();
    }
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
    if (pointer.kind === 'union-equip') {
      const unionTarget = activeDrag
        ? getUnionEquipDropTarget(event.clientX, event.clientY, pointer.card)
        : null;
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;
      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (unionTarget) {
        dispatch({ type: 'uiClearSelection' });
        sendServerAction({
          type: 'union_effect',
          mode: 'equip',
          source_instance_id: pointer.sourceInstanceId,
          target_instance_id: unionTarget.instanceId
        });
      }
      return;
    }

    if (pointer.kind === 'monster-place') {
      const unionTarget = activeDrag
        ? getUnionEquipDropTarget(event.clientX, event.clientY, pointer.card)
        : null;
      if (unionTarget) {
        clearAttackPointer(event.pointerId);
        suppressAttackClickRef.current = true;
        window.setTimeout(() => {
          suppressAttackClickRef.current = false;
        }, 0);
        dispatch({ type: 'uiClearSelection' });
        sendServerAction({
          type: 'union_effect',
          mode: 'equip',
          source_instance_id: pointer.sourceInstanceId,
          target_instance_id: unionTarget.instanceId
        });
        return;
      }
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

      if (pointer.card?.id === VALKYRION_ID) {
        if (!canSummonValkyrionFromHand(game, pointer.card)) return;
        dispatch({ type: 'uiClearSelection' });
        setMonsterDropChoice({
          instanceId: pointer.sourceInstanceId,
          card: pointer.card,
          zoneIndex: target.index,
          tributeIndexes: [],
          tributeSelecting: false,
          specialSummon: 'valkyrion'
        });
        return;
      }

      const monsters = game?.field?.me?.mon || [];
      const isKaiserVorseSpecial = pointer.card?.id === 'm-kaiser-vorse-raider' && !monsters.some(Boolean);
      const isBurningDragonSpecial = canSpecialSummonBurningDragon(pointer.card);
      const isCloneDragonSpecial = canSpecialSummonCloneDragon(pointer.card);
      const isFluteDragonSpecial = !isBurningDragonSpecial && !isCloneDragonSpecial && canSpecialSummonFluteDragon(pointer.card);
      const required = (isKaiserVorseSpecial || isBurningDragonSpecial || isCloneDragonSpecial || isFluteDragonSpecial)
        ? 0
        : getRequiredTributes(pointer.card);

      dispatch({ type: 'uiClearSelection' });
      setMonsterDropChoice({
        instanceId: pointer.sourceInstanceId,
        card: pointer.card,
        zoneIndex: target.index,
        tributeIndexes: [],
        tributeSelecting: required > 0,
        ...(isKaiserVorseSpecial
          ? { specialSummon: 'kaiser-vorse' }
          : isBurningDragonSpecial
            ? { specialSummon: 'burning-dragon' }
            : isCloneDragonSpecial
              ? { specialSummon: 'clone-dragon' }
              : isFluteDragonSpecial
                ? { specialSummon: 'flute-dragon' }
                : {})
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
      if (pointer.card?.type === 'trap' && isTrapDisabledByJinzo(game, 'me')) {
        setAttackWarningBubble({
          id: `${pointer.sourceInstanceId}-${Date.now()}`,
          sourceInstanceId: pointer.sourceInstanceId,
          message: 'Không thể úp bài',
          fading: false
        });
        return;
      }
      const activatesDirectlyFromHand = (
        pointer.card?.type === 'spell'
        || pointer.card?.id === 't-robbin-goblin'
        || pointer.card?.id === 't-graverobber'
        || pointer.card?.id === 't-dragon-capture-jar'
      );
      if (pointer.card?.type === 'trap' && !activatesDirectlyFromHand) {
        setPendingHandPlacementId(pointer.sourceInstanceId);
        sendServerAction({
          type: 'set_card',
          instance_id: pointer.sourceInstanceId,
          zone_index: target.index
        });
        return;
      }
      if (activatesDirectlyFromHand) {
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
          (
            pointer.card.spellType === 'Tức Thời'
            && !immediateDropSpells.has(pointer.card.id)
          )
          || pointer.card.id === 't-dragon-capture-jar'
        ) {
          setSpellDropChoice({
            instanceId: pointer.sourceInstanceId,
            card: pointer.card,
            zoneIndex: target.index
          });
        } else {
          if (pointer.card.id === 's-summon-dice') {
            const hasEnoughLp = (game?.lp?.me ?? 0) > 500;
            const hasEmptyMonsterZone = (game?.field?.me?.mon || []).some((slot) => !slot);
            if (!hasEnoughLp || !hasEmptyMonsterZone) {
              setAttackWarningBubble({
                id: `${pointer.sourceInstanceId}-${Date.now()}`,
                sourceInstanceId: pointer.sourceInstanceId,
                message: 'Không thỏa điều kiện',
                fading: false
              });
              return;
            }
          }
          if (pointer.card.id === 's-the-melody-of-awakening-dragon') {
            const hasEnoughLp = (game?.lp?.me ?? 0) > 1000;
            const hasEmptyMonsterZone = (game?.field?.me?.mon || []).some((slot) => !slot);
            if (!hasEnoughLp || !hasEmptyMonsterZone) {
              setAttackWarningBubble({
                id: `${pointer.sourceInstanceId}-${Date.now()}`,
                sourceInstanceId: pointer.sourceInstanceId,
                message: 'Không thỏa điều kiện',
                fading: false
              });
              return;
            }
          }
          if (pointer.card.id === 's-dimension-fusion') {
            const hasEnoughLp = (game?.lp?.me ?? 0) >= 2000;
            const hasEmptyMonsterZone = (game?.field?.me?.mon || []).some((slot) => !slot);
            const hasBanishedMonster = (game?.banished?.me || []).some(
              (c) => ['monster', 'fusion'].includes(String(c?.category || c?.type || '').toLowerCase())
                && !c?.cannotBeSpecialSummoned
            );
            if (!hasEnoughLp || !hasEmptyMonsterZone || !hasBanishedMonster) {
              setAttackWarningBubble({
                id: `${pointer.sourceInstanceId}-${Date.now()}`,
                sourceInstanceId: pointer.sourceInstanceId,
                message: 'Chưa thỏa điều kiện',
                fading: false
              });
              return;
            }
          }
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
      const hoveredZone = activeDrag && pointer.kind === 'targeted-spell' && pointer.card?.id === 's-diffusion-wave-motion'
        ? document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-zone]')
        : null;
      const hoveredMonsterMatch = hoveredZone?.dataset?.zone?.match(/^(me|opp)-mon-(\d+)$/);
      const hoveredMonsterSide = hoveredMonsterMatch?.[1] || null;
      const hoveredMonsterIndex = hoveredMonsterMatch ? Number(hoveredMonsterMatch[2]) : -1;
      const hoveredMonsterCard = hoveredMonsterSide && hoveredMonsterIndex >= 0
        ? game?.field?.[hoveredMonsterSide]?.mon?.[hoveredMonsterIndex]
        : null;
      const isValidDiffusionTarget = (side, card) => {
        if (side !== 'me' || !card?.instance_id || card.faceDown) return false;
        const raceText = String(card.race || card.monsterType || '').toLowerCase();
        const isSpellcaster = raceText.includes('spellcaster') || raceText.includes('phù thủy');
        return isSpellcaster && Number(card.level || 0) >= 7;
      };
      const target = pointer.kind === 'targeted-spell' && pointer.card?.id === 's-diffusion-wave-motion'
        ? (
          hoveredMonsterCard && isValidDiffusionTarget(hoveredMonsterSide, hoveredMonsterCard)
            ? {
                kind: 'mon',
                instanceId: hoveredMonsterCard.instance_id,
                zoneKey: `${hoveredMonsterSide}-mon-${hoveredMonsterIndex}`
              }
            : null
        )
        : (effectTarget || setTarget);
      clearAttackPointer(event.pointerId);
      if (!activeDrag) return;

      suppressAttackClickRef.current = true;
      window.setTimeout(() => {
        suppressAttackClickRef.current = false;
      }, 0);
      if (!target) {
        if (
          pointer.kind === 'targeted-spell'
          && pointer.card?.id === 's-diffusion-wave-motion'
          && hoveredMonsterCard?.instance_id
        ) {
          setAttackWarningBubble({
            id: `${pointer.sourceInstanceId}-${Date.now()}`,
            sourceInstanceId: pointer.sourceInstanceId,
            message: 'Không hợp lệ',
            fading: false
          });
        }
        return;
      }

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

      const targetLockedByNibelung = effectTarget?.kind === 'mon'
        && Boolean(effectTarget.instanceId)
        && ['me', 'opp'].some((side) =>
          (game?.field?.[side]?.st || []).some(
            (stCard) =>
              stCard?.id === 's-nibelungs-ring'
              && !stCard.faceDown
              && stCard.target_instance_id === effectTarget.instanceId
          )
        );
      if (targetLockedByNibelung) {
        setAttackWarningBubble({
          id: `${pointer.sourceInstanceId}-${Date.now()}`,
          sourceInstanceId: pointer.sourceInstanceId,
          message: 'Mục tiêu không thể chọn.',
          fading: false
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


  return {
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
  };
}
