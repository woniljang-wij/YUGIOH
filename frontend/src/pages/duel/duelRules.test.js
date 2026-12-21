import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canBeTargetedByEffects,
  canSatisfyTributes,
  canSummonLavaGolemFromHand,
  getLegalActions,
  getRequiredTributes,
  getSelectedTributeValue,
  getValidTributeCombinations,
  hasFaceUpOpponentMonster,
  getTributeValue,
  validateTributes
} from './duelRules.js';

function makeGame(overrides = {}) {
  return {
    ready: true,
    turn: 'me',
    firstPlayer: 'me',
    turnCount: 1,
    phaseIndex: 2,
    busy: false,
    over: false,
    firstTurn: true,
    drawnThisTurn: false,
    normalSummonUsed: { me: false, opp: false },
    attacked: { me: [], opp: [] },
    lp: { me: 8000, opp: 8000 },
    deck: { me: [], opp: [] },
    hand: { me: [], opp: [] },
    field: {
      me: { mon: Array(5).fill(null), st: Array(5).fill(null) },
      opp: { mon: Array(5).fill(null), st: Array(5).fill(null) }
    },
    ...overrides
  };
}

test('Tẩy Não requires a face-up opposing monster before opening target selection', () => {
  const game = makeGame();
  assert.equal(hasFaceUpOpponentMonster(game), false);

  game.field.opp.mon[0] = { id: 'm-hidden', faceDown: true };
  assert.equal(hasFaceUpOpponentMonster(game), false);

  game.field.opp.mon[0] = { id: 'm-face-up', faceDown: false };
  assert.equal(hasFaceUpOpponentMonster(game), true);
});

test('tribute requirements follow the configured Battle City level bands', () => {
  assert.equal(getRequiredTributes({ level: 4 }), 0);
  assert.equal(getRequiredTributes({ level: 5 }), 1);
  assert.equal(getRequiredTributes({ level: 7 }), 2);
  assert.equal(getRequiredTributes({ level: 10 }), 3);
  assert.equal(getRequiredTributes({ id: 'm-obelisk-the-tormentor', level: 4 }), 3);
});

test('The Tricky can be Tribute Summoned normally when one tribute is available', () => {
  const game = makeGame({
    hand: {
      me: [{ id: 'm-the-tricky', type: 'monster', category: 'monster', level: 5 }],
      opp: []
    }
  });
  const getTrickyNormalSummons = () => getLegalActions(game).filter(
    (action) => action.type === 'normalSummon' && action.handIndex === 0
  );

  assert.equal(getTrickyNormalSummons().length, 0);
  game.field.me.mon[0] = { id: 'tribute', type: 'monster', category: 'monster' };
  assert.ok(getTrickyNormalSummons().some(
    (action) => action.tributeIndexes.length === 1 && action.tributeIndexes[0] === 0
  ));

  game.normalSummonUsed.me = true;
  assert.equal(getTrickyNormalSummons().length, 0);
});

test('Fusion monsters count as two tribute units without enabling Fusion Summon', () => {
  const fusion = { category: 'fusion', level: 4 };
  assert.equal(getTributeValue(fusion), 2);
  assert.deepEqual(validateTributes([fusion], 2), { valid: true, value: 2 });
  assert.deepEqual(validateTributes([fusion], 1), { valid: false, value: 2 });
});

test('Kaiser Seahorse and Double Coston count as two tributes only for matching attributes', () => {
  const seahorse = { id: 'm-kaiser-seahorse', type: 'monster', attribute: 'LIGHT' };
  const doubleCoston = { id: 'm-double-coston', type: 'monster', attribute: 'DARK' };
  const lightTarget = { id: 'light-level-seven', level: 7, attribute: 'LIGHT' };
  const darkTarget = { id: 'dark-level-seven', level: 7, attribute: 'DARK' };

  assert.equal(getTributeValue(seahorse, lightTarget), 2);
  assert.equal(getTributeValue(seahorse, darkTarget), 1);
  assert.equal(getTributeValue(doubleCoston, darkTarget), 2);
  assert.equal(getTributeValue(doubleCoston, lightTarget), 1);
  assert.equal(
    getTributeValue(seahorse, { level: 5, attribute: 'LIGHT' }),
    1
  );
  assert.deepEqual(validateTributes([seahorse], 2, lightTarget), { valid: true, value: 2 });
  assert.deepEqual(validateTributes([seahorse], 2, darkTarget), { valid: false, value: 1 });
});

