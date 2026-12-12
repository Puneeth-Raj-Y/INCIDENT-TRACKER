const mongoose = require('mongoose');

const updateSchema = new mongoose.Schema(
  {
    message: {
      type: String,
      required: [true, 'Update message is required'],
      maxlength: [1000, 'Update message cannot exceed 1000 characters'],
      trim: true,
    },
    statusChange: {
      type: String,
      enum: ['open', 'investigating', 'resolved'],
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const incidentSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
      trim: true,
    },
    description: {
      type: String,
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
      trim: true,
      default: '',
    },
    service: {
      type: String,
      required: [true, 'Service is required'],
      trim: true,
    },
    severity: {
      type: String,
      required: [true, 'Severity is required'],
      enum: {
        values: ['P1', 'P2', 'P3', 'P4'],
        message: 'Severity must be one of: P1, P2, P3, P4',
      },
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ['open', 'investigating', 'resolved'],
        message: 'Status must be one of: open, investigating, resolved',
      },
      default: 'open',
    },
    resolutionNote: {
      type: String,
      trim: true,
      default: '',
    },
    resolvedAt: {
      type: Date,
    },
    updates: {
      type: [updateSchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Indexes for common queries
incidentSchema.index({ status: 1, createdAt: -1 });
incidentSchema.index({ service: 1 });
incidentSchema.index({ severity: 1 });

module.exports = mongoose.model('Incident', incidentSchema);