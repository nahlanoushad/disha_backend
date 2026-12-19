import express from 'express';
import {
  createInvitation,
  listInvitations,
  resendInvitation,
  revokeInvitation,
  verifyInvitation,
  acceptInvitation
} from '../controllers/adminInvitationController.js';
import { protect, requireSuperAdmin } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public invitation verification & acceptance routes (token-validated)
router.get('/verify', verifyInvitation);
router.post('/accept', acceptInvitation);

// Super Admin only invitation management routes
router.use(protect, requireSuperAdmin);

router.post('/', createInvitation);
router.get('/', listInvitations);
router.post('/:id/resend', resendInvitation);
router.patch('/:id/revoke', revokeInvitation);

export default router;
