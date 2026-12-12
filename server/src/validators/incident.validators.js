const { z } = require('zod');

const severityEnum = z.enum(['P1', 'P2', 'P3', 'P4'], {
  errorMap: () => ({ message: 'Severity must be one of: P1, P2, P3, P4' }),
});

const statusEnum = z.enum(['open', 'investigating', 'resolved'], {
  errorMap: () => ({ message: 'Status must be one of: open, investigating, resolved' }),
});

// --- Create incident (POST /incidents) ---
const createIncidentSchema = z.object({
  title: z
    .string({ required_error: 'Title is required', invalid_type_error: 'Title must be a string' })
    .min(5, 'Title must be at least 5 characters')
    .max(120, 'Title cannot exceed 120 characters'),
  description: z.string().max(2000, 'Description cannot exceed 2000 characters').optional(),
  service: z
    .string({ required_error: 'Service is required', invalid_type_error: 'Service must be a string' })
    .min(1, 'Service is required'),
  severity: severityEnum,
  status: statusEnum.optional(),
  resolutionNote: z.string().optional(),
}).superRefine((data, ctx) => {
  // Business rule: resolutionNote is REQUIRED whenever status is "resolved".
  if (data.status === 'resolved' && (!data.resolutionNote || data.resolutionNote.trim() === '')) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['resolutionNote'],
      message: 'resolutionNote is required when status is "resolved"',
    });
  }
});

// --- Edit incident (PATCH /incidents/:id) — title, description, service, severity ---
// Partial: every field optional, but at least one must be present.
const editIncidentSchema = z
  .object({
    title: z.string().min(5, 'Title must be at least 5 characters').max(120, 'Title cannot exceed 120 characters').optional(),
    description: z.string().max(2000, 'Description cannot exceed 2000 characters').optional(),
    service: z.string().min(1, 'Service cannot be empty').optional(),
    severity: severityEnum.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update',
  });

// --- Change status (PATCH /incidents/:id/status) ---
const changeStatusSchema = z
  .object({
    status: statusEnum,
    resolutionNote: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'resolved' && (!data.resolutionNote || data.resolutionNote.trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['resolutionNote'],
        message: 'resolutionNote is required when resolving an incident',
      });
    }
  });

// --- Add update (POST /incidents/:id/updates) ---
const addUpdateSchema = z.object({
  message: z.string({ required_error: 'Message is required' }).min(1, 'Message cannot be empty').max(1000, 'Message cannot exceed 1000 characters'),
  statusChange: statusEnum.optional(),
});

module.exports = {
  createIncidentSchema,
  editIncidentSchema,
  changeStatusSchema,
  addUpdateSchema,
};