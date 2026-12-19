import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { VALID_ADMIN_PERMISSIONS } from '../constants/adminPermissions.js';

const AdminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Admin name is required'],
      trim: true,
      default: 'System Administrator'
    },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      default: function () {
        return this.email || `admin_${this._id}`;
      }
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/,
        'Please enter a valid email address'
      ]
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false
    },
    role: {
      type: String,
      enum: ['admin', 'superadmin'],
      default: 'admin'
    },
    title: {
      type: String,
      trim: true,
      default: function () {
        return this.role === 'superadmin' ? 'Super Administrator' : 'Sub-Admin';
      }
    },
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: (arr) =>
          Array.isArray(arr) && arr.every((p) => VALID_ADMIN_PERMISSIONS.includes(p)),
        message: 'Permissions contain an invalid module identifier'
      }
    },
    invitedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
      default: null
    },
    invitedAt: {
      type: Date,
      default: null
    },
    assignedCollege: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'College',
      default: null
    },
    isActive: {
      type: Boolean,
      default: true
    },
    lastLogin: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Hash password before saving to database
AdminSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Compare candidate password with stored hash
AdminSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

AdminSchema.index({ role: 1, assignedCollege: 1 });

const Admin = mongoose.model('Admin', AdminSchema);

export default Admin;
