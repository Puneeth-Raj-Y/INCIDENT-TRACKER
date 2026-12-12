// Color-coded status pill: open (red), investigating (amber), resolved (green).
// Colors live in index.css (.status-open … .status-resolved).
export default function StatusBadge({ status }) {
  return <span className={`badge status-${status}`}>{status}</span>;
}
