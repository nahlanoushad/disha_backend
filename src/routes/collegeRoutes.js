import express from 'express';

import {
    getColleges,
    getCollegeById,
    createCollege,
    updateCollege,
    deleteCollege
} from '../controllers/CollegeController.js';
import {
  protect,
  requirePermission,
  requireSuperAdmin,
  requireAssignedCollege,
  requireOwnCollegeParam
} from '../middleware/authMiddleware.js';

const router = express.Router();

// Get all colleges (public)
router.get('/', getColleges);

// Get one college by ID (public)
router.get('/:id', getCollegeById);

// Create a new college (Super Admin only)
router.post('/', protect, requireSuperAdmin, createCollege);

// Update a college (Super Admin or Sub-Admin assigned to this college)
router.put(
  '/:id',
  protect,
  requirePermission('colleges'),
  requireAssignedCollege,
  requireOwnCollegeParam('id'),
  updateCollege
);
router.patch(
  '/:id',
  protect,
  requirePermission('colleges'),
  requireAssignedCollege,
  requireOwnCollegeParam('id'),
  updateCollege
);

// Delete a college (Super Admin only)
router.delete('/:id', protect, requireSuperAdmin, deleteCollege);

export default router;
