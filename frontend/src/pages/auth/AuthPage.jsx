import { useEffect, useRef, useState } from 'react';
import { useButtonSound } from '../../useButtonSound.js';
import { maskAddressBarToRoot, navigateMasked } from '../../utils/doubleTapFullscreen.js';
import StartButton3D from '../start/StartButton3D.jsx';

const authenticatedTabKey = 'yugioh.authenticatedTab';
const needsCharKey = 'yugioh_needs_character_selection';
const loadingDurationMs = 5000;

async function followBackendProgress(signal, onStatus) {
  const response = await fetch('/api/game/load-progress', {
    headers: { Accept: 'text/event-stream' },
    signal
  });
  if (!response.ok) {
    throw new Error(response.status === 401
      ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
      : 'Máy chủ không thể bắt đầu tải game.');
  }
  if (!response.body) throw new Error('Trình duyệt không hỗ trợ theo dõi tiến trình máy chủ.');

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let gameReady = false;

  function handleEvent(eventText) {
    const dataLine = eventText.split('\n').find((line) => line.startsWith('data: '));
    if (!dataLine) return;

    const data = JSON.parse(dataLine.slice(6));
    if (data.error) throw new Error(data.error);
    if (!Number.isInteger(data.progress)) throw new Error('Máy chủ trả về tiến trình không hợp lệ.');

    onStatus(data.status || 'Đang tải dữ liệu từ máy chủ...');
    if (data.progress === 100 && data.user) gameReady = true;
  }

  while (true) {
    const chunk = await reader.read();
    buffer += decoder.decode(chunk.value || new Uint8Array(), { stream: !chunk.done });
    const events = buffer.split('\n\n');
    buffer = events.pop();
    events.forEach(handleEvent);
    if (chunk.done) break;
  }

  if (buffer.trim()) handleEvent(buffer);
  if (!gameReady) throw new Error('Kết nối máy chủ kết thúc trước khi game sẵn sàng.');
}

