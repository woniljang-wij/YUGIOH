export const DUEL_PHASES = Object.freeze([
  'draw',
  'standby',
  'main1',
  'battle',
  'main2',
  'end'
]);

export const STARTING_LP = 8000;
export const MAX_FIELD_ZONES = 5;
export const MAX_END_PHASE_HAND_SIZE = 6;

const GOD_IDS = new Set([
  'm-slifer-the-sky-dragon',
  'm-obelisk-the-tormentor',
  'm-the-winged-dragon-of-ra'
]);
const HORAKHTY_ID = 'm-the-creator-god-of-light-horakhty';
const GOD_TRIBUTE_IDS = new Set(GOD_IDS);

function cardCategory(card) {
  return String(card?.category || card?.type || '').toLowerCase();
}

export function getActiveNibelungsRingForMonster(state, monster) {
  const monsterInstanceId = monster?.instance_id || monster?.id;
  if (!monsterInstanceId || !state?.field) return null;
  for (const side of ['me', 'opp']) {
    for (const stCard of state.field?.[side]?.st || []) {
      if (
        stCard
        && stCard.id === 's-nibelungs-ring'
        && !stCard.faceDown
        && !stCard._transientPreview
        && stCard.target_instance_id === monsterInstanceId
      ) {
        return { side, card: stCard };
      }
    }
  }
  return null;
}

export function isMonsterEquippedWithNibelung(state, monster) {
  return Boolean(getActiveNibelungsRingForMonster(state, monster));
}

export function canDirectAttackThroughNibelung(state, attackerSide = 'me') {
  const opposingSide = attackerSide === 'me' ? 'opp' : 'me';
  const oppMonsters = (state?.field?.[opposingSide]?.mon || []).filter(Boolean);
  if (!oppMonsters.length) return false;
  const mySeat = state?.viewerSide === 'ai' ? 'ai' : 'player';
  const expectedSeat = attackerSide === 'me' ? mySeat : (mySeat === 'player' ? 'ai' : 'player');
  return oppMonsters.every((monster) => {
    const ring = getActiveNibelungsRingForMonster(state, monster);
    if (!ring) return false;
    const activator = ring.card.nibelung_activator || ring.card.owner;
    return !activator || activator === expectedSeat;
  });
}

function isDragon(card) {
  const race = String(card?.race || card?.monsterType || '').toLowerCase();
  return race.includes('rồng') || race.includes('dragon');
}

export function getRequiredTributes(card) {
  if (GOD_IDS.has(String(card?.id))) return 3;
  const level = Number(card?.level ?? card?.lv);
  if (!Number.isFinite(level) || level < 1) return 0;
  if (level <= 4) return 0;
  if (level <= 6) return 1;
  if (level <= 9) return 2;
  return 3;
}

export function getTributeValue(card, summonTarget, required = getRequiredTributes(summonTarget)) {
  if (cardCategory(card) === 'fusion') return 2;
  if (required < 2) return 1;
  const targetAttribute = String(summonTarget?.attribute || '').toUpperCase();
  // Hoàng Đế Hải Mã: tính là 2 vật tế cho quái thú LIGHT.
  if (card?.id === 'm-kaiser-seahorse' && targetAttribute === 'LIGHT') return 2;
  // Thây Ma Song Sinh: tính là 2 vật tế cho quái thú DARK.
  if (card?.id === 'm-double-coston' && targetAttribute === 'DARK') return 2;
  return 1;
}

export function canBeTargetedByEffects(card) {
  return card?.id !== 'm-obelisk-the-tormentor';
}

export function hasFaceUpOpponentMonster(game) {
  return Boolean(game?.field?.opp?.mon?.some((monster) => monster && !monster.faceDown));
}

export function validateTributes(cards, required, summonTarget) {
  if (!Array.isArray(cards) || !Number.isInteger(required) || required < 0) {
    return { valid: false, value: 0 };
  }
  const validCards = cards.filter(Boolean);
  const value = validCards.reduce(
    (sum, card) => sum + getTributeValue(card, summonTarget, required),
    0
  );
  return { valid: value === required, value };
}

function getTributeCombinations(fieldMonsters, required, summonTarget) {
  const combinations = [];
  function collect(start, selected, value) {
    if (value === required) {
      combinations.push(selected);
      return;
    }
    if (value > required) return;
    for (let index = start; index < fieldMonsters.length; index += 1) {
      const card = fieldMonsters[index];
      if (!card) continue;
      collect(
        index + 1,
        [...selected, index],
        value + getTributeValue(card, summonTarget, required)
      );
    }
  }
  collect(0, [], 0);
  return combinations;
}

