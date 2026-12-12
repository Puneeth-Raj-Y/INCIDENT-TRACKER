import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getStats, listIncidents } from '../api/incidents.js';
import SeverityBadge from '../components/SeverityBadge.jsx';
import Loader from '../components/Loader.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { SEVERITIES, STATUSES } from '../utils/constants.js';

// Dashboard: stat cards from GET /api/stats plus the currently open
// incidents. Both requests fire in parallel; either failing surfaces the
// interceptor-normalized error (incl. the backend-down message).
export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [openIncidents, setOpenIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [statsData, openData] = await Promise.all([
          getStats(),
          listIncidents({ status: 'open' }),
        ]);
        if (cancelled) return;
        setStats(statsData);
        setOpenIncidents(openData.incidents);
      } catch (err) {
        if (cancelled) return;
        setError(err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) return <Loader label="Loading dashboard…" />;
  if (error) return <ErrorMessage error={error} />;

  const avg = stats ? stats.avgTimeToResolveMinutes : null;

  const statusCards = STATUSES.map((status) => ({
    label: `${status} incidents`,
    value: stats && stats.byStatus ? stats.byStatus[status] ?? 0 : 0,
  }));

  const severityCards = SEVERITIES.map((severity) => ({
    label: `${severity} incidents`,
    value: stats && stats.bySeverity ? stats.bySeverity[severity] ?? 0 : 0,
  }));

  return (
    <div>
      <h1 className="page-title">Dashboard</h1>

      <div className="stats-grid">
        {statusCards.map((card) => (
          <div className="stat-card" key={card.label}>
            <div className="stat-card-label">{card.label}</div>
            <div className="stat-card-value">{card.value}</div>
          </div>
        ))}
        <div className="stat-card">
          <div className="stat-card-label">Avg. time to resolve</div>
          <div className="stat-card-value">{avg === null || avg === undefined ? '—' : `${avg} min`}</div>
        </div>
      </div>

      <div className="stats-grid">
        {severityCards.map((card) => (
          <div className="stat-card" key={card.label}>
            <div className="stat-card-label">{card.label}</div>
            <div className="stat-card-value">{card.value}</div>
          </div>
        ))}
      </div>

      <h2>Open incidents</h2>
      {openIncidents.length === 0 ? (
        <div className="empty-state">
          <p>No open incidents right now.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Service</th>
                <th>Severity</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {openIncidents.map((incident) => (
                <tr key={incident._id}>
                  <td>
                    <Link to={`/incidents/${incident._id}`}>{incident.title}</Link>
                  </td>
                  <td>{incident.service}</td>
                  <td>
                    <SeverityBadge severity={incident.severity} />
                  </td>
                  <td>{new Date(incident.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
