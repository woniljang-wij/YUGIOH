/**
 * Tạo URL ws:// hoặc wss:// cùng nguồn cho điểm cuối WebSocket thời gian thực.
 */
export function buildRealtimeWsUrl(params = {}, locationObj = typeof window !== 'undefined' ? window.location : null) {
  if (!locationObj?.host) return '';
  const protocol = locationObj.protocol === 'https:' ? 'wss:' : 'ws:';
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });
  const suffix = query.toString() ? `?${query.toString()}` : '';
  return `${protocol}//${locationObj.host}/ws${suffix}`;
}

/**
 * Kết nối tới điểm cuối /ws của backend với thông điệp JSON, nhịp giữ kết nối và tự động kết nối lại.
 */
export function createRealtimeSocket({
  params = {},
  onOpen,
  onMessage,
  onClose,
  onError,
  pingIntervalMs = 14000,
  WebSocketImpl = typeof window !== 'undefined' ? window.WebSocket : null
} = {}) {
  let socket = null;
  let closedByCaller = false;
  let reconnectTimer = null;
  let pingTimer = null;
  let reconnectAttempts = 0;

  const clearTimers = () => {
    if (reconnectTimer) {
      globalThis.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (pingTimer) {
      globalThis.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const sendJson = (payload) => {
    if (!socket || socket.readyState !== 1) return false;
    try {
      socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  };

  const scheduleReconnect = () => {
    if (closedByCaller || reconnectTimer) return;
    const delay = Math.min(10000, 500 * (2 ** Math.min(reconnectAttempts, 5)));
    reconnectAttempts += 1;
    reconnectTimer = globalThis.setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  };

  const connect = () => {
    if (closedByCaller || typeof WebSocketImpl !== 'function') return;
    const url = buildRealtimeWsUrl(params);
    if (!url) return;
    try {
      socket = new WebSocketImpl(url);
    } catch (error) {
      onError?.(error);
      scheduleReconnect();
      return;
    }

    socket.onopen = (event) => {
      reconnectAttempts = 0;
      if (pingTimer) globalThis.clearInterval(pingTimer);
      if (pingIntervalMs > 0) {
        pingTimer = globalThis.setInterval(() => {
          sendJson({ type: 'ping' });
        }, pingIntervalMs);
      }
      onOpen?.(event);
    };

    socket.onmessage = (event) => {
      let msg = null;
      try {
        msg = typeof event.data === 'string' ? JSON.parse(event.data) : null;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'ping') {
        sendJson({ type: 'pong' });
        return;
      }
      if (msg.type === 'pong') return;
      onMessage?.(msg);
    };

    socket.onerror = (event) => {
      onError?.(event);
    };

    socket.onclose = (event) => {
      if (pingTimer) {
        globalThis.clearInterval(pingTimer);
        pingTimer = null;
      }
      onClose?.(event);
      if (!closedByCaller && ![4001, 4003, 4004].includes(event?.code)) {
        scheduleReconnect();
      }
    };
  };

  connect();

  return {
    sendJson,
    isOpen: () => Boolean(socket && socket.readyState === 1),
    close: () => {
      closedByCaller = true;
      clearTimers();
      if (socket) {
        try {
          socket.close();
        } catch {
          // Bỏ qua lỗi đóng kết nối trong quá trình dọn dẹp.
        }
        socket = null;
      }
    }
  };
}
