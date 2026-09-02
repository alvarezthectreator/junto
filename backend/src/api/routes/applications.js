import express from 'express';
import {
  applyToEvent,
  getUserApplications,
  getEventApplications,
  updateApplicationStatus,
  requestCancellation,
  withdrawApplication,
  getEventCapacityInfo
} from '../controllers/applications.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.post('/', applyToEvent);
router.get('/user/:userId', getUserApplications);
router.get('/event/:eventId', getEventApplications);
router.get('/event/:eventId/capacity', getEventCapacityInfo);
router.put('/:applicationId/status', updateApplicationStatus);
router.post('/:applicationId/cancellation-request', authenticateToken, requestCancellation);
router.delete('/:applicationId', withdrawApplication);

export default router;
