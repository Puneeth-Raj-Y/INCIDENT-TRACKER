const mongoose = require('mongoose');
const Incident = require('../models/Incident');
const AppError = require('../utils/AppError');
const { canTransition, getAllowedNext } = require('../utils/allowedTransitions');

function buildValidTransitions(incident) {
  return getAllowedNext(incident.status);
}

// Create incident (POST /api/incidents)
// Expects validated body from Zod on req.validatedBody
// Status defaults to "open" unless explicitly set.
async function createIncident(req, res, next) {
  try {
    const data = req.validatedBody || req.body;
    // Build a payload that does not include undefined keys
    const payload = {
      title: data.title,
      description: data.description || '',
      service: data.service,
      severity: data.severity,
      status: data.status || 'open',
      resolutionNote: data.resolutionNote || '',
    };
    if (payload.status === 'resolved' && payload.resolutionNote.trim() !== '') {
      payload.resolvedAt = new Date();
    }
    const incident = await Incident.create(payload);
    res.status(201).json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
}

// List incidents (GET /api/incidents)
// Supports ?status=&severity=&service=&page=&limit=
// Newest first (createdAt desc). Returns paginated list.
async function listIncidents(req, res, next) {
  try {
    const { status, severity, service, page, limit } = req.query;
    const filter = {};
    if (status) filter.status = status;
    if (severity) filter.severity = severity;
    if (service) filter.service = service;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const [incidents, total] = await Promise.all([
      Incident.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limitNum),
      Incident.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limitNum);

    res.status(200).json({
      success: true,
      data: {
        incidents,
        pagination: { page: pageNum, limit: limitNum, total, totalPages },
      },
    });
  } catch (err) {
    next(err);
  }
}

// Get incident by id (GET /api/incidents/:id)
async function getIncidentById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid incident ID', 404));
    }
    const incident = await Incident.findById(id);
    if (!incident) {
      return next(new AppError('Incident not found', 404));
    }
    res.status(200).json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
}

// Edit incident (PATCH /api/incidents/:id) — title, description, service, severity
async function editIncident(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid incident ID', 404));
    }
    const data = req.validatedBody || req.body;
    const incident = await Incident.findById(id);
    if (!incident) {
      return next(new AppError('Incident not found', 404));
    }
    // Only edit allowed fields (Zod already stripped others)
    ['title', 'description', 'service', 'severity'].forEach((field) => {
      if (data[field] !== undefined) {
        incident[field] = data[field];
      }
    });
    await incident.save();
    res.status(200).json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
}

// Change status (PATCH /api/incidents/:id/status)
// Business rules:
// - Allowed transitions via ALLOWED_TRANSITIONS map
// - Every status change auto-appends an entry to updates
// - resolvedAt set on resolve, cleared on reopen (to investigating)
// - resolutionNote stored when resolving; Zod enforces its presence
async function changeStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid incident ID', 404));
    }
    const data = req.validatedBody || req.body;
    const incident = await Incident.findById(id);
    if (!incident) {
      return next(new AppError('Incident not found', 404));
    }
    const nextStatus = data.status;
    const currentStatus = incident.status;

    if (!canTransition(currentStatus, nextStatus)) {
      const validNext = getAllowedNext(currentStatus);
      return next(
        new AppError(
          `Invalid status transition: ${currentStatus} → ${nextStatus}. Valid next statuses: ${validNext.join(', ') || 'none'}`,
          400
        )
      );
    }

    const isResolving = nextStatus === 'resolved';
    const isReopening = currentStatus === 'resolved' && nextStatus === 'investigating';

    incident.status = nextStatus;
    if (isResolving) {
      incident.resolutionNote = data.resolutionNote || '';
      incident.resolvedAt = new Date();
    }
    if (isReopening) {
      incident.resolvedAt = undefined;
      incident.resolutionNote = '';
    }

    // Every status change auto-appends an entry to updates
    incident.updates.push({
      message: `Status changed from ${currentStatus} to ${nextStatus}`,
      statusChange: nextStatus,
      createdAt: new Date(),
    });

    await incident.save();
    res.status(200).json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
}

// Add update (POST /api/incidents/:id/updates)
// Adds a timeline entry. If statusChange provided, this also changes status
// (and is validated against the transition map and resolutionNote rule).
async function addUpdate(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid incident ID', 404));
    }
    const data = req.validatedBody || req.body;
    const incident = await Incident.findById(id);
    if (!incident) {
      return next(new AppError('Incident not found', 404));
    }

    const newUpdate = {
      message: data.message,
      statusChange: data.statusChange || undefined,
      createdAt: new Date(),
    };

    // If the caller wants a status change via this endpoint, enforce rules
    if (data.statusChange && data.statusChange !== incident.status) {
      if (!canTransition(incident.status, data.statusChange)) {
        const validNext = getAllowedNext(incident.status);
        return next(
          new AppError(
            `Invalid status transition: ${incident.status} → ${data.statusChange}. Valid next statuses: ${validNext.join(', ') || 'none'}`,
            400
          )
        );
      }
      // If resolving via an update, resolutionNote is required (spec: "REQUIRED when status is resolved")
      // The update message itself serves as the note if no separate field is supplied.
      // For strictness, if they resolve via update without a resolutionNote in the body, require it.
      if (data.statusChange === 'resolved') {
        // resolutionNote may be in validated body if client sends it alongside message
        const note = data.resolutionNote;
        if (!note || note.trim() === '') {
          // Allow using the update message as the resolution narrative, but record it.
          // Spec intends resolutionNote on the incident; we set it from message if missing.
          // To keep the rule strict, we require resolutionNote explicitly:
          return next(new AppError('resolutionNote is required when resolving via update', 400));
        }
        incident.resolutionNote = note;
        incident.resolvedAt = new Date();
      }
      if (incident.status === 'resolved' && data.statusChange === 'investigating') {
        incident.resolvedAt = undefined;
        incident.resolutionNote = '';
      }
      incident.status = data.statusChange;
    }

    incident.updates.push(newUpdate);
    await incident.save();
    res.status(200).json({ success: true, data: incident });
  } catch (err) {
    next(err);
  }
}

// Delete incident (DELETE /api/incidents/:id)
async function deleteIncident(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid incident ID', 404));
    }
    const incident = await Incident.findByIdAndDelete(id);
    if (!incident) {
      return next(new AppError('Incident not found', 404));
    }
    res.status(200).json({ success: true, data: { id, deleted: true } });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createIncident,
  listIncidents,
  getIncidentById,
  editIncident,
  changeStatus,
  addUpdate,
  deleteIncident,
  buildValidTransitions,
};