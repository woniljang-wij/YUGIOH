import { DUEL_DRAW_STAGGER_MS } from './duelMotion.js';
import { EQUIP_SPELL_CARD_IDS } from './duelTargetDrag.js';

const DUEL_PHASES = ['draw', 'standby', 'main1', 'battle', 'main2', 'end'];
const POT_OF_GREED_ID = 's-pot-of-greed';
const CARD_OF_SANCTITY_ID = 's-card-of-sanctity';
const GRACEFUL_CHARITY_ID = 's-graceful-charity';
const DICE_OF_DESTINY_ID = 's-dice-of-destiny';
const DRAW_SPELL_IDS = new Set([
  POT_OF_GREED_ID,
  CARD_OF_SANCTITY_ID,
  GRACEFUL_CHARITY_ID,
  DICE_OF_DESTINY_ID
]);
const RELOAD_ID = 's-reload';
const CARD_DESTRUCTION_ID = 's-card-destruction';
const MORPHING_JAR_ID = 'm-morphing-jar';
const SWORDS_OF_REVEALING_LIGHT_ID = 's-swords-of-revealing-light';
const GRAVITY_BIND_ID = 't-gravity-bind';
const DRAGON_CAPTURE_JAR_ID = 't-dragon-capture-jar';

function isDragonMonster(monster) {
  const race = String(
    monster?.race || monster?.monsterType || monster?.tribe || ''
  ).toLowerCase();
  return race.includes('dragon') || race.includes('rồng');
}
const DICE_STAT_MODIFIER_OPERATIONS = {
  't-skull-dice': 'divide',
  's-graceful-dice': 'multiply'
};
const TEMPORARY_CONTROL_SPELL_IDS = new Set([
  's-brain-control',
  's-change-of-heart'
]);
const TARGETED_ATTACK_LOCK_CARD_IDS = new Set([
  't-spellbinding-circle',
  't-shadow-spell',
  't-nightmare-wheel',
  't-kunai-with-chain',
  's-mask-of-the-accursed',
  's-nibelungs-ring'
]);
export const CHAIN_SPELL_TRAP_RESPONSE_IDS = new Set([
  't-trap-jammer',
  't-seven-tools-of-the-bandit',
  't-solemn-judgment',
  't-dark-bribe',
  't-magic-jammer',
  't-heavy-storm-duster',
  's-mystical-space-typhoon',
  'm-kuriboh',
  'm-electromagnetic-turtle',
  'm-blue-eyes-solid-dragon'
]);

/**
 * Lọc các lựa chọn phản hồi Chuỗi (Chain) chỉ giữ các lá phản công/ngắt hợp lệ khi đối thủ đã có mắt xích Chuỗi.
 */
export function filterVisibleChainOptions(
  responseOptions = [],
  chainLinks = [],
  oppSeat = 'ai',
  resolveCardId = (option) => option?.card_id
) {
  const options = Array.isArray(responseOptions) ? responseOptions : [];
  const hasOppChainLink = (Array.isArray(chainLinks) ? chainLinks : []).some(
    (link) => link?.player === oppSeat
  );
  if (!hasOppChainLink) return options;
  return options.filter((option) =>
    CHAIN_SPELL_TRAP_RESPONSE_IDS.has(resolveCardId(option))
  );
}

/**
 * Tính độ trễ polling PvP theo hàm mũ lùi khi có các lần đồng bộ thất bại liên tiếp.
 */
export function getPvpPollRetryDelayMs(failureCount = 0, socketOpen = false) {
  const failures = Math.max(0, Number(failureCount) || 0);
  if (failures > 0) {
    return Math.min(10000, 1200 * (2 ** Math.min(failures - 1, 4)));
  }
  return socketOpen ? 4500 : 600;
}
let drawMotionSequence = 0;

function mapCard(card) {
  if (!card) return null;
  return {
    ...card,
    name: card.name_alias || card.name,
    id: card.card_id || card.id,
    type: card.category || card.type,
    atk: card.current_atk ?? card.atk,
    def: card.current_def ?? card.def,
    baseAtk: card.base_atk ?? card.atk,
    baseDef: card.base_def ?? card.def,
    faceDown: Boolean(card.face_down),
    setTurn: card.set_turn,
    summonedTurn: card.summoned_turn,
    flipSummonedTurn: card.flip_summoned_turn,
    positionChangedTurn: card.position_changed_turn,
    allowPositionChangeOnSummonTurn: Boolean(card.allow_position_change_on_summon_turn),
    summonMethod: card.summon_method,
    cannotAttackTurn: card.cannot_attack_turn,
    cannotAttackReason: card.cannot_attack_reason || null,
    spellCounters: Number(card.spell_counters || 0),
    summonSeq: Number(card.summon_seq || 0),
    nibelungActivator: card.nibelung_activator || card.owner || null,
    cloneDragonCopied: Boolean(card.clone_dragon_copied),
    cloneDragonOriginal: card.clone_dragon_original || null
  };
}

function mapHandCard(card) {
  const mappedCard = mapCard(card);
  return mappedCard ? { ...mappedCard, faceDown: false } : mappedCard;
}

function hiddenCards(count, prefix) {
  return Array.from({ length: count }, (_, index) => ({
    id: `${prefix}-${index}`,
    faceDown: true
  }));
}

function withDrawMotions(cards, previousCards, isInitialDeal, forceRedraw) {
  const previousIds = new Set(
    (previousCards || []).map((card) => card.instance_id || card.id)
  );
  let drawIndex = 0;
  return cards.map((card) => {
    const cardId = card.instance_id || card.id;
    if (!isInitialDeal && !forceRedraw && previousIds.has(cardId)) return card;
    const motionIndex = drawIndex++;
    return {
      ...card,
      _motion: `${cardId}-${++drawMotionSequence}-draw`,
      _motionDelay: motionIndex * DUEL_DRAW_STAGGER_MS
    };
  });
}

function withPlacementMotions(cards, previousCards, isInitialDeal) {
  if (isInitialDeal) return cards;
  const previousIds = new Set(
    (previousCards || []).map((card) => card?.instance_id).filter(Boolean)
  );
  return cards.map((card) => {
    if (!card?.instance_id || previousIds.has(card.instance_id)) return card;
    const isCloneToken = (card.card_id || card.id) === 'token-clone';
    return {
      ...card,
      _motion: `${card.instance_id}-${++drawMotionSequence}-${isCloneToken ? 'clone' : 'summon'}`
    };
  });
}

function mapPlayer(
  player,
  side,
  previousHand,
  previousMonsters,
  previousSpellTraps,
  previousFieldZone,
  isInitialDeal,
  forceRedraw
) {
  const hand = side === 'me'
    ? player.hand.map(mapHandCard)
    : hiddenCards(player.hand_count, `${side}-hand`);
  return {
    lp: player.lp,
    hand: withDrawMotions(hand, previousHand, isInitialDeal, forceRedraw),
    deck: hiddenCards(player.deck_count, `${side}-deck`),
    extraDeck: Array.isArray(player.extra_deck)
      ? player.extra_deck.map(mapCard)
      : hiddenCards(player.extra_deck_count || 0, `${side}-extra`),
    grave: player.graveyard.map(mapCard),
    banished: player.banished.map(mapCard),
    mon: withPlacementMotions(
      player.monster_zone.map(mapCard),
      previousMonsters,
      isInitialDeal
    ),
    st: withPlacementMotions(
      player.spell_trap_zone.map(mapCard),
      previousSpellTraps,
      isInitialDeal
    ),
    fieldZone: withPlacementMotions(
      (player.field_zone || [null]).map(mapCard),
      previousFieldZone,
      isInitialDeal
    )
  };
}

