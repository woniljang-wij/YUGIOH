import { useCallback, useEffect, useRef, useState } from 'react';
import MissionChestsCanvas from './MissionChestsCanvas.jsx';
import MissionDialogCanvas from './MissionDialogCanvas.jsx';
import MissionPanelCanvas from './MissionPanelCanvas.jsx';
import { createRandomUuid } from '../utils/randomUuid.js';

const ACTIVITY_ICON = '/assets/images/progression/activity-points.webp';
const CUSTOM_MISSION_HERO = '/assets/images/missions/mission-hero.webp';
const FALLBACK_MISSION_HERO = '/assets/images/hero/muto-yugi.webp';
const formatNumber = (value) => new Intl.NumberFormat('vi-VN').format(value ?? 0);

function getSegmentedProgressPercent(activityPoints, milestones) {
  if (!milestones.length) return 0;
  const count = milestones.length;
  const maxPos = 90;
  if (activityPoints <= 0) return 0;
  let prevThreshold = 0;
  let prevPos = 0;
  for (let i = 0; i < count; i += 1) {
    const threshold = milestones[i].threshold;
    const pos = count <= 1 ? 50 : 10 + (i / (count - 1)) * 80;
    if (activityPoints <= threshold) {
      const span = Math.max(1, threshold - prevThreshold);
      return prevPos + ((activityPoints - prevThreshold) / span) * (pos - prevPos);
    }
    prevThreshold = threshold;
    prevPos = pos;
  }
  return Math.min(100, maxPos + 10);
}

async function missionRequest(url, options) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Máy chủ không trả về dữ liệu nhiệm vụ hợp lệ.');
  }
  if (!response.ok) throw new Error(result.error || 'Không thể hoàn tất yêu cầu nhiệm vụ.');
  return result;
}

function RewardList({ rewards, compact = false }) {
  return (
    <div className={`mission-rewards${compact ? ' mission-rewards--compact' : ''}`}>
      {rewards.map((reward) => (
        <div className="mission-reward" key={reward.kind}>
          <span className="mission-reward__frame">
            <img src={`/${reward.image}`} alt="" aria-hidden="true" />
          </span>
          <span className="mission-reward__name">{reward.name}</span>
          <strong>×{formatNumber(reward.amount)}</strong>
        </div>
      ))}
    </div>
  );
}

