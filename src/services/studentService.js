import Student from '../models/Student.js';
import College from '../models/College.js';

/**
 * Get all students with pagination, search and status filter (optionally scoped by college)
 */
export const getAllStudents = async (query, collegeScope = null) => {
  const { search, status, page = 1, limit = 10 } = query;
  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || 10;
  const skip = (pageNum - 1) * limitNum;

  const filter = {};

  if (collegeScope) {
    filter.affiliatedCollege = collegeScope;
  }

  if (status === 'active') {
    filter.isActive = true;
  } else if (status === 'inactive') {
    filter.isActive = false;
  }

  if (search) {
    const searchRegex = new RegExp(search, 'i');
    filter.$or = [
      { name: searchRegex },
      { email: searchRegex },
      { phone: searchRegex }
    ];
  }

  const [students, totalItems] = await Promise.all([
    Student.find(filter)
      .select('-password') // Ensure password hash is excluded
      .populate('affiliatedCollege', '_id name')
      .sort({ name: 1 })
      .skip(skip)
      .limit(limitNum),
    Student.countDocuments(filter)
  ]);

  const totalPages = Math.ceil(totalItems / limitNum);

  return {
    students,
    pagination: {
      page: pageNum,
      limit: limitNum,
      totalItems,
      totalPages: totalPages > 0 ? totalPages : 1
    }
  };
};

/**
 * Get student by ID (optionally scoped by college)
 */
export const getStudentById = async (id, collegeScope = null) => {
  if (!id.match(/^[0-9a-fA-F]{24}$/)) {
    const error = new Error('Invalid student ID format');
    error.statusCode = 400;
    throw error;
  }

  const filter = { _id: id };
  if (collegeScope) {
    filter.affiliatedCollege = collegeScope;
  }

  const student = await Student.findOne(filter)
    .select('-password')
    .populate('affiliatedCollege', '_id name');

  if (!student) {
    const error = new Error('Student not found');
    error.statusCode = 404;
    throw error;
  }

  return student;
};

/**
 * Update student status (active/inactive, optionally scoped by college)
 */
export const updateStudentStatus = async (id, statusData, collegeScope = null) => {
  if (!id.match(/^[0-9a-fA-F]{24}$/)) {
    const error = new Error('Invalid student ID format');
    error.statusCode = 400;
    throw error;
  }

  const { status } = statusData;
  if (status !== 'active' && status !== 'inactive') {
    const error = new Error('Invalid status value. Must be active or inactive');
    error.statusCode = 400;
    throw error;
  }

  const isActive = status === 'active';
  const filter = { _id: id };
  if (collegeScope) {
    filter.affiliatedCollege = collegeScope;
  }

  const student = await Student.findOneAndUpdate(
    filter,
    { isActive },
    { new: true, runValidators: true }
  )
    .select('-password')
    .populate('affiliatedCollege', '_id name');

  if (!student) {
    const error = new Error('Student not found');
    error.statusCode = 404;
    throw error;
  }

  return student;
};

/**
 * Assign or clear a student's affiliated college (Super Admin only)
 */
export const assignStudentCollege = async (id, affiliatedCollege) => {
  if (!id.match(/^[0-9a-fA-F]{24}$/)) {
    const error = new Error('Invalid student ID format');
    error.statusCode = 400;
    throw error;
  }

  let collegeValue = null;
  if (affiliatedCollege !== null && affiliatedCollege !== undefined && affiliatedCollege !== '') {
    if (typeof affiliatedCollege !== 'string' || !affiliatedCollege.match(/^[0-9a-fA-F]{24}$/)) {
      const error = new Error('Invalid College ObjectId');
      error.statusCode = 400;
      throw error;
    }

    const collegeExists = await College.findById(affiliatedCollege).select('_id');
    if (!collegeExists) {
      const error = new Error('College not found');
      error.statusCode = 404;
      throw error;
    }
    collegeValue = collegeExists._id;
  }

  const student = await Student.findByIdAndUpdate(
    id,
    { affiliatedCollege: collegeValue },
    { new: true, runValidators: true }
  )
    .select('-password')
    .populate('affiliatedCollege', '_id name');

  if (!student) {
    const error = new Error('Student not found');
    error.statusCode = 404;
    throw error;
  }

  return student;
};