export function mapDuelMatch(
  match,
  previousGame = null,
  { forceRedrawSides = [] } = {}
) {
  const mySeat = match?.viewer_side === 'ai' ? 'ai' : 'player';
  const oppSeat = mySeat === 'player' ? 'ai' : 'player';
  const toSide = (seat) => (seat === mySeat ? 'me' : seat === oppSeat ? 'opp' : null);
  const toRelativeSeat = (seat) => (seat === mySeat ? 'player' : seat === oppSeat ? 'ai' : seat ?? null);

  const previousMonsters = previousGame
    ? [...previousGame.field.me.mon, ...previousGame.field.opp.mon]
    : null;
  const players = {
    me: mapPlayer(
      match.players[mySeat],
      'me',
      previousGame?.hand.me,
      previousMonsters,
      previousGame?.field.me.st,
      previousGame?.field?.me?.fieldZone,
      !previousGame,
      forceRedrawSides.includes('me')
    ),
    opp: mapPlayer(
      match.players[oppSeat],
      'opp',
      previousGame?.hand.opp,
      previousMonsters,
      previousGame?.field.opp.st,
      previousGame?.field?.opp?.fieldZone,
      !previousGame,
      forceRedrawSides.includes('opp')
    )
  };
  const pendingDecision = match.pending_decision
    ? {
      ...match.pending_decision,
      ...(Array.isArray(match.pending_decision.eligible_cards)
        ? {
          eligible_cards: match.pending_decision.eligible_cards.map((entry) => ({
            ...mapCard(entry),
            zone: entry.zone
          }))
        }
        : {})
    }
    : null;
  const pendingSource = pendingDecision
    ? [
      ...players.me.hand,
      ...players.me.grave,
      ...players.me.banished,
      ...players.me.mon,
      ...players.me.st
    ].find(
      (card) => card?.instance_id === pendingDecision.source_instance_id
    )
    : null;
  const isFieldCardSelection = pendingDecision?.type === 'select_field_cards';
  const isGraveyardCardSelection = pendingDecision?.type === 'select_graveyard_card';
  const isDeckCardSelection = pendingDecision?.type === 'select_deck_card';
  const isBlueEyesSummonSelection = pendingDecision?.type === 'select_blue_eyes_summon';
  const isTargetSelection = isFieldCardSelection
    || isGraveyardCardSelection
    || isDeckCardSelection
    || isBlueEyesSummonSelection;
  const rawChain = match.chain;
  const normalizedChain = rawChain ? {
    ...rawChain,
    priority_player: toRelativeSeat(rawChain.priority_player),
    links: Array.isArray(rawChain.links)
      ? rawChain.links.map((link) => (
        link && typeof link === 'object'
          ? { ...link, player: toRelativeSeat(link.player) }
          : link
      ))
      : []
  } : rawChain;

  const normalizeControlMonsters = (cards = []) => cards.map((card) => (
    card?.temporary_control?.return_to
      ? {
        ...card,
        temporary_control: {
          ...card.temporary_control,
          return_to: toSide(card.temporary_control.return_to) || card.temporary_control.return_to
        }
      }
      : card
  ));

  const mappedGame = {
    authoritative: true,
    matchId: match.match_id,
    mode: match.mode || previousGame?.mode || 'ai',
    viewerSide: mySeat,
    version: Number(match.version || 1),
    abandonBy: toSide(match.abandon_by),
    waitingForOpponentDecision: match.waiting_for_opponent_decision
      ? {
        ...match.waiting_for_opponent_decision,
        player: toSide(match.waiting_for_opponent_decision.player)
      }
      : null,
    profile: {
      me: {
        name: match.players[mySeat].player_name
          || previousGame?.profile?.me?.name
          || '',
        selectedCharacterId: match.players[mySeat].selected_character_id
          || previousGame?.profile?.me?.selectedCharacterId
          || null,
        selectedAvatarId: match.players[mySeat].selected_avatar_id !== undefined
          ? match.players[mySeat].selected_avatar_id
          : (previousGame?.profile?.me?.selectedAvatarId || null)
      },
      opp: {
        name: match.players[oppSeat].player_name
          || previousGame?.profile?.opp?.name
          || (match.mode === 'pvp' ? 'Đối thủ' : 'Đối thủ AI'),
        selectedCharacterId: match.players[oppSeat].selected_character_id
          || previousGame?.profile?.opp?.selectedCharacterId
          || null,
        selectedAvatarId: match.players[oppSeat].selected_avatar_id !== undefined
          ? match.players[oppSeat].selected_avatar_id
          : (previousGame?.profile?.opp?.selectedAvatarId || null)
      }
    },
    turn: toSide(match.turn_player),
    firstPlayer: toSide(match.first_player),
    phaseIndex: DUEL_PHASES.indexOf(match.phase),
    turnCount: match.turn,
    turnTimer: match.turn_timer
      ? (() => {
        const rawOffset = match.turn_timer.server_now_epoch_ms - Date.now();
        return {
          ...match.turn_timer,
          // Bỏ qua độ trễ truyền mạng dưới 2 giây để hai client dùng chung chính xác deadline_epoch_ms
          client_offset_ms: Math.abs(rawOffset) < 2000 ? 0 : rawOffset
        };
      })()
      : null,
    selected: null,
    selectedPosition: 'attack',
    selectedTargets: [],
    attackingIndex: null,
    effectMode: ['discard', 'tricky_discard', 'spell_recovery_discard', 'twin_twisters_discard', 'burning_dragon_discard'].includes(pendingDecision?.type)
      ? 'discard-for-effect'
      : isTargetSelection
        ? 'targeted-effect'
        : null,
    pendingEffect: pendingDecision ? {
      sourceInstanceId: pendingDecision.source_instance_id,
      card: pendingSource,
      player: 'me',
      ...(isTargetSelection
        ? {
          targetMode: pendingDecision.target_mode || 'field-spell-trap',
          minTargets: pendingDecision.min_count ?? pendingDecision.count ?? 0,
          maxTargets: pendingDecision.max_count ?? pendingDecision.count,
          ...(Number.isInteger(pendingDecision.dice_roll)
            ? { diceRoll: pendingDecision.dice_roll }
            : {}),
          singleTarget: (
            ['deck-own-spell', 'deck-or-hand-blue-eyes-summon', 'hand-deck-grave-blue-eyes', 'mana-dark-magician-girl-summon', 'summon-dice-summon', 'hand-spellcaster', 'hand-monster', 'clone-dragon-field-monster'].includes(pendingDecision.target_mode)
            || (
              isGraveyardCardSelection
              && (pendingDecision.max_count ?? pendingDecision.count ?? 1) <= 1
            )
            || (
              pendingDecision.target_mode === 'field-opponent-monster'
              && pendingDecision.effect_card_id !== 's-dicephoon'
            )
            || (
              ['s-dicephoon', 's-emergency-provisions'].includes(pendingDecision.effect_card_id)
              && (pendingDecision.max_count ?? 1) <= 1
            )
          ),
          targetSide: toSide(pendingDecision.target_player)
        }
        : {})
    } : null,
    pendingDiscardCount: pendingDecision?.count || 0,
    pendingDiscardIds: [],
    chain: normalizedChain,
    pendingDecision,
    battleDestructionProtection: {
      me: Boolean(match.battle_destruction_protection?.[mySeat]),
      opp: Boolean(match.battle_destruction_protection?.[oppSeat])
    },
    whiteStoneEffectUsed: Boolean(match.white_stone_effect_used),
    maidenEffectUsed: Boolean(match.maiden_effect_used),
    attacked: {
      me: match.attacked[mySeat],
      opp: match.attacked[oppSeat]
    },
    normalSummonUsed: {
      me: match.normal_summon_used[mySeat],
      opp: match.normal_summon_used[oppSeat]
    },
    summonedMonsterThisTurn: {
      me: Boolean(match.summoned_monster_this_turn?.[mySeat]),
      opp: Boolean(match.summoned_monster_this_turn?.[oppSeat])
    },
    fluteDragonSummonsRemaining: {
      me: Number(match.flute_dragon_summons_remaining?.[mySeat] || 0),
      opp: Number(match.flute_dragon_summons_remaining?.[oppSeat] || 0)
    },
    pendingBattleAttackerSide: toSide(match.pending_battle?.attacker_player),
    pendingBattle: match.pending_battle ? {
      attackerInstanceId: match.pending_battle.attacker_instance_id,
      defenderInstanceId: match.pending_battle.defender_instance_id,
      awaitingResolution: Boolean(match.pending_battle.awaiting_resolution),
      revealedFaceDown: Boolean(match.pending_battle.revealed_face_down)
    } : null,
    lastDiceRoll: match.last_dice_roll ? {
      seq: Number(match.last_dice_roll.seq || 0),
      value: Number(match.last_dice_roll.value || 1),
      cardId: match.last_dice_roll.card_id || '',
      player: toSide(match.last_dice_roll.player) || 'me',
      sourceInstanceId: match.last_dice_roll.source_instance_id || null
    } : null,
    lastCoinToss: match.last_coin_toss ? {
      seq: Number(match.last_coin_toss.seq || 0),
      heads: Boolean(match.last_coin_toss.heads),
      cardId: match.last_coin_toss.card_id || '',
      player: toSide(match.last_coin_toss.player) || 'me',
      sourceInstanceId: match.last_coin_toss.source_instance_id || null
    } : null,
    lastResolvedChain: match.last_resolved_chain ? {
      seq: Number(match.last_resolved_chain.seq || 0),
      links: Array.isArray(match.last_resolved_chain.links)
        ? match.last_resolved_chain.links.map((link) => ({
          sourceInstanceId: link?.source_instance_id || null,
          cardId: link?.card_id || '',
          player: toSide(link?.player) || 'me',
          negated: Boolean(link?.negated)
        }))
        : []
    } : null,
    lastSliferTriggers: Array.isArray(match.last_slifer_triggers)
      ? match.last_slifer_triggers.map((entry) => ({
        seq: Number(entry.seq || 0),
        sliferSide: toSide(entry.slifer_player) || 'me',
        sliferInstanceId: entry.slifer_instance_id || null,
        targetSide: toSide(entry.target_player) || 'me',
        targetInstanceId: entry.target_instance_id || null,
        targetZoneIndex: Number.isInteger(entry.target_zone_index) ? entry.target_zone_index : 0,
        stat: entry.stat === 'def' ? 'def' : 'atk',
        preAtk: Number(entry.pre_atk ?? 0),
        preDef: Number(entry.pre_def ?? 0),
        postAtk: Number(entry.post_atk ?? 0),
        postDef: Number(entry.post_def ?? 0),
        destroyed: Boolean(entry.destroyed),
        monster: entry.monster ? mapCard(entry.monster) : null
      }))
      : [],
    lastMobiusTriggers: Array.isArray(match.last_mobius_triggers)
      ? match.last_mobius_triggers.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : -1,
        targets: Array.isArray(entry.targets)
          ? entry.targets.map((target) => ({
            targetSide: toSide(target.target_player) || 'opp',
            targetZone: target.target_zone === 'field_zone' ? 'fieldZone' : 'st',
            targetZoneIndex: Number.isInteger(target.target_zone_index) ? target.target_zone_index : 0,
            targetInstanceId: target.target_instance_id || null,
            destroyed: Boolean(target.destroyed)
          }))
          : []
      }))
      : [],
    lastBlackLusterTriggers: Array.isArray(match.last_black_luster_triggers)
      ? match.last_black_luster_triggers.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : -1,
        targetSide: toSide(entry.target_player) || 'opp',
        targetZoneIndex: Number.isInteger(entry.target_zone_index) ? entry.target_zone_index : -1,
        targetInstanceId: entry.target_instance_id || null,
        banished: Boolean(entry.banished),
        destination: entry.destination === 'graveyard' ? 'graveyard' : 'banished'
      }))
      : [],
    lastHandRevealEvents: Array.isArray(match.last_hand_reveal_events)
      ? match.last_hand_reveal_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        revealedInstanceId: entry.revealed_instance_id || null,
        sourceInstanceId: entry.source_instance_id || null,
        card: entry.card ? mapCard(entry.card) : null
      }))
      : [],
    lastChaosEmperorTriggers: Array.isArray(match.last_chaos_emperor_triggers)
      ? match.last_chaos_emperor_triggers.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : -1,
        targets: Array.isArray(entry.targets)
          ? entry.targets.map((target) => ({
            targetSide: toSide(target.target_player) || 'opp',
            targetZone:
              target.target_zone === 'monster_zone'
                ? 'mon'
                : target.target_zone === 'spell_trap_zone'
                  ? 'st'
                  : target.target_zone === 'field_zone'
                    ? 'fieldZone'
                    : 'hand',
            targetZoneIndex: Number.isInteger(target.target_zone_index) ? target.target_zone_index : 0,
            targetInstanceId: target.target_instance_id || null,
            sent: Boolean(target.sent)
          }))
          : []
      }))
      : [],
    lastRingOfDefenseEvents: Array.isArray(match.last_ring_of_defense_events)
      ? match.last_ring_of_defense_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : -1,
        negatedDamage: Number(entry.negated_damage || 0),
        card: entry.card ? mapCard(entry.card) : null
      }))
      : [],
    lastLacoodaEvents: Array.isArray(match.last_lacooda_events)
      ? match.last_lacooda_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : -1,
        kind: entry.kind || 'effect',
        negatedCardId: entry.negated_card_id || null,
        negatedSourceInstanceId: entry.negated_source_instance_id || null
      }))
      : [],
    lastNibelungDrawEvents: Array.isArray(match.last_nibelung_draw_events)
      ? match.last_nibelung_draw_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        drawnCount: Number(entry.drawn_count || 0),
        discardedInstanceId: entry.discarded_instance_id || null,
        discardedCard: entry.discarded_card ? mapCard(entry.discarded_card) : null
      }))
      : [],
    lastDangerousMachineEvents: Array.isArray(match.last_dangerous_machine_events)
      ? match.last_dangerous_machine_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : 0,
        roll: Number(entry.roll || 1),
        outcome: entry.outcome || 'noop',
        affectedInstanceIds: Array.isArray(entry.affected_instance_ids)
          ? entry.affected_instance_ids.filter(Boolean)
          : [],
        affectedZoneKind: entry.affected_zone_kind || null,
        affectedZoneIndex: Number.isInteger(entry.affected_zone_index)
          ? entry.affected_zone_index
          : null
      }))
      : [],
    lastSolidDragonNegateEvents: Array.isArray(match.last_solid_dragon_negate_events)
      ? match.last_solid_dragon_negate_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : null,
        autoTriggered: Boolean(entry.auto_triggered),
        targetSide: toSide(entry.target_player) || 'opp',
        targetInstanceId: entry.target_instance_id || null,
        targetZoneIndex: Number.isInteger(entry.target_zone_index) ? entry.target_zone_index : null
      }))
      : [],
    lastSolidDragonReturnEvents: Array.isArray(match.last_solid_dragon_return_events)
      ? match.last_solid_dragon_return_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : null,
        afterDestruction: Boolean(entry.after_destruction),
        card: entry.card ? mapCard(entry.card) : null
      }))
      : [],
    lastStandbyLpEvents: Array.isArray(match.last_standby_lp_events)
      ? match.last_standby_lp_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        cardId: entry.card_id || '',
        sourceInstanceId: entry.source_instance_id || null,
        zoneKind: entry.zone_kind === 'mon' ? 'mon' : 'st',
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : 0,
        lpDelta: Number(entry.lp_delta || 0),
        lpBefore: entry.lp_before != null ? Number(entry.lp_before) : null,
        lpAfter: entry.lp_after != null ? Number(entry.lp_after) : null
      }))
      : [],
    lastRykoAutoEvents: Array.isArray(match.last_ryko_auto_events)
      ? match.last_ryko_auto_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : 0,
        targetSide: toSide(entry.target_player) || 'opp',
        targetInstanceId: entry.target_instance_id || null,
        targetZoneKind: entry.target_zone_kind || 'mon',
        targetZoneIndex: Number.isInteger(entry.target_zone_index) ? entry.target_zone_index : 0
      }))
      : [],
    lastThousandKnivesEvents: Array.isArray(match.last_thousand_knives_events)
      ? match.last_thousand_knives_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        targetSide: toSide(entry.target_player) || 'opp',
        targetInstanceId: entry.target_instance_id || null,
        targetZoneIndex: Number.isInteger(entry.target_zone_index) ? entry.target_zone_index : 0
      }))
      : [],
    lastDarkBurningMagicEvents: Array.isArray(match.last_dark_burning_magic_events)
      ? match.last_dark_burning_magic_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        dmInstanceId: entry.dm_instance_id || null,
        dmZoneIndex: Number.isInteger(entry.dm_zone_index) ? entry.dm_zone_index : -1,
        dmgInstanceId: entry.dmg_instance_id || null,
        dmgZoneIndex: Number.isInteger(entry.dmg_zone_index) ? entry.dmg_zone_index : -1,
        targetSide: toSide(entry.target_player) || 'opp',
        destroyedMonsterIds: Array.isArray(entry.destroyed_monster_ids) ? entry.destroyed_monster_ids : [],
        destroyedStIds: Array.isArray(entry.destroyed_st_ids) ? entry.destroyed_st_ids : [],
        destroyedFieldIds: Array.isArray(entry.destroyed_field_ids) ? entry.destroyed_field_ids : []
      }))
      : [],
    lastCloneDragonCopyEvents: Array.isArray(match.last_clone_dragon_copy_events)
      ? match.last_clone_dragon_copy_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceZoneIndex: Number.isInteger(entry.source_zone_index) ? entry.source_zone_index : -1,
        targetSide: toSide(entry.target_player) || 'opp',
        targetInstanceId: entry.target_instance_id || null,
        targetZoneIndex: Number.isInteger(entry.target_zone_index) ? entry.target_zone_index : -1,
        copiedCardId: entry.copied_card_id || null
      }))
      : [],
    lastBurstStreamEvents: Array.isArray(match.last_burst_stream_events)
      ? match.last_burst_stream_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        blueEyesInstanceId: entry.blue_eyes_instance_id || null,
        blueEyesZoneIndex: Number.isInteger(entry.blue_eyes_zone_index) ? entry.blue_eyes_zone_index : -1,
        targetSide: toSide(entry.target_player) || 'opp',
        destroyedMonsterIds: Array.isArray(entry.destroyed_monster_ids) ? entry.destroyed_monster_ids : []
      }))
      : [],
    lastCyberJarEvents: Array.isArray(match.last_cyber_jar_events)
      ? match.last_cyber_jar_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        drawnCounts: {
          me: Number(entry.drawn_counts?.[mySeat] ?? 0),
          opp: Number(entry.drawn_counts?.[oppSeat] ?? 0)
        },
        summons: Array.isArray(entry.summons)
          ? entry.summons.map((summon) => ({
            side: toSide(summon.player) || 'me',
            zoneIndex: Number.isInteger(summon.zone_index) ? summon.zone_index : 0,
            instanceId: summon.instance_id || summon.card?.instance_id || null,
            card: summon.card ? mapCard(summon.card) : null
          }))
          : []
      }))
      : [],
    lastCatapultFireballs: Array.isArray(match.last_catapult_fireballs)
      ? match.last_catapult_fireballs.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        damage: Number(entry.damage ?? 0)
      }))
      : [],
    lastGiantGermEvents: Array.isArray(match.last_giant_germ_events)
      ? match.last_giant_germ_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        controllerSide: toSide(entry.controller) || 'me',
        damagedSide: toSide(entry.damaged_player) || 'opp',
        damage: Number(entry.damage ?? 0),
        lpBefore: entry.lp_before != null ? Number(entry.lp_before) : null,
        lpAfter: entry.lp_after != null ? Number(entry.lp_after) : null,
        summonedInstanceIds: Array.isArray(entry.summoned_instance_ids)
          ? entry.summoned_instance_ids.filter(Boolean)
          : []
      }))
      : [],
    lastKunaiChainEvents: Array.isArray(match.last_kunai_chain_events)
      ? match.last_kunai_chain_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        attackerInstanceId: entry.attacker_instance_id || null,
        equipTargetInstanceId: entry.equip_target_instance_id || null,
        preBoostAtk: entry.pre_boost_atk != null ? Number(entry.pre_boost_atk) : null,
        postBoostAtk: entry.post_boost_atk != null ? Number(entry.post_boost_atk) : null
      }))
      : [],
    lastGraveRevealEvents: Array.isArray(match.last_grave_reveal_events)
      ? match.last_grave_reveal_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        instanceId: entry.instance_id || null,
        cardId: entry.card_id || null,
        wasFaceDown: Boolean(entry.was_face_down),
        operation: entry.operation || null,
        card: entry.card ? mapCard(entry.card) : null
      }))
      : [],
    lastMirrorSpellEvents: Array.isArray(match.last_mirror_spell_events)
      ? match.last_mirror_spell_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        trapInstanceId: entry.trap_instance_id || null,
        spellInstanceId: entry.spell_instance_id || null,
        zoneKind: entry.zone_kind === 'field' ? 'field' : 'st',
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : 0,
        staysOnField: Boolean(entry.stays_on_field),
        spellCard: entry.spell_card ? mapCard(entry.spell_card) : null
      }))
      : [],
    lastScarecrowEvents: Array.isArray(match.last_scarecrow_events)
      ? match.last_scarecrow_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        trapSide: toSide(entry.trap_player) || 'me',
        trapZoneIndex: Number.isInteger(entry.trap_zone_index) ? entry.trap_zone_index : -1,
        trapInstanceId: entry.trap_instance_id || null,
        trapCardId: entry.trap_card_id || 't-scrap-iron-scarecrow',
        trapCard: entry.trap_card ? mapCard(entry.trap_card) : null,
        attackerSide: toSide(entry.attacker_player) || 'me',
        attackerInstanceId: entry.attacker_instance_id || null,
        defenderInstanceId: entry.defender_instance_id || null
      }))
      : [],
    kuribohLifeShield: {
      me: Number(match.kuriboh_life_shield?.[mySeat] || 0),
      opp: Number(match.kuriboh_life_shield?.[oppSeat] || 0)
    },
    lastKuribohLifeShieldEvents: Array.isArray(match.last_kuriboh_life_shield_events)
      ? match.last_kuriboh_life_shield_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        instanceId: entry.kuriboh_instance_id || entry.instance_id || null,
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : 0,
        count: Number(entry.shield_count ?? entry.count ?? 0)
      }))
      : [],
    lastLifeShieldBreakEvents: Array.isArray(match.last_life_shield_break_events)
      ? match.last_life_shield_break_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        remainingCount: Number(entry.remaining_count || 0)
      }))
      : [],
    lastSpellCounterEvents: Array.isArray(match.last_spell_counter_events)
      ? match.last_spell_counter_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        cardId: entry.card_id || null,
        instanceId: entry.source_instance_id || entry.instance_id || null,
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : 0,
        count: Number(entry.count || 0),
        triggeredSummon: Boolean(entry.triggered_summon),
        preTributeAtk: entry.pre_tribute_atk ?? null,
        preTributeDef: entry.pre_tribute_def ?? null,
        summonTargetId: entry.summoned_card_id || entry.summon_target_id || null,
        summonedInstanceId: entry.summoned_instance_id || null,
        summonedFromZone: entry.summoned_from_zone || null,
        summonedZoneIndex: Number.isInteger(entry.summoned_zone_index) ? entry.summoned_zone_index : 0
      }))
      : [],
    lastRebornEvents: Array.isArray(match.last_reborn_events)
      ? match.last_reborn_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        sourceCardId: entry.source_card_id || 's-monster-reborn',
        targetInstanceId: entry.target_instance_id || null,
        graveSide: toSide(entry.grave_owner) || 'me',
        zoneIndex: Number.isInteger(entry.zone_index) ? entry.zone_index : 0,
        card: entry.card ? mapCard(entry.card) : null
      }))
      : [],
    robbinGoblinEventSeq: Number(match.robbin_goblin_seq || 0),
    lastRobbinGoblinEvents: Array.isArray(match.last_robbin_goblin_events)
      ? match.last_robbin_goblin_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        targetSide: toSide(entry.target_player) || 'opp',
        trapInstanceId: entry.trap_instance_id || null,
        discardedCard: entry.discarded_card ? mapCard(entry.discarded_card) : null
      }))
      : [],
    diffusionEventSeq: Number(match.diffusion_seq || 0),
    lastDiffusionEvents: Array.isArray(match.last_diffusion_events)
      ? match.last_diffusion_events.map((entry) => ({
        seq: Number(entry.seq || 0),
        side: toSide(entry.player) || 'me',
        sourceInstanceId: entry.source_instance_id || null,
        targetInstanceId: entry.target_instance_id || null,
        destroyedInstanceIds: Array.isArray(entry.destroyed_instance_ids)
          ? entry.destroyed_instance_ids
          : [],
        totalDamage: Number(entry.total_damage || 0)
      }))
      : [],
    drawnThisTurn: match.drawn_this_turn,
    firstTurn: match.turn === 1 && match.first_player === mySeat,
    lp: { me: players.me.lp, opp: players.opp.lp },
    busy: false,
    over: match.over,
    winner: toSide(match.winner),
    exodiaWinner: toSide(match.exodia_winner),
    deck: { me: players.me.deck, opp: players.opp.deck },
    extraDeck: { me: players.me.extraDeck, opp: players.opp.extraDeck },
    hand: { me: players.me.hand, opp: players.opp.hand },
    grave: { me: players.me.grave, opp: players.opp.grave },
    banished: { me: players.me.banished, opp: players.opp.banished },
    field: {
      me: {
        mon: normalizeControlMonsters(players.me.mon),
        st: players.me.st,
        fieldZone: players.me.fieldZone
      },
      opp: {
        mon: normalizeControlMonsters(players.opp.mon),
        st: players.opp.st,
        fieldZone: players.opp.fieldZone
      }
    },
    log: previousGame?.log || [],
    logId: previousGame?.logId || 0,
    motionId: previousGame?.motionId || 0,
    logOpen: previousGame?.logOpen || false,
    ready: true
  };

  if (previousGame?.field) {
    const returns = getFieldToHandReturns(previousGame, mappedGame);
    if (returns.length) {
      const stripMotion = (card) => {
        if (!card || (card._motion == null && card._motionDelay == null)) return card;
        const { _motion, _motionDelay, ...rest } = card;
        return rest;
      };
      const returnedMeIds = new Set(
        returns.filter((item) => item.toSide === 'me').map((item) => item.instanceId)
      );
      let remainingOppReturns = returns.filter((item) => item.toSide === 'opp').length;
      const nextMeHand = returnedMeIds.size
        ? mappedGame.hand.me.map((card) => (returnedMeIds.has(card?.instance_id) ? stripMotion(card) : card))
        : mappedGame.hand.me;
      const nextOppHand = remainingOppReturns > 0
        ? mappedGame.hand.opp.slice().reverse().map((card) => {
          if (remainingOppReturns > 0 && card?._motion?.endsWith('-draw')) {
            remainingOppReturns -= 1;
            return stripMotion(card);
          }
          return card;
        }).reverse()
        : mappedGame.hand.opp;
      return {
        ...mappedGame,
        hand: {
          ...mappedGame.hand,
          me: nextMeHand,
          opp: nextOppHand
        }
      };
    }
  }

  return mappedGame;
}

export function mergeDuelPlayerProfile(match, user) {
  const viewerSeat = match?.viewer_side === 'ai' ? 'ai' : 'player';
  const currentPlayer = match?.players?.[viewerSeat] || {};
  return {
    ...match,
    players: {
      ...match.players,
      [viewerSeat]: {
        ...currentPlayer,
        player_name: user.player_name
          || user.username
          || currentPlayer.player_name
          || '',
        selected_character_id: user.selected_character_id
          ?? currentPlayer.selected_character_id
          ?? null
      }
    }
  };
}

export function isTrapDisabledByJinzo(game, trapOwner) {
  const jinzoController = trapOwner === 'me' ? 'opp' : 'me';
  return Boolean(
    game?.field?.[jinzoController]?.mon?.some(
      (card) => card?.id === 'm-jinzo'
        && !card.faceDown
        && !card.monster_effects_negated
    )
  );
}

