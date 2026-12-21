import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAiTurnStages,
  createPvpPollStages,
  applyOppHandDrawMotions,
  getMagicCylinderRedirect,
  getAiActivatedSpellTrap,
  getAiDiscardedCards,
  getAiDestroyedFieldCards,
  getElmaReturningCards,
  stageElmaInGraveyard,
  getMillCountsBetweenStages,
  getMillEventsBetweenStages,
  holdMilledCardsForStaging,
  applySingleMilledCard,
  hasNewlySummonedMonster,
  getTemporaryControlTransfers,
  getLightningStormDestroyedZones,
  getBattleDefenderState,
  getLacoodaBattleNegation,
  shouldPlayTransientNegateAttackChain,
  isMonsterAttackLockedBySpellTrap,
  mapDuelMatch,
  mergeDuelPlayerProfile,
  postDuelAction,
  filterVisibleChainOptions,
  getPvpPollRetryDelayMs,
  didResolveCardDestruction,
  didResolveMorphingJar,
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
import { EQUIP_SPELL_CARD_IDS } from './duelTargetDrag.js';

function matchFixture(overrides = {}) {
  return {
    match_id: 'match-1',
    turn: 2,
    turn_player: 'player',
    first_player: 'player',
    phase: 'main1',
    players: {
      player: {
        lp: 8000,
        hand_count: 1,
        hand: [{
          instance_id: 'hand-1',
          card_id: 'm-test',
          category: 'monster',
          name: 'Test Monster',
          atk: 1500,
          def: 1000
        }],
        deck_count: 35,
        graveyard: [],
        banished: [],
        monster_zone: [{
          instance_id: 'field-1',
          card_id: 'm-field',
          category: 'monster',
          name: 'Field Monster',
          atk: 2000,
          current_atk: 2500,
          def: 1200,
          face_down: false
        }],
        spell_trap_zone: [null, null, null, null, null]
      },
      ai: {
        lp: 7000,
        hand_count: 4,
        hand: [],
        deck_count: 30,
        graveyard: [],
        banished: [],
        monster_zone: [{
          instance_id: 'hidden-1',
          face_down: true,
          position: 'defense'
        }, null, null, null, null],
        spell_trap_zone: [null, null, null, null, null]
      }
    },
    chain: { status: 'closed', links: [] },
    attacked: { player: [], ai: [] },
    normal_summon_used: { player: false, ai: true },
    drawn_this_turn: true,
    pending_decision: null,
    over: false,
    winner: null,
    ...overrides
  };
}

test('maps authoritative state into the existing duel board view model', () => {
  const fixture = matchFixture();
  fixture.players.player.player_name = 'Tên tài khoản thật';
  fixture.players.player.selected_character_id = 'kaiba-seto';
  fixture.players.ai.player_name = 'Đối thủ AI';
  const game = mapDuelMatch(fixture);

  assert.equal(game.authoritative, true);
  assert.equal(game.profile.me.name, 'Tên tài khoản thật');
  assert.equal(game.profile.me.selectedCharacterId, 'kaiba-seto');
  assert.equal(game.profile.opp.name, 'Đối thủ AI');
  assert.equal(game.phaseIndex, 2);
  assert.equal(game.turn, 'me');
  assert.equal(game.hand.me[0].instance_id, 'hand-1');
  assert.equal(game.field.me.mon[0].atk, 2500);
  assert.equal(game.field.opp.mon[0].id, undefined);
  assert.equal(game.hand.opp.length, 4);
  assert.equal(game.deck.me.length, 35);
  assert.equal(game.normalSummonUsed.opp, true);
});

test('shows cards in the player hand face-up even when stale face-down state is present', () => {
  const fixture = matchFixture();
  fixture.players.player.hand[0].face_down = true;

  const game = mapDuelMatch(fixture);

  assert.equal(game.hand.me[0].id, 'm-test');
  assert.equal(game.hand.me[0].faceDown, false);
  assert.equal(game.field.opp.mon[0].faceDown, true);
});

test('animates every newly placed monster regardless of its summon method', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone = Array(5).fill(null);
  const previousGame = mapDuelMatch(previousMatch);
  const nextMatch = JSON.parse(JSON.stringify(previousMatch));
  nextMatch.players.player.monster_zone = [
    { instance_id: 'normal-summon', card_id: 'm-normal', category: 'monster', summon_method: 'normal' },
    { instance_id: 'tribute-summon', card_id: 'm-tribute', category: 'monster', summon_method: 'tribute' },
    { instance_id: 'special-summon', card_id: 'm-special', category: 'monster', summon_method: 'special' },
    null,
    null
  ];

  const game = mapDuelMatch(nextMatch, previousGame);

  assert.ok(game.field.me.mon.slice(0, 3).every((card) =>
    card._motion.endsWith('-summon')
  ));
});

test('fills a missing duel profile from the authenticated session user', () => {
  const match = matchFixture();
  match.players.player.player_name = 'Tên cũ trong snapshot';
  match.players.player.selected_character_id = 'kaiba-seto';
  const mergedMatch = mergeDuelPlayerProfile(match, {
    username: 'account-login',
    player_name: 'Người Khổng Lồ',
    selected_character_id: 'muto-yugi'
  });
  const game = mapDuelMatch(mergedMatch);

  assert.equal(game.profile.me.name, 'Người Khổng Lồ');
  assert.equal(game.profile.me.selectedCharacterId, 'muto-yugi');
});

test('preserves profile identity when later duel snapshots omit profile fields', () => {
  const previousGame = mapDuelMatch(mergeDuelPlayerProfile(
    matchFixture(),
    {
      username: 'account-login',
      player_name: 'Người Khổng Lồ',
      selected_character_id: 'muto-yugi'
    }
  ));

  const nextGame = mapDuelMatch(matchFixture(), previousGame);

  assert.equal(nextGame.profile.me.name, 'Người Khổng Lồ');
  assert.equal(nextGame.profile.me.selectedCharacterId, 'muto-yugi');
});

test('redirects a resolved Magic Cylinder attack toward the attacker controller', () => {
  const previousGame = mapDuelMatch(matchFixture({
    pending_battle: {
      attacker_player: 'ai',
      attacker_instance_id: 'hidden-1',
      defender_instance_id: 'field-1'
    }
  }));
  previousGame.field.opp.mon[0] = {
    ...previousGame.field.opp.mon[0],
    faceDown: false,
    atk: 2400
  };
  previousGame.field.me.st[0] = {
    id: 't-magic-cylinder',
    instance_id: 'magic-cylinder-1'
  };

  const updatedGame = {
    ...previousGame,
    lp: { ...previousGame.lp, opp: 4600 },
    grave: {
      ...previousGame.grave,
      me: [previousGame.field.me.st[0]]
    }
  };

  assert.deepEqual(
    getMagicCylinderRedirect(previousGame, updatedGame, {
      type: 'activate_effect',
      source_instance_id: 'magic-cylinder-1'
    }),
    { attackerSide: 'opp', attackerInstanceId: 'hidden-1' }
  );
});

test('redirects Magic Cylinder when Kuriboh shield absorbs the reflected damage', () => {
  const previousGame = mapDuelMatch(matchFixture({
    kuriboh_life_shield: { player: 1, ai: 0 },
    pending_battle: {
      attacker_player: 'player',
      attacker_instance_id: 'me-mon-1',
      defender_instance_id: null
    }
  }));
  previousGame.field.me.mon[0] = {
    instance_id: 'me-mon-1',
    id: 'm-blue-eyes-white-dragon',
    faceDown: false,
    atk: 3000
  };
  previousGame.field.opp.st[0] = {
    instance_id: 'opp-mc-1',
    faceDown: true
  };

  const updatedGame = {
    ...previousGame,
    kuribohLifeShield: { me: 0, opp: 0 },
    lastLifeShieldBreakEvents: [{ seq: 1, side: 'me', remainingCount: 0 }],
    field: {
      ...previousGame.field,
      opp: { ...previousGame.field.opp, st: [null, null, null, null, null] }
    },
    grave: {
      ...previousGame.grave,
      opp: [{ instance_id: 'opp-mc-1', id: 't-magic-cylinder', faceDown: false }]
    }
  };

  assert.deepEqual(
    getMagicCylinderRedirect(previousGame, updatedGame, {
      type: 'pass_chain'
    }),
    { attackerSide: 'me', attackerInstanceId: 'me-mon-1' }
  );
});

test('does not redirect a Magic Cylinder attack if its damage was negated', () => {
  const previousGame = mapDuelMatch(matchFixture({
    pending_battle: {
      attacker_player: 'ai',
      attacker_instance_id: 'hidden-1',
      defender_instance_id: 'field-1'
    }
  }));
  previousGame.field.opp.mon[0] = {
    ...previousGame.field.opp.mon[0],
    faceDown: false,
    atk: 2400
  };
  previousGame.field.me.st[0] = {
    id: 't-magic-cylinder',
    instance_id: 'magic-cylinder-1'
  };

  const updatedGame = {
    ...previousGame,
    grave: {
      ...previousGame.grave,
      me: [previousGame.field.me.st[0]]
    }
  };

  assert.equal(
    getMagicCylinderRedirect(previousGame, updatedGame, {
      type: 'activate_effect',
      source_instance_id: 'magic-cylinder-1'
    }),
    null
  );
});

test('redirects fatal Magic Cylinder damage even when attacker remaining LP is lower than ATK', () => {
  const previousGame = mapDuelMatch(matchFixture({
    pending_battle: {
      attacker_player: 'player',
      attacker_instance_id: 'me-mon-1',
      defender_instance_id: 'hidden-1'
    }
  }));
  previousGame.lp.me = 1200;
  previousGame.field.me.mon[0] = {
    instance_id: 'me-mon-1',
    id: 'm-blue-eyes-white-dragon',
    faceDown: false,
    atk: 3000
  };
  previousGame.field.opp.st[0] = {
    instance_id: 'opp-mc-1',
    faceDown: true
  };

  const updatedGame = {
    ...previousGame,
    lp: { ...previousGame.lp, me: 0 },
    field: {
      ...previousGame.field,
      opp: { ...previousGame.field.opp, st: [null, null, null, null, null] }
    },
    grave: {
      ...previousGame.grave,
      opp: [{ instance_id: 'opp-mc-1', id: 't-magic-cylinder', faceDown: false }]
    }
  };

  assert.deepEqual(
    getMagicCylinderRedirect(previousGame, updatedGame, {
      type: 'activate_effect',
      source_instance_id: 'player-chained-other-card'
    }),
    { attackerSide: 'me', attackerInstanceId: 'me-mon-1' }
  );
});

test('redirects Magic Cylinder when Skull Dice reduces attacker ATK in the same chain', () => {
  const previousGame = mapDuelMatch(matchFixture({
    pending_battle: {
      attacker_player: 'ai',
      attacker_instance_id: 'hidden-1',
      defender_instance_id: 'field-1'
    }
  }));
  previousGame.field.opp.mon[0] = {
    ...previousGame.field.opp.mon[0],
    faceDown: false,
    atk: 2400
  };
  previousGame.field.me.st[0] = {
    id: 't-magic-cylinder',
    instance_id: 'magic-cylinder-1'
  };

  const updatedGame = {
    ...previousGame,
    lp: { ...previousGame.lp, opp: previousGame.lp.opp - 1200 },
    field: {
      ...previousGame.field,
      opp: {
        ...previousGame.field.opp,
        mon: [{ ...previousGame.field.opp.mon[0], atk: 1200 }]
      },
      me: { ...previousGame.field.me, st: [null, null, null, null, null] }
    },
    grave: {
      ...previousGame.grave,
      me: [previousGame.field.me.st[0]]
    }
  };

  assert.deepEqual(
    getMagicCylinderRedirect(previousGame, updatedGame, {
      type: 'activate_effect',
      source_instance_id: 'magic-cylinder-1'
    }),
    { attackerSide: 'opp', attackerInstanceId: 'hidden-1' }
  );
});

test('redirects Magic Cylinder when Kuriboh shield absorbs the reflected damage', () => {
  const previousGame = mapDuelMatch(matchFixture({
    kuriboh_life_shield: { player: 1, ai: 0 },
    pending_battle: {
      attacker_player: 'player',
      attacker_instance_id: 'me-mon-1',
      defender_instance_id: null
    }
  }));
  previousGame.field.me.mon[0] = {
    instance_id: 'me-mon-1',
    id: 'm-blue-eyes-white-dragon',
    faceDown: false,
    atk: 3000
  };
  previousGame.field.opp.st[0] = {
    instance_id: 'opp-mc-1',
    faceDown: true
  };

  const updatedGame = {
    ...previousGame,
    kuribohLifeShield: { me: 0, opp: 0 },
    lastLifeShieldBreakEvents: [{ seq: 1, side: 'me', remainingCount: 0 }],
    field: {
      ...previousGame.field,
      opp: { ...previousGame.field.opp, st: [null, null, null, null, null] }
    },
    grave: {
      ...previousGame.grave,
      opp: [{ instance_id: 'opp-mc-1', id: 't-magic-cylinder', faceDown: false }]
    }
  };

  assert.deepEqual(
    getMagicCylinderRedirect(previousGame, updatedGame, {
      type: 'pass_chain'
    }),
    { attackerSide: 'me', attackerInstanceId: 'me-mon-1' }
  );
});

test('stages an activated Spell from hand while it is face-up in the Spell/Trap Zone', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [{
    instance_id: 'spell-activation',
    card_id: 's-test-spell',
    category: 'spell',
    name: 'Test Spell'
  }];
  const previousGame = mapDuelMatch(previousMatch);
  const activationMatch = matchFixture();
  activationMatch.players.player.hand = [];
  activationMatch.players.player.hand_count = 0;
  activationMatch.players.player.spell_trap_zone[2] = {
    instance_id: 'spell-activation',
    card_id: 's-test-spell',
    category: 'spell',
    name: 'Test Spell',
    face_down: false
  };
  activationMatch.chain = { status: 'open', links: [{}] };

  const stagedGame = stageSpellTrapActivation(previousGame, activationMatch, {
    type: 'activate_effect',
    source_instance_id: 'spell-activation'
  });

  assert.equal(stagedGame.busy, true);
  assert.equal(stagedGame.field.me.st[2].instance_id, 'spell-activation');
  assert.equal(stagedGame.field.me.st[2].faceDown, false);
  assert.equal(stagedGame.hand.me.some((card) => card.instance_id === 'spell-activation'), false);
});

test('holds a new summon and destroyed monsters during Spell activation staging', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [{
    instance_id: 'spell-activation',
    card_id: 's-test-spell',
    category: 'spell',
    name: 'Test Spell'
  }];
  const previousGame = mapDuelMatch(previousMatch);
  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.hand = [];
  resolvedMatch.players.player.hand_count = 0;
  resolvedMatch.players.player.monster_zone[0] = {
    instance_id: 'summoned-monster',
    card_id: 'm-test',
    category: 'monster',
    name: 'Summoned Monster'
  };
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'field-1',
    card_id: 'm-field',
    category: 'monster',
    name: 'Field Monster',
    atk: 2000,
    def: 1200
  }];

  const stagedGame = stageSpellTrapActivation(previousGame, resolvedMatch, {
    type: 'activate_effect',
    source_instance_id: 'spell-activation'
  });

  assert.equal(stagedGame.field.me.mon[0].instance_id, 'field-1');
  assert.equal(stagedGame.field.me.st[0].instance_id, 'spell-activation');
  assert.equal(
    stagedGame.grave.me.some((card) => card?.instance_id === 'field-1'),
    false
  );
  assert.equal(
    stagedGame.field.me.mon.some((card) => card?.instance_id === 'summoned-monster'),
    false
  );
});

test('stages Elma in the Spell/Trap Zone before applying its ATK increase', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [{
    instance_id: 'elma-player',
    card_id: 's-butterfly-dagger-elma',
    category: 'spell',
    name: 'Kiếm Bướm Elma'
  }];
  previousMatch.players.player.hand_count = 1;
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.hand = [];
  resolvedMatch.players.player.hand_count = 0;
  resolvedMatch.players.player.monster_zone[0].current_atk = 2800;
  resolvedMatch.players.player.spell_trap_zone[2] = {
    instance_id: 'elma-player',
    card_id: 's-butterfly-dagger-elma',
    category: 'spell',
    name: 'Kiếm Bướm Elma',
    face_down: false,
    target_instance_id: 'field-1'
  };
  const stagedGame = stageSpellTrapActivation(previousGame, resolvedMatch, {
    type: 'activate_effect',
    source_instance_id: 'elma-player',
    target_instance_ids: ['field-1']
  });

  assert.equal(stagedGame.field.me.st[2].id, 's-butterfly-dagger-elma');
  assert.equal(stagedGame.field.me.st[2].target_instance_id, 'field-1');
  assert.equal(stagedGame.field.me.mon[0].atk, 2500);
  assert.match(stagedGame.field.me.st[2]._motion, /-summon$/);
  assert.equal(mapDuelMatch(resolvedMatch, previousGame).field.me.mon[0].atk, 2800);
});

test('stages the same Elma-to-ATK sequence for an AI activation', () => {
  const previousMatch = matchFixture();
  previousMatch.players.ai.monster_zone[0] = {
    instance_id: 'ai-monster',
    card_id: 'm-ai',
    category: 'monster',
    name: 'AI Monster',
    atk: 1800,
    current_atk: 1800,
    def: 1200,
    face_down: false
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.monster_zone[0].current_atk = 2800;
  resolvedMatch.players.ai.monster_zone[0] = {
    ...previousMatch.players.ai.monster_zone[0]
  };
  resolvedMatch.players.ai.spell_trap_zone[1] = {
    instance_id: 'elma-ai',
    card_id: 's-butterfly-dagger-elma',
    category: 'spell',
    name: 'Kiếm Bướm Elma',
    face_down: false,
    target_instance_id: 'field-1'
  };
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);
  const stagedGame = stageEquipSpellResolution(
    previousGame,
    resolvedGame,
    'opp'
  );

  assert.equal(stagedGame.field.opp.st[1].id, 's-butterfly-dagger-elma');
  assert.equal(stagedGame.field.me.mon[0].atk, 2500);
  assert.equal(resolvedGame.field.me.mon[0].atk, 2800);
});

