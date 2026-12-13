const schemas = require('../validators/auth.validators');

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

const validateRegister = validate(schemas.registerSchema);
const validateRequestOtp = validate(schemas.requestOtpSchema);
const validateVerifyOtp = validate(schemas.verifyOtpSchema);

module.exports = {
  validate,
  validateRegister,
  validateRequestOtp,
  validateVerifyOtp,
};