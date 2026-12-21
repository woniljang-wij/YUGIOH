import React from 'react';
import { createPortal } from 'react-dom';
import { CardFace } from '../../components/CardFace.jsx';

/**
 * Reusable visual card picker modal that renders eligible hand, graveyard,
 * deck, or field cards using the same shared CardFace styling as hand cards.
 */
export default function DuelCardPickerModal({
  open,
  eyebrow,
  title,
  subtitle = '',
  groups = [],
  emptyText = 'Không có lá bài hợp lệ.',
  statusText = '',
  confirmLabel = 'Xác nhận',
  confirmDisabled = false,
  onConfirm,
  secondaryLabel = '',
  secondaryDisabled = false,
  onSecondary,
  getArtworkFallback,
  renderCardBack,
  wide = false,
  titleId = 'duel-card-picker-title'
}) {
  if (!open) return null;

  const hasCards = groups.some((group) => group.items?.length);
  const showGroupLabels = groups.filter((group) => group.items?.length).length > 1
    || groups.some((group) => Boolean(group.label));

  return createPortal(
    <div className="duel-night-assailant-overlay">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`duel-night-assailant-popup duel-card-picker-popup${wide ? ' duel-emergency-provisions-popup' : ''}`}
      >
        {eyebrow && (
          <span className="duel-night-assailant-popup__eyebrow">{eyebrow}</span>
        )}
        <h2 id={titleId} className="duel-night-assailant-popup__title">
          {title}
        </h2>
        {subtitle && (
          <p className="duel-card-picker__subtitle">{subtitle}</p>
        )}

        {hasCards ? (
          <div className="duel-emergency-provisions-groups">
            {groups.map((group) => {
              if (!group.items?.length) return null;
              return (
                <div key={group.key} className="duel-emergency-provisions-group">
                  {showGroupLabels && group.label && (
                    <span className="duel-emergency-provisions-group__label">
                      {group.label}
                    </span>
                  )}
                  <div className="duel-night-assailant-popup__cards duel-card-picker__cards">
                    {group.items.map(({
                      key,
                      card,
                      selected = false,
                      disabled = false,
                      faceDown = false,
                      displayName,
                      badge = '',
                      ariaLabel,
                      onSelect
                    }) => {
                      const category = String(card?.category || card?.type || '').toLowerCase();
                      const monsterType = card?.monsterType || 'Thường';
                      const typeClass = category === 'spell'
                        ? ' card--spell'
                        : category === 'trap'
                          ? ' card--trap'
                          : '';
                      const label = displayName || card?.name || 'Lá bài';
                      return (
                        <button
                          key={key}
                          type="button"
                          className={[
                            'duel-night-assailant-popup__card',
                            'duel-card-picker__item',
                            selected ? 'is-selected' : '',
                            disabled ? 'is-disabled' : ''
                          ].filter(Boolean).join(' ')}
                          disabled={disabled}
                          aria-label={ariaLabel || label}
                          title={label}
                          aria-pressed={selected}
                          onClick={onSelect}
                        >
                          <div
                            className={`duel-card-picker__frame card card--shared-face${typeClass}${selected ? ' card--sel' : ''}`}
                            data-id={card?.id}
                            data-card-category={category}
                            data-card-monster-type={monsterType}
                            data-attribute={card?.attribute || card?.attr}
                            data-level={card?.level ?? card?.lv}
                          >
                            {faceDown ? (
                              <div
                                className="card card--back duel-night-assailant-popup__card-back"
                                aria-label={label}
                              >
                                {renderCardBack ? renderCardBack() : null}
                              </div>
                            ) : (
                              <CardFace
                                card={card?.monsterType ? card : { ...card, monsterType }}
                                className="duel-card-face duel-card-picker__face"
                                fallbackImage={getArtworkFallback ? getArtworkFallback(card) : undefined}
                              />
                            )}
                            {badge && (
                              <span className="duel-card-picker__badge">{badge}</span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="duel-card-picker__empty">{emptyText}</p>
        )}

        <div className="duel-card-picker__footer">
          {statusText && (
            <span className="duel-card-picker__status" role="status">
              {statusText}
            </span>
          )}
          <div className="duel-card-picker__actions">
            {secondaryLabel && onSecondary && (
              <button
                type="button"
                className="btn btn--sm duel-card-picker__secondary"
                disabled={secondaryDisabled}
                onClick={onSecondary}
              >
                {secondaryLabel}
              </button>
            )}
            {onConfirm && (
              <button
                type="button"
                className={`btn btn--sm duel-night-assailant-popup__confirm${!confirmDisabled ? ' btn--gold' : ''}`}
                disabled={confirmDisabled}
                onClick={onConfirm}
              >
                {confirmLabel}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>,
    document.body
  );
}