test('holds Elma on the field and out of hand until its destroyed monster finishes animating', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [];
  previousMatch.players.player.hand_count = 0;
  previousMatch.players.player.spell_trap_zone[0] = {
    instance_id: 'elma-1',
    card_id: 's-butterfly-dagger-elma',
    category: 'spell',
    name: 'Kiếm Cánh Bướm - Elma',
    face_down: false,
    target_instance_id: 'field-1'
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.monster_zone[0] = null;
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'field-1',
    card_id: 'm-field',
    category: 'monster',
    name: 'Field Monster',
    atk: 2500,
    def: 2100
  }];
  resolvedMatch.players.player.hand = [{
    instance_id: 'elma-1',
    card_id: 's-butterfly-dagger-elma',
    category: 'spell',
    name: 'Kiếm Cánh Bướm - Elma'
  }];
  resolvedMatch.players.player.hand_count = 1;
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);

  const stagedGame = stageFieldDestructionResolution(previousGame, resolvedGame);
  assert.equal(stagedGame.field.me.mon[0].instance_id, 'field-1');
  assert.equal(stagedGame.field.me.st[0].instance_id, 'elma-1');
  assert.equal(stagedGame.hand.me.some((card) => card.instance_id === 'elma-1'), false);
  assert.equal(resolvedGame.hand.me.some((card) => card.instance_id === 'elma-1'), true);

  const aiDestroyedOrder = getAiDestroyedFieldCards(previousGame, resolvedGame);
  assert.deepEqual(
    aiDestroyedOrder.map((entry) => entry.instanceId),
    ['field-1', 'elma-1']
  );

  const inGraveGame = stageElmaInGraveyard(
    resolvedGame,
    getElmaReturningCards(previousGame, resolvedGame)
  );
  assert.equal(inGraveGame.grave.me.some((card) => card.instance_id === 'elma-1'), true);
  assert.equal(inGraveGame.hand.me.some((card) => card.instance_id === 'elma-1'), false);

  const crossSidePrevMatch = matchFixture();
  crossSidePrevMatch.players.player.hand = [];
  crossSidePrevMatch.players.player.hand_count = 0;
  crossSidePrevMatch.players.ai.spell_trap_zone[0] = {
    instance_id: 'elma-opp-1',
    card_id: 's-butterfly-dagger-elma',
    category: 'spell',
    name: 'Kiếm Bướm Elma',
    face_down: false,
    target_instance_id: 'field-1'
  };
  const crossSidePrevGame = mapDuelMatch(crossSidePrevMatch);
  const crossSideResolvedMatch = JSON.parse(JSON.stringify(crossSidePrevMatch));
  crossSideResolvedMatch.players.player.monster_zone[0] = null;
  crossSideResolvedMatch.players.player.graveyard = [{
    instance_id: 'field-1',
    card_id: 'm-field',
    category: 'monster',
    name: 'Field Monster',
    atk: 2500,
    def: 2100
  }];
  crossSideResolvedMatch.players.ai.spell_trap_zone[0] = null;
  crossSideResolvedMatch.players.ai.hand = [
    ...(crossSidePrevMatch.players.ai.hand || []),
    {
      instance_id: 'elma-opp-1',
      card_id: 's-butterfly-dagger-elma',
      category: 'spell',
      name: 'Kiếm Bướm Elma'
    }
  ];
  crossSideResolvedMatch.players.ai.hand_count =
    (crossSidePrevMatch.players.ai.hand_count || 0) + 1;
  const crossSideResolvedGame = mapDuelMatch(crossSideResolvedMatch, crossSidePrevGame);
  assert.deepEqual(
    getAiDestroyedFieldCards(crossSidePrevGame, crossSideResolvedGame).map(
      (entry) => entry.instanceId
    ),
    ['field-1', 'elma-opp-1']
  );
});

test('stages all Equip Spells before applying their target modifiers', () => {
  for (const [index, cardId] of [...EQUIP_SPELL_CARD_IDS].entries()) {
    const targetCardId = cardId === 's-magic-formula'
      ? 'm-dark-magician'
      : 'm-field';
    const previousMatch = matchFixture();
    previousMatch.players.player.monster_zone[0].card_id = targetCardId;
    const previousGame = mapDuelMatch(previousMatch);
    const resolvedMatch = matchFixture();
    resolvedMatch.players.player.monster_zone[0].card_id = targetCardId;
    resolvedMatch.players.player.monster_zone[0].current_atk = 2800;
    resolvedMatch.players.player.monster_zone[0].current_def = 1600;
    resolvedMatch.players.ai.spell_trap_zone[index] = {
      instance_id: `equip-${index}`,
      card_id: cardId,
      category: 'spell',
      name: cardId,
      face_down: false,
      target_instance_id: 'field-1'
    };
    const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);
    const stagedGame = stageEquipSpellResolution(
      previousGame,
      resolvedGame,
      'opp'
    );

    assert.equal(stagedGame.field.opp.st[index].id, cardId);
    assert.equal(stagedGame.field.me.mon[0].atk, 2500);
    assert.equal(stagedGame.field.me.mon[0].def, 1200);
    assert.equal(resolvedGame.field.me.mon[0].atk, 2800);
    assert.equal(resolvedGame.field.me.mon[0].def, 1600);
  }
});

test('keeps a resolved hand Spell staged on the field until destruction animation finishes', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [{
    instance_id: 'tribute-equalizer',
    card_id: 's-counterbalance-card',
    category: 'spell',
    name: 'Ma Thuật Hiến Tế Công Bằng'
  }];
  const previousGame = mapDuelMatch(previousMatch);
  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.hand = [];
  resolvedMatch.players.player.hand_count = 0;
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'tribute-equalizer',
    card_id: 's-counterbalance-card',
    category: 'spell',
    name: 'Ma Thuật Hiến Tế Công Bằng'
  }];

  const stagedGame = stageSpellTrapActivation(previousGame, resolvedMatch, {
    type: 'activate_effect',
    source_instance_id: 'tribute-equalizer'
  });

  assert.equal(stagedGame.busy, true);
  assert.equal(stagedGame.field.me.st[0].instance_id, 'tribute-equalizer');
  assert.equal(stagedGame.field.me.st[0].faceDown, false);
  assert.equal(stagedGame.hand.me.length, 0);
  assert.equal(
    stagedGame.grave.me.some((card) => card?.instance_id === 'tribute-equalizer'),
    false
  );
});

test('stages a flipped Trap and ignores activations whose card is no longer on the field', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.spell_trap_zone[1] = {
    instance_id: 'trap-activation',
    card_id: 't-test-trap',
    category: 'trap',
    name: 'Test Trap',
    face_down: true
  };
  const previousGame = mapDuelMatch(previousMatch);
  const activationMatch = matchFixture();
  activationMatch.players.player.spell_trap_zone[1] = {
    instance_id: 'trap-activation',
    card_id: 't-test-trap',
    category: 'trap',
    name: 'Test Trap',
    face_down: false
  };
  activationMatch.chain = { status: 'open', links: [{}] };

  const stagedGame = stageSpellTrapActivation(previousGame, activationMatch, {
    type: 'activate_effect',
    source_instance_id: 'trap-activation'
  });
  const resolvedMatch = matchFixture();

  assert.equal(stagedGame.field.me.st[1].faceDown, false);
  assert.equal(
    stageSpellTrapActivation(previousGame, resolvedMatch, {
      type: 'activate_effect',
      source_instance_id: 'trap-activation'
    }),
    null
  );
});

test('stages control spells on the field, then tracks monsters moving and returning', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [{
    instance_id: 'brain-control-1',
    card_id: 's-brain-control',
    category: 'spell',
    name: 'Tẩy Não'
  }];
  previousMatch.players.player.hand_count = 1;
  previousMatch.players.ai.monster_zone[0] = {
    instance_id: 'borrowed-monster',
    card_id: 'enemy-monster',
    category: 'monster',
    name: 'Quái thú đối thủ',
    face_down: false
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.hand = [];
  resolvedMatch.players.player.hand_count = 0;
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'brain-control-1',
    card_id: 's-brain-control',
    category: 'spell',
    name: 'Tẩy Não'
  }];
  resolvedMatch.players.player.monster_zone[1] = {
    instance_id: 'borrowed-monster',
    card_id: 'enemy-monster',
    category: 'monster',
    name: 'Quái thú đối thủ',
    face_down: false,
    temporary_control: { return_to: 'ai', zone_index: 0, turn: 2 }
  };
  resolvedMatch.players.ai.monster_zone[0] = null;
  const finalGame = mapDuelMatch(resolvedMatch, previousGame);
  assert.equal(finalGame.field.me.mon[1]._motion, undefined);
  assert.equal(hasNewlySummonedMonster(previousGame, finalGame), false);

  const activationStage = stageSpellTrapActivation(
    previousGame,
    resolvedMatch,
    { type: 'activate_effect', source_instance_id: 'brain-control-1' }
  );
  assert.equal(activationStage.field.me.st[0].id, 's-brain-control');
  assert.ok(activationStage.field.me.st[0]._motion?.endsWith('-summon'));
  assert.equal(activationStage.grave.me.some(
    (card) => card.instance_id === 'brain-control-1'
  ), false);
  assert.equal(activationStage.field.opp.mon[0].instance_id, 'borrowed-monster');
  assert.equal(activationStage.field.me.mon[1], null);

  const changeOfHeartPreviousMatch = matchFixture();
  changeOfHeartPreviousMatch.players.player.hand = [{
    instance_id: 'change-of-heart-1',
    card_id: 's-change-of-heart',
    category: 'spell',
    name: 'Trái Tim Hoán Đổi'
  }];
  changeOfHeartPreviousMatch.players.ai.monster_zone[0] = {
    instance_id: 'heart-target',
    card_id: 'enemy-monster',
    category: 'monster',
    name: 'Quái thú đối thủ',
    face_down: false
  };
  const changeOfHeartPrevious = mapDuelMatch(changeOfHeartPreviousMatch);
  const changeOfHeartResolved = matchFixture();
  changeOfHeartResolved.players.player.hand = [];
  changeOfHeartResolved.players.player.graveyard = [{
    instance_id: 'change-of-heart-1',
    card_id: 's-change-of-heart',
    category: 'spell',
    name: 'Trái Tim Hoán Đổi'
  }];
  changeOfHeartResolved.players.player.monster_zone[1] = {
    instance_id: 'heart-target',
    card_id: 'enemy-monster',
    category: 'monster',
    name: 'Quái thú đối thủ',
    face_down: false,
    temporary_control: { return_to: 'ai', zone_index: 0, turn: 2 }
  };
  changeOfHeartResolved.players.ai.monster_zone[0] = null;
  const changeOfHeartFinal = mapDuelMatch(
    changeOfHeartResolved,
    changeOfHeartPrevious
  );
  assert.equal(changeOfHeartFinal.field.me.mon[1]._motion, undefined);
  assert.equal(
    hasNewlySummonedMonster(changeOfHeartPrevious, changeOfHeartFinal),
    false
  );
  const changeOfHeartStage = stageSpellTrapActivation(
    changeOfHeartPrevious,
    changeOfHeartResolved,
    { type: 'activate_effect', source_instance_id: 'change-of-heart-1' }
  );
  assert.equal(changeOfHeartStage.field.me.st[0].id, 's-change-of-heart');
  assert.equal(changeOfHeartStage.field.opp.mon[0].instance_id, 'heart-target');

  const transfers = getTemporaryControlTransfers(activationStage, finalGame);
  assert.deepEqual(transfers, [{
    instanceId: 'borrowed-monster',
    fromSide: 'opp',
    fromIndex: 0,
    toSide: 'me',
    toIndex: 1
  }]);

  const transferStage = stageTemporaryControlTransfers(
    activationStage,
    finalGame
  );
  assert.equal(transferStage.stageGame.field.me.mon[1].instance_id, 'borrowed-monster');
  assert.equal(transferStage.stageGame.field.me.st[0].id, 's-brain-control');
  assert.equal(transferStage.stageGame.grave.me.some(
    (card) => card.instance_id === 'brain-control-1'
  ), false);
  assert.equal(transferStage.finalGame.grave.me[0].id, 's-brain-control');

  const returnedMatch = matchFixture();
  returnedMatch.players.player.monster_zone = [null, null, null, null, null];
  returnedMatch.players.ai.monster_zone[0] = {
    instance_id: 'borrowed-monster',
    card_id: 'enemy-monster',
    category: 'monster',
    name: 'Quái thú đối thủ',
    face_down: false
  };
  const returnedGame = mapDuelMatch(returnedMatch, finalGame);
  const returnTransfers = getTemporaryControlTransfers(finalGame, returnedGame);
  assert.deepEqual(returnTransfers, [{
    instanceId: 'borrowed-monster',
    fromSide: 'me',
    fromIndex: 1,
    toSide: 'opp',
    toIndex: 0
  }]);
  const returnStage = stageTemporaryControlTransfers(finalGame, returnedGame);
  assert.equal(returnStage.stageGame.field.opp.mon[0].instance_id, 'borrowed-monster');
  assert.equal(returnStage.finalGame.field.opp.mon[0]._motion, undefined);
});

test('finds only cards destroyed by the selected Lightning Storm mode', () => {
  for (const [mode, kind] of [
    ['destroy_attack_monsters', 'mon'],
    ['destroy_spell_traps', 'st']
  ]) {
    const backendZone = kind === 'mon' ? 'monster_zone' : 'spell_trap_zone';
    const previousMatch = matchFixture();
    previousMatch.players.player.hand = [{
      instance_id: 'storm-1',
      card_id: 's-lightning-storm',
      category: 'spell',
      name: 'Tia Sét Hủy Diệt'
    }];
    previousMatch.players.ai[backendZone][0] = {
      instance_id: `destroyed-${kind}`,
      card_id: kind === 'mon' ? 'm-target' : 't-target',
      category: kind === 'mon' ? 'monster' : 'trap',
      name: 'Destroyed Target',
      position: 'attack',
      face_down: kind === 'st'
    };
    previousMatch.players.ai[backendZone][1] = {
      instance_id: `survivor-${kind}`,
      card_id: kind === 'mon' ? 'm-survivor' : 's-survivor',
      category: kind === 'mon' ? 'monster' : 'spell',
      name: 'Surviving Target',
      position: 'defense',
      face_down: kind === 'st'
    };
    const previousGame = mapDuelMatch(previousMatch);
    const resolvedMatch = matchFixture();
    resolvedMatch.players.player.hand = [];
    resolvedMatch.players.ai[backendZone][0] = null;
    resolvedMatch.players.ai[backendZone][1] = {
      ...previousMatch.players.ai[backendZone][1]
    };
    resolvedMatch.players.ai.graveyard = [{
      instance_id: `destroyed-${kind}`,
      card_id: kind === 'mon' ? 'm-target' : 't-target',
      category: kind === 'mon' ? 'monster' : 'trap',
      name: 'Destroyed Target'
    }];
    const updatedGame = mapDuelMatch(resolvedMatch, previousGame);

    assert.deepEqual(
      getLightningStormDestroyedZones(previousGame, updatedGame, {
        type: 'activate_effect',
        source_instance_id: 'storm-1',
        payload: { mode }
      }),
      [{ side: 'opp', kind, index: 0 }]
    );
  }
});

test('marks only the opposing side as attack-locked by active Swords of Revealing Light', () => {
  const fixture = matchFixture();
  fixture.players.ai.monster_zone[0].face_down = false;
  fixture.players.player.spell_trap_zone[0] = {
    instance_id: 'swords-player',
    card_id: 's-swords-of-revealing-light',
    category: 'spell',
    face_down: false
  };
  let game = mapDuelMatch(fixture);

  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'opp', game.field.opp.mon[0]),
    true
  );
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[0]),
    false
  );

  fixture.players.player.spell_trap_zone[0].face_down = true;
  game = mapDuelMatch(fixture);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'opp', game.field.opp.mon[0]),
    false
  );

  fixture.players.ai.spell_trap_zone[0] = {
    instance_id: 'swords-ai',
    card_id: 's-swords-of-revealing-light',
    category: 'spell',
    face_down: false
  };
  game = mapDuelMatch(fixture);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[0]),
    true
  );
});

test('marks only the targeted monster as locked by attack-preventing Spell/Traps', () => {
  for (const cardId of [
    't-spellbinding-circle',
    't-shadow-spell',
    't-nightmare-wheel',
    's-mask-of-the-accursed'
  ]) {
    const fixture = matchFixture();
    fixture.players.player.monster_zone[1] = {
      instance_id: 'field-2',
      card_id: 'm-second',
      category: 'monster',
      name: 'Second Monster',
      atk: 1500,
      def: 1000,
      face_down: false
    };
    fixture.players.ai.spell_trap_zone[0] = {
      instance_id: `lock-${cardId}`,
      card_id: cardId,
      category: cardId.startsWith('t-') ? 'trap' : 'spell',
      face_down: false,
      target_instance_id: 'field-1'
    };
    const game = mapDuelMatch(fixture);

    assert.equal(
      isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[0]),
      true,
      cardId
    );
    assert.equal(
      isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[1]),
      false,
      cardId
    );
  }
});

test('marks only level 4 or higher opposing monsters as locked by Gravity Bind', () => {
  const fixture = matchFixture();
  fixture.players.player.monster_zone[0].level = 4;
  fixture.players.ai.spell_trap_zone[0] = {
    instance_id: 'gravity-bind',
    card_id: 't-gravity-bind',
    category: 'trap',
    face_down: false
  };
  let game = mapDuelMatch(fixture);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[0]),
    true
  );

  fixture.players.player.monster_zone[0].level = 3;
  game = mapDuelMatch(fixture);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[0]),
    false
  );

  fixture.players.player.monster_zone[0].level = 4;
  fixture.players.player.monster_zone[1] = {
    instance_id: 'jinzo-player',
    card_id: 'm-jinzo',
    category: 'monster',
    name: 'Jinzo',
    atk: 2400,
    def: 1500,
    face_down: false
  };
  game = mapDuelMatch(fixture);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'me', game.field.me.mon[0]),
    false
  );

  // Một Trọng Lực Ràng Buộc (Gravity Bind) chưa giải quyết trong Chuỗi mở (ví dụ bị phản công bởi Kẹt Bẫy / Bảy Công Cụ)
  // hoặc Trọng Lực Ràng Buộc bị vô hiệu hóa xem trước khi bị phá hủy không được kích hoạt chuỗi khóa tấn công.
  const openChainFixture = matchFixture();
  openChainFixture.players.player.monster_zone[0].level = 4;
  openChainFixture.players.ai.spell_trap_zone[0] = {
    instance_id: 'gravity-bind',
    card_id: 't-gravity-bind',
    category: 'trap',
    face_down: false
  };
  openChainFixture.chain = {
    status: 'open',
    links: [
      { source_instance_id: 'gravity-bind', card_id: 't-gravity-bind', player: 'ai' },
      { source_instance_id: 'trap-jammer', card_id: 't-trap-jammer', player: 'player' }
    ]
  };
  const openChainGame = mapDuelMatch(openChainFixture);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(openChainGame, 'me', openChainGame.field.me.mon[0]),
    false
  );
  openChainGame.chain = { status: 'closed', links: [] };
  openChainGame.field.opp.st[0] = { ...openChainGame.field.opp.st[0], _transientPreview: true };
  assert.equal(
    isMonsterAttackLockedBySpellTrap(openChainGame, 'me', openChainGame.field.me.mon[0]),
    false
  );
});