export function isMonsterAttackLockedBySpellTrap(game, side, monster) {
  if ((side !== 'me' && side !== 'opp') || !monster) return false;
  if (
    Number.isInteger(monster.cannot_attack_until_turn)
    && Number.isInteger(game?.turnCount)
    && monster.cannot_attack_until_turn >= game.turnCount
  ) return true;
  if (
    ['m-black-luster-soldier-envoy-of-the-beginning', 'm-blue-eyes-alternative-white-dragon'].includes(monster.id)
    && Number.isInteger(monster.cannot_attack_turn)
    && Number.isInteger(game?.turnCount)
    && monster.cannot_attack_turn === game.turnCount
  ) return true;
  if (monster.faceDown) return false;
  const monsterInstanceId = monster.instance_id || monster.id;
  if (!monsterInstanceId) return false;

  const unresolvedChainSourceIds = new Set(
    game?.chain?.status === 'open'
      ? (game.chain.links || [])
        .map((link) => link?.source_instance_id)
        .filter(Boolean)
      : []
  );
  const isActiveLockCard = (card) => Boolean(
    card
    && !card.faceDown
    && !card._transientPreview
    && !unresolvedChainSourceIds.has(card.instance_id)
  );
  const opposingSide = side === 'me' ? 'opp' : 'me';
  const opposingEffects = game?.field?.[opposingSide]?.st || [];
  if (opposingEffects.some(
    (card) => isActiveLockCard(card)
      && card.id === SWORDS_OF_REVEALING_LIGHT_ID
  )) return true;

  const level = Number(monster.level ?? monster.lv);
  if (
    level >= 4
    && opposingEffects.some(
      (card) => isActiveLockCard(card)
        && card.id === GRAVITY_BIND_ID
        && !isTrapDisabledByJinzo(game, opposingSide)
    )
  ) return true;

  if (
    isDragonMonster(monster)
    && opposingEffects.some(
      (card) => isActiveLockCard(card)
        && card.id === DRAGON_CAPTURE_JAR_ID
        && !isTrapDisabledByJinzo(game, opposingSide)
    )
  ) return true;

  return ['me', 'opp'].some((owner) =>
    (game?.field?.[owner]?.st || []).some((card) => {
      if (
        !isActiveLockCard(card)
        || !TARGETED_ATTACK_LOCK_CARD_IDS.has(card.id)
        || card.target_instance_id !== monsterInstanceId
      ) return false;
      const isTrap = card.type === 'trap' || card.category === 'trap';
      return !isTrap || !isTrapDisabledByJinzo(game, owner);
    })
  );
}

export function getAiActivatedSpellTrap(previousGame, stageGame, side = 'opp') {
  const actorSide = side === 'me' ? 'me' : 'opp';
  const previousOppTrapIds = new Set(
    (previousGame?.field?.[actorSide]?.st || [])
      .filter(Boolean)
      .map((card) => card.instance_id)
  );
  const previousGraveIds = new Set(
    (previousGame?.grave?.[actorSide] || []).map((card) => card?.instance_id)
  );
  for (let index = 0; index < 5; index += 1) {
    const card = stageGame?.field?.[actorSide]?.st?.[index];
    if (!card) continue;
    const previousCard = previousGame?.field?.[actorSide]?.st?.[index];
    if (
      !card.faceDown
      && (
        !previousOppTrapIds.has(card.instance_id)
        || previousCard?.faceDown
      )
    ) {
      const previousHandLen = (previousGame?.hand?.[actorSide] || []).length;
      const stageHandLen = (stageGame?.hand?.[actorSide] || []).length;
      const deckDecreased = (stageGame?.deck?.[actorSide]?.length || 0)
        < (previousGame?.deck?.[actorSide]?.length || 0);
      if (
        !previousOppTrapIds.has(card.instance_id)
        && !previousGraveIds.has(card.instance_id)
        && (
          previousHandLen > stageHandLen
          || (previousHandLen > 0 && deckDecreased)
        )
      ) {
        return {
          card,
          index: Math.floor((previousHandLen - 1) / 2),
          source: 'hand'
        };
      }
      return { card, index };
    }
  }

  const newGraveCards = (stageGame?.grave?.[actorSide] || []).filter(
    (card) => card?.instance_id
      && !previousGraveIds.has(card.instance_id)
  );
  const previousOppStCards = (previousGame?.field?.[actorSide]?.st || []).filter(Boolean);
  const previousOppStIds = new Set(previousOppStCards.map((card) => card.instance_id));
  const faceUpPrevOppStIds = new Set(
    previousOppStCards.filter((card) => !card.faceDown).map((card) => card.instance_id)
  );
  const previousOppMonIds = new Set(
    (previousGame?.field?.[actorSide]?.mon || []).filter(Boolean).map((card) => card.instance_id)
  );
  const newGraveSpellTraps = newGraveCards.filter((card) =>
    ['spell', 'trap'].includes(
      String(card.category || card.type || '').toLowerCase()
    )
  );
  // Khi bài Phép/Bẫy nguồn giải quyết xong mới vào Mộ (sau các lá bị phá hủy/bỏ làm cost),
  // ưu tiên lá Phép/Bẫy ngửa trên sân hoặc lá Phép/Bẫy vào Mộ sau cùng không phải quái thú.
  const newGraveCard = (
    [...newGraveSpellTraps]
      .reverse()
      .find((card) => faceUpPrevOppStIds.has(card.instance_id))
    || [...newGraveSpellTraps]
      .reverse()
      .find((card) => previousOppStIds.has(card.instance_id))
    || [...newGraveSpellTraps]
      .reverse()
      .find((card) => !previousOppMonIds.has(card.instance_id))
    || [...newGraveCards].reverse()[0]
    || null
  );
  if (newGraveCard) {
    const index = (previousGame?.field?.[actorSide]?.st || []).findIndex(
      (card) => card?.instance_id === newGraveCard.instance_id
    );
    if (index >= 0) return { card: newGraveCard, index };

    const previousHand = previousGame?.hand?.[actorSide] || [];
    let handIndex = previousHand.findIndex(
      (card) => card?.instance_id === newGraveCard.instance_id
    );
    if (
      handIndex < 0
      && ['spell', 'trap'].includes(
        String(newGraveCard.category || newGraveCard.type || '').toLowerCase()
      )
      && (
        previousHand.length > (stageGame?.hand?.[actorSide] || []).length
        || (
          stageGame?.phaseIndex !== 1
          && previousGame?.phaseIndex !== 1
          && previousHand.length > 0
          && (stageGame?.deck?.[actorSide]?.length || 0) < (previousGame?.deck?.[actorSide]?.length || 0)
        )
      )
    ) {
      handIndex = Math.floor((previousHand.length - 1) / 2);
    }
    if (handIndex >= 0) {
      return { card: newGraveCard, index: handIndex, source: 'hand' };
    }
  }
  return null;
}

export function getAiDiscardedCards(previousGame, stageGame, side = 'opp') {
  const actorSide = side === 'me' ? 'me' : 'opp';
  const discardCount = (previousGame?.hand?.[actorSide]?.length || 0)
    - (stageGame?.hand?.[actorSide]?.length || 0);
  if (discardCount <= 0) return [];

  const previousGraveIds = new Set(
    (previousGame?.grave?.[actorSide] || []).map((card) => card?.instance_id)
  );
  return (stageGame?.grave?.[actorSide] || [])
    .filter((card) =>
      card?.instance_id && !previousGraveIds.has(card.instance_id)
    )
    .slice(-discardCount);
}

export function getRevivedJamCards(previousGame, nextGame) {
  if (!previousGame?.field || !nextGame?.field) return [];
  const revived = [];
  ['me', 'opp'].forEach((side) => {
    (nextGame.field[side].mon || []).forEach((card, nextIndex) => {
      if (!card?.instance_id || (card.id !== 'm-revival-jam' && card.id !== 'token-kuriboh')) return;
      const prevIndex = (previousGame.field[side].mon || []).findIndex(
        (prevCard) => prevCard?.instance_id === card.instance_id
      );
      if (prevIndex < 0) return;
      const prevCard = previousGame.field[side].mon[prevIndex];
      if (Number(card.revival_count || 0) > Number(prevCard?.revival_count || 0)) {
        revived.push({
          side,
          prevIndex,
          nextIndex,
          instanceId: card.instance_id,
          card
        });
      }
    });
  });
  return revived;
}

export function isDeckReturningEquipCard(card, side, previousGame, resolvedGame) {
  if (!card?.instance_id || !EQUIP_SPELL_CARD_IDS.has(card.id)) return false;
  const stillOnField = ['me', 'opp'].some((checkSide) =>
    (resolvedGame?.field?.[checkSide]?.st || []).some(
      (currentCard) => currentCard?.instance_id === card.instance_id
    )
  );
  if (stillOnField) return false;
  const inGraveOrBanished = ['me', 'opp'].some((checkSide) =>
    (resolvedGame?.grave?.[checkSide] || []).some(
      (entry) => entry?.instance_id === card.instance_id
    )
    || (resolvedGame?.banished?.[checkSide] || []).some(
      (entry) => entry?.instance_id === card.instance_id
    )
  );
  if (inGraveOrBanished) return false;
  const prevDeck = previousGame?.deck?.[side] || [];
  const nextDeck = resolvedGame?.deck?.[side] || [];
  return nextDeck.some((entry) => entry?.instance_id === card.instance_id)
    || nextDeck.length > prevDeck.length;
}

export function getElmaReturningCards(previousGame, resolvedGame) {
  if (!previousGame?.field || !resolvedGame?.field) return [];
  const results = [];
  for (const side of ['opp', 'me']) {
    for (const [index, card] of (previousGame.field[side]?.st || []).entries()) {
      if (!card?.instance_id || card.id !== 's-butterfly-dagger-elma' || !card.target_instance_id) {
        continue;
      }
      const stillOnField = ['me', 'opp'].some((checkSide) =>
        (resolvedGame.field[checkSide]?.st || []).some(
          (currentCard) => currentCard?.instance_id === card.instance_id
        )
      );
      if (stillOnField) continue;
      const inGraveOrBanished = ['me', 'opp'].some((checkSide) =>
        (resolvedGame.grave?.[checkSide] || []).some(
          (entry) => entry?.instance_id === card.instance_id
        )
        || (resolvedGame.banished?.[checkSide] || []).some(
          (entry) => entry?.instance_id === card.instance_id
        )
      );
      if (inGraveOrBanished) continue;
      const targetWasOnField = ['me', 'opp'].some((monSide) =>
        (previousGame.field[monSide]?.mon || []).some(
          (mon) => mon?.instance_id === card.target_instance_id
        )
      );
      const targetDestroyedToGraveOrBanished = ['me', 'opp'].some((destSide) =>
        (resolvedGame.grave?.[destSide] || []).some(
          (entry) => entry?.instance_id === card.target_instance_id
        )
        || (resolvedGame.banished?.[destSide] || []).some(
          (entry) => entry?.instance_id === card.target_instance_id
        )
      );
      if (!targetWasOnField || !targetDestroyedToGraveOrBanished) continue;
      const returnedToHandSide = (resolvedGame.hand?.me || []).some(
        (handCard) => handCard?.instance_id === card.instance_id
      )
        ? 'me'
        : (
          side === 'opp'
          && (resolvedGame.hand?.opp?.length || 0) > (previousGame.hand?.opp?.length || 0)
        )
          ? 'opp'
          : null;
      if (!returnedToHandSide) continue;
      results.push({
        side,
        index,
        card,
        instanceId: card.instance_id,
        returnedToHandSide
      });
    }
  }
  return results;
}

