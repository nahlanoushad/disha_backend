import mongoose from 'mongoose';

const supportRequestSchema = new mongoose.Schema(
  {
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Student',
      default: null
    },
    studentName: {
      type: String,
      trim: true,
      default: ''
    },
    studentEmail: {
      type: String,
      trim: true,
      default: ''
    },
    studentPhone: {
      type: String,
      trim: true,
      default: ''
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    description: {
      type: String,
      required: true,
      trim: true
    },
    preferredStream: {
      type: String,
      trim: true,
      default: ''
    },
    targetCollege: {
      type: String,
      trim: true,
      default: ''
    },
    targetCourse: {
      type: String,
      trim: true,
      default: ''
    },
    college: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null
    },
    status: {
      type: String,
      enum: ['Pending', 'In Review', 'Guided', 'Resolved'],
      default: 'Pending'
    },
    adminNotes: {
      type: String,
      trim: true,
      default: ''
    }
  },
  {
    timestamps: true,
    collection: 'supportrequests'
  }
);

supportRequestSchema.index({ college: 1, status: 1 });

const SupportRequest = mongoose.model('SupportRequest', supportRequestSchema);

export default SupportRequest;
