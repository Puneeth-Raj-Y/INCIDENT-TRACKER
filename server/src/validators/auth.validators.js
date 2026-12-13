const { z } = require('zod');

const loginIdSchema = z
  .string({ required_error: 'Login ID is required', invalid_type_error: 'Login ID must be a string' })
  .trim()
  .toLowerCase()
  .min(3, 'Login ID must be at least 3 characters')
  .max(40, 'Login ID cannot exceed 40 characters')
  .regex(/^[a-z0-9]{3,40}$/, 'Login ID must be 3-40 lowercase alphanumeric characters');

const emailSchema = z
  .string({ required_error: 'Email is required', invalid_type_error: 'Email must be a string' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .email('Invalid email format');

// POST /api/auth/register
const registerSchema = z.object({
  loginId: loginIdSchema,
  email: emailSchema,
});

// POST /api/auth/request-otp
const requestOtpSchema = z.object({
  loginId: loginIdSchema,
});

// POST /api/auth/verify-otp — otp accepts string or number, normalized to
// a 6-digit string in the controller.
const verifyOtpSchema = z.object({
  loginId: loginIdSchema,
  otp: z.union([z.string(), z.number()], {
    required_error: 'OTP is required',
    invalid_type_error: 'OTP must be a string of 6 digits',
  }),
});

module.exports = {
  registerSchema,
  requestOtpSchema,
  verifyOtpSchema,
};
