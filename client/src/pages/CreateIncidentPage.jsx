import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createIncident } from '../api/incidents.js';
import ErrorMessage from '../components/ErrorMessage.jsx';
import { SEVERITIES } from '../utils/constants.js';

// Client-side validation mirroring server/src/validators/incident.validators.js
// (createIncidentSchema). Messages match the backend's so the experience is
// consistent; the server still validates authoritatively.
function validateCreateForm(values) {
  const errors = {};

  if (!values.title.trim()) {
    errors.title = 'Title is required';
  } else if (values.title.length < 5) {
    errors.title = 'Title must be at least 5 characters';
  } else if (values.title.length > 120) {
    errors.title = 'Title cannot exceed 120 characters';
  }

  if (values.description.length > 2000) {
    errors.description = 'Description cannot exceed 2000 characters';
  }

  if (!values.service.trim()) {
    errors.service = 'Service is required';
  }

  if (!SEVERITIES.includes(values.severity)) {
    errors.severity = 'Severity must be one of: P1, P2, P3, P4';
  }

  return errors;
}

export default function CreateIncidentPage() {
  const navigate = useNavigate();

  const [values, setValues] = useState({
    title: '',
    description: '',
    service: '',
    severity: 'P2',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    // Client validation first — block submit and show inline errors.
    const errors = validateCreateForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    setServerError(null);
    setSubmitting(true);
    try {
      const created = await createIncident({
        title: values.title.trim(),
        description: values.description,
        service: values.service.trim(),
        severity: values.severity,
      });
      navigate(`/incidents/${created._id}`);
    } catch (err) {
      // Server validation errors (err.errors: [{field, message}]) and
      // backend-down failures both land here via the interceptor.
      setServerError(err);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <h1 className="page-title">New incident</h1>

      {serverError && <ErrorMessage error={serverError} />}

      <form onSubmit={handleSubmit} noValidate>
        <div className="field" style={{ marginBottom: 14 }}>
          <label htmlFor="title">Title *</label>
          <input
            id="title"
            name="title"
            type="text"
            value={values.title}
            onChange={handleChange}
            placeholder="e.g. Checkout failures spiking"
          />
          {fieldErrors.title && <div className="form-error">{fieldErrors.title}</div>}
        </div>

        <div className="field" style={{ marginBottom: 14 }}>
          <label htmlFor="service">Service *</label>
          <input
            id="service"
            name="service"
            type="text"
            value={values.service}
            onChange={handleChange}
            placeholder="e.g. payments-api"
          />
          {fieldErrors.service && <div className="form-error">{fieldErrors.service}</div>}
        </div>

        <div className="field" style={{ marginBottom: 14 }}>
          <label htmlFor="severity">Severity *</label>
          <select id="severity" name="severity" value={values.severity} onChange={handleChange}>
            {SEVERITIES.map((severity) => (
              <option key={severity} value={severity}>
                {severity}
              </option>
            ))}
          </select>
          {fieldErrors.severity && <div className="form-error">{fieldErrors.severity}</div>}
        </div>

        <div className="field" style={{ marginBottom: 14 }}>
          <label htmlFor="description">Description</label>
          <textarea
            id="description"
            name="description"
            value={values.description}
            onChange={handleChange}
            placeholder="What happened? Impact, symptoms, links…"
          />
          <div className="char-count">{values.description.length} / 2000 characters</div>
          {fieldErrors.description && (
            <div className="form-error">{fieldErrors.description}</div>
          )}
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Creating…' : 'Create incident'}
          </button>
        </div>
      </form>
    </div>
  );
}
