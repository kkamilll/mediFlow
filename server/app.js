const crypto = require('crypto');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const createAuth = require('./auth');
const createLimiter = require('./limiter');
const Prescription = require('./models/Prescription');
const { PROMO_CODES, isValidPesel, calculatePrice } = require('../public/js/shared');

const PUBLIC_DIR = path.join(__dirname, '../public');
const PAGE_ROLES = { doctor: 'doctor', pharmacy: 'pharmacist', admin: 'admin' };
const LIMITS = { medications: 20, text: 200, quantity: 100, price: 100000 };

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

const wrap = handler => (req, res, next) => handler(req, res, next).catch(next);

function parseMedication(med) {
  const text = value => (typeof value === 'string' ? value.trim() : '');
  const name = text(med?.name);
  const dosage = text(med?.dosage);
  const quantity = Number(med?.quantity);
  const price = Math.round(Number(med?.price) * 100) / 100;

  const valid = name && name.length <= LIMITS.text
    && dosage && dosage.length <= LIMITS.text
    && Number.isInteger(quantity) && quantity > 0 && quantity <= LIMITS.quantity
    && price > 0 && price <= LIMITS.price;

  return valid ? { name, dosage, quantity, price, canDiscount: Boolean(med.canDiscount) } : null;
}

async function generatePin(pesel) {
  const taken = new Set(await Prescription.distinct('pin', { pesel }));
  let pin;
  do {
    pin = crypto.randomInt(0, 10000).toString().padStart(4, '0');
  } while (taken.has(pin) && taken.size < 10000);
  return pin;
}

function createApp({ allowDemo = false, secureCookies = false, trustProxy = false } = {}) {
  const app = express();
  const auth = createAuth({ allowDemo, secureCookies });
  const pinAttempts = createLimiter({ max: 5, windowMs: 15 * 60 * 1000 });

  app.disable('x-powered-by');
  if (trustProxy) app.set('trust proxy', 1);

  app.use((req, res, next) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  for (const [page, role] of Object.entries(PAGE_ROLES)) {
    app.get(`/${page}.html`, (req, res, next) => {
      res.setHeader('Cache-Control', 'no-store');
      if (auth.getRole(req) !== role) return res.redirect(`/login.html?role=${role}`);
      next();
    });
  }
  app.use(express.static(PUBLIC_DIR));

  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  app.post('/api/login', auth.login);
  app.post('/api/logout', auth.logout);

  const doctor = auth.requireRole('doctor');
  const pharmacist = auth.requireRole('pharmacist');
  const admin = auth.requireRole('admin');

  // PIN ma tylko 4 cyfry, więc po 5 pomyłkach dla danego PESEL wyszukiwanie jest blokowane.
  async function findByPin(req, res) {
    const { pesel, pin } = req.body;
    if (typeof pesel !== 'string' || !/^\d{11}$/.test(pesel) || typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'Invalid PESEL or PIN format' });
      return null;
    }
    if (pinAttempts.isBlocked(pesel)) {
      res.status(429).json({ error: 'Too many failed attempts, try again later' });
      return null;
    }

    pinAttempts.hit(pesel);
    const prescription = await Prescription.findOne({ pesel, pin });
    if (!prescription) {
      res.status(404).json({ error: 'Prescription not found' });
      return null;
    }
    pinAttempts.reset(pesel);
    return prescription;
  }

  app.post('/api/prescriptions', doctor, wrap(async (req, res) => {
    const { pesel, medications } = req.body;

    if (!isValidPesel(pesel)) {
      return res.status(400).json({ error: 'Invalid PESEL number' });
    }
    if (!Array.isArray(medications) || medications.length === 0 || medications.length > LIMITS.medications) {
      return res.status(400).json({ error: `Prescription must contain 1-${LIMITS.medications} medications` });
    }

    const parsed = medications.map(parseMedication);
    const invalid = parsed.indexOf(null);
    if (invalid !== -1) {
      return res.status(400).json({ error: `Invalid medication data at position ${invalid + 1}` });
    }

    const prescription = await Prescription.create({ pesel, medications: parsed, pin: await generatePin(pesel) });
    res.status(201).json(prescription);
  }));

  app.get('/api/prescriptions', admin, wrap(async (req, res) => {
    res.json(await Prescription.find().sort({ createdAt: -1 }));
  }));

  app.get('/api/prescriptions/stats/active', admin, wrap(async (req, res) => {
    const count = await Prescription.countDocuments({
      status: 'active',
      createdAt: { $gt: Prescription.validSince() }
    });
    res.json({ count });
  }));

  app.get('/api/prescriptions/stats/used', admin, wrap(async (req, res) => {
    res.json({ count: await Prescription.countDocuments({ status: 'used' }) });
  }));

  app.post('/api/prescriptions/lookup', pharmacist, wrap(async (req, res) => {
    const prescription = await findByPin(req, res);
    if (prescription) res.json(prescription);
  }));

  app.post('/api/prescriptions/buy', pharmacist, wrap(async (req, res) => {
    const { indices, promoCode = '' } = req.body;

    if (!Array.isArray(indices) || indices.length === 0 || new Set(indices).size !== indices.length) {
      return res.status(400).json({ error: 'Invalid medication indices' });
    }
    if (promoCode !== '' && !PROMO_CODES.has(promoCode)) {
      return res.status(400).json({ error: 'Invalid promo code' });
    }

    const prescription = await findByPin(req, res);
    if (!prescription) return;

    if (prescription.expired) {
      return res.status(409).json({ error: 'Prescription has expired' });
    }
    if (!indices.every(i => Number.isInteger(i) && i >= 0 && i < prescription.medications.length)) {
      return res.status(400).json({ error: 'Invalid medication indices' });
    }

    const selected = indices.map(i => prescription.medications[i]);
    if (selected.some(m => m.status === 'done')) {
      return res.status(409).json({ error: 'Medication has already been dispensed' });
    }

    const { subtotal, percent, discount, total } = calculatePrice(selected, promoCode);
    selected.forEach(m => { m.status = 'done'; });
    if (prescription.medications.every(m => m.status === 'done')) prescription.status = 'used';
    prescription.sales.push({ indices, subtotal, percent, discount, total, promoCode });
    await prescription.save();

    res.json({
      success: true,
      medications: prescription.medications,
      status: prescription.status,
      receipt: prescription.sales.at(-1)
    });
  }));

  app.delete('/api/prescriptions/used', admin, wrap(async (req, res) => {
    const result = await Prescription.deleteMany({ status: 'used' });
    res.json({ success: true, deleted: result.deletedCount });
  }));

  app.delete('/api/prescriptions/:id', admin, wrap(async (req, res) => {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({ error: 'Invalid prescription ID' });
    }
    const deleted = await Prescription.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Prescription not found' });
    res.json({ success: true });
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
  app.get('*', (req, res) => res.sendFile(path.join(PUBLIC_DIR, 'index.html')));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.name === 'VersionError') {
      return res.status(409).json({ error: 'Prescription was changed in the meantime' });
    }
    if (err.status >= 400 && err.status < 500) {
      return res.status(err.status).json({ error: 'Invalid request' });
    }
    console.error(err.message);
    res.status(500).json({ error: 'Server error' });
  });

  return app;
}

module.exports = createApp;