test('animates the opening hand and only newly drawn cards in sequence', () => {
  const fixture = matchFixture();
  fixture.players.player.hand = Array.from({ length: 5 }, (_, index) => ({
    instance_id: `opening-${index}`,
    card_id: 'm-test',
    category: 'monster',
    name: 'Test Monster'
  }));
  fixture.players.player.hand_count = 5;
  fixture.players.ai.hand_count = 5;
  const openingGame = mapDuelMatch(fixture);

  assert.deepEqual(
    openingGame.hand.me.map((card) => card._motionDelay),
    [0, 300, 600, 900, 1200]
  );
  assert.deepEqual(
    openingGame.hand.opp.map((card) => card._motionDelay),
    [0, 300, 600, 900, 1200]
  );

  fixture.players.player.hand.push(
    { instance_id: 'drawn-1', card_id: 'm-test', category: 'monster', name: 'Test Monster' },
    { instance_id: 'drawn-2', card_id: 'm-test', category: 'monster', name: 'Test Monster' }
  );
  fixture.players.player.hand_count = 7;
  const updatedGame = mapDuelMatch(fixture, openingGame);

  assert.equal(updatedGame.hand.me[0]._motion, undefined);
  assert.match(updatedGame.hand.me[5]._motion, /^drawn-1-\d+-draw$/);
  assert.equal(updatedGame.hand.me[5]._motionDelay, 0);
  assert.equal(updatedGame.hand.me[6]._motionDelay, 300);
});

test('stages the AI draw and summon before showing the player turn draw', () => {
  const previousMatch = matchFixture({
    turn: 2,
    phase: 'end',
    drawn_this_turn: true
  });
  const previousGame = mapDuelMatch(previousMatch);
  const finalMatch = JSON.parse(JSON.stringify(previousMatch));
  finalMatch.turn = 4;
  finalMatch.turn_player = 'player';
  finalMatch.phase = 'draw';
  finalMatch.players.player.hand.push({
    instance_id: 'player-draw',
    card_id: 'm-test',
    category: 'monster',
    name: 'Drawn Monster'
  });
  finalMatch.players.player.hand_count = 2;
  finalMatch.players.player.deck_count = 34;
  finalMatch.players.ai.monster_zone[1] = {
    instance_id: 'ai-summon',
    card_id: 'm-ai-summon',
    category: 'monster',
    face_down: false,
    position: 'attack'
  };
  finalMatch.players.ai.hand_count = 4;

  const stages = createAiTurnStages(previousGame, finalMatch);

  assert.ok(stages);
  assert.equal(stages.drawStage.turn, 'opp');
  assert.equal(stages.drawStage.hand.opp.length, 5);
  assert.match(stages.drawStage.hand.opp[4]._motion, /-draw$/);
  assert.equal(stages.boardStage.turn, 'opp');
  assert.equal(stages.boardStage.hand.me.length, 1);
  assert.match(stages.boardStage.field.opp.mon[1]._motion, /-summon$/);

  const playerTurn = mapDuelMatch(finalMatch, stages.boardStage);
  assert.equal(playerTurn.turn, 'me');
  assert.match(playerTurn.hand.me[1]._motion, /-draw$/);
});

test('detects a newly revealed AI Spell or Trap activation for card reveal', () => {
  const previousMatch = matchFixture({
    turn: 3,
    turn_player: 'ai',
    phase: 'main1'
  });
  previousMatch.players.ai.spell_trap_zone[2] = {
    instance_id: 'ai-activated',
    card_id: 't-ai-trap',
    category: 'trap',
    name: 'Bẫy AI',
    face_down: true
  };
  const previousGame = mapDuelMatch(previousMatch);
  const stageMatch = matchFixture({
    turn: 3,
    turn_player: 'ai',
    phase: 'main1'
  });
  stageMatch.players.ai.spell_trap_zone[2] = {
    instance_id: 'ai-activated',
    card_id: 't-ai-trap',
    category: 'trap',
    name: 'Bẫy AI',
    face_down: false
  };
  const stageGame = mapDuelMatch(stageMatch, previousGame);

  assert.deepEqual(getAiActivatedSpellTrap(previousGame, stageGame), {
    card: stageGame.field.opp.st[2],
    index: 2
  });
});

test('detects an AI spell activated from hand and sent to the Graveyard', () => {
  const previousMatch = matchFixture({
    turn: 3,
    turn_player: 'ai',
    phase: 'main1'
  });
  const previousGame = mapDuelMatch(previousMatch);
  const stageMatch = matchFixture({
    turn: 3,
    turn_player: 'ai',
    phase: 'main1'
  });
  stageMatch.players.ai.graveyard = [{
    instance_id: 'ai-raigeki',
    card_id: 's-raigeki',
    category: 'spell',
    name: 'Raigeki'
  }];
  stageMatch.players.ai.hand_count = 3;
  const stageGame = mapDuelMatch(stageMatch, previousGame);

  assert.deepEqual(getAiActivatedSpellTrap(previousGame, stageGame), {
    card: stageGame.grave.opp[0],
    index: 1,
    source: 'hand'
  });
});

test('finds AI hand discards from a staged discard action without exposing its hand', () => {
  const discardedCard = {
    instance_id: 'ai-discard',
    card_id: 'm-cost',
    category: 'monster'
  };
  const previousGame = {
    hand: { opp: [{ id: 'opp-hand-0' }, { id: 'opp-hand-1' }] },
    grave: { opp: [{ instance_id: 'old-grave-card' }] }
  };
  const stageGame = {
    hand: { opp: [{ id: 'opp-hand-0' }] },
    grave: {
      opp: [
        { instance_id: 'old-grave-card' },
        discardedCard
      ]
    }
  };

  assert.deepEqual(getAiDiscardedCards(previousGame, stageGame), [discardedCard]);
  assert.deepEqual(getAiDiscardedCards(stageGame, previousGame), []);
});

test('finds AI-stage field cards moved to the Graveyard for destruction motion', () => {
  const previousGame = mapDuelMatch(matchFixture());
  const stageMatch = matchFixture();
  stageMatch.players.player.monster_zone[0] = null;
  stageMatch.players.player.graveyard = [{
    instance_id: 'field-1',
    card_id: 'm-field',
    category: 'monster',
    name: 'Field Monster',
    atk: 2000,
    def: 1200
  }];
  const stageGame = mapDuelMatch(stageMatch, previousGame);

  assert.deepEqual(getAiDestroyedFieldCards(previousGame, stageGame), [
    { side: 'me', kind: 'mon', index: 0, instanceId: 'field-1' }
  ]);
});

test('maps each recorded AI move into a separate animated board stage', () => {
  const previousMatch = matchFixture({
    turn: 2,
    turn_player: 'player',
    phase: 'end'
  });
  const previousGame = mapDuelMatch(previousMatch);
  const drawMatch = JSON.parse(JSON.stringify(previousMatch));
  drawMatch.turn = 3;
  drawMatch.turn_player = 'ai';
  drawMatch.phase = 'draw';
  drawMatch.players.ai.hand_count = 5;
  drawMatch.players.ai.deck_count = 29;

  const summonMatch = JSON.parse(JSON.stringify(drawMatch));
  summonMatch.phase = 'main1';
  summonMatch.players.ai.monster_zone[1] = {
    instance_id: 'ai-summon',
    card_id: 'm-ai-summon',
    category: 'monster',
    name: 'AI Monster',
    face_down: false,
    position: 'attack'
  };
  const setMatch = JSON.parse(JSON.stringify(summonMatch));
  setMatch.players.ai.spell_trap_zone[1] = {
    instance_id: 'ai-set',
    card_id: 't-ai-set',
    category: 'trap',
    name: 'AI Trap',
    face_down: true
  };
  const finalMatch = JSON.parse(JSON.stringify(setMatch));
  finalMatch.turn = 4;
  finalMatch.turn_player = 'player';
  finalMatch.phase = 'draw';
  finalMatch.players.player.hand.push({
    instance_id: 'player-draw',
    card_id: 'm-test',
    category: 'monster',
    name: 'Drawn Monster'
  });
  finalMatch.players.player.hand_count = 2;
  finalMatch.players.player.deck_count = 34;

  const stages = createAiTurnStages(previousGame, finalMatch, [
    { type: 'draw', match: drawMatch },
    { type: 'summon', match: summonMatch },
    { type: 'set', match: setMatch }
  ]);

  assert.deepEqual(stages.actionStages.map((stage) => stage.type), [
    'draw',
    'summon',
    'set'
  ]);
  assert.match(stages.actionStages[0].game.hand.opp[4]._motion, /-draw$/);
  assert.match(
    stages.actionStages[1].game.field.opp.mon[1]._motion,
    /-summon$/
  );
  assert.match(stages.actionStages[2].game.field.opp.st[1]._motion, /-summon$/);
  const playerTurn = mapDuelMatch(finalMatch, stages.boardStage);
  assert.match(playerTurn.hand.me[1]._motion, /-draw$/);
});

test('detects deck-to-Graveyard movement within an individual AI stage', () => {
  const before = {
    deck: { me: [], opp: [{ instance_id: 'deck-1' }, { instance_id: 'deck-2' }] },
    grave: { me: [], opp: [] }
  };
  const standbyStage = {
    deck: { me: [], opp: [] },
    grave: { me: [], opp: [{ instance_id: 'deck-2' }, { instance_id: 'deck-1' }] }
  };

  assert.deepEqual(getMillCountsBetweenStages(before, standbyStage), [
    { side: 'opp', count: 2 }
  ]);
  assert.deepEqual(getMillCountsBetweenStages(standbyStage, standbyStage), []);
});

test('does not treat a field tribute as milling when its effect summons from the Deck', () => {
  const before = {
    deck: { me: [{ instance_id: 'deck-blue-eyes' }], opp: [] },
    grave: { me: [], opp: [] },
    hand: { me: [], opp: [] },
    field: {
      me: { mon: [{ instance_id: 'kaibaman' }], st: [] },
      opp: { mon: [], st: [] }
    },
    banished: { me: [], opp: [] },
    extraDeck: { me: [], opp: [] }
  };
  const after = {
    deck: { me: [], opp: [] },
    grave: { me: [{ instance_id: 'kaibaman' }], opp: [] },
    field: {
      me: { mon: [{ instance_id: 'blue-eyes' }], st: [] },
      opp: { mon: [], st: [] }
    }
  };

  assert.deepEqual(getMillCountsBetweenStages(before, after), []);
  after.grave.me.push({ instance_id: 'milled-card' });
  assert.deepEqual(getMillCountsBetweenStages(before, after), [
    { side: 'me', count: 1 }
  ]);
});

test('suppresses generic mill motion for Card Destruction hand discards', () => {
  const before = {
    deck: {
      me: Array.from({ length: 4 }, (_, index) => ({ id: `me-deck-${index}` })),
      opp: Array.from({ length: 5 }, (_, index) => ({ id: `opp-deck-${index}` }))
    },
    grave: { me: [], opp: [] }
  };
  const after = {
    deck: { me: [], opp: [] },
    grave: {
      me: Array.from({ length: 5 }, (_, index) => ({ id: `me-grave-${index}` })),
      opp: Array.from({ length: 5 }, (_, index) => ({ id: `opp-grave-${index}` }))
    }
  };

  assert.deepEqual(
    getMillCountsBetweenStages(before, after, ['me', 'opp']),
    []
  );
});

test('keeps Pot of Greed on the field until its two drawn cards finish animating', () => {
  const fixture = matchFixture();
  fixture.players.player.spell_trap_zone[0] = {
    instance_id: 'pot-1',
    card_id: 's-pot-of-greed',
    category: 'spell',
    name: 'Hũ Tham Lam',
    face_down: false
  };
  const previousGame = mapDuelMatch(fixture);
  fixture.players.player.hand.push(
    { instance_id: 'drawn-1', card_id: 'm-test', category: 'monster', name: 'Test Monster' },
    { instance_id: 'drawn-2', card_id: 'm-test', category: 'monster', name: 'Test Monster' }
  );
  fixture.players.player.graveyard = [{
    instance_id: 'pot-1',
    card_id: 's-pot-of-greed',
    category: 'spell',
    name: 'Hũ Tham Lam'
  }];
  fixture.players.player.spell_trap_zone[0] = null;
  const updatedGame = mapDuelMatch(fixture, previousGame);
  const stagedGame = stagePotOfGreedResolution(previousGame, updatedGame);
  const destructionStage = stageFieldDestructionResolution(
    previousGame,
    updatedGame
  );

  assert.ok(stagedGame);
  assert.ok(destructionStage);
  assert.equal(stagedGame.busy, true);
  assert.equal(stagedGame.field.me.st[0].instance_id, 'pot-1');
  assert.equal(stagedGame.grave.me.some((card) => card.instance_id === 'pot-1'), false);
  assert.equal(stagedGame.hand.me.length, previousGame.hand.me.length + 2);
  assert.equal(destructionStage.field.me.st[0].instance_id, 'pot-1');
  assert.equal(
    destructionStage.grave.me.some((card) => card.instance_id === 'pot-1'),
    false
  );
  assert.equal(updatedGame.grave.me[0].instance_id, 'pot-1');
  assert.equal(
    stageReloadResolution(stagedGame, updatedGame, 's-pot-of-greed'),
    null
  );
  assert.equal(
    stageReloadResolution(stagedGame, updatedGame, 's-card-destruction'),
    null
  );
});

test('stages a new summon after sequentially destroying tributes that share its zone', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone[0] = {
    instance_id: 'tribute-1',
    card_id: 'm-tribute',
    category: 'monster',
    name: 'Tribute',
    face_down: false
  };
  const previousGame = mapDuelMatch(previousMatch);
  const resolvedMatch = JSON.parse(JSON.stringify(previousMatch));
  resolvedMatch.players.player.monster_zone[0] = {
    instance_id: 'summoned-1',
    card_id: 'm-summoned',
    category: 'monster',
    name: 'Summoned Monster',
    face_down: false,
    position: 'attack'
  };
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'tribute-1',
    card_id: 'm-tribute',
    category: 'monster',
    name: 'Tribute'
  }];
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);
  const summonStage = stageMonsterSummonResolution(previousGame, resolvedGame);
  const destructionStage = stageFieldDestructionResolution(
    previousGame,
    summonStage
  );

  assert.ok(summonStage);
  assert.equal(summonStage.field.me.mon[0], null);
  assert.ok(destructionStage);
  assert.equal(destructionStage.field.me.mon[0].instance_id, 'tribute-1');
  assert.equal(destructionStage.grave.me.some((card) => card.instance_id === 'tribute-1'), false);
  assert.equal(resolvedGame.field.me.mon[0].instance_id, 'summoned-1');

  // Khi AI Hiến Tế Đặt Úp cũng giữ quái thú mới ẩn cho đến khi các quái thú hiến tế bị phá hủy xong.
  const setMatch = JSON.parse(JSON.stringify(previousMatch));
  setMatch.players.ai.monster_zone[0] = {
    instance_id: 'ai-tribute-1',
    card_id: 'm-tribute',
    category: 'monster',
    name: 'AI Tribute 1',
    face_down: false
  };
  setMatch.players.ai.monster_zone[1] = {
    instance_id: 'ai-tribute-2',
    card_id: 'm-tribute',
    category: 'monster',
    name: 'AI Tribute 2',
    face_down: false
  };
  const prevSetGame = mapDuelMatch(setMatch);
  const nextSetMatch = JSON.parse(JSON.stringify(setMatch));
  nextSetMatch.players.ai.monster_zone = [
    {
      instance_id: 'ai-boss-set',
      card_id: 'm-blue-eyes',
      category: 'monster',
      name: 'Blue-Eyes',
      face_down: true,
      position: 'defense'
    },
    null,
    null,
    null,
    null
  ];
  nextSetMatch.players.ai.graveyard = [
    { instance_id: 'ai-tribute-1', card_id: 'm-tribute', category: 'monster', name: 'AI Tribute 1' },
    { instance_id: 'ai-tribute-2', card_id: 'm-tribute', category: 'monster', name: 'AI Tribute 2' }
  ];
  const resolvedSetGame = mapDuelMatch(nextSetMatch, prevSetGame);
  const setSummonStage = stageMonsterSummonResolution(prevSetGame, resolvedSetGame, {
    includeFaceDown: true
  });
  const setDestructionStage = stageFieldDestructionResolution(prevSetGame, setSummonStage);
  assert.ok(setSummonStage);
  assert.equal(setSummonStage.field.opp.mon[0], null);
  assert.ok(setDestructionStage);
  assert.equal(setDestructionStage.field.opp.mon[0].instance_id, 'ai-tribute-1');
  assert.equal(setDestructionStage.field.opp.mon[1].instance_id, 'ai-tribute-2');
});

test('stages Reload hand returns, shuffle, and redraw in order', () => {
  const fixture = matchFixture();
  fixture.players.player.hand = [
    {
      instance_id: 'reload-1',
      card_id: 's-reload',
      category: 'spell',
      name: 'Nạp Đạn'
    },
    { instance_id: 'returned-1', card_id: 'm-test', category: 'monster', name: 'Returned 1' },
    { instance_id: 'returned-2', card_id: 'm-test', category: 'monster', name: 'Returned 2' }
  ];
  fixture.players.player.hand_count = 3;
  fixture.players.player.deck_count = 30;
  const previousGame = mapDuelMatch(fixture);

  fixture.players.player.hand = [
    { instance_id: 'drawn-1', card_id: 'm-test', category: 'monster', name: 'Drawn 1' },
    { instance_id: 'drawn-2', card_id: 'm-test', category: 'monster', name: 'Drawn 2' }
  ];
  fixture.players.player.hand_count = 2;
  fixture.players.player.graveyard = [{
    instance_id: 'reload-1',
    card_id: 's-reload',
    category: 'spell',
    name: 'Nạp Đạn'
  }];
  const activationStage = stageReloadActivation(
    previousGame,
    stageSpellTrapActivation(previousGame, fixture, {
      type: 'activate_effect',
      source_instance_id: 'reload-1'
    }),
    'reload-1'
  );
  const updatedGame = mapDuelMatch(fixture, activationStage);
  const stages = stageReloadResolution(
    activationStage,
    updatedGame,
    's-reload'
  );

  assert.deepEqual(
    activationStage.hand.me.map((card) => card.instance_id),
    ['returned-1', 'returned-2']
  );
  assert.equal(activationStage.deck.me.length, 30);
  assert.equal(activationStage.field.me.st[0].instance_id, 'reload-1');
  assert.equal(stages.returnedCount, 2);
  assert.equal(stages.drawnCount, 2);
  assert.equal(stages.shuffleStage.hand.me.length, 0);
  assert.equal(stages.shuffleStage.deck.me.length, 32);
  assert.deepEqual(
    stages.drawStage.hand.me.map((card) => card.instance_id),
    ['drawn-1', 'drawn-2']
  );
  assert.ok(stages.drawStage.hand.me.every((card) => /-draw$/.test(card._motion)));
  assert.equal(stages.drawStage.deck.me.length, 30);
});

