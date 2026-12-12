/**
 * Custom error class for operational errors (expected failures).
 * - statusCode: HTTP status code to return
 * - message: human-readable error message
 * - errors: optional array of validation error objects (from Zod/Mongoose)
 * - isOperational: true = expected error (not a bug), false = programming error
 */
class AppError extends Error {
  constructor(message, statusCode, errors = null) {
    super(message);
    this.statusCode = statusCode;
    this.status = `${statusCode}`.startsWith('4') ? 'fail' : 'error';
    this.errors = errors;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;