test('legal summon actions use attribute-specific double tributes', () => {
  for (const [tributeId, targetAttribute] of [
    ['m-kaiser-seahorse', 'LIGHT'],
    ['m-double-coston', 'DARK']
  ]) {
    const game = makeGame({
      hand: {
        me: [{
          id: `m-level-seven-${targetAttribute}`,
          type: 'monster',
          category: 'monster',
          level: 7,
          attribute: targetAttribute
        }],
        opp: []
      },
      field: {
        me: {
          mon: [
            { id: tributeId, type: 'monster', category: 'monster', attribute: targetAttribute },
            null,
            null,
            null,
            null
          ],
          st: Array(5).fill(null)
        },
        opp: { mon: Array(5).fill(null), st: Array(5).fill(null) }
      }
    });

    const tributeSummons = getLegalActions(game)
      .filter((action) => action.type === 'normalSummon');
    assert.ok(tributeSummons.length > 0);
    assert.ok(tributeSummons.every((action) => action.tributeIndexes.length === 1));
    assert.ok(tributeSummons.every((action) => action.tributeIndexes[0] === 0));
  }
});

test('Obelisk cannot be targeted by effects while Slifer can', () => {
  assert.equal(canBeTargetedByEffects({ id: 'm-obelisk-the-tormentor' }), false);
  assert.equal(canBeTargetedByEffects({ id: 'm-slifer-the-sky-dragon' }), true);
});

test('legal action generation honors tribute cost and excludes Fusion Summon', () => {
  const game = makeGame({
    hand: {
      me: [
        { id: 'm-level-seven', name: 'Level Seven', type: 'monster', category: 'monster', level: 7 },
        { id: 'm-fusion', name: 'Fusion', type: 'monster', category: 'fusion', level: 4 }
      ],
      opp: []
    },
    field: {
      me: {
        mon: [
          { id: 'm-fusion-material', type: 'monster', category: 'fusion' },
          null,
          null,
          null,
          null
        ],
        st: Array(5).fill(null)
      },
      opp: { mon: Array(5).fill(null), st: Array(5).fill(null) }
    }
  });
  const actions = getLegalActions(game);
  const tributeSummons = actions.filter((action) => action.type === 'normalSummon');
  assert.ok(tributeSummons.length > 0);
  assert.ok(tributeSummons.every((action) => action.tributeIndexes.length === 1));
  assert.ok(tributeSummons.every((action) => action.tributeIndexes[0] === 0));
  assert.equal(actions.some((action) => action.cardId === 'm-fusion'), false);
});

test('legal summon actions use a tributed zone when all five monster zones are full', () => {
  const game = makeGame({
    hand: {
      me: [{ id: 'm-level-five', type: 'monster', category: 'monster', level: 5 }],
      opp: []
    },
    field: {
      me: {
        mon: Array.from({ length: 5 }, (_, index) => ({ id: `m-${index}`, type: 'monster', category: 'monster' })),
        st: Array(5).fill(null)
      },
      opp: { mon: Array(5).fill(null), st: Array(5).fill(null) }
    }
  });
  const actions = getLegalActions(game).filter((action) => action.type === 'normalSummon');
  assert.deepEqual(actions.map((action) => action.zoneIndex), [0, 1, 2, 3, 4]);
});

test('legal actions enforce first-turn draw and end-phase hand limit', () => {
  const firstTurn = makeGame({ phaseIndex: 0, deck: { me: [{ id: 'deck-card' }], opp: [] } });
  assert.deepEqual(getLegalActions(firstTurn), [{ type: 'advancePhase' }]);

  const endPhase = makeGame({
    phaseIndex: 5,
    hand: { me: Array.from({ length: 7 }, (_, index) => ({ id: `hand-${index}` })), opp: [] }
  });
  const actions = getLegalActions(endPhase);
  assert.equal(actions.filter((action) => action.type === 'discard').length, 7);
  assert.equal(actions.some((action) => action.type === 'endTurn'), false);
});