test('stages the AI Reload hand return, shuffle, and hidden redraw', () => {
  const fixture = matchFixture();
  fixture.players.ai.hand_count = 4;
  fixture.players.ai.deck_count = 30;
  const previousGame = mapDuelMatch(fixture);

  fixture.players.ai.hand_count = 3;
  fixture.players.ai.graveyard = [{
    instance_id: 'ai-reload-1',
    card_id: 's-reload',
    category: 'spell',
    name: 'Nạp Đạn'
  }];
  const updatedGame = mapDuelMatch(fixture, previousGame);
  const stages = stageAiReloadResolution(previousGame, updatedGame, 1);

  assert.equal(stages.activationStage.hand.opp.length, 3);
  assert.equal(stages.activationStage.deck.opp.length, 30);
  assert.equal(stages.shuffleStage.hand.opp.length, 0);
  assert.equal(stages.shuffleStage.deck.opp.length, 33);
  assert.equal(stages.drawStage.hand.opp.length, 3);
  assert.ok(stages.drawStage.hand.opp.every((card) => card.faceDown));
  assert.ok(stages.drawStage.hand.opp.every((card) => /-draw$/.test(card._motion)));
  assert.equal(stages.drawStage.deck.opp.length, 30);
});

test('animates the opponent redraw when Card Destruction keeps its hand count unchanged', () => {
  const fixture = matchFixture();
  fixture.players.player.hand = [
    {
      instance_id: 'card-destruction',
      card_id: 's-card-destruction',
      category: 'spell',
      name: 'Hủy Diệt Bài Trên Tay'
    },
    {
      instance_id: 'player-discard',
      card_id: 'm-test',
      category: 'monster',
      name: 'Test Monster'
    }
  ];
  fixture.players.ai.hand_count = 2;
  fixture.players.ai.graveyard = [{
    instance_id: 'ai-discard-1',
    card_id: 'm-ai-1',
    category: 'monster',
    name: 'AI Monster 1'
  }, {
    instance_id: 'ai-discard-2',
    card_id: 'm-ai-2',
    category: 'monster',
    name: 'AI Monster 2'
  }];
  const previousGame = mapDuelMatch(fixture);

  fixture.players.player.hand = [{
    instance_id: 'player-draw',
    card_id: 'm-new',
    category: 'monster',
    name: 'New Monster'
  }];
  fixture.players.player.graveyard = [
    ...fixture.players.player.graveyard,
    {
      instance_id: 'card-destruction',
      card_id: 's-card-destruction',
      category: 'spell',
      name: 'Hủy Diệt Bài Trên Tay'
    },
    {
      instance_id: 'player-discard',
      card_id: 'm-test',
      category: 'monster',
      name: 'Test Monster'
    }
  ];
  fixture.players.ai.graveyard = [
    ...fixture.players.ai.graveyard,
    {
      instance_id: 'ai-discard-3',
      card_id: 'm-ai-3',
      category: 'monster',
      name: 'AI Monster 3'
    },
    {
      instance_id: 'ai-discard-4',
      card_id: 'm-ai-4',
      category: 'monster',
      name: 'AI Monster 4'
    }
  ];
  fixture.players.ai.hand_count = 2;

  const action = {
    type: 'activate_effect',
    source_instance_id: 'card-destruction'
  };
  assert.equal(didResolveCardDestruction(previousGame, fixture, action), true);

  const updatedGame = mapDuelMatch(fixture, previousGame, {
    forceRedrawSides: ['opp']
  });
  const discardStage = stageCardDestructionResolution(updatedGame);
  assert.equal(discardStage.busy, true);
  assert.equal(discardStage.hand.me.length, 0);
  assert.equal(discardStage.hand.opp.length, 0);
  assert.deepEqual(
    updatedGame.hand.opp.map((card) => card._motionDelay),
    [0, 300]
  );
  assert.notEqual(updatedGame.hand.opp[0]._motion, previousGame.hand.opp[0]._motion);
});

test('displays the Alternative Blue-Eyes name alias while it is on the field', () => {
  const fixture = matchFixture();
  fixture.players.player.monster_zone[0] = {
    instance_id: 'alternative-1',
    card_id: 'm-blue-eyes-alternative-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh Thay Thế',
    name_alias: 'Rồng Trắng Mắt Xanh',
    face_down: false
  };

  const game = mapDuelMatch(fixture);

  assert.equal(game.field.me.mon[0].name, 'Rồng Trắng Mắt Xanh');
});

test('maps revealed battle state so the player can review it before resolution', () => {
  const match = matchFixture({
    pending_battle: {
      attacker_player: 'player',
      attacker_instance_id: 'attacker-1',
      defender_instance_id: 'defender-1',
      awaiting_resolution: true,
      revealed_face_down: true
    }
  });
  match.players.ai.monster_zone[0] = {
    instance_id: 'defender-1',
    card_id: 'm-hidden-defender',
    category: 'monster',
    name: 'Quái thú úp',
    atk: 1000,
    def: 1500,
    face_down: false,
    position: 'defense'
  };
  const game = mapDuelMatch(match);

  assert.deepEqual(game.pendingBattle, {
    attackerInstanceId: 'attacker-1',
    defenderInstanceId: 'defender-1',
    awaitingResolution: true,
    revealedFaceDown: true
  });
  assert.equal(game.field.opp.mon[0].faceDown, false);
  assert.equal(game.field.opp.mon[0].def, 1500);
});

test('does not treat empty opponent zones as a face-down battle defender', () => {
  const game = {
    pendingBattle: null,
    field: { opp: { mon: Array(5).fill(null) } }
  };

  assert.deepEqual(
    getBattleDefenderState(game, { type: 'advance_phase' }),
    { instanceId: undefined, faceDown: false }
  );
});

test('maps pending discard decisions without exposing hidden opponent cards', () => {
  const game = mapDuelMatch(matchFixture({
    pending_decision: {
      type: 'discard',
      player: 'player',
      count: 2,
      source_instance_id: 'hand-1'
    }
  }));

  assert.equal(game.effectMode, 'discard-for-effect');
  assert.equal(game.pendingDiscardCount, 2);
  assert.equal(game.pendingEffect.card.id, 'm-test');
  assert.equal(game.hand.opp[0].id, 'opp-hand-0');
});

test('maps Tricky cost selection into the shared discard UI', () => {
  const game = mapDuelMatch(matchFixture({
    pending_decision: {
      type: 'tricky_discard',
      player: 'player',
      count: 1,
      source_instance_id: 'hand-1'
    }
  }));

  assert.equal(game.effectMode, 'discard-for-effect');
  assert.equal(game.pendingDiscardCount, 1);
  assert.equal(game.pendingDecision.type, 'tricky_discard');
  assert.equal(game.pendingEffect.card.id, 'm-test');
});

test('maps both spell-recovery costs into the discard UI', () => {
  const fixture = matchFixture();
  fixture.players.player.hand = [{
    instance_id: 'recovery-source',
    card_id: 's-spell-reproduction',
    category: 'spell',
    name: 'Sao Chép Ma Thuật'
  }];
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'spell_recovery_discard',
      player: 'player',
      count: 2,
      source_instance_id: 'recovery-source',
      effect_card_id: 's-spell-reproduction',
      discard_category: 'spell'
    }
  });

  assert.equal(game.effectMode, 'discard-for-effect');
  assert.equal(game.pendingDiscardCount, 2);
  assert.equal(game.pendingEffect.card.id, 's-spell-reproduction');
});

test('maps spell-recovery Graveyard selection from the Spell/Trap Zone', () => {
  const fixture = matchFixture();
  fixture.players.player.spell_trap_zone[0] = {
    instance_id: 'recovery-source',
    card_id: 's-magical-stone-excavation',
    category: 'spell',
    name: 'Đá Ma Thuật Phát Sáng'
  };
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_graveyard_card',
      player: 'player',
      count: 1,
      source_instance_id: 'recovery-source',
      effect_card_id: 's-magical-stone-excavation',
      target_mode: 'grave-own-any'
    }
  });

  assert.equal(game.effectMode, 'targeted-effect');
  assert.equal(game.pendingEffect.card.id, 's-magical-stone-excavation');
  assert.equal(game.pendingEffect.targetMode, 'grave-own-any');
  assert.equal(game.pendingEffect.minTargets, 1);
  assert.equal(game.pendingEffect.maxTargets, 1);
});

test('maps Magical Dimension hand and field choices into the targeted-effect UI', () => {
  const fixture = matchFixture();
  fixture.players.player.spell_trap_zone[0] = {
    instance_id: 'dimension-source',
    card_id: 's-magical-dimension',
    category: 'spell',
    name: 'Quan Tài Của Phù Thủy',
    face_down: false
  };
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      source_instance_id: 'dimension-source',
      effect_card_id: 's-magical-dimension',
      selection_stage: 'summon',
      min_count: 1,
      max_count: 1,
      target_mode: 'hand-spellcaster'
    }
  });

  assert.equal(game.effectMode, 'targeted-effect');
  assert.equal(game.pendingEffect.targetMode, 'hand-spellcaster');
  assert.equal(game.pendingEffect.singleTarget, true);
  assert.equal(game.pendingEffect.card.id, 's-magical-dimension');

  const destructionGame = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      source_instance_id: 'dimension-source',
      effect_card_id: 's-magical-dimension',
      selection_stage: 'destroy',
      min_count: 0,
      max_count: 1,
      target_mode: 'field-opponent-monster',
      target_player: 'ai'
    }
  });
  assert.equal(destructionGame.pendingEffect.targetMode, 'field-opponent-monster');
  assert.equal(destructionGame.pendingEffect.targetSide, 'opp');
});

test('maps optional Magicat Spell search choices into the targeted-effect UI', () => {
  const fixture = matchFixture();
  fixture.players.player.graveyard = [{
    instance_id: 'magicat-source',
    card_id: 'm-magicat',
    category: 'monster',
    name: 'Mèo Ma Thuật'
  }];
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_deck_card',
      player: 'player',
      source_instance_id: 'magicat-source',
      effect_card_id: 'm-magicat',
      min_count: 0,
      max_count: 1,
      target_mode: 'deck-own-spell',
      eligible_cards: [{
        instance_id: 'deck-spell',
        card_id: 's-target-spell',
        name: 'Lá Phép được chọn'
      }]
    }
  });

  assert.equal(game.effectMode, 'targeted-effect');
  assert.equal(game.pendingEffect.targetMode, 'deck-own-spell');
  assert.equal(game.pendingEffect.singleTarget, true);
  assert.equal(game.pendingEffect.card.id, 'm-magicat');
  assert.equal(game.pendingDecision.eligible_cards[0].name, 'Lá Phép được chọn');
});

test('maps optional Mana destruction trigger choices from the Graveyard to the duel UI', () => {
  const fixture = matchFixture();
  fixture.players.player.banished = [{
    instance_id: 'mana-source',
    card_id: 'm-palladium-oracle-mana',
    category: 'monster',
    name: 'Thần Quan Mana'
  }];
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_deck_card',
      player: 'player',
      source_instance_id: 'mana-source',
      effect_card_id: 'm-palladium-oracle-mana',
      min_count: 0,
      max_count: 1,
      target_mode: 'mana-dark-magician-girl-summon',
      eligible_cards: [{
        instance_id: 'dark-magician-girl',
        card_id: 'm-dark-magician-girl',
        name: 'Nữ Phù Thủy Bóng Đêm',
        zone: 'deck'
      }]
    }
  });

  assert.equal(game.effectMode, 'targeted-effect');
  assert.equal(game.pendingEffect.targetMode, 'mana-dark-magician-girl-summon');
  assert.equal(game.pendingEffect.singleTarget, true);
  assert.equal(game.pendingEffect.card.id, 'm-palladium-oracle-mana');
  assert.equal(
    game.pendingDecision.eligible_cards[0].card_id,
    'm-dark-magician-girl'
  );
});

test('maps Mobius field selection and preserves hidden Spell/Trap target identity only', () => {
  const game = mapDuelMatch(matchFixture({
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      max_count: 2,
      source_instance_id: 'field-1'
    },
    players: {
      ...matchFixture().players,
      ai: {
        ...matchFixture().players.ai,
        spell_trap_zone: [{
          instance_id: 'hidden-st-1',
          face_down: true
        }, null, null, null, null]
      }
    }
  }));

  assert.equal(game.effectMode, 'targeted-effect');
  assert.equal(game.pendingEffect.card.id, 'm-field');
  assert.equal(game.pendingEffect.targetMode, 'field-spell-trap');
  assert.equal(game.pendingEffect.maxTargets, 2);
  assert.equal(game.field.opp.st[0].instance_id, 'hidden-st-1');
  assert.equal(game.field.opp.st[0].id, undefined);
});

test('maps Twin Twisters selection to the opponent Spell/Trap Zone only', () => {
  const fixture = matchFixture();
  fixture.players.player.spell_trap_zone = [{
    instance_id: 'twin-source',
    card_id: 's-twin-twisters',
    category: 'spell',
    name: 'Song Bão',
    face_down: false
  }, null, null, null, null];
  fixture.players.ai.spell_trap_zone = [{
    instance_id: 'opponent-backrow',
    face_down: true
  }, null, null, null, null];
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      source_instance_id: 'twin-source',
      effect_card_id: 's-twin-twisters',
      min_count: 1,
      max_count: 2,
      target_mode: 'field-opponent-spell-trap'
    }
  });

  assert.equal(game.pendingEffect.targetMode, 'field-opponent-spell-trap');
  assert.equal(game.pendingEffect.minTargets, 1);
  assert.equal(game.pendingEffect.maxTargets, 2);
  assert.equal(game.pendingEffect.singleTarget, false);
  assert.equal(game.pendingEffect.card.id, 's-twin-twisters');
});

test('maps Caius mandatory field target selection', () => {
  const game = mapDuelMatch(matchFixture({
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      source_instance_id: 'field-1',
      effect_card_id: 'm-caius-the-shadow-monarch',
      min_count: 1,
      max_count: 1,
      target_mode: 'field-card',
      target_player: 'ai'
    }
  }));

  assert.equal(game.effectMode, 'targeted-effect');
  assert.equal(game.pendingEffect.targetMode, 'field-card');
  assert.equal(game.pendingEffect.minTargets, 1);
  assert.equal(game.pendingEffect.maxTargets, 1);
  assert.equal(game.pendingEffect.targetSide, 'opp');
});

test('maps Crass Clown selection to only opponent monsters', () => {
  const fixture = matchFixture();
  fixture.players.player.monster_zone[0].card_id = 'm-crass-clown';
  const game = mapDuelMatch({
    ...fixture,
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      source_instance_id: 'field-1',
      effect_card_id: 'm-crass-clown',
      min_count: 1,
      max_count: 1,
      target_mode: 'field-opponent-monster',
      target_player: 'ai'
    }
  });

  assert.equal(game.pendingEffect.card.id, 'm-crass-clown');
  assert.equal(game.pendingEffect.targetMode, 'field-opponent-monster');
  assert.equal(game.pendingEffect.targetSide, 'opp');
});

test('maps Ryko field target selection without restricting either side', () => {
  const game = mapDuelMatch(matchFixture({
    pending_decision: {
      type: 'select_field_cards',
      player: 'player',
      source_instance_id: 'field-1',
      effect_card_id: 'm-ryko-lightsworn-hunter',
      min_count: 1,
      max_count: 1,
      target_mode: 'field-card-any'
    }
  }));

  assert.equal(game.pendingEffect.targetMode, 'field-card-any');
  assert.equal(game.pendingEffect.targetSide, null);
});

test('posts player actions to the server and returns its authoritative snapshot', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => {
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/api/duel/action');
    assert.equal(options.credentials, 'same-origin');
    assert.deepEqual(JSON.parse(options.body), {
      match_id: 'match-1',
      action: { type: 'draw' }
    });
    return {
      ok: true,
      json: async () => ({ match: { match_id: 'match-1' } })
    };
  };

  const result = await postDuelAction('match-1', { type: 'draw' });

  assert.equal(result.match.match_id, 'match-1');
});

test('surfaces server rule rejections instead of treating them as success', async (context) => {
  const originalFetch = globalThis.fetch;
  context.after(() => {
    globalThis.fetch = originalFetch;
  });
  globalThis.fetch = async () => ({
    ok: false,
    json: async () => ({ error: 'Hành động không hợp lệ.' })
  });

  await assert.rejects(
    postDuelAction('match-1', { type: 'draw' }),
    { message: 'Hành động không hợp lệ.' }
  );
});

test('stages Skull Dice and Graceful Dice stat changes before destruction and battle', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone[0] = {
    instance_id: 'atk-1',
    card_id: 'm-blue-eyes',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    atk: 3000,
    current_atk: 3000,
    def: 2500,
    current_def: 2500,
    face_down: false
  };
  previousMatch.players.player.monster_zone[1] = {
    instance_id: 'ally-2',
    card_id: 'm-vorse-raider',
    category: 'monster',
    name: 'Vorse Raider',
    atk: 1900,
    current_atk: 1900,
    def: 1200,
    current_def: 1200,
    face_down: false
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.monster_zone[0] = null;
  resolvedMatch.players.player.graveyard = [{
    ...previousMatch.players.player.monster_zone[0]
  }];
  resolvedMatch.players.player.monster_zone[1] = {
    ...previousMatch.players.player.monster_zone[1],
    current_atk: 950,
    current_def: 600
  };
  resolvedMatch.last_dice_roll = {
    seq: 4,
    value: 2,
    card_id: 't-skull-dice',
    player: 'ai',
    source_instance_id: 'trap-skull'
  };
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);

  const stagedSkull = stageDiceStatModification(
    previousGame,
    resolvedGame,
    resolvedGame.lastDiceRoll
  );
  assert.ok(stagedSkull);
  assert.equal(stagedSkull.field.me.mon[0].atk, 1500);
  assert.equal(stagedSkull.field.me.mon[0].def, 1250);
  assert.equal(stagedSkull.field.me.mon[1].atk, 950);
  assert.equal(stagedSkull.field.me.mon[1].def, 600);

  const gracefulMatch = matchFixture();
  gracefulMatch.players.player.monster_zone[1] = {
    ...previousMatch.players.player.monster_zone[1],
    current_atk: 5700,
    current_def: 3600
  };
  gracefulMatch.last_dice_roll = {
    seq: 5,
    value: 3,
    card_id: 's-graceful-dice',
    player: 'player',
    source_instance_id: 'spell-graceful'
  };
  const gracefulResolvedGame = mapDuelMatch(gracefulMatch, previousGame);
  const stagedGraceful = stageDiceStatModification(
    previousGame,
    gracefulResolvedGame,
    gracefulResolvedGame.lastDiceRoll
  );
  assert.ok(stagedGraceful);
  assert.equal(stagedGraceful.field.me.mon[1].atk, 5700);
  assert.equal(stagedGraceful.field.me.mon[1].def, 3600);
});

