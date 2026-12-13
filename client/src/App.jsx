import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import CreateIncidentPage from './pages/CreateIncidentPage.jsx';
import IncidentDetailPage from './pages/IncidentDetailPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import AccessLogPage from './pages/AccessLogPage.jsx';
import RequireAuth from './auth/RequireAuth.jsx';
import { hasToken, clearToken, markSessionExpired } from './auth/tokenStore.js';
import { logout, getMe } from './api/auth.js';

function NotFoundPage() {
  return (
    <div>
      <h1 className="page-title">Not found</h1>
      <div className="empty-state">
        <p>That page does not exist.</p>
      </div>
    </div>
  );
}

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [loggedIn, setLoggedIn] = useState(() => hasToken());

  // E4: validate a stored token on app load via GET /api/auth/me, before
  // protected pages render their data. Only a 401 ends the session (getMe
  // already cleared the token + flagged the notice); a network/other
  // failure leaves the session untouched so a briefly-down backend
  // doesn't log the user out. The nav re-reads loggedIn when this flips.
  useEffect(() => {
    if (!hasToken()) return undefined;

    let cancelled = false;
    getMe()
      .then(() => {
        if (cancelled) return;
        setLoggedIn(hasToken());
      })
      .catch((err) => {
        if (cancelled) return;
        if (err && err.status === 401) {
          clearToken();
          markSessionExpired();
          setLoggedIn(false);
          navigate('/login', { replace: true });
        }
      });

    return () => {
      cancelled = true;
    };
    // Runs once on mount; route-level 401s are handled by the interceptor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the nav's login state in sync after login/logout redirects.
  useEffect(() => {
    setLoggedIn(hasToken());
  }, [location.pathname]);

  function handleLogout() {
    logout();
    setLoggedIn(false);
    navigate('/login');
  }

  return (
    <div>
      <header className="app-header">
        <div className="app-header-inner">
          <NavLink to="/" className="app-title">
            Incident Tracker
          </NavLink>
          <nav className="app-nav" aria-label="Primary">
            <NavLink
              to="/"
              end
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              Dashboard
            </NavLink>
            <NavLink
              to="/incidents"
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              Incidents
            </NavLink>
            <NavLink
              to="/incidents/new"
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              New incident
            </NavLink>
            <NavLink
              to="/access-log"
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              Access log
            </NavLink>
            {loggedIn ? (
              <button type="button" className="btn btn-logout" onClick={handleLogout}>
                Logout
              </button>
            ) : (
              <NavLink
                to="/login"
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                Log in
              </NavLink>
            )}
          </nav>
        </div>
      </header>

      <main className="app-main">
        <Routes>
          {/* Public pages */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected pages (client guard + server requireAuth since E2) */}
          <Route
            path="/"
            element={
              <RequireAuth>
                <DashboardPage />
              </RequireAuth>
            }
          />
          <Route
            path="/incidents"
            element={
              <RequireAuth>
                <IncidentsPage />
              </RequireAuth>
            }
          />
          <Route
            path="/incidents/new"
            element={
              <RequireAuth>
                <CreateIncidentPage />
              </RequireAuth>
            }
          />
          <Route
            path="/incidents/:id"
            element={
              <RequireAuth>
                <IncidentDetailPage />
              </RequireAuth>
            }
          />
          <Route path="/access-log" element={<AccessLogPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}
