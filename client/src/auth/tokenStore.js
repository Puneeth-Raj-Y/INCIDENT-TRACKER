// JWT token storage for the SPA.
//
// Storage choice — the XSS trade-off (read this before "improving" it):
//
//   * Memory only (module variable): survives nothing. A page reload loses
//     the session and the user must log in again. Safest against theft
//     (nothing at rest for injected scripts to read after reload), worst UX.
//
//   * localStorage: survives forever, across tabs and restarts — and is
//     readable by ANY script running in the page, forever. One XSS hole =
//     permanent token theft.
//
//   * sessionStorage (CHOSEN): survives reloads within the same tab, dies
//     when the tab closes. Still JS-readable, so an XSS hole exposes the
//     token for the tab's lifetime — but the window is bounded by the tab,
//     unlike localStorage. Middle ground for a browser-only SPA without
//     httpOnly cookies (which would need server cookie support).
//
// We keep the token in a module variable for synchronous reads during
// rendering/interception, mirrored into sessionStorage so a reload within
// the tab restores the session. Phase E4 validates the stored token against
// GET /api/auth/me on app load.

const STORAGE_KEY = 'incident-tracker-token';

let memoryToken = null;

function readStoredToken() {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch (_) {
    return null;
  }
}

// Hydrate the in-memory copy from sessionStorage (e.g. after a reload).
memoryToken = readStoredToken();

export function getToken() {
  return memoryToken;
}

export function hasToken() {
  return Boolean(memoryToken);
}

export function setToken(token) {
  memoryToken = token || null;
  try {
    if (token) {
      sessionStorage.setItem(STORAGE_KEY, token);
    } else {
      sessionStorage.removeItem(STORAGE_KEY);
    }
  } catch (_) {
    // Storage unavailable (private mode etc.) — memory copy still works
    // for the current page session.
  }
}

export function clearToken() {
  memoryToken = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch (_) {
    // ignore
  }
}

// --- Session-expired notice (E4) -------------------------------------------
// When the server rejects a token (401 on a protected call), the Axios
// interceptor clears the token, sets this one-shot flag, and redirects to
// /login. The login page consumes it once to show "Session expired, please
// log in again." Kept in sessionStorage so it survives the redirect.
const SESSION_EXPIRED_KEY = 'incident-tracker-session-expired';

export function markSessionExpired() {
  try {
    sessionStorage.setItem(SESSION_EXPIRED_KEY, '1');
  } catch (_) {
    // ignore — the redirect to /login still happens without the notice
  }
}

export function consumeSessionExpired() {
  try {
    const flag = sessionStorage.getItem(SESSION_EXPIRED_KEY);
    if (flag) {
      sessionStorage.removeItem(SESSION_EXPIRED_KEY);
      return true;
    }
  } catch (_) {
    // ignore
  }
  return false;
}
