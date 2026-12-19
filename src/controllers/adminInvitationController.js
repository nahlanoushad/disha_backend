import crypto from 'crypto';
import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import AdminInvitation, { INVITATION_STATUSES } from '../models/AdminInvitation.js';
import College from '../models/College.js';
import { validateAssignablePermissions } from '../constants/adminPermissions.js';
import {
  checkInvitationEmailConfig,
  sendAdminInvitationEmail
} from '../utils/adminInvitationEmail.js';

const INVITATION_EXPIRY_MS = 24 * 60 * 60 * 1000; // 24 hours
const EMAIL_REGEX = /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/;

const hashToken = (rawToken) =>
  crypto.createHash('sha256').update(String(rawToken)).digest('hex');

const generateRawToken = () => crypto.randomBytes(32).toString('hex');

const normalizePhone = (phone) => {
  if (phone === undefined || phone === null || String(phone).trim() === '') {
    return { valid: true, value: '' };
  }
  const cleaned = String(phone).trim().replace(/[\s\-()]/g, '');
  if (!/^\+?\d{10,15}$/.test(cleaned)) {
    return { valid: false, value: '' };
  }
  return { valid: true, value: cleaned };
};

const maskEmail = (email) => {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) {
    return `${local[0] || '*'}***@${domain}`;
  }
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(local.length - 2, 5))}@${domain}`;
};

const formatAssignedCollege = (college) => {
  if (!college) return null;
  if (typeof college === 'object' && college._id) {
    return {
      id: college._id,
      ...(college.name ? { name: college.name } : {})
    };
  }
  return { id: college };
};

const formatSafeInvitation = (inv) => ({
  id: inv._id,
  name: inv.name,
  email: inv.email,
  phone: inv.phone || '',
  title: inv.title || 'Sub-Admin',
  assignedCollege: formatAssignedCollege(inv.assignedCollege),
  permissions: inv.permissions || [],
  status: inv.status,
  invitedBy: inv.invitedBy || null,
  invitedAt: inv.invitedAt,
  expiresAt: inv.expiresAt,
  acceptedAt: inv.acceptedAt || null,
  revokedAt: inv.revokedAt || null,
  createdAt: inv.createdAt,
  updatedAt: inv.updatedAt
});

/**
 * @desc    Create a new Sub-Admin invitation and send invitation email
 * @route   POST /api/admin/invitations
 * @access  Private (Super Admin only)
 */
export const createInvitation = async (req, res, next) => {
  try {
    if (req.body.role !== undefined) {
      return res.status(400).json({
        status: 'fail',
        message: 'Role cannot be specified in invitation requests. Invited accounts are always Sub-Admins.'
      });
    }

    const { name, email, phone, title, assignedCollege, permissions } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invitee name is required'
      });
    }

    if (!email || typeof email !== 'string' || !EMAIL_REGEX.test(email.toLowerCase().trim())) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide a valid email address'
      });
    }

    if (!assignedCollege || !mongoose.Types.ObjectId.isValid(assignedCollege)) {
      return res.status(400).json({
        status: 'fail',
        message: 'A valid assignedCollege ObjectId is required'
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const phoneResult = normalizePhone(phone);
    if (!phoneResult.valid) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide a valid 10 to 15 digit phone number'
      });
    }

    const permValidation = validateAssignablePermissions(permissions);
    if (!permValidation.valid) {
      const details = [
        ...(permValidation.restricted.length
          ? [`Restricted permissions cannot be assigned: ${permValidation.restricted.join(', ')}`]
          : []),
        ...(permValidation.invalid.length
          ? [`Invalid permissions: ${permValidation.invalid.join(', ')}`]
          : [])
      ];
      return res.status(400).json({
        status: 'fail',
        message: details.join('. ')
      });
    }

    if (permValidation.normalized.length === 0) {
      return res.status(400).json({
        status: 'fail',
        message: 'At least one assignable module permission is required'
      });
    }

    // Ensure email configuration exists before creating a pending invitation
    const emailConfig = checkInvitationEmailConfig();
    if (!emailConfig.configured) {
      return res.status(503).json({
        status: 'fail',
        message: `Email service is not configured. Missing environment variable(s): ${emailConfig.missing.join(', ')}`
      });
    }

    // Verify the target College exists before persisting invitation
    const college = await College.findById(assignedCollege).select('_id name');
    if (!college) {
      return res.status(404).json({
        status: 'fail',
        message: 'Assigned college not found'
      });
    }

    // Prevent inviting an email that already belongs to any Admin (Super Admin or Sub-Admin)
    const existingAdmin = await Admin.findOne({ email: normalizedEmail });
    if (existingAdmin) {
      return res.status(409).json({
        status: 'fail',
        message: 'An administrator account already exists with this email address'
      });
    }

    // Invalidate any prior pending invitations for this email so only one active token exists
    const existingPending = await AdminInvitation.find({
      email: normalizedEmail,
      status: 'pending'
    });
    const now = new Date();
    for (const oldInv of existingPending) {
      oldInv.status = 'revoked';
      oldInv.revokedAt = now;
      oldInv.tokenHash = `revoked_${oldInv._id}_${crypto.randomBytes(16).toString('hex')}`;
      await oldInv.save({ validateBeforeSave: false });
    }

    const rawToken = generateRawToken();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITATION_EXPIRY_MS);
    const safeTitle =
      title && typeof title === 'string' && title.trim() ? title.trim() : 'Sub-Admin';

    const invitation = await AdminInvitation.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: phoneResult.value,
      title: safeTitle,
      assignedCollege: college._id,
      permissions: permValidation.normalized,
      tokenHash,
      invitedBy: req.admin._id,
      invitedAt: now,
      expiresAt,
      status: 'pending'
    });

    await invitation.populate('assignedCollege', '_id name');

    try {
      await sendAdminInvitationEmail({
        name: invitation.name,
        email: invitation.email,
        title: invitation.title,
        collegeName: college.name,
        permissions: invitation.permissions,
        rawToken,
        expiresAt: invitation.expiresAt,
        invitedByName: req.admin.name
      });
    } catch (emailErr) {
      invitation.status = 'email_failed';
      invitation.emailError = emailErr.message || 'Failed to send invitation email';
      await invitation.save({ validateBeforeSave: false });

      return res.status(502).json({
        status: 'error',
        message: 'Invitation record created, but sending the invitation email failed. You can retry via resend.',
        data: {
          invitation: formatSafeInvitation(invitation)
        }
      });
    }

    return res.status(201).json({
      status: 'success',
      message: 'Sub-Admin invitation sent successfully',
      data: {
        invitation: formatSafeInvitation(invitation)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    List Sub-Admin invitations with search, status filter, and pagination
 * @route   GET /api/admin/invitations
 * @access  Private (Super Admin only)
 */
export const listInvitations = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search = '', status = '' } = req.query;

    // Mark any expired pending invitations before querying
    await AdminInvitation.updateMany(
      { status: 'pending', expiresAt: { $lte: new Date() } },
      { $set: { status: 'expired' } }
    );

    const filter = {};
    if (status && status !== 'all') {
      if (!INVITATION_STATUSES.includes(status)) {
        return res.status(400).json({
          status: 'fail',
          message: `Invalid status filter. Allowed values: ${INVITATION_STATUSES.join(', ')}`
        });
      }
      filter.status = status;
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { email: regex }];
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const [total, invitations] = await Promise.all([
      AdminInvitation.countDocuments(filter),
      AdminInvitation.find(filter)
        .populate('invitedBy', 'name email')
        .populate('assignedCollege', '_id name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
    ]);

    return res.status(200).json({
      status: 'success',
      data: {
        invitations: invitations.map(formatSafeInvitation),
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(total / limitNum) || 1
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Resend an invitation with a fresh token and 24h expiry
 * @route   POST /api/admin/invitations/:id/resend
 * @access  Private (Super Admin only)
 */
export const resendInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid invitation ID'
      });
    }

    const emailConfig = checkInvitationEmailConfig();
    if (!emailConfig.configured) {
      return res.status(503).json({
        status: 'fail',
        message: `Email service is not configured. Missing environment variable(s): ${emailConfig.missing.join(', ')}`
      });
    }

    const invitation = await AdminInvitation.findById(id);
    if (!invitation) {
      return res.status(404).json({
        status: 'fail',
        message: 'Invitation not found'
      });
    }

    if (invitation.status === 'accepted' || invitation.status === 'revoked') {
      return res.status(400).json({
        status: 'fail',
        message: `Cannot resend an invitation that has already been ${invitation.status}`
      });
    }

    const existingAdmin = await Admin.findOne({ email: invitation.email });
    if (existingAdmin) {
      return res.status(409).json({
        status: 'fail',
        message: 'An administrator account already exists with this email address'
      });
    }

    if (!invitation.assignedCollege) {
      return res.status(400).json({
        status: 'fail',
        message: 'This legacy invitation has no assigned college. Please create a new college-specific invitation.'
      });
    }

    const college = await College.findById(invitation.assignedCollege).select('_id name');
    if (!college) {
      return res.status(400).json({
        status: 'fail',
        message: 'The assigned college for this invitation no longer exists. Please create a new invitation.'
      });
    }

    const rawToken = generateRawToken();
    const now = new Date();
    invitation.tokenHash = hashToken(rawToken);
    invitation.status = 'pending';
    invitation.invitedAt = now;
    invitation.expiresAt = new Date(Date.now() + INVITATION_EXPIRY_MS);
    invitation.emailError = '';
    await invitation.save();
    await invitation.populate('assignedCollege', '_id name');

    try {
      await sendAdminInvitationEmail({
        name: invitation.name,
        email: invitation.email,
        title: invitation.title,
        collegeName: college.name,
        permissions: invitation.permissions,
        rawToken,
        expiresAt: invitation.expiresAt,
        invitedByName: req.admin.name
      });
    } catch (emailErr) {
      invitation.status = 'email_failed';
      invitation.emailError = emailErr.message || 'Failed to send invitation email';
      await invitation.save({ validateBeforeSave: false });

      return res.status(502).json({
        status: 'error',
        message: 'Failed to resend invitation email',
        data: {
          invitation: formatSafeInvitation(invitation)
        }
      });
    }

    return res.status(200).json({
      status: 'success',
      message: 'Invitation resent successfully with a new token',
      data: {
        invitation: formatSafeInvitation(invitation)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Revoke a pending/expired/failed invitation
 * @route   PATCH /api/admin/invitations/:id/revoke
 * @access  Private (Super Admin only)
 */
export const revokeInvitation = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid invitation ID'
      });
    }

    const invitation = await AdminInvitation.findById(id);
    if (!invitation) {
      return res.status(404).json({
        status: 'fail',
        message: 'Invitation not found'
      });
    }

    if (invitation.status === 'accepted') {
      return res.status(400).json({
        status: 'fail',
        message: 'Cannot revoke an invitation that has already been accepted'
      });
    }

    if (invitation.status === 'revoked') {
      return res.status(400).json({
        status: 'fail',
        message: 'Invitation is already revoked'
      });
    }

    invitation.status = 'revoked';
    invitation.revokedAt = new Date();
    invitation.tokenHash = `revoked_${invitation._id}_${crypto.randomBytes(16).toString('hex')}`;
    await invitation.save({ validateBeforeSave: false });

    return res.status(200).json({
      status: 'success',
      message: 'Invitation revoked successfully',
      data: {
        invitation: formatSafeInvitation(invitation)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Verify an invitation token (public)
 * @route   GET /api/admin/invitations/verify?token=<token>
 * @access  Public
 */
export const verifyInvitation = async (req, res, next) => {
  try {
    const rawToken = req.query.token;
    if (!rawToken || typeof rawToken !== 'string' || !rawToken.trim()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invitation token is required'
      });
    }

    const tokenHash = hashToken(rawToken.trim());
    const invitation = await AdminInvitation.findOne({ tokenHash }).populate(
      'assignedCollege',
      '_id name'
    );

    if (!invitation) {
      return res.status(404).json({
        status: 'fail',
        message: 'Invalid or unknown invitation token'
      });
    }

    if (!invitation.assignedCollege) {
      return res.status(400).json({
        status: 'fail',
        message: 'This invitation references a missing or deleted college. Please request a new college-specific invitation.'
      });
    }

    if (invitation.status === 'revoked') {
      return res.status(400).json({
        status: 'fail',
        message: 'This invitation has been revoked'
      });
    }

    if (invitation.status === 'accepted') {
      return res.status(400).json({
        status: 'fail',
        message: 'This invitation has already been accepted'
      });
    }

    if (invitation.status === 'expired' || invitation.expiresAt <= new Date()) {
      if (invitation.status === 'pending') {
        invitation.status = 'expired';
        await invitation.save({ validateBeforeSave: false });
      }
      return res.status(400).json({
        status: 'fail',
        message: 'This invitation has expired'
      });
    }

    if (invitation.status !== 'pending') {
      return res.status(400).json({
        status: 'fail',
        message: 'This invitation is no longer valid'
      });
    }

    return res.status(200).json({
      status: 'success',
      data: {
        invitation: {
          name: invitation.name,
          email: maskEmail(invitation.email),
          title: invitation.title,
          assignedCollege: formatAssignedCollege(invitation.assignedCollege),
          permissions: invitation.permissions,
          expiresAt: invitation.expiresAt
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Accept an invitation and create the Sub-Admin account atomically
 * @route   POST /api/admin/invitations/accept
 * @access  Public
 */
export const acceptInvitation = async (req, res, next) => {
  try {
    const { token, password } = req.body;

    if (!token || typeof token !== 'string' || !token.trim()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invitation token is required'
      });
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({
        status: 'fail',
        message: 'Password must be at least 6 characters long'
      });
    }

    const tokenHash = hashToken(token.trim());
    const now = new Date();

    // Atomically claim the pending, unexpired invitation to prevent race-condition reuse
    const claimedInvitation = await AdminInvitation.findOneAndUpdate(
      {
        tokenHash,
        status: 'pending',
        expiresAt: { $gt: now }
      },
      {
        $set: {
          status: 'accepted',
          acceptedAt: now
        }
      },
      { new: true }
    );

    if (!claimedInvitation) {
      const existing = await AdminInvitation.findOne({ tokenHash });
      if (!existing) {
        return res.status(404).json({
          status: 'fail',
          message: 'Invalid or unknown invitation token'
        });
      }
      if (existing.status === 'revoked') {
        return res.status(400).json({
          status: 'fail',
          message: 'This invitation has been revoked'
        });
      }
      if (existing.status === 'accepted') {
        return res.status(400).json({
          status: 'fail',
          message: 'This invitation has already been accepted'
        });
      }
      if (existing.status === 'expired' || existing.expiresAt <= now) {
        if (existing.status === 'pending') {
          existing.status = 'expired';
          await existing.save({ validateBeforeSave: false });
        }
        return res.status(400).json({
          status: 'fail',
          message: 'This invitation has expired'
        });
      }
      return res.status(400).json({
        status: 'fail',
        message: 'This invitation is no longer valid'
      });
    }

    // Create the Sub-Admin strictly from stored invitation fields (never from req.body)
    let createdAdmin;
    let assignedCollegeDoc = null;
    try {
      if (!claimedInvitation.assignedCollege) {
        await AdminInvitation.updateOne(
          { _id: claimedInvitation._id },
          { $set: { status: 'revoked', revokedAt: new Date(), acceptedAt: null } }
        );
        return res.status(400).json({
          status: 'fail',
          message: 'This invitation has no assigned college. Please request a new college-specific invitation.'
        });
      }

      assignedCollegeDoc = await College.findById(claimedInvitation.assignedCollege).select('_id name');
      if (!assignedCollegeDoc) {
        await AdminInvitation.updateOne(
          { _id: claimedInvitation._id },
          { $set: { status: 'revoked', revokedAt: new Date(), acceptedAt: null } }
        );
        return res.status(400).json({
          status: 'fail',
          message: 'The assigned college for this invitation no longer exists.'
        });
      }

      const existingAdmin = await Admin.findOne({ email: claimedInvitation.email });
      if (existingAdmin) {
        await AdminInvitation.updateOne(
          { _id: claimedInvitation._id },
          { $set: { status: 'revoked', revokedAt: new Date(), acceptedAt: null } }
        );
        return res.status(409).json({
          status: 'fail',
          message: 'An administrator account already exists with this email address'
        });
      }

      createdAdmin = await Admin.create({
        name: claimedInvitation.name,
        email: claimedInvitation.email,
        phone: claimedInvitation.phone || '',
        title: claimedInvitation.title || 'Sub-Admin',
        role: 'admin',
        assignedCollege: assignedCollegeDoc._id,
        permissions: claimedInvitation.permissions,
        isActive: true,
        invitedBy: claimedInvitation.invitedBy,
        invitedAt: claimedInvitation.invitedAt,
        password
      });
    } catch (creationErr) {
      // Revert invitation acceptance if Admin creation fails
      await AdminInvitation.updateOne(
        { _id: claimedInvitation._id },
        { $set: { status: 'pending', acceptedAt: null } }
      );
      throw creationErr;
    }

    // Rotate tokenHash after successful acceptance so the token can never match again
    await AdminInvitation.updateOne(
      { _id: claimedInvitation._id },
      {
        $set: {
          tokenHash: `accepted_${claimedInvitation._id}_${crypto.randomBytes(16).toString('hex')}`
        }
      }
    );

    return res.status(201).json({
      status: 'success',
      message: 'Invitation accepted. Sub-Admin account created successfully.',
      data: {
        admin: {
          id: createdAdmin._id,
          name: createdAdmin.name,
          email: createdAdmin.email,
          phone: createdAdmin.phone,
          title: createdAdmin.title,
          role: createdAdmin.role,
          assignedCollege: formatAssignedCollege(assignedCollegeDoc),
          permissions: createdAdmin.permissions,
          isActive: createdAdmin.isActive
        }
      }
    });
  } catch (error) {
    next(error);
  }
};