test('detects Three-Humped Lacooda battle negation and draw-3 without battle damage', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone[0] = {
    instance_id: 'p-lacooda',
    card_id: 'm-3-hump-lacooda',
    category: 'monster',
    name: 'Lạc Đà Ba Bướu',
    atk: 500,
    def: 1500,
    face_down: true,
    position: 'defense'
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.monster_zone[0] = {
    ...previousMatch.players.player.monster_zone[0],
    face_down: false
  };
  resolvedMatch.players.player.hand = [
    { instance_id: 'd1', card_id: 'm-test-1', category: 'monster', name: 'D1' },
    { instance_id: 'd2', card_id: 'm-test-2', category: 'monster', name: 'D2' },
    { instance_id: 'd3', card_id: 'm-test-3', category: 'monster', name: 'D3' }
  ];
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);

  const negation = getLacoodaBattleNegation(previousGame, resolvedGame, 'opp');
  assert.ok(negation);
  assert.equal(negation.side, 'me');
  assert.equal(negation.zoneIndex, 0);
  assert.equal(negation.card.faceDown, false);
});

test('marks monsters frozen by Blizzard Dragon as attack-locked until turn expires', () => {
  const match = matchFixture();
  match.turn = 3;
  match.players.ai.monster_zone[0] = {
    instance_id: 'opp-frozen',
    card_id: 'm-blue-eyes',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    atk: 3000,
    def: 2500,
    cannot_attack_until_turn: 4
  };
  const game = mapDuelMatch(match);
  assert.equal(
    isMonsterAttackLockedBySpellTrap(game, 'opp', game.field.opp.mon[0]),
    true
  );

  const expiredGame = { ...game, turnCount: 5 };
  assert.equal(
    isMonsterAttackLockedBySpellTrap(expiredGame, 'opp', expiredGame.field.opp.mon[0]),
    false
  );
});

test('stages destruction for stolen opponent monsters tributed into the opponent graveyard', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone[0] = {
    instance_id: 'stolen-opp-mon',
    card_id: 'm-gamma-the-magnet-warrior',
    category: 'monster',
    name: 'Chiến Binh Nam Châm Gamma',
    owner: 'ai',
    controller: 'player',
    atk: 1500,
    def: 1800
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.monster_zone[0] = {
    instance_id: 'tribute-summon-mon',
    card_id: 'm-summoned-skull',
    category: 'monster',
    name: 'Ác Quỷ Đầu Lâu',
    owner: 'player',
    controller: 'player',
    atk: 2500,
    def: 1200
  };
  resolvedMatch.players.ai.graveyard = [{
    instance_id: 'stolen-opp-mon',
    card_id: 'm-gamma-the-magnet-warrior',
    category: 'monster',
    name: 'Chiến Binh Nam Châm Gamma',
    owner: 'ai',
    controller: 'ai'
  }];
  const updatedGame = mapDuelMatch(resolvedMatch, previousGame);

  const summonStage = stageMonsterSummonResolution(previousGame, updatedGame);
  const destructionStage = stageFieldDestructionResolution(
    previousGame,
    summonStage || updatedGame
  );

  assert.ok(summonStage);
  assert.ok(destructionStage);
  assert.equal(destructionStage.field.me.mon[0].instance_id, 'stolen-opp-mon');
  assert.equal(destructionStage.grave.opp.length, 0);

  const aiDestroyed = getAiDestroyedFieldCards(previousGame, updatedGame);
  assert.deepEqual(aiDestroyed, [{
    side: 'me',
    kind: 'mon',
    index: 0,
    instanceId: 'stolen-opp-mon'
  }]);
});

test('stages Slifer Thunderforce pre-trigger summon state before stat drop and destruction', () => {
  const previousMatch = matchFixture();
  previousMatch.players.ai.monster_zone = [null, null, null, null, null];
  previousMatch.players.player.monster_zone[0] = {
    instance_id: 'slifer-1',
    card_id: 'm-slifer-the-sky-dragon',
    category: 'monster',
    name: 'Thần Rồng Osiris',
    atk: 3000,
    def: 3000
  };
  const previousGame = mapDuelMatch(previousMatch);

  const destroyedMatch = matchFixture();
  destroyedMatch.players.ai.monster_zone = [null, null, null, null, null];
  destroyedMatch.players.player.monster_zone[0] = previousMatch.players.player.monster_zone[0];
  destroyedMatch.players.ai.graveyard = [{
    instance_id: 'ai-weak-summon',
    card_id: 'm-vorse-raider',
    category: 'monster',
    name: 'Kỵ Binh Vorse',
    atk: 1900,
    def: 1200
  }];
  destroyedMatch.last_slifer_triggers = [{
    seq: 1,
    slifer_player: 'player',
    slifer_instance_id: 'slifer-1',
    target_player: 'ai',
    target_instance_id: 'ai-weak-summon',
    target_zone_index: 0,
    stat: 'atk',
    pre_atk: 1900,
    pre_def: 1200,
    post_atk: 0,
    post_def: 1200,
    destroyed: true,
    monster: {
      instance_id: 'ai-weak-summon',
      card_id: 'm-vorse-raider',
      category: 'monster',
      name: 'Kỵ Binh Vorse',
      atk: 1900,
      def: 1200,
      current_atk: 1900,
      current_def: 1200
    }
  }];
  const destroyedGame = mapDuelMatch(destroyedMatch, previousGame);

  const preTriggerStage = stageSliferPreTriggerResolution(previousGame, destroyedGame, 0);
  assert.ok(preTriggerStage);
  assert.equal(preTriggerStage.field.opp.mon[0].instance_id, 'ai-weak-summon');
  assert.equal(preTriggerStage.field.opp.mon[0].atk, 1900);
  assert.match(preTriggerStage.field.opp.mon[0]._motion, /-summon$/);
  assert.equal(preTriggerStage.grave.opp.length, 0);

  const reduced = applySliferTriggerStatReduction(
    preTriggerStage,
    destroyedGame.lastSliferTriggers[0]
  );
  assert.equal(reduced.field.opp.mon[0].atk, 0);
});

test('maps battle_destruction_protection flag from Kuriboh into duel board state', () => {
  const match = matchFixture();
  match.battle_destruction_protection = { player: true, ai: false };
  const mapped = mapDuelMatch(match);
  assert.deepEqual(mapped.battleDestructionProtection, { me: true, opp: false });
});

test('keeps face-down destroyed backrow traps hidden in destruction staging', () => {
  const prevMatch = matchFixture();
  prevMatch.players.player.spell_trap_zone[0] = {
    instance_id: 'sw-1',
    card_id: 't-solemn-wishes',
    category: 'trap',
    name: 'Ân Huệ Của Thần',
    face_down: true
  };
  prevMatch.players.player.spell_trap_zone[1] = {
    instance_id: 'sc-1',
    card_id: 't-spellbinding-circle',
    category: 'trap',
    name: 'Vòng Tròn Pháp Thuật',
    face_down: true
  };
  const previousGame = mapDuelMatch(prevMatch);
  const resolvedMatch = JSON.parse(JSON.stringify(prevMatch));
  resolvedMatch.players.player.spell_trap_zone = [null, null, null, null, null];
  resolvedMatch.players.player.graveyard = [
    { ...prevMatch.players.player.spell_trap_zone[0], face_down: true },
    { ...prevMatch.players.player.spell_trap_zone[1], face_down: true }
  ];
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);
  const staged = stageFieldDestructionResolution(previousGame, resolvedGame);

  assert.ok(staged);
  assert.equal(staged.field.me.st[0].faceDown, true);
  assert.equal(staged.field.me.st[1].faceDown, true);
  assert.equal(staged.field.me.st[0]._transientPreview, true);
  assert.equal(resolvedGame.grave.me[0].faceDown, true);
  assert.equal(resolvedGame.grave.me[1].faceDown, true);
});

test('maps Emergency Provisions pending selection with diceRoll and multi-target vs single-target counts', () => {
  const multiMatch = matchFixture();
  multiMatch.players.player.spell_trap_zone[0] = {
    instance_id: 'ep-1',
    card_id: 's-emergency-provisions',
    category: 'spell',
    name: 'Thức Ăn Dự Phòng',
    face_down: false
  };
  multiMatch.pending_decision = {
    type: 'select_field_cards',
    player: 'player',
    source_instance_id: 'ep-1',
    effect_card_id: 's-emergency-provisions',
    min_count: 3,
    max_count: 3,
    target_mode: 'field-spell-trap',
    dice_roll: 3,
    eligible_target_instance_ids: ['st-1', 'st-2', 'st-3']
  };
  const multiGame = mapDuelMatch(multiMatch);
  assert.equal(multiGame.pendingEffect.targetMode, 'field-spell-trap');
  assert.equal(multiGame.pendingEffect.minTargets, 3);
  assert.equal(multiGame.pendingEffect.maxTargets, 3);
  assert.equal(multiGame.pendingEffect.diceRoll, 3);
  assert.equal(multiGame.pendingEffect.singleTarget, false);

  const singleMatch = matchFixture();
  singleMatch.players.player.spell_trap_zone[0] = multiMatch.players.player.spell_trap_zone[0];
  singleMatch.pending_decision = {
    ...multiMatch.pending_decision,
    min_count: 1,
    max_count: 1,
    dice_roll: 1,
    eligible_target_instance_ids: ['st-1']
  };
  const singleGame = mapDuelMatch(singleMatch);
  assert.equal(singleGame.pendingEffect.diceRoll, 1);
  assert.equal(singleGame.pendingEffect.singleTarget, true);
});

test('stages Cyber Jar draw 5 cards followed sequentially by Level 4 or lower summons', () => {
  const prevMatch = matchFixture();
  prevMatch.players.player.deck_count = 10;
  prevMatch.players.ai.deck_count = 10;
  prevMatch.players.player.hand = [{ instance_id: 'keep-h', card_id: 's-pot-of-greed', category: 'spell', name: 'Hũ Tham Lam' }];
  prevMatch.players.player.monster_zone[0] = { instance_id: 'cj-1', card_id: 'm-cyber-jar', category: 'monster', name: 'Bình Cyber', face_down: true, position: 'defense', atk: 900, def: 900 };
  prevMatch.players.ai.monster_zone[0] = { instance_id: 'opp-old', card_id: 'm-beaver', category: 'monster', name: 'Old', face_down: false, position: 'attack', atk: 1200, def: 1500 };
  const previousGame = mapDuelMatch(prevMatch);

  const summonedMe1 = { instance_id: 'me-lv3', card_id: 'm-lv3', category: 'monster', name: 'Lv3', level: 3, atk: 1200, def: 800, face_down: false, position: 'defense' };
  const summonedMe2 = { instance_id: 'me-lv4', card_id: 'm-lv4', category: 'monster', name: 'Lv4', level: 4, atk: 1700, def: 1000, face_down: false, position: 'defense' };
  const summonedOpp1 = { instance_id: 'opp-lv2', card_id: 'm-lv2', category: 'monster', name: 'Lv2', level: 2, atk: 900, def: 700, face_down: false, position: 'defense' };

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.deck_count = 5;
  resolvedMatch.players.ai.deck_count = 5;
  resolvedMatch.players.player.hand = [
    ...prevMatch.players.player.hand,
    { instance_id: 'me-sp1', card_id: 's-1', category: 'spell', name: 'S1' },
    { instance_id: 'me-sp2', card_id: 's-2', category: 'spell', name: 'S2' },
    { instance_id: 'me-lv8', card_id: 'm-lv8', category: 'monster', name: 'Lv8', level: 8, atk: 3000, def: 2500 }
  ];
  resolvedMatch.players.ai.hand_count = 4;
  resolvedMatch.players.player.graveyard = [prevMatch.players.player.monster_zone[0]];
  resolvedMatch.players.ai.graveyard = [prevMatch.players.ai.monster_zone[0]];
  resolvedMatch.players.player.monster_zone[0] = summonedMe1;
  resolvedMatch.players.player.monster_zone[1] = summonedMe2;
  resolvedMatch.players.ai.monster_zone[0] = summonedOpp1;
  resolvedMatch.last_cyber_jar_events = [{
    seq: 1,
    player: 'player',
    drawn_counts: { player: 5, ai: 5 },
    summons: [
      { player: 'player', zone_index: 0, instance_id: 'me-lv3', card: summonedMe1 },
      { player: 'player', zone_index: 1, instance_id: 'me-lv4', card: summonedMe2 },
      { player: 'ai', zone_index: 0, instance_id: 'opp-lv2', card: summonedOpp1 }
    ]
  }];

  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);
  const plan = buildCyberJarPresentationStages(previousGame, resolvedGame, 0);
  assert.ok(plan);
  assert.equal(plan.maxDrawnCount, 5);
  assert.equal(plan.preDrawGame.hand.me.length, 1);
  assert.equal(plan.preDrawGame.deck.me.length, 10);
  assert.equal(plan.preDrawGame.field.me.mon[0], null);
  assert.equal(plan.preDrawGame.field.opp.mon[0], null);

  assert.equal(plan.drawStage.hand.me.length, 6);
  assert.equal(plan.drawStage.hand.opp.length, 5);
  assert.equal(plan.drawStage.deck.me.length, 5);
  assert.equal(plan.drawStage.deck.opp.length, 5);

  assert.equal(plan.summonStages.length, 3);
  assert.equal(plan.summonStages[0].field.me.mon[0].instance_id, 'me-lv3');
  assert.equal(plan.summonStages[0].field.me.mon[0].position, 'defense');
  assert.equal(plan.summonStages[0].field.me.mon[0].faceDown, false);
  assert.match(plan.summonStages[0].field.me.mon[0]._motion, /-summon$/);
  assert.equal(plan.summonStages[0].field.me.mon[1], null);
  assert.equal(plan.summonStages[0].hand.me.length, 5);
  assert.equal(plan.summonStages[1].field.me.mon[0]._motion, undefined);
  assert.equal(plan.summonStages[1].field.me.mon[1].instance_id, 'me-lv4');
  assert.match(plan.summonStages[1].field.me.mon[1]._motion, /-summon$/);
  assert.equal(plan.summonStages[1].field.opp.mon[0], null);
  assert.equal(plan.summonStages[1].hand.me.length, 4);
  assert.equal(plan.summonStages[2].field.me.mon[1]._motion, undefined);
  assert.equal(plan.summonStages[2].field.opp.mon[0].instance_id, 'opp-lv2');
  assert.match(plan.summonStages[2].field.opp.mon[0]._motion, /-summon$/);
  assert.equal(plan.summonStages[2].hand.opp.length, 4);
  assert.equal(plan.settledGame.field.me.mon[0]._motion, undefined);
  assert.equal(plan.settledGame.field.me.mon[1]._motion, undefined);
  assert.equal(plan.settledGame.field.opp.mon[0]._motion, undefined);
  assert.equal(plan.settledGame.hand.me.every((card) => card._motion == null), true);
});

test('places AI source Spell/Trap last in destroyed field cards even when AI cards entered GY first', () => {
  const prevMatch = matchFixture();
  const aiSourceSpell = {
    instance_id: 'ai-heavy-storm',
    card_id: 's-heavy-storm',
    category: 'spell',
    name: 'Bão Lớn',
    face_down: false
  };
  const aiDestroyedSetTrap = {
    instance_id: 'ai-set-trap',
    card_id: 't-mirror-force',
    category: 'trap',
    name: 'Lực Lượng Phản Hồi',
    face_down: true
  };
  const playerSetTrap = {
    instance_id: 'me-set-trap',
    card_id: 't-soul-shield',
    category: 'trap',
    name: 'Khiên Linh Hồn',
    face_down: true
  };
  prevMatch.players.ai.spell_trap_zone[0] = aiDestroyedSetTrap;
  prevMatch.players.ai.spell_trap_zone[1] = aiSourceSpell;
  prevMatch.players.player.spell_trap_zone[0] = playerSetTrap;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture();
  nextMatch.players.ai.graveyard = [aiDestroyedSetTrap, aiSourceSpell];
  nextMatch.players.player.graveyard = [playerSetTrap];
  const stageGame = mapDuelMatch(nextMatch, previousGame);

  const activated = getAiActivatedSpellTrap(previousGame, stageGame);
  assert.equal(activated?.card?.instance_id, 'ai-heavy-storm');

  const destroyed = getAiDestroyedFieldCards(previousGame, stageGame);
  assert.deepEqual(
    destroyed.map((entry) => entry.instanceId),
    ['ai-set-trap', 'me-set-trap', 'ai-heavy-storm']
  );
});

test('places Cyber Jar first ahead of opponent monsters in AI destruction order', () => {
  const prevMatch = matchFixture();
  const oppMonster1 = { instance_id: 'opp-m1', card_id: 'm-beaver', category: 'monster', name: 'M1' };
  const oppMonster2 = { instance_id: 'opp-m2', card_id: 'm-giant', category: 'monster', name: 'M2' };
  const playerCyberJar = { instance_id: 'me-cj', card_id: 'm-cyber-jar', category: 'monster', name: 'Bình Cyber', face_down: true };
  prevMatch.players.ai.monster_zone[0] = oppMonster1;
  prevMatch.players.ai.monster_zone[1] = oppMonster2;
  prevMatch.players.player.monster_zone[0] = playerCyberJar;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture();
  nextMatch.players.ai.graveyard = [oppMonster1, oppMonster2];
  nextMatch.players.player.graveyard = [playerCyberJar];
  const stageGame = mapDuelMatch(nextMatch, previousGame);

  const destroyed = getAiDestroyedFieldCards(previousGame, stageGame);
  assert.deepEqual(
    destroyed.map((entry) => entry.instanceId),
    ['me-cj', 'opp-m1', 'opp-m2']
  );
});

test('maps last_catapult_fireballs into lastCatapultFireballs', () => {
  const match = matchFixture();
  match.last_catapult_fireballs = [
    {
      seq: 2,
      player: 'player',
      source_instance_id: 'turtle-1',
      damage: 900
    }
  ];

  const game = mapDuelMatch(match);
  assert.deepEqual(game.lastCatapultFireballs, [
    {
      seq: 2,
      side: 'me',
      sourceInstanceId: 'turtle-1',
      damage: 900
    }
  ]);
});

