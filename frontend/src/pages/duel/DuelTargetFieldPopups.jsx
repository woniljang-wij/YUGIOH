import { createPortal } from 'react-dom';
import { CardFace } from '../../components/CardFace.jsx';
import { getDuelCardArtwork } from './duelCardArt.js';
import { CardBack } from './DuelWidgets.jsx';

export default function DuelTargetFieldPopups({
  game,
  dispatch,
  handleAction,
  chaosEmperorConfirmSourceId,
  setChaosEmperorConfirmSourceId,
  activateEffect,
  lavaGolemPrompt,
  setLavaGolemPrompt,
  lavaGolemSelectedIds,
  setLavaGolemSelectedIds,
  sendServerAction
}) {
  return (
    <>
        {!game?.busy
          && game?.pendingDecision?.type === 'select_field_cards'
          && (
            (
              game.pendingDecision.effect_card_id === 's-emergency-provisions'
              && game.pendingDecision.target_mode === 'field-spell-trap'
            )
            || (
              game.pendingDecision.effect_card_id === 's-twin-twisters'
              && game.pendingDecision.target_mode === 'field-opponent-spell-trap'
            )
            || (
              game.pendingDecision.effect_card_id === 's-dicephoon'
              && ['field-opponent-spell-trap', 'field-opponent-monster'].includes(
                game.pendingDecision.target_mode
              )
            )
          )
          && (() => {
            const isTwinTwisters = game.pendingDecision.effect_card_id === 's-twin-twisters';
            const isDicephoon = game.pendingDecision.effect_card_id === 's-dicephoon';
            const isOpponentMonsterTarget = game.pendingDecision.target_mode === 'field-opponent-monster';
            const eligibleIds = game.pendingDecision.eligible_target_instance_ids;
            const sourceId = game.pendingDecision.source_instance_id;
            const isOwnNibelungsRing = (card) => {
              if (card?.id !== 's-nibelungs-ring' || card.faceDown) return false;
              const activator = card.nibelungActivator || card.owner;
              return activator === 'me'
                || (game?.viewerSide ? activator === game.viewerSide : activator === 'player');
            };
            const isEnemyNibelungsRing = (card) => {
              if (card?.id !== 's-nibelungs-ring' || card.faceDown) return false;
              const activator = card.nibelungActivator || card.owner;
              return activator === 'opp'
                || (game?.viewerSide ? Boolean(activator && activator !== game.viewerSide) : activator === 'ai');
            };
            const filterEligible = (cards, ownerSide) => cards
              .map((card, index) => ({ card, index }))
              .filter(({ card }) => (
                card?.instance_id
                && card.instance_id !== sourceId
                && !(ownerSide === 'opp' && !isOpponentMonsterTarget && isOwnNibelungsRing(card))
                && (!Array.isArray(eligibleIds) || eligibleIds.includes(card.instance_id))
              ));
            const opponentTargets = filterEligible(
              isOpponentMonsterTarget ? game.field.opp.mon : game.field.opp.st,
              'opp'
            );
            const isEmergencyProvisions = game.pendingDecision.effect_card_id === 's-emergency-provisions';
            const playerSpellTraps = (isTwinTwisters || isDicephoon || isEmergencyProvisions)
              ? (isOpponentMonsterTarget
                ? []
                : filterEligible(game.field.me.st, 'me').filter(({ card }) => isEnemyNibelungsRing(card)))
              : filterEligible(game.field.me.st, 'me');
            const rawMinCount = game.pendingDecision.min_count ?? 1;
            const rawMaxCount = game.pendingDecision.max_count ?? rawMinCount;
            const totalEligibleCount = opponentTargets.length + playerSpellTraps.length;
            const maxCount = totalEligibleCount > 0
              ? Math.min(rawMaxCount, totalEligibleCount)
              : rawMaxCount;
            const minCount = Math.min(rawMinCount, maxCount);
            const diceRoll = game.pendingDecision.dice_roll ?? (isDicephoon ? game.lastDiceRoll?.value : undefined);
            const isReady = (
              game.selectedTargets.length >= minCount
              && game.selectedTargets.length <= maxCount
            );
            const renderGroup = (title, ownerSide, items) => {
              if (!items.length) return null;
              const fallbackTargetLabel = isOpponentMonsterTarget ? 'Quái thú úp' : 'Phép/Bẫy úp';
              return (
                <div className="duel-emergency-provisions-group">
                  {title && <span className="duel-emergency-provisions-group__label">{title}</span>}
                  <div className="duel-night-assailant-popup__cards">
                    {items.map(({ card, index }) => {
                      const selected = game.selectedTargets.includes(card.instance_id);
                      const isFaceDown = Boolean(card.faceDown);
                      const displayLabel = isFaceDown
                        ? ownerSide === 'me'
                          ? `${card.name || fallbackTargetLabel} (Úp)`
                          : `${fallbackTargetLabel} (Ô ${index + 1})`
                        : card.name;
                      const faceCard = isOpponentMonsterTarget && !card.monsterType
                        ? { ...card, monsterType: 'Thường' }
                        : card;
                      return (
                        <button
                          type="button"
                          key={card.instance_id || `${ownerSide}-${isOpponentMonsterTarget ? 'mon' : 'st'}-${index}`}
                          className={[
                            'duel-night-assailant-popup__card',
                            selected ? 'is-selected' : ''
                          ].filter(Boolean).join(' ')}
                          disabled={game.busy}
                          aria-label={displayLabel}
                          title={displayLabel}
                          onClick={() => dispatch({
                            type: 'uiToggleTarget',
                            instanceId: card.instance_id
                          })}
                          aria-pressed={selected}
                        >
                          <div className="duel-night-assailant-popup__card-frame">
                            {isFaceDown ? (
                              <div
                                className="card card--back duel-night-assailant-popup__card-back"
                                aria-label={displayLabel}
                              >
                                <CardBack />
                              </div>
                            ) : (
                              <CardFace
                                card={faceCard}
                                className="duel-card-face duel-night-assailant-popup__card-face"
                                fallbackImage={getDuelCardArtwork(card).fallback}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            };
            const titleId = isTwinTwisters
              ? 'twin-twisters-title'
              : isDicephoon
                ? 'dicephoon-title'
                : 'emergency-provisions-title';
            const eyebrowText = isTwinTwisters
              ? 'SONG BÃO'
              : isDicephoon
                ? Number.isInteger(diceRoll)
                  ? `XÚC XẮC SẤM SÉT · XÚC XẮC: ${diceRoll}`
                  : 'XÚC XẮC SẤM SÉT'
                : Number.isInteger(diceRoll)
                  ? `THỨC ĂN DỰ PHÒNG · XÚC XẮC: ${diceRoll}`
                  : 'THỨC ĂN DỰ PHÒNG';
            const titleText = isTwinTwisters
              ? maxCount > minCount
                ? `Chọn ${minCount}–${maxCount} lá Phép/Bẫy của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                : `Chọn ${minCount} lá Phép/Bẫy của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
              : isDicephoon
                ? isOpponentMonsterTarget
                  ? maxCount > minCount
                    ? `Chọn ${minCount}–${maxCount} quái thú của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                    : `Chọn ${minCount} quái thú của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                  : `Chọn ${minCount} lá Phép/Bẫy của đối thủ để phá hủy (${game.selectedTargets.length}/${maxCount})`
                : `Chọn ${maxCount} lá Phép/Bẫy của đối thủ gửi vào Mộ (${game.selectedTargets.length}/${maxCount})`;
            return createPortal(
              <div className="duel-night-assailant-overlay">
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  className="duel-night-assailant-popup duel-emergency-provisions-popup"
                >
                  <span className="duel-night-assailant-popup__eyebrow">
                    {eyebrowText}
                  </span>
                  <h2 id={titleId} className="duel-night-assailant-popup__title">
                    {titleText}
                  </h2>
                  <div className="duel-emergency-provisions-groups">
                    {renderGroup(
                      (isTwinTwisters || isDicephoon) ? '' : 'Bài Phép/Bẫy của Đối thủ',
                      'opp',
                      opponentTargets
                    )}
                    {renderGroup('Bài Phép/Bẫy của Bạn', 'me', playerSpellTraps)}
                  </div>
                  <button
                    type="button"
                    className={`btn btn--sm duel-night-assailant-popup__confirm${isReady ? ' btn--gold' : ''}`}
                    disabled={game.busy || !isReady}
                    onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
                  >
                    Xác nhận
                  </button>
                </section>
              </div>,
              document.body
            );
          })()}

        {!game?.busy
          && (() => {
            const isNightAssailantPopup = Boolean(
              game?.pendingDecision?.type === 'select_field_cards'
              && game.pendingDecision.effect_card_id === 'm-night-assailant'
              && game.pendingDecision.target_mode === 'field-opponent-monster'
            );
            const isCrassClownPopup = Boolean(
              game?.pendingDecision?.type === 'select_field_cards'
              && game.pendingDecision.effect_card_id === 'm-crass-clown'
              && game.pendingDecision.target_mode === 'field-opponent-monster'
            );
            const isCaiusPopup = Boolean(
              game?.pendingDecision?.type === 'select_field_cards'
              && game.pendingDecision.effect_card_id === 'm-caius-the-shadow-monarch'
            );
            const isBlsPopup = Boolean(
              !isNightAssailantPopup
              && !isCrassClownPopup
              && !isCaiusPopup
              && game?.pendingEffect?.targetMode === 'field-bls-opponent-monster'
            );
            const isBlueEyesAltPopup = Boolean(
              !isNightAssailantPopup
              && !isCrassClownPopup
              && !isCaiusPopup
              && !isBlsPopup
              && game?.pendingEffect?.targetMode === 'field-blue-eyes-alt-opponent-monster'
            );
            if (!isNightAssailantPopup && !isCrassClownPopup && !isCaiusPopup && !isBlsPopup && !isBlueEyesAltPopup) return null;
            const popupTargets = isCaiusPopup
              ? [
                  ...(game.field.opp.mon || []).map((card, index) => ({ card, index, zoneKind: 'mon' })),
                  ...(game.field.opp.st || []).map((card, index) => ({ card, index, zoneKind: 'st' }))
                ]
              : (game.field.opp.mon || []).map((card, index) => ({ card, index, zoneKind: 'mon' }));
            return createPortal(
              <div className="duel-night-assailant-overlay">
                <section
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="night-assailant-title"
                  className="duel-night-assailant-popup"
                >
                  <span className="duel-night-assailant-popup__eyebrow">
                    {isBlueEyesAltPopup
                      ? 'RỒNG TRẮNG MẮT XANH THAY THẾ'
                      : isBlsPopup
                      ? 'CHIẾN BINH GIÁP ĐEN'
                      : isCaiusPopup
                        ? 'MONARCH BÓNG TỐI'
                        : isCrassClownPopup
                          ? 'CHÚ HỀ MA QUÁI'
                          : 'KẺ TẤN CÔNG BÓNG ĐÊM'}
                  </span>
                  <h2 id="night-assailant-title" className="duel-night-assailant-popup__title">
                    {isBlueEyesAltPopup
                      ? 'Chọn 1 quái thú trên sân đối thủ để phá hủy'
                      : isBlsPopup
                      ? 'Chọn 1 quái thú trên sân đối thủ để loại bỏ'
                      : isCaiusPopup
                        ? 'Chọn 1 lá bài trên sân đối thủ để loại bỏ'
                        : isCrassClownPopup
                          ? 'Chọn 1 quái thú trên sân đối thủ để trả về tay'
                          : 'Chọn 1 quái thú đối thủ để phá hủy'}
                  </h2>
                  <div className="duel-night-assailant-popup__cards">
                    {popupTargets.map(({ card, index, zoneKind }) => {
                      if (!card) return null;
                      const selected = game.selectedTargets.includes(card.instance_id);
                      const hiddenLabel = zoneKind === 'st'
                        ? `Phép/Bẫy úp (Ô ${index + 1})`
                        : `Quái thú úp (Ô ${index + 1})`;
                      return (
                        <button
                          type="button"
                          key={card.instance_id || `${card.id}-${zoneKind}-${index}`}
                          className={[
                            'duel-night-assailant-popup__card',
                            selected ? 'is-selected' : ''
                          ].filter(Boolean).join(' ')}
                          disabled={game.busy}
                          aria-label={card.faceDown ? hiddenLabel : card.name}
                          title={card.faceDown ? hiddenLabel : card.name}
                          onClick={() => dispatch({
                            type: 'uiToggleTarget',
                            instanceId: card.instance_id
                          })}
                          aria-pressed={selected}
                        >
                          <div className="duel-night-assailant-popup__card-frame">
                            {card.faceDown ? (
                              <div
                                className="card card--back duel-night-assailant-popup__card-back"
                                aria-label={hiddenLabel}
                              >
                                <CardBack />
                              </div>
                            ) : (
                              <CardFace
                                card={
                                  zoneKind === 'mon' && !card.monsterType
                                    ? { ...card, monsterType: 'Thường' }
                                    : card
                                }
                                className="duel-card-face duel-night-assailant-popup__card-face"
                                fallbackImage={getDuelCardArtwork(card).fallback}
                              />
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="duel-night-assailant-popup__actions">
                    {(isBlsPopup || isBlueEyesAltPopup) && (
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={game.busy}
                        onClick={() => handleAction({ type: 'cancelEffect' })}
                      >
                        Hủy
                      </button>
                    )}
                    <button
                      type="button"
                      className={`btn btn--sm duel-night-assailant-popup__confirm${game.selectedTargets.length === 1 ? ' btn--gold' : ''}`}
                      disabled={game.busy || game.selectedTargets.length !== 1}
                      onClick={() => handleAction({ type: 'resolveSelectedEffect' })}
                    >
                      Xác nhận
                    </button>
                  </div>
                </section>
              </div>,
              document.body
            );
          })()}

        {!game?.busy && lavaGolemPrompt && (() => {
          const oppMonsters = (game?.field?.opp?.mon || [])
            .map((card, index) => ({ card, index }))
            .filter(({ card }) => Boolean(card?.instance_id));
          if (oppMonsters.length < 2) return null;
          const isReady = lavaGolemSelectedIds.length === 2;
          return createPortal(
            <div className="duel-night-assailant-overlay">
              <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="lava-golem-tribute-title"
                className="duel-night-assailant-popup"
              >
                <span className="duel-night-assailant-popup__eyebrow">
                  NGƯỜI ĐÁ DUNG NHAM
                </span>
                <h2 id="lava-golem-tribute-title" className="duel-night-assailant-popup__title">
                  Chọn 2 quái thú đối thủ để Hiến tế ({lavaGolemSelectedIds.length}/2)
                </h2>
                <div className="duel-night-assailant-popup__cards">
                  {oppMonsters.map(({ card, index }) => {
                    const selected = lavaGolemSelectedIds.includes(card.instance_id);
                    const displayLabel = card.faceDown ? `Quái thú úp (Ô ${index + 1})` : card.name;
                    return (
                      <button
                        type="button"
                        key={card.instance_id || `lava-opp-${index}`}
                        className={[
                          'duel-night-assailant-popup__card',
                          selected ? 'is-selected' : ''
                        ].filter(Boolean).join(' ')}
                        disabled={game.busy}
                        aria-label={displayLabel}
                        title={displayLabel}
                        aria-pressed={selected}
                        onClick={() => setLavaGolemSelectedIds((prev) => (
                          prev.includes(card.instance_id)
                            ? prev.filter((id) => id !== card.instance_id)
                            : prev.length >= 2
                              ? prev
                              : [...prev, card.instance_id]
                        ))}
                      >
                        <div className="duel-night-assailant-popup__card-frame">
                          {card.faceDown ? (
                            <div
                              className="card card--back duel-night-assailant-popup__card-back"
                              aria-label={displayLabel}
                            >
                              <CardBack />
                            </div>
                          ) : (
                            <CardFace
                              card={card.monsterType ? card : { ...card, monsterType: 'Thường' }}
                              className="duel-card-face duel-night-assailant-popup__card-face"
                              fallbackImage={getDuelCardArtwork(card).fallback}
                            />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="duel-night-assailant-popup__actions">
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={game.busy}
                    onClick={() => {
                      setLavaGolemPrompt(null);
                      setLavaGolemSelectedIds([]);
                    }}
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    className={`btn btn--sm duel-night-assailant-popup__confirm${isReady ? ' btn--gold' : ''}`}
                    disabled={game.busy || !isReady}
                    onClick={() => {
                      const sourceInstanceId = lavaGolemPrompt.sourceInstanceId;
                      const tributeIds = lavaGolemSelectedIds.slice(0, 2);
                      setLavaGolemPrompt(null);
                      setLavaGolemSelectedIds([]);
                      sendServerAction({
                        type: 'special_summon_lava_golem',
                        source_instance_id: sourceInstanceId,
                        tribute_instance_ids: tributeIds
                      });
                    }}
                  >
                    Xác nhận
                  </button>
                </div>
              </section>
            </div>,
            document.body
          );
        })()}

        {!game?.busy && chaosEmperorConfirmSourceId && createPortal(
          <div className="duel-night-assailant-overlay">
            <section
              role="dialog"
              aria-modal="true"
              aria-labelledby="chaos-emperor-confirm-title"
              className="duel-night-assailant-popup"
            >
              <span className="duel-night-assailant-popup__eyebrow">
                CHÚA RỒNG HÙNG MẠNH
              </span>
              <h2 id="chaos-emperor-confirm-title" className="duel-night-assailant-popup__title">
                Bạn có muốn kích hoạt hiệu ứng
              </h2>
              <div className="duel-night-assailant-popup__actions">
                <button
                  type="button"
                  className="btn btn--sm"
                  disabled={game.busy}
                  onClick={() => setChaosEmperorConfirmSourceId(null)}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  className="btn btn--sm btn--gold duel-night-assailant-popup__confirm"
                  disabled={game.busy}
                  onClick={() => {
                    const sourceId = chaosEmperorConfirmSourceId;
                    setChaosEmperorConfirmSourceId(null);
                    activateEffect(sourceId);
                  }}
                >
                  Xác nhận
                </button>
              </div>
            </section>
          </div>,
          document.body
        )}

    </>
  );
}
