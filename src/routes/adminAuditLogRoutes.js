import express from 'express';
import { protect, requireSuperAdmin } from '../middleware/authMiddleware.js';
import { getAuditLogs, getAuditLogById } from '../controllers/adminAuditLogController.js';

const router = express.Router();

// All Audit Log routes are read-only and restricted to Super Admin
router.use(protect, requireSuperAdmin);

router.get('/', getAuditLogs);
router.get('/:id', getAuditLogById);

export default router;
