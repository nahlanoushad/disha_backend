import mongoose from 'mongoose';
import { ASSIGNABLE_ADMIN_PERMISSIONS } from '../constants/adminPermissions.js';

export const INVITATION_STATUSES = Object.freeze([
  'pending',
  'accepted',
  'revoked',
  'expired',
  'email_failed'
]);

const AdminInvitationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Invitee name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Invitee email is required'],
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please enter a valid email address'
      ]
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    title: {
      type: String,
      trim: true,
      default: 'Sub-Admin'
    },
    assignedCollege: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      required: [true, 'Assigned college is required']
    },
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) &&
          arr.length > 0 &&
          arr.every((p) => ASSIGNABLE_ADMIN_PERMISSIONS.includes(p)),
        message: 'Permissions must contain at least one valid assignable module permission'
      }
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      select: false
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    invitedAt: {
      type: Date,
      default: Date.now
    },
    expiresAt: {
      type: Date,
      required: true
    },
    status: {
      type: String,
      enum: INVITATION_STATUSES,
      default: 'pending'
    },
    acceptedAt: {
      type: Date,
      default: null
    },
    revokedAt: {
      type: Date,
      default: null
    },
    emailError: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

AdminInvitationSchema.index({ email: 1, status: 1 });
AdminInvitationSchema.index({ status: 1, expiresAt: 1 });
AdminInvitationSchema.index({ assignedCollege: 1, status: 1 });

const AdminInvitation = mongoose.model('AdminInvitation', AdminInvitationSchema);

export default AdminInvitation;
