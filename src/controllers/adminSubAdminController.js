import mongoose from 'mongoose';
import Admin from '../models/Admin.js';
import College from '../models/College.js';
import { validateAssignablePermissions } from '../constants/adminPermissions.js';

const formatAssignedCollege = (college) => {
  if (!college) return null;
  if (typeof college === 'object' && college._id) {
    return {
      id: college._id,
      ...(college.name ? { name: college.name } : {}),
      ...(college.district ? { district: college.district } : {}),
      ...(college.state ? { state: college.state } : {})
    };
  }
  return { id: college };
};

const formatSafeSubAdmin = (admin) => ({
  id: admin._id,
  name: admin.name,
  email: admin.email,
  phone: admin.phone || '',
  role: admin.role,
  title: admin.title || 'Sub-Admin',
  assignedCollege: formatAssignedCollege(admin.assignedCollege),
  permissions: admin.permissions || [],
  isActive: admin.isActive,
  lastLogin: admin.lastLogin || null,
  invitedBy: admin.invitedBy || null,
  invitedAt: admin.invitedAt || null,
  createdAt: admin.createdAt,
  updatedAt: admin.updatedAt
});

const validatePhoneIfProvided = (phone) => {
  if (phone === undefined) return { provided: false, valid: true, value: undefined };
  if (phone === null || String(phone).trim() === '') {
    return { provided: true, valid: true, value: '' };
  }
  const cleaned = String(phone).trim().replace(/[\s\-()]/g, '');
  if (!/^\+?\d{10,15}$/.test(cleaned)) {
    return { provided: true, valid: false, value: '' };
  }
  return { provided: true, valid: true, value: cleaned };
};

/**
 * @desc    List Sub-Admin accounts (never returns Super Admin accounts)
 * @route   GET /api/admin/sub-admins
 * @access  Private (Super Admin only)
 */
