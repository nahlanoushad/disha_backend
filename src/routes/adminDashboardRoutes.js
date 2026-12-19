import express from 'express';
import mongoose from 'mongoose';
import Student from '../models/Student.js';
import College from '../models/College.js';
import Course from '../models/Course.js';
import EntranceExam from '../models/EntranceExam.js';
import SupportRequest from '../models/SupportRequest.js';
import {
  protect,
  requirePermission,
  requireAssignedCollege,
  requireSuperAdmin
} from '../middleware/authMiddleware.js';
import { createAuditLog } from '../services/auditLogService.js';

const router = express.Router();

router.use(protect);

/**
 * @route   GET /api/admin/dashboard/summary
 * @desc    Get real-time dynamic statistics and recent inquiries for Admin Dashboard
 * @access  Private (Admin only)
 */
router.get('/summary', requirePermission('overview'), requireAssignedCollege, async (req, res) => {
  try {
    const now = new Date();
    const scope = req.collegeScope; // null for Super Admin, ObjectId for Sub-Admin

    // 1. Students counts (scoped to assignedCollege for Sub-Admins)
    const studentBaseFilter = scope ? { affiliatedCollege: scope } : {};
    const [registeredStudents, activeStudents, inactiveStudents] = await Promise.all([
      Student.countDocuments(studentBaseFilter),
      Student.countDocuments({ ...studentBaseFilter, isActive: true }),
      Student.countDocuments({ ...studentBaseFilter, isActive: false })
    ]);

    // 2. Colleges counts (scoped to assignedCollege for Sub-Admins)
    const collegeBaseFilter = scope ? { _id: scope } : {};
    const [verifiedColleges, totalColleges] = await Promise.all([
      College.countDocuments({ ...collegeBaseFilter, verificationStatus: 'Verified' }),
      College.countDocuments(collegeBaseFilter)
    ]);

    // 3. Shared global catalog counts
    const [availableCourses, upcomingExams, totalExams] = await Promise.all([
      Course.countDocuments(),
      EntranceExam.countDocuments({
        status: 'active',
        $or: [
          { registrationEndDate: { $gte: now } },
          { examDate: { $gte: now } }
        ]
      }),
      EntranceExam.countDocuments()
    ]);

    // 4. Inquiries counts & recent inquiries (scoped to assignedCollege for Sub-Admins)
    const inquiryBaseFilter = scope ? { college: scope } : {};
    const [totalInquiries, pendingInquiries, inquiries] = await Promise.all([
      SupportRequest.countDocuments(inquiryBaseFilter),
      SupportRequest.countDocuments({ ...inquiryBaseFilter, status: 'Pending' }),
      SupportRequest.find(inquiryBaseFilter)
        .populate('student', 'name email phone academicProfile')
        .populate('college', '_id name')
        .sort({ createdAt: -1 })
        .limit(10)
        .lean()
    ]);

    const formattedInquiries = inquiries.map((inq) => {
      const studentObj = inq.student || {};
      const stream = studentObj.academicProfile?.stream || studentObj.academicProfile?.qualification || 'General Guidance';
      return {
        id: `INQ-${inq._id.toString().slice(-4).toUpperCase()}`,
        _id: inq._id,
        student: studentObj.name || inq.studentName || 'Student',
        email: studentObj.email || inq.studentEmail || '',
        phone: studentObj.phone || inq.studentPhone || '',
        title: inq.title || 'Guidance Request',
        description: inq.description || '',
        stream: stream,
        college: inq.college ? { id: inq.college._id, name: inq.college.name } : null,
        targetCollege: inq.targetCollege || 'College Exploration',
        targetCourse: inq.targetCourse || 'Degree Counseling',
        status: inq.status || 'Pending',
        createdAt: inq.createdAt,
        updatedAt: inq.updatedAt
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        registeredStudents,
        activeStudents,
        inactiveStudents,
        totalInquiries,
        pendingInquiries,
        verifiedColleges,
        totalColleges,
        availableCourses,
        upcomingExams: upcomingExams || totalExams,
        totalExams,
        assignedCollege: scope && req.admin.assignedCollege
          ? { id: req.admin.assignedCollege._id || scope, name: req.admin.assignedCollege.name }
          : null,
        recentInquiries: formattedInquiries,
        lastUpdated: new Date().toISOString()
      }
    });
  } catch (error) {
    console.error('Error fetching admin dashboard summary:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve admin dashboard summary',
      error: error.message
    });
  }
});

/**
 * @route   GET /api/admin/dashboard/inquiries
 * @desc    Get paginated/filterable inquiries for Student Inquiries tab
 * @access  Private (Admin only)
 */
