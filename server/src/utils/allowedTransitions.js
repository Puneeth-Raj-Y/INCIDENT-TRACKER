/**
 * Allowed status transitions (map, not if-chains).
 * Key: current status, Value: array of allowed next statuses.
 */
const ALLOWED_TRANSITIONS = {
  open: ['investigating', 'resolved'],
  investigating: ['resolved'],
  resolved: ['investigating'], // reopen
};

function canTransition(current, next) {
  const allowed = ALLOWED_TRANSITIONS[current] || [];
  return allowed.includes(next);
}

module.exports = {
  ALLOWED_TRANSITIONS,
  canTransition,
  getAllowedNext: (current) => ALLOWED_TRANSITIONS[current] || [],
};