import * as studentService from '../services/studentService.js';
import Student from '../models/Student.js';
import { createAuditLog } from '../services/auditLogService.js';

/**
 * @desc    Get all students
 * @route   GET /api/admin/students
 * @access  Private/Admin
 */
export const getStudents = async (req, res, next) => {
  try {
    const result = await studentService.getAllStudents(req.query, req.collegeScope || null);

    res.status(200).json({
      status: 'success',
      pagination: result.pagination,
      data: {
        students: result.students
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get student by ID
 * @route   GET /api/admin/students/:id
 * @access  Private/Admin
 */
export const getStudent = async (req, res, next) => {
  try {
    const student = await studentService.getStudentById(req.params.id, req.collegeScope || null);

    res.status(200).json({
      status: 'success',
      data: {
        student
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update student status (active/inactive)
 * @route   PATCH /api/admin/students/:id/status
 * @access  Private/Admin
 */
export const updateStudentStatus = async (req, res, next) => {
  try {
    const beforeStudent = req.admin?.role === 'admin'
      ? await Student.findById(req.params.id).select('name isActive affiliatedCollege').lean()
      : null;
    const student = await studentService.updateStudentStatus(
      req.params.id,
      req.body,
      req.collegeScope || null
    );

    const oldStatusLabel = beforeStudent ? (beforeStudent.isActive ? 'active' : 'inactive') : null;
    const newStatusLabel = student ? (student.isActive ? 'active' : 'inactive') : null;
    await createAuditLog(req, {
      module: 'students',
      action: 'STATUS_CHANGE',
      resourceType: 'Student',
      resourceId: student?._id || req.params.id,
      resourceLabel: student?.name || beforeStudent?.name || 'Student',
      description: `Changed student "${student?.name || beforeStudent?.name || req.params.id}" status to ${newStatusLabel}`,
      changes: oldStatusLabel !== newStatusLabel
        ? [{ field: 'isActive', oldValue: beforeStudent?.isActive, newValue: student?.isActive }]
        : []
    });

    res.status(200).json({
      status: 'success',
      data: {
        student
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Assign or clear student's affiliated college (Super Admin only)
 * @route   PATCH /api/admin/students/:id/college
 * @access  Private/SuperAdmin
 */
export const assignStudentCollege = async (req, res, next) => {
  try {
    const student = await studentService.assignStudentCollege(
      req.params.id,
      req.body?.affiliatedCollege
    );

    res.status(200).json({
      status: 'success',
      message: 'Student affiliated college updated successfully',
      data: {
        student
      }
    });
  } catch (error) {
    next(error);
  }
};
