/**
 * Checks whether the client should auto-schedule `resolve_battle` after revealing a face-down defender.
 */
function shouldSchedulePendingBattleResolution(game, matchId) {
  return Boolean(
    matchId
    && game?.pendingBattle?.awaitingResolution
    && game?.pendingBattleAttackerSide !== 'opp'
    && !game?.busy
    && !game?.over
    && game?.chain?.status !== 'open'
    && !game?.pendingDecision
    && !game?.pendingEffect
    && !game?.waitingForOpponentDecision
  );
}

/**
 * Schedules an automatic duel transition once no client action animation lock is active.
 */
function scheduleAutoPhaseAdvance({
  delay,
  isActionBusy,
  advance,
  schedule = setTimeout,
  cancel = clearTimeout
}) {
  let timeout;
  let cancelled = false;

  const attemptAdvance = () => {
    if (cancelled) return;
    if (isActionBusy()) {
      timeout = schedule(attemptAdvance, 50);
      return;
    }
    advance();
  };

  timeout = schedule(attemptAdvance, delay);
  return () => {
    cancelled = true;
    cancel(timeout);
  };
}

export { scheduleAutoPhaseAdvance, shouldSchedulePendingBattleResolution };
