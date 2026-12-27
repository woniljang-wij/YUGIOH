import { useState } from 'react';
import { createPortal } from 'react-dom';
import { getDuelCardArtwork } from './duelCardArt.js';
import DuelCardPickerModal from './DuelCardPickerModal.jsx';
import DuelResultModal from './DuelResultModal.jsx';
import { playDuelSurrenderExplosion } from './duelMotion.js';
import { STARTING_LP, getRequiredTributes, getSelectedTributeValue, getTributeValue } from './duelRules.js';
import {
  GOD_MONSTER_IDS,
  HORAKHTY_ID,
  selectAutoValkyrionMaterials,
  formatLP,
  getArenaReturnUrl
} from './duelConstantsAndReducer.js';
import { CardBack, DuelCard } from './DuelWidgets.jsx';
import { navigateMasked } from '../../utils/doubleTapFullscreen.js';

export default function DuelDecisionModals({
  activateEffect,
  blizzardPromptSourceId,
  blizzardTargetSelection,
  boardRef,
  canChooseLightningStormMode,
  canNormalSummonTricky,
  canSpecialSummonTricky,
  dispatch,
  dimensionFusionSelection,
  effectDiscardCards,
  effectDiscardDecision,
  effectDiscardSelection,
  effectDiscardTargetCount,
  effectDiscardType,
  game,
  gracefulDiscardCards,
  gracefulDiscardDecision,
  gracefulDiscardSelection,
  gracefulDiscardTargetCount,
  handleAction,
  isReplayMode = false,
  isEndPhaseDiscardDecision,
  lightningStormChoiceCard,
  lightningStormChoiceSourceId,
  latestGameRef,
  matchId,
  monsterDropChoice,
  mstChoice,
  mstChoiceSelection,
  onForceStopForSurrender,
  resultActionTimerRef,
  resultExplosionStartedRef,
  resultPopupOpen,
  selectedEffectDiscardCards,
  selectedGracefulDiscardCards,
  selectedTrickyDiscard,
  sendServerAction,
  setBlizzardPromptSourceId,
  setBlizzardTargetSelection,
  setDismissedWhiteStoneKey,
  setDimensionFusionSelection,
  setEffectDiscardSelection,
  setGracefulDiscardSelection,
  setLightningStormChoiceSourceId,
  setMonsterDropChoice,
  setMstChoice,
  setMstChoiceSelection,
  setPendingHandPlacementId,
  setResultExplosionDone,
  setSurrenderClosing,
  setSurrenderConfirmOpen,
  setTrickyDiscardSelection,
  setTrickyPromptSourceId,
  setWhiteStoneTargetSelection,
  sfxEnabledRef,
  surrenderClosing,
  surrenderConfirmOpen,
  surrenderedRef,
  trickyDiscardCards,
  trickyDiscardDecision,
  trickyDiscardSelection,
  trickyPromptCard,
  trickyPromptSourceId,
  whiteStoneBlueEyesTargets,
  whiteStonePromptTurnKey,
  whiteStoneRecoverPromptOpen,
  whiteStoneSourceCard,
  whiteStoneTargetSelection
}) {
  const [kunaiEquipTargetId, setKunaiEquipTargetId] = useState(null);
  return (
    <>
      {surrenderConfirmOpen && createPortal(
        <div
          className={`duel-surrender-overlay${surrenderClosing ? ' is-closing' : ''}`}
          role="presentation"
          onMouseDown={async (event) => {
            if (event.target !== event.currentTarget || surrenderClosing) return;
            setSurrenderClosing(true);
            await new Promise((resolve) => window.setTimeout(resolve, 260));
            setSurrenderClosing(false);
            setSurrenderConfirmOpen(false);
          }}
        >
          <section
            className={`duel-surrender-dialog${surrenderClosing ? ' is-closing' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-label="Xác nhận chịu thua"
          >
            <p className="duel-surrender-dialog__message">
              Chịu thua xem như chiến đấu thất bại, đồng ý không?
            </p>
            <div className="duel-surrender-dialog__actions">
              <button
                type="button"
                className="duel-surrender-btn duel-surrender-btn--cancel"
                disabled={surrenderClosing}
                onClick={async () => {
                  if (surrenderClosing) return;
                  setSurrenderClosing(true);
                  await new Promise((resolve) => window.setTimeout(resolve, 260));
                  setSurrenderClosing(false);
                  setSurrenderConfirmOpen(false);
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="duel-surrender-btn duel-surrender-btn--confirm"
                disabled={surrenderClosing}
                onClick={async () => {
                  if (surrenderClosing) return;
                  setSurrenderClosing(true);
                  if (surrenderedRef) {
                    surrenderedRef.current = true;
                  }
                  resultExplosionStartedRef.current = true;
                  onForceStopForSurrender?.();
                  const latestGame = latestGameRef?.current || game;
                  const abandonPromise = matchId
                    ? fetch('/api/duel/abandon', {
                        method: 'POST',
                        credentials: 'same-origin',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ match_id: matchId })
                      }).catch(() => {
                        // bỏ qua lỗi hủy trận đấu
                      })
                    : Promise.resolve();
                  await new Promise((resolve) => window.setTimeout(resolve, 160));
                  setSurrenderClosing(false);
                  setSurrenderConfirmOpen(false);
                  dispatch({
                    type: 'serverSync',
                    game: {
                      ...latestGame,
                      busy: false,
                      over: true,
                      winner: 'opp',
                      pendingDecision: null,
                      pendingBattle: null,
                      pendingEffect: null,
                      lp: { ...(latestGame?.lp || {}), me: 0 }
                    }
                  });
                  try {
                    await playDuelSurrenderExplosion(boardRef.current);
                  } catch (error) {
                    console.error('Không thể phát hiệu ứng nổ đầu hàng:', error);
                  }
                  await abandonPromise;
                  setResultExplosionDone(true);
                }}
              >
                Đồng ý
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      <DuelResultModal
        open={resultPopupOpen}
        winner={game?.winner}
        showRematch={game?.mode !== 'pvp'}
        lpText={`LP còn lại: ${formatLP(game?.lp.me ?? STARTING_LP)}`}
        onRematch={() => {
          if (resultActionTimerRef.current) return;
          const nextUrl = game?.mode === 'pvp' ? getArenaReturnUrl(game?.mode) : null;
          const finish = () => {
            if (nextUrl) {
              navigateMasked(nextUrl);
            } else {
              window.location.reload();
            }
          };
          if (sfxEnabledRef.current) {
            resultActionTimerRef.current = window.setTimeout(finish, 160);
          } else {
            finish();
          }
        }}
        onExit={() => {
          if (resultActionTimerRef.current) return;
          const arenaUrl = getArenaReturnUrl(game?.mode);
          if (sfxEnabledRef.current) {
            resultActionTimerRef.current = window.setTimeout(() => {
              navigateMasked(arenaUrl);
            }, 160);
          } else {
            navigateMasked(arenaUrl);
          }
        }}
      />

      {!isReplayMode && (
        <>
      {trickyPromptSourceId && trickyPromptCard && createPortal(
        <div
          className="duel-tricky-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setTrickyPromptSourceId(null);
          }}
        >
          <section
            className="duel-tricky-dialog duel-tricky-dialog--prompt"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tricky-prompt-title"
          >
            <span className="duel-tricky-dialog__eyebrow">HIỆU ỨNG QUÁI THÚ</span>
            <h2 id="tricky-prompt-title">Chọn cách Triệu hồi Tricky</h2>
            <p>
              Triệu hồi thường cần hiến tế 1 quái thú. Triệu hồi Đặc biệt cần bỏ
              1 lá bài khác trên tay.
            </p>
            <div className="duel-tricky-dialog__actions duel-lightning-dialog__actions">
              <button
                type="button"
                disabled={!canNormalSummonTricky}
                className="duel-tricky-dialog__confirm"
                onClick={() => {
                  const index = game.hand.me.findIndex(
                    (card) => card?.instance_id === trickyPromptSourceId
                  );
                  if (index < 0 || !canNormalSummonTricky) return;
                  setTrickyPromptSourceId(null);
                  handleAction({ type: 'select', index });
                }}
              >
                Triệu hồi thường
              </button>
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => setTrickyPromptSourceId(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!canSpecialSummonTricky}
                className="duel-tricky-dialog__confirm"
                onClick={() => {
                  const index = game.hand.me.findIndex(
                    (card) => card?.instance_id === trickyPromptSourceId
                  );
                  if (index < 0 || !canSpecialSummonTricky) return;
                  setTrickyPromptSourceId(null);
                  handleAction({ type: 'theTrickyEffect', index });
                }}
              >
                Triệu hồi đặc biệt
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {lightningStormChoiceSourceId
        && lightningStormChoiceCard
        && canChooseLightningStormMode
        && createPortal(
          <div
            className="duel-tricky-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                setLightningStormChoiceSourceId(null);
              }
            }}
          >
            <section
              className="duel-tricky-dialog duel-lightning-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby="lightning-storm-choice-title"
            >
              <span className="duel-tricky-dialog__eyebrow">CHỌN HIỆU ỨNG</span>
              <h2 id="lightning-storm-choice-title">Tia Sét Hủy Diệt</h2>
              <p>Chọn một hiệu ứng để kích hoạt.</p>
              <div className="duel-tricky-dialog__actions duel-lightning-dialog__actions">
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => setLightningStormChoiceSourceId(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="duel-tricky-dialog__confirm"
                  onClick={() => {
                    const index = game.hand.me.findIndex(
                      (card) => card?.instance_id === lightningStormChoiceSourceId
                    );
                    setLightningStormChoiceSourceId(null);
                    if (index >= 0) {
                      handleAction({
                        type: 'lightningStormEffect',
                        index,
                        mode: 'destroy_attack_monsters'
                      });
                    }
                  }}
                >
                  Phá quái thú ngửa Công kích
                </button>
                <button
                  type="button"
                  className="duel-tricky-dialog__confirm"
                  onClick={() => {
                    const index = game.hand.me.findIndex(
                      (card) => card?.instance_id === lightningStormChoiceSourceId
                    );
                    setLightningStormChoiceSourceId(null);
                    if (index >= 0) {
                      handleAction({
                        type: 'lightningStormEffect',
                        index,
                        mode: 'destroy_spell_traps'
                      });
                    }
                  }}
                >
                  Phá Lá Phép/Bẫy
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

      {mstChoice && (() => {
        const oppStItems = (game?.field?.opp?.st || [])
          .map((card, index) => ({ card, index }))
          .filter(({ card }) => Boolean(card?.instance_id))
          .map(({ card, index }) => {
            const isFaceDown = Boolean(card.faceDown);
            const displayName = isFaceDown
              ? `Phép/Bẫy úp (Ô ${index + 1})`
              : card.name;
            return {
              key: card.instance_id,
              card,
              faceDown: isFaceDown,
              displayName,
              badge: `Ô ${index + 1}`,
              selected: mstChoiceSelection === card.instance_id,
              ariaLabel: isFaceDown
                ? displayName
                : `${card.name} (Ô ${index + 1})`,
              onSelect: () => setMstChoiceSelection(card.instance_id)
            };
          });
        const oppFieldItems = (game?.field?.opp?.fieldZone || [])
          .filter((card) => (
            Boolean(card?.instance_id)
            && !(card.id === 's-the-seal-of-orichalcos' && !card.faceDown)
          ))
          .map((card) => {
            const isFaceDown = Boolean(card.faceDown);
            const displayName = isFaceDown ? 'Phép Môi Trường úp' : card.name;
            return {
              key: card.instance_id,
              card,
              faceDown: isFaceDown,
              displayName,
              badge: 'Môi Trường',
              selected: mstChoiceSelection === card.instance_id,
              ariaLabel: isFaceDown ? displayName : `${card.name} (Môi Trường)`,
              onSelect: () => setMstChoiceSelection(card.instance_id)
            };
          });
        const mstTargetItems = [...oppStItems, ...oppFieldItems];
        const selectedMstItem = mstTargetItems.find(
          (item) => item.key === mstChoiceSelection
        ) || null;
        return (
          <DuelCardPickerModal
            open
            titleId="mst-target-picker-title"
            eyebrow="LỐC XOÁY"
            title="Chọn 1 Lá Phép hoặc Bẫy của đối thủ để phá hủy"
            groups={[{ key: 'opp-spell-traps', items: mstTargetItems }]}
            emptyText="Đối thủ không có Lá Phép/Bẫy hợp lệ nào để phá hủy."
            statusText={selectedMstItem
              ? `Đã chọn: ${selectedMstItem.displayName}`
              : 'Chưa chọn lá bài'}
            confirmLabel="Xác nhận"
            confirmDisabled={!selectedMstItem || game?.busy}
            onConfirm={() => {
              if (!selectedMstItem || !mstChoice?.sourceInstanceId) return;
              const sourceInstanceId = mstChoice.sourceInstanceId;
              const zoneIndex = mstChoice.zoneIndex;
              const targetInstanceId = selectedMstItem.key;
              const isFromHand = Boolean(
                game?.hand?.me?.some((card) => card?.instance_id === sourceInstanceId)
              );
              setMstChoice(null);
              setMstChoiceSelection('');
              if (isFromHand) {
                setPendingHandPlacementId(sourceInstanceId);
              }
              sendServerAction({
                type: 'activate_effect',
                source_instance_id: sourceInstanceId,
                effect_id: 'activate',
                target_instance_ids: [targetInstanceId],
                ...(Number.isInteger(zoneIndex) ? { zone_index: zoneIndex } : {})
              });
            }}
            secondaryLabel="Hủy"
            secondaryDisabled={game?.busy}
            onSecondary={() => {
              setMstChoice(null);
              setMstChoiceSelection('');
            }}
            getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
            renderCardBack={() => <CardBack />}
          />
        );
      })()}

      {blizzardPromptSourceId && game?.field?.opp?.mon && createPortal(
        <div
          className="duel-tricky-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setBlizzardPromptSourceId(null);
              setBlizzardTargetSelection('');
            }
          }}
        >
          <section
            className="duel-tricky-dialog duel-tricky-dialog--discard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="blizzard-target-title"
          >
            <span className="duel-tricky-dialog__eyebrow">RỒNG BĂNG GIÁ</span>
            <h2 id="blizzard-target-title">Chọn 1 quái thú đối thủ</h2>
            <p>Chọn 1 quái thú trên sân đối thủ để đóng băng và khóa tấn công.</p>
            <div className="duel-tricky-dialog__cards">
              {(game.field.opp.mon || []).map((oppCard, index) => {
                if (!oppCard?.instance_id) return null;
                const selected = oppCard.instance_id === blizzardTargetSelection;
                const displayName = oppCard.faceDown
                  ? `Quái thú úp (Ô ${index + 1})`
                  : oppCard.name;
                return (
                  <button
                    key={oppCard.instance_id}
                    type="button"
                    className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                    aria-label={`Chọn ${displayName}`}
                    title={displayName}
                    aria-pressed={selected}
                    onClick={() => setBlizzardTargetSelection(
                      selected ? '' : oppCard.instance_id
                    )}
                  >
                    <DuelCard card={oppCard} size="sm" selected={selected} />
                  </button>
                );
              })}
            </div>
            <div className="duel-tricky-dialog__actions">
              <button
                type="button"
                className="btn btn--sm"
                onClick={() => {
                  setBlizzardPromptSourceId(null);
                  setBlizzardTargetSelection('');
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={!blizzardTargetSelection || game.busy}
                onClick={() => {
                  if (!blizzardTargetSelection || !blizzardPromptSourceId) return;
                  const sourceId = blizzardPromptSourceId;
                  const targetId = blizzardTargetSelection;
                  setBlizzardPromptSourceId(null);
                  setBlizzardTargetSelection('');
                  activateEffect(sourceId, 'activate', [targetId]);
                }}
              >
                Xác nhận
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {trickyDiscardDecision && createPortal(
        <div className="duel-tricky-overlay">
          <section
            className="duel-tricky-dialog duel-tricky-dialog--discard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tricky-discard-title"
          >
            <span className="duel-tricky-dialog__eyebrow">CHI PHÍ TRIỆU HỒI</span>
            <h2 id="tricky-discard-title">Chọn 1 lá bài để bỏ</h2>
            <p>Chọn một lá trên tay, không bao gồm Tricky.</p>
            <div className="duel-tricky-dialog__cards">
              {trickyDiscardCards.map((card) => {
                const selected = card.instance_id === trickyDiscardSelection;
                return (
                  <button
                    key={card.instance_id}
                    type="button"
                    className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                    aria-label={`Chọn ${card.name} để bỏ`}
                    title={card.name}
                    aria-pressed={selected}
                    onClick={() => setTrickyDiscardSelection(
                      selected ? '' : card.instance_id
                    )}
                  >
                    <DuelCard card={card} size="sm" selected={selected} />
                  </button>
                );
              })}
            </div>
            <div className="duel-tricky-dialog__actions">
              <span className="duel-tricky-dialog__selection" role="status">
                {selectedTrickyDiscard
                  ? `Bỏ: ${selectedTrickyDiscard.name}`
                  : 'Chưa chọn lá bài'}
              </span>
              <button
                type="button"
                className="duel-tricky-dialog__cancel"
                disabled={game.busy}
                onClick={() => {
                  setTrickyDiscardSelection('');
                  sendServerAction({
                    type: 'cancel_tricky_summon'
                  });
                }}
              >
                Hủy
              </button>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={!selectedTrickyDiscard || game.busy}
                onClick={() => {
                  if (!selectedTrickyDiscard) return;
                  const instanceId = selectedTrickyDiscard.instance_id;
                  setTrickyDiscardSelection('');
                  sendServerAction({
                    type: 'complete_discard',
                    instance_ids: [instanceId]
                  });
                }}
              >
                Xác nhận
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}

      {gracefulDiscardDecision && createPortal(
        <div className="duel-tricky-overlay">
          <section
            className="duel-tricky-dialog duel-tricky-dialog--discard"
            role="dialog"
            aria-modal="true"
            aria-labelledby="graceful-discard-title"
          >
            <span className="duel-tricky-dialog__eyebrow">
              {isEndPhaseDiscardDecision ? 'GIỚI HẠN BÀI TRÊN TAY' : 'MÓN QUÀ TỪ THIÊN THẦN'}
            </span>
            <h2 id="graceful-discard-title">
              Chọn {gracefulDiscardTargetCount} lá bài để bỏ
            </h2>
            <p>
              {isEndPhaseDiscardDecision
                ? `Bạn đang có quá 6 lá trên tay. Chọn ${gracefulDiscardTargetCount} lá để bỏ xuống Mộ bài (${selectedGracefulDiscardCards.length}/${gracefulDiscardTargetCount}).`
                : `Chọn ${gracefulDiscardTargetCount} lá trên tay để bỏ xuống Mộ (${selectedGracefulDiscardCards.length}/${gracefulDiscardTargetCount}).`}
            </p>
            <div className="duel-tricky-dialog__cards">
              {gracefulDiscardCards.map((card) => {
                const selected = gracefulDiscardSelection.includes(card.instance_id);
                return (
                  <button
                    key={card.instance_id}
                    type="button"
                    className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                    aria-label={`Chọn ${card.name} để bỏ`}
                    title={card.name}
                    aria-pressed={selected}
                    onClick={() => setGracefulDiscardSelection((prev) => {
                      if (prev.includes(card.instance_id)) {
                        return prev.filter((id) => id !== card.instance_id);
                      }
                      if (prev.length >= gracefulDiscardTargetCount) return prev;
                      return [...prev, card.instance_id];
                    })}
                  >
                    <DuelCard card={card} size="sm" selected={selected} />
                  </button>
                );
              })}
            </div>
            <div className="duel-tricky-dialog__actions">
              <span className="duel-tricky-dialog__selection" role="status">
                {selectedGracefulDiscardCards.length
                  ? `Bỏ (${selectedGracefulDiscardCards.length}/${gracefulDiscardTargetCount}): ${selectedGracefulDiscardCards.map((card) => card.name).join(', ')}`
                  : `Chưa chọn đủ ${gracefulDiscardTargetCount} lá bài`}
              </span>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={
                  selectedGracefulDiscardCards.length !== gracefulDiscardTargetCount
                  || game.busy
                }
                onClick={() => {
                  if (selectedGracefulDiscardCards.length !== gracefulDiscardTargetCount) {
                    return;
                  }
                  const instanceIds = selectedGracefulDiscardCards.map(
                    (card) => card.instance_id
                  );
                  setGracefulDiscardSelection([]);
                  sendServerAction({
                    type: 'complete_discard',
                    instance_ids: instanceIds
                  });
                }}
              >
                Xác nhận
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}
      {game?.pendingDecision?.type === 'dimension_fusion_prompt' && !game?.busy && createPortal(
        <div className="duel-tricky-overlay">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="dimension-fusion-prompt-title"
            className="duel-tricky-dialog"
          >
            <span className="duel-tricky-dialog__eyebrow">DUNG HỢP ĐA CHIỀU</span>
            <h2 id="dimension-fusion-prompt-title">
              Bạn có muốn dùng hiệu ứng của Dung Hợp Đa Chiều không?
            </h2>
            <p>
              Đối thủ vừa kích hoạt Dung Hợp Đa Chiều. Nếu đồng ý, bạn có thể chọn quái thú trong Mộ loại bỏ để triệu hồi lên sân ở thế Tấn Công.
            </p>
            <div className="duel-tricky-dialog__actions">
              <button
                type="button"
                className="duel-tricky-dialog__cancel"
                disabled={game.busy}
                onClick={() => sendServerAction({ type: 'dimension_fusion_decline' })}
              >
                Không
              </button>
              <button
                type="button"
                className="duel-tricky-dialog__confirm"
                disabled={game.busy}
                onClick={() => sendServerAction({ type: 'dimension_fusion_accept' })}
              >
                Có
              </button>
            </div>
          </section>
        </div>,
        document.body
      )}
      {game?.pendingDecision?.type === 'kunai_equip_select' && !game?.busy && (() => {
        const decision = game.pendingDecision;
        const eligibleIds = new Set(decision.eligible_target_instance_ids || []);
        const allyMonsters = (game?.field?.me?.mon || []).filter(
          (card) => card && !card.faceDown && eligibleIds.has(card.instance_id)
        );
        const activeSelectedId = allyMonsters.some((c) => c.instance_id === kunaiEquipTargetId)
          ? kunaiEquipTargetId
          : null;
        const selectedCard = allyMonsters.find((c) => c.instance_id === activeSelectedId) || null;
        return (
          <DuelCardPickerModal
            open
            wide
            titleId="kunai-equip-select-title"
            eyebrow="BOOMERANG SẮT"
            title="Chọn 1 quái thú ngửa trên sân của bạn"
            groups={[{
              key: 'kunai-ally-monsters',
              items: allyMonsters.map((card) => ({
                key: card.instance_id,
                card,
                selected: card.instance_id === activeSelectedId,
                disabled: false,
                ariaLabel: `Chọn ${card.name} để tăng 500 ATK`,
                onSelect: () => setKunaiEquipTargetId(card.instance_id)
              }))
            }]}
            confirmLabel="Xác nhận"
            confirmDisabled={!selectedCard || game.busy}
            onConfirm={() => {
              if (!selectedCard) return;
              const chosenId = selectedCard.instance_id;
              setKunaiEquipTargetId(null);
              sendServerAction({
                type: 'complete_card_selection',
                instance_ids: [chosenId]
              });
            }}
            getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
          />
        );
      })()}
      {game?.pendingDecision?.type === 'dimension_fusion_select' && !game?.busy && (() => {
        const decision = game.pendingDecision;
        const eligibleIds = new Set(decision.eligible_target_instance_ids || []);
        const banishedCards = (game?.banished?.me?.length ? game.banished.me : (decision.eligible_cards || []));
        const maxSelect = Math.max(1, Number(decision.max_count || 1));
        const minSelect = Math.max(1, Number(decision.min_count || 1));
        const toggleBanishedCard = (instanceId) => {
          if (!eligibleIds.has(instanceId)) return;
          setDimensionFusionSelection((prev) => {
            if (prev.includes(instanceId)) {
              return prev.filter((id) => id !== instanceId);
            }
            if (prev.length >= maxSelect) return prev;
            return [...prev, instanceId];
          });
        };
        const selectedCards = dimensionFusionSelection
          .map((id) => banishedCards.find((card) => card?.instance_id === id))
          .filter(Boolean);
        return (
          <DuelCardPickerModal
            open
            wide
            titleId="dimension-fusion-select-title"
            eyebrow="DUNG HỢP ĐA CHIỀU"
            title="Chọn quái thú trong Mộ loại bỏ để triệu hồi"
            subtitle={`Chọn tối đa ${maxSelect} quái thú bị loại bỏ để triệu hồi lên sân ở thế Tấn Công.`}
            groups={[{
              key: 'dimension-fusion-banished',
              label: 'Mộ loại bỏ của bạn',
              items: banishedCards.map((card) => {
                const eligible = eligibleIds.has(card?.instance_id);
                const selected = dimensionFusionSelection.includes(card?.instance_id);
                return {
                  key: card.instance_id,
                  card,
                  selected,
                  disabled: !eligible,
                  ariaLabel: eligible
                    ? `Chọn ${card.name} để triệu hồi`
                    : `${card.name} không thể triệu hồi`,
                  onSelect: () => toggleBanishedCard(card.instance_id)
                };
              })
            }]}
            statusText={selectedCards.length
              ? `Đã chọn (${selectedCards.length}/${maxSelect}): ${selectedCards.map((c) => c.name).join(', ')}`
              : `Chưa chọn quái thú (tối đa ${maxSelect})`}
            confirmLabel="Triệu hồi"
            confirmDisabled={selectedCards.length < minSelect || game.busy}
            onConfirm={() => {
              if (selectedCards.length < minSelect) return;
              const ids = selectedCards.map((c) => c.instance_id);
              setDimensionFusionSelection([]);
              sendServerAction({
                type: 'complete_card_selection',
                instance_ids: ids
              });
            }}
            getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
          />
        );
      })()}
      {effectDiscardDecision && (() => {
        const isTwinTwisters = effectDiscardType === 'twin_twisters_discard';
        const isBurningDragon = effectDiscardType === 'burning_dragon_discard';
        const isSpellReproduction = game?.pendingDecision?.effect_card_id === 's-spell-reproduction';
        const eyebrow = isTwinTwisters
          ? 'SONG BÃO'
          : isBurningDragon
            ? 'RỒNG HỎA DIỆM'
            : isSpellReproduction
              ? 'SAO CHÉP MA THUẬT'
              : 'ĐÁ MA THUẬT PHÁT SÁNG';
        const title = isBurningDragon
          ? 'Chọn 1 Lá Phép trên tay để bỏ (hoặc bỏ qua)'
          : `Chọn ${effectDiscardTargetCount} ${isSpellReproduction ? 'Lá Phép' : 'lá bài'} trên tay để bỏ`;
        const subtitle = isTwinTwisters
          ? `Chọn ${effectDiscardTargetCount} lá trên tay bỏ làm chi phí kích hoạt Song Bão.`
          : isBurningDragon
            ? 'Có thể bỏ 1 Lá Phép để phá hủy toàn bộ Phép/Bẫy của đối thủ.'
            : isSpellReproduction
              ? `Chọn ${effectDiscardTargetCount} Lá Phép khác trên tay để bỏ xuống Mộ trước khi chọn Lá Phép thu hồi.`
              : `Chọn ${effectDiscardTargetCount} lá khác trên tay để bỏ xuống Mộ trước khi chọn Lá Phép thu hồi.`;
        const toggleDiscardCard = (instanceId) => {
          if (effectDiscardTargetCount === 1) {
            setEffectDiscardSelection((prev) => (
              prev[0] === instanceId ? [] : [instanceId]
            ));
            return;
          }
          setEffectDiscardSelection((prev) => {
            if (prev.includes(instanceId)) {
              return prev.filter((id) => id !== instanceId);
            }
            if (prev.length >= effectDiscardTargetCount) return prev;
            return [...prev, instanceId];
          });
        };
        const statusText = selectedEffectDiscardCards.length
          ? `Bỏ (${selectedEffectDiscardCards.length}/${effectDiscardTargetCount}): ${selectedEffectDiscardCards.map((card) => card.name).join(', ')}`
          : `Chưa chọn đủ ${effectDiscardTargetCount} lá bài`;
        return (
          <DuelCardPickerModal
            open
            titleId="effect-discard-title"
            eyebrow={eyebrow}
            title={title}
            subtitle={subtitle}
            groups={[{
              key: 'effect-discard-hand',
              items: effectDiscardCards.map((card) => {
                const selected = effectDiscardSelection.includes(card.instance_id);
                return {
                  key: card.instance_id,
                  card,
                  selected,
                  ariaLabel: `Chọn ${card.name} để bỏ`,
                  onSelect: () => toggleDiscardCard(card.instance_id)
                };
              })
            }]}
            statusText={statusText}
            confirmLabel="Xác nhận"
            confirmDisabled={
              selectedEffectDiscardCards.length !== effectDiscardTargetCount
              || game.busy
            }
            onConfirm={() => {
              if (selectedEffectDiscardCards.length !== effectDiscardTargetCount) return;
              const instanceIds = selectedEffectDiscardCards.map((card) => card.instance_id);
              setEffectDiscardSelection([]);
              sendServerAction({
                type: 'complete_discard',
                instance_ids: instanceIds
              });
            }}
            secondaryLabel="Hủy"
            secondaryDisabled={game.busy}
            onSecondary={() => {
              if (isBurningDragon) {
                sendServerAction({ type: 'skip_burning_dragon_effect' });
                return;
              }
              setEffectDiscardSelection([]);
              sendServerAction({ type: 'cancel_effect_discard' });
            }}
            getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
          />
        );
      })()}
      {whiteStoneRecoverPromptOpen && (
        <DuelCardPickerModal
          open
          titleId="white-stone-recover-title"
          eyebrow="BẠCH THẠCH CỔ ĐẠI"
          title="Loại bỏ Bạch Thạch Cổ Đại khỏi Mộ để lấy 1 Rồng Trắng Mắt Xanh lên tay?"
          subtitle="Chọn Rồng Trắng Mắt Xanh trong Mộ của bạn để thêm lên tay, hoặc bấm Bỏ qua nếu chưa muốn kích hoạt."
          groups={[{
            key: 'white-stone-blue-eyes',
            label: 'Mộ của bạn',
            items: whiteStoneBlueEyesTargets.map((card) => ({
              key: card.instance_id,
              card,
              selected: card.instance_id === whiteStoneTargetSelection,
              onSelect: () => setWhiteStoneTargetSelection(card.instance_id)
            }))
          }]}
          confirmLabel="Kích hoạt"
          confirmDisabled={!whiteStoneTargetSelection || game.busy}
          onConfirm={() => {
            if (!whiteStoneSourceCard?.instance_id || !whiteStoneTargetSelection) return;
            const sourceInstanceId = whiteStoneSourceCard.instance_id;
            const targetInstanceId = whiteStoneTargetSelection;
            setDismissedWhiteStoneKey(whiteStonePromptTurnKey);
            sendServerAction({
              type: 'activate_effect',
              source_instance_id: sourceInstanceId,
              effect_id: 'grave_recover',
              target_instance_ids: [targetInstanceId]
            });
          }}
          secondaryLabel="Bỏ qua"
          secondaryDisabled={game.busy}
          onSecondary={() => setDismissedWhiteStoneKey(whiteStonePromptTurnKey)}
          getArtworkFallback={(card) => getDuelCardArtwork(card).fallback}
        />
      )}
      {monsterDropChoice && createPortal(
        (() => {
          const specialSummonType = monsterDropChoice.specialSummon || null;
          const isSpecialDropSummon = Boolean(specialSummonType);
          const requiredTributes = isSpecialDropSummon ? 0 : getRequiredTributes(monsterDropChoice.card);
          const selectedTributeIndexes = monsterDropChoice.tributeIndexes || [];
          const selectedTributeValue = getSelectedTributeValue(
            game?.field?.me?.mon || [],
            selectedTributeIndexes,
            monsterDropChoice.card
          );
          const tributesReady = isSpecialDropSummon || selectedTributeValue === requiredTributes;
          const isGodCard = GOD_MONSTER_IDS.has(monsterDropChoice.card?.id);
          const isHorakhty = monsterDropChoice.card?.id === HORAKHTY_ID;
          const submitMonsterDrop = (mode) => {
            if (!tributesReady || game?.busy) return;
            const tributeInstanceIds = isSpecialDropSummon
              ? []
              : selectedTributeIndexes
                .map((slotIndex) => game?.field?.me?.mon?.[slotIndex]?.instance_id)
                .filter(Boolean);
            const { instanceId, zoneIndex } = monsterDropChoice;
            setMonsterDropChoice(null);
            setPendingHandPlacementId(instanceId);
            if (specialSummonType === 'valkyrion') {
              const tributeIds = selectAutoValkyrionMaterials(game);
              if (tributeIds.length !== 3) return;
              sendServerAction({
                type: 'special_summon_valkyrion',
                source_instance_id: instanceId,
                tribute_instance_ids: tributeIds,
                zone_index: zoneIndex,
                position: mode === 'attack' ? 'attack' : 'defense',
                face_down: mode === 'set'
              });
            } else if (
              specialSummonType === 'kaiser-vorse'
              || specialSummonType === 'burning-dragon'
              || specialSummonType === 'flute-dragon'
              || specialSummonType === 'clone-dragon'
            ) {
              sendServerAction({
                type: specialSummonType === 'kaiser-vorse'
                  ? 'special_summon_kaiser_vorse'
                  : specialSummonType === 'burning-dragon'
                    ? 'special_summon_burning_dragon'
                    : specialSummonType === 'clone-dragon'
                      ? 'special_summon_clone_dragon'
                      : 'special_summon_flute_dragon',
                source_instance_id: instanceId,
                zone_index: zoneIndex,
                position: mode === 'attack' ? 'attack' : 'defense',
                face_down: specialSummonType === 'clone-dragon' ? false : mode === 'set'
              });
            } else if (mode === 'set') {
              sendServerAction({
                type: 'set_card',
                instance_id: instanceId,
                zone_index: zoneIndex,
                tribute_instance_ids: tributeInstanceIds
              });
            } else {
              sendServerAction({
                type: 'summon',
                instance_id: instanceId,
                zone_index: zoneIndex,
                position: mode,
                tribute_instance_ids: tributeInstanceIds
              });
            }
          };

          if (monsterDropChoice.tributeSelecting && requiredTributes > 0) {
            const fieldSlots = (game?.field?.me?.mon || [])
              .map((fieldCard, slotIndex) => ({ card: fieldCard, slotIndex }))
              .filter((entry) => Boolean(entry.card));
            const toggleTributeSlot = (slotIndex, fieldCard) => {
              setMonsterDropChoice((prev) => {
                if (!prev) return prev;
                const current = prev.tributeIndexes || [];
                if (current.includes(slotIndex)) {
                  return {
                    ...prev,
                    tributeIndexes: current.filter((idx) => idx !== slotIndex)
                  };
                }
                const fieldMonsters = game?.field?.me?.mon || [];
                const currentValue = getSelectedTributeValue(fieldMonsters, current, prev.card);
                const candidateValue = getTributeValue(fieldCard, prev.card, requiredTributes);
                if (currentValue + candidateValue <= requiredTributes) {
                  return {
                    ...prev,
                    tributeIndexes: [...current, slotIndex]
                  };
                }
                if (candidateValue === requiredTributes) {
                  return {
                    ...prev,
                    tributeIndexes: [slotIndex]
                  };
                }
                return prev;
              });
            };
            const selectedNames = fieldSlots
              .filter((entry) => selectedTributeIndexes.includes(entry.slotIndex))
              .map((entry) => entry.card?.name)
              .filter(Boolean);
            return (
              <div className="duel-tricky-overlay">
                <section
                  className="duel-tricky-dialog duel-tricky-dialog--discard"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="tribute-select-title"
                  onClick={(event) => event.stopPropagation()}
                >
                  <span className="duel-tricky-dialog__eyebrow">HIẾN TẾ TRIỆU HỒI</span>
                  <h2 id="tribute-select-title">
                    Chọn quái thú để hiến tế cho {monsterDropChoice.card?.name}
                  </h2>
                  <p>
                    Chọn đủ {requiredTributes} hiến tế trên sân của bạn ({selectedTributeValue}/{requiredTributes}).
                  </p>
                  <div className="duel-tricky-dialog__cards">
                    {fieldSlots.map(({ card: fieldCard, slotIndex }) => {
                      const selected = selectedTributeIndexes.includes(slotIndex);
                      return (
                        <button
                          key={fieldCard.instance_id || `tribute-slot-${slotIndex}`}
                          type="button"
                          className={`duel-tricky-dialog__card${selected ? ' is-selected' : ''}`}
                          aria-label={`Chọn ${fieldCard.name || 'quái thú úp'} để hiến tế`}
                          title={fieldCard.faceDown ? 'Quái thú úp' : fieldCard.name}
                          aria-pressed={selected}
                          onClick={() => toggleTributeSlot(slotIndex, fieldCard)}
                        >
                          <DuelCard card={fieldCard} size="sm" selected={selected} />
                        </button>
                      );
                    })}
                  </div>
                  <div className="duel-tricky-dialog__actions">
                    <span className="duel-tricky-dialog__selection" role="status">
                      {selectedNames.length
                        ? `Đã chọn (${selectedTributeValue}/${requiredTributes}): ${selectedNames.join(', ')}`
                        : `Chưa chọn đủ ${requiredTributes} hiến tế`}
                    </span>
                    <button
                      type="button"
                      className="duel-tricky-dialog__cancel"
                      onClick={() => setMonsterDropChoice(null)}
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      className="duel-tricky-dialog__confirm"
                      disabled={!tributesReady || game?.busy}
                      onClick={() => setMonsterDropChoice((prev) => (
                        prev ? { ...prev, tributeSelecting: false } : prev
                      ))}
                    >
                      Xác nhận
                    </button>
                  </div>
                </section>
              </div>
            );
          }

          return (
            <div
              className="duel-monster-drop-bar"
              role="dialog"
              aria-label={`Chọn thế triệu hồi cho ${monsterDropChoice.card?.name || 'quái thú'}`}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="duel-monster-drop-bar__header">
                <span>{monsterDropChoice.card?.name}</span>
                {requiredTributes > 0 && (
                  <span className="duel-monster-drop-bar__tribute-hint">
                    Hiến tế: {selectedTributeValue}/{requiredTributes}
                    {!tributesReady ? ' (chọn thêm quái thú trên sân)' : ''}
                  </span>
                )}
              </div>
              <div className="duel-monster-drop-bar__actions">
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => setMonsterDropChoice(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-monster-drop-bar__btn"
                  disabled={!tributesReady || game?.busy}
                  onClick={() => submitMonsterDrop('attack')}
                >
                  Thế Công
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-monster-drop-bar__btn"
                  disabled={!tributesReady || isHorakhty || game?.busy}
                  onClick={() => submitMonsterDrop('defense')}
                >
                  Thế Thủ
                </button>
                <button
                  type="button"
                  className="btn btn--sm duel-monster-drop-bar__btn"
                  disabled={!tributesReady || isGodCard || specialSummonType === 'clone-dragon' || game?.busy}
                  title={
                    isGodCard
                      ? 'Quái thú Thần không thể đặt úp'
                      : specialSummonType === 'clone-dragon'
                        ? 'Rồng Vô Tính Triệu hồi Đặc biệt ở thế ngửa'
                        : undefined
                  }
                  onClick={() => submitMonsterDrop('set')}
                >
                  Thế Thủ Úp
                </button>
              </div>
            </div>
          );
        })(),
        document.body
      )}

        </>
      )}
    </>
  );
}
