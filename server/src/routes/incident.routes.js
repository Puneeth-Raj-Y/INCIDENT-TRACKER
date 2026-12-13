const express = require('express');
const incidentController = require('../controllers/incident.controller');
const { validateCreate, validateEdit, validateChangeStatus, validateAddUpdate } = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

// E2 (redo): every incident route requires a valid JWT. Applied once at
// router level so future routes added below are protected by default.
router.use(requireAuth);

// Routes (no business logic here — only wiring)
router.get('/', asyncHandler(incidentController.listIncidents));
router.get('/:id', asyncHandler(incidentController.getIncidentById));
router.post('/', validateCreate, asyncHandler(incidentController.createIncident));
router.patch('/:id', validateEdit, asyncHandler(incidentController.editIncident));
router.patch('/:id/status', validateChangeStatus, asyncHandler(incidentController.changeStatus));
router.post('/:id/updates', validateAddUpdate, asyncHandler(incidentController.addUpdate));
router.delete('/:id', asyncHandler(incidentController.deleteIncident));

module.exports = router;
