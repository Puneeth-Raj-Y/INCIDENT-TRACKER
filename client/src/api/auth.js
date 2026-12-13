import api from './axios.js';
import { setToken, clearToken } from '../auth/tokenStore.js';

// Auth API functions (Phase B backend). Same envelope + normalized-error
// handling as incidents.js. Note: there is no email provider — in dev mode
// the server returns `devOtp` from request-otp, which the login page shows
// in a clearly-labelled demo hint.

// POST /api/auth/register  { loginId, email }
export async function register(payload) {
  const res = await api.post('/auth/register', payload);
  return res.data.data;
}

// POST /api/auth/request-otp  { loginId }
// Returns { message, devOtp? } — devOtp only in server dev mode.
export async function requestOtp(payload) {
  const res = await api.post('/auth/request-otp', payload);
  return res.data.data;
}

// POST /api/auth/verify-otp  { loginId, otp }
// On success stores the returned JWT and returns
// { token, loginId, isVerified, lastLoginAt }.
export async function verifyOtp(payload) {
  const res = await api.post('/auth/verify-otp', payload);
  const data = res.data.data;
  if (data && data.token) {
    setToken(data.token);
  }
  return data;
}

// GET /api/auth/login-log
// Returns [{ loginId, isVerified, lastLoginAt, createdAt }] — never OTPs/hashes.
export async function getLoginLog() {
  const res = await api.get('/auth/login-log');
  return res.data.data;
}

// Clears the session token everywhere it is stored (memory + sessionStorage).
export function logout() {
  clearToken();
}