export const listSubAdmins = async (req, res, next) => {
  try {
    const { page = 1, limit = 10, search = '', status = 'all', collegeId = '' } = req.query;

    const filter = { role: 'admin' };

    if (collegeId && String(collegeId).trim()) {
      if (!mongoose.Types.ObjectId.isValid(collegeId)) {
        return res.status(400).json({
          status: 'fail',
          message: 'Invalid collegeId filter'
        });
      }
      filter.assignedCollege = collegeId;
    }

    if (status === 'active') {
      filter.isActive = true;
    } else if (status === 'inactive') {
      filter.isActive = false;
    } else if (status && status !== 'all') {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid status filter. Allowed values: all, active, inactive'
      });
    }

    if (search && String(search).trim()) {
      const regex = new RegExp(String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { email: regex }, { phone: regex }];
    }

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const skip = (pageNum - 1) * limitNum;

    const [total, subAdmins] = await Promise.all([
      Admin.countDocuments(filter),
      Admin.find(filter)
        .populate('invitedBy', 'name email')
        .populate('assignedCollege', '_id name')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
    ]);

    return res.status(200).json({
      status: 'success',
      data: {
        subAdmins: subAdmins.map(formatSafeSubAdmin),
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
 * @desc    Get a single Sub-Admin by ID
 * @route   GET /api/admin/sub-admins/:id
 * @access  Private (Super Admin only)
 */
export const getSubAdminById = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid Sub-Admin ID'
      });
    }

    const subAdmin = await Admin.findOne({ _id: id, role: 'admin' })
      .populate('invitedBy', 'name email')
      .populate('assignedCollege', '_id name district state');

    if (!subAdmin) {
      return res.status(404).json({
        status: 'fail',
        message: 'Sub-Admin not found'
      });
    }

    return res.status(200).json({
      status: 'success',
      data: {
        subAdmin: formatSafeSubAdmin(subAdmin)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update permitted Sub-Admin profile fields (name, phone, title)
 * @route   PATCH /api/admin/sub-admins/:id
 * @access  Private (Super Admin only)
 */
export const updateSubAdmin = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid Sub-Admin ID'
      });
    }

    if (
      req.body.role !== undefined ||
      req.body.password !== undefined ||
      req.body.assignedCollege !== undefined
    ) {
      return res.status(400).json({
        status: 'fail',
        message: 'Role, password, and assignedCollege cannot be modified through this endpoint'
      });
    }

    const target = await Admin.findById(id);
    if (!target) {
      return res.status(404).json({
        status: 'fail',
        message: 'Sub-Admin not found'
      });
    }

    if (target.role !== 'admin') {
      return res.status(403).json({
        status: 'fail',
        message: 'Super Admin accounts cannot be modified through Sub-Admin management'
      });
    }

    const { name, phone, title } = req.body;

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({
          status: 'fail',
          message: 'Name must be a non-empty string'
        });
      }
      target.name = name.trim();
    }

    const phoneCheck = validatePhoneIfProvided(phone);
    if (!phoneCheck.valid) {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide a valid 10 to 15 digit phone number'
      });
    }
    if (phoneCheck.provided) {
      target.phone = phoneCheck.value;
    }

    if (title !== undefined) {
      if (typeof title !== 'string') {
        return res.status(400).json({
          status: 'fail',
          message: 'Title must be a string'
        });
      }
      target.title = title.trim() || 'Sub-Admin';
    }

    await target.save();
    await target.populate('assignedCollege', '_id name');

    return res.status(200).json({
      status: 'success',
      message: 'Sub-Admin details updated successfully',
      data: {
        subAdmin: formatSafeSubAdmin(target)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Replace a Sub-Admin's assigned module permissions
 * @route   PATCH /api/admin/sub-admins/:id/permissions
 * @access  Private (Super Admin only)
 */
export const updateSubAdminPermissions = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid Sub-Admin ID'
      });
    }

    if (id === req.admin._id.toString()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Cannot modify your own permissions'
      });
    }

    const target = await Admin.findById(id);
    if (!target) {
      return res.status(404).json({
        status: 'fail',
        message: 'Sub-Admin not found'
      });
    }

    if (target.role !== 'admin') {
      return res.status(403).json({
        status: 'fail',
        message: 'Super Admin permissions cannot be modified'
      });
    }

    const permValidation = validateAssignablePermissions(req.body.permissions);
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

    target.permissions = permValidation.normalized;
    await target.save();
    await target.populate('assignedCollege', '_id name');

    return res.status(200).json({
      status: 'success',
      message: 'Sub-Admin permissions updated successfully',
      data: {
        subAdmin: formatSafeSubAdmin(target)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Activate or deactivate a Sub-Admin account
 * @route   PATCH /api/admin/sub-admins/:id/status
 * @access  Private (Super Admin only)
 */
export const updateSubAdminStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid Sub-Admin ID'
      });
    }

    if (id === req.admin._id.toString()) {
      return res.status(400).json({
        status: 'fail',
        message: 'You cannot deactivate or modify your own administrator status'
      });
    }

    const target = await Admin.findById(id);
    if (!target) {
      return res.status(404).json({
        status: 'fail',
        message: 'Sub-Admin not found'
      });
    }

    if (target.role !== 'admin') {
      return res.status(403).json({
        status: 'fail',
        message: 'Super Admin accounts cannot be deactivated'
      });
    }

    const { status, isActive } = req.body;
    let nextActive;

    if (typeof isActive === 'boolean') {
      nextActive = isActive;
    } else if (status === 'active') {
      nextActive = true;
    } else if (status === 'inactive') {
      nextActive = false;
    } else {
      return res.status(400).json({
        status: 'fail',
        message: 'Please provide status ("active" or "inactive") or boolean isActive'
      });
    }

    target.isActive = nextActive;
    await target.save({ validateBeforeSave: false });
    await target.populate('assignedCollege', '_id name');

    return res.status(200).json({
      status: 'success',
      message: `Sub-Admin account ${nextActive ? 'activated' : 'deactivated'} successfully`,
      data: {
        subAdmin: formatSafeSubAdmin(target)
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Reassign a Sub-Admin's assignedCollege (Super Admin only)
 * @route   PATCH /api/admin/sub-admins/:id/college
 * @access  Private (Super Admin only)
 */
export const updateSubAdminCollege = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        status: 'fail',
        message: 'Invalid Sub-Admin ID'
      });
    }

    if (id === req.admin._id.toString()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Super Admin accounts cannot be assigned to a single college'
      });
    }

    const { assignedCollege } = req.body;
    if (!assignedCollege || !mongoose.Types.ObjectId.isValid(assignedCollege)) {
      return res.status(400).json({
        status: 'fail',
        message: 'A valid assignedCollege ObjectId is required'
      });
    }

    const target = await Admin.findById(id);
    if (!target) {
      return res.status(404).json({
        status: 'fail',
        message: 'Sub-Admin not found'
      });
    }

    if (target.role !== 'admin') {
      return res.status(403).json({
        status: 'fail',
        message: 'Super Admin college assignment cannot be modified'
      });
    }

    const college = await College.findById(assignedCollege).select('_id name district state');
    if (!college) {
      return res.status(404).json({
        status: 'fail',
        message: 'Assigned college not found'
      });
    }

    target.assignedCollege = college._id;
    await target.save();
    await target.populate('assignedCollege', '_id name district state');

    return res.status(200).json({
      status: 'success',
      message: 'Sub-Admin assigned college updated successfully',
      data: {
        subAdmin: formatSafeSubAdmin(target)
      }
    });
  } catch (error) {
    next(error);
  }
};
