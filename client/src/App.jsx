import { NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import CreateIncidentPage from './pages/CreateIncidentPage.jsx';
import IncidentDetailPage from './pages/IncidentDetailPage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import AccessLogPage from './pages/AccessLogPage.jsx';
import RequireAuth from './auth/RequireAuth.jsx';
import { hasToken } from './auth/tokenStore.js';
import { logout } from './api/auth.js';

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
  const loggedIn = hasToken();

  function handleLogout() {
    logout();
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

          {/* Protected pages (client guard; server enforcement in Phase E) */}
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