test('stages player face-down set monster on field before AI Trap Hole flips', () => {
  const prevMatch = matchFixture();
  const setMonster = {
    instance_id: 'me-mon-1',
    card_id: 'm-beaver',
    category: 'monster',
    name: 'Beaver',
    atk: 400,
    def: 1200
  };
  const aiTrapHole = {
    instance_id: 'ai-trap-hole',
    card_id: 't-trap-hole',
    category: 'trap',
    name: 'Hầm Bẫy',
    face_down: true
  };
  prevMatch.players.player.hand = [setMonster];
  prevMatch.players.ai.spell_trap_zone[0] = aiTrapHole;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture();
  nextMatch.players.player.hand = [];
  nextMatch.players.player.monster_zone[0] = {
    ...setMonster,
    face_down: true,
    position: 'defense'
  };
  nextMatch.players.ai.spell_trap_zone[0] = {
    ...aiTrapHole,
    face_down: false
  };
  nextMatch.chain = {
    status: 'open',
    priority_player: 'player',
    links: [
      {
        player: 'ai',
        source_instance_id: 'ai-trap-hole',
        card_id: 't-trap-hole',
        effect_id: 'activate'
      }
    ]
  };

  const staged = stagePlayerSummonBeforeTrapHole(previousGame, nextMatch);
  assert.ok(staged);
  assert.equal(staged.field.me.mon[0]?.instance_id, 'me-mon-1');
  assert.equal(staged.field.me.mon[0]?.faceDown, true);
  assert.equal(staged.field.opp.st[0]?.faceDown, true);
  assert.equal(staged.chain.status, 'closed');
});

test('destroys negated Trap Hole before counter trap source in AI destruction order', () => {
  const prevMatch = matchFixture();
  const playerTrapHole = {
    instance_id: 'me-trap-hole',
    card_id: 't-trap-hole',
    category: 'trap',
    name: 'Hầm Bẫy',
    face_down: false
  };
  const aiSevenTools = {
    instance_id: 'ai-seven-tools',
    card_id: 't-seven-tools-of-the-bandit',
    category: 'trap',
    name: 'Bảy Món Đồ',
    face_down: false
  };
  prevMatch.players.player.spell_trap_zone[0] = playerTrapHole;
  prevMatch.players.ai.spell_trap_zone[0] = aiSevenTools;
  prevMatch.chain = {
    status: 'open',
    priority_player: 'player',
    links: [
      { player: 'player', source_instance_id: 'me-trap-hole', card_id: 't-trap-hole', effect_id: 'activate' },
      { player: 'ai', source_instance_id: 'ai-seven-tools', card_id: 't-seven-tools-of-the-bandit', effect_id: 'activate' }
    ]
  };
  const previousGame = mapDuelMatch(prevMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.graveyard = [playerTrapHole];
  resolvedMatch.players.ai.graveyard = [aiSevenTools];
  const stageGame = mapDuelMatch(resolvedMatch, previousGame);

  const destroyed = getAiDestroyedFieldCards(previousGame, stageGame);
  assert.deepEqual(
    destroyed.map((entry) => entry.instanceId),
    ['me-trap-hole', 'ai-seven-tools']
  );
});

test('keeps tributed Kuriboh Tokens on field during sequential destruction stage before summon', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone[0] = {
    instance_id: 'me-mon-0',
    card_id: 'm-tribute',
    category: 'monster',
    name: 'Tribute Monster',
    face_down: false
  };
  previousMatch.players.player.monster_zone[1] = {
    instance_id: 'player:kuriboh-token-1',
    card_id: 'token-kuriboh',
    category: 'monster',
    name: 'Kuriboh Token',
    face_down: false
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = JSON.parse(JSON.stringify(previousMatch));
  resolvedMatch.players.player.monster_zone[0] = {
    instance_id: 'me-boss-1',
    card_id: 'm-blue-eyes',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    face_down: false,
    position: 'attack',
    summon_method: 'tribute'
  };
  resolvedMatch.players.player.monster_zone[1] = null;
  resolvedMatch.players.player.graveyard = [previousMatch.players.player.monster_zone[0]];
  const resolvedGame = mapDuelMatch(resolvedMatch, previousGame);

  const summonStage = stageMonsterSummonResolution(previousGame, resolvedGame, {
    includeFaceDown: true
  });
  const destructionStage = stageFieldDestructionResolution(previousGame, summonStage);

  assert.ok(summonStage);
  assert.ok(destructionStage);
  assert.equal(destructionStage.field.me.mon[0]?.instance_id, 'me-mon-0');
  assert.equal(destructionStage.field.me.mon[1]?.instance_id, 'player:kuriboh-token-1');

  const aiPrevMatch = matchFixture();
  aiPrevMatch.players.ai.monster_zone[0] = {
    instance_id: 'ai:kuriboh-token-0',
    card_id: 'token-kuriboh',
    category: 'monster',
    name: 'Kuriboh Token',
    face_down: false
  };
  const aiPrevGame = mapDuelMatch(aiPrevMatch);
  const aiResolvedMatch = JSON.parse(JSON.stringify(aiPrevMatch));
  aiResolvedMatch.players.ai.monster_zone[0] = {
    instance_id: 'ai-summoned-skull',
    card_id: 'm-summoned-skull',
    category: 'monster',
    name: 'Triệu Hồi Hộp Sọ',
    face_down: false,
    position: 'attack',
    summon_method: 'tribute'
  };
  const aiResolvedGame = mapDuelMatch(aiResolvedMatch, aiPrevGame);

  assert.deepEqual(
    getAiDestroyedFieldCards(aiPrevGame, aiResolvedGame).map((entry) => entry.instanceId),
    ['ai:kuriboh-token-0']
  );
  const aiSummonStage = stageMonsterSummonResolution(aiPrevGame, aiResolvedGame, {
    includeFaceDown: true
  });
  const aiDestructionStage = stageFieldDestructionResolution(aiPrevGame, aiSummonStage);
  assert.equal(aiDestructionStage.field.opp.mon[0]?.instance_id, 'ai:kuriboh-token-0');
});

test('maps Scrap-Iron Scarecrow trigger events for frontend flip and chain sequence', () => {
  const match = matchFixture();
  match.last_scarecrow_events = [
    {
      seq: 1,
      trap_player: 'player',
      trap_zone_index: 2,
      trap_instance_id: 'scarecrow-1',
      trap_card_id: 't-scrap-iron-scarecrow',
      trap_card: {
        instance_id: 'scarecrow-1',
        card_id: 't-scrap-iron-scarecrow',
        category: 'trap',
        name: 'Bù Nhìn Sắt Phế Liệu',
        face_down: false
      },
      attacker_player: 'ai',
      attacker_instance_id: 'ai-attacker-1',
      defender_instance_id: 'field-1'
    }
  ];
  const game = mapDuelMatch(match);
  assert.equal(game.lastScarecrowEvents.length, 1);
  assert.deepEqual(game.lastScarecrowEvents[0], {
    seq: 1,
    trapSide: 'me',
    trapZoneIndex: 2,
    trapInstanceId: 'scarecrow-1',
    trapCardId: 't-scrap-iron-scarecrow',
    trapCard: game.lastScarecrowEvents[0].trapCard,
    attackerSide: 'opp',
    attackerInstanceId: 'ai-attacker-1',
    defenderInstanceId: 'field-1'
  });
  assert.equal(game.lastScarecrowEvents[0].trapCard.faceDown, false);
});

test('maps extra_deck_count into extraDeck placeholders when extra_deck array is omitted', () => {
  const match = matchFixture();
  match.players.player.extra_deck_count = 0;
  match.players.ai.extra_deck_count = 5;
  delete match.players.player.extra_deck;
  delete match.players.ai.extra_deck;

  const game = mapDuelMatch(match);
  assert.equal(game.extraDeck.me.length, 0);
  assert.equal(game.extraDeck.opp.length, 5);
  assert.equal(game.extraDeck.opp[0]?.faceDown, true);
});

test('flips zones, chain priority, battle attacker, and abandon state for PvP viewer_side ai', () => {
  const match = matchFixture();
  match.mode = 'pvp';
  match.viewer_side = 'ai';
  match.turn = 1;
  match.version = 7;
  match.turn_player = 'ai';
  match.first_player = 'ai';
  match.winner = 'ai';
  match.abandon_by = 'player';
  match.players.player.player_name = 'Chủ Phòng';
  match.players.player.selected_character_id = 'yugi-muto';
  match.players.player.hand = [];
  match.players.player.hand_count = 3;
  match.players.ai.player_name = 'Khách PvP';
  match.players.ai.selected_character_id = 'kaiba-seto';
  match.players.ai.hand = [
    { instance_id: 'p2-hand-1', card_id: 'm-vorse-raider', category: 'monster', name: 'Vorse Raider', atk: 1900, def: 1200, level: 4 }
  ];
  match.players.ai.hand_count = 1;
  match.chain = {
    status: 'open',
    priority_player: 'ai',
    links: [
      { player: 'player', source_instance_id: 'p1-mon-1', card_id: 's-pot-of-greed', effect_id: 'activate' },
      { player: 'ai', source_instance_id: 'p2-trap-1', card_id: 't-trap-hole', effect_id: 'activate' }
    ],
    response_options: []
  };
  match.pending_battle = {
    attacker_player: 'player',
    attacker_instance_id: 'p1-mon-1',
    defender_instance_id: 'p2-mon-1',
    awaiting_resolution: true,
    revealed_face_down: true
  };
  match.waiting_for_opponent_decision = { player: 'player', type: 'select_graveyard_card' };

  const merged = mergeDuelPlayerProfile(match, {
    player_name: 'Khách PvP Mới',
    selected_character_id: 'marik-ishtar'
  });
  assert.equal(merged.players.ai.player_name, 'Khách PvP Mới');
  assert.equal(merged.players.player.player_name, 'Chủ Phòng');

  const game = mapDuelMatch(merged);
  assert.equal(game.mode, 'pvp');
  assert.equal(game.viewerSide, 'ai');
  assert.equal(game.version, 7);
  assert.equal(game.profile.me.name, 'Khách PvP Mới');
  assert.equal(game.profile.me.selectedCharacterId, 'marik-ishtar');
  assert.equal(game.profile.opp.name, 'Chủ Phòng');
  assert.equal(game.profile.opp.selectedCharacterId, 'yugi-muto');
  assert.equal(game.turn, 'me');
  assert.equal(game.firstTurn, true);
  assert.equal(game.winner, 'me');
  assert.equal(game.abandonBy, 'opp');
  assert.equal(game.hand.me.length, 1);
  assert.equal(game.hand.me[0].instance_id, 'p2-hand-1');
  assert.equal(game.hand.opp.length, 3);
  assert.equal(game.chain.priority_player, 'player');
  assert.equal(game.chain.links[0].player, 'ai');
  assert.equal(game.chain.links[1].player, 'player');
  assert.equal(game.pendingBattleAttackerSide, 'opp');
  assert.equal(game.waitingForOpponentDecision?.player, 'opp');
});

test('createPvpPollStages skips prior action stages when match ends by abandon', () => {
  const prevMatch = matchFixture({ version: 4 });
  const previousGame = mapDuelMatch(prevMatch);
  const summonMatch = matchFixture({ version: 5 });
  const abandonMatch = matchFixture({
    version: 6,
    over: true,
    winner: 'player',
    abandon_by: 'ai'
  });

  const plan = createPvpPollStages(
    previousGame,
    [
      { version: 5, actor_side: 'opp', action_type: 'summon', match: summonMatch },
      { version: 6, actor_side: 'opp', action_type: 'abandon', match: abandonMatch }
    ],
    abandonMatch,
    4
  );

  assert.equal(plan.incomingVersion, 6);
  assert.deepEqual(plan.actionStages, []);
  assert.equal(plan.finalGame.over, true);
  assert.equal(plan.finalGame.abandonBy, 'opp');
});

test('stagePlayerSummonBeforeTrapHole stages closed-chain PvP summon before Trap Hole', () => {
  const prevMatch = matchFixture();
  const summonedCard = {
    instance_id: 'me-time-wizard-1',
    card_id: 'm-time-wizard',
    category: 'monster',
    name: 'Phù Thủy Thời Gian',
    atk: 500,
    def: 400,
    level: 2,
    owner: 'player'
  };
  prevMatch.players.player.hand = [summonedCard];
  prevMatch.players.ai.spell_trap_zone[1] = {
    instance_id: 'opp-th-1',
    card_id: 't-trap-hole',
    category: 'trap',
    name: 'Hầm Bẫy',
    face_down: true,
    owner: 'ai'
  };
  const previousGame = mapDuelMatch(prevMatch);

  const afterMatch = matchFixture({
    chain: { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 }
  });
  afterMatch.players.player.hand = [];
  afterMatch.players.player.graveyard = [summonedCard];
  afterMatch.players.ai.graveyard = [{
    instance_id: 'opp-th-1',
    card_id: 't-trap-hole',
    category: 'trap',
    name: 'Hầm Bẫy',
    face_down: false,
    owner: 'ai'
  }];

  const staged = stagePlayerSummonBeforeTrapHole(previousGame, afterMatch, {
    type: 'summon',
    instance_id: 'me-time-wizard-1',
    zone_index: 2,
    position: 'attack'
  });

  assert.ok(staged);
  assert.equal(staged.field.me.mon[2]?.instance_id, 'me-time-wizard-1');
  assert.equal(staged.field.opp.st[1]?.instance_id, 'opp-th-1');
  assert.equal(staged.field.opp.st[1]?.faceDown, true);
  assert.equal(staged.grave.me.length, 0);
});

test('holds milled opponent deck cards after Needle Worm enters graveyard and steps them one by one', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.monster_zone[2] = {
    instance_id: 'me-needle-worm',
    card_id: 'm-needle-worm',
    category: 'monster',
    name: 'Sâu Ăn Lá',
    atk: 750,
    def: 600,
    level: 2
  };
  previousMatch.players.ai.deck_count = 10;
  previousMatch.players.ai.graveyard = [];
  const previousGame = mapDuelMatch(previousMatch);

  const milledCards = [1, 2, 3, 4, 5].map((num) => ({
    instance_id: `opp-mill-${num}`,
    card_id: `m-card-${num}`,
    category: 'monster',
    name: `Milled ${num}`,
    atk: 1000,
    def: 1000,
    level: 3
  }));
  const nextMatch = matchFixture();
  nextMatch.players.player.monster_zone[2] = null;
  nextMatch.players.player.graveyard = [previousMatch.players.player.monster_zone[2]];
  nextMatch.players.ai.deck_count = 5;
  nextMatch.players.ai.graveyard = milledCards;
  const nextGame = mapDuelMatch(nextMatch, previousGame);

  const events = getMillEventsBetweenStages(previousGame, nextGame);
  assert.equal(events.length, 1);
  assert.equal(events[0].side, 'opp');
  assert.equal(events[0].cards.length, 5);

  const { stagedGame } = holdMilledCardsForStaging(previousGame, nextGame);
  // Sâu Kim (Needle Worm) từ sân đã nằm trong Mộ chủ sở hữu; các lá của đối thủ bị đẩy vào Mộ được giữ lại trước khi diễn hoạt
  assert.equal(stagedGame.grave.me.length, 1);
  assert.equal(stagedGame.grave.me[0].instance_id, 'me-needle-worm');
  assert.equal(stagedGame.grave.opp.length, 0);
  assert.equal(stagedGame.deck.opp.length, 10);

  let stepped = stagedGame;
  events[0].cards.forEach((card, index) => {
    stepped = applySingleMilledCard(stepped, nextGame, 'opp', card);
    assert.equal(stepped.grave.opp.length, index + 1);
    assert.equal(stepped.grave.opp[stepped.grave.opp.length - 1].instance_id, card.instance_id);
    assert.equal(stepped.deck.opp.length, 10 - (index + 1));
  });
});

test('normalizes temporary_control return_to relative to viewer_side in PvP', () => {
  const prevMatch = matchFixture();
  prevMatch.mode = 'pvp';
  prevMatch.viewer_side = 'ai';
  prevMatch.players.player.monster_zone[0] = {
    instance_id: 'p1-be',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh'
  };
  const prevGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture();
  nextMatch.mode = 'pvp';
  nextMatch.viewer_side = 'ai';
  nextMatch.players.player.monster_zone[0] = null;
  nextMatch.players.ai.monster_zone[1] = {
    instance_id: 'p1-be',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    temporary_control: { return_to: 'player', expires_turn: 2 }
  };
  const nextGame = mapDuelMatch(nextMatch, prevGame);

  assert.equal(nextGame.field.me.mon[1].temporary_control.return_to, 'opp');
  const transfers = getTemporaryControlTransfers(prevGame, nextGame);
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0].fromSide, 'opp');
  assert.equal(transfers[0].toSide, 'me');
});

test('createPvpPollStages maps opponent attack, pass_chain resolution, and rejects stale versions', () => {
  const baseMatch = matchFixture();
  baseMatch.mode = 'pvp';
  baseMatch.version = 5;
  const baseGame = mapDuelMatch(baseMatch);

  const staleMatch = { ...matchFixture(), mode: 'pvp', version: 5 };
  assert.equal(createPvpPollStages(baseGame, [], staleMatch, 5), null);

  const attackOpenMatch = {
    ...matchFixture(),
    mode: 'pvp',
    version: 6,
    pending_battle: {
      attacker_player: 'ai',
      attacker_instance_id: 'opp-mon-1',
      defender_instance_id: 'me-mon-1',
      awaiting_resolution: false
    },
    chain: { status: 'open', links: [], priority_player: 'player', consecutive_passes: 0 }
  };
  const battleClosedMatch = {
    ...matchFixture(),
    mode: 'pvp',
    version: 7,
    pending_battle: null,
    chain: { status: 'closed', links: [], priority_player: null, consecutive_passes: 0 }
  };
  const plan = createPvpPollStages(
    baseGame,
    [
      {
        version: 6,
        actor_side: 'opp',
        action_type: 'attack',
        attacker_instance_id: 'opp-mon-1',
        defender_instance_id: 'me-mon-1',
        match: attackOpenMatch
      },
      {
        version: 7,
        actor_side: 'opp',
        action_type: 'resolve_battle',
        attacker_instance_id: 'opp-mon-1',
        defender_instance_id: 'me-mon-1',
        match: battleClosedMatch
      }
    ],
    battleClosedMatch,
    5
  );
  assert.equal(plan.incomingVersion, 7);
  assert.equal(plan.actionStages.length, 2);
  assert.equal(plan.actionStages[0].type, 'attack');
  assert.equal(plan.actionStages[0].attackerInstanceId, 'opp-mon-1');
  assert.equal(plan.actionStages[1].type, 'attack_result');
  assert.equal(plan.actionStages[1].defenderInstanceId, 'me-mon-1');
});

