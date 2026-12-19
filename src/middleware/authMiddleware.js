import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import Student from '../models/Student.js';
import User from '../models/User.js';
import { isValidPermission } from '../constants/adminPermissions.js';

/**
 * Middleware to protect routes and ensure request comes from an authenticated admin
 */
export const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized to access this route. No token provided.'
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'disha_default_jwt_secret'
    );

    const admin = await Admin.findById(decoded.id).populate('assignedCollege', '_id name');

    if (!admin) {
      return res.status(401).json({
        status: 'fail',
        message: 'The admin belonging to this token no longer exists.'
      });
    }

    if (!admin.isActive) {
      return res.status(403).json({
        status: 'fail',
        message: 'This admin account has been deactivated.'
      });
    }

    req.admin = admin;
    next();
  } catch (error) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized, token invalid or expired.',
      error: error.message
    });
  }
};

/**
 * Middleware to restrict route access strictly to Super Admins.
 * Must run after protect. Uses the live MongoDB req.admin document.
 */
export const requireSuperAdmin = (req, res, next) => {
  if (!req.admin) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized to access this route.'
    });
  }

  if (!req.admin.isActive) {
    return res.status(403).json({
      status: 'fail',
      message: 'This admin account has been deactivated.'
    });
  }

  if (req.admin.role !== 'superadmin') {
    return res.status(403).json({
      status: 'fail',
      message: 'Forbidden. Super Admin privileges are required for this action.'
    });
  }

  next();
};

/**
 * Middleware factory to enforce module-level RBAC for Admin routes.
 * Super Admins always bypass module permission checks.
 * Must run after protect.
 * @param {string} moduleKey - Valid module key from adminPermissions.js
 */
export const requirePermission = (moduleKey) => {
  if (!isValidPermission(moduleKey)) {
    throw new Error(`Invalid admin permission key configured in route: "${moduleKey}"`);
  }

  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({
        status: 'fail',
        message: 'Not authorized to access this route.'
      });
    }

    if (!req.admin.isActive) {
      return res.status(403).json({
        status: 'fail',
        message: 'This admin account has been deactivated.'
      });
    }

    // Super Admin always retains unrestricted access
    if (req.admin.role === 'superadmin') {
      return next();
    }

    // Ordinary Sub-Admins ('admin') must have the moduleKey in their assigned permissions
    if (
      req.admin.role === 'admin' &&
      Array.isArray(req.admin.permissions) &&
      req.admin.permissions.includes(moduleKey)
    ) {
      return next();
    }

    return res.status(403).json({
      status: 'fail',
      message: `Forbidden. You do not have permission to access the "${moduleKey}" module.`
    });
  };
};

/**
 * Middleware to enforce College-Based Access Control (CBAC) scope from MongoDB.
 * Must run after protect (and requirePermission where applicable).
 * - Super Admin: req.collegeScope = null (unrestricted global access)
 * - Sub-Admin ('admin'): req.collegeScope = req.admin.assignedCollege._id (or 403 if unassigned)
 */
export const requireAssignedCollege = (req, res, next) => {
  if (!req.admin) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized to access this route.'
    });
  }

  if (!req.admin.isActive) {
    return res.status(403).json({
      status: 'fail',
      message: 'This admin account has been deactivated.'
    });
  }

  if (req.admin.role === 'superadmin') {
    req.collegeScope = null;
    return next();
  }

  const assigned = req.admin.assignedCollege;
  const collegeId = assigned && typeof assigned === 'object' && assigned._id
    ? assigned._id
    : assigned;

  if (!collegeId) {
    return res.status(403).json({
      status: 'fail',
      message: 'Sub-Admin account is not assigned to any college.'
    });
  }

  req.collegeScope = collegeId;
  next();
};

/**
 * Middleware to verify a route parameter matches the Sub-Admin's assigned college.
 * Must run after protect and requireAssignedCollege.
 * Super Admins bypass this check.
 * @param {string} paramName
 */
export const requireOwnCollegeParam = (paramName = 'id') => (req, res, next) => {
  if (!req.admin) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized to access this route.'
    });
  }

  if (req.admin.role === 'superadmin') {
    return next();
  }

  const targetId = req.params?.[paramName];
  if (!req.collegeScope || !targetId || String(targetId) !== String(req.collegeScope)) {
    return res.status(403).json({
      status: 'fail',
      message: 'Forbidden. You can only access or modify your assigned college.'
    });
  }

  next();
};

/**
 * Middleware to protect routes and ensure request comes from an authenticated student
 */
export const protectStudent = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized to access this route. No token provided.'
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'disha_default_jwt_secret'
    );

    if (decoded.role !== 'student') {
      return res.status(403).json({
        status: 'fail',
        message: 'Forbidden. This endpoint requires student access.'
      });
    }

    const student = await Student.findById(decoded.id);

    if (!student) {
      return res.status(401).json({
        status: 'fail',
        message: 'The student belonging to this token no longer exists.'
      });
    }

    if (!student.isActive) {
      return res.status(403).json({
        status: 'fail',
        message: 'This student account has been deactivated.'
      });
    }

    req.student = student;
    next();
  } catch (error) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized, token invalid or expired.',
      error: error.message
    });
  }
};

/**
 * Middleware to protect routes and ensure request comes from an authenticated user (User model)
 */
export const protectUser = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized to access this route. No token provided.'
    });
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'disha_default_jwt_secret'
    );

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        status: 'fail',
        message: 'The user belonging to this token no longer exists.'
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        status: 'fail',
        message: 'This user account has been deactivated.'
      });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({
      status: 'fail',
      message: 'Not authorized, token invalid or expired.',
      error: error.message
    });
  }
};
