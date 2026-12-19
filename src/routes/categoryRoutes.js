import express from 'express';
import {
  getAllCategories,
  getCategoryById,
  createCategory,
  updateCategory,
  deleteCategory
} from '../controllers/categoryController.js';
import { protect, requirePermission } from '../middleware/authMiddleware.js';

const router = express.Router();

router.route('/')
  .get(getAllCategories)
  .post(protect, requirePermission('categories'), createCategory);

router.route('/:id')
  .get(getCategoryById)
  .put(protect, requirePermission('categories'), updateCategory)
  .patch(protect, requirePermission('categories'), updateCategory)
  .delete(protect, requirePermission('categories'), deleteCategory);

export default router;
