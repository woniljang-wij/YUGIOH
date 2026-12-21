import React, { useEffect, useState } from 'react';
import MailboxCanvas from './MailboxCanvas.jsx';

function EnvelopeGiftIcon({ isRead, isClaimed }) {
  return (
    <span className={`mailbox-item__icon ${isRead ? 'is-read' : ''} ${isClaimed ? 'is-claimed' : ''}`} aria-hidden="true">
      <svg viewBox="0 0 36 28" width="32" height="25" fill="none">
        <rect
          x="2"
          y="4"
          width="24"
          height="17"
          rx="2.5"
          fill={isRead ? '#8a98be' : '#dbe6ff'}
        />
        <path
          d="M3 5.5L14 14L25 5.5"
          stroke={isRead ? '#4a5882' : '#4a62a8'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {!isClaimed ? (
          <g transform="translate(18, 12)">
            <rect x="0" y="3" width="14" height="10" rx="1.5" fill="#f0b64d" stroke="#704308" strokeWidth="1" />
            <rect x="-1" y="1" width="16" height="3.5" rx="1" fill="#ffd479" stroke="#704308" strokeWidth="0.9" />
            <rect x="5.5" y="1" width="3" height="12" fill="#e25d36" />
          </g>
        ) : null}
      </svg>
    </span>
  );
}

export default function MailboxModal({
  open,
  mailbox,
  loading,
  busyAction,
  statusMessage,
  onClose,
  onSelectMail,
  onClaimMail,
  onClaimAll,
  onClearAll
}) {
  const [selectedMailId, setSelectedMailId] = useState(null);
  const [hoveredBtn, setHoveredBtn] = useState(null);

  const mails = mailbox?.mails || [];
  const totalCount = mailbox?.total_count ?? mails.length;
  const maxCount = mailbox?.max_count ?? 100;
  const selectedMail = mails.find((item) => item.id === selectedMailId) || null;
  const canClaimAll = mails.some((item) => !item.is_claimed && item.rewards?.length);
  const canClearAll = mails.some((item) => item.is_claimed);

  useEffect(() => {
    if (!open) {
      setSelectedMailId(null);
      setHoveredBtn(null);
    }
  }, [open]);

  useEffect(() => {
    if (selectedMailId && !mails.some((item) => item.id === selectedMailId)) {
      setSelectedMailId(null);
    }
  }, [mails, selectedMailId]);

  if (!open) return null;

  const viewMode = mails.length === 0 ? 'empty' : selectedMail ? 'detail' : 'list';

  const handleSelect = (mail) => {
    setSelectedMailId(mail.id);
    onSelectMail?.(mail);
  };

  return (
    <div
      className="mailbox-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Hộp thư"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="mailbox-stage">
        <MailboxCanvas
          viewMode={viewMode}
          hoveredBtn={hoveredBtn}
          canClaimAll={canClaimAll}
          canClearAll={canClearAll}
          isSelectedClaimed={Boolean(selectedMail?.is_claimed)}
        />

        <button
          type="button"
          className="mailbox-hit mailbox-hit--close"
          aria-label="Đóng hộp thư"
          onClick={onClose}
          onMouseEnter={() => setHoveredBtn('close')}
          onMouseLeave={() => setHoveredBtn(null)}
        />

        {mails.length > 0 ? (
          <div className="mailbox-overlay">
            <div className="mailbox-list-pane">
              <div className="mailbox-count">
                Số lượng <strong>{totalCount}</strong>/{maxCount}
              </div>

              <div className="mailbox-list" role="list">
                {mails.map((mail) => {
                  const isActive = selectedMail?.id === mail.id;
                  return (
                    <button
                      key={mail.id}
                      type="button"
                      role="listitem"
                      className={`mailbox-item ${isActive ? 'is-active' : ''} ${mail.is_read ? 'is-read' : 'is-unread'}`}
                      onClick={() => handleSelect(mail)}
                    >
                      <EnvelopeGiftIcon isRead={mail.is_read} isClaimed={mail.is_claimed} />
                      <span className="mailbox-item__title">{mail.title}</span>
                      <span className="mailbox-item__date">{mail.date_label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="mailbox-list-footer">
                <button
                  type="button"
                  className="mailbox-hit mailbox-hit--action"
                  aria-label="Xóa tất cả"
                  disabled={busyAction || !canClearAll}
                  onClick={onClearAll}
                  onMouseEnter={() => setHoveredBtn('clear')}
                  onMouseLeave={() => setHoveredBtn(null)}
                />
                <button
                  type="button"
                  className="mailbox-hit mailbox-hit--action"
                  aria-label="Nhận nhanh"
                  disabled={busyAction || !canClaimAll}
                  onClick={onClaimAll}
                  onMouseEnter={() => setHoveredBtn('claimAll')}
                  onMouseLeave={() => setHoveredBtn(null)}
                />
              </div>
            </div>

            <div className="mailbox-detail-pane">
              {selectedMail ? (
                <>
                  <div className="mailbox-detail-header-spacer" aria-hidden="true" />
                  <div className="mailbox-detail-body">
                    <h3 className="mailbox-detail__title">{selectedMail.title}</h3>
                    <p className="mailbox-detail__text">{selectedMail.body}</p>

                    {selectedMail.rewards?.length ? (
                      <div className="mailbox-rewards">
                        {selectedMail.rewards.map((reward, index) => (
                          <div
                            key={`${reward.kind}-${index}`}
                            className={`mailbox-reward-slot ${selectedMail.is_claimed ? 'is-claimed' : ''}`}
                            title={`${reward.name} x${reward.amount}`}
                          >
                            <img src={reward.image} alt={reward.name} className="mailbox-reward-slot__img" />
                            <span className="mailbox-reward-slot__qty">{reward.amount}</span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                  <div className="mailbox-detail-footer">
                    <button
                      type="button"
                      className="mailbox-hit mailbox-hit--claim"
                      aria-label={selectedMail.is_claimed ? 'Đã nhận' : 'Nhận'}
                      disabled={busyAction || selectedMail.is_claimed}
                      onClick={() => onClaimMail?.(selectedMail)}
                      onMouseEnter={() => setHoveredBtn('claimOne')}
                      onMouseLeave={() => setHoveredBtn(null)}
                    />
                  </div>
                </>
              ) : null}
            </div>
          </div>
        ) : loading ? (
          <div className="mailbox-loading-note">Đang tải thư...</div>
        ) : null}

        {statusMessage ? (
          <div className="mailbox-status-toast">{statusMessage}</div>
        ) : null}
      </div>
    </div>
  );
}
