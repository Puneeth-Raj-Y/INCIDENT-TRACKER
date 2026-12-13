import { Navigate } from 'react-router-dom';
import { hasToken } from './tokenStore.js';

// Client-side route guard: protected pages render only with a token,
// otherwise redirect to /login.
//
// IMPORTANT: this is UX, not security. Until Phase E the server does not
// enforce requireAuth on incident/stats routes, so anyone can still call
// the API directly with curl. Phase E makes the server the authority
// (and validates the stored token via GET /api/auth/me on load).
export default function RequireAuth({ children }) {
  if (!hasToken()) {
    return <Navigate to="/login" replace />;
  }
  return children;
}