function MissionModal({
  open,
  initialSnapshot,
  onClose,
  onSnapshotChange,
  onWalletChange,
  onInventoryChange,
  onOpenAttendance,
  onOpenShop,
  onOpenAiDuel
}) {
  const panelRef = useRef(null);
  const chestDialogRef = useRef(null);
  const celebrationDialogRef = useRef(null);
  const closeTimerRef = useRef(0);
  const closingRef = useRef(false);
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [loading, setLoading] = useState(false);
  const [pendingAction, setPendingAction] = useState('');
  const [error, setError] = useState('');
  const [detailChestId, setDetailChestId] = useState('');
  const [hoveredChestId, setHoveredChestId] = useState('');
  const [celebration, setCelebration] = useState(null);
  const [closing, setClosing] = useState(false);
  const [heroSrc, setHeroSrc] = useState(CUSTOM_MISSION_HERO);

  const applySnapshot = useCallback((nextSnapshot) => {
    setSnapshot(nextSnapshot);
    onSnapshotChange?.(nextSnapshot);
  }, [onSnapshotChange]);

  const loadSnapshot = useCallback(async () => {
    const result = await missionRequest('/api/missions');
    if (!result.snapshot || !Array.isArray(result.snapshot.missions) || !Array.isArray(result.snapshot.chests)) {
      throw new Error('Dữ liệu nhiệm vụ từ máy chủ không đầy đủ.');
    }
    applySnapshot(result.snapshot);
    return result.snapshot;
  }, [applySnapshot]);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    window.clearTimeout(closeTimerRef.current);
    closingRef.current = false;
    setClosing(false);
    setHeroSrc(CUSTOM_MISSION_HERO);
    setLoading(true);
    setError('');
    loadSnapshot()
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Không thể tải dữ liệu nhiệm vụ.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    window.requestAnimationFrame(() => panelRef.current?.focus());
    return () => {
      active = false;
      window.clearTimeout(closeTimerRef.current);
    };
  }, [open, loadSnapshot]);

  useEffect(() => () => window.clearTimeout(closeTimerRef.current), []);

  const close = (afterClose = onClose) => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => afterClose?.(), 190);
  };

  const applyClaimResult = (result) => {
    if (!result.snapshot || !Array.isArray(result.rewards) || !result.wallet) {
      throw new Error('Kết quả nhận thưởng từ máy chủ không đầy đủ.');
    }
    applySnapshot(result.snapshot);
    onWalletChange?.(result.wallet);
    if (Array.isArray(result.inventory)) onInventoryChange?.(result.inventory);
    setCelebration(result);
  };

  const claimMission = async (mission) => {
    if (pendingAction || !mission.claimable) return;
    setPendingAction(mission.id);
    setError('');
    try {
      const result = await missionRequest('/api/missions/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mission_id: mission.id,
          request_id: createRandomUuid()
        })
      });
      applyClaimResult(result);
    } catch (requestError) {
      setError(requestError.message || 'Không thể nhận thưởng nhiệm vụ.');
      loadSnapshot().catch((refreshError) => {
        console.error('Không thể làm mới nhiệm vụ sau lỗi nhận thưởng:', refreshError);
      });
    } finally {
      setPendingAction('');
    }
  };

  const claimChest = async (chest) => {
    if (pendingAction || !chest.unlocked || chest.claimed) return;
    setPendingAction(chest.id);
    setError('');
    try {
      const result = await missionRequest('/api/missions/chests/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chest_id: chest.id,
          request_id: createRandomUuid()
        })
      });
      if (!result.snapshot || !Array.isArray(result.rewards) || !result.wallet) {
        throw new Error('Kết quả nhận rương từ máy chủ không đầy đủ.');
      }
      applySnapshot(result.snapshot);
      onWalletChange?.(result.wallet);
      if (Array.isArray(result.inventory)) onInventoryChange?.(result.inventory);
      setDetailChestId('');
      setCelebration(result);
    } catch (requestError) {
      setError(requestError.message || 'Không thể nhận phần thưởng rương.');
      loadSnapshot().catch((refreshError) => {
        console.error('Không thể làm mới nhiệm vụ sau lỗi nhận rương:', refreshError);
      });
    } finally {
      setPendingAction('');
    }
  };

  const openAction = (action) => {
    close(() => {
      onClose?.();
      action?.();
    });
  };

  if (!open) return null;

  const currentChest = snapshot?.chests.find((chest) => chest.id === detailChestId);
  const activityPoints = snapshot?.activity_points ?? 0;
  const chestMilestones = snapshot?.chests || [];
  const progressPercent = getSegmentedProgressPercent(activityPoints, chestMilestones);
  const missionRows = snapshot?.missions || [];
  const badgeCount = snapshot?.pending_rewards || 0;

  return (
    <section
      className={`mission-modal${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="missionTitle"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        event.preventDefault();
        if (celebration) setCelebration(null);
        else if (detailChestId) setDetailChestId('');
        else close();
      }}
    >
      <button className="mission-modal__scrim" type="button" onClick={() => close()} aria-label="Đóng nền nhiệm vụ" />
      <div className="mission-panel" ref={panelRef} tabIndex="-1">
        <MissionPanelCanvas panelRef={panelRef} active={open} />
        <header className="mission-panel__header">
          <div className="mission-panel__title">
            <span>TRUNG TÂM NHIỆM VỤ</span>
            <h2 id="missionTitle">NHIỆM VỤ</h2>
          </div>
          <button className="mission-close" type="button" onClick={() => close()} aria-label="Đóng nhiệm vụ">×</button>
        </header>

        <div className="mission-panel__scroll">
          {error && <p className="mission-error" role="alert">{error}</p>}
          <section className="activity-section" aria-labelledby="activityTitle">
            <div
              className={`activity-section__hero-wrap${heroSrc === FALLBACK_MISSION_HERO ? ' is-fallback' : ''}`}
              aria-hidden="true"
            >
              <img
                className="activity-section__hero"
                src={heroSrc}
                alt=""
                onError={() => {
                  if (heroSrc !== FALLBACK_MISSION_HERO) {
                    setHeroSrc(FALLBACK_MISSION_HERO);
                  }
                }}
              />
            </div>
            <div className="activity-section__body">
              <div className="activity-section__heading">
                <img src={ACTIVITY_ICON} alt="" aria-hidden="true" />
                <div>
                  <h3 id="activityTitle">ĐIỂM NĂNG ĐỘNG</h3>
                  <p>
                    <span className="activity-meta-icon" aria-hidden="true">📅</span>
                    Chu kỳ tuần: <b>{snapshot?.week_start || 'Đang tải'} ~ {snapshot?.week_end || ''}</b>
                  </p>
                  <p className="activity-current-progress">
                    <span className="activity-meta-icon" aria-hidden="true">☰</span>
                    Tiến trình hiện tại: <b>{formatNumber(activityPoints)}</b>
                  </p>
                </div>
              </div>

              <div className="mission-chests" aria-label="Rương mốc điểm năng động">
                {snapshot && (
                  <MissionChestsCanvas
                    chests={chestMilestones}
                    hoveredChestId={hoveredChestId}
                  />
                )}
                <div className="mission-chests__buttons">
                  {chestMilestones.map((chest, index) => {
                    const chestStatus = chest.claimed ? 'Đã nhận' : chest.unlocked ? 'Nhận thưởng' : 'Chưa đủ điểm';
                    const chestPosition = chestMilestones.length <= 1
                      ? 50
                      : 10 + (index / Math.max(1, chestMilestones.length - 1)) * 80;
                    return (
                      <button
                        className={`mission-chest${chest.unlocked && !chest.claimed ? ' is-unlocked' : ''}${chest.claimed ? ' is-claimed' : ''}`}
                        type="button"
                        key={chest.id}
                        disabled={Boolean(pendingAction)}
                        onClick={() => setDetailChestId(chest.id)}
                        onMouseEnter={() => setHoveredChestId(chest.id)}
                        onMouseLeave={() => setHoveredChestId('')}
                        onFocus={() => setHoveredChestId(chest.id)}
                        onBlur={() => setHoveredChestId('')}
                        style={{ left: `${chestPosition}%` }}
                        aria-label={`Xem phần thưởng rương ${index + 1}, mốc ${chest.threshold} điểm, ${chestStatus}`}
                      >
                        <span className="mission-chest__status">{chest.claimed ? '✓ ĐÃ NHẬN' : chest.unlocked ? 'NHẬN THƯỞNG' : 'KHÓA'}</span>
                        <strong>{formatNumber(chest.threshold)}</strong>
                        <small>{chest.claimed ? 'Đã mở' : 'Xem phần thưởng'}</small>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className="activity-progress"
                role="progressbar"
                aria-label="Tiến trình điểm năng động tuần"
                aria-valuemin="0"
                aria-valuemax="500"
                aria-valuenow={Math.min(activityPoints, 500)}
              >
                <div className="activity-progress__track">
                  <i style={{ width: `${progressPercent}%` }} />
                </div>
                {chestMilestones.map((chest, index) => {
                  const markerPos = chestMilestones.length <= 1
                    ? 50
                    : 10 + (index / Math.max(1, chestMilestones.length - 1)) * 80;
                  return (
                    <span
                      className={`activity-progress__marker${chest.unlocked ? ' is-active' : ''}`}
                      key={chest.id}
                      style={{ left: `${markerPos}%` }}
                    >
                      <i />
                      <b>{chest.threshold}</b>
                    </span>
                  );
                })}
              </div>
            </div>
          </section>

          <section className="mission-list" aria-label="Danh sách nhiệm vụ">
            {loading && !snapshot ? (
              <p className="mission-status" role="status">Đang tải nhiệm vụ…</p>
            ) : missionRows.map((mission, index) => {
              const isComplete = mission.progress >= mission.target;
              const isAttendanceVisit = mission.id === 'daily_attendance' || mission.id === 'weekly_attendance';
              const isAiDuelVisit = mission.id === 'daily_ai_duel';
              const action = isAttendanceVisit
                ? onOpenAttendance
                : isAiDuelVisit
                  ? onOpenAiDuel
                  : mission.id === 'daily_pack'
                    ? onOpenShop
                    : null;
              const actionLabel = isAttendanceVisit
                ? 'Mở điểm danh'
                : isAiDuelVisit
                  ? 'Vào đấu máy'
                  : 'Mở cửa hàng';
              return (
                <article
                  className={`mission-card${isComplete ? ' is-complete' : ''}${mission.claimed ? ' is-claimed' : ''}`}
                  key={mission.id}
                  style={{ '--mission-index': index }}
                >
                  <header className="mission-card__heading">
                    <span className="mission-card__number">{String(index + 1).padStart(2, '0')}</span>
                    <div>
                      <h3>{mission.name}</h3>
                      <small>{mission.cycle === 'weekly' ? 'NHIỆM VỤ TUẦN' : 'NHIỆM VỤ NGÀY'}</small>
                    </div>
                    {mission.claimed && <span className="mission-card__check" aria-label="Đã nhận">✓</span>}
                  </header>
                  <p className="mission-card__description">{mission.description}</p>
                  <RewardList rewards={mission.rewards} compact />
                  <div className="mission-card__progress" aria-label={`Tiến độ ${mission.progress} trên ${mission.target}`}>
                    <div><i style={{ width: `${Math.min(100, mission.progress * 100 / mission.target)}%` }} /></div>
                    <strong>{mission.progress}/{mission.target}</strong>
                  </div>
                  {!mission.claimed && mission.claimable ? (
                    <button
                      className="mission-action mission-action--claim"
                      type="button"
                      disabled={Boolean(pendingAction)}
                      onClick={() => claimMission(mission)}
                    >
                      {pendingAction === mission.id ? 'ĐANG NHẬN…' : 'NHẬN THƯỞNG'}
                    </button>
                  ) : mission.claimed ? (
                    <button className="mission-action mission-action--done" type="button" disabled>ĐÃ NHẬN ✓</button>
                  ) : action ? (
                    <button
                      className="mission-action mission-action--visit"
                      type="button"
                      disabled={Boolean(pendingAction)}
                      onClick={() => openAction(action)}
                    >
                      <span className="mission-action__inner">
                        {isAttendanceVisit ? (
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <rect x="2" y="3" width="12" height="11" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
                            <path d="M5 1.5v3M11 1.5v3M2 6.5h12" stroke="currentColor" strokeWidth="1.4" />
                          </svg>
                        ) : isAiDuelVisit ? (
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M2.5 2.5l4.2 1.2 5.3 5.3M13.5 2.5l-4.2 1.2-5.3 5.3M10.5 10.5l3 3M5.5 10.5l-3 3M9.5 12l2.5-2.5M6.5 12L4 9.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 16 16" aria-hidden="true">
                            <path d="M1.5 2.5h2l1.6 7.5h7.4l1.5-5.2H4.2" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
                            <circle cx="6.2" cy="12.8" r="1.2" fill="currentColor" />
                            <circle cx="11.8" cy="12.8" r="1.2" fill="currentColor" />
                          </svg>
                        )}
                        {actionLabel}
                      </span>
                    </button>
                  ) : (
                    <span className="mission-action mission-action--progress">ĐANG THỰC HIỆN</span>
                  )}
                </article>
              );
            })}
          </section>
        </div>
      </div>

      {currentChest && (
        <div className="mission-dialog-layer">
          <button className="mission-dialog__scrim" type="button" onClick={() => setDetailChestId('')} aria-label="Đóng chi tiết rương" />
          <section ref={chestDialogRef} className="mission-dialog mission-chest-detail" role="dialog" aria-modal="true" aria-labelledby="chestDetailTitle">
            <MissionDialogCanvas dialogRef={chestDialogRef} variant="chest" />
            <header className="mission-dialog__header">
              <div>
                <span>PHẦN THƯỞNG ĐIỂM NĂNG ĐỘNG</span>
                <h2 id="chestDetailTitle">THƯỞNG NĂNG ĐỘNG</h2>
              </div>
              <button className="mission-close mission-close--small" type="button" onClick={() => setDetailChestId('')} aria-label="Đóng chi tiết rương">×</button>
            </header>
            <div className="mission-chest-detail__summary">
              <span className="mission-chest-detail__art" aria-hidden="true">
                <MissionChestsCanvas key={currentChest.id} chests={[currentChest]} />
              </span>
              <div>
                <strong>Năng động đạt {formatNumber(currentChest.threshold)}</strong>
                <span>{currentChest.claimed ? 'Rương đã được nhận trong tuần này.' : 'Phần thưởng của mốc này'}</span>
              </div>
            </div>
            <div className="mission-chest-detail__rewards">
              <h3>NHẬN ĐƯỢC THƯỞNG</h3>
              <RewardList rewards={currentChest.rewards} />
            </div>
            <div className="mission-dialog__actions">
              {currentChest.claimed ? (
                <button className="mission-action mission-action--done" type="button" disabled>ĐÃ NHẬN ✓</button>
              ) : (
                <button
                  className="mission-action mission-action--claim"
                  type="button"
                  disabled={!currentChest.unlocked || Boolean(pendingAction)}
                  onClick={() => claimChest(currentChest)}
                >
                  {pendingAction === currentChest.id ? 'ĐANG NHẬN…' : 'NHẬN THƯỞNG'}
                </button>
              )}
            </div>
          </section>
        </div>
      )}

      {celebration && (
        <div className="mission-dialog-layer mission-celebration-layer">
          <button className="mission-dialog__scrim" type="button" onClick={() => setCelebration(null)} aria-label="Đóng thông báo phần thưởng" />
          <section ref={celebrationDialogRef} className="mission-dialog mission-celebration" role="dialog" aria-modal="true" aria-labelledby="missionCelebrationTitle">
            <MissionDialogCanvas dialogRef={celebrationDialogRef} variant="celebration" />
            <button className="mission-close mission-close--small" type="button" onClick={() => setCelebration(null)} aria-label="Đóng">×</button>
            <span className="mission-celebration__seal" aria-hidden="true"></span>
            <h2 id="missionCelebrationTitle">CHÚC MỪNG!</h2>
            <p>{celebration.message}</p>
            <RewardList rewards={celebration.rewards} />
            <button className="mission-action mission-action--claim" type="button" onClick={() => setCelebration(null)}>ĐÓNG</button>
          </section>
        </div>
      )}
    </section>
  );
}

export default MissionModal;
