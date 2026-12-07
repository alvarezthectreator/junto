import express from 'express';
import { uploadMedia } from '../controllers/uploads.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

router.post('/media', authenticateToken, uploadMedia);

export default router;
