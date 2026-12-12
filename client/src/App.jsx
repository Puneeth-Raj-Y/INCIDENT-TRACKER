import { NavLink, Route, Routes } from 'react-router-dom';
import DashboardPage from './pages/DashboardPage.jsx';
import IncidentsPage from './pages/IncidentsPage.jsx';
import CreateIncidentPage from './pages/CreateIncidentPage.jsx';
import IncidentDetailPage from './pages/IncidentDetailPage.jsx';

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
          </nav>
        </div>
      </header>

      <main className="app-main">
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route path="/incidents/new" element={<CreateIncidentPage />} />
          <Route path="/incidents/:id" element={<IncidentDetailPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  );
}
