const { Schema, model } = require('mongoose');

const LoginAccountSchema = new Schema({
  loginId: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    validate: {
      validator: function(v) {
        return /^[a-z0-9]{3,40}$/.test(v);
      },
      message: 'Login ID must be 3-40 lowercase alphanumeric characters'
    }
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
    unique: true,
    validate: {
      validator: function(v) {
        return /^[^\s@]+@[^\s\.]+\.[^\s.]+$/.test(v);
      },
      message: 'Invalid email format'
    },
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  lastLoginAt: {
    type: Date,
    default: null,
  },
}, {
  timestamps: true,
});

module.exports = model('LoginAccount', LoginAccountSchema);