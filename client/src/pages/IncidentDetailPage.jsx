import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  addIncidentUpdate,
  changeIncidentStatus,
  deleteIncident,
  getIncident,
} from '../api/incidents.js';
import SeverityBadge from '../components/SeverityBadge.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import Loader from '../components/Loader.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { getValidNextStatuses } from '../utils/constants.js';

// Human labels for the status buttons (the valid set itself comes from
// getValidNextStatuses — mirror of the backend transition map). The
// investigating label depends on the current status (start vs. reopen), so
// it is resolved in statusActionLabel() below.
function statusActionLabel(currentStatus, nextStatus) {
  if (nextStatus === 'resolved') return 'Resolve incident';
  if (nextStatus === 'investigating') {
    return currentStatus === 'resolved'
      ? 'Reopen (move to investigating)'
      : 'Start investigating';
  }
  return `Move to ${nextStatus}`;
}

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

// Incident detail: info, status controls (only valid next statuses; resolve
// requires a resolution note), timeline of updates, add-update form, delete.
export default function IncidentDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [incident, setIncident] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Status-change form state
  const [pendingStatus, setPendingStatus] = useState(null);
  const [resolutionNote, setResolutionNote] = useState('');
  const [statusError, setStatusError] = useState(null);
  const [statusBusy, setStatusBusy] = useState(false);

  // Add-update form state
  const [updateMessage, setUpdateMessage] = useState('');
  const [updateStatusChange, setUpdateStatusChange] = useState('');
  const [updateError, setUpdateError] = useState(null);
  const [updateFieldError, setUpdateFieldError] = useState('');
  const [updateBusy, setUpdateBusy] = useState(false);

  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getIncident(id);
        if (cancelled) return;
        setIncident(data);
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
  }, [id]);

  async function handleStatusConfirm() {
    if (!pendingStatus) return;

    // Resolve requires a non-empty resolution note (mirrors the backend
    // rule); the confirm button is already disabled without one, this is
    // the belt-and-braces check.
    if (pendingStatus === 'resolved' && !resolutionNote.trim()) {
      setStatusError(new Error('A resolution note is required when resolving.'));
      return;
    }

    setStatusBusy(true);
    setStatusError(null);
    try {
      const payload = { status: pendingStatus };
      if (pendingStatus === 'resolved') {
        payload.resolutionNote = resolutionNote.trim();
      }
      const updated = await changeIncidentStatus(id, payload);
      setIncident(updated);
      setPendingStatus(null);
      setResolutionNote('');
    } catch (err) {
      setStatusError(err);
    } finally {
      setStatusBusy(false);
    }
  }

  async function handleAddUpdate(event) {
    event.preventDefault();

    const message = updateMessage.trim();
    if (!message) {
      setUpdateFieldError('Message cannot be empty');
      return;
    }
    if (message.length > 1000) {
      setUpdateFieldError('Message cannot exceed 1000 characters');
      return;
    }

    setUpdateFieldError('');
    setUpdateBusy(true);
    setUpdateError(null);
    try {
      const payload = { message };
      if (updateStatusChange) {
        payload.statusChange = updateStatusChange;
      }
      const updated = await addIncidentUpdate(id, payload);
      setIncident(updated);
      setUpdateMessage('');
      setUpdateStatusChange('');
    } catch (err) {
      setUpdateError(err);
    } finally {
      setUpdateBusy(false);
    }
  }

  async function handleDelete() {
    if (!window.confirm('Delete this incident permanently? This cannot be undone.')) {
      return;
    }
    setDeleteBusy(true);
    try {
      await deleteIncident(id);
      navigate('/incidents');
    } catch (err) {
      setError(err);
      setDeleteBusy(false);
    }
  }

  if (loading) return <Loader label="Loading incident…" />;
  if (error) return <ErrorMessage error={error} />;
  if (!incident) return null;

  const validNext = getValidNextStatuses(incident.status);

  return (
    <div>
      <h1 className="page-title">{incident.title}</h1>

      <div className="section-card">
        <dl className="detail-meta">
          <div>
            <dt>Service</dt>
            <dd>{incident.service}</dd>
          </div>
          <div>
            <dt>Severity</dt>
            <dd>
              <SeverityBadge severity={incident.severity} />
            </dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={incident.status} />
            </dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>{formatDate(incident.createdAt)}</dd>
          </div>
          <div>
            <dt>Updated</dt>
            <dd>{formatDate(incident.updatedAt)}</dd>
          </div>
          {incident.resolvedAt && (
            <div>
              <dt>Resolved at</dt>
              <dd>{formatDate(incident.resolvedAt)}</dd>
            </div>
          )}
        </dl>

        {incident.description && <p>{incident.description}</p>}
        {incident.resolutionNote && (
          <p>
            <strong>Resolution note:</strong> {incident.resolutionNote}
          </p>
        )}
      </div>

      <div className="section-card">
        <h2>Change status</h2>
        {validNext.length === 0 ? (
          <p>No further status changes are available.</p>
        ) : (
          <>
            <div className="form-actions">
              {validNext.map((nextStatus) => (
                <button
                  key={nextStatus}
                  type="button"
                  className={`btn ${nextStatus === 'resolved' ? 'btn-primary' : ''} ${
                    pendingStatus === nextStatus ? 'btn-primary' : ''
                  }`}
                  onClick={() => {
                    setPendingStatus(nextStatus);
                    setStatusError(null);
                  }}
                >
                  {statusActionLabel(incident.status, nextStatus)}
                </button>
              ))}
            </div>

            {pendingStatus && (
              <div style={{ marginTop: 14 }}>
                {pendingStatus === 'resolved' && (
                  <div className="field" style={{ marginBottom: 12 }}>
                    <label htmlFor="resolution-note">Resolution note *</label>
                    <textarea
                      id="resolution-note"
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                      placeholder="What fixed it? (required to resolve)"
                    />
                  </div>
                )}

                {statusError && <ErrorMessage error={statusError} />}

                <div className="form-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={handleStatusConfirm}
                    disabled={
                      statusBusy ||
                      (pendingStatus === 'resolved' && !resolutionNote.trim())
                    }
                  >
                    {statusBusy
                      ? 'Saving…'
                      : pendingStatus === 'resolved'
                        ? 'Confirm resolve'
                        : 'Confirm'}
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      setPendingStatus(null);
                      setResolutionNote('');
                      setStatusError(null);
                    }}
                    disabled={statusBusy}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="section-card">
        <h2>Timeline</h2>
        {incident.updates.length === 0 ? (
          <p>No updates yet.</p>
        ) : (
          <ul className="timeline">
            {incident.updates.map((update, index) => (
              <li className="timeline-item" key={update._id || index}>
                <div className="timeline-time">{formatDate(update.createdAt)}</div>
                <p className="timeline-message">{update.message}</p>
                {update.statusChange && (
                  <div className="timeline-time">
                    Status changed to <StatusBadge status={update.statusChange} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="section-card">
        <h2>Add an update</h2>
        {updateError && <ErrorMessage error={updateError} />}
        <form onSubmit={handleAddUpdate} noValidate>
          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="update-message">Message *</label>
            <textarea
              id="update-message"
              value={updateMessage}
              onChange={(e) => setUpdateMessage(e.target.value)}
              placeholder="What's the latest on this incident?"
            />
            <div className="char-count">{updateMessage.length} / 1000 characters</div>
            {updateFieldError && <div className="form-error">{updateFieldError}</div>}
          </div>

          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="update-status">Also change status (optional)</label>
            <select
              id="update-status"
              value={updateStatusChange}
              onChange={(e) => setUpdateStatusChange(e.target.value)}
            >
              <option value="">No status change</option>
              {validNext.map((nextStatus) => (
                <option key={nextStatus} value={nextStatus}>
                  {nextStatus}
                </option>
              ))}
            </select>
          </div>

          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={updateBusy}>
              {updateBusy ? 'Posting…' : 'Post update'}
            </button>
          </div>
        </form>
      </div>

      <div className="section-card">
        <h2>Danger zone</h2>
        <button
          type="button"
          className="btn btn-danger"
          onClick={handleDelete}
          disabled={deleteBusy}
        >
          {deleteBusy ? 'Deleting…' : 'Delete incident'}
        </button>
      </div>
    </div>
  );
}
