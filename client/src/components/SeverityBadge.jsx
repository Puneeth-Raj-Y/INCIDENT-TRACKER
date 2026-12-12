// Color-coded severity pill: P1 (dark red) → P4 (grey).
// Colors live in index.css (.severity-P1 … .severity-P4).
export default function SeverityBadge({ severity }) {
  return <span className={`badge severity-${severity}`}>{severity}</span>;
}
