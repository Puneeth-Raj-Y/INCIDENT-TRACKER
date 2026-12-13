import axios from 'axios';
import { getToken } from '../auth/tokenStore.js';

// Single Axios instance for the whole app.
// Base URL comes from VITE_API_URL (see client/.env.example); the fallback
// matches the spec default so a fresh checkout works with zero config.
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  timeout: 15000,
});

// Request interceptor: attach the JWT (when logged in) as a Bearer token.
// Until Phase E the incident routes don't require it, but sending it now
// means the moment the server enforces auth, the client already complies.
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
// entries: [{ field, message }]) and `err.isNetworkError`.
//
// - No `error.response` means the request never got an HTTP answer — the
//   backend is down/unreachable. Flag it so the UI can show a clear
//   "is the server running?" message instead of a generic failure.
// - Otherwise the server responded with our { success:false, message,
//   errors? } envelope; surface its message and errors verbatim.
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
