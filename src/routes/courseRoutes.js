import express from 'express';
import {
  getAllCourses,
  getCourseById,
  createCourse,
  updateCourse,
  deleteCourse
} from '../controllers/courseController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

router.route('/')
  .get(getAllCourses)
  .post(protect, requirePermission('courses'), createCourse);

router.route('/:id')
  .get(getCourseById)
  .put(protect, requirePermission('courses'), updateCourse)
  .patch(protect, requirePermission('courses'), updateCourse)
  .delete(protect, requirePermission('courses'), deleteCourse);

export default router;
