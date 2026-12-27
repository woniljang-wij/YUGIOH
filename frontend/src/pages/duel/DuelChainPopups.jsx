import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { filterVisibleChainOptions } from './duelApi.js';
import { getDuelCardArtwork } from './duelCardArt.js';
import DuelCardPickerModal from './DuelCardPickerModal.jsx';
import { CardBack } from './DuelWidgets.jsx';
import { shouldPromptMstOnOpponentActivation } from './duelConstantsAndReducer.js';

export default function DuelChainPopups({
  game,
  hasQueuedKuribohInChain,
  dismissedTurtleChainKey,
  setDismissedTurtleChainKey,
  dismissedKuribohChainKey,
  setDismissedKuribohChainKey,
  dismissedMstChainKey,
  setDismissedMstChainKey,
  activateEffect,
  handleAction
}) {
  const [heavyStormSelection, setHeavyStormSelection] = useState([]);

  const heavyStormActiveInfo = (() => {
    if (game?.busy || game?.chain?.status !== 'open' || game.chain.priority_player !== 'player') {
      return null;
    }
    const links = game.chain.links || [];
    const latestLinkPlayer = links[links.length - 1]?.player;
    if (latestLinkPlayer !== 'ai') return null;
    const allCards = [
      ...(game.hand?.me || []),
      ...(game.hand?.opp || []),
      ...(game.field?.me?.mon || []),
      ...(game.field?.me?.st || []),
      ...(game.field?.me?.fieldZone || []),
      ...(game.field?.opp?.mon || []),
      ...(game.field?.opp?.st || []),
      ...(game.field?.opp?.fieldZone || [])
    ];
    const visibleOptions = filterVisibleChainOptions(
      game.chain.response_options || [],
      links,
      'ai'
    );
    const option = visibleOptions.find((opt) => {
      const sourceCard = allCards.find((c) => c?.instance_id === opt.source_instance_id);
      return (sourceCard?.id || opt.card_id) === 't-heavy-storm-duster';
    });
    if (!option) return null;
    const zoneIndex = (game.field?.me?.st || []).findIndex(
      (c) => c?.instance_id === option.source_instance_id
    );
    const chainKey = `${game.version || ''}:${option.source_instance_id}:${links.length}`;
    return { option, zoneIndex, chainKey };
  })();

  useEffect(() => {
    setHeavyStormSelection([]);
  }, [heavyStormActiveInfo?.chainKey]);

  return (
    <>
          {!game?.busy
            && game?.chain?.status === 'open'
            && game.chain.priority_player === 'player'
            && (() => {
              const hasAiLink = Boolean(game.chain.links?.some((link) => link?.player === 'ai'));
              const visibleChainOptions = filterVisibleChainOptions(
                game.chain.response_options || [],
                game.chain.links || [],
                'ai'
              );
              if (!visibleChainOptions.length && !hasQueuedKuribohInChain) return null;
              const turtlePromptKey = `${game.version || ''}:${game.pendingBattle?.attackerInstanceId || ''}:${game.chain?.links?.length || 0}`;
              const electromagneticTurtleOption = visibleChainOptions.find(
                (option) => option.card_id === 'm-electromagnetic-turtle'
              ) || null;
              if (electromagneticTurtleOption && dismissedTurtleChainKey !== turtlePromptKey) {
                const hasOtherChainOptions = visibleChainOptions.some(
                  (option) => option !== electromagneticTurtleOption
                );
                return createPortal(
                  <div className="duel-night-assailant-overlay">
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="electromagnetic-turtle-chain-title"
                      className="duel-night-assailant-popup"
                    >
                      <span className="duel-night-assailant-popup__eyebrow">
                        RÙA ĐIỆN NAM CHÂM
                      </span>
                      <h2
                        id="electromagnetic-turtle-chain-title"
                        className="duel-night-assailant-popup__title"
                      >
                        Bạn có muốn kích hoạt hiệu ứng của Rùa Điện Nam Châm không?
                      </h2>
                      <div className="duel-night-assailant-popup__actions">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={game.busy || game.chain.priority_player !== 'player'}
                          onClick={() => {
                            if (hasOtherChainOptions) {
                              setDismissedTurtleChainKey(turtlePromptKey);
                            } else {
                              handleAction({ type: 'passChain' });
                            }
                          }}
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                          disabled={game.busy}
                          onClick={() => activateEffect(
                            electromagneticTurtleOption.source_instance_id,
                            electromagneticTurtleOption.effect_id,
                            electromagneticTurtleOption.target_instance_ids || [],
                            { autoPassChain: true }
                          )}
                        >
                          Xác nhận
                        </button>
                      </div>
                    </section>
                  </div>,
                  document.body
                );
              }
              const kuribohOption = !hasQueuedKuribohInChain
                ? visibleChainOptions.find((option) => option.card_id === 'm-kuriboh') || null
                : null;
              if (kuribohOption && dismissedKuribohChainKey !== turtlePromptKey) {
                const hasOtherChainOptions = visibleChainOptions.some(
                  (option) => option !== kuribohOption
                );
                return createPortal(
                  <div className="duel-night-assailant-overlay">
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="kuriboh-chain-title"
                      className="duel-night-assailant-popup"
                    >
                      <span className="duel-night-assailant-popup__eyebrow">
                        KURIBOH
                      </span>
                      <h2
                        id="kuriboh-chain-title"
                        className="duel-night-assailant-popup__title"
                      >
                        Bạn có muốn kích hoạt hiệu ứng của Kuriboh không?
                      </h2>
                      <div className="duel-night-assailant-popup__actions">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={game.busy || game.chain.priority_player !== 'player'}
                          onClick={() => {
                            if (hasOtherChainOptions) {
                              setDismissedKuribohChainKey(turtlePromptKey);
                            } else {
                              handleAction({ type: 'passChain' });
                            }
                          }}
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                          disabled={game.busy}
                          onClick={() => activateEffect(
                            kuribohOption.source_instance_id,
                            kuribohOption.effect_id,
                            kuribohOption.target_instance_ids || [],
                            { autoPassChain: true }
                          )}
                        >
                          Xác nhận
                        </button>
                      </div>
                    </section>
                  </div>,
                  document.body
                );
              }
              const allKnownCards = [
                ...game.hand.me,
                ...game.field.me.mon,
                ...game.field.me.st,
                ...(game.field.me.fieldZone || []),
                ...game.grave.me,
                ...game.banished.me,
                ...game.field.opp.mon,
                ...game.field.opp.st,
                ...(game.field.opp.fieldZone || []),
                ...game.grave.opp,
                ...game.banished.opp
              ];
              const latestOppLink = hasAiLink
                ? [...(game.chain.links || [])]
                  .reverse()
                  .find((link) => link?.player === 'ai')
                : null;
              const mstChainOptions = hasAiLink && latestOppLink
                ? visibleChainOptions.filter((option) => {
                  const sourceCard = allKnownCards.find(
                    (card) => card?.instance_id === option.source_instance_id
                  );
                  return (sourceCard?.id || option.card_id) === 's-mystical-space-typhoon';
                })
                : [];
              const mstTargetOption = latestOppLink
                ? (mstChainOptions.find(
                  (option) => option.target_instance_ids?.[0] === latestOppLink.source_instance_id
                ) || null)
                : null;
              const oppActivatedCard = allKnownCards.find(
                (card) => card?.instance_id === latestOppLink?.source_instance_id
              );
              const mstChainPromptKey = `${game.version || ''}:${latestOppLink?.source_instance_id || ''}:${game.chain?.links?.length || 0}`;
              if (
                mstTargetOption
                && shouldPromptMstOnOpponentActivation(oppActivatedCard, latestOppLink?.card_id)
                && dismissedMstChainKey !== mstChainPromptKey
              ) {
                const oppActivatedName = oppActivatedCard?.name || 'lá Phép/Bẫy';
                const hasOtherNonMstChainOptions = visibleChainOptions.some(
                  (option) => {
                    const sourceCard = allKnownCards.find(
                      (card) => card?.instance_id === option.source_instance_id
                    );
                    return (sourceCard?.id || option.card_id) !== 's-mystical-space-typhoon';
                  }
                );
                return createPortal(
                  <div className="duel-night-assailant-overlay">
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="mst-chain-title"
                      className="duel-night-assailant-popup"
                    >
                      <span className="duel-night-assailant-popup__eyebrow">
                        LỐC XOÁY
                      </span>
                      <h2
                        id="mst-chain-title"
                        className="duel-night-assailant-popup__title"
                      >
                        {`Bạn có muốn kích hoạt Lốc Xoáy để phá hủy ${oppActivatedName} đối thủ vừa kích hoạt không?`}
                      </h2>
                      <div className="duel-night-assailant-popup__actions">
                        <button
                          type="button"
                          className="btn btn--sm"
                          disabled={game.busy || game.chain.priority_player !== 'player'}
                          onClick={() => {
                            if (hasOtherNonMstChainOptions) {
                              setDismissedMstChainKey(mstChainPromptKey);
                            } else {
                              handleAction({ type: 'passChain' });
                            }
                          }}
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                          disabled={game.busy}
                          onClick={() => activateEffect(
                            mstTargetOption.source_instance_id,
                            mstTargetOption.effect_id,
                            mstTargetOption.target_instance_ids || [],
                            { autoPassChain: true }
                          )}
                        >
                          Xác nhận
                        </button>
                      </div>
                    </section>
                  </div>,
                  document.body
                );
              }
              const aiChainNames = hasAiLink
                ? (game.chain.links || [])
                  .filter((link) => link?.player === 'ai')
                  .map((link) => allKnownCards.find(
                    (card) => card?.instance_id === link.source_instance_id
                  )?.name || link.card_id)
                  .filter(Boolean)
                : [];
              const latestLinkPlayer = game.chain.links?.[game.chain.links.length - 1]?.player;
              if (heavyStormActiveInfo) {
                const { option: dusterOption } = heavyStormActiveInfo;
                const toggleSelection = (id) => {
                  setHeavyStormSelection((prev) => {
                    if (prev.includes(id)) return prev.filter((item) => item !== id);
                    if (prev.length >= 2) return [prev[1], id];
                    return [...prev, id];
                  });
                };
                const buildSideItems = (sideKey, sideLabel) => {
                  const stCards = (game.field?.[sideKey]?.st || [])
                    .map((card, index) => ({ card, index }))
                    .filter(({ card }) => (
                      Boolean(card?.instance_id)
                      && card.instance_id !== dusterOption.source_instance_id
                      && !(sideKey === 'me' && card.id === 's-nibelungs-ring')
                    ))
                    .map(({ card, index }) => {
                      const isFaceDown = Boolean(card.faceDown);
                      const displayName = isFaceDown
                        ? `Phép/Bẫy úp (${sideLabel} · Ô ${index + 1})`
                        : card.name;
                      return {
                        key: card.instance_id,
                        card,
                        faceDown: isFaceDown,
                        displayName,
                        badge: `Ô ${index + 1}`,
                        selected: heavyStormSelection.includes(card.instance_id),
                        ariaLabel: `${displayName}`,
                        onSelect: () => toggleSelection(card.instance_id)
                      };
                    });
                  const fieldCards = (game.field?.[sideKey]?.fieldZone || [])
                    .filter((card) => Boolean(card?.instance_id))
                    .map((card) => ({
                      key: card.instance_id,
                      card,
                      faceDown: Boolean(card.faceDown),
                      displayName: card.faceDown ? `Bài Môi Trường úp (${sideLabel})` : card.name,
                      badge: 'Môi Trường',
                      selected: heavyStormSelection.includes(card.instance_id),
                      ariaLabel: card.name || 'Bài Môi Trường',
                      onSelect: () => toggleSelection(card.instance_id)
                    }));
                  return [...stCards, ...fieldCards];
                };
                const oppItems = buildSideItems('opp', 'Đối thủ');
                const meItems = buildSideItems('me', 'Bạn');
                const groups = [
                  ...(oppItems.length ? [{ key: 'opp-st', label: 'Phép / Bẫy Đối Thủ', items: oppItems }] : []),
                  ...(meItems.length ? [{ key: 'me-st', label: 'Phép / Bẫy Của Bạn', items: meItems }] : [])
                ];
                return (
                  <DuelCardPickerModal
                    open
                    titleId="heavy-storm-duster-picker-title"
                    eyebrow="CƠN BÃO LỚN"
                    title="Chọn 1 đến 2 Lá Phép/Bẫy trên sân (vô hiệu & phá hủy)"
                    groups={groups}
                    emptyText="Không có Lá Phép/Bẫy hợp lệ nào trên sân."
                    statusText={`Đã chọn ${heavyStormSelection.length}/2 lá`}
                    confirmLabel="OK"
                    confirmDisabled={heavyStormSelection.length < 1 || heavyStormSelection.length > 2 || game?.busy}
                    onConfirm={() => {
                      if (heavyStormSelection.length < 1 || heavyStormSelection.length > 2) return;
                      activateEffect(
                        dusterOption.source_instance_id,
                        dusterOption.effect_id,
                        heavyStormSelection
                      );
                    }}
                    getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
                    renderCardBack={() => <CardBack />}
                  />
                );
              }
              const solidDragonOption = hasAiLink && latestLinkPlayer === 'ai'
                ? visibleChainOptions.find((option) => {
                  const sourceCard = allKnownCards.find(
                    (card) => card?.instance_id === option.source_instance_id
                  );
                  return (sourceCard?.id || option.card_id) === 'm-blue-eyes-solid-dragon';
                })
                : null;
              if (solidDragonOption) {
                return createPortal(
                  <div className="duel-night-assailant-overlay">
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="solid-dragon-chain-title"
                      className="duel-night-assailant-popup"
                    >
                      <span className="duel-night-assailant-popup__eyebrow">
                        RỒNG TRẮNG MẮT XANH THỂ RẮN
                      </span>
                      <h2
                        id="solid-dragon-chain-title"
                        className="duel-night-assailant-popup__title"
                      >
                        Bạn có muốn kích hoạt hiệu ứng của lá bài này không?
                      </h2>
                      <div className="duel-card-picker__actions">
                        <button
                          type="button"
                          className="btn btn--sm duel-card-picker__secondary"
                          disabled={game.busy || game.chain.priority_player !== 'player'}
                          onClick={() => handleAction({ type: 'passChain' })}
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                          disabled={game.busy}
                          onClick={() => activateEffect(
                            solidDragonOption.source_instance_id,
                            solidDragonOption.effect_id,
                            solidDragonOption.target_instance_ids || [],
                            { autoPassChain: true }
                          )}
                        >
                          Xác nhận
                        </button>
                      </div>
                    </section>
                  </div>,
                  document.body
                );
              }
              const sevenToolsOption = hasAiLink && latestLinkPlayer === 'ai'
                ? visibleChainOptions.find((option) => {
                  const sourceCard = allKnownCards.find(
                    (card) => card?.instance_id === option.source_instance_id
                  );
                  return (sourceCard?.id || option.card_id) === 't-seven-tools-of-the-bandit';
                })
                : null;
              if (sevenToolsOption) {
                return (
                  <div className="duel-chain-notice" role="status" aria-live="polite">
                    <div className="duel-chain-notice__title">Bảy Món Đồ Của Tên Trộm</div>
                    <div className="duel-chain-notice__hint">
                      {aiChainNames.length
                        ? `Đối thủ kích hoạt ${aiChainNames.join(', ')}. Trả 500 LP để vô hiệu hóa và phá hủy lá Bẫy này?`
                        : 'Trả 500 LP để vô hiệu hóa và phá hủy lá Bẫy đối thủ?'}
                    </div>
                    <button
                      className="btn btn--sm duel-chain-notice__resolve"
                      disabled={game.busy || game.chain.priority_player !== 'player'}
                      onClick={() => handleAction({ type: 'passChain' })}
                    >
                      Hủy
                    </button>
                    <button
                      className="btn btn--sm duel-chain-notice__action"
                      disabled={game.busy}
                      onClick={() => activateEffect(
                        sevenToolsOption.source_instance_id,
                        sevenToolsOption.effect_id,
                        sevenToolsOption.target_instance_ids || []
                      )}
                    >
                      Giải quyết
                    </button>
                  </div>
                );
              }
              return (
                <div className="duel-chain-notice" role="status" aria-live="polite">
                  <div className="duel-chain-notice__title">Chain đang mở</div>
                  {hasQueuedKuribohInChain ? (
                    <div className="duel-chain-notice__queued">
                      Chain 1: Kuriboh · Nhấn Giải quyết để bỏ xuống Mộ và dựng Lá Chắn.
                    </div>
                  ) : (
                    <div className="duel-chain-notice__hint">
                      {visibleChainOptions.some((option) => option.card_id === 'm-kuriboh')
                        ? 'Đối thủ phát động tấn công. Có thể bỏ Kuriboh hoặc Giải quyết.'
                        : aiChainNames.length
                          ? `Đối thủ kích hoạt ${aiChainNames.join(', ')}. Chọn phản hồi hoặc giải quyết.`
                          : 'Chọn phản hồi hoặc giải quyết.'}
                    </div>
                  )}
                  {visibleChainOptions.map((option) => {
                    const sourceCard = allKnownCards.find(
                      (card) => card?.instance_id === option.source_instance_id
                    );
                    const targetNames = (option.target_instance_ids || []).map((targetId) => {
                      const targetCard = allKnownCards.find((card) => card?.instance_id === targetId);
                      if (targetCard && !targetCard.faceDown && targetCard.name) {
                        return targetCard.name;
                      }
                      const oppStIndex = game.field.opp.st.findIndex(
                        (card) => card?.instance_id === targetId
                      );
                      if (oppStIndex >= 0) return `Bài úp đối thủ (Ô ${oppStIndex + 1})`;
                      const oppMonIndex = game.field.opp.mon.findIndex(
                        (card) => card?.instance_id === targetId
                      );
                      if (oppMonIndex >= 0) return `Quái úp đối thủ (Ô ${oppMonIndex + 1})`;
                      return targetCard?.name || 'Mục tiêu';
                    });
                    return (
                      <button
                        key={`${option.source_instance_id}:${option.effect_id}:${option.target_instance_ids?.join(',') || ''}`}
                        className="btn btn--sm duel-chain-notice__action"
                        disabled={game.busy}
                        onClick={() => activateEffect(
                          option.source_instance_id,
                          option.effect_id,
                          option.target_instance_ids || []
                        )}
                      >
                        {sourceCard?.name || option.card_id}
                        {targetNames.length ? ` · ${targetNames.join(', ')}` : ''}
                      </button>
                    );
                  })}
                  <button
                    className="btn btn--sm duel-chain-notice__resolve"
                    disabled={game.busy || game.chain.priority_player !== 'player'}
                    onClick={() => handleAction({ type: 'passChain' })}
                  >
                    Giải quyết
                  </button>
                </div>
              );
            })()}
          {!game?.over && game?.mode === 'pvp' && (() => {
            const waitingMessage = game.waitingForOpponentDecision
              ? { title: 'Đang chờ đối thủ', hint: 'Đối thủ đang chọn bài hoặc xử lý hiệu ứng...' }
              : game.chain?.status === 'open' && game.chain.priority_player !== 'player'
                ? { title: 'Chain đang mở', hint: 'Đang chờ đối thủ phản hồi Chain...' }
                : game.pendingBattle?.awaitingResolution && game.pendingBattleAttackerSide === 'opp'
                  ? { title: 'Đang chờ chiến đấu', hint: 'Đối thủ đang kiểm tra kết quả lật bài...' }
                  : null;
            if (!waitingMessage) return null;
            return (
              <div className="duel-chain-notice" role="status" aria-live="polite">
                <div className="duel-chain-notice__title">{waitingMessage.title}</div>
                <div className="duel-chain-notice__hint">{waitingMessage.hint}</div>
              </div>
            );
          })()}

    </>
  );
}