router.get('/inquiries', requirePermission('studentInquiries'), requireAssignedCollege, async (req, res) => {
  try {
    const { status, search, page = 1, limit = 10 } = req.query;
    const filter = {};

    if (req.collegeScope) {
      filter.college = req.collegeScope;
    }

    if (status && status !== 'all') {
      filter.status = new RegExp(`^${status}$`, 'i');
    }

    if (search && search.trim()) {
      filter.$or = [
        { title: { $regex: search.trim(), $options: 'i' } },
        { description: { $regex: search.trim(), $options: 'i' } },
        { targetCollege: { $regex: search.trim(), $options: 'i' } },
        { targetCourse: { $regex: search.trim(), $options: 'i' } }
      ];
    }

    const total = await SupportRequest.countDocuments(filter);
    const inquiries = await SupportRequest.find(filter)
      .populate('student', 'name email phone academicProfile')
      .populate('college', '_id name')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .lean();

    const formattedInquiries = inquiries.map((inq) => {
      const studentObj = inq.student || {};
      const stream = studentObj.academicProfile?.stream || studentObj.academicProfile?.qualification || 'General Guidance';
      return {
        id: `INQ-${inq._id.toString().slice(-4).toUpperCase()}`,
        _id: inq._id,
        student: studentObj.name || inq.studentName || 'Student',
        email: studentObj.email || inq.studentEmail || '',
        phone: studentObj.phone || inq.studentPhone || '',
        title: inq.title || 'Guidance Request',
        description: inq.description || '',
        stream: stream,
        college: inq.college ? { id: inq.college._id, name: inq.college.name } : null,
        targetCollege: inq.targetCollege || 'College Exploration',
        targetCourse: inq.targetCourse || 'Degree Counseling',
        status: inq.status || 'Pending',
        createdAt: inq.createdAt,
        updatedAt: inq.updatedAt
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        inquiries: formattedInquiries,
        total,
        page: Number(page),
        pages: Math.ceil(total / limit) || 1
      }
    });
  } catch (error) {
    console.error('Error fetching inquiries list:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to retrieve inquiries',
      error: error.message
    });
  }
});

/**
 * @route   PATCH /api/admin/dashboard/inquiries/:id/status
 * @desc    Update status of an inquiry (Pending, In Review, Guided, Resolved)
 * @access  Private (Admin only)
 */
router.patch('/inquiries/:id/status', requirePermission('studentInquiries'), requireAssignedCollege, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid inquiry ID' });
    }

    const { status, notes, adminNotes } = req.body;
    const filter = { _id: req.params.id };
    if (req.collegeScope) {
      filter.college = req.collegeScope;
    }

    const inquiry = await SupportRequest.findOne(filter);
    if (!inquiry) {
      return res.status(404).json({ success: false, message: 'Inquiry not found' });
    }

    const previousStatus = inquiry.status;
    if (status) inquiry.status = status;
    if (notes !== undefined) inquiry.adminNotes = notes;
    if (adminNotes !== undefined) inquiry.adminNotes = adminNotes;
    await inquiry.save();

    await createAuditLog(req, {
      module: 'studentInquiries',
      action: 'STATUS_CHANGE',
      resourceType: 'SupportRequest',
      resourceId: inquiry._id,
      resourceLabel: inquiry.title || 'Student Inquiry',
      description: `Changed student inquiry "${inquiry.title || inquiry._id}" status from ${previousStatus} to ${inquiry.status}`,
      changes: previousStatus !== inquiry.status
        ? [{ field: 'status', oldValue: previousStatus, newValue: inquiry.status }]
        : []
    });

    return res.status(200).json({
      success: true,
      message: 'Inquiry status updated successfully',
      data: { inquiry }
    });
  } catch (error) {
    console.error('Error updating inquiry status:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to update inquiry status',
      error: error.message
    });
  }
});

/**
 * @route   PATCH /api/admin/dashboard/inquiries/:id/college
 * @desc    Explicitly assign or clear an inquiry's College reference (Super Admin only)
 * @access  Private (Super Admin only)
 */
router.patch('/inquiries/:id/college', requireSuperAdmin, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid inquiry ID' });
    }

    const { collegeId } = req.body;
    let collegeValue = null;

    if (collegeId !== null && collegeId !== undefined && collegeId !== '') {
      if (!mongoose.Types.ObjectId.isValid(collegeId)) {
        return res.status(400).json({ success: false, message: 'Invalid College ObjectId' });
      }
      const college = await College.findById(collegeId).select('_id name');
      if (!college) {
        return res.status(404).json({ success: false, message: 'College not found' });
      }
      collegeValue = college._id;
    }

    const inquiry = await SupportRequest.findByIdAndUpdate(
      req.params.id,
      { college: collegeValue },
      { new: true, runValidators: true }
    ).populate('college', '_id name');

    if (!inquiry) {
      return res.status(404).json({ success: false, message: 'Inquiry not found' });
    }

    return res.status(200).json({
      success: true,
      message: 'Inquiry college assignment updated successfully',
      data: { inquiry }
    });
  } catch (error) {
    console.error('Error assigning inquiry college:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to assign inquiry college',
      error: error.message
    });
  }
});

export default router;