function horakhtyTributes(fieldMonsters) {
  const selected = fieldMonsters
    .map((card, index) => GOD_TRIBUTE_IDS.has(card?.id) ? { card, index } : null)
    .filter(Boolean);
  if (selected.length !== 3 || new Set(selected.map(({ card }) => card.id)).size !== 3) return [];
  return [selected.map(({ index }) => index)];
}

export function getValidTributeCombinations(fieldMonsters, summonTarget) {
  if (!Array.isArray(fieldMonsters) || !summonTarget) return [];
  if (summonTarget.id === HORAKHTY_ID) {
    return horakhtyTributes(fieldMonsters);
  }
  const required = getRequiredTributes(summonTarget);
  if (required === 0) return [];
  return getTributeCombinations(fieldMonsters, required, summonTarget);
}

export function canSatisfyTributes(fieldMonsters, summonTarget) {
  if (!Array.isArray(fieldMonsters) || !summonTarget) return false;
  if (summonTarget.id === HORAKHTY_ID) {
    return horakhtyTributes(fieldMonsters).length > 0;
  }
  const required = getRequiredTributes(summonTarget);
  if (required === 0) {
    return fieldMonsters.some((fieldCard) => !fieldCard);
  }
  return getTributeCombinations(fieldMonsters, required, summonTarget).length > 0;
}

export function getSelectedTributeValue(fieldMonsters, selectedIndexes = [], summonTarget) {
  const required = getRequiredTributes(summonTarget);
  const selectedCards = (Array.isArray(selectedIndexes) ? selectedIndexes : [])
    .map((slotIndex) => fieldMonsters?.[slotIndex])
    .filter(Boolean);
  return validateTributes(selectedCards, required, summonTarget).value;
}