test('legal battle actions allow direct attacks only when the opposing field is empty', () => {
  const game = makeGame({
    phaseIndex: 3,
    turnCount: 2,
    field: {
      me: {
        mon: [{ id: 'attacker', atk: 1800, position: 'attack' }, null, null, null, null],
        st: Array(5).fill(null)
      },
      opp: { mon: Array(5).fill(null), st: Array(5).fill(null) }
    }
  });
  assert.deepEqual(
    getLegalActions(game).filter((action) => action.type === 'attack'),
    [{ type: 'attack', attackerIndex: 0, targetIndex: null, direct: true }]
  );
  game.field.opp.mon[2] = { id: 'defender', atk: 1600, position: 'attack' };
  assert.deepEqual(
    getLegalActions(game).filter((action) => action.type === 'attack'),
    [{ type: 'attack', attackerIndex: 0, targetIndex: 2 }]
  );
});

test('Swords of Revealing Light blocks the opposing player from attacking', () => {
  const game = makeGame({
    turn: 'opp',
    phaseIndex: 3,
    field: {
      me: {
        mon: Array(5).fill(null),
        st: [{ id: 's-swords-of-revealing-light', faceDown: false }, null, null, null, null]
      },
      opp: {
        mon: [{ id: 'attacker', atk: 1800, position: 'attack' }, null, null, null, null],
        st: Array(5).fill(null)
      }
    }
  });

  assert.equal(getLegalActions(game).some((action) => action.type === 'attack'), false);
});

test('Gravity Bind prevents Level 4 and higher opponent monsters from attacking', () => {
  const game = makeGame({
    phaseIndex: 3,
    turnCount: 2,
    field: {
      me: {
        mon: [
          { id: 'level-four', level: 4, atk: 1800, position: 'attack' },
          { id: 'level-three', level: 3, atk: 1500, position: 'attack' },
          null,
          null,
          null
        ],
        st: Array(5).fill(null)
      },
      opp: {
        mon: Array(5).fill(null),
        st: [{ id: 't-gravity-bind', faceDown: false }, null, null, null, null]
      }
    }
  });

  assert.deepEqual(
    getLegalActions(game).filter((action) => action.type === 'attack').map((action) => action.attackerIndex),
    [1]
  );
});

test('Dragon Capture Jar prevents Dragons from changing battle position while active', () => {
  const game = makeGame({
    field: {
      me: {
        mon: [{ id: 'my-dragon', race: 'Dragon', position: 'defense' }, null, null, null, null],
        st: Array(5).fill(null)
      },
      opp: {
        mon: Array(5).fill(null),
        st: [{ id: 't-dragon-capture-jar', faceDown: false }, null, null, null, null]
      }
    }
  });

  assert.equal(getLegalActions(game).some((action) => action.type === 'changePosition'), false);
});

test('Flip Summoned monsters can attack in the Battle Phase of the same turn', () => {
  const mainGame = makeGame({
    turnCount: 3,
    phaseIndex: 2,
    field: {
      me: {
        mon: [{ id: 'taken-monster', atk: 1800, position: 'attack', faceDown: false, flipSummonedTurn: 3 }, null, null, null, null],
        st: Array(5).fill(null)
      },
      opp: {
        mon: Array(5).fill(null),
        st: Array(5).fill(null)
      }
    }
  });
  assert.equal(getLegalActions(mainGame).some((action) => action.type === 'changePosition'), false);

  const battleGame = makeGame({
    ...mainGame,
    phaseIndex: 3
  });
  assert.deepEqual(
    getLegalActions(battleGame).filter((action) => action.type === 'attack'),
    [{ type: 'attack', attackerIndex: 0, targetIndex: null, direct: true }]
  );
});

