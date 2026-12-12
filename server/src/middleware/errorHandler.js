const AppError = require('../utils/AppError');

/**
 * Central error-handling middleware.
 * Must be registered LAST in app.js, after all routes.
 * Handles: AppError (with statusCode), Zod ValidationError (400),
 * Mongoose CastError / ValidationError (400), unknown errors (500).
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let statusCode = 500;
  let message = 'Internal Server Error';
  let errors = null;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err && err.name === 'ValidationError') {
    // Zod validation error
    statusCode = 400;
    message = 'Validation failed';
    errors = err.errors
      ? err.errors.map((e) => ({ path: e.path || e.instancePath, message: e.message }))
      : [];
  } else if (err && err.name === 'CastError') {
    // Mongoose cast error (invalid ObjectId)
    statusCode = 400;
    message = 'Invalid ID';
  } else if (err && err.name === 'MongoServerError' && err.code === 11000) {
    statusCode = 400;
    message = 'Duplicate value error';
  } else if (err instanceof SyntaxError && 'body' in err) {
    // Malformed JSON in request body
    statusCode = 400;
    message = 'Invalid JSON body';
  } else if (err) {
    // Unexpected error
    statusCode = 500;
    message = 'Internal Server Error';
  }

  // Do not leak stack traces in production
  if (process.env.NODE_ENV === 'production') {
    return res.status(statusCode).json({ success: false, message });
  }

  return res.status(statusCode).json({ success: false, message, ...(errors ? { errors } : {}) });
}

module.exports = errorHandler;