export function getLegalActions(state, player = state?.turn) {
  if (
    !state
    || !state.ready
    || state.over
    || state.busy
    || !state.lp
    || !['me', 'opp'].includes(player)
    || state.turn !== player
  ) return [];

  const phase = DUEL_PHASES[state.phaseIndex];
  if (!phase) return [];
  const firstPlayer = state.firstPlayer || 'me';
  const hand = state.hand[player] || [];
  const field = state.field[player];
  const opponent = state.field[player === 'me' ? 'opp' : 'me'];
  const dragonCaptureJarActive = ['me', 'opp'].some((owner) =>
    state.field[owner].st.some((card) => card?.id === 't-dragon-capture-jar' && !card.faceDown)
  );
  const legal = [];

  if (phase === 'draw') {
    if (player === firstPlayer && state.turnCount === 1) {
      legal.push({ type: 'advancePhase' });
    } else if (state.drawnThisTurn) {
      legal.push({ type: 'advancePhase' });
    } else if (state.deck[player]?.length) {
      legal.push({ type: 'draw' });
    }
    return legal;
  }

  if (phase === 'standby') return [{ type: 'advancePhase' }];

  if (phase === 'end') {
    if (hand.length > MAX_END_PHASE_HAND_SIZE) {
      hand.forEach((card, index) => legal.push({ type: 'discard', handIndex: index, cardId: card.id }));
    } else {
      legal.push({ type: 'endTurn' });
    }
    return legal;
  }

  if (phase === 'main1' || phase === 'main2') {
    legal.push({ type: 'advancePhase' });
    const freeZones = field.mon
      .map((card, index) => card ? -1 : index)
      .filter((index) => index >= 0);

    hand.forEach((card, handIndex) => {
      if (card.type !== 'monster' || card.category === 'fusion') return;
      const isHorakhty = card.id === HORAKHTY_ID;
      if (!isHorakhty && state.normalSummonUsed[player]) return;

      const tributeSets = isHorakhty
        ? horakhtyTributes(field.mon)
        : getTributeCombinations(
          field.mon,
          getRequiredTributes(card),
          card
        );
      for (const tributeIndexes of tributeSets) {
        const remainingMonsterCount = field.mon.filter(Boolean).length - tributeIndexes.length;
        if (remainingMonsterCount >= MAX_FIELD_ZONES) continue;
        const summonZones = [...new Set([...freeZones, ...tributeIndexes])];
        if (!summonZones.length) continue;
        if (isHorakhty) {
          for (const zoneIndex of summonZones) {
            legal.push({
              type: 'specialSummon',
              handIndex,
              cardId: card.id,
              tributeIndexes: tributeIndexes.slice(),
              zoneIndex
            });
          }
          continue;
        }
        for (const zoneIndex of summonZones) {
          legal.push({
            type: 'normalSummon',
            handIndex,
            cardId: card.id,
            tributeIndexes: tributeIndexes.slice(),
            zoneIndex,
            position: 'attack'
          });
          if (!GOD_IDS.has(card.id)) {
            legal.push({
              type: 'setMonster',
              handIndex,
              cardId: card.id,
              tributeIndexes: tributeIndexes.slice(),
              zoneIndex,
              position: 'defense'
            });
          }
        }
      }
    });

    field.mon.forEach((card, index) => {
      if (
        card
        && !card.faceDown
        && (card.summonedTurn !== state.turnCount || card.allowPositionChangeOnSummonTurn)
        && card.flipSummonedTurn !== state.turnCount
        && card.positionChangedTurn !== state.turnCount
        && !card.cannotChangePosition
        && !isMonsterEquippedWithNibelung(state, card)
        && !(dragonCaptureJarActive && isDragon(card))
      ) {
        legal.push({ type: 'changePosition', monsterIndex: index });
      }
      if (card?.id === 'm-obelisk-the-tormentor') {
        const tributableIndexes = field.mon
          .map((monster, tributeIndex) => monster ? tributeIndex : -1)
          .filter((tributeIndex) => tributeIndex >= 0);
        for (let first = 0; first < tributableIndexes.length; first += 1) {
          for (let second = first + 1; second < tributableIndexes.length; second += 1) {
            legal.push({
              type: 'activateObelisk',
              sourceIndex: index,
              tributeIndexes: [tributableIndexes[first], tributableIndexes[second]]
            });
          }
        }
      }
      if (card?.id === 'm-the-winged-dragon-of-ra') {
        if (
          card.summonMethod === 'tribute'
          && card.summonedTurn === state.turnCount
          && !card.raBoostUsed
          && state.lp[player] > 100
        ) {
          legal.push({ type: 'activateRaBoost', sourceIndex: index });
        }
        if (state.lp[player] >= 1000) {
          opponent.mon.forEach((target, targetIndex) => {
            if (target && canBeTargetedByEffects(target)) {
              legal.push({ type: 'activateRaDestruction', sourceIndex: index, targetIndex });
            }
          });
        }
      }
    });
    return legal;
  }

  if (phase === 'battle') {
    if (player === firstPlayer && state.turnCount === 1) {
      legal.push({ type: 'advancePhase' });
      return legal;
    }
    const opposingMonsters = opponent.mon.filter(Boolean);
    const opponentHasSwords = opponent.st.some(
      (card) => card?.id === 's-swords-of-revealing-light' && !card.faceDown
    );
    const opponentHasGravityBind = opponent.st.some(
      (card) => card?.id === 't-gravity-bind' && !card.faceDown
    );
    field.mon.forEach((card, attackerIndex) => {
      if (
        !card
        || (player === 'opp' && opponentHasSwords)
        || card.faceDown
        || card.position === 'defense'
        || card.cannotAttack
        || isMonsterEquippedWithNibelung(state, card)
        || (opponentHasGravityBind && Number(card.level ?? card.lv) >= 4)
        || card.cannotAttackTurn === state.turnCount
        || (state.attacked[player] || []).includes(attackerIndex)
      ) return;
      if (opposingMonsters.length) {
        const attackableTargets = opponent.mon
          .map((target, targetIndex) => (
            target && !isMonsterEquippedWithNibelung(state, target)
              ? targetIndex
              : -1
          ))
          .filter((targetIndex) => targetIndex >= 0);
        if (attackableTargets.length) {
          attackableTargets.forEach((targetIndex) => {
            legal.push({ type: 'attack', attackerIndex, targetIndex });
          });
        } else if (canDirectAttackThroughNibelung(state, player)) {
          legal.push({ type: 'attack', attackerIndex, targetIndex: null, direct: true });
        }
      } else {
        legal.push({ type: 'attack', attackerIndex, targetIndex: null, direct: true });
      }
    });
    legal.push({ type: 'advancePhase' });
  }
  return legal;
}

export function canSummonLavaGolemFromHand(game, card) {
  if (
    !card
    || card.id !== 'm-lava-golem'
    || !game
    || game.turn !== 'me'
    || ![2, 4].includes(game.phaseIndex)
    || game.busy
    || game.over
    || game.pendingBattle?.awaitingResolution
    || game.pendingDecision
    || game.pendingEffect
    || game.chain?.status !== 'closed'
  ) {
    return false;
  }
  const inHand = (game.hand?.me || []).some(
    (handCard) => handCard?.instance_id === card.instance_id
  );
  if (!inHand) return false;
  return (game.field?.opp?.mon || []).filter(Boolean).length >= 2;
}