test('getAiDestroyedFieldCards detects banished field monsters and createPvpPollStages handles draw & ordeal', () => {
  const prevMatch = matchFixture();
  prevMatch.players.player.monster_zone[0] = {
    instance_id: 'me-mon-banished',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh'
  };
  const nextMatch = matchFixture();
  nextMatch.players.player.banished = [{
    instance_id: 'me-mon-banished',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh'
  }];
  const prevGame = mapDuelMatch(prevMatch);
  const nextGame = mapDuelMatch(nextMatch, prevGame);
  const destroyed = getAiDestroyedFieldCards(prevGame, nextGame);
  assert.equal(destroyed.length, 1);
  assert.equal(destroyed[0].instanceId, 'me-mon-banished');

  const drawPlan = createPvpPollStages(
    prevGame,
    [{ version: 2, actor_side: 'opp', action_type: 'draw', match: { ...prevMatch, version: 2 } }],
    { ...prevMatch, version: 2 },
    1
  );
  assert.equal(drawPlan.actionStages[0].type, 'draw');

  const withBattlePrev = mapDuelMatch({
    ...prevMatch,
    version: 3,
    pending_battle: { attacker_player: 'ai', attacker_instance_id: 'att-1', defender_instance_id: 'def-1' }
  });
  const ordealPlan = createPvpPollStages(
    withBattlePrev,
    [{ version: 4, actor_side: 'opp', action_type: 'complete_ordeal_traveler_guess', attacker_instance_id: 'att-1', defender_instance_id: 'def-1', match: { ...prevMatch, version: 4, pending_battle: null, chain: { status: 'closed', links: [] } } }],
    { ...prevMatch, version: 4, pending_battle: null, chain: { status: 'closed', links: [] } },
    3
  );
  assert.equal(ordealPlan.actionStages[0].type, 'attack_result');
});

test('applyOppHandDrawMotions, field-set Reload, and opponent control spell staging work symmetrically in PvP', () => {
  const prevMatch = matchFixture();
  prevMatch.players.ai.hand_count = 3;
  prevMatch.players.ai.deck_count = 20;
  const prevGame = mapDuelMatch(prevMatch);
  const nextMatch = matchFixture();
  nextMatch.players.ai.hand_count = 4;
  nextMatch.players.ai.deck_count = 18;
  const nextGame = mapDuelMatch(nextMatch, prevGame);

  const drawnOpp = applyOppHandDrawMotions(nextGame, 2);
  assert.equal(Boolean(drawnOpp.hand.opp[0]._motion), false);
  assert.equal(Boolean(drawnOpp.hand.opp[1]._motion), false);
  assert.ok(drawnOpp.hand.opp[2]._motion.endsWith('-draw'));
  assert.ok(drawnOpp.hand.opp[3]._motion.endsWith('-draw'));

  const reloadFromField = stageAiReloadResolution(prevGame, mapDuelMatch(prevMatch), null);
  assert.equal(reloadFromField.returnedCount, 3);
  assert.equal(reloadFromField.drawnCount, 3);

  const ctrlPrevMatch = matchFixture();
  ctrlPrevMatch.players.player.monster_zone[0] = {
    instance_id: 'stolen-mon',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh'
  };
  ctrlPrevMatch.players.ai.spell_trap_zone[0] = {
    instance_id: 'opp-brain-ctrl',
    card_id: 's-brain-control',
    category: 'spell',
    face_down: false
  };
  const ctrlNextMatch = matchFixture();
  ctrlNextMatch.players.ai.monster_zone[0] = {
    instance_id: 'stolen-mon',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    temporary_control: { return_to: 'player', expires_turn: 2 }
  };
  ctrlNextMatch.players.ai.graveyard = [{
    instance_id: 'opp-brain-ctrl',
    card_id: 's-brain-control',
    category: 'spell'
  }];
  const ctrlPrevGame = mapDuelMatch(ctrlPrevMatch);
  const ctrlNextGame = mapDuelMatch(ctrlNextMatch, ctrlPrevGame);
  const ctrlStaged = stageTemporaryControlTransfers(ctrlPrevGame, ctrlNextGame);
  assert.equal(ctrlStaged.stageGame.field.opp.st[0].instance_id, 'opp-brain-ctrl');
  assert.equal(ctrlStaged.stageGame.grave.opp.length, 0);
});

test('mapDuelMatch normalizes Kuriboh shield, Spell Counter, and Monster Reborn events for viewer perspective', () => {
  const match = matchFixture();
  match.viewer_side = 'ai';
  match.kuriboh_life_shield = { player: 2, ai: 1 };
  match.players.ai.monster_zone[0] = {
    instance_id: 'white-1',
    card_id: 'm-skilled-white-magician',
    category: 'monster',
    spell_counters: 2,
    summon_seq: 4
  };
  match.last_kuriboh_life_shield_events = [{
    seq: 3,
    player: 'ai',
    kuriboh_instance_id: 'k-1',
    zone_index: 1,
    shield_count: 1
  }];
  match.last_life_shield_break_events = [{ seq: 4, player: 'player', remaining_count: 1 }];
  match.last_spell_counter_events = [{
    seq: 5,
    player: 'ai',
    card_id: 'm-skilled-white-magician',
    source_instance_id: 'white-1',
    zone_index: 0,
    count: 2,
    triggered_summon: false
  }];
  match.last_reborn_events = [{
    seq: 6,
    player: 'ai',
    source_instance_id: 'reborn-1',
    source_card_id: 's-monster-reborn',
    target_instance_id: 'be-1',
    grave_owner: 'player',
    zone_index: 2
  }];

  const mapped = mapDuelMatch(match);
  assert.deepEqual(mapped.kuribohLifeShield, { me: 1, opp: 2 });
  assert.equal(mapped.field.me.mon[0].spellCounters, 2);
  assert.equal(mapped.field.me.mon[0].summonSeq, 4);
  assert.equal(mapped.lastKuribohLifeShieldEvents[0].side, 'me');
  assert.equal(mapped.lastKuribohLifeShieldEvents[0].instanceId, 'k-1');
  assert.equal(mapped.lastKuribohLifeShieldEvents[0].count, 1);
  assert.equal(mapped.lastLifeShieldBreakEvents[0].side, 'opp');
  assert.equal(mapped.lastSpellCounterEvents[0].side, 'me');
  assert.equal(mapped.lastSpellCounterEvents[0].instanceId, 'white-1');
  assert.equal(mapped.lastRebornEvents[0].side, 'me');
  assert.equal(mapped.lastRebornEvents[0].sourceInstanceId, 'reborn-1');
  assert.equal(mapped.lastRebornEvents[0].graveSide, 'opp');
});

test('maps lastMobiusTriggers and holds destroyed opponent backrow and field spell until Mobius glow finishes', () => {
  const prevMatch = matchFixture();
  const oppSetTrap = {
    instance_id: 'opp-trap-1',
    face_down: true
  };
  const oppFieldSpell = {
    instance_id: 'opp-field-1',
    card_id: 's-field-spell',
    category: 'spell',
    name: 'Phép Môi Trường',
    face_down: false
  };
  prevMatch.players.ai.spell_trap_zone[2] = oppSetTrap;
  prevMatch.players.ai.field_zone = [oppFieldSpell];
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2 });
  nextMatch.players.player.monster_zone[0] = {
    instance_id: 'mobius-1',
    card_id: 'm-mobius-the-frost-monarch',
    category: 'monster',
    name: 'Monarch Băng Giá',
    face_down: false,
    position: 'attack'
  };
  nextMatch.players.ai.graveyard = [
    { ...oppSetTrap, card_id: 't-mirror-force', category: 'trap', name: 'Lực Phản Chiếu', face_down: false },
    oppFieldSpell
  ];
  nextMatch.last_mobius_triggers = [{
    seq: 1,
    player: 'player',
    source_instance_id: 'mobius-1',
    source_zone_index: 0,
    targets: [
      {
        target_player: 'ai',
        target_zone: 'spell_trap_zone',
        target_zone_index: 2,
        target_instance_id: 'opp-trap-1',
        destroyed: true
      },
      {
        target_player: 'ai',
        target_zone: 'field_zone',
        target_zone_index: 0,
        target_instance_id: 'opp-field-1',
        destroyed: true
      }
    ]
  }];

  const resolvedGame = mapDuelMatch(nextMatch, previousGame);
  assert.equal(resolvedGame.lastMobiusTriggers.length, 1);
  assert.equal(resolvedGame.lastMobiusTriggers[0].targets[1].targetZone, 'fieldZone');

  const staged = stageMobiusPreTriggerResolution(previousGame, resolvedGame, 0);
  assert.ok(staged);
  assert.equal(staged.field.me.mon[0]?.instance_id, 'mobius-1');
  assert.equal(staged.field.opp.st[2]?.instance_id, 'opp-trap-1');
  assert.equal(staged.field.opp.st[2]?.faceDown, true);
  assert.equal(staged.field.opp.fieldZone[0]?.instance_id, 'opp-field-1');
  assert.equal(staged.grave.opp.length, 0);
});

test('stageBlackLusterPreTriggerResolution holds banished opponent monster on field for animation', () => {
  const prevMatch = matchFixture({ version: 1 });
  const oppMonster = {
    instance_id: 'opp-mon-1',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    face_down: true,
    position: 'defense'
  };
  prevMatch.players.ai.monster_zone[1] = oppMonster;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2 });
  nextMatch.players.player.monster_zone[0] = {
    instance_id: 'bls-1',
    card_id: 'm-black-luster-soldier-envoy-of-the-beginning',
    category: 'monster',
    name: 'Chiến Binh Giáp Đen',
    face_down: false,
    position: 'attack'
  };
  nextMatch.players.ai.banished = [{ ...oppMonster, face_down: false }];
  nextMatch.last_black_luster_triggers = [{
    seq: 1,
    player: 'player',
    source_instance_id: 'bls-1',
    source_zone_index: 0,
    target_player: 'ai',
    target_zone_index: 1,
    target_instance_id: 'opp-mon-1',
    banished: true
  }];

  const resolvedGame = mapDuelMatch(nextMatch, previousGame);
  assert.equal(resolvedGame.lastBlackLusterTriggers.length, 1);
  assert.equal(resolvedGame.lastBlackLusterTriggers[0].banished, true);

  const staged = stageBlackLusterPreTriggerResolution(previousGame, resolvedGame, 0);
  assert.ok(staged);
  assert.equal(staged.field.opp.mon[1]?.instance_id, 'opp-mon-1');
  assert.equal(staged.banished.opp.length, 0);
});

test('stageChaosEmperorPreTriggerResolution holds wiped field, fieldZone, hand cards, and LP for sequential shatter', () => {
  const prevMatch = matchFixture({ version: 1 });
  prevMatch.players.player.lp = 8000;
  prevMatch.players.ai.lp = 8000;
  const cedCard = {
    instance_id: 'ced-1',
    card_id: 'm-chaos-emperor-dragon-envoy-of-the-end',
    category: 'monster',
    name: 'Chúa Rồng Hùng Mạnh',
    face_down: false,
    position: 'attack'
  };
  const oppHandCard = {
    instance_id: 'opp-hand-1',
    card_id: 's-pot-of-greed',
    category: 'spell',
    name: 'Hũ Tham Lam',
    face_down: false
  };
  const oppFieldSpell = {
    instance_id: 'opp-field-1',
    card_id: 'f-umi',
    category: 'spell',
    name: 'Đại Dương',
    face_down: false
  };
  prevMatch.players.player.monster_zone[0] = cedCard;
  prevMatch.players.ai.hand_count = 1;
  prevMatch.players.ai.hand = [oppHandCard];
  prevMatch.players.ai.field_zone = [oppFieldSpell];
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2 });
  nextMatch.players.player.monster_zone[0] = null;
  nextMatch.players.ai.hand_count = 0;
  nextMatch.players.ai.hand = [];
  nextMatch.players.ai.field_zone = [null];
  nextMatch.players.player.lp = 7000;
  nextMatch.players.ai.lp = 7400;
  nextMatch.players.player.graveyard = [cedCard];
  nextMatch.players.ai.graveyard = [oppFieldSpell, oppHandCard];
  nextMatch.last_chaos_emperor_triggers = [{
    seq: 1,
    player: 'player',
    source_instance_id: 'ced-1',
    source_zone_index: 0,
    targets: [
      { target_player: 'ai', target_zone: 'field_zone', target_zone_index: 0, target_instance_id: 'opp-field-1', sent: true },
      { target_player: 'player', target_zone: 'monster_zone', target_zone_index: 0, target_instance_id: 'ced-1', sent: true },
      { target_player: 'ai', target_zone: 'hand', target_zone_index: 0, target_instance_id: 'opp-hand-1', sent: true }
    ]
  }];

  const resolvedGame = mapDuelMatch(nextMatch, previousGame);
  assert.equal(resolvedGame.lastChaosEmperorTriggers.length, 1);

  const staged = stageChaosEmperorPreTriggerResolution(previousGame, resolvedGame, 0);
  assert.ok(staged);
  assert.equal(staged.lp.me, 7000);
  assert.equal(staged.lp.opp, 8000);
  assert.equal(staged.field.me.mon[0]?.instance_id, 'ced-1');
  assert.equal(staged.field.opp.fieldZone[0]?.instance_id, 'opp-field-1');
  assert.equal(staged.hand.opp.length, 1);
  assert.equal(staged.grave.me.length, 0);
  assert.equal(staged.grave.opp.length, 0);
});

test('mapDuelMatch and stageRingOfDefensePreTriggerResolution hold Ring of Defense face-down until damage impact', () => {
  const ringCard = {
    instance_id: 'ring-1',
    card_id: 's-ring-of-defense',
    category: 'spell',
    spell_type: 'Tức Thời',
    name: 'Vòng Tròn Phòng Thủ',
    face_down: true
  };
  const prevMatch = matchFixture({ version: 1, turn: 2, turn_player: 'ai', phase: 'battle' });
  prevMatch.players.player.spell_trap_zone[1] = ringCard;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2, turn: 2, turn_player: 'ai', phase: 'battle' });
  nextMatch.players.player.lp = 8000;
  nextMatch.players.player.spell_trap_zone[1] = null;
  nextMatch.players.player.graveyard = [{ ...ringCard, face_down: false }];
  nextMatch.last_ring_of_defense_events = [{
    seq: 1,
    player: 'player',
    source_instance_id: 'ring-1',
    zone_index: 1,
    negated_damage: 1800,
    card: { ...ringCard, face_down: false }
  }];

  const resolvedGame = mapDuelMatch(nextMatch, previousGame);
  assert.equal(resolvedGame.lastRingOfDefenseEvents.length, 1);
  assert.equal(resolvedGame.lastRingOfDefenseEvents[0].negatedDamage, 1800);

  const staged = stageRingOfDefensePreTriggerResolution(previousGame, resolvedGame, 0);
  assert.ok(staged);
  assert.equal(staged.field.me.st[1]?.instance_id, 'ring-1');
  assert.equal(staged.field.me.st[1]?.faceDown, true);
  assert.equal(staged.grave.me.length, 0);

  assert.equal(stageRingOfDefensePreTriggerResolution(previousGame, resolvedGame, 1), null);
});

test('filterVisibleChainOptions excludes non-counter traps like t-skull-dice against opponent links', () => {
  const options = [
    { source_instance_id: 'skull-1', card_id: 't-skull-dice', effect_id: 'activate' },
    { source_instance_id: 'jam-1', card_id: 't-trap-jammer', effect_id: 'activate' },
    { source_instance_id: 'turtle-1', card_id: 'm-electromagnetic-turtle', effect_id: 'banish_end_battle' }
  ];
  const filteredAgainstOpp = filterVisibleChainOptions(
    options,
    [{ source_instance_id: 'mf-1', card_id: 't-mirror-force', player: 'ai' }],
    'ai'
  );
  assert.deepEqual(
    filteredAgainstOpp.map((opt) => opt.card_id),
    ['t-trap-jammer', 'm-electromagnetic-turtle']
  );

  // Khi không có mắt xích Chuỗi của đối thủ (ví dụ cửa sổ tấn công trực tiếp), giữ lại toàn bộ lựa chọn từ engine.
  assert.equal(filterVisibleChainOptions(options, [], 'ai').length, 3);
});

test('getPvpPollRetryDelayMs applies exponential backoff on repeated failures', () => {
  assert.equal(getPvpPollRetryDelayMs(0, false), 600);
  assert.equal(getPvpPollRetryDelayMs(0, true), 4500);
  assert.equal(getPvpPollRetryDelayMs(1, false), 1200);
  assert.equal(getPvpPollRetryDelayMs(2, false), 2400);
  assert.equal(getPvpPollRetryDelayMs(3, false), 4800);
  assert.equal(getPvpPollRetryDelayMs(4, false), 9600);
  assert.equal(getPvpPollRetryDelayMs(5, false), 10000);
});

test('createPvpPollStages forwards sourceInstanceId and targetInstanceIds for opponent targeted effects', () => {
  const prevMatch = matchFixture({ version: 1, turn: 2, turn_player: 'ai', phase: 'main1' });
  prevMatch.players.player.monster_zone[0] = {
    instance_id: 'my-mon-1',
    card_id: 'm-revival-jam',
    category: 'monster',
    name: 'Kị Sĩ Bàn Thạch',
    face_down: false
  };
  const nextMatch = matchFixture({ version: 2, turn: 2, turn_player: 'ai', phase: 'main1' });
  nextMatch.players.ai.monster_zone[0] = {
    instance_id: 'my-mon-1',
    card_id: 'm-revival-jam',
    category: 'monster',
    name: 'Kị Sĩ Bàn Thạch',
    face_down: false,
    temporary_control: { return_to: 'player', turn: 2 }
  };
  nextMatch.players.ai.graveyard = [{
    instance_id: 'opp-brain-1',
    card_id: 's-brain-control',
    category: 'spell',
    name: 'Tẩy Não'
  }];
  const plan = createPvpPollStages(
    mapDuelMatch(prevMatch),
    [{
      version: 2,
      actor_side: 'opp',
      action_type: 'activate_effect',
      source_instance_id: 'opp-brain-1',
      target_instance_ids: ['my-mon-1'],
      match: nextMatch
    }],
    nextMatch,
    1
  );
  assert.equal(plan.actionStages[0].sourceInstanceId, 'opp-brain-1');
  assert.deepEqual(plan.actionStages[0].targetInstanceIds, ['my-mon-1']);
});

test('stages s-mystical-space-typhoon on ST zone and holds target before destruction', () => {
  const previousMatch = matchFixture();
  previousMatch.players.player.hand = [{
    instance_id: 'mst-1',
    card_id: 's-mystical-space-typhoon',
    category: 'spell',
    spell_type: 'Tức Thời',
    name: 'Lốc Xoáy'
  }];
  previousMatch.players.ai.spell_trap_zone[1] = {
    instance_id: 'opp-trap-1',
    card_id: 't-mirror-force',
    category: 'trap',
    name: 'Gương Phản Chiếu',
    face_down: true
  };
  const previousGame = mapDuelMatch(previousMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.hand = [];
  resolvedMatch.players.player.hand_count = 0;
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'mst-1',
    card_id: 's-mystical-space-typhoon',
    category: 'spell',
    spell_type: 'Tức Thời',
    name: 'Lốc Xoáy'
  }];
  resolvedMatch.players.ai.graveyard = [{
    instance_id: 'opp-trap-1',
    card_id: 't-mirror-force',
    category: 'trap',
    name: 'Gương Phản Chiếu',
    face_down: false
  }];

  const activationStage = stageSpellTrapActivation(previousGame, resolvedMatch, {
    type: 'activate_effect',
    source_instance_id: 'mst-1',
    target_instance_ids: ['opp-trap-1'],
    zone_index: 2
  });
  assert.ok(activationStage);
  assert.equal(activationStage.field.me.st[2]?.instance_id, 'mst-1');
  assert.equal(activationStage.field.me.st[2]?.faceDown, false);
  assert.equal(activationStage.field.opp.st[1]?.instance_id, 'opp-trap-1');

  const resolvedGame = mapDuelMatch(resolvedMatch, activationStage);
  const destructionStage = stageFieldDestructionResolution(activationStage, resolvedGame);
  assert.ok(destructionStage);
  assert.equal(destructionStage.field.me.st[2]?.instance_id, 'mst-1');
  assert.equal(destructionStage.field.opp.st[1]?.instance_id, 'opp-trap-1');
});