export function stageElmaInGraveyard(resolvedGame, elmaCards) {
  if (!resolvedGame || !elmaCards?.length) return null;
  const deck = resolvedGame.deck
    ? {
        me: (resolvedGame.deck.me || []).slice(),
        opp: (resolvedGame.deck.opp || []).slice()
      }
    : undefined;
  const hand = {
    me: (resolvedGame.hand?.me || []).slice(),
    opp: (resolvedGame.hand?.opp || []).slice()
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  elmaCards.forEach(({ card, instanceId, returnedToHandSide }) => {
    if (returnedToHandSide === 'me') {
      hand.me = hand.me.filter((handCard) => handCard?.instance_id !== instanceId);
    } else if (returnedToHandSide === 'opp' && hand.opp.length) {
      hand.opp = hand.opp.slice(0, -1);
    }
    if (!grave[returnedToHandSide].some((entry) => entry?.instance_id === instanceId)) {
      grave[returnedToHandSide].push({ ...card, faceDown: false });
    }
  });
  return {
    ...resolvedGame,
    busy: true,
    hand,
    grave
  };
}

export function isTokenCard(card) {
  const cardId = card?.card_id || card?.id;
  return Boolean(card?.is_token || cardId === 'token-kuriboh' || cardId === 'token-clone');
}

export function getAiDestroyedFieldCards(previousGame, stageGame) {
  const activatedSpellTrap = getAiActivatedSpellTrap(previousGame, stageGame);
  const activatedSourceId = activatedSpellTrap?.card?.instance_id || null;
  const prevChainLinks = previousGame?.chain?.links || [];
  const topChainSourceId = prevChainLinks.length
    ? prevChainLinks[prevChainLinks.length - 1]?.source_instance_id || null
    : null;
  const lowerChainSourceIds = new Set(
    prevChainLinks
      .slice(0, -1)
      .map((link) => link?.source_instance_id)
      .filter(Boolean)
  );
  const triggerFirst = [];
  const effectDestroyed = [];
  const sourceDestroyed = [];

  ['mon', 'st', 'fieldZone'].forEach((kind) => {
    ['opp', 'me'].forEach((side) => {
      const previousCards = previousGame?.field?.[side]?.[kind] || [];
      const currentIds = new Set(
        ['opp', 'me'].flatMap((checkSide) =>
          (stageGame?.field?.[checkSide]?.[kind] || [])
            .filter(Boolean)
            .map((card) => card.instance_id)
        )
      );
      const previousRemovedIds = new Set(
        ['opp', 'me'].flatMap((checkSide) => [
          ...(previousGame?.grave?.[checkSide] || []),
          ...(previousGame?.banished?.[checkSide] || [])
        ]).map((card) => card?.instance_id)
      );
      const currentRemovedCards = ['opp', 'me'].flatMap((checkSide) => [
        ...(stageGame?.grave?.[checkSide] || []),
        ...(stageGame?.banished?.[checkSide] || [])
      ]);
      const currentRemovedIds = new Set(
        currentRemovedCards.map((card) => card?.instance_id)
      );

      previousCards.forEach((card, index) => {
        const isDeckReturningEquip = kind === 'st'
          && isDeckReturningEquipCard(card, side, previousGame, stageGame);
        if (
          !card?.instance_id
          || currentIds.has(card.instance_id)
          || previousRemovedIds.has(card.instance_id)
          || (!currentRemovedIds.has(card.instance_id) && !isTokenCard(card) && !isDeckReturningEquip)
        ) return;
        const entry = { side, kind, index, instanceId: card.instance_id };
        const graveCard = currentRemovedCards.find(
          (candidate) => candidate?.instance_id === card.instance_id
        );
        const isTriggerFirstMonster = kind === 'mon'
          && (card.id === 'm-cyber-jar' || graveCard?.id === 'm-cyber-jar');
        const isLowerNegatedChainSource = kind === 'st' && lowerChainSourceIds.has(card.instance_id);
        const isTopChainSource = kind === 'st' && card.instance_id === topChainSourceId;
        const isAiSourceSpellTrap = kind === 'st' && card.instance_id === activatedSourceId;
        const isPlayerActivatedTrapDuringAiStage = !activatedSourceId
          && side === 'me'
          && kind === 'st'
          && (
            card.faceDown
            || String(card.category || card.type || '').toLowerCase() === 'trap'
          );
        if (isTriggerFirstMonster) {
          triggerFirst.push(entry);
        } else if (isLowerNegatedChainSource) {
          effectDestroyed.push(entry);
        } else if (isTopChainSource || isAiSourceSpellTrap || isPlayerActivatedTrapDuringAiStage) {
          sourceDestroyed.push(entry);
        } else {
          effectDestroyed.push(entry);
        }
      });
    });
  });

  getElmaReturningCards(previousGame, stageGame).forEach(({ side, index, instanceId }) => {
    if (!sourceDestroyed.some((entry) => entry.instanceId === instanceId)) {
      sourceDestroyed.push({ side, kind: 'st', index, instanceId });
    }
  });

  return [...triggerFirst, ...effectDestroyed, ...sourceDestroyed];
}

export function didResolveMorphingJar(previousGame, nextGame) {
  if (!previousGame?.field || !nextGame?.grave || !nextGame?.hand) return false;
  const triggeredSide = ['me', 'opp'].some((side) => {
    const prevFieldMons = (previousGame.field?.[side]?.mon || []).filter(
      (card) => card?.instance_id
    );
    if (!prevFieldMons.length) return false;
    const prevGraveIds = new Set(
      (previousGame.grave?.[side] || []).map((card) => card?.instance_id).filter(Boolean)
    );
    const nextGraveJarIds = new Set(
      (nextGame.grave?.[side] || [])
        .filter((card) => card?.id === MORPHING_JAR_ID && card?.instance_id)
        .map((card) => card.instance_id)
    );
    const nextFaceUpFieldJarIds = new Set(
      (nextGame.field?.[side]?.mon || [])
        .filter((card) => card?.id === MORPHING_JAR_ID && card?.instance_id && !card.faceDown)
        .map((card) => card.instance_id)
    );
    return prevFieldMons.some((mon) => {
      const wasKnownJar = mon.id === MORPHING_JAR_ID;
      const sentToGrave = nextGraveJarIds.has(mon.instance_id) && !prevGraveIds.has(mon.instance_id);
      const flippedFaceUp = Boolean(mon.faceDown) && nextFaceUpFieldJarIds.has(mon.instance_id);
      return (wasKnownJar || Boolean(mon.faceDown)) && (sentToGrave || flippedFaceUp);
    });
  });
  if (!triggeredSide) return false;

  const prevMeHand = previousGame.hand?.me || [];
  const nextMeHandIds = new Set(
    (nextGame.hand?.me || []).map((card) => card?.instance_id).filter(Boolean)
  );
  const nextMeGraveIds = new Set(
    (nextGame.grave?.me || []).map((card) => card?.instance_id).filter(Boolean)
  );
  const meDiscardedAll = prevMeHand.every(
    (card) => card?.instance_id
      && nextMeGraveIds.has(card.instance_id)
      && !nextMeHandIds.has(card.instance_id)
  );
  if (!meDiscardedAll) return false;

  const prevOppHandLen = previousGame.hand?.opp?.length || 0;
  const oppGraveIncrease = (nextGame.grave?.opp?.length || 0) - (previousGame.grave?.opp?.length || 0);
  const oppDeckDecrease = (previousGame.deck?.opp?.length || 0) - (nextGame.deck?.opp?.length || 0);
  const meDeckDecrease = (previousGame.deck?.me?.length || 0) - (nextGame.deck?.me?.length || 0);
  if (prevOppHandLen > 0 && oppGraveIncrease < prevOppHandLen) return false;
  return (nextGame.hand?.me?.length || 0) <= 5
    && (nextGame.hand?.opp?.length || 0) <= 5
    && (meDeckDecrease > 0 || oppDeckDecrease > 0);
}

function didResolveHandResetEffect(previousGame, nextGame) {
  if (!previousGame || !nextGame) return false;
  if (didResolveMorphingJar(previousGame, nextGame)) return true;
  return ['me', 'opp'].some((side) => {
    const prevIds = new Set(
      (previousGame.grave?.[side] || []).map((card) => card?.instance_id).filter(Boolean)
    );
    return (nextGame.grave?.[side] || []).some(
      (card) => card?.id === CARD_DESTRUCTION_ID
        && card?.instance_id
        && !prevIds.has(card.instance_id)
    );
  });
}

export function getMillEventsBetweenStages(
  previousGame,
  nextGame,
  excludedSides = []
) {
  if (didResolveHandResetEffect(previousGame, nextGame)) return [];
  return ['me', 'opp'].filter((side) => !excludedSides.includes(side)).flatMap((side) => {
    const previousDeck = previousGame?.deck?.[side];
    const nextDeck = nextGame?.deck?.[side];
    const previousGrave = previousGame?.grave?.[side];
    const nextGrave = nextGame?.grave?.[side];
    if (
      !Array.isArray(previousDeck)
      || !Array.isArray(nextDeck)
      || !Array.isArray(previousGrave)
      || !Array.isArray(nextGrave)
    ) return [];

    const deckDecrease = previousDeck.length - nextDeck.length;
    const previousGraveIds = new Set(
      previousGrave.map((card) => card?.instance_id).filter(Boolean)
    );
    const previousNonDeckIds = new Set([
      ...(previousGame.hand?.[side] || []),
      ...(previousGame.field?.[side]?.mon || []),
      ...(previousGame.field?.[side]?.st || []),
      ...(previousGame.field?.[side]?.fieldZone || []),
      ...(previousGame.banished?.[side] || []),
      ...(previousGame.extraDeck?.[side] || [])
    ].map((card) => card?.instance_id).filter(Boolean));
    const newDeckToGraveCards = nextGrave.filter(
      (card) => card?.instance_id
        && !previousGraveIds.has(card.instance_id)
        && !previousNonDeckIds.has(card.instance_id)
    );
    const count = Math.max(0, Math.min(deckDecrease, newDeckToGraveCards.length));
    return count > 0 ? [{ side, count, cards: newDeckToGraveCards.slice(0, count) }] : [];
  });
}

export function getMillCountsBetweenStages(
  previousGame,
  nextGame,
  excludedSides = []
) {
  return getMillEventsBetweenStages(previousGame, nextGame, excludedSides).map(
    ({ side, count }) => ({ side, count })
  );
}

export function holdMilledCardsForStaging(
  previousGame,
  nextGame,
  excludedSides = []
) {
  const millEvents = getMillEventsBetweenStages(previousGame, nextGame, excludedSides);
  if (!millEvents.length || !nextGame) {
    return { stagedGame: nextGame, millEvents: [] };
  }
  const deck = { ...nextGame.deck };
  const grave = { ...nextGame.grave };
  millEvents.forEach(({ side, cards }) => {
    const milledIds = new Set(cards.map((card) => card?.instance_id).filter(Boolean));
    grave[side] = (nextGame.grave?.[side] || []).filter(
      (card) => !milledIds.has(card?.instance_id)
    );
    const currentDeck = nextGame.deck?.[side] || [];
    const extraPlaceholders = cards.map((_, idx) => ({
      id: `${side}-deck-pending-mill-${idx}`,
      faceDown: true
    }));
    deck[side] = [...currentDeck, ...extraPlaceholders];
  });
  return {
    stagedGame: {
      ...nextGame,
      deck,
      grave
    },
    millEvents
  };
}

export function applySingleMilledCard(
  currentGame,
  targetGame,
  side,
  milledCard
) {
  if (!currentGame || !targetGame || !milledCard) return currentGame;
  const targetDeckLen = targetGame.deck?.[side]?.length ?? 0;
  const currentDeck = currentGame.deck?.[side] || [];
  const nextDeck = currentDeck.length > targetDeckLen
    ? currentDeck.slice(0, currentDeck.length - 1)
    : currentDeck;
  const currentGrave = currentGame.grave?.[side] || [];
  const alreadyPresent = milledCard.instance_id
    && currentGrave.some((card) => card?.instance_id === milledCard.instance_id);
  const nextGrave = alreadyPresent
    ? currentGrave
    : [...currentGrave, milledCard];
  return {
    ...currentGame,
    deck: {
      ...currentGame.deck,
      [side]: nextDeck
    },
    grave: {
      ...currentGame.grave,
      [side]: nextGrave
    }
  };
}

export function createAiTurnStages(previousGame, match, aiStages = []) {
  if (
    previousGame?.authoritative
    && Array.isArray(aiStages)
    && aiStages.length
    && ['ai', 'player'].includes(match?.turn_player)
  ) {
    let stagePreviousGame = previousGame;
    const actionStages = aiStages.map((stage) => {
      const stageGame = {
        ...mapDuelMatch(stage.match, stagePreviousGame),
        busy: true
      };
      stagePreviousGame = stageGame;
      return {
        type: stage.type,
        attackerInstanceId: stage.attacker_instance_id || null,
        defenderInstanceId: stage.defender_instance_id || null,
        game: stageGame
      };
    });
    return {
      actionStages,
      boardStage: stagePreviousGame
    };
  }

  if (
    !previousGame?.authoritative
    || previousGame.turn !== 'me'
    || previousGame.phaseIndex !== DUEL_PHASES.indexOf('end')
    || match?.turn_player !== 'player'
    || match.turn !== previousGame.turnCount + 2
    || match.over
    || match.pending_decision
    || match.pending_battle
    || match.chain?.status !== 'closed'
    || !Array.isArray(match.players?.player?.hand)
    || match.players.player.hand.length < previousGame.hand.me.length
  ) return null;

  const drawnCardId = `opp-hand-${previousGame.hand.opp.length}`;
  const drawStage = {
    ...previousGame,
    turn: 'opp',
    turnCount: previousGame.turnCount + 1,
    phaseIndex: 0,
    firstTurn: false,
    drawnThisTurn: true,
    busy: true,
    hand: {
      ...previousGame.hand,
      opp: [
        ...previousGame.hand.opp,
        {
          id: drawnCardId,
          faceDown: true,
          _motion: `${drawnCardId}-${++drawMotionSequence}-draw`,
          _motionDelay: 0
        }
      ]
    },
    deck: {
      ...previousGame.deck,
      opp: previousGame.deck.opp.slice(1)
    },
    normalSummonUsed: {
      ...previousGame.normalSummonUsed,
      opp: false
    },
    attacked: {
      ...previousGame.attacked,
      opp: []
    },
    pendingBattle: null,
    pendingDecision: null,
    pendingEffect: null,
    effectMode: null
  };
  const player = match.players.player;
  const oldPlayerHand = player.hand.slice(0, previousGame.hand.me.length);
  const aiTurnMatch = {
    ...match,
    turn: previousGame.turnCount + 1,
    turn_player: 'ai',
    phase: 'main1',
    drawn_this_turn: true,
    pending_decision: null,
    pending_battle: null,
    players: {
      ...match.players,
      player: {
        ...player,
        hand: oldPlayerHand,
        hand_count: oldPlayerHand.length,
        deck_count: previousGame.deck.me.length
      }
    }
  };
  return {
    drawStage,
    boardStage: {
      ...mapDuelMatch(aiTurnMatch, drawStage),
      busy: true
    },
    hasSummon: hasNewlySummonedMonster(previousGame, {
      field: {
        me: { mon: match.players.player.monster_zone.map(mapCard) },
        opp: { mon: match.players.ai.monster_zone.map(mapCard) }
      }
    })
  };
}

export function stageCardDestructionResolution(updatedGame) {
  return {
    ...updatedGame,
    busy: true,
    hand: {
      me: [],
      opp: []
    }
  };
}

export function stageEquipSpellResolution(
  previousGame,
  stageGame,
  side,
  targetInstanceId = null
) {
  if (!['me', 'opp'].includes(side)) return null;
  const opposingSide = side === 'me' ? 'opp' : 'me';
  let equipSide = null;
  let equipIndex = -1;
  for (const checkSide of [side, opposingSide]) {
    const idx = stageGame?.field?.[checkSide]?.st?.findIndex((card) => {
      if (!EQUIP_SPELL_CARD_IDS.has(card?.id) || card.faceDown) return false;
      if (checkSide !== side && card.id !== 's-nibelungs-ring') return false;
      const previousCard = previousGame?.field?.[checkSide]?.st?.find(
        (candidate) => candidate?.instance_id === card.instance_id
      );
      return !previousCard || previousCard.faceDown;
    }) ?? -1;
    if (idx >= 0) {
      equipSide = checkSide;
      equipIndex = idx;
      break;
    }
  }
  if (equipIndex < 0 || !equipSide) return null;

  const equipCard = stageGame.field[equipSide].st[equipIndex];
  const previousEquipCard = previousGame?.field?.[equipSide]?.st?.find(
    (card) => card?.instance_id === equipCard.instance_id
  );

  const equippedMonsterId = equipCard.target_instance_id || targetInstanceId;
  if (!equippedMonsterId) return null;
  const targetLocation = findMonsterLocation(stageGame, equippedMonsterId);
  const previousTarget = findMonsterLocation(previousGame, equippedMonsterId);
  if (!targetLocation || !previousTarget) return null;

  const field = {
    me: {
      ...stageGame.field.me,
      mon: stageGame.field.me.mon.slice(),
      st: stageGame.field.me.st.slice()
    },
    opp: {
      ...stageGame.field.opp,
      mon: stageGame.field.opp.mon.slice(),
      st: stageGame.field.opp.st.slice()
    }
  };
  field[targetLocation.side].mon[targetLocation.index] = previousTarget.card;
  field[equipSide].st[equipIndex] = {
    ...equipCard,
    target_instance_id: equippedMonsterId,
    faceDown: false,
    ...(!previousEquipCard && !equipCard._motion
      ? { _motion: `${equipCard.instance_id}-equip-summon` }
      : {})
  };

  return {
    ...stageGame,
    field,
    ...(equipCard.id === 's-nibelungs-ring'
      ? {
        pendingDecision: null,
        pendingEffect: null,
        effectMode: null
      }
      : {}),
    busy: true
  };
}

export function stageSpellTrapActivation(previousGame, match, action) {
  const sourceInstanceId = action.type === 'activate_effect'
    ? action.source_instance_id
    : action.type === 'complete_discard'
      ? previousGame.pendingDecision?.source_instance_id
      : null;
  if (typeof sourceInstanceId !== 'string') return null;

  const sourceCard = [
    ...previousGame.hand.me,
    ...previousGame.field.me.st
  ].find((card) => card?.instance_id === sourceInstanceId);
  const category = String(sourceCard?.category || sourceCard?.type || '').toLowerCase();
  if (!['spell', 'trap'].includes(category)) return null;

  const stagedGame = mapDuelMatch(match, previousGame);
  const holdDiceStats = Boolean(DICE_STAT_MODIFIER_OPERATIONS[sourceCard?.id]);
  const holdPreGlowMonsters = (
    holdDiceStats
    || sourceCard?.id === DRAGON_CAPTURE_JAR_ID
    || sourceCard?.id === 's-shrink'
  );
  const holdDrawSpellHands = DRAW_SPELL_IDS.has(sourceCard?.id)
    || sourceCard?.id === 't-dark-bribe';
  const finishActivationStage = (activationGame) => {
    let baseStage = holdPreGlowMonsters
      ? {
        ...activationGame,
        field: {
          ...activationGame.field,
          me: {
            ...activationGame.field.me,
            mon: previousGame.field.me.mon.slice(),
            ...(sourceCard?.id === DRAGON_CAPTURE_JAR_ID ? {
              st: (activationGame.field.me.st || []).map((card) =>
                card?.instance_id === sourceInstanceId
                  ? { ...card, _transientPreview: true }
                  : card
              )
            } : {})
          },
          opp: { ...activationGame.field.opp, mon: previousGame.field.opp.mon.slice() }
        }
      }
      : activationGame;
    if (holdDrawSpellHands) {
      baseStage = {
        ...baseStage,
        hand: {
          me: previousGame.hand.me.filter((card) => card?.instance_id !== sourceInstanceId),
          opp: previousGame.hand.opp.slice()
        },
        deck: {
          me: previousGame.deck.me.slice(),
          opp: previousGame.deck.opp.slice()
        }
      };
    }
    const summonStage = stageMonsterSummonResolution(previousGame, baseStage);
    return stageFieldDestructionResolution(
      previousGame,
      summonStage || baseStage
    ) || summonStage || baseStage;
  };
  const activatedCard = stagedGame.field.me.st.find(
    (card) => card?.instance_id === sourceInstanceId && !card.faceDown
  ) || stagedGame.field.me.fieldZone?.find(
    (card) => card?.instance_id === sourceInstanceId && !card.faceDown
  );
  const equipStage = stageEquipSpellResolution(
    previousGame,
    stagedGame,
    'me',
    action.target_instance_ids?.[0]
  );
  if (equipStage) return finishActivationStage(equipStage);
  if (activatedCard) return finishActivationStage({ ...stagedGame, busy: true });

  const previousStIndex = previousGame.field.me.st.findIndex(
    (card) => card?.instance_id === sourceInstanceId
  );
  if (
    previousStIndex >= 0
    && !TEMPORARY_CONTROL_SPELL_IDS.has(sourceCard.id)
    && !stagedGame.field.me.st[previousStIndex]
    && stagedGame.grave.me.some((card) => card?.instance_id === sourceInstanceId)
  ) {
    const field = {
      me: {
        ...stagedGame.field.me,
        mon: stagedGame.field.me.mon.slice(),
        st: stagedGame.field.me.st.slice()
      },
      opp: {
        ...stagedGame.field.opp,
        mon: stagedGame.field.opp.mon.slice(),
        st: stagedGame.field.opp.st.slice()
      }
    };
    field.me.st[previousStIndex] = {
      ...sourceCard,
      faceDown: false
    };
    return finishActivationStage({
      ...stagedGame,
      field,
      grave: {
        ...stagedGame.grave,
        me: stagedGame.grave.me.filter((card) => card?.instance_id !== sourceInstanceId)
      },
      busy: true
    });
  }

  if (
    previousGame.hand.me.some((card) => card?.instance_id === sourceInstanceId)
    && !TEMPORARY_CONTROL_SPELL_IDS.has(sourceCard.id)
  ) {
    const activationZoneIndex = (
      Number.isInteger(action?.zone_index)
      && !previousGame.field.me.st[action.zone_index]
    )
      ? action.zone_index
      : previousGame.field.me.st.findIndex((card) => !card);
    if (activationZoneIndex >= 0) {
      const field = {
        me: {
          ...stagedGame.field.me,
          mon: stagedGame.field.me.mon.slice(),
          st: stagedGame.field.me.st.slice()
        },
        opp: {
          ...stagedGame.field.opp,
          mon: stagedGame.field.opp.mon.slice(),
          st: stagedGame.field.opp.st.slice()
        }
      };
      field.me.st[activationZoneIndex] = {
        ...sourceCard,
        faceDown: false,
        ...(!sourceCard._motion || !sourceCard._motion.endsWith('-summon')
          ? { _motion: `${sourceCard.instance_id}-summon` }
          : {})
      };
      return finishActivationStage({
        ...stagedGame,
        field,
        hand: {
          ...stagedGame.hand,
          me: stagedGame.hand.me.filter((card) => card?.instance_id !== sourceInstanceId)
        },
        grave: {
          ...stagedGame.grave,
          me: stagedGame.grave.me.filter((card) => card?.instance_id !== sourceInstanceId)
        },
        busy: true
      });
    }
  }

  if (
    !TEMPORARY_CONTROL_SPELL_IDS.has(sourceCard.id)
    || !stagedGame.grave.me.some((card) => card?.instance_id === sourceInstanceId)
  ) return null;

  const sourceZoneIndex = previousGame.field.me.st.findIndex(
    (card) => card?.instance_id === sourceInstanceId
  );
  const activationZoneIndex = sourceZoneIndex >= 0
    ? sourceZoneIndex
    : previousGame.field.me.st.findIndex((card) => !card);
  if (activationZoneIndex < 0) return null;

  const transfers = getTemporaryControlTransfers(previousGame, stagedGame);
  const field = {
    me: {
      ...stagedGame.field.me,
      mon: stagedGame.field.me.mon.slice(),
      st: stagedGame.field.me.st.slice()
    },
    opp: {
      ...stagedGame.field.opp,
      mon: stagedGame.field.opp.mon.slice(),
      st: stagedGame.field.opp.st.slice()
    }
  };
  transfers.forEach(({ instanceId, fromSide, fromIndex, toSide, toIndex }) => {
    const transferredCard = field[toSide].mon[toIndex];
    if (transferredCard?.instance_id !== instanceId) return;
    field[toSide].mon[toIndex] = null;
    const originalCard = previousGame.field[fromSide].mon[fromIndex];
    if (originalCard) field[fromSide].mon[fromIndex] = originalCard;
  });

  field.me.st[activationZoneIndex] = {
    ...sourceCard,
    faceDown: false,
    ...(!sourceCard._motion || !sourceCard._motion.endsWith('-summon')
      ? { _motion: `${sourceCard.instance_id}-summon` }
      : {})
  };
  return finishActivationStage({
    ...stagedGame,
    field,
    hand: {
      ...stagedGame.hand,
      me: stagedGame.hand.me.filter((card) => card?.instance_id !== sourceInstanceId)
    },
    grave: {
      ...stagedGame.grave,
      me: stagedGame.grave.me.filter((card) => card?.instance_id !== sourceInstanceId)
    },
    busy: true
  });
}

function findMonsterLocation(game, instanceId) {
  for (const side of ['me', 'opp']) {
    const index = game?.field?.[side]?.mon?.findIndex(
      (card) => card?.instance_id === instanceId
    ) ?? -1;
    if (index >= 0) return { side, index, card: game.field[side].mon[index] };
  }
  return null;
}

function getControlOwnerSide(control) {
  const owner = control?.return_to ?? control?.returnTo;
  if (owner === 'player' || owner === 'me') return 'me';
  if (owner === 'ai' || owner === 'opp') return 'opp';
  return null;
}

function getTemporaryControl(card) {
  return card?.temporary_control || card?.temporaryControl || null;
}

export function getFieldToHandReturns(previousGame, updatedGame) {
  if (!previousGame?.field || !updatedGame?.field) return [];

  const collectIds = (cards = []) => new Set(
    (cards || []).map((card) => card?.instance_id).filter(Boolean)
  );
  const nextGraveBanished = new Set([
    ...collectIds(updatedGame.grave?.me),
    ...collectIds(updatedGame.grave?.opp),
    ...collectIds(updatedGame.banished?.me),
    ...collectIds(updatedGame.banished?.opp)
  ]);
  const nextFieldIds = new Set();
  ['me', 'opp'].forEach((side) => {
    ['mon', 'st'].forEach((kind) => {
      (updatedGame.field?.[side]?.[kind] || []).forEach((card) => {
        if (card?.instance_id) nextFieldIds.add(card.instance_id);
      });
    });
    if (updatedGame.field?.[side]?.fieldZone?.instance_id) {
      nextFieldIds.add(updatedGame.field[side].fieldZone.instance_id);
    }
  });

  const meHandIds = collectIds(updatedGame.hand?.me);
  const meHandGrew = (updatedGame.hand?.me?.length || 0) > (previousGame.hand?.me?.length || 0);
  const oppHandGrew = (updatedGame.hand?.opp?.length || 0) > (previousGame.hand?.opp?.length || 0);
  const returns = [];

  ['me', 'opp'].forEach((side) => {
    ['mon', 'st'].forEach((kind) => {
      (previousGame.field?.[side]?.[kind] || []).forEach((card, index) => {
        if (!card?.instance_id || isTokenCard(card)) return;
        if (nextFieldIds.has(card.instance_id) || nextGraveBanished.has(card.instance_id)) return;
        let toSide = null;
        if (meHandIds.has(card.instance_id) && meHandGrew) {
          toSide = 'me';
        } else if (oppHandGrew && !meHandIds.has(card.instance_id)) {
          toSide = 'opp';
        } else if (meHandGrew) {
          toSide = 'me';
        }
        if (!toSide) return;
        returns.push({
          instanceId: card.instance_id,
          card,
          fromSide: side,
          zoneKind: kind,
          fromIndex: index,
          toSide
        });
      });
    });
  });

  return returns;
}

export function getTemporaryControlTransfers(previousGame, updatedGame) {
  if (!previousGame?.field || !updatedGame?.field) return [];

  const instanceIds = new Set();
  ['me', 'opp'].forEach((side) => {
    previousGame.field[side].mon.forEach((card) => {
      if (getTemporaryControl(card)) instanceIds.add(card.instance_id);
    });
    updatedGame.field[side].mon.forEach((card) => {
      if (getTemporaryControl(card)) instanceIds.add(card.instance_id);
    });
  });

  return [...instanceIds].flatMap((instanceId) => {
    if (!instanceId) return [];
    const previous = findMonsterLocation(previousGame, instanceId);
    const updated = findMonsterLocation(updatedGame, instanceId);
    if (!previous || !updated || previous.side === updated.side) return [];

    const previousControl = getTemporaryControl(previous.card);
    const updatedControl = getTemporaryControl(updated.card);
    if (updatedControl) {
      const ownerSide = getControlOwnerSide(updatedControl);
      if (previous.side !== ownerSide || updated.side === ownerSide) return [];
    } else {
      const ownerSide = getControlOwnerSide(previousControl);
      if (updated.side !== ownerSide || previous.side === ownerSide) return [];
    }

    return [{
      instanceId,
      fromSide: previous.side,
      fromIndex: previous.index,
      toSide: updated.side,
      toIndex: updated.index
    }];
  });
}

export function stageTemporaryControlTransfers(previousGame, updatedGame) {
  const transfers = getTemporaryControlTransfers(previousGame, updatedGame);
  if (!transfers.length) return null;

  const finalGame = {
    ...updatedGame,
    field: {
      me: {
        ...updatedGame.field.me,
        mon: updatedGame.field.me.mon.slice(),
        st: updatedGame.field.me.st.slice()
      },
      opp: {
        ...updatedGame.field.opp,
        mon: updatedGame.field.opp.mon.slice(),
        st: updatedGame.field.opp.st.slice()
      }
    }
  };
  transfers.forEach(({ instanceId, toSide, toIndex }) => {
    const card = finalGame.field[toSide].mon[toIndex];
    if (!card || card.instance_id !== instanceId) return;
    const { _motion, _motionDelay, ...withoutPlacementMotion } = card;
    finalGame.field[toSide].mon[toIndex] = withoutPlacementMotion;
  });

  const stageGame = {
    ...finalGame,
    field: {
      me: {
        ...finalGame.field.me,
        st: finalGame.field.me.st.slice()
      },
      opp: finalGame.field.opp
    },
    grave: {
      ...finalGame.grave,
      me: finalGame.grave.me.slice()
    },
    busy: true
  };
  for (const controlSide of ['me', 'opp']) {
    const resolvedControlSpell = [
      ...(previousGame.hand?.[controlSide] || []),
      ...(previousGame.field?.[controlSide]?.st || [])
    ].find((card) =>
      TEMPORARY_CONTROL_SPELL_IDS.has(card?.id)
      && (updatedGame.grave?.[controlSide] || []).some(
        (graveCard) => graveCard?.instance_id === card.instance_id
      )
    );
    if (!resolvedControlSpell) continue;
    const existingZoneIndex = (previousGame.field?.[controlSide]?.st || []).findIndex(
      (card) => card?.instance_id === resolvedControlSpell.instance_id
    );
    const zoneIndex = existingZoneIndex >= 0
      ? existingZoneIndex
      : (previousGame.field?.[controlSide]?.st || []).findIndex((card) => !card);
    if (
      zoneIndex >= 0
      && (
        !stageGame.field[controlSide].st[zoneIndex]
        || stageGame.field[controlSide].st[zoneIndex].instance_id === resolvedControlSpell.instance_id
      )
    ) {
      stageGame.field[controlSide] = {
        ...stageGame.field[controlSide],
        st: stageGame.field[controlSide].st.slice()
      };
      stageGame.field[controlSide].st[zoneIndex] = {
        ...resolvedControlSpell,
        faceDown: false
      };
      stageGame.grave[controlSide] = (stageGame.grave?.[controlSide] || []).filter(
        (card) => card?.instance_id !== resolvedControlSpell.instance_id
      );
      stageGame.hand[controlSide] = (stageGame.hand?.[controlSide] || []).filter(
        (card) => card?.instance_id !== resolvedControlSpell.instance_id
      );
      break;
    }
  }

  return { stageGame, finalGame };
}

export function getLightningStormDestroyedZones(previousGame, updatedGame, action) {
  if (action.type !== 'activate_effect') return [];
  const sourceCard = [
    ...previousGame.hand.me,
    ...previousGame.field.me.st
  ].find((card) => card?.instance_id === action.source_instance_id);
  if (sourceCard?.id !== 's-lightning-storm') return [];

  const kind = action.payload?.mode === 'destroy_attack_monsters'
    ? 'mon'
    : action.payload?.mode === 'destroy_spell_traps'
      ? 'st'
      : null;
  if (!kind) return [];

  return previousGame.field.opp[kind].flatMap((card, index) => {
    if (!card?.instance_id) return [];
    const remainsOnField = updatedGame.field.opp[kind].some(
      (fieldCard) => fieldCard?.instance_id === card.instance_id
    );
    const reachedGraveOrBanished = updatedGame.grave.opp.some(
      (graveCard) => graveCard?.instance_id === card.instance_id
    ) || updatedGame.banished.opp.some(
      (banishedCard) => banishedCard?.instance_id === card.instance_id
    );
    return !remainsOnField && reachedGraveOrBanished
      ? [{ side: 'opp', kind, index }]
      : [];
  });
}

export function didResolveCardDestruction(previousGame, match, action) {
  if (match.chain?.status !== 'closed') return false;
  const mySeat = match?.viewer_side === 'ai' ? 'ai' : 'player';
  const oppSeat = mySeat === 'player' ? 'ai' : 'player';

  const directSource = action.type === 'activate_effect'
    ? previousGame.hand.me.find(
      (card) => card?.instance_id === action.source_instance_id
        && card.id === CARD_DESTRUCTION_ID
    )
    : null;
  const chainLink = previousGame.chain?.links?.find(
    (link) => link.card_id === CARD_DESTRUCTION_ID
      && link.player === 'player'
  );
  const sourceInstanceId = directSource?.instance_id
    || chainLink?.source_instance_id;
  if (!sourceInstanceId) return false;

  const playerGraveyard = match.players[mySeat].graveyard;
  const playerGraveIds = new Set(
    playerGraveyard.map((card) => card.instance_id)
  );
  if (!playerGraveIds.has(sourceInstanceId)) return false;

  const priorPlayerHandIds = previousGame.hand.me
    .filter((card) => card.instance_id !== sourceInstanceId)
    .map((card) => card.instance_id);
  if (!priorPlayerHandIds.every((instanceId) => playerGraveIds.has(instanceId))) {
    return false;
  }

  const priorAiGraveIds = new Set(
    previousGame.grave.opp.map((card) => card.instance_id)
  );
  const newlyDiscardedAiCards = match.players[oppSeat].graveyard.filter(
    (card) => !priorAiGraveIds.has(card.instance_id)
  );
  return newlyDiscardedAiCards.length >= previousGame.hand.opp.length;
}

export function stagePotOfGreedResolution(previousGame, updatedGame) {
  for (const side of ['me', 'opp']) {
    const graveyard = updatedGame.grave[side];
    const candidates = previousGame.field[side].st
      .map((card, zoneIndex) => ({ card, zoneIndex }))
      .filter(({ card }) => DRAW_SPELL_IDS.has(card?.id)
        && graveyard.some((graveCard) =>
          graveCard?.instance_id === card.instance_id
        ));
    if (candidates.length !== 1) continue;

    const { card, zoneIndex } = candidates[0];
    if (updatedGame.field[side].st[zoneIndex]) continue;
    const previousIds = new Set(
      previousGame.hand[side].map((handCard) => handCard.instance_id || handCard.id)
    );
    const drawnCount = side === 'me'
      ? updatedGame.hand.me.filter(
        (handCard) => !previousIds.has(handCard.instance_id || handCard.id)
      ).length
      : Math.max(0, updatedGame.hand.opp.length - previousGame.hand.opp.length);
    if (card.id === POT_OF_GREED_ID && drawnCount !== 2) continue;

    const spellTrapZone = updatedGame.field[side].st.slice();
    spellTrapZone[zoneIndex] = { ...card, faceDown: false };
    return {
      ...updatedGame,
      busy: true,
      field: {
        ...updatedGame.field,
        [side]: { ...updatedGame.field[side], st: spellTrapZone }
      },
      grave: {
        ...updatedGame.grave,
        [side]: graveyard.filter(
          (graveCard) => graveCard?.instance_id !== card.instance_id
        )
      }
    };
  }
  return null;
}

export function stageFieldDestructionResolution(previousGame, resolvedGame) {
  const field = {
    me: { ...resolvedGame.field.me },
    opp: { ...resolvedGame.field.opp }
  };
  const grave = {
    me: resolvedGame.grave.me.slice(),
    opp: resolvedGame.grave.opp.slice()
  };
  const banished = {
    me: resolvedGame.banished.me.slice(),
    opp: resolvedGame.banished.opp.slice()
  };
  const deck = resolvedGame.deck
    ? {
        me: (resolvedGame.deck.me || []).slice(),
        opp: (resolvedGame.deck.opp || []).slice()
      }
    : undefined;
  const hand = {
    me: (resolvedGame.hand?.me || []).slice(),
    opp: (resolvedGame.hand?.opp || []).slice()
  };
  let stagedAny = false;

  for (const side of ['me', 'opp']) {
    for (const kind of ['mon', 'st', 'fieldZone']) {
      if (!Array.isArray(resolvedGame.field?.[side]?.[kind])) continue;
      const zone = resolvedGame.field[side][kind].slice();
      for (const [index, card] of (previousGame.field[side][kind] || []).entries()) {
        if (!card?.instance_id) continue;
        const stillOnAnySide = ['me', 'opp'].some((checkSide) =>
          (resolvedGame.field[checkSide][kind] || []).some(
            (currentCard) => currentCard?.instance_id === card.instance_id
          )
        );
        if (stillOnAnySide || zone[index]) continue;

        const graveOwnerSide = ['me', 'opp'].find((checkSide) =>
          grave[checkSide].some((graveCard) => graveCard?.instance_id === card.instance_id)
        );
        const banishedOwnerSide = !graveOwnerSide
          ? ['me', 'opp'].find((checkSide) =>
            banished[checkSide].some(
              (banishedCard) => banishedCard?.instance_id === card.instance_id
            )
          )
          : null;
        if (!graveOwnerSide && !banishedOwnerSide) {
          if (kind === 'mon' && isTokenCard(card)) {
            zone[index] = { ...card };
            stagedAny = true;
            continue;
          }
          if (kind === 'st' && isDeckReturningEquipCard(card, side, previousGame, resolvedGame)) {
            zone[index] = { ...card, _transientPreview: true };
            if (deck?.[side]) {
              const idxInDeck = deck[side].findIndex((d) => d?.instance_id === card.instance_id);
              if (idxInDeck >= 0) {
                deck[side].splice(idxInDeck, 1);
              } else if (deck[side].length > (previousGame?.deck?.[side]?.length || 0)) {
                deck[side].pop();
              }
            }
            stagedAny = true;
            continue;
          }
          const isElmaReturningAfterEquippedDestruction = Boolean(
            kind === 'st'
            && card.id === 's-butterfly-dagger-elma'
            && card.target_instance_id
            && ['me', 'opp'].some((monSide) =>
              (previousGame.field[monSide]?.mon || []).some(
                (mon) => mon?.instance_id === card.target_instance_id
              )
            )
            && ['me', 'opp'].some((destSide) =>
              (resolvedGame.grave?.[destSide] || []).some(
                (entry) => entry?.instance_id === card.target_instance_id
              )
              || (resolvedGame.banished?.[destSide] || []).some(
                (entry) => entry?.instance_id === card.target_instance_id
              )
            )
          );
          if (!isElmaReturningAfterEquippedDestruction) continue;
          const returnedToHandSide = hand.me.some(
            (handCard) => handCard?.instance_id === card.instance_id
          )
            ? 'me'
            : (
              side === 'opp'
              && hand.opp.length > (previousGame.hand?.opp?.length || 0)
            )
              ? 'opp'
              : null;
          if (!returnedToHandSide) continue;
          zone[index] = { ...card, _transientPreview: true };
          hand[returnedToHandSide] = returnedToHandSide === 'me'
            ? hand.me.filter((handCard) => handCard?.instance_id !== card.instance_id)
            : hand.opp.slice(0, -1);
          stagedAny = true;
          continue;
        }

        const graveCard = graveOwnerSide
          ? grave[graveOwnerSide].find((graveEntry) => graveEntry?.instance_id === card.instance_id)
          : null;
        const banishedCard = banishedOwnerSide
          ? banished[banishedOwnerSide].find(
            (banishedEntry) => banishedEntry?.instance_id === card.instance_id
          )
          : null;
        const wasBattleRevealedFaceUp = Boolean(
          card.faceDown
          && previousGame.pendingBattle?.defenderInstanceId === card.instance_id
          && previousGame.pendingBattle?.revealedFaceDown
        );
        const restoredCard = wasBattleRevealedFaceUp
          ? { ...(graveCard || banishedCard || card), faceDown: false }
          : card;
        zone[index] = kind === 'st'
          ? { ...restoredCard, _transientPreview: true }
          : restoredCard;
        if (graveOwnerSide) {
          grave[graveOwnerSide] = grave[graveOwnerSide].filter(
            (graveCard) => graveCard?.instance_id !== card.instance_id
          );
        }
        if (banishedOwnerSide) {
          banished[banishedOwnerSide] = banished[banishedOwnerSide].filter(
            (banishedCard) => banishedCard?.instance_id !== card.instance_id
          );
        }
        stagedAny = true;
      }
      field[side][kind] = zone;
    }
  }

  return stagedAny
    ? { ...resolvedGame, busy: true, field, grave, banished, hand, ...(deck ? { deck } : {}) }
    : null;
}

export function stageDiceStatModification(previousGame, resolvedGame, diceRoll) {
  const operation = DICE_STAT_MODIFIER_OPERATIONS[diceRoll?.cardId];
  const value = Number(diceRoll?.value);
  if (
    !operation
    || !Number.isFinite(value)
    || value <= 0
    || !previousGame?.field
    || !resolvedGame?.field
  ) return null;

  const targetSide = diceRoll.cardId === 't-skull-dice'
    ? (diceRoll.player === 'me' ? 'opp' : 'me')
    : (diceRoll.player === 'opp' ? 'opp' : 'me');
  const previousMonsters = previousGame.field?.[targetSide]?.mon || [];
  const resolvedMonsters = resolvedGame.field?.[targetSide]?.mon || [];
  let changed = false;

  const nextMonsters = previousMonsters.map((previousCard) => {
    if (!previousCard?.instance_id) return previousCard;
    const resolvedCard = resolvedMonsters.find(
      (candidate) => candidate?.instance_id === previousCard.instance_id
    );
    const prevAtk = Number(previousCard.atk ?? 0);
    const prevDef = Number(previousCard.def ?? 0);
    const nextAtk = resolvedCard
      ? Number(resolvedCard.atk ?? prevAtk)
      : operation === 'divide'
        ? Math.floor(prevAtk / value)
        : prevAtk * value;
    const nextDef = resolvedCard
      ? Number(resolvedCard.def ?? prevDef)
      : operation === 'divide'
        ? Math.floor(prevDef / value)
        : prevDef * value;
    if (nextAtk === prevAtk && nextDef === prevDef) return previousCard;
    changed = true;
    return {
      ...previousCard,
      atk: nextAtk,
      def: nextDef,
      current_atk: nextAtk,
      current_def: nextDef
    };
  });

  if (!changed) return null;

  return {
    ...previousGame,
    busy: true,
    lastDiceRoll: resolvedGame.lastDiceRoll || diceRoll,
    field: {
      ...previousGame.field,
      [targetSide]: {
        ...previousGame.field[targetSide],
        mon: nextMonsters
      }
    }
  };
}

export function stageMonsterSummonResolution(
  previousGame,
  resolvedGame,
  { includeFaceDown = false } = {}
) {
  if (!hasNewlySummonedMonster(previousGame, resolvedGame, { includeFaceDown })) return null;

  const field = {
    me: { ...resolvedGame.field.me, mon: resolvedGame.field.me.mon.slice() },
    opp: { ...resolvedGame.field.opp, mon: resolvedGame.field.opp.mon.slice() }
  };
  const previousIds = new Set(
    ['me', 'opp'].flatMap((side) =>
      previousGame.field[side].mon
        .map((card) => card?.instance_id)
        .filter(Boolean)
    )
  );
  let stagedAny = false;

  for (const side of ['me', 'opp']) {
    field[side].mon = field[side].mon.map((card) => {
      if (
        !card?.instance_id
        || (!includeFaceDown && card.faceDown)
        || previousIds.has(card.instance_id)
      ) {
        return card;
      }
      stagedAny = true;
      return null;
    });
  }

  return stagedAny
    ? { ...resolvedGame, busy: true, field }
    : null;
}

export function hasNewlySummonedMonster(
  previousGame,
  resolvedGame,
  { includeFaceDown = false } = {}
) {
  if (!previousGame?.field || !resolvedGame?.field) return false;
  const previousIds = new Set(
    ['me', 'opp'].flatMap((side) =>
      previousGame.field[side].mon
        .map((card) => card?.instance_id)
        .filter(Boolean)
    )
  );
  return ['me', 'opp'].some((side) =>
    resolvedGame.field[side].mon.some((card) =>
      card?.instance_id
      && (includeFaceDown || !card.faceDown)
      && !previousIds.has(card.instance_id)
    )
  );
}

export function stagePlayerSummonBeforeTrapHole(previousGame, match, action = null) {
  const oppSeat = match?.viewer_side === 'ai' ? 'player' : 'ai';
  const mySeat = oppSeat === 'ai' ? 'player' : 'ai';
  if (!previousGame?.field || !match?.players) {
    return null;
  }

  const isOpenTrapChain = (
    match?.chain?.status === 'open'
    && (match.chain.links || []).some(
      (link) => ['t-trap-hole', 't-cloning'].includes(link?.card_id) && link?.player === oppSeat
    )
  );

  if (isOpenTrapChain) {
    const mappedMatch = mapDuelMatch(match, previousGame);
    const prevMeIds = new Set(
      (previousGame.field.me.mon || [])
        .map((card) => card?.instance_id)
        .filter(Boolean)
    );
    const hasNewOrFlippedMeMonster = (mappedMatch.field.me.mon || []).some((card, index) => {
      if (!card?.instance_id) return false;
      if (!prevMeIds.has(card.instance_id)) return true;
      const prevCard = previousGame.field.me.mon[index];
      return Boolean(prevCard?.instance_id === card.instance_id && prevCard.faceDown && !card.faceDown);
    });
    if (!hasNewOrFlippedMeMonster) return null;

    return {
      ...mappedMatch,
      busy: true,
      chain: {
        status: 'closed',
        links: [],
        priority_player: null,
        consecutive_passes: 0
      },
      field: {
        ...mappedMatch.field,
        me: {
          ...mappedMatch.field.me,
          st: previousGame.field.me.st.slice()
        },
        opp: {
          ...mappedMatch.field.opp,
          st: previousGame.field.opp.st.slice()
        }
      }
    };
  }

  const summonedInstanceId = action?.instance_id || action?.source_instance_id;
  const isSummonAction = Boolean(
    summonedInstanceId
    && (
      action?.type === 'summon'
      || action?.type === 'flip_summon'
      || action?.type?.startsWith('special_summon_')
    )
  );
  if (match?.chain?.status !== 'closed' || !isSummonAction) {
    return null;
  }

  const oppTrapHoleInGrave = (previousGame.field.opp.st || []).some(
    (card) =>
      card?.instance_id
      && card.faceDown
      && (match.players[oppSeat]?.graveyard || []).some(
        (graveCard) => graveCard?.instance_id === card.instance_id && graveCard?.card_id === 't-trap-hole'
      )
  );
  const summonedGraveCard = (match.players[mySeat]?.graveyard || []).find(
    (card) => card?.instance_id === summonedInstanceId
  );
  if (!oppTrapHoleInGrave || !summonedGraveCard) {
    return null;
  }

  const mappedMatch = mapDuelMatch(match, previousGame);
  const alreadyOnField = (mappedMatch.field.me.mon || []).some(
    (card) => card?.instance_id === summonedInstanceId
  );
  if (alreadyOnField) {
    return null;
  }

  const zoneIndex = Number.isInteger(action?.zone_index) && action.zone_index >= 0 && action.zone_index < 5
    ? action.zone_index
    : mappedMatch.field.me.mon.findIndex((card) => !card);
  if (zoneIndex < 0) return null;

  const stagedMon = mappedMatch.field.me.mon.slice();
  const mappedSummoned = mapCard(summonedGraveCard);
  stagedMon[zoneIndex] = {
    ...mappedSummoned,
    faceDown: false,
    position: action?.position === 'defense' ? 'defense' : 'attack',
    _motion: `${summonedInstanceId}-pre-trap-summon`
  };

  return {
    ...mappedMatch,
    busy: true,
    field: {
      ...mappedMatch.field,
      me: {
        ...mappedMatch.field.me,
        mon: stagedMon,
        st: previousGame.field.me.st.slice()
      },
      opp: {
        ...mappedMatch.field.opp,
        st: previousGame.field.opp.st.slice()
      }
    },
    grave: {
      ...mappedMatch.grave,
      me: mappedMatch.grave.me.filter((card) => card?.instance_id !== summonedInstanceId),
      opp: previousGame.grave.opp.slice()
    }
  };
}

export function stageReloadActivation(previousGame, activationGame, sourceInstanceId) {
  const sourceCard = previousGame.hand.me.find(
    (card) => card?.instance_id === sourceInstanceId
  );
  if (sourceCard?.id !== RELOAD_ID || !activationGame) return null;

  return {
    ...activationGame,
    busy: true,
    hand: {
      ...activationGame.hand,
      me: previousGame.hand.me.filter(
        (card) => card?.instance_id !== sourceInstanceId
      )
    },
    deck: {
      ...activationGame.deck,
      me: previousGame.deck.me
    }
  };
}

export function stageReloadResolution(
  activationGame,
  updatedGame,
  sourceCardId
) {
  if (
    !activationGame
    || !updatedGame
    || sourceCardId !== RELOAD_ID
  ) return null;
  const returnedCards = activationGame.hand.me;
  if (!returnedCards.length) return null;

  const returnedCardIds = new Set(
    returnedCards.map((card) => card.instance_id || card.id)
  );
  const drawnCards = updatedGame.hand.me.filter(
    (card) => !returnedCardIds.has(card.instance_id || card.id)
  );
  if (drawnCards.length > returnedCards.length) return null;

  return {
    returnedCount: returnedCards.length,
    drawnCount: drawnCards.length,
    shuffleStage: {
      ...activationGame,
      busy: true,
      hand: {
        ...activationGame.hand,
        me: []
      },
      deck: {
        ...activationGame.deck,
        me: hiddenCards(
          updatedGame.deck.me.length + drawnCards.length,
          'me-reload-shuffle'
        )
      }
    },
    drawStage: {
      ...activationGame,
      busy: true,
      hand: {
        ...activationGame.hand,
        me: drawnCards
      },
      deck: {
        ...activationGame.deck,
        me: updatedGame.deck.me
      }
    }
  };
}

export function stageAiReloadResolution(
  previousGame,
  updatedGame,
  sourceHandIndex = null
) {
  if (!previousGame || !updatedGame) return null;
  const fromHand = Number.isInteger(sourceHandIndex);
  if (
    fromHand
    && (sourceHandIndex < 0 || sourceHandIndex >= previousGame.hand.opp.length)
  ) return null;

  const returnedCards = fromHand
    ? previousGame.hand.opp.filter((_, index) => index !== sourceHandIndex)
    : previousGame.hand.opp.slice();
  if (!returnedCards.length) return null;
  const drawnCount = updatedGame.hand.opp.length;
  if (drawnCount > returnedCards.length) return null;

  const activationStage = {
    ...updatedGame,
    busy: true,
    hand: {
      ...updatedGame.hand,
      opp: returnedCards
    },
    deck: {
      ...updatedGame.deck,
      opp: previousGame.deck.opp
    }
  };
  const shuffleStage = {
    ...activationStage,
    hand: {
      ...activationStage.hand,
      opp: []
    },
    deck: {
      ...activationStage.deck,
      opp: hiddenCards(
        updatedGame.deck.opp.length + drawnCount,
        'opp-reload-shuffle'
      )
    }
  };
  const drawStage = {
    ...activationStage,
    hand: {
      ...activationStage.hand,
      opp: hiddenCards(drawnCount, 'opp-reload-draw').map((card, index) => ({
        ...card,
        _motion: `${card.id}-${++drawMotionSequence}-draw`,
        _motionDelay: index * DUEL_DRAW_STAGGER_MS
      }))
    },
    deck: {
      ...activationStage.deck,
      opp: updatedGame.deck.opp
    }
  };

  return {
    returnedCount: returnedCards.length,
    drawnCount,
    activationStage,
    shuffleStage,
    drawStage
  };
}

export function getBattleDefenderState(game, action) {
  const instanceId = action.type === 'attack'
    ? action.defender_instance_id
    : game.pendingBattle?.defenderInstanceId;
  const faceDown = Boolean(
    instanceId
    && (
      action.type === 'attack'
        ? game.field.opp.mon.some(
          (card) => card?.instance_id === instanceId && card.faceDown
        )
        : game.pendingBattle?.revealedFaceDown
          || game.field.opp.mon.some(
            (card) => card?.instance_id === instanceId && card.faceDown
          )
    )
  );
  return { instanceId, faceDown };
}

export function getMagicCylinderRedirect(previousGame, updatedGame, action) {
  const pendingAttackerId = previousGame.pendingBattle?.attackerInstanceId;
  const attackerInstanceId = pendingAttackerId
    || (action.type === 'attack' ? action.attacker_instance_id : null);
  if (!attackerInstanceId) return null;

  const attackerSide = ['me', 'opp'].find((side) =>
    previousGame.field[side].mon.some(
      (card) => card?.instance_id === attackerInstanceId
    )
  );
  if (!attackerSide) return null;

  const chainSourceId = previousGame.chain?.links?.find(
    (link) => link.card_id === 't-magic-cylinder'
  )?.source_instance_id;
  const actionSourceIsMagicCylinder = action.type === 'activate_effect'
    && typeof action.source_instance_id === 'string'
    && ['me', 'opp'].some((side) =>
      previousGame.field[side].st.some(
        (card) => card?.instance_id === action.source_instance_id
          && (!card.id || card.id === 't-magic-cylinder')
      )
    );
  const sourceInstanceId = chainSourceId
    || (actionSourceIsMagicCylinder ? action.source_instance_id : null);
  const resolvedTrap = ['me', 'opp'].flatMap((side) =>
    previousGame.field[side].st
      .filter((card) =>
        card?.instance_id
        && (!card.id || card.id === 't-magic-cylinder')
        && (!sourceInstanceId || card.instance_id === sourceInstanceId)
      )
      .map((card) => ({ side, card }))
  ).find(({ side, card }) =>
    updatedGame.grave[side].some(
      (graveCard) =>
        graveCard?.instance_id === card.instance_id
        && graveCard.id === 't-magic-cylinder'
    )
  );
  if (!resolvedTrap) return null;

  const attacker = previousGame.field[attackerSide].mon.find(
    (card) => card?.instance_id === attackerInstanceId
  );
  const updatedAttacker = updatedGame.field?.[attackerSide]?.mon?.find(
    (card) => card?.instance_id === attackerInstanceId
  );
  const damage = Math.max(0, Number(updatedAttacker?.atk ?? attacker?.atk) || 0);
  const lifePointLoss = previousGame.lp[attackerSide] - updatedGame.lp[attackerSide];
  const remainingLp = updatedGame.lp[attackerSide];
  const prevShieldCount = Number(previousGame.kuribohLifeShield?.[attackerSide] || 0);
  const nextShieldCount = Number(updatedGame.kuribohLifeShield?.[attackerSide] || 0);
  const brokeShield = prevShieldCount > 0 && (
    nextShieldCount < prevShieldCount
    || (updatedGame.lastLifeShieldBreakEvents || []).some(
      (ev) => ev?.side === attackerSide && Number(ev.remainingCount) < prevShieldCount
    )
  );
  if (!brokeShield) {
    if (damage > 0 && lifePointLoss <= 0) return null;
    if (lifePointLoss < damage && remainingLp > 0) return null;
  }

  return { attackerSide, attackerInstanceId };
}

export function getLacoodaBattleNegation(previousGame, updatedGame, attackerSide) {
  if (!previousGame?.field || !updatedGame?.field || !['me', 'opp'].includes(attackerSide)) {
    return null;
  }
  const defenderSide = attackerSide === 'me' ? 'opp' : 'me';
  if (
    updatedGame.lp?.[attackerSide] !== previousGame.lp?.[attackerSide]
    || updatedGame.lp?.[defenderSide] !== previousGame.lp?.[defenderSide]
  ) {
    return null;
  }
  const prevHandLen = previousGame.hand?.[defenderSide]?.length ?? 0;
  const nextHandLen = updatedGame.hand?.[defenderSide]?.length ?? 0;
  if (nextHandLen <= prevHandLen) return null;

  const zoneIndex = (updatedGame.field?.[defenderSide]?.mon || []).findIndex(
    (card) =>
      card?.id === 'm-3-hump-lacooda'
      && !card.faceDown
      && (previousGame.field?.[defenderSide]?.mon || []).some(
        (prevCard) => prevCard?.instance_id === card.instance_id
      )
  );
  if (zoneIndex < 0) return null;

  return {
    side: defenderSide,
    zoneIndex,
    card: updatedGame.field[defenderSide].mon[zoneIndex]
  };
}

const COUNTER_NEGATE_TRAP_IDS = new Set([
  't-dark-bribe',
  't-seven-tools-of-the-bandit',
  't-trap-jammer',
  't-solemn-judgment',
  't-heavy-storm-duster'
]);

export function shouldPlayTransientNegateAttackChain(
  previousGame,
  nextGame,
  attackerSide,
  attackerInstanceId
) {
  if (!previousGame?.field || !nextGame?.grave || !attackerInstanceId) return null;
  // Chỉ số 3 trong DUEL_PHASES là 'battle' (0: draw, 1: standby, 2: main1, 3: battle).
  if (previousGame.phaseIndex !== 3) return null;
  if (!['me', 'opp'].includes(attackerSide)) return null;

  const prevChainIds = new Set(
    (previousGame.chain?.links || [])
      .map((link) => link?.source_instance_id || link?.sourceInstanceId)
      .filter(Boolean)
  );
  const wasActiveOrFaceDown = (trapCard) => Boolean(
    trapCard?.instance_id
    && (trapCard.faceDown || prevChainIds.has(trapCard.instance_id))
  );

  const counterTrapNegated = (previousGame.field[attackerSide]?.st || []).some(
    (previousTrap) =>
      wasActiveOrFaceDown(previousTrap)
      && (nextGame.grave[attackerSide] || []).some(
        (graveCard) =>
          graveCard?.instance_id === previousTrap.instance_id
          && COUNTER_NEGATE_TRAP_IDS.has(graveCard.id)
      )
  );
  if (counterTrapNegated) return null;

  const defenderSide = attackerSide === 'me' ? 'opp' : 'me';
  const negateAttackActivated = (previousGame.field[defenderSide]?.st || []).some(
    (previousTrap) =>
      wasActiveOrFaceDown(previousTrap)
      && (nextGame.grave[defenderSide] || []).some(
        (graveCard) =>
          graveCard?.instance_id === previousTrap.instance_id
          && graveCard.id === 't-negate-attack'
      )
  );
  if (!negateAttackActivated) return null;

  const attackerIndex = (previousGame.field[attackerSide]?.mon || []).findIndex(
    (card) => card?.instance_id === attackerInstanceId
  );
  if (attackerIndex < 0) return null;

  const attackerCard = previousGame.field[attackerSide].mon[attackerIndex];
  return {
    instanceId: String(attackerInstanceId),
    zoneKey: `${attackerSide}-mon-${attackerIndex}`,
    position: attackerCard?.position === 'defense' ? 'defense' : 'attack'
  };
}

export function stageSliferPreTriggerResolution(previousGame, resolvedGame, handledSliferSeq = 0) {
  const triggers = (resolvedGame?.lastSliferTriggers || []).filter(
    (entry) => entry?.seq > handledSliferSeq && entry.monster && entry.targetInstanceId
  );
  if (!triggers.length || !resolvedGame?.field) return null;

  const previousMonsterIds = new Set(
    ['me', 'opp'].flatMap((side) =>
      (previousGame?.field?.[side]?.mon || [])
        .map((card) => card?.instance_id)
        .filter(Boolean)
    )
  );
  const field = {
    me: { ...resolvedGame.field.me, mon: resolvedGame.field.me.mon.slice() },
    opp: { ...resolvedGame.field.opp, mon: resolvedGame.field.opp.mon.slice() }
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  const banished = {
    me: (resolvedGame.banished?.me || []).slice(),
    opp: (resolvedGame.banished?.opp || []).slice()
  };
  let stagedAny = false;

  triggers.forEach((trigger) => {
    const srcSide = trigger.side;
    if (trigger.sourceInstanceId && Array.isArray(field[srcSide]?.mon)) {
      field[srcSide].mon = field[srcSide].mon.map((card) =>
        card?.instance_id === trigger.sourceInstanceId
          ? { ...card, cannot_attack_turn: undefined }
          : card
      );
    }
    const side = trigger.targetSide;
    const zoneIndex = field[side].mon.findIndex(
      (card) => card?.instance_id === trigger.targetInstanceId
    );
    const resolvedIndex = zoneIndex >= 0 ? zoneIndex : trigger.targetZoneIndex;
    if (resolvedIndex < 0 || resolvedIndex >= field[side].mon.length) return;

    const existingOnField = zoneIndex >= 0 ? field[side].mon[zoneIndex] : null;
    if (existingOnField) {
      field[side].mon[resolvedIndex] = {
        ...existingOnField,
        atk: trigger.preAtk,
        def: trigger.preDef,
        current_atk: trigger.preAtk,
        current_def: trigger.preDef
      };
      stagedAny = true;
      return;
    }

    if (!field[side].mon[resolvedIndex]) {
      const wasAlreadyOnField = previousMonsterIds.has(trigger.targetInstanceId);
      field[side].mon[resolvedIndex] = {
        ...trigger.monster,
        atk: trigger.preAtk,
        def: trigger.preDef,
        current_atk: trigger.preAtk,
        current_def: trigger.preDef,
        ...(wasAlreadyOnField
          ? {}
          : { _motion: `${trigger.targetInstanceId}-${++drawMotionSequence}-summon` })
      };
      ['me', 'opp'].forEach((checkSide) => {
        grave[checkSide] = grave[checkSide].filter(
          (card) => card?.instance_id !== trigger.targetInstanceId
        );
        banished[checkSide] = banished[checkSide].filter(
          (card) => card?.instance_id !== trigger.targetInstanceId
        );
      });
      stagedAny = true;
    }
  });

  return stagedAny
    ? { ...resolvedGame, busy: true, field, grave, banished }
    : null;
}

export function stageDiffusionPreTriggerResolution(previousGame, resolvedGame, handledDiffusionSeq = 0) {
  const events = (resolvedGame?.lastDiffusionEvents || []).filter(
    (entry) => entry?.seq > handledDiffusionSeq
  );
  if (!events.length || !resolvedGame?.field) return null;

  const field = {
    me: {
      ...resolvedGame.field.me,
      mon: (resolvedGame.field.me?.mon || []).slice(),
      st: (resolvedGame.field.me?.st || []).slice()
    },
    opp: {
      ...resolvedGame.field.opp,
      mon: (resolvedGame.field.opp?.mon || []).slice(),
      st: (resolvedGame.field.opp?.st || []).slice()
    }
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  const lp = { ...(resolvedGame.lp || {}) };
  let holdOutcome = false;
  let stagedAny = false;

  events.forEach((ev) => {
    const side = ev.side === 'opp' ? 'opp' : 'me';
    const oppSide = side === 'me' ? 'opp' : 'me';

    if (ev.sourceInstanceId) {
      const alreadyOnSt = field[side].st.some(
        (card) => card?.instance_id === ev.sourceInstanceId
      );
      if (!alreadyOnSt) {
        const prevIdx = (previousGame?.field?.[side]?.st || []).findIndex(
          (card) => card?.instance_id === ev.sourceInstanceId
        );
        const restoredSpell = (
          (prevIdx >= 0 ? previousGame.field[side].st[prevIdx] : null)
          || grave[side].find((card) => card?.instance_id === ev.sourceInstanceId)
          || (previousGame?.hand?.[side] || []).find((card) => card?.instance_id === ev.sourceInstanceId)
        );
        const targetStIdx = prevIdx >= 0 && !field[side].st[prevIdx]
          ? prevIdx
          : field[side].st.findIndex((card) => !card);
        if (restoredSpell && targetStIdx >= 0) {
          field[side].st[targetStIdx] = { ...restoredSpell, faceDown: false, _motion: undefined };
          grave[side] = grave[side].filter((card) => card?.instance_id !== ev.sourceInstanceId);
          stagedAny = true;
        }
      }
    }

    (ev.destroyedInstanceIds || []).forEach((destroyedId) => {
      if (!destroyedId) return;
      const alreadyOnMon = field[oppSide].mon.some(
        (card) => card?.instance_id === destroyedId
      );
      if (alreadyOnMon) return;
      const prevIdx = (previousGame?.field?.[oppSide]?.mon || []).findIndex(
        (card) => card?.instance_id === destroyedId
      );
      const restoredMon = (
        (prevIdx >= 0 ? previousGame.field[oppSide].mon[prevIdx] : null)
        || grave[oppSide].find((card) => card?.instance_id === destroyedId)
      );
      const targetMonIdx = prevIdx >= 0 && !field[oppSide].mon[prevIdx]
        ? prevIdx
        : field[oppSide].mon.findIndex((card) => !card);
      if (restoredMon && targetMonIdx >= 0) {
        field[oppSide].mon[targetMonIdx] = { ...restoredMon, _motion: undefined };
        grave[oppSide] = grave[oppSide].filter((card) => card?.instance_id !== destroyedId);
        stagedAny = true;
      }
    });

    if (Number.isFinite(previousGame?.lp?.[side]) && lp[side] !== previousGame.lp[side]) {
      lp[side] = previousGame.lp[side];
      stagedAny = true;
    }
    if (Number.isFinite(previousGame?.lp?.[oppSide]) && lp[oppSide] !== previousGame.lp[oppSide]) {
      lp[oppSide] = previousGame.lp[oppSide];
      stagedAny = true;
    }
    if (resolvedGame.over && !previousGame?.over && !resolvedGame.exodiaWinner) {
      holdOutcome = true;
    }
  });

  if (!stagedAny) return null;
  return {
    ...resolvedGame,
    busy: true,
    field,
    grave,
    lp,
    ...(holdOutcome ? { over: false, winner: null } : {})
  };
}

export function stageMobiusPreTriggerResolution(previousGame, resolvedGame, handledMobiusSeq = 0) {
  const triggers = (resolvedGame?.lastMobiusTriggers || []).filter(
    (entry) => entry?.seq > handledMobiusSeq
      && Array.isArray(entry.targets)
      && entry.targets.some((target) => target?.destroyed && target.targetInstanceId)
  );
  if (!triggers.length || !resolvedGame?.field) return null;

  const field = {
    me: {
      ...resolvedGame.field.me,
      st: (resolvedGame.field.me?.st || []).slice(),
      fieldZone: (resolvedGame.field.me?.fieldZone || [null]).slice()
    },
    opp: {
      ...resolvedGame.field.opp,
      st: (resolvedGame.field.opp?.st || []).slice(),
      fieldZone: (resolvedGame.field.opp?.fieldZone || [null]).slice()
    }
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  const banished = {
    me: (resolvedGame.banished?.me || []).slice(),
    opp: (resolvedGame.banished?.opp || []).slice()
  };
  let stagedAny = false;

  triggers.forEach((trigger) => {
    trigger.targets.forEach((target) => {
      if (!target?.destroyed || !target.targetInstanceId) return;
      const side = target.targetSide;
      const zoneKind = target.targetZone === 'fieldZone' ? 'fieldZone' : 'st';
      const zoneList = field[side]?.[zoneKind];
      if (!Array.isArray(zoneList)) return;
      const idx = target.targetZoneIndex;
      if (idx < 0 || idx >= zoneList.length) return;
      if (zoneList[idx]?.instance_id === target.targetInstanceId) return;
      if (zoneList[idx]) return;

      const prevCard = (previousGame?.field?.[side]?.[zoneKind] || []).find(
        (card) => card?.instance_id === target.targetInstanceId
      );
      const removedCard = ['me', 'opp'].flatMap((checkSide) => [
        ...(grave[checkSide] || []),
        ...(banished[checkSide] || [])
      ]).find((card) => card?.instance_id === target.targetInstanceId);
      const restoredCard = prevCard || removedCard;
      if (!restoredCard) return;

      zoneList[idx] = { ...restoredCard, _motion: undefined };
      ['me', 'opp'].forEach((checkSide) => {
        grave[checkSide] = grave[checkSide].filter(
          (card) => card?.instance_id !== target.targetInstanceId
        );
        banished[checkSide] = banished[checkSide].filter(
          (card) => card?.instance_id !== target.targetInstanceId
        );
      });
      stagedAny = true;
    });
  });

  return stagedAny
    ? { ...resolvedGame, busy: true, field, grave, banished }
    : null;
}

export function stageBlackLusterPreTriggerResolution(
  previousGame,
  resolvedGame,
  handledSeq = 0
) {
  const triggers = (resolvedGame?.lastBlackLusterTriggers || []).filter(
    (entry) => entry?.seq > handledSeq && entry.banished && entry.targetInstanceId
  );
  if (!triggers.length || !resolvedGame?.field) return null;

  const field = {
    me: {
      ...resolvedGame.field.me,
      mon: (resolvedGame.field.me?.mon || []).slice(),
      st: (resolvedGame.field.me?.st || []).slice()
    },
    opp: {
      ...resolvedGame.field.opp,
      mon: (resolvedGame.field.opp?.mon || []).slice(),
      st: (resolvedGame.field.opp?.st || []).slice()
    }
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  const banished = {
    me: (resolvedGame.banished?.me || []).slice(),
    opp: (resolvedGame.banished?.opp || []).slice()
  };
  let stagedAny = false;

  triggers.forEach((trigger) => {
    const srcSide = trigger.side;
    if (trigger.sourceInstanceId && Array.isArray(field[srcSide]?.mon)) {
      field[srcSide].mon = field[srcSide].mon.map((card) =>
        card?.instance_id === trigger.sourceInstanceId
          ? { ...card, cannot_attack_turn: undefined }
          : card
      );
    }
    const side = trigger.targetSide;
    const zoneList = field[side]?.mon;
    if (!Array.isArray(zoneList)) return;
    const idx = trigger.targetZoneIndex;
    if (idx < 0 || idx >= zoneList.length) return;
    if (zoneList[idx]?.instance_id === trigger.targetInstanceId || zoneList[idx]) return;

    const prevCard = (previousGame?.field?.[side]?.mon || []).find(
      (card) => card?.instance_id === trigger.targetInstanceId
    );
    const removedPool = trigger.destination === 'graveyard' ? grave : banished;
    const removedCard = ['me', 'opp']
      .flatMap((checkSide) => removedPool[checkSide] || [])
      .find((card) => card?.instance_id === trigger.targetInstanceId);
    const restoredCard = prevCard || removedCard;
    if (!restoredCard) return;

    zoneList[idx] = { ...restoredCard, _motion: undefined };
    ['me', 'opp'].forEach((checkSide) => {
      removedPool[checkSide] = removedPool[checkSide].filter(
        (card) => card?.instance_id !== trigger.targetInstanceId
      );
    });
    ['me', 'opp'].forEach((stSide) => {
      const prevSt = previousGame?.field?.[stSide]?.st || [];
      const nextSt = field[stSide]?.st;
      if (!Array.isArray(nextSt)) return;
      prevSt.forEach((stCard, stIndex) => {
        if (!stCard?.instance_id || nextSt[stIndex]) return;
        const attachedTargetId = stCard.target_instance_id || stCard.equipped_to;
        if (attachedTargetId !== trigger.targetInstanceId) return;
        const stillOnField = nextSt.some((c) => c?.instance_id === stCard.instance_id);
        if (stillOnField) return;
        nextSt[stIndex] = { ...stCard, _motion: undefined };
        ['me', 'opp'].forEach((checkSide) => {
          grave[checkSide] = grave[checkSide].filter(
            (card) => card?.instance_id !== stCard.instance_id
          );
          banished[checkSide] = banished[checkSide].filter(
            (card) => card?.instance_id !== stCard.instance_id
          );
        });
      });
    });
    stagedAny = true;
  });

  return stagedAny
    ? { ...resolvedGame, busy: true, field, grave, banished }
    : null;
}

export function stageChaosEmperorPreTriggerResolution(
  previousGame,
  resolvedGame,
  handledSeq = 0
) {
  const triggers = (resolvedGame?.lastChaosEmperorTriggers || []).filter(
    (entry) => entry?.seq > handledSeq
      && Array.isArray(entry.targets)
      && entry.targets.some((target) => target?.sent && target.targetInstanceId)
  );
  if (!triggers.length || !resolvedGame?.field) return null;

  const field = {
    me: {
      ...resolvedGame.field.me,
      mon: (resolvedGame.field.me?.mon || []).slice(),
      st: (resolvedGame.field.me?.st || []).slice(),
      fieldZone: (resolvedGame.field.me?.fieldZone || [null]).slice()
    },
    opp: {
      ...resolvedGame.field.opp,
      mon: (resolvedGame.field.opp?.mon || []).slice(),
      st: (resolvedGame.field.opp?.st || []).slice(),
      fieldZone: (resolvedGame.field.opp?.fieldZone || [null]).slice()
    }
  };
  const deck = resolvedGame.deck
    ? {
        me: (resolvedGame.deck.me || []).slice(),
        opp: (resolvedGame.deck.opp || []).slice()
      }
    : undefined;
  const hand = {
    me: (resolvedGame.hand?.me || []).slice(),
    opp: (resolvedGame.hand?.opp || []).slice()
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  let stagedAny = false;

  triggers.forEach((trigger) => {
    trigger.targets.forEach((target) => {
      if (!target?.sent || !target.targetInstanceId) return;
      const side = target.targetSide;
      const prevPool = target.targetZone === 'hand'
        ? (previousGame?.hand?.[side] || [])
        : (previousGame?.field?.[side]?.[target.targetZone] || []);
      const prevCard = prevPool.find(
        (card) => card?.instance_id === target.targetInstanceId
      );
      const removedCard = ['me', 'opp']
        .flatMap((checkSide) => grave[checkSide] || [])
        .find((card) => card?.instance_id === target.targetInstanceId);
      const restoredCard = prevCard || removedCard;
      if (!restoredCard) return;

      if (target.targetZone === 'hand') {
        if (hand[side].some((card) => card?.instance_id === target.targetInstanceId)) return;
        hand[side].push({
          ...restoredCard,
          ...(side === 'opp' ? { faceDown: true } : {}),
          _motion: undefined
        });
      } else {
        const zoneList = field[side]?.[target.targetZone];
        const idx = target.targetZoneIndex;
        if (!Array.isArray(zoneList) || idx < 0 || idx >= zoneList.length) return;
        if (zoneList[idx]?.instance_id === target.targetInstanceId || zoneList[idx]) return;
        zoneList[idx] = { ...restoredCard, _motion: undefined };
      }

      ['me', 'opp'].forEach((checkSide) => {
        grave[checkSide] = grave[checkSide].filter(
          (card) => card?.instance_id !== target.targetInstanceId
        );
      });
      stagedAny = true;
    });
  });

  if (!stagedAny) return null;
  const activatorSide = triggers[0]?.side === 'opp' ? 'opp' : 'me';
  const opponentSide = activatorSide === 'me' ? 'opp' : 'me';
  const heldLp = previousGame?.lp && resolvedGame?.lp
    ? {
        ...previousGame.lp,
        [activatorSide]: resolvedGame.lp[activatorSide],
        [opponentSide]: previousGame.lp[opponentSide]
      }
    : resolvedGame.lp;

  return {
    ...resolvedGame,
    busy: true,
    lp: heldLp,
    field,
    hand,
    grave
  };
}

export function stageRingOfDefensePreTriggerResolution(
  previousGame,
  resolvedGame,
  handledSeq = 0
) {
  const events = (resolvedGame?.lastRingOfDefenseEvents || []).filter(
    (entry) => entry?.seq > handledSeq
      && entry.sourceInstanceId
      && entry.zoneIndex >= 0
  );
  if (!events.length || !resolvedGame?.field) return null;

  const field = {
    me: {
      ...resolvedGame.field.me,
      st: (resolvedGame.field.me?.st || []).slice()
    },
    opp: {
      ...resolvedGame.field.opp,
      st: (resolvedGame.field.opp?.st || []).slice()
    }
  };
  const grave = {
    me: (resolvedGame.grave?.me || []).slice(),
    opp: (resolvedGame.grave?.opp || []).slice()
  };
  let stagedAny = false;

  events.forEach((ev) => {
    const side = ev.side === 'opp' ? 'opp' : 'me';
    const stList = field[side]?.st;
    const idx = ev.zoneIndex;
    if (!Array.isArray(stList) || idx < 0 || idx >= stList.length) return;
    if (stList[idx]?.instance_id === ev.sourceInstanceId || stList[idx]) return;

    const prevCard = (previousGame?.field?.[side]?.st || []).find(
      (card) => card?.instance_id === ev.sourceInstanceId
    );
    const removedCard = ['me', 'opp']
      .flatMap((checkSide) => grave[checkSide] || [])
      .find((card) => card?.instance_id === ev.sourceInstanceId);
    const restoredCard = prevCard || removedCard || ev.card;
    if (!restoredCard) return;

    stList[idx] = {
      ...restoredCard,
      faceDown: true,
      _motion: undefined
    };
    ['me', 'opp'].forEach((checkSide) => {
      grave[checkSide] = grave[checkSide].filter(
        (card) => card?.instance_id !== ev.sourceInstanceId
      );
    });
    stagedAny = true;
  });

  return stagedAny
    ? { ...resolvedGame, busy: true, field, grave }
    : null;
}

export function applySliferTriggerStatReduction(baseGame, trigger) {
  if (!baseGame?.field || !trigger?.targetInstanceId) return null;
  const side = trigger.targetSide;
  const monsters = baseGame.field?.[side]?.mon;
  if (!Array.isArray(monsters)) return null;
  const index = monsters.findIndex(
    (card) => card?.instance_id === trigger.targetInstanceId
  );
  if (index < 0) return null;

  const targetCard = monsters[index];
  const nextMonsters = monsters.slice();
  nextMonsters[index] = {
    ...targetCard,
    _motion: undefined,
    atk: trigger.postAtk,
    def: trigger.postDef,
    current_atk: trigger.postAtk,
    current_def: trigger.postDef
  };
  return {
    ...baseGame,
    busy: true,
    field: {
      ...baseGame.field,
      [side]: {
        ...baseGame.field[side],
        mon: nextMonsters
      }
    }
  };
}

export function buildCyberJarPresentationStages(
  previousGame,
  resolvedGame,
  lastHandledSeq = 0
) {
  const events = (resolvedGame?.lastCyberJarEvents || [])
    .filter((entry) => entry?.seq > lastHandledSeq)
    .sort((a, b) => a.seq - b.seq);
  if (!events.length || !previousGame?.field || !resolvedGame?.field) return null;

  const summons = events.flatMap((entry) =>
    (entry.summons || []).filter((summon) => summon?.instanceId && summon?.card)
  );
  const summonedIds = new Set(summons.map((summon) => summon.instanceId));
  const drawnMe = events.reduce((sum, entry) => sum + Number(entry.drawnCounts?.me || 0), 0);
  const drawnOpp = events.reduce((sum, entry) => sum + Number(entry.drawnCounts?.opp || 0), 0);
  const maxDrawnCount = Math.max(
    0,
    ...events.map((entry) => Math.max(
      Number(entry.drawnCounts?.me || 0),
      Number(entry.drawnCounts?.opp || 0)
    ))
  );

  const preDrawField = {
    me: {
      ...resolvedGame.field.me,
      mon: resolvedGame.field.me.mon.map((card) =>
        card?.instance_id && summonedIds.has(card.instance_id) ? null : card
      )
    },
    opp: {
      ...resolvedGame.field.opp,
      mon: resolvedGame.field.opp.mon.map((card) =>
        card?.instance_id && summonedIds.has(card.instance_id) ? null : card
      )
    }
  };

  const preDrawGame = {
    ...resolvedGame,
    busy: true,
    deck: {
      me: previousGame.deck.me.slice(),
      opp: previousGame.deck.opp.slice()
    },
    hand: {
      me: previousGame.hand.me.slice(),
      opp: previousGame.hand.opp.slice()
    },
    field: preDrawField
  };

  const oppSummonCount = summons.filter((summon) => summon.side === 'opp').length;
  const resolvedHandMeIds = new Set(
    (resolvedGame.hand.me || []).map((card) => card?.instance_id).filter(Boolean)
  );
  const meDrawnMonstersInHand = summons
    .filter((summon) => summon.side === 'me' && !resolvedHandMeIds.has(summon.instanceId))
    .map((summon) => summon.card);
  const rawDrawHandMe = [...resolvedGame.hand.me, ...meDrawnMonstersInHand];
  const rawDrawHandOpp = [
    ...resolvedGame.hand.opp,
    ...hiddenCards(oppSummonCount, `opp-cyber-draw-${events[events.length - 1].seq}`)
  ];

  const drawStage = {
    ...preDrawGame,
    busy: true,
    deck: {
      me: previousGame.deck.me.slice(0, Math.max(0, previousGame.deck.me.length - drawnMe)),
      opp: previousGame.deck.opp.slice(0, Math.max(0, previousGame.deck.opp.length - drawnOpp))
    },
    hand: {
      me: withDrawMotions(rawDrawHandMe, previousGame.hand.me, false, false),
      opp: withDrawMotions(rawDrawHandOpp, previousGame.hand.opp, false, false)
    }
  };

  const stripCardMotion = (card) => {
    if (!card || (card._motion == null && card._motionDelay == null)) return card;
    const { _motion, _motionDelay, ...cleanCard } = card;
    return cleanCard;
  };
  const workingField = {
    me: { ...preDrawField.me, mon: preDrawField.me.mon.slice() },
    opp: { ...preDrawField.opp, mon: preDrawField.opp.mon.slice() }
  };
  const workingHand = {
    me: drawStage.hand.me.map(stripCardMotion),
    opp: drawStage.hand.opp.map(stripCardMotion)
  };

  const summonStages = [];
  for (const summon of summons) {
    workingField.me.mon = workingField.me.mon.map(stripCardMotion);
    workingField.opp.mon = workingField.opp.mon.map(stripCardMotion);
    if (summon.side === 'me') {
      workingHand.me = workingHand.me.filter(
        (card) => card?.instance_id !== summon.instanceId
      );
    } else if (workingHand.opp.length) {
      workingHand.opp = workingHand.opp.slice(0, -1);
    }
    const targetMon = workingField[summon.side].mon.slice();
    targetMon[summon.zoneIndex] = {
      ...stripCardMotion(summon.card),
      faceDown: false,
      position: 'defense',
      _motion: `${summon.instanceId}-${++drawMotionSequence}-summon`
    };
    workingField[summon.side] = {
      ...workingField[summon.side],
      mon: targetMon
    };
    summonStages.push({
      ...drawStage,
      busy: true,
      hand: {
        me: workingHand.me.slice(),
        opp: workingHand.opp.slice()
      },
      field: {
        me: { ...workingField.me, mon: workingField.me.mon.slice() },
        opp: { ...workingField.opp, mon: workingField.opp.mon.slice() }
      }
    });
  }

  const settledGame = {
    ...resolvedGame,
    hand: {
      me: resolvedGame.hand.me.map(stripCardMotion),
      opp: resolvedGame.hand.opp.map(stripCardMotion)
    },
    field: {
      me: {
        ...resolvedGame.field.me,
        mon: resolvedGame.field.me.mon.map((card) =>
          card?.instance_id && summonedIds.has(card.instance_id)
            ? stripCardMotion(card)
            : card
        )
      },
      opp: {
        ...resolvedGame.field.opp,
        mon: resolvedGame.field.opp.mon.map((card) =>
          card?.instance_id && summonedIds.has(card.instance_id)
            ? stripCardMotion(card)
            : card
        )
      }
    }
  };

  return {
    lastSeq: events[events.length - 1].seq,
    preDrawGame,
    drawStage,
    maxDrawnCount,
    summonStages,
    settledGame
  };
}

export async function requestDuelJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers
    }
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Máy chủ không trả về dữ liệu Duel dạng JSON.');
  }
  if (!response.ok) {
    const error = new Error(result.error || 'Yêu cầu Duel không thành công.');
    error.status = response.status;
    throw error;
  }
  return result;
}

export async function postDuelAction(matchId, action) {
  return requestDuelJson('/api/duel/action', {
    method: 'POST',
    body: JSON.stringify({ match_id: matchId, action })
  });
}

export async function getDuelState(matchId, sinceVersion = null) {
  const query = new URLSearchParams({ match_id: matchId });
  if (Number.isInteger(sinceVersion) && sinceVersion > 0) {
    query.set('since_version', String(sinceVersion));
  }
  return requestDuelJson(`/api/duel/state?${query.toString()}`, {
    method: 'GET'
  });
}

export async function getBattleReportDetail(reportId) {
  return requestDuelJson(`/api/arena/battle-reports/${encodeURIComponent(reportId)}`, {
    method: 'GET'
  });
}

export function applyOppHandDrawMotions(
  targetGame,
  drawnCount = 0,
  forceRedraw = false
) {
  const handOpp = targetGame?.hand?.opp;
  if (!Array.isArray(handOpp) || !handOpp.length) return targetGame;
  const count = forceRedraw
    ? handOpp.length
    : Math.min(handOpp.length, Math.max(0, Number(drawnCount) || 0));
  if (!count) return targetGame;
  const startIdx = handOpp.length - count;
  const nextHandOpp = handOpp.map((card, index) => {
    if (index < startIdx) return card;
    const motionIndex = index - startIdx;
    return {
      ...card,
      _motion: `${card.instance_id || card.id}-${++drawMotionSequence}-draw`,
      _motionDelay: motionIndex * DUEL_DRAW_STAGGER_MS
    };
  });
  return {
    ...targetGame,
    hand: {
      ...targetGame.hand,
      opp: nextHandOpp
    }
  };
}

export function createPvpPollStages(
  previousGame,
  pvpEvents,
  finalMatch,
  lastSyncedVersion = 0,
  options = {}
) {
  const { includeSelfActions = false } = options || {};
  const incomingVersion = Number(finalMatch?.version || 0);
  if (!finalMatch || (Number.isFinite(lastSyncedVersion) && incomingVersion <= lastSyncedVersion)) {
    return null;
  }
  if (finalMatch.over && finalMatch.abandon_by) {
    return {
      incomingVersion,
      initialPreviousGame: previousGame,
      actionStages: [],
      finalGame: mapDuelMatch(finalMatch, previousGame)
    };
  }

  const rawEvents = Array.isArray(pvpEvents) && pvpEvents.length
    ? pvpEvents.filter((ev) => Number(ev?.version || 0) > lastSyncedVersion)
    : [];
  const events = rawEvents.length
    ? rawEvents
    : [{
      version: incomingVersion,
      actor_side: 'opp',
      action_type: 'sync',
      match: finalMatch
    }];

  let cursorGame = previousGame;
  let initialPreviousGame = previousGame;
  const actionStages = [];

  for (let idx = 0; idx < events.length; idx += 1) {
    const ev = events[idx];
    const isLast = idx === events.length - 1;
    const stageMatch = isLast ? finalMatch : (ev.match || finalMatch);
    const nextGame = {
      ...mapDuelMatch(stageMatch, cursorGame),
      ...(cursorGame?.isReplay || includeSelfActions ? { isReplay: true } : {}),
      busy: true
    };
    const isOppAction = ev.actor_side === 'opp';
    const actorSide = isOppAction ? 'opp' : 'me';
    const defenderSide = isOppAction ? 'me' : 'opp';
    const actionType = ev.action_type || 'sync';
    const isServerTimeoutAction = actionType === 'timeout_discard' || actionType === 'turn_timeout';
    if (!isOppAction && !includeSelfActions && !isServerTimeoutAction) {
      cursorGame = nextGame;
      if (!actionStages.length) {
        initialPreviousGame = nextGame;
      } else {
        actionStages.push({
          type: 'phase',
          attackerInstanceId: null,
          defenderInstanceId: null,
          game: nextGame
        });
      }
      continue;
    }

    const prevPending = cursorGame?.pendingBattle;
    const attackerInstanceId = ev.attacker_instance_id
      || nextGame.pendingBattle?.attackerInstanceId
      || prevPending?.attackerInstanceId
      || null;
    const defenderInstanceId = ev.defender_instance_id !== undefined
      ? (ev.defender_instance_id || nextGame.pendingBattle?.defenderInstanceId || prevPending?.defenderInstanceId || null)
      : (nextGame.pendingBattle?.defenderInstanceId || prevPending?.defenderInstanceId || null);

    let stageType = 'effect';
    if (actionType === 'abandon') {
      stageType = 'abandon';
    } else if (actionType === 'timeout_discard') {
      stageType = 'discard';
    } else if (actionType === 'turn_timeout') {
      stageType = 'end';
    } else if (actionType === 'draw') {
      stageType = 'draw';
    } else if (actionType === 'attack') {
      stageType = 'attack';
    } else if (
      actionType === 'resolve_battle'
      || (
        prevPending?.attackerInstanceId
        && nextGame.chain?.status === 'closed'
        && !nextGame.pendingBattle?.awaitingResolution
        && [
          'pass_chain',
          'activate_effect',
          'maiden_attack_effect',
          'skip_maiden_attack_effect',
          'blue_flame_swordsman_attack_accept',
          'blue_flame_swordsman_attack_decline',
          'complete_card_selection',
          'complete_ordeal_traveler_guess'
        ].includes(actionType)
      )
    ) {
      stageType = 'attack_result';
    } else if (actionType === 'advance_phase') {
      if (nextGame.turnCount !== cursorGame?.turnCount) {
        stageType = 'end';
      } else if (
        (nextGame.hand?.[actorSide]?.length || 0) > (cursorGame?.hand?.[actorSide]?.length || 0)
        && cursorGame?.phaseIndex === 0
      ) {
        stageType = 'draw';
      } else {
        const boardChanged = JSON.stringify({
          lp: cursorGame?.lp,
          hand: [cursorGame?.hand?.me?.length, cursorGame?.hand?.opp?.length],
          field: cursorGame?.field,
          grave: [cursorGame?.grave?.me?.length, cursorGame?.grave?.opp?.length],
          chain: cursorGame?.chain?.status
        }) !== JSON.stringify({
          lp: nextGame.lp,
          hand: [nextGame.hand?.me?.length, nextGame.hand?.opp?.length],
          field: nextGame.field,
          grave: [nextGame.grave?.me?.length, nextGame.grave?.opp?.length],
          chain: nextGame.chain?.status
        });
        stageType = boardChanged ? 'effect' : 'phase';
      }
    } else if (
      actionType === 'summon'
      || actionType === 'flip_summon'
      || actionType === 'split_valkyrion'
      || actionType === 'union_effect'
      || actionType.startsWith('special_summon_')
    ) {
      const placedFaceDownOnly = actionType === 'summon'
        && (nextGame.field?.[actorSide]?.mon || []).some((card, idxPos) => {
          const prevCard = cursorGame?.field?.[actorSide]?.mon?.[idxPos];
          return card && card.faceDown && prevCard?.instance_id !== card.instance_id;
        });
      stageType = placedFaceDownOnly ? 'set' : 'summon';
      const defenderTrapHoleMovedToGrave = (cursorGame?.field?.[defenderSide]?.st || []).some(
        (card) =>
          card?.instance_id
          && card.faceDown
          && (nextGame.grave?.[defenderSide] || []).some(
            (graveCard) => graveCard?.instance_id === card.instance_id && graveCard?.id === 't-trap-hole'
          )
      );
      if (defenderTrapHoleMovedToGrave && nextGame.chain?.status === 'closed' && !placedFaceDownOnly) {
        const prevActorGraveIds = new Set(
          (cursorGame?.grave?.[actorSide] || []).map((card) => card?.instance_id).filter(Boolean)
        );
        const actorFieldMonIds = new Set(
          (nextGame.field?.[actorSide]?.mon || []).map((card) => card?.instance_id).filter(Boolean)
        );
        const actorSummonedToGrave = (nextGame.grave?.[actorSide] || []).find(
          (card) =>
            card?.instance_id
            && !prevActorGraveIds.has(card.instance_id)
            && !actorFieldMonIds.has(card.instance_id)
            && ['monster', 'fusion'].includes(card.type || card.category)
        );
        const eventZoneIndex = (
          Number.isInteger(ev.zone_index) && ev.zone_index >= 0 && ev.zone_index < 5
        )
          ? ev.zone_index
          : null;
        const freeActorSlot = (
          eventZoneIndex !== null && !nextGame.field?.[actorSide]?.mon?.[eventZoneIndex]
        )
          ? eventZoneIndex
          : (nextGame.field?.[actorSide]?.mon || []).findIndex((card) => !card);
        if (actorSummonedToGrave && freeActorSlot >= 0) {
          const preTrapActorMon = nextGame.field[actorSide].mon.slice();
          preTrapActorMon[freeActorSlot] = {
            ...actorSummonedToGrave,
            faceDown: false,
            position: actorSummonedToGrave.position === 'defense' ? 'defense' : 'attack',
            _motion: `${actorSummonedToGrave.instance_id}-pre-trap-summon`
          };
          const preTrapActorSummonGame = {
            ...nextGame,
            busy: true,
            field: {
              ...nextGame.field,
              [defenderSide]: {
                ...nextGame.field[defenderSide],
                st: (cursorGame?.field?.[defenderSide]?.st || []).slice()
              },
              [actorSide]: {
                ...nextGame.field[actorSide],
                mon: preTrapActorMon,
                st: (cursorGame?.field?.[actorSide]?.st || []).slice()
              }
            },
            grave: {
              ...nextGame.grave,
              [defenderSide]: (cursorGame?.grave?.[defenderSide] || []).slice(),
              [actorSide]: (nextGame.grave?.[actorSide] || []).filter(
                (card) => card?.instance_id !== actorSummonedToGrave.instance_id
              )
            }
          };
          actionStages.push({
            type: 'summon',
            attackerInstanceId: null,
            defenderInstanceId: null,
            sourceInstanceId: null,
            targetInstanceIds: [],
            zoneIndex: eventZoneIndex,
            game: preTrapActorSummonGame
          });
          cursorGame = preTrapActorSummonGame;
          stageType = 'effect';
        }
      }
    } else if (actionType === 'set_card') {
      stageType = 'set';
    } else if (actionType === 'change_position') {
      stageType = 'position';
    } else if (actionType === 'complete_discard' || actionType === 'discard') {
      stageType = 'discard';
    }

    actionStages.push({
      type: stageType,
      actorSide,
      attackerInstanceId,
      defenderInstanceId,
      sourceInstanceId: ev.source_instance_id || null,
      targetInstanceIds: Array.isArray(ev.target_instance_ids) ? ev.target_instance_ids : [],
      zoneIndex: (
        Number.isInteger(ev.zone_index) && ev.zone_index >= 0 && ev.zone_index < 5
      )
        ? ev.zone_index
        : null,
      game: nextGame
    });
    cursorGame = nextGame;
  }

  return {
    incomingVersion,
    initialPreviousGame,
    actionStages,
    finalGame: mapDuelMatch(finalMatch, cursorGame)
  };
}

export function detectDeferredBondSetCards(previousGame, resolvedGame) {
  if (!previousGame?.field || !resolvedGame?.field) return [];
  const entries = [];
  ['me', 'opp'].forEach((side) => {
    const prevGraveIds = new Set(
      (previousGame.grave?.[side] || []).map((c) => c?.instance_id).filter(Boolean)
    );
    const prevBanishedIds = new Set(
      (previousGame.banished?.[side] || []).map((c) => c?.instance_id).filter(Boolean)
    );
    const bondResolved = (
      (resolvedGame.grave?.[side] || []).some(
        (c) => c?.id === 's-bond-between-teacher-and-student' && !prevGraveIds.has(c.instance_id)
      )
      || (resolvedGame.banished?.[side] || []).some(
        (c) => c?.id === 's-bond-between-teacher-and-student' && !prevBanishedIds.has(c.instance_id)
      )
    );
    if (!bondResolved) return;
    const prevMonIds = new Set(
      (previousGame.field?.[side]?.mon || []).map((c) => c?.instance_id).filter(Boolean)
    );
    const summonedDmg = (resolvedGame.field?.[side]?.mon || []).some(
      (c) => c?.id === 'm-dark-magician-girl' && !prevMonIds.has(c.instance_id)
    );
    if (!summonedDmg) return;
    const prevStIds = new Set(
      (previousGame.field?.[side]?.st || []).map((c) => c?.instance_id).filter(Boolean)
    );
    const newFaceDownStIds = (resolvedGame.field?.[side]?.st || [])
      .filter((c) => c?.instance_id && c.faceDown && !prevStIds.has(c.instance_id))
      .map((c) => c.instance_id);
    if (newFaceDownStIds.length) {
      entries.push({ side, stInstanceIds: newFaceDownStIds });
    }
  });
  return entries;
}

export function holdDeferredBondSetCards(candidateGame, deferredEntries) {
  if (!Array.isArray(deferredEntries) || !deferredEntries.length || !candidateGame?.field) {
    return candidateGame;
  }
  const nextField = { ...candidateGame.field };
  let changed = false;
  deferredEntries.forEach(({ side, stInstanceIds }) => {
    const idSet = new Set(stInstanceIds);
    const curSt = nextField[side]?.st;
    if (!Array.isArray(curSt)) return;
    let sideChanged = false;
    const heldSt = curSt.map((card) => {
      if (card?.instance_id && idSet.has(card.instance_id)) {
        sideChanged = true;
        return null;
      }
      return card;
    });
    if (sideChanged) {
      changed = true;
      nextField[side] = { ...nextField[side], st: heldSt };
    }
  });
  return changed ? { ...candidateGame, field: nextField } : candidateGame;
}
