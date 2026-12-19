import express from 'express';
import { getColleges, getCollegeById } from '../controllers/CollegeController.js';
import {
  protect,
  requirePermission,
  requireAssignedCollege,
  requireOwnCollegeParam
} from '../middleware/authMiddleware.js';

const router = express.Router();

// Admin-scoped college read routes
router.use(protect, requirePermission('colleges'), requireAssignedCollege);

router.get('/', (req, res, next) => {
  if (req.collegeScope) {
    req.forcedCollegeId = req.collegeScope;
  }
  return getColleges(req, res, next);
});

router.get('/:id', requireOwnCollegeParam('id'), getCollegeById);

export default router;
