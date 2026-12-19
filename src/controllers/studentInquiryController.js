import mongoose from 'mongoose';
import SupportRequest from '../models/SupportRequest.js';
import College from '../models/College.js';

/**
 * @desc    Submit a student guidance/support inquiry with optional explicit College ObjectId
 * @route   POST /api/student/inquiries
 * @access  Private (Student)
 */
export const createStudentInquiry = async (req, res, next) => {
  try {
    const { title, description, preferredStream, targetCollege, targetCourse, collegeId } = req.body;

    if (!title || !String(title).trim() || !description || !String(description).trim()) {
      return res.status(400).json({
        status: 'fail',
        message: 'Title and description are required'
      });
    }

    let resolvedCollegeId = null;
    let resolvedTargetCollege = typeof targetCollege === 'string' ? targetCollege.trim() : '';

    if (collegeId !== undefined && collegeId !== null && String(collegeId).trim() !== '') {
      if (!mongoose.Types.ObjectId.isValid(collegeId)) {
        return res.status(400).json({
          status: 'fail',
          message: 'Invalid collegeId'
        });
      }

      const college = await College.findById(collegeId).select('_id name');
      if (!college) {
        return res.status(404).json({
          status: 'fail',
          message: 'Selected college not found'
        });
      }

      resolvedCollegeId = college._id;
      if (!resolvedTargetCollege) {
        resolvedTargetCollege = college.name;
      }
    }

    const inquiry = await SupportRequest.create({
      student: req.student._id,
      studentName: req.student.name || '',
      studentEmail: req.student.email || '',
      studentPhone: req.student.phone || '',
      title: String(title).trim(),
      description: String(description).trim(),
      preferredStream: typeof preferredStream === 'string' ? preferredStream.trim() : '',
      targetCollege: resolvedTargetCollege,
      targetCourse: typeof targetCourse === 'string' ? targetCourse.trim() : '',
      college: resolvedCollegeId
    });

    return res.status(201).json({
      status: 'success',
      message: 'Inquiry submitted successfully',
      data: { inquiry }
    });
  } catch (error) {
    next(error);
  }
};
