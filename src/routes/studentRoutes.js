import express from 'express';
import * as studentController from '../controllers/studentController.js';
import {
  protect,
  requirePermission,
  requireAssignedCollege,
  requireSuperAdmin
} from '../middleware/authMiddleware.js';

const router = express.Router();

// Super Admin only: assign/update student's affiliated college
router.patch('/:id/college', protect, requireSuperAdmin, studentController.assignStudentCollege);

// Admin protection + 'students' permission + college scope for student management routes
router.use(protect, requirePermission('students'), requireAssignedCollege);

router.route('/')
  .get(studentController.getStudents);

router.route('/:id')
  .get(studentController.getStudent);

router.route('/:id/status')
  .patch(studentController.updateStudentStatus);

export default router;
