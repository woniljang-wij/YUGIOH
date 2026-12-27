import React, { useEffect, useRef, useState } from 'react';
import { tracePoly } from '../renderers/millenniumCanvas.js';

function ArenaDialogCanvas({ variant = 'keypad', active = true }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const draw = () => {
      const bounds = host.getBoundingClientRect();
      const w = Math.max(280, Math.round(bounds.width || 520));
      const h = Math.max(220, Math.round(bounds.height || 380));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const cut = 12;
      const topY = variant === 'report' ? 20 : 6;
      const frame = [
        [cut, topY],
        [w - cut, topY],
        [w, topY + cut],
        [w, h - cut],
        [w - cut, h],
        [cut, h],
        [0, h - cut],
        [0, topY + cut]
      ];
      ctx.save();
      tracePoly(ctx, frame);
      const fill = ctx.createLinearGradient(0, topY, 0, h);
      fill.addColorStop(0, '#3e445e');
      fill.addColorStop(0.5, '#343951');
      fill.addColorStop(1, '#2b3045');
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.strokeStyle = '#9aa8c7';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(20, 24, 38, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(4, topY + 4, w - 8, h - topY - 8);

      // Đinh tán/tai kim loại ở các góc khớp với ảnh tham chiếu 3 & 4
      ctx.fillStyle = '#aeb9d4';
      [
        [8, topY + 2, 16, 4],
        [w - 24, topY + 2, 16, 4],
        [8, h - 6, 16, 4],
        [w - 24, h - 6, 16, 4]
      ].forEach(([rx, ry, rw, rh]) => {
        ctx.fillRect(rx, ry, rw, rh);
      });
      ctx.restore();
    };

    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    observer?.observe(host);
    draw();

    return () => observer?.disconnect();
  }, [variant, active]);

  return <canvas ref={canvasRef} className="arena-dialog__canvas" aria-hidden="true" />;
}

export function RoomCodeModal({ open, onClose, onConfirm }) {
  const [digits, setDigits] = useState('');
  const inputRef = useRef(null);
  const digitsRef = useRef('');
  const onCloseRef = useRef(onClose);
  const onConfirmRef = useRef(onConfirm);

  digitsRef.current = digits;
  onCloseRef.current = onClose;
  onConfirmRef.current = onConfirm;

  useEffect(() => {
    if (!open) {
      setDigits('');
      return undefined;
    }
    const focusTimer = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current?.();
        return;
      }
      if (event.key === 'Enter' || event.code === 'NumpadEnter') {
        event.preventDefault();
        event.stopPropagation();
        onConfirmRef.current?.(digitsRef.current);
        return;
      }
      if (event.target === inputRef.current) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const codeMatch = event.code?.match(/^(?:Digit|Numpad)([0-9])$/);
      const typedDigit = /^[0-9]$/.test(event.key)
        ? event.key
        : (codeMatch ? codeMatch[1] : '');
      if (typedDigit) {
        event.preventDefault();
        setDigits((prev) => (prev.length < 6 ? prev + typedDigit : prev));
        inputRef.current?.focus();
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        setDigits((prev) => prev.slice(0, -1));
        inputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.cancelAnimationFrame(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  if (!open) return null;

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

  return (
    <div
      className="arena-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Nhập số phòng"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="arena-dialog arena-dialog--keypad">
        <ArenaDialogCanvas variant="keypad" active={open} />
        <button
          type="button"
          className="arena-dialog__close"
          aria-label="Đóng"
          onClick={onClose}
        >
          ✕
        </button>

        <div
          className="arena-keypad__display"
          onClick={() => inputRef.current?.focus()}
        >
          <div className="arena-keypad__text arena-keypad__field">
            <span className="arena-keypad__label">Nhập số phòng:</span>
            <input
              ref={inputRef}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              className="arena-keypad__input"
              aria-label="Nhập số phòng"
              placeholder="------"
              value={digits}
              onChange={(event) => {
                const nextDigits = event.target.value.replace(/\D/g, '').slice(0, 6);
                setDigits(nextDigits);
              }}
            />
          </div>
          <button
            type="button"
            className="arena-keypad__clear"
            aria-label="Xóa số"
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              setDigits((prev) => prev.slice(0, -1));
              inputRef.current?.focus();
            }}
          >
            ✕
          </button>
        </div>

        <div className="arena-keypad__grid">
          {keys.map((digit) => (
            <button
              key={digit}
              type="button"
              className="arena-keypad__key"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setDigits((prev) => (prev.length < 6 ? prev + digit : prev));
                inputRef.current?.focus();
              }}
            >
              {digit}
            </button>
          ))}
        </div>

        <div className="arena-keypad__actions">
          <button
            type="button"
            className="arena-room__btn arena-keypad__confirm"
            onClick={() => onConfirm(digits)}
          >
            Đồng ý
          </button>
        </div>
      </div>
    </div>
  );
}

