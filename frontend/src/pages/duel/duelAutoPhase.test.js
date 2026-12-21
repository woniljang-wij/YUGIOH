import assert from 'node:assert/strict';
import test from 'node:test';
import {
  scheduleAutoPhaseAdvance,
  shouldSchedulePendingBattleResolution
} from './duelAutoPhase.js';

test('auto phase transition waits for a busy action instead of dropping the advance', () => {
  const scheduled = [];
  let actionBusy = true;
  let advanceCount = 0;
  const schedule = (callback, delay) => {
    scheduled.push({ callback, delay });
    return scheduled.length;
  };

  scheduleAutoPhaseAdvance({
    delay: 0,
    isActionBusy: () => actionBusy,
    advance: () => { advanceCount += 1; },
    schedule,
    cancel: () => {}
  });

  scheduled.shift().callback();
  assert.equal(advanceCount, 0);
  assert.equal(scheduled[0].delay, 50);

  actionBusy = false;
  scheduled.shift().callback();
  assert.equal(advanceCount, 1);
});

test('shouldSchedulePendingBattleResolution waits until animations and chain/decision gates clear', () => {
  const readyGame = {
    busy: false,
    over: false,
    chain: { status: 'closed' },
    pendingDecision: null,
    pendingEffect: null,
    waitingForOpponentDecision: null,
    pendingBattleAttackerSide: 'me',
    pendingBattle: { awaitingResolution: true }
  };
  assert.equal(shouldSchedulePendingBattleResolution(readyGame, 'match-1'), true);
  assert.equal(
    shouldSchedulePendingBattleResolution({ ...readyGame, busy: true }, 'match-1'),
    false
  );
  assert.equal(
    shouldSchedulePendingBattleResolution({ ...readyGame, chain: { status: 'open' } }, 'match-1'),
    false
  );
  assert.equal(
    shouldSchedulePendingBattleResolution({ ...readyGame, pendingDecision: { type: 'discard' } }, 'match-1'),
    false
  );
  assert.equal(
    shouldSchedulePendingBattleResolution({ ...readyGame, pendingBattleAttackerSide: 'opp' }, 'match-1'),
    false
  );
  assert.equal(shouldSchedulePendingBattleResolution(readyGame, ''), false);
});

test('pending battle resolution retries after 2200ms when actionBusyRef is still locked', () => {
  const scheduled = [];
  let actionBusy = true;
  let resolvedCount = 0;
  const schedule = (callback, delay) => {
    scheduled.push({ callback, delay });
    return scheduled.length;
  };

  scheduleAutoPhaseAdvance({
    delay: 2200,
    isActionBusy: () => actionBusy,
    advance: () => { resolvedCount += 1; },
    schedule,
    cancel: () => {}
  });

  assert.equal(scheduled[0].delay, 2200);
  scheduled.shift().callback();
  assert.equal(resolvedCount, 0);
  assert.equal(scheduled[0].delay, 50);

  actionBusy = false;
  scheduled.shift().callback();
  assert.equal(resolvedCount, 1);
});
