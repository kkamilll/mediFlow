const mongoose = require('mongoose');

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
});

prescriptionSchema.index({ pesel: 1, pin: 1 });

module.exports = mongoose.model('Prescription', prescriptionSchema);