test('single Kaiser Sea Horse satisfies Blue-Eyes two-tribute helpers cleanly', () => {
  const seahorse = { id: 'm-kaiser-seahorse', type: 'monster', attribute: 'LIGHT', level: 4 };
  const blueEyes = { id: 'm-blue-eyes-white-dragon', type: 'monster', attribute: 'LIGHT', level: 8 };
  const darkMagician = { id: 'm-dark-magician', type: 'monster', attribute: 'DARK', level: 7 };
  const boardWithOneSeahorse = [null, seahorse, null, null, null];

  assert.equal(canSatisfyTributes(boardWithOneSeahorse, blueEyes), true);
  assert.deepEqual(getValidTributeCombinations(boardWithOneSeahorse, blueEyes), [[1]]);
  assert.equal(getSelectedTributeValue(boardWithOneSeahorse, [1], blueEyes), 2);

  assert.equal(canSatisfyTributes(boardWithOneSeahorse, darkMagician), false);
  assert.deepEqual(getValidTributeCombinations(boardWithOneSeahorse, darkMagician), []);
  assert.equal(getSelectedTributeValue(boardWithOneSeahorse, [1], darkMagician), 1);
});

test('canSummonLavaGolemFromHand allows board drag whenever opponent controls at least 2 monsters even after normal summon', () => {
  const golem = { id: 'm-lava-golem', instance_id: 'golem-1', type: 'monster', level: 8 };
  const readyGame = makeGame({
    phaseIndex: 2,
    normalSummonUsed: { me: true, opp: false },
    chain: { status: 'closed', links: [] },
    hand: { me: [golem], opp: [] },
    field: {
      me: {
        mon: Array.from({ length: 5 }, (_, idx) => ({ id: `me-${idx}`, instance_id: `me-${idx}` })),
        st: Array(5).fill(null)
      },
      opp: {
        mon: [{ id: 'o1', instance_id: 'o1' }, { id: 'o2', instance_id: 'o2' }, null, null, null],
        st: Array(5).fill(null)
      }
    }
  });
  assert.equal(canSummonLavaGolemFromHand(readyGame, golem), true);

  const oneOppMonsterGame = {
    ...readyGame,
    field: {
      ...readyGame.field,
      opp: {
        ...readyGame.field.opp,
        mon: [{ id: 'o1', instance_id: 'o1' }, null, null, null, null]
      }
    }
  };
  assert.equal(canSummonLavaGolemFromHand(oneOppMonsterGame, golem), false);
});

test('Nibelung Ring blocks bound monster attack/position change and allows direct attack when no other opp monsters remain', () => {
  const nibelungGame = makeGame({
    phaseIndex: 3,
    turnCount: 3,
    field: {
      me: {
        mon: [{ id: 'm-blue-eyes-white-dragon', instance_id: 'me-mon-1', type: 'monster', atk: 3000, position: 'attack' }],
        st: Array(5).fill(null)
      },
      opp: {
        mon: [{ id: 'm-kaibaman', instance_id: 'opp-mon-1', type: 'monster', atk: 200, position: 'attack' }],
        st: [{ id: 's-nibelungs-ring', instance_id: 'ring-1', faceDown: false, target_instance_id: 'opp-mon-1', nibelung_activator: 'player' }, null, null, null, null]
      }
    }
  });
  assert.deepEqual(
    getLegalActions(nibelungGame).filter((action) => action.type === 'attack'),
    [{ type: 'attack', attackerIndex: 0, targetIndex: null, direct: true }]
  );

  const boundMeGame = makeGame({
    phaseIndex: 2,
    turnCount: 3,
    field: {
      me: {
        mon: [{ id: 'm-kaibaman', instance_id: 'me-mon-1', type: 'monster', atk: 200, position: 'attack', summonedTurn: 1 }],
        st: [{ id: 's-nibelungs-ring', instance_id: 'ring-1', faceDown: false, target_instance_id: 'me-mon-1', nibelung_activator: 'ai' }, null, null, null, null]
      },
      opp: {
        mon: Array(5).fill(null),
        st: Array(5).fill(null)
      }
    }
  });
  assert.equal(
    getLegalActions(boundMeGame).some((action) => action.type === 'changePosition'),
    false
  );
});