const CHARACTER_AVATARS = {
  'kaiba-seto': '/assets/images/hero/kaiba-seto.webp',
  'muto-yugi': '/assets/images/hero/muto-yugi.webp',
  'jonouchi-katsuya': '/assets/images/hero/jonouchi-katsuya.webp'
};

function formatBattleReportTime(value) {
  if (!value) return '--/--/---- --:--';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '--/--/---- --:--';
  const dd = String(parsed.getDate()).padStart(2, '0');
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const yyyy = parsed.getFullYear();
  const hh = String(parsed.getHours()).padStart(2, '0');
  const min = String(parsed.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

export function BattleReportModal({ open, onClose, onReplay }) {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    fetch('/api/arena/battle-reports', { credentials: 'same-origin' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data?.error || 'Không thể tải chiến báo.');
        }
        return data;
      })
      .then((data) => {
        if (!cancelled) {
          setReports(Array.isArray(data?.reports) ? data.reports : []);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || 'Không thể tải chiến báo.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      cancelled = true;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="arena-dialog-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="arenaBattleReportTitle"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="arena-dialog arena-dialog--report">
        <ArenaDialogCanvas variant="report" active={open} />
        <div className="arena-report__header">
          <span className="arena-report__wing arena-report__wing--left" aria-hidden="true" />
          <h2 id="arenaBattleReportTitle" className="arena-report__title">Chiến báo</h2>
          <span className="arena-report__wing arena-report__wing--right" aria-hidden="true" />
        </div>
        <button
          type="button"
          className="arena-dialog__close arena-dialog__close--report"
          aria-label="Đóng chiến báo"
          onClick={onClose}
        >
          ✕
        </button>
        <div className="arena-report__body">
          {loading ? (
            <p className="arena-report__empty">Đang tải chiến báo...</p>
          ) : error ? (
            <p className="arena-report__empty">{error}</p>
          ) : reports.length === 0 ? (
            <p className="arena-report__empty">(Chưa có chiến báo)</p>
          ) : (
            <ul className="arena-report__list">
              {reports.map((report) => {
                const outcome = report.outcome === 'win'
                  ? 'win'
                  : (report.outcome === 'lose' ? 'lose' : 'draw');
                const outcomeLabel = outcome === 'win'
                  ? 'WIN'
                  : (outcome === 'lose' ? 'LOSE' : 'DRAW');
                const avatarSrc = CHARACTER_AVATARS[report.opponent_character_id]
                  || '/assets/images/hero/muto-yugi.webp';
                return (
                  <li key={report.id} className={`arena-report__item arena-report__item--${outcome}`}>
                    <span className={`arena-report__outcome arena-report__outcome--${outcome}`}>
                      {outcomeLabel}
                    </span>
                    <div className="arena-report__opponent">
                      <img
                        className="arena-report__avatar"
                        src={avatarSrc}
                        alt={report.opponent_name || 'Đối thủ'}
                      />
                      <div className="arena-report__meta">
                        <strong className="arena-report__opponent-name">
                          {report.opponent_name || 'Đối thủ'}
                        </strong>
                        <span className="arena-report__time">
                          {formatBattleReportTime(report.ended_at)}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="arena-report__replay-btn"
                      onClick={() => onReplay?.(report.id)}
                    >
                      Phát lại
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
