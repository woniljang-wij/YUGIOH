const INTERACTIVE_SELECTOR = [
  'button',
  'a',
  'input',
  'select',
  'textarea',
  'label',
  '[role="button"]',
  '[role="dialog"]',
  '[role="menuitem"]',
  '.card',
  '.zone',
  '.duel-field-monster',
  '.duel-spell-trap',
  '.hex',
  '.bbtn',
  '.tbtn',
  '.deck-card',
  '.deck-zone__card',
  '.hand__card'
].join(', ');

function isEmptySpaceTarget(target) {
  if (!target || typeof target.closest !== 'function') return false;
  return !target.closest(INTERACTIVE_SELECTOR);
}

function getFullscreenElement() {
  return (
    document.fullscreenElement
    || document.webkitFullscreenElement
    || document.msFullscreenElement
    || null
  );
}

async function toggleFullscreen() {
  try {
    if (getFullscreenElement()) {
      const exit = document.exitFullscreen
        || document.webkitExitFullscreen
        || document.msExitFullscreen;
      if (typeof exit === 'function') {
        await exit.call(document);
      }
      return;
    }
    const root = document.documentElement;
    const enter = root.requestFullscreen
      || root.webkitRequestFullscreen
      || root.msRequestFullscreen;
    if (typeof enter === 'function') {
      await enter.call(root);
      if (typeof window.screen?.orientation?.lock === 'function') {
        window.screen.orientation.lock('landscape').catch(() => {});
      }
    }
  } catch {
    // Bỏ qua lỗi từ chối quyền/cử chỉ toàn màn hình của trình duyệt
  }
}

export function applyDesktopMobileViewport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const isTouchDevice = ('ontouchstart' in window) || ((navigator.maxTouchPoints || 0) > 0);
  if (!isTouchDevice) return;
  const meta = document.querySelector('meta[name="viewport"]');
  if (!meta) return;

  const updateScale = () => {
    const isLandscape = Boolean(
      window.matchMedia?.('(orientation: landscape)')?.matches
      || (window.screen && window.screen.width > window.screen.height)
    );
    const rawWidth = window.screen
      ? (isLandscape
        ? Math.max(window.screen.width, window.screen.height)
        : Math.min(window.screen.width, window.screen.height))
      : window.innerWidth;
    if (!rawWidth || rawWidth >= 1440) return;
    const scale = Math.max(0.25, Math.min(1, rawWidth / 1440)).toFixed(4);
    meta.setAttribute(
      'content',
      `width=1440,initial-scale=${scale},minimum-scale=${scale},maximum-scale=${scale},user-scalable=no,viewport-fit=cover`
    );
  };

  if (typeof Element !== 'undefined' && !window.__desktopZoomRectPatched) {
    window.__desktopZoomRectPatched = true;
    const rawGetBoundingClientRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function patchedGetBoundingClientRect() {
      const rect = rawGetBoundingClientRect.call(this);
      const z = window.__desktopZoomFactor || 1;
      if (!z || z === 1) return rect;
      const left = rect.left / z;
      const top = rect.top / z;
      const width = rect.width / z;
      const height = rect.height / z;
      if (typeof DOMRect === 'function') {
        return new DOMRect(left, top, width, height);
      }
      return {
        left,
        top,
        right: left + width,
        bottom: top + height,
        x: left,
        y: top,
        width,
        height,
        toJSON() {
          return { left, top, right: left + width, bottom: top + height, x: left, y: top, width, height };
        }
      };
    };
  }

  const updateZoomFallback = () => {
    const rootStyle = document.documentElement.style;
    const vw = window.innerWidth || document.documentElement.clientWidth || 0;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    if (vw > 0 && vw < 1360) {
      const zNum = Math.max(0.25, Math.min(1, vw / 1440));
      const z = zNum.toFixed(4);
      window.__desktopZoomFactor = Number(z);
      if (rootStyle.zoom !== z) {
        rootStyle.zoom = z;
      }
      rootStyle.setProperty('--vw', `${(vw / zNum / 100).toFixed(4)}px`);
      if (vh > 0) {
        rootStyle.setProperty('--vh', `${(vh / zNum / 100).toFixed(4)}px`);
      }
    } else {
      window.__desktopZoomFactor = 1;
      if (rootStyle.zoom) {
        rootStyle.zoom = '';
      }
      rootStyle.removeProperty('--vw');
      rootStyle.removeProperty('--vh');
    }
  };

  updateScale();
  updateZoomFallback();
  if (!window.__desktopMobileViewportBound) {
    window.__desktopMobileViewportBound = true;
    const syncViewportAndZoom = () => {
      updateScale();
      updateZoomFallback();
    };
    window.addEventListener('orientationchange', () => {
      window.setTimeout(syncViewportAndZoom, 120);
    });
    window.addEventListener('resize', syncViewportAndZoom);
    document.addEventListener('fullscreenchange', () => {
      window.setTimeout(syncViewportAndZoom, 60);
    });
    document.addEventListener('webkitfullscreenchange', () => {
      window.setTimeout(syncViewportAndZoom, 60);
    });
  }
}

