import mongoose from 'mongoose';

export const AUDIT_MODULES = Object.freeze([
  'colleges',
  'categories',
  'courses',
  'entranceExams',
  'students',
  'studentInquiries',
  'careerAssessment',
  'notifications'
]);

export const AUDIT_ACTIONS = Object.freeze([
  'CREATE',
  'UPDATE',
  'DELETE',
  'STATUS_CHANGE',
  'PUBLISH',
  'ASSIGNMENT_CHANGE'
]);

const AuditChangeSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true },
    oldValue: { type: mongoose.Schema.Types.Mixed, default: null },
    newValue: { type: mongoose.Schema.Types.Mixed, default: null }
  },
  { _id: false }
);

const AuditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      required: true
    },
    actorName: {
      type: String,
      required: true,
      trim: true
    },
    actorEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true
    },
    actorRole: {
      type: String,
      required: true,
      enum: ['admin', 'superadmin']
    },
    assignedCollege: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null
    },
    assignedCollegeName: {
      type: String,
      trim: true,
      default: ''
    },
    module: {
      type: String,
      required: true,
      enum: AUDIT_MODULES
    },
    action: {
      type: String,
      required: true,
      enum: AUDIT_ACTIONS
    },
    resourceType: {
      type: String,
      required: true,
      trim: true
    },
    resourceId: {
      type: String,
      trim: true,
      default: ''
    },
    resourceLabel: {
      type: String,
      trim: true,
      default: ''
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    changes: {
      type: [AuditChangeSchema],
      default: []
    },
    ipAddress: {
      type: String,
      trim: true,
      default: ''
    },
    userAgent: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

AuditLogSchema.index({ actorId: 1, createdAt: -1 });
AuditLogSchema.index({ assignedCollege: 1, createdAt: -1 });
AuditLogSchema.index({ module: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, createdAt: -1 });
AuditLogSchema.index({ actorRole: 1, createdAt: -1 });
AuditLogSchema.index({ createdAt: -1 });

const AuditLog = mongoose.model('AuditLog', AuditLogSchema);

export default AuditLog;
