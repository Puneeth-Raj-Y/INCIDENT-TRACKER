import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listIncidents } from '../api/incidents.js';
import SeverityBadge from '../components/SeverityBadge.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Loader from '../components/Loader.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

const STATUS_OPTIONS = ['', 'open', 'investigating', 'resolved'];
const SEVERITY_OPTIONS = ['', 'P1', 'P2', 'P3', 'P4'];

// Incidents list: filters (?status=&severity=&service=), pagination, and
// loading / empty / error states. Page size stays at the API default (20);
// the pager is driven by the pagination block in the response.
export default function IncidentsPage() {
  const [incidents, setIncidents] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [status, setStatus] = useState('');
  const [severity, setSeverity] = useState('');
  const [service, setService] = useState('');
  const [page, setPage] = useState(1);

  // Changing any filter restarts at page 1 (results changed, old page
  // numbers may no longer exist).
  function handleFilterChange(setter) {
    return (event) => {
      setter(event.target.value);
      setPage(1);
    };
  }

  function clearFilters() {
    setStatus('');
    setSeverity('');
    setService('');
    setPage(1);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await listIncidents({
          status: status || undefined,
          severity: severity || undefined,
          service: service.trim() || undefined,
          page,
        });
        if (cancelled) return;
        setIncidents(data.incidents);
        setPagination(data.pagination);
      } catch (err) {
        if (cancelled) return;
        // Interceptor-normalized error: message / errors / isNetworkError.
        setError(err);
        setIncidents([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [status, severity, service, page]);

  const { total, totalPages } = pagination;
  const hasActiveFilters = Boolean(status || severity || service.trim());

  return (
    <div>
      <h1 className="page-title">Incidents</h1>

      <div className="filters-bar">
        <div className="field">
          <label htmlFor="filter-status">Status</label>
          <select id="filter-status" value={status} onChange={handleFilterChange(setStatus)}>
            {STATUS_OPTIONS.map((option) => (
              <option key={option || 'all'} value={option}>
                {option === '' ? 'All statuses' : option}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-severity">Severity</label>
          <select
            id="filter-severity"
            value={severity}
            onChange={handleFilterChange(setSeverity)}
          >
            {SEVERITY_OPTIONS.map((option) => (
              <option key={option || 'all'} value={option}>
                {option === '' ? 'All severities' : option}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-service">Service</label>
          <input
            id="filter-service"
            type="text"
            placeholder="e.g. payments-api"
            value={service}
            onChange={handleFilterChange(setService)}
          />
        </div>

        {hasActiveFilters && (
          <button type="button" className="btn" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {loading ? (
        <Loader label="Loading incidents…" />
      ) : error ? (
        <ErrorMessage error={error} />
      ) : incidents.length === 0 ? (
        <div className="empty-state">
          <p>
            {hasActiveFilters
              ? 'No incidents match the current filters.'
              : 'No incidents yet. Create the first one to get started.'}
          </p>
          {hasActiveFilters && (
            <button type="button" className="btn" onClick={clearFilters}>
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Service</th>
                  <th>Severity</th>
                  <th>Status</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {incidents.map((incident) => (
                  <tr key={incident._id}>
                    <td>
                      <Link to={`/incidents/${incident._id}`}>{incident.title}</Link>
                    </td>
                    <td>{incident.service}</td>
                    <td>
                      <SeverityBadge severity={incident.severity} />
                    </td>
                    <td>
                      <StatusBadge status={incident.status} />
                    </td>
                    <td>{new Date(incident.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination-bar">
              <button
                type="button"
                className="btn"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
              >
                Previous
              </button>
              <span className="pagination-info">
                Page {page} of {totalPages} ({total} incidents)
              </span>
              <button
                type="button"
                className="btn"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
