import express from 'express';
import {
  listSubAdmins,
  getSubAdminById,
  updateSubAdmin,
  updateSubAdminPermissions,
  updateSubAdminStatus,
  updateSubAdminCollege
} from '../controllers/adminSubAdminController.js';
import { protect, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// All Sub-Admin management routes require Super Admin privileges
router.use(protect, requireSuperAdmin);

router.get('/', listSubAdmins);
router.get('/:id', getSubAdminById);
router.patch('/:id', updateSubAdmin);
router.patch('/:id/permissions', updateSubAdminPermissions);
router.patch('/:id/status', updateSubAdminStatus);
router.patch('/:id/college', updateSubAdminCollege);

export default router;
