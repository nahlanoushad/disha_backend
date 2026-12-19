import AuditLog, { AUDIT_MODULES, AUDIT_ACTIONS } from '../models/AuditLog.js';
import College from '../models/College.js';

export { AUDIT_MODULES, AUDIT_ACTIONS };

const SENSITIVE_FIELD_REGEX = /(password|pass|token|secret|jwt|otp|auth|cookie|credential)/i;

const isSensitiveField = (fieldName) => SENSITIVE_FIELD_REGEX.test(String(fieldName || ''));

const normalizeForCompare = (val) => {
  if (val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  if (val && typeof val === 'object' && val._bsontype === 'ObjectId') return val.toString();
  return val;
};

export const sanitizeAuditValue = (val) => {
  if (val === undefined) return null;
  if (val === null) return null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val.length > 300 ? `${val.slice(0, 300)}...` : val;
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  if (Array.isArray(val)) return val.slice(0, 20).map(sanitizeAuditValue);
  if (typeof val === 'object') {
    if (val._id && val.name) return String(val.name);
    if (val.toString && val._bsontype === 'ObjectId') return val.toString();
    const safeObj = {};
    for (const [k, v] of Object.entries(val)) {
      if (!isSensitiveField(k)) {
        safeObj[k] = sanitizeAuditValue(v);
      }
    }
    return safeObj;
  }
  return String(val);
};

/**
 * Compute sanitized before/after changes using an explicit allowlist of fields.
 */
export const buildSafeChanges = (beforeDoc, afterDoc, allowedFields = []) => {
  if (!beforeDoc || !afterDoc || !Array.isArray(allowedFields)) {
    return [];
  }

  const changes = [];
  for (const field of allowedFields) {
    if (isSensitiveField(field)) continue;

    const oldRaw = normalizeForCompare(beforeDoc[field]);
    const newRaw = normalizeForCompare(afterDoc[field]);

    const oldStr = JSON.stringify(sanitizeAuditValue(oldRaw));
    const newStr = JSON.stringify(sanitizeAuditValue(newRaw));

    if (oldStr !== newStr) {
      changes.push({
        field,
        oldValue: sanitizeAuditValue(oldRaw),
        newValue: sanitizeAuditValue(newRaw)
      });
    }
  }
  return changes;
};

/**
 * Persist an immutable Sub-Admin audit log entry after a business operation succeeds.
 * - Captures actor exclusively from req.admin (never req.body).
 * - Records only Sub-Admin operations (req.admin.role === 'admin').
 * - Logs persistence errors server-side without breaking already-succeeded operations.
 */
export const createAuditLog = async (req, event) => {
  try {
    if (!req?.admin || req.admin.role !== 'admin') {
      return null;
    }

    const {
      module,
      action,
      resourceType,
      resourceId = '',
      resourceLabel = '',
      description,
      changes = []
    } = event || {};

    if (!AUDIT_MODULES.includes(module) || !AUDIT_ACTIONS.includes(action)) {
      console.error('[AuditLog] Invalid module or action:', { module, action });
      return null;
    }

    let collegeId = null;
    let collegeName = '';
    const assigned = req.admin.assignedCollege;

    if (assigned) {
      if (typeof assigned === 'object' && assigned._id) {
        collegeId = assigned._id;
        collegeName = assigned.name || '';
      } else {
        collegeId = assigned;
      }

      if (collegeId && !collegeName) {
        const collegeDoc = await College.findById(collegeId).select('name').lean();
        collegeName = collegeDoc?.name || '';
      }
    }

    const safeChanges = Array.isArray(changes)
      ? changes
          .filter((c) => c && c.field && !isSensitiveField(c.field))
          .slice(0, 25)
          .map((c) => ({
            field: String(c.field),
            oldValue: sanitizeAuditValue(c.oldValue),
            newValue: sanitizeAuditValue(c.newValue)
          }))
      : [];

    const forwardedFor = req.headers?.['x-forwarded-for'];
    const ipAddress =
      (typeof forwardedFor === 'string' && forwardedFor.split(',')[0].trim()) ||
      req.ip ||
      req.socket?.remoteAddress ||
      '';

    const userAgent =
      (typeof req.get === 'function' ? req.get('user-agent') : req.headers?.['user-agent']) || '';

    const log = await AuditLog.create({
      actorId: req.admin._id,
      actorName: req.admin.name || req.admin.email,
      actorEmail: req.admin.email,
      actorRole: req.admin.role,
      assignedCollege: collegeId,
      assignedCollegeName: collegeName,
      module,
      action,
      resourceType: String(resourceType || 'Resource'),
      resourceId: resourceId ? String(resourceId) : '',
      resourceLabel: resourceLabel ? String(resourceLabel).slice(0, 200) : '',
      description: String(description || `${action} ${resourceType}`),
      changes: safeChanges,
      ipAddress: String(ipAddress).slice(0, 100),
      userAgent: String(userAgent).slice(0, 300)
    });

    return log;
  } catch (err) {
    console.error('[AuditLog] Failed to persist audit log:', err);
    return null;
  }
};
