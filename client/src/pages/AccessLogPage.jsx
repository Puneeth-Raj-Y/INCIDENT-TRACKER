import { useEffect, useState } from 'react';
import { getLoginLog } from '../api/auth.js';
import Loader from '../components/Loader.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

function formatDate(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

// Access log: every registered loginId with verified status and last login
// time, from GET /api/auth/login-log (which never returns OTPs or hashes).
// NOTE: public until Phase E protects the endpoint server-side.
export default function AccessLogPage() {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const data = await getLoginLog();
        if (cancelled) return;
        setAccounts(data);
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

  if (loading) return <Loader label="Loading access log…" />;
  if (error) return <ErrorMessage error={error} />;

  return (
    <div>
      <h1 className="page-title">Access log</h1>

      {accounts.length === 0 ? (
        <div className="empty-state">
          <p>No login accounts registered yet.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Login ID</th>
                <th>Verified</th>
                <th>Last login</th>
                <th>Registered</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.loginId}>
                  <td>{account.loginId}</td>
                  <td>
                    <span
                      className={`badge ${account.isVerified ? 'status-resolved' : 'status-open'}`}
                    >
                      {account.isVerified ? 'verified' : 'not verified'}
                    </span>
                  </td>
                  <td>{formatDate(account.lastLoginAt)}</td>
                  <td>{formatDate(account.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
