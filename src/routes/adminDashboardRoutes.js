import express from 'express';
import Student from '../models/Student.js';
import College from '../models/College.js';
import Course from '../models/Course.js';
import EntranceExam from '../models/EntranceExam.js';
import SupportRequest from '../models/SupportRequest.js';
import { protect } from '../middleware/authMiddleware.js';

const router = express.Router();

router.use(protect);

/**
 * @route   GET /api/admin/dashboard/summary
 * @desc    Get real-time dynamic statistics and recent inquiries for Admin Dashboard
 * @access  Private (Admin only)
 */
router.get('/summary', async (req, res) => {
  try {
    const now = new Date();

    // 1. Registered Students Count
    const registeredStudents = await Student.countDocuments();

    // 2. Verified Colleges Count (Colleges with verificationStatus === 'Verified')
    // Also include totalColleges for full transparency
    const verifiedColleges = await College.countDocuments({ verificationStatus: 'Verified' });
    const totalColleges = await College.countDocuments();

    // 3. Available Courses Count
    const availableCourses = await Course.countDocuments();

    // 4. Upcoming Entrance Exams (Active and registration or exam date in the future, or active status)
    const upcomingExams = await EntranceExam.countDocuments({
      status: 'active',
      $or: [
        { registrationEndDate: { $gte: now } },
        { examDate: { $gte: now } }
      ]
    });
    const totalExams = await EntranceExam.countDocuments();

    // 5. Recent Student Inquiries from SupportRequest collection
    const inquiries = await SupportRequest.find()
      .populate('student', 'name email phone academicProfile')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const formattedInquiries = inquiries.map((inq) => {
      // Map to consistent format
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
        verifiedColleges,
        totalColleges,
        availableCourses,
        upcomingExams: upcomingExams || totalExams,
        totalExams,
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
router.get('/inquiries', async (req, res) => {
  try {
    const { status, search, page = 1, limit = 10 } = req.query;
    const filter = {};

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
router.patch('/inquiries/:id/status', async (req, res) => {
  try {
    const { status, notes } = req.body;
    const inquiry = await SupportRequest.findById(req.params.id);
    if (!inquiry) {
      return res.status(404).json({ success: false, message: 'Inquiry not found' });
    }

    if (status) inquiry.status = status;
    if (notes) inquiry.adminNotes = notes;
    await inquiry.save();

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

export default router;
