import * as entranceExamService from '../services/entranceExamService.js';
import EntranceExam from '../models/EntranceExam.js';
import { createAuditLog, buildSafeChanges } from '../services/auditLogService.js';

/**
 * @desc    Get all entrance exams
 * @route   GET /api/entrance-exams
 * @access  Public
 */
export const getEntranceExams = async (req, res, next) => {
  try {
    const result = await entranceExamService.getAllEntranceExams(req.query);
    res.status(200).json({
      status: 'success',
      pagination: result.pagination,
      summaryCounts: result.summaryCounts,
      data: {
        entranceExams: result.entranceExams
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get entrance exam by ID
 * @route   GET /api/entrance-exams/:id
 * @access  Public
 */
export const getEntranceExam = async (req, res, next) => {
  try {
    const entranceExam = await entranceExamService.getEntranceExamById(req.params.id);
    res.status(200).json({
      status: 'success',
      data: {
        entranceExam
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Create new entrance exam
 * @route   POST /api/entrance-exams
 * @access  Private/Admin
 */
export const createEntranceExam = async (req, res, next) => {
  try {
    const entranceExam = await entranceExamService.createEntranceExam(req.body);
    await createAuditLog(req, {
      module: 'entranceExams',
      action: 'CREATE',
      resourceType: 'EntranceExam',
      resourceId: entranceExam?._id,
      resourceLabel: entranceExam?.name || 'EntranceExam',
      description: `Created entrance exam "${entranceExam?.name || 'EntranceExam'}"`
    });
    res.status(201).json({
      status: 'success',
      data: {
        entranceExam
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update entrance exam
 * @route   PATCH /api/entrance-exams/:id
 * @route   PUT /api/entrance-exams/:id
 * @access  Private/Admin
 */
export const updateEntranceExam = async (req, res, next) => {
  try {
    const beforeExam = req.admin?.role === 'admin'
      ? await EntranceExam.findById(req.params.id)
          .select('name conductingAuthority stream examLevel status applicationMode examDate registrationStartDate registrationEndDate website')
          .lean()
      : null;
    const entranceExam = await entranceExamService.updateEntranceExam(req.params.id, req.body);
    await createAuditLog(req, {
      module: 'entranceExams',
      action: 'UPDATE',
      resourceType: 'EntranceExam',
      resourceId: entranceExam?._id || req.params.id,
      resourceLabel: entranceExam?.name || beforeExam?.name || 'EntranceExam',
      description: `Updated entrance exam "${entranceExam?.name || beforeExam?.name || req.params.id}"`,
      changes: buildSafeChanges(beforeExam, entranceExam, ['name', 'conductingAuthority', 'stream', 'examLevel', 'status', 'applicationMode', 'examDate', 'registrationStartDate', 'registrationEndDate', 'website'])
    });
    res.status(200).json({
      status: 'success',
      data: {
        entranceExam
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete entrance exam
 * @route   DELETE /api/entrance-exams/:id
 * @access  Private/Admin
 */
export const deleteEntranceExam = async (req, res, next) => {
  try {
    const beforeExam = req.admin?.role === 'admin'
      ? await EntranceExam.findById(req.params.id).select('name').lean()
      : null;
    await entranceExamService.deleteEntranceExam(req.params.id);
    await createAuditLog(req, {
      module: 'entranceExams',
      action: 'DELETE',
      resourceType: 'EntranceExam',
      resourceId: req.params.id,
      resourceLabel: beforeExam?.name || 'EntranceExam',
      description: `Deleted entrance exam "${beforeExam?.name || req.params.id}"`
    });
    res.status(204).json({
      status: 'success',
      data: null
    });
  } catch (error) {
    next(error);
  }
};

