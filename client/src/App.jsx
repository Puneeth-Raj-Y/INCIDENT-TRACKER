import { NavLink, Route, Routes } from 'react-router-dom';
import IncidentsPage from './pages/IncidentsPage.jsx';

// Phase 6: the incidents list is real; Dashboard, Create and Detail pages
// arrive in Phase 7. Their routes render placeholders for now so navigation
// never 404s mid-phase.
function PlaceholderPage({ title, note }) {
  return (
    <div>
      <h1 className="page-title">{title}</h1>
      <div className="empty-state">
        <p>{note}</p>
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
          <Route
            path="/"
            element={
              <PlaceholderPage
                title="Dashboard"
                note="Stats cards and open incidents arrive in the next phase."
              />
            }
          />
          <Route path="/incidents" element={<IncidentsPage />} />
          <Route
            path="/incidents/new"
            element={
              <PlaceholderPage
                title="New incident"
                note="The create form arrives in the next phase."
              />
            }
          />
          <Route
            path="/incidents/:id"
            element={
              <PlaceholderPage
                title="Incident detail"
                note="The detail page with status controls and timeline arrives in the next phase."
              />
            }
          />
          <Route
            path="*"
            element={<PlaceholderPage title="Not found" note="That page does not exist." />}
          />
        </Routes>
      </main>
    </div>
  );
}
