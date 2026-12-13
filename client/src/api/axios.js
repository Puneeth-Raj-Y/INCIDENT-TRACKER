import axios from 'axios';
import { getToken, clearToken, markSessionExpired } from '../auth/tokenStore.js';

// Single Axios instance for the whole app.
// Base URL comes from VITE_API_URL (see client/.env.example); the fallback
// matches the spec default so a fresh checkout works with zero config.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 15000,
});

// Request interceptor: attach the JWT (when logged in) as a Bearer token.
// The incident/stats routes have required it since Phase E2; the auth
// endpoints simply ignore it.
api.interceptors.request.use(
  (config) => {
    const token = getToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response error interceptor: normalize every failure into one Error shape
// so pages only ever handle `err.message`, `err.errors` (server validation
// entries: [{ field, message }]), `err.status` and `err.isNetworkError`.
//
// - No `error.response` means the request never got an HTTP answer — the
//   backend is down/unreachable. Flag it so the UI can show a clear
//   "is the server running?" message instead of a generic failure.
// - Otherwise the server responded with our { success:false, message,
//   errors? } envelope; surface its message and errors verbatim.
// - E4: a 401 from a PROTECTED call (expired/tampered token, or the account
//   was deleted/unverified) clears the token, flags the login page's
//   "Session expired" notice, and redirects to /login. Scoped to non-auth
//   URLs: a wrong-OTP 401 from /auth/verify-otp is an expected login
//   failure, NOT a session expiry, so it stays a normal error. 400/404 and
//   network errors never trigger logout/redirect.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (!error.response) {
      const networkError = new Error(
        'Cannot reach the server. Is the backend running? Check that the API is up and VITE_API_URL points to it.'
      );
      networkError.isNetworkError = true;
      networkError.originalError = error;
      return Promise.reject(networkError);
    }

    const requestUrl = (error.config && error.config.url) || '';
    const isAuthCall = requestUrl.includes('/auth/');
    if (error.response.status === 401 && !isAuthCall) {
      clearToken();
      markSessionExpired();
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    const serverMessage =
      (error.response.data && error.response.data.message) || error.message || 'Request failed';
    const normalized = new Error(serverMessage);
    normalized.isNetworkError = false;
    normalized.status = error.response.status;
    normalized.errors =
      error.response.data && Array.isArray(error.response.data.errors)
        ? error.response.data.errors
        : undefined;
    normalized.originalError = error;
    return Promise.reject(normalized);
  }
);

export default api;
