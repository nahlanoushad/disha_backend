import express from 'express';
import {
  getAdminQuestions,
  createAdminQuestion,
  getAdminQuestionById,
  updateAdminQuestion,
  deleteAdminQuestion,
  updateQuestionStatus,
  publishQuestionSet,
  previewQuestionSet
} from '../controllers/adminCareerAssessmentController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

// Protect all routes - Admin + 'careerAssessment' permission
router.use(protect, requirePermission('careerAssessment'));

router
  .route('/questions')
  .get(getAdminQuestions)
  .post(createAdminQuestion);

router.post('/publish', publishQuestionSet);
router.get('/preview', previewQuestionSet);

router
  .route('/questions/:id')
  .get(getAdminQuestionById)
  .put(updateAdminQuestion)
  .delete(deleteAdminQuestion);

router.patch('/questions/:id/status', updateQuestionStatus);

export default router;