test('stages set s-card-of-sanctity flip before draw and keeps it on ST zone during draw', () => {
  const prevMatch = matchFixture();
  prevMatch.players.player.hand = [{ instance_id: 'me-h1', card_id: 'm-1', category: 'monster', name: 'M1' }];
  prevMatch.players.player.hand_count = 1;
  prevMatch.players.player.deck_count = 20;
  prevMatch.players.player.spell_trap_zone[1] = {
    instance_id: 'sanctity-1',
    card_id: 's-card-of-sanctity',
    category: 'spell',
    name: 'Kho Báu Từ Thiên Đường',
    face_down: true
  };
  prevMatch.players.ai.hand_count = 2;
  prevMatch.players.ai.deck_count = 20;
  const previousGame = mapDuelMatch(prevMatch);

  const resolvedMatch = matchFixture();
  resolvedMatch.players.player.hand = [
    { instance_id: 'me-h1', card_id: 'm-1', category: 'monster', name: 'M1' },
    ...Array.from({ length: 5 }, (_, idx) => ({
      instance_id: `me-d-${idx}`,
      card_id: `m-d-${idx}`,
      category: 'monster',
      name: `Draw ${idx}`
    }))
  ];
  resolvedMatch.players.player.hand_count = 6;
  resolvedMatch.players.player.deck_count = 15;
  resolvedMatch.players.player.graveyard = [{
    instance_id: 'sanctity-1',
    card_id: 's-card-of-sanctity',
    category: 'spell',
    name: 'Kho Báu Từ Thiên Đường',
    face_down: false
  }];
  resolvedMatch.players.ai.hand_count = 6;
  resolvedMatch.players.ai.deck_count = 16;

  const activationStage = stageSpellTrapActivation(previousGame, resolvedMatch, {
    type: 'activate_effect',
    source_instance_id: 'sanctity-1'
  });
  assert.ok(activationStage);
  assert.equal(activationStage.field.me.st[1]?.instance_id, 'sanctity-1');
  assert.equal(activationStage.field.me.st[1]?.faceDown, false);
  assert.equal(activationStage.hand.me.length, 1);
  assert.equal(activationStage.hand.opp.length, 2);

  const resolvedGame = mapDuelMatch(resolvedMatch, activationStage);
  const drawStage = stagePotOfGreedResolution(activationStage, resolvedGame);
  assert.ok(drawStage);
  assert.equal(drawStage.field.me.st[1]?.instance_id, 'sanctity-1');
  assert.equal(drawStage.grave.me.some((c) => c.instance_id === 'sanctity-1'), false);
  assert.equal(drawStage.hand.me.length, 6);
  assert.equal(drawStage.hand.opp.length, 6);
});

test('didResolveMorphingJar suppresses false deck mill events when opp hidden hand discards and draws 5', () => {
  const prevMatch = matchFixture();
  prevMatch.players.player.monster_zone[0] = {
    instance_id: 'jar-1',
    card_id: 'm-morphing-jar',
    category: 'monster',
    name: 'Bình Biến Hóa',
    face_down: false,
    position: 'attack'
  };
  prevMatch.players.player.hand = [
    { instance_id: 'me-old-1', card_id: 's-1', category: 'spell', name: 'Old 1' }
  ];
  prevMatch.players.player.hand_count = 1;
  prevMatch.players.player.deck_count = 20;
  prevMatch.players.ai.hand_count = 3;
  prevMatch.players.ai.deck_count = 20;
  const prevGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture();
  nextMatch.players.player.graveyard = [
    { instance_id: 'jar-1', card_id: 'm-morphing-jar', category: 'monster', name: 'Bình Biến Hóa', face_down: false },
    { instance_id: 'me-old-1', card_id: 's-1', category: 'spell', name: 'Old 1' }
  ];
  nextMatch.players.player.hand = Array.from({ length: 5 }, (_, idx) => ({
    instance_id: `me-new-${idx}`,
    card_id: `m-new-${idx}`,
    category: 'monster',
    name: `New ${idx}`
  }));
  nextMatch.players.player.hand_count = 5;
  nextMatch.players.player.deck_count = 15;
  nextMatch.players.ai.graveyard = [
    { instance_id: 'opp-old-1', card_id: 'm-o1', category: 'monster', name: 'Opp Old 1' },
    { instance_id: 'opp-old-2', card_id: 'm-o2', category: 'monster', name: 'Opp Old 2' },
    { instance_id: 'opp-old-3', card_id: 'm-o3', category: 'monster', name: 'Opp Old 3' }
  ];
  nextMatch.players.ai.hand_count = 5;
  nextMatch.players.ai.deck_count = 15;
  const nextGame = mapDuelMatch(nextMatch, prevGame);

  assert.equal(didResolveMorphingJar(prevGame, nextGame), true);
  assert.deepEqual(getMillEventsBetweenStages(prevGame, nextGame), []);
});

test('shouldPlayTransientNegateAttackChain detects Negate Attack in Battle Phase (phaseIndex 3) and manual chain pass', () => {
  const prevMatch = matchFixture({ phase: 'battle' });
  const attacker = {
    instance_id: 'me-mon-atk',
    card_id: 'm-blue-eyes-white-dragon',
    category: 'monster',
    name: 'Rồng Trắng Mắt Xanh',
    atk: 3000,
    def: 2500,
    face_down: false,
    position: 'attack'
  };
  const negateTrap = {
    instance_id: 'opp-negate-atk',
    card_id: 't-negate-attack',
    category: 'trap',
    name: 'Vô Hiệu Đòn Tấn Công',
    face_down: true
  };
  prevMatch.players.player.monster_zone[1] = attacker;
  prevMatch.players.ai.spell_trap_zone[2] = negateTrap;
  const previousGame = mapDuelMatch(prevMatch);
  assert.equal(previousGame.phaseIndex, 3);

  const nextMatch = matchFixture({ phase: 'main2' });
  nextMatch.players.player.monster_zone[1] = attacker;
  nextMatch.players.ai.graveyard = [{ ...negateTrap, face_down: false }];
  const nextGame = mapDuelMatch(nextMatch, previousGame);

  assert.deepEqual(
    shouldPlayTransientNegateAttackChain(previousGame, nextGame, 'me', 'me-mon-atk'),
    {
      instanceId: 'me-mon-atk',
      zoneKey: 'me-mon-1',
      position: 'attack'
    }
  );

  // Cũng kích hoạt khi t-negate-attack đã được lật ngửa sẵn trong Chuỗi mở trước khi giải quyết
  const openChainMatch = matchFixture({ phase: 'battle' });
  openChainMatch.players.player.monster_zone[1] = attacker;
  openChainMatch.players.ai.spell_trap_zone[2] = { ...negateTrap, face_down: false };
  openChainMatch.chain = {
    status: 'open',
    priority_player: 'player',
    links: [
      {
        player: 'ai',
        source_instance_id: 'opp-negate-atk',
        card_id: 't-negate-attack',
        effect_id: 'activate'
      }
    ]
  };
  const openChainGame = mapDuelMatch(openChainMatch);
  assert.deepEqual(
    shouldPlayTransientNegateAttackChain(openChainGame, nextGame, 'me', 'me-mon-atk'),
    {
      instanceId: 'me-mon-atk',
      zoneKey: 'me-mon-1',
      position: 'attack'
    }
  );

  // KHÔNG kích hoạt khi người tấn công đã vô hiệu hóa nó bằng Mua Chuộc (Dark Bribe)
  const bribePrevMatch = matchFixture({ phase: 'battle' });
  const darkBribe = {
    instance_id: 'me-bribe',
    card_id: 't-dark-bribe',
    category: 'trap',
    name: 'Mua Chuộc',
    face_down: true
  };
  bribePrevMatch.players.player.monster_zone[1] = attacker;
  bribePrevMatch.players.player.spell_trap_zone[0] = darkBribe;
  bribePrevMatch.players.ai.spell_trap_zone[2] = negateTrap;
  const bribePrevGame = mapDuelMatch(bribePrevMatch);

  const bribeNextMatch = matchFixture({ phase: 'battle' });
  bribeNextMatch.players.player.monster_zone[1] = attacker;
  bribeNextMatch.players.player.graveyard = [{ ...darkBribe, face_down: false }];
  bribeNextMatch.players.ai.graveyard = [{ ...negateTrap, face_down: false }];
  const bribeNextGame = mapDuelMatch(bribeNextMatch, bribePrevGame);
  assert.equal(
    shouldPlayTransientNegateAttackChain(bribePrevGame, bribeNextGame, 'me', 'me-mon-atk'),
    null
  );
});

test('maps last_lacooda_events into lastLacoodaEvents', () => {
  const match = matchFixture();
  match.last_lacooda_events = [
    {
      seq: 3,
      player: 'player',
      source_instance_id: 'lacooda-1',
      zone_index: 2,
      kind: 'effect',
      negated_card_id: 's-burst-stream-of-destruction',
      negated_source_instance_id: 'burst-1'
    }
  ];

  const game = mapDuelMatch(match);
  assert.deepEqual(game.lastLacoodaEvents, [
    {
      seq: 3,
      side: 'me',
      sourceInstanceId: 'lacooda-1',
      zoneIndex: 2,
      kind: 'effect',
      negatedCardId: 's-burst-stream-of-destruction',
      negatedSourceInstanceId: 'burst-1'
    }
  ]);
});

test('stages Lava Golem tribute destruction before Lava Golem summons to vacated slot in both PvE and PvP', () => {
  const prevMatch = matchFixture({ phase: 'main1', version: 4 });
  const golem = {
    instance_id: 'golem-1',
    card_id: 'm-lava-golem',
    category: 'monster',
    name: 'Người Đá Dung Nham',
    atk: 3000,
    def: 2500
  };
  const oppTribute1 = {
    instance_id: 'opp-m1',
    card_id: 'm-1',
    category: 'monster',
    name: 'Opp 1',
    atk: 1200,
    def: 1000
  };
  const oppTribute2 = {
    instance_id: 'opp-m2',
    card_id: 'm-2',
    category: 'monster',
    name: 'Opp 2',
    atk: 1400,
    def: 1200,
    face_down: true,
    position: 'defense'
  };
  prevMatch.players.player.hand = [golem];
  prevMatch.players.ai.monster_zone[0] = oppTribute1;
  prevMatch.players.ai.monster_zone[1] = oppTribute2;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ phase: 'main1', version: 5 });
  nextMatch.players.player.hand = [];
  nextMatch.players.ai.graveyard = [oppTribute1, { ...oppTribute2, face_down: false }];
  // Lava Golem chiếm ô số 0 vừa trống trên sân đối thủ!
  nextMatch.players.ai.monster_zone[0] = {
    ...golem,
    face_down: false,
    position: 'attack',
    summon_method: 'special'
  };
  const resolvedGame = mapDuelMatch(nextMatch, previousGame);

  // Góc nhìn người triệu hồi: giữ Lava Golem ra ngoài trước, khôi phục cả hai quái thú hiến tế để chạy hiệu ứng vỡ vụn
  const summonStage = stageMonsterSummonResolution(previousGame, resolvedGame, { includeFaceDown: true });
  assert.ok(summonStage);
  assert.equal(summonStage.field.opp.mon[0], null);
  const destructionStage = stageFieldDestructionResolution(previousGame, summonStage);
  assert.ok(destructionStage);
  assert.equal(destructionStage.field.opp.mon[0]?.instance_id, 'opp-m1');
  assert.equal(destructionStage.field.opp.mon[1]?.instance_id, 'opp-m2');
  assert.equal(resolvedGame.field.opp.mon[0]?._motion?.endsWith('-summon'), true);

  // Góc nhìn người phòng thủ PvP (viewer_side: 'ai'): sự kiện PvP đến được ánh xạ sang giai đoạn triệu hồi
  const defPrevMatch = matchFixture({ phase: 'main1', version: 4 });
  defPrevMatch.viewer_side = 'ai';
  defPrevMatch.players.player.hand = [];
  defPrevMatch.players.player.hand_count = 1;
  defPrevMatch.players.ai.monster_zone[0] = oppTribute1;
  defPrevMatch.players.ai.monster_zone[1] = oppTribute2;
  const defPrevGame = mapDuelMatch(defPrevMatch);

  const defNextMatch = matchFixture({ phase: 'main1', version: 5 });
  defNextMatch.viewer_side = 'ai';
  defNextMatch.players.player.hand = [];
  defNextMatch.players.player.hand_count = 0;
  defNextMatch.players.ai.graveyard = [oppTribute1, { ...oppTribute2, face_down: false }];
  defNextMatch.players.ai.monster_zone[0] = {
    ...golem,
    face_down: false,
    position: 'attack',
    summon_method: 'special'
  };
  const pvpPlan = createPvpPollStages(
    defPrevGame,
    [
      {
        version: 5,
        actor_side: 'opp',
        action_type: 'special_summon_lava_golem',
        source_instance_id: 'golem-1',
        target_instance_ids: ['opp-m1', 'opp-m2'],
        match: defNextMatch
      }
    ],
    defNextMatch,
    4
  );
  assert.ok(pvpPlan);
  assert.equal(pvpPlan.actionStages.length, 1);
  assert.equal(pvpPlan.actionStages[0].type, 'summon');
  assert.deepEqual(pvpPlan.actionStages[0].targetInstanceIds, ['opp-m1', 'opp-m2']);
  assert.equal(pvpPlan.actionStages[0].game.field.me.mon[0]?._motion?.endsWith('-summon'), true);
});

test('getAiActivatedSpellTrap detects source=hand for Graceful Charity even when drawing increases hand size', () => {
  const prevMatch = matchFixture({ version: 1, turn: 2, turn_player: 'ai', phase: 'main1' });
  prevMatch.players.ai.hand_count = 4;
  prevMatch.players.ai.deck_count = 47;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2, turn: 2, turn_player: 'ai', phase: 'main1' });
  nextMatch.players.ai.hand_count = 6;
  nextMatch.players.ai.deck_count = 44;
  nextMatch.players.ai.spell_trap_zone[0] = {
    instance_id: 'graceful-1',
    card_id: 's-graceful-charity',
    category: 'spell',
    spell_type: 'Thường',
    name: 'Món Quà Của Thiên Thần',
    face_down: false
  };
  const stageGame = mapDuelMatch(nextMatch, previousGame);

  const activated = getAiActivatedSpellTrap(previousGame, stageGame);
  assert.ok(activated);
  assert.equal(activated.card?.instance_id, 'graceful-1');
  assert.equal(activated.source, 'hand');
});

test('stageSpellTrapActivation holds opponent draw during Dark Bribe flip and glow stage', () => {
  const prevMatch = matchFixture({ version: 1, turn: 2, turn_player: 'ai', phase: 'main1' });
  prevMatch.players.player.spell_trap_zone[4] = {
    instance_id: 'bribe-1',
    card_id: 't-dark-bribe',
    category: 'trap',
    trap_type: 'Phản Công',
    name: 'Mua Chuộc',
    face_down: true
  };
  prevMatch.players.ai.hand_count = 3;
  prevMatch.players.ai.deck_count = 54;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2, turn: 2, turn_player: 'ai', phase: 'main1' });
  nextMatch.players.player.graveyard = [{
    instance_id: 'bribe-1',
    card_id: 't-dark-bribe',
    category: 'trap',
    trap_type: 'Phản Công',
    name: 'Mua Chuộc',
    face_down: false
  }];
  nextMatch.players.ai.hand_count = 4;
  nextMatch.players.ai.deck_count = 53;

  const activationStage = stageSpellTrapActivation(previousGame, nextMatch, {
    type: 'activate_effect',
    source_instance_id: 'bribe-1'
  });
  assert.ok(activationStage);
  assert.equal(activationStage.field.me.st[4]?.instance_id, 'bribe-1');
  assert.equal(activationStage.field.me.st[4]?.faceDown, false);
  assert.equal(activationStage.hand.opp.length, 3);
  assert.equal(activationStage.deck.opp.length, 54);
});

test('getAiDestroyedFieldCards and stageFieldDestructionResolution keep Sword of Deep-Seated on field until after monster destruction', () => {
  const prevMatch = matchFixture({ version: 1, turn: 2, turn_player: 'ai', phase: 'battle' });
  prevMatch.players.player.monster_zone[2] = {
    instance_id: 'mon-2',
    card_id: 'm-kuriboh',
    category: 'monster',
    name: 'Kuriboh',
    atk: 800,
    def: 200,
    face_down: false,
    position: 'attack'
  };
  prevMatch.players.player.spell_trap_zone[4] = {
    instance_id: 'sword-1',
    card_id: 's-sword-of-deep-seated',
    category: 'spell',
    spell_type: 'Trang Bị',
    name: 'Thanh Kiếm Bị Nguyền Rủa',
    face_down: false,
    target_instance_id: 'mon-2'
  };
  prevMatch.players.player.deck_count = 54;
  const previousGame = mapDuelMatch(prevMatch);

  const nextMatch = matchFixture({ version: 2, turn: 2, turn_player: 'ai', phase: 'battle' });
  nextMatch.players.player.graveyard = [{
    instance_id: 'mon-2',
    card_id: 'm-kuriboh',
    category: 'monster',
    name: 'Kuriboh',
    atk: 300,
    def: 200,
    face_down: false
  }];
  nextMatch.players.player.deck_count = 55;
  const resolvedGame = mapDuelMatch(nextMatch, previousGame);

  const destroyed = getAiDestroyedFieldCards(previousGame, resolvedGame);
  assert.equal(destroyed.length, 2);
  assert.equal(destroyed[0].kind, 'mon');
  assert.equal(destroyed[0].instanceId, 'mon-2');
  assert.equal(destroyed[1].kind, 'st');
  assert.equal(destroyed[1].instanceId, 'sword-1');

  const staged = stageFieldDestructionResolution(previousGame, resolvedGame);
  assert.ok(staged);
  assert.equal(staged.field.me.mon[2]?.instance_id, 'mon-2');
  assert.equal(staged.field.me.st[4]?.instance_id, 'sword-1');
  assert.equal(staged.deck.me.length, 54);
});
