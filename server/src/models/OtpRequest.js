const { Schema, model } = require('mongoose');

const OtpRequestSchema = new Schema({
  loginId: {
    type: String,
    required: true,
    index: true,
  },
  otpHash: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  attempts: {
    type: Number,
    default: 0,
  },
  consumed: {
    type: Boolean,
    default: false,
  },
}, {
  timestamps: true,
});

OtpRequestSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
OtpRequestSchema.index({ loginId: 1, consumed: 1 });

module.exports = model('OtpRequest', OtpRequestSchema);