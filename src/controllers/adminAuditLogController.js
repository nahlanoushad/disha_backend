import mongoose from 'mongoose';
import AuditLog from '../models/AuditLog.js';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/admin/audit-logs
 * List Sub-Admin activity audit logs with filtering, search, pagination, and summary (Super Admin only)
 */
export const getAuditLogs = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const { search, module: moduleFilter, action, collegeId, fromDate, toDate } = req.query;

    const filter = { actorRole: 'admin' };

    if (moduleFilter && String(moduleFilter).trim()) {
      filter.module = String(moduleFilter).trim();
    }

    if (action && String(action).trim()) {
      filter.action = String(action).trim().toUpperCase();
    }

    if (collegeId && String(collegeId).trim()) {
      const normalizedCollegeId = String(collegeId).trim();
      if (!mongoose.Types.ObjectId.isValid(normalizedCollegeId)) {
        return res.status(400).json({
          success: false,
          status: 'fail',
          message: 'Invalid collegeId filter'
        });
      }
      filter.assignedCollege = new mongoose.Types.ObjectId(normalizedCollegeId);
    }

    if (fromDate || toDate) {
      filter.createdAt = {};
      if (fromDate) {
        const start = new Date(fromDate);
        if (Number.isNaN(start.getTime())) {
          return res.status(400).json({
            success: false,
            status: 'fail',
            message: 'Invalid fromDate parameter'
          });
        }
        filter.createdAt.$gte = start;
      }
      if (toDate) {
        const end = new Date(toDate);
        if (Number.isNaN(end.getTime())) {
          return res.status(400).json({
            success: false,
            status: 'fail',
            message: 'Invalid toDate parameter'
          });
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(toDate).trim())) {
          end.setUTCHours(23, 59, 59, 999);
        }
        filter.createdAt.$lte = end;
      }
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(escapeRegex(String(search).trim()), 'i');
      filter.$or = [
        { actorName: regex },
        { actorEmail: regex },
        { assignedCollegeName: regex },
        { resourceLabel: regex },
        { description: regex }
      ];
    }

    const startOfToday = new Date();
    startOfToday.setUTCHours(0, 0, 0, 0);

    const [logs, total, totalActivities, todayActivities, distinctActors] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
      AuditLog.countDocuments({ actorRole: 'admin' }),
      AuditLog.countDocuments({ actorRole: 'admin', createdAt: { $gte: startOfToday } }),
      AuditLog.distinct('actorId', { actorRole: 'admin' })
    ]);

    return res.status(200).json({
      success: true,
      status: 'success',
      data: {
        logs,
        pagination: {
          total,
          page,
          limit,
          pages: Math.ceil(total / limit) || 1
        },
        summary: {
          totalActivities,
          todayActivities,
          uniqueSubAdmins: distinctActors.length
        }
      }
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/audit-logs/:id
 * Get detailed audit log entry by ID (Super Admin only)
 */
export const getAuditLogById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        status: 'fail',
        message: 'Invalid audit log ID'
      });
    }

    const log = await AuditLog.findOne({ _id: id, actorRole: 'admin' }).lean();
    if (!log) {
      return res.status(404).json({
        success: false,
        status: 'fail',
        message: 'Audit log not found'
      });
    }

    return res.status(200).json({
      success: true,
      status: 'success',
      data: {
        log
      }
    });
  } catch (error) {
    return next(error);
  }
};
