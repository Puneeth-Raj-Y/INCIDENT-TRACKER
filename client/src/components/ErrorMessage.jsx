// Error banner for failed API calls. Expects the normalized error shape from
// the Axios interceptor (message, optional errors[{field,message}],
// isNetworkError). When the backend is unreachable it leads with a clear
// "is the server running?" line instead of a cryptic network error.
export default function ErrorMessage({ error }) {
  if (!error) return null;

  const isNetworkError = Boolean(error.isNetworkError);
  const headline = isNetworkError
    ? 'Cannot reach the server — is the backend running?'
    : error.message || 'Something went wrong.';

  return (
    <div className="error-banner" role="alert">
      <strong>{headline}</strong>
      {isNetworkError && (
        <div>
          Start the API server (e.g. <code>npm run dev</code> in the{' '}
          <code>server</code> folder) and check that <code>VITE_API_URL</code>{' '}
          points to it, then try again.
        </div>
      )}
      {Array.isArray(error.errors) && error.errors.length > 0 && (
        <ul>
          {error.errors.map((e, index) => (
            <li key={`${e.field || 'error'}-${index}`}>
              {e.field ? `${e.field}: ` : ''}
              {e.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
