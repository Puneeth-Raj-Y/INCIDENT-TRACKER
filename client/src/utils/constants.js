// Shared frontend constants.

// Severity levels, most → least urgent (mirrors the backend Zod enum).
export const SEVERITIES = ['P1', 'P2', 'P3', 'P4'];

// Incident lifecycle statuses (mirrors the backend Zod enum).
export const STATUSES = ['open', 'investigating', 'resolved'];

// Valid next statuses per current status. MIRROR of
// server/src/utils/allowedTransitions.js — keep in sync with the backend.
// The server remains the source of truth (it rejects invalid transitions
// with 400); this copy only decides which controls the UI shows.
export const VALID_NEXT_STATUSES = {
  open: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: ['investigating'], // reopen
};

// Statuses reachable from `status` (empty array for unknown statuses).
export function getValidNextStatuses(status) {
  return VALID_NEXT_STATUSES[status] || [];
}
