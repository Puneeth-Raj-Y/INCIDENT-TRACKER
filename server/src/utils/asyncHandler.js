/**
 * asyncHandler wrapper for Express route handlers.
 * Wraps async functions so we don't have to add try/catch in every controller.
 * On error, passes to Express error middleware (next(err)).
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch((err) => next(err));
  };
}

module.exports = asyncHandler;