export const ROOT_ROUTE_STORAGE_KEY = 'yugioh.rootRoute';
const ROOT_PAGE_COOKIE_NAME = 'yugioh_page';

function setRootPageCookie(route = '') {
  if (typeof document === 'undefined') return;
  if (route) {
    document.cookie = `${ROOT_PAGE_COOKIE_NAME}=${encodeURIComponent(route)}; path=/; SameSite=Lax`;
  } else {
    document.cookie = `${ROOT_PAGE_COOKIE_NAME}=; path=/; max-age=0; SameSite=Lax`;
  }
}

/**
 * Trả về chuỗi truy vấn đang hoạt động từ `window.location.search` hoặc tuyến đường ẩn đã lưu.
 */
export function getMaskedSearch() {
  if (typeof window === 'undefined') return '';
  if (window.location.search) return window.location.search;
  try {
    const saved = window.sessionStorage.getItem(ROOT_ROUTE_STORAGE_KEY) || '';
    const qIdx = saved.indexOf('?');
    return qIdx >= 0 ? saved.slice(qIdx) : '';
  } catch {
    return '';
  }
}

/**
 * Điều hướng sang trang khác trong khi vẫn giữ thanh địa chỉ trình duyệt ở `/`.
 *
 * @param {string} targetUrl Đường dẫn đích (ví dụ `/index.html` hoặc `/duel.html?...`).
 * @param {{ replace?: boolean }} [options]
 */
export function navigateMasked(targetUrl, { replace = false } = {}) {
  if (typeof window === 'undefined') return;
  const normalized = targetUrl.startsWith('/') ? targetUrl : `/${targetUrl}`;
  try {
    window.sessionStorage.setItem(ROOT_ROUTE_STORAGE_KEY, normalized);
  } catch {
    // Bỏ qua lỗi truy cập bộ nhớ lưu trữ
  }
  setRootPageCookie(normalized);
  if (replace) {
    window.location.replace('/');
  } else {
    window.location.assign('/');
  }
}

/**
 * Ẩn thanh địa chỉ trình duyệt thành `/` và tùy chọn ghi nhớ tuyến đường hiện tại khi tải lại trang.
 *
 * @param {string} [rememberRoute] Tuyến đường (bao gồm chuỗi truy vấn) để khôi phục khi tải lại tại `/`.
 */
export function maskAddressBarToRoot(rememberRoute = '') {
  if (typeof window === 'undefined') return;
  try {
    if (rememberRoute) {
      window.sessionStorage.setItem(ROOT_ROUTE_STORAGE_KEY, rememberRoute);
    } else {
      window.sessionStorage.removeItem(ROOT_ROUTE_STORAGE_KEY);
    }
  } catch {
    // Bỏ qua lỗi truy cập bộ nhớ lưu trữ
  }
  setRootPageCookie(rememberRoute);
  if (window.location.pathname !== '/' || window.location.search || window.location.hash) {
    try {
      window.history.replaceState(window.history.state, '', '/');
    } catch {
      // Bỏ qua lỗi History API
    }
  }
}

/**
 * Cài đặt trình xử lý chạm đúp / nhấp đúp toàn cục trên vùng trống để bật tắt toàn màn hình.
 */
export function installDoubleTapFullscreen() {
  applyDesktopMobileViewport();
  if (typeof document === 'undefined' || document.__doubleTapFullscreenInstalled) {
    return;
  }
  document.__doubleTapFullscreenInstalled = true;

  let lastTapAt = 0;
  let lastTapX = 0;
  let lastTapY = 0;
  let lastToggleAt = 0;

  const tryToggle = (target) => {
    const now = Date.now();
    if (now - lastToggleAt < 450) return;
    if (!isEmptySpaceTarget(target)) return;
    lastToggleAt = now;
    void toggleFullscreen();
  };

  document.addEventListener('dblclick', (event) => {
    if (event.button !== 0) return;
    tryToggle(event.target);
  });

  document.addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    if (!isEmptySpaceTarget(event.target)) {
      lastTapAt = 0;
      return;
    }
    const now = Date.now();
    const dx = Math.abs(event.clientX - lastTapX);
    const dy = Math.abs(event.clientY - lastTapY);
    if (lastTapAt && now - lastTapAt <= 340 && dx <= 28 && dy <= 28) {
      lastTapAt = 0;
      tryToggle(event.target);
    } else {
      lastTapAt = now;
      lastTapX = event.clientX;
      lastTapY = event.clientY;
    }
  }, { passive: true });
}
