const express = require('express');
const incidentController = require('../controllers/incident.controller');
const { validateCreate, validateEdit, validateChangeStatus, validateAddUpdate } = require('../middleware/validate');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// Routes (no business logic here — only wiring)
router.get('/', asyncHandler(incidentController.listIncidents));
router.get('/:id', asyncHandler(incidentController.getIncidentById));
router.post('/', validateCreate, asyncHandler(incidentController.createIncident));
router.patch('/:id', validateEdit, asyncHandler(incidentController.editIncident));
router.patch('/:id/status', validateChangeStatus, asyncHandler(incidentController.changeStatus));
router.post('/:id/updates', validateAddUpdate, asyncHandler(incidentController.addUpdate));
router.delete('/:id', asyncHandler(incidentController.deleteIncident));

module.exports = router;