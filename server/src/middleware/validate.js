const schemas = require('../validators/incident.validators');

// Factory: returns an Express middleware that validates req.body with a Zod schema.
// Errors are passed to next(err) for the central error middleware to format.
function validate(schema) {
  return (req, res, next) => {
    try {
      const parsed = schema.parse(req.body);
      req.validatedBody = parsed;
      next();
    } catch (err) {
      next(err);
    }
  };
}

const validateCreate = validate(schemas.createIncidentSchema);
const validateEdit = validate(schemas.editIncidentSchema);
const validateChangeStatus = validate(schemas.changeStatusSchema);
const validateAddUpdate = validate(schemas.addUpdateSchema);

module.exports = {
  validate,
  validateCreate,
  validateEdit,
  validateChangeStatus,
  validateAddUpdate,
};