function PasswordField({ name, label, autoComplete, minLength, maxLength, inputRef }) {
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`;

  return (
    <label className="auth-field">
      <span>{label}</span>
      <span className="auth-field__password">
        <input
          ref={inputRef}
          name={name}
          type={visible ? 'text' : 'password'}
          minLength={minLength}
          maxLength={maxLength}
          autoComplete={autoComplete}
          required
        />
        <button
          className="auth-eye"
          type="button"
          aria-label={toggleLabel}
          aria-pressed={visible}
          data-password-toggle
          onClick={() => setVisible((current) => !current)}
        >
          ◉
        </button>
      </span>
    </label>
  );
}

function AuthPage() {
  const [view, setView] = useState('login');
  const [message, setMessage] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [username, setUsername] = useState('');

  // Unified Start state on the same page
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [displayName, setDisplayName] = useState('Duelist');
  const [serverStatus, setServerStatus] = useState('checking');
  const [isLoading, setIsLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadingStatus, setLoadingStatus] = useState('Đang chờ máy chủ...');
  const [errorMessage, setErrorMessage] = useState('');

  const loginPasswordRef = useRef(null);
  const musicRef = useRef(null);
  const activeRequestRef = useRef(null);
  const playButtonSound = useButtonSound();

  function applySessionUser(user) {
    if (!user) return false;
    setDisplayName(user.player_name || user.username || 'Duelist');
    try {
      window.sessionStorage.setItem(authenticatedTabKey, 'true');
      window.sessionStorage.setItem(needsCharKey, user.needs_character_selection ? 'true' : 'false');
    } catch {}
    setServerStatus('online');
    setIsAuthenticated(true);
    setErrorMessage('');
    return true;
  }

  useEffect(() => {
    document.body.className = isAuthenticated ? 'start-page' : 'auth-page';
    document.title = 'Yugioh! DuelMonster';
  }, [isAuthenticated]);

  useEffect(() => {
    maskAddressBarToRoot('');
    const controller = new AbortController();

    fetch('/api/session', { cache: 'no-store', signal: controller.signal })
      .then((res) => (res.ok ? res.json() : { user: null }))
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result?.user) {
          applySessionUser(result.user);
        } else {
          setServerStatus('online');
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setServerStatus('offline');
      });

    return () => {
      controller.abort();
      activeRequestRef.current?.abort();
      musicRef.current?.pause();
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return undefined;
    let disposed = false;
    let activeController = null;

    const checkServerHealth = async () => {
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;
      const timeoutId = window.setTimeout(() => controller.abort(), 3000);
      try {
        const response = await fetch('/api/session', {
          cache: 'no-store',
          signal: controller.signal
        });
        if (!disposed) {
          setServerStatus(response.status < 500 ? 'online' : 'offline');
        }
      } catch {
        if (!disposed) {
          setServerStatus('offline');
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    };

    const intervalId = window.setInterval(checkServerHealth, 5000);
    return () => {
      disposed = true;
      window.clearInterval(intervalId);
      activeController?.abort();
    };
  }, [isAuthenticated]);

  function selectView(nextView) {
    setView(nextView);
    setMessage('');
    setIsSuccess(false);
  }

  async function sendForm(endpoint, payload) {
    setIsSubmitting(true);
    setMessage('Đang xử lý…');
    setIsSuccess(false);

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();

      if (!response.ok) {
        setMessage(result.error || 'Không thể xử lý yêu cầu.');
        return null;
      }
      return result;
    } catch {
      setMessage('Không kết nối được máy chủ. Hãy kiểm tra Flask đang chạy.');
      return null;
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const registeredUsername = String(values.get('username'));
    const result = await sendForm('/api/register', {
      username: registeredUsername,
      email: values.get('email'),
      password: values.get('password'),
      confirmation: values.get('confirmation')
    });
    if (!result) return;

    setUsername(registeredUsername);
    selectView('login');
    setMessage(result.message);
    setIsSuccess(true);
    requestAnimationFrame(() => loginPasswordRef.current?.focus());
  }

  async function handleLogin(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const result = await sendForm('/api/login', {
      username: values.get('username'),
      password: values.get('password')
    });
    if (!result) return;

    // Fetch session info to get player_name & needs_character_selection, then switch in-place to Start view
    try {
      const sessRes = await fetch('/api/session', { cache: 'no-store' });
      const sessData = sessRes.ok ? await sessRes.json() : null;
      if (sessData?.user) {
        setMessage('');
        applySessionUser(sessData.user);
        return;
      }
    } catch {}

    setMessage('');
    applySessionUser({
      username: String(values.get('username')),
      player_name: result.player_name || String(values.get('username')),
      needs_character_selection: Boolean(result.needs_character_selection)
    });
  }

  async function handleLogout() {
    try {
      await fetch('/api/logout', { method: 'POST' });
    } catch {}
    try {
      window.sessionStorage.removeItem(authenticatedTabKey);
      window.sessionStorage.removeItem(needsCharKey);
    } catch {}
    setIsAuthenticated(false);
    setIsLoading(false);
    setProgress(0);
    setErrorMessage('');
    setMessage('');
    setView('login');
  }

  async function startGame() {
    setIsLoading(true);
    setProgress(0);
    setLoadingStatus('Đang chờ máy chủ...');
    setErrorMessage('');

    const controller = new AbortController();
    activeRequestRef.current = controller;
    const music = musicRef.current;
    if (music) {
      music.currentTime = 0;
      music.play().catch((error) => console.error('Start music could not be played:', error));
    }

    const startedAt = performance.now();
    const progressTicker = window.setInterval(() => {
      const elapsed = performance.now() - startedAt;
      setProgress(Math.min(99, Math.floor((elapsed / loadingDurationMs) * 100)));
    }, 50);

    try {
      await Promise.all([
        followBackendProgress(controller.signal, setLoadingStatus).then(() => {
          setLoadingStatus('Máy chủ đã sẵn sàng. Đang vào game...');
        }),
        new Promise((resolve) => window.setTimeout(resolve, loadingDurationMs))
      ]);
      window.clearInterval(progressTicker);
      setProgress(100);
      music?.pause();
      navigateMasked('/index.html', { replace: true });
    } catch (error) {
      window.clearInterval(progressTicker);
      if (controller.signal.aborted) return;
      console.error('Game loading failed:', error);
      music?.pause();
      setIsLoading(false);
      setProgress(0);
      setErrorMessage(error.message || 'Không thể tải game. Hãy thử lại.');
    }
  }

  const isRegister = view === 'register';

  return (
    <main
      className={`start-screen${isLoading ? ' is-loading' : ''}`}
      onClickCapture={playButtonSound}
    >
      <div className="start-screen__backdrop" aria-hidden="true"></div>
      <div className="start-screen__glow" aria-hidden="true"></div>

      {!isAuthenticated ? (
        <div
          className="auth-layout"
          style={{ position: 'relative', zIndex: 2 }}
        >
          <section className="auth-intro" aria-label="Yu-Gi-Oh!">
            <span className="auth-intro__eyebrow">DUEL MONSTERS</span>
            <h1>Yu-Gi-Oh!</h1>
            <p>Đăng nhập để bước vào thế giới đấu bài.</p>
            <div className="auth-intro__sigil" aria-hidden="true">遊☆戯☆王</div>
          </section>

          <section className="auth-panel" aria-labelledby="authTitle">
            <div className="auth-panel__heading">
              <span className="auth-panel__mark" aria-hidden="true">✦</span>
              <h2 id="authTitle">{isRegister ? 'Tạo tài khoản' : 'Chào mừng trở lại'}</h2>
              <p id="authDescription">
                {isRegister
                  ? 'Đăng ký trước, sau đó đăng nhập để vào game.'
                  : 'Đăng nhập bằng tên tài khoản và mật khẩu của bạn.'}
              </p>
            </div>

            <div className="auth-switch" role="tablist" aria-label="Chọn đăng nhập hoặc đăng ký">
              <button
                className={`auth-switch__button${!isRegister ? ' is-active' : ''}`}
                id="loginTab"
                type="button"
                role="tab"
                aria-controls="loginForm"
                aria-selected={!isRegister}
                data-auth-view="login"
                onClick={() => selectView('login')}
              >
                Đăng nhập
              </button>
              <button
                className={`auth-switch__button${isRegister ? ' is-active' : ''}`}
                id="registerTab"
                type="button"
                role="tab"
                aria-controls="registerForm"
                aria-selected={isRegister}
                data-auth-view="register"
                onClick={() => selectView('register')}
              >
                Đăng ký
              </button>
            </div>

            <form
              className="auth-form"
              id="registerForm"
              autoComplete="on"
              onSubmit={handleRegister}
              hidden={!isRegister}
            >
              <label className="auth-field">
                <span>Tên tài khoản</span>
                <input
                  name="username"
                  type="text"
                  minLength={3}
                  maxLength={24}
                  pattern="[A-Za-z0-9_.\-]{3,24}"
                  autoComplete="username"
                  required
                />
                <small>Tên này sẽ được dùng trong game.</small>
              </label>
              <label className="auth-field">
                <span>Email</span>
                <input name="email" type="email" maxLength={254} autoComplete="email" required />
              </label>
              <PasswordField name="password" label="Mật khẩu" autoComplete="new-password" minLength={8} maxLength={128} />
              <PasswordField name="confirmation" label="Xác nhận mật khẩu" autoComplete="new-password" minLength={8} maxLength={128} />
              <button className="auth-submit" type="submit" disabled={isSubmitting}>Đăng ký tài khoản</button>
            </form>

            <form
              className="auth-form"
              id="loginForm"
              autoComplete="on"
              onSubmit={handleLogin}
              hidden={isRegister}
            >
              <label className="auth-field">
                <span>Tên tài khoản</span>
                <input
                  name="username"
                  type="text"
                  minLength={3}
                  maxLength={24}
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                />
              </label>
              <PasswordField
                inputRef={loginPasswordRef}
                name="password"
                label="Mật khẩu"
                autoComplete="current-password"
                maxLength={128}
              />
              <button className="auth-submit" type="submit" disabled={isSubmitting}>Đăng nhập</button>
            </form>

            <p className={`auth-message${isSuccess ? ' is-success' : ''}`} id="authMessage" role="status" aria-live="polite">
              {message}
            </p>
            <p className="auth-panel__foot">Cùng nhau chiến thôi.</p>
          </section>
        </div>
      ) : (
        <>
          <header className="start-screen__brand">
            <span>Duel Monsters</span>
            <h1>Yu-Gi-Oh!</h1>
          </header>

          <section
            className="start-screen__welcome"
            id="startWelcome"
            aria-labelledby="startGreeting"
            aria-hidden={isLoading}
            hidden={isLoading}
          >
            <div
              className={`start-screen__server is-${serverStatus}`}
              role="status"
              aria-live="polite"
            >
              <span className="start-screen__status" aria-hidden="true"></span>
              <span>001 Server Production</span>
              <span className="start-screen__server-state">
                {serverStatus === 'online'
                  ? 'Đã kết nối'
                  : serverStatus === 'offline'
                    ? 'Mất kết nối'
                    : 'Đang kiểm tra...'}
              </span>
            </div>
            <div className="start-screen__ready-bar">
              <h2 id="startGreeting">Chào mừng, <span id="startUsername">{displayName}</span></h2>
              <span className="start-screen__ready-sep" aria-hidden="true">·</span>
              <p className="start-screen__ready-sub">Chuẩn bị bước vào đấu trường.</p>
            </div>
            <span className="start-screen__connector" aria-hidden="true"></span>
            <StartButton3D onClick={startGame} disabled={isLoading || serverStatus === 'offline'} />
            <button
              type="button"
              onClick={handleLogout}
              style={{
                marginTop: '14px',
                background: 'rgba(10, 18, 38, 0.55)',
                color: 'rgba(235, 240, 255, 0.8)',
                border: '1px solid rgba(180, 200, 255, 0.25)',
                borderRadius: '999px',
                padding: '6px 18px',
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              Đổi tài khoản
            </button>
          </section>

          <section className="start-loading" id="startLoading" aria-labelledby="loadingTitle" hidden={!isLoading}>
            <p id="loadingTitle">Đang vào game</p>
            <span className="start-loading__status" id="loadingStatus" aria-live="polite">{loadingStatus}</span>
            <div
              className="start-loading__track"
              role="progressbar"
              aria-label="Đang vào game"
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={progress}
            >
              <span className="start-loading__fill" id="loadingFill" style={{ width: `${progress}%` }}></span>
            </div>
            <span className="start-loading__percent" id="loadingPercent">{progress}%</span>
          </section>

          <audio ref={musicRef} id="startMusic" src="/assets/music/bgm/Start.mp3" preload="auto"></audio>
          <p className="start-screen__error" id="startError" role="status" aria-live="polite">{errorMessage}</p>
        </>
      )}
    </main>
  );
}

export default AuthPage;
