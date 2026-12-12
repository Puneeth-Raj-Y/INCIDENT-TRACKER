const { ZodError } = require('zod');
const AppError = require('../utils/AppError');

/**
 * Central error-handling middleware.
 * Must be registered LAST in app.js, after all routes.
 * Handles: AppError (with statusCode), ZodError (400), Mongoose
 * ValidationError / CastError (400), unknown errors (500).
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  let statusCode = 500;
  let message = 'Internal Server Error';
  let errors = null;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof ZodError) {
    // Zod validation error (request-boundary validation failed).
    // err.issues is the source of truth in Zod 3.x; each issue's path is
    // an array (e.g. ['title']), so join it into a dot-string.
    statusCode = 400;
    message = 'Validation failed';
    errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err && err.name === 'ValidationError') {
    // Mongoose validation error (schema-level validation failed on save).
    // err.errors is an object keyed by field path; each value has .message.
    statusCode = 400;
    message = 'Validation failed';
    errors = err.errors
      ? Object.entries(err.errors).map(([field, e]) => ({
          field,
          message: e && e.message ? e.message : 'Invalid value',
        }))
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
