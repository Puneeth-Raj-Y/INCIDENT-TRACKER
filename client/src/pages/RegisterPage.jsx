import { useState } from 'react';
import { Link } from 'react-router-dom';
import { register } from '../api/auth.js';
import ErrorMessage from '../components/ErrorMessage.jsx';

// Client validation mirroring the backend (Phase B Zod schemas):
// loginId 3–40 lowercase alphanumeric; email must look like an email.
function validateRegisterForm(values) {
  const errors = {};
  const loginId = values.loginId.trim().toLowerCase();

  if (!loginId) {
    errors.loginId = 'Login ID is required';
  } else if (loginId.length < 3 || loginId.length > 40) {
    errors.loginId = 'Login ID must be 3-40 characters';
  } else if (!/^[a-z0-9]{3,40}$/.test(loginId)) {
    errors.loginId = 'Login ID must be lowercase letters and numbers only';
  }

  const email = values.email.trim();
  if (!email) {
    errors.email = 'Email is required';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Invalid email format';
  }

  return errors;
}

export default function RegisterPage() {
  const [values, setValues] = useState({ loginId: '', email: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [registeredId, setRegisteredId] = useState(null);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();

    const errors = validateRegisterForm(values);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setServerError(null);
    setSubmitting(true);
    try {
      const data = await register({
        loginId: values.loginId.trim().toLowerCase(),
        email: values.email.trim().toLowerCase(),
      });
      setRegisteredId(data.loginId);
    } catch (err) {
      // Server validation errors / duplicate account / backend-down.
      setServerError(err);
    } finally {
      setSubmitting(false);
    }
  }

  if (registeredId) {
    return (
      <div>
        <h1 className="page-title">Account created</h1>
        <div className="empty-state">
          <p>
            <strong>{registeredId}</strong> is registered (not verified yet).
            Log in with an OTP to activate it.
          </p>
          <p>
            <Link to="/login">Go to login</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="page-title">Register</h1>

      {serverError && <ErrorMessage error={serverError} />}

      <form onSubmit={handleSubmit} noValidate>
        <div className="field" style={{ marginBottom: 14, maxWidth: 360 }}>
          <label htmlFor="register-login-id">Login ID *</label>
          <input
            id="register-login-id"
            name="loginId"
            type="text"
            value={values.loginId}
            onChange={handleChange}
            placeholder="3-40 lowercase letters/numbers"
            autoComplete="username"
          />
          {fieldErrors.loginId && <div className="form-error">{fieldErrors.loginId}</div>}
        </div>

        <div className="field" style={{ marginBottom: 14, maxWidth: 360 }}>
          <label htmlFor="register-email">Email *</label>
          <input
            id="register-email"
            name="email"
            type="email"
            value={values.email}
            onChange={handleChange}
            placeholder="you@example.com"
            autoComplete="email"
          />
          {fieldErrors.email && <div className="form-error">{fieldErrors.email}</div>}
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Registering…' : 'Register'}
          </button>
        </div>

        <p style={{ marginTop: 18 }}>
          Already registered? <Link to="/login">Log in</Link>
        </p>
      </form>
    </div>
  );
}
