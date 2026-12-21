import React, { useEffect, useState } from 'react';
import AvatarPickerCanvas from './AvatarPickerCanvas.jsx';
import { AVATAR_CATALOG } from '../utils/avatarCatalog.js';

function LockPadIcon() {
  return (
    <span className="avatar-tile__lock" aria-hidden="true">
      <svg viewBox="0 0 40 46" width="34" height="40" fill="none">
        <path
          d="M11 19V13.5C11 8.25 15.03 4 20 4C24.97 4 29 8.25 29 13.5V19"
          stroke="#f3d49b"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path
          d="M6 19H34V35.5L20 42L6 35.5V19Z"
          fill="#f2d29a"
          stroke="#4b3214"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M20 25L23.2 30.2L20 35.4L16.8 30.2L20 25Z"
          fill="#1b1c26"
        />
      </svg>
    </span>
  );
}

export default function AvatarPickerModal({
  open,
  currentAvatarId,
  defaultCharacterImage,
  inventory = [],
  saving = false,
  statusMessage = '',
  onClose,
  onSave
}) {
  const [selectedId, setSelectedId] = useState(currentAvatarId || null);
  const [hoveredBtn, setHoveredBtn] = useState(null);

  useEffect(() => {
    if (open) {
      setSelectedId(currentAvatarId || null);
      setHoveredBtn(null);
    }
  }, [open, currentAvatarId]);

  if (!open) return null;

  const ownedSet = new Set(
    (inventory || [])
      .filter((item) => item && Number(item.quantity || 0) > 0)
      .map((item) => item.id)
  );

  const options = [
    {
      id: null,
      name: 'Mặc định',
      image: defaultCharacterImage,
      unlocked: true
    },
    ...AVATAR_CATALOG.map((entry) => ({
      ...entry,
      unlocked: ownedSet.has(entry.id)
    }))
  ];

  const activeOption = options.find((opt) => opt.id === selectedId) || options[0];
  const isCurrent = (activeOption.id || null) === (currentAvatarId || null);
  const canApply = !saving && activeOption.unlocked && !isCurrent;
  const actionLabel = !activeOption.unlocked
    ? 'Chưa mở khóa'
    : isCurrent
      ? 'Đang dùng'
      : saving
        ? 'Đang lưu...'
        : 'Sử dụng';

  return (
    <div
      className="avatar-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Đổi hình đại diện"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose?.();
      }}
    >
      <div className="avatar-stage">
        <AvatarPickerCanvas
          hoveredBtn={hoveredBtn}
          actionLabel={actionLabel}
          actionEnabled={canApply}
        />

        <button
          type="button"
          className="avatar-hit avatar-hit--close"
          aria-label="Đóng đổi hình đại diện"
          onClick={onClose}
          onMouseEnter={() => setHoveredBtn('close')}
          onMouseLeave={() => setHoveredBtn(null)}
        />

        <div className="avatar-overlay">
          <div className="avatar-grid" role="listbox" aria-label="Danh sách hình đại diện">
            {options.map((opt) => {
              const isSelected = (opt.id || null) === (selectedId || null);
              const isEquipped = (opt.id || null) === (currentAvatarId || null);
              return (
                <button
                  key={opt.id || '__default__'}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className={`avatar-tile${isSelected ? ' is-selected' : ''}${!opt.unlocked ? ' is-locked' : ''}`}
                  onClick={() => setSelectedId(opt.id)}
                  title={opt.unlocked ? opt.name : `${opt.name} (Mua tại Shop Vật Phẩm)`}
                >
                  <span className="avatar-tile__frame">
                    <img src={opt.image} alt={opt.name} className="avatar-tile__img" />
                    {!opt.unlocked && <LockPadIcon />}
                    {isEquipped && <span className="avatar-tile__badge">Đang dùng</span>}
                  </span>
                  <span className="avatar-tile__name">{opt.name}</span>
                </button>
              );
            })}
          </div>

          <div className="avatar-footer">
            {statusMessage ? (
              <span className="avatar-status">{statusMessage}</span>
            ) : (
              <span className="avatar-hint">
                Mở khóa thêm avatar tại <strong>Shop Vật Phẩm</strong>
              </span>
            )}
            <button
              type="button"
              className="avatar-hit avatar-hit--apply"
              aria-label={actionLabel}
              disabled={!canApply}
              onClick={() => onSave?.(activeOption.id)}
              onMouseEnter={() => setHoveredBtn('apply')}
              onMouseLeave={() => setHoveredBtn(null)}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
