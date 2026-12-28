const mongoose = require('mongoose');

const VALIDITY_DAYS = 30;
const VALIDITY_MS = VALIDITY_DAYS * 24 * 60 * 60 * 1000;

const prescriptionSchema = new mongoose.Schema({
  pesel: { type: String, required: true },
  pin: { type: String, required: true },
  status: { type: String, enum: ['active', 'used'], default: 'active' },
  medications: [{
    name: String,
    dosage: String,
    quantity: Number,
    price: Number,
    canDiscount: { type: Boolean, default: true },
    status: { type: String, enum: ['pending', 'done'], default: 'pending' }
  }],
  sales: [{
    _id: false,
    indices: [Number],
    subtotal: Number,
    percent: Number,
    discount: Number,
    total: Number,
    promoCode: String,
    date: { type: Date, default: Date.now }
  }],
  createdAt: { type: Date, default: Date.now }
}, {
  // Dwie równoczesne realizacje tej samej recepty: druga dostaje VersionError.
  optimisticConcurrency: true,
  toJSON: { virtuals: true }
});

prescriptionSchema.index({ pesel: 1, pin: 1 });

prescriptionSchema.virtual('expiresAt').get(function () {
  return new Date(this.createdAt.getTime() + VALIDITY_MS);
});

prescriptionSchema.virtual('expired').get(function () {
  return this.status === 'active' && this.expiresAt.getTime() <= Date.now();
});

prescriptionSchema.statics.validSince = () => new Date(Date.now() - VALIDITY_MS);

module.exports = mongoose.model('Prescription', prescriptionSchema);
