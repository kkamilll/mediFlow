const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');

// Osobna baza, usuwana po testach. Zmienne haseł są czyszczone, żeby działały konta demo.
const TEST_URI = process.env.TEST_MONGO_URI || `mongodb://127.0.0.1:27017/mediflow_test_${process.pid}`;
for (const name of ['DOCTOR_PASSWORD', 'PHARMACIST_PASSWORD', 'ADMIN_PASSWORD']) delete process.env[name];

const createApp = require('../server/app');
const Prescription = require('../server/models/Prescription');
const { isValidPesel, calculatePrice } = require('../public/js/shared');

const PESEL = '44051401359';
const PASSWORDS = { doctor: 'lekarz123', pharmacist: 'farmaceuta123', admin: 'admin123' };
const MEDS = [
  { name: 'Ibuprofen', dosage: '1-0-1', quantity: 2, price: 150, canDiscount: true },
  { name: 'Witamina C', dosage: '1-0-0', quantity: 1, price: 19.99, canDiscount: false }
];

let server;
let base;
const cookies = {};

const listen = app => new Promise(resolve => {
  const s = app.listen(0, '127.0.0.1', () => resolve(s));
});

async function call(method, url, { role, body } = {}) {
  const res = await fetch(base + url, {
    method,
    redirect: 'manual',
    headers: {
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(role && { Cookie: cookies[role] })
    },
    body: typeof body === 'string' ? body : JSON.stringify(body)
  });
  const text = await res.text();
  let data = text;
  try { data = JSON.parse(text); } catch { /* odpowiedź HTML */ }
  return { status: res.status, headers: res.headers, data };
}

const issue = async () => (await call('POST', '/api/prescriptions', {
  role: 'doctor', body: { pesel: PESEL, medications: MEDS }
})).data;

const buy = (pin, indices, extra = {}) => call('POST', '/api/prescriptions/buy', {
  role: 'pharmacist', body: { pesel: PESEL, pin, indices, ...extra }
});

before(async () => {
  await mongoose.connect(TEST_URI, { serverSelectionTimeoutMS: 5000 });
});

beforeEach(async () => {
  await Prescription.deleteMany();
  server?.close();
  server = await listen(createApp({ allowDemo: true }));
  base = `http://127.0.0.1:${server.address().port}`;
  for (const [role, password] of Object.entries(PASSWORDS)) {
    const res = await call('POST', '/api/login', { body: { role, password } });
    assert.equal(res.status, 200);
    cookies[role] = res.headers.get('set-cookie').split(';')[0];
  }
});

after(async () => {
  server?.close();
  server?.closeAllConnections();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test('PESEL: suma kontrolna i data urodzenia', () => {
  assert.ok(isValidPesel(PESEL));
  assert.ok(isValidPesel('02070803628'));
  assert.ok(!isValidPesel('44051401358'));
  assert.ok(!isValidPesel('00000000000'));
  assert.ok(!isValidPesel(44051401359));
});

test('rabaty: progi, kody i wyższy z dwóch', () => {
  const price = (value, code) => calculatePrice([{ price: value, quantity: 1, canDiscount: true }], code);
  assert.equal(price(199.99).percent, 0);
  assert.equal(price(200).percent, 5);
  assert.equal(price(500).percent, 15);
  assert.equal(price(1000).total, 750);
  assert.equal(price(500, 'MEDI10').percent, 15);
  assert.equal(price(500, 'RABAT20').percent, 20);
});

test('API i strony wymagają właściwej roli', async () => {
  const id = '0123456789abcdef01234567';
  const routes = [
    ['GET', '/api/prescriptions', 'admin'],
    ['GET', '/api/prescriptions/stats/active', 'admin'],
    ['GET', '/api/prescriptions/stats/used', 'admin'],
    ['DELETE', '/api/prescriptions/used', 'admin'],
    ['DELETE', `/api/prescriptions/${id}`, 'admin'],
    ['POST', '/api/prescriptions', 'doctor'],
    ['POST', '/api/prescriptions/lookup', 'pharmacist'],
    ['POST', '/api/prescriptions/buy', 'pharmacist']
  ];
  for (const [method, url, allowed] of routes) {
    const body = method === 'POST' ? {} : undefined;
    assert.equal((await call(method, url, { body })).status, 401, `${method} ${url}`);
    for (const role of Object.keys(PASSWORDS).filter(r => r !== allowed)) {
      assert.equal((await call(method, url, { role, body })).status, 403, `${method} ${url} ${role}`);
    }
  }
  assert.equal((await call('GET', '/admin.html')).headers.get('location'), '/login.html?role=admin');
  assert.equal((await call('GET', '/admin.html', { role: 'admin' })).status, 200);
});

test('wylogowanie unieważnia sesję', async () => {
  await call('POST', '/api/logout', { role: 'admin' });
  assert.equal((await call('GET', '/api/prescriptions', { role: 'admin' })).status, 401);
});

test('logowanie: blokada po 10 błędach i ciasteczko HttpOnly', async () => {
  const ok = await call('POST', '/api/login', { body: { role: 'admin', password: PASSWORDS.admin } });
  assert.match(ok.headers.get('set-cookie'), /HttpOnly.*SameSite=Strict/);
  for (const body of [{ role: '__proto__', password: 'x' }, { role: { $ne: 1 }, password: { $ne: 1 } }]) {
    assert.equal((await call('POST', '/api/login', { body })).status, 401);
  }
  for (let i = 0; i < 8; i++) await call('POST', '/api/login', { body: { role: 'admin', password: 'x' } });
  const blocked = await call('POST', '/api/login', { body: { role: 'admin', password: PASSWORDS.admin } });
  assert.equal(blocked.status, 429);
});

test('poza komputerem lokalnym hasła demo są odrzucane', () => {
  assert.throws(() => createApp({ allowDemo: false }), /DOCTOR_PASSWORD/);
});

test('wystawienie odrzuca błędne dane', async () => {
  const post = body => call('POST', '/api/prescriptions', { role: 'doctor', body });
  assert.equal((await post({ pesel: '12345678901', medications: MEDS })).status, 400);
  assert.equal((await post({ pesel: PESEL, medications: [] })).status, 400);
  assert.equal((await post({ pesel: PESEL, medications: [null] })).status, 400);
  assert.equal((await post({ pesel: PESEL, medications: [{ ...MEDS[0], price: 0.001 }] })).status, 400);
  assert.equal((await post({ pesel: PESEL, medications: [{ ...MEDS[0], name: 'x'.repeat(201) }] })).status, 400);
  const malformed = await post('{zły json');
  assert.equal(malformed.status, 400);
  assert.deepEqual(malformed.data, { error: 'Invalid request' });
});

test('realizacja częściowa i pełna, kwoty liczy serwer', async () => {
  const { pin } = await issue();

  const first = await buy(pin, [0], { promoCode: 'RABAT20', total: 1 });
  assert.equal(first.status, 200);
  assert.equal(first.data.status, 'active');
  assert.equal(first.data.receipt.total, 240);

  assert.equal((await buy(pin, [0])).status, 409);
  assert.equal((await buy(pin, [7])).status, 400);
  assert.equal((await buy(pin, [1, 1])).status, 400);
  assert.equal((await buy(pin, [1], { promoCode: 'FAKE' })).status, 400);

  const second = await buy(pin, [1]);
  assert.equal(second.data.status, 'used');
  assert.equal(second.data.receipt.total, 19.99);
});

test('równoczesna realizacja wydaje lek tylko raz', async () => {
  const { pin } = await issue();
  const results = await Promise.all([1, 2, 3, 4].map(() => buy(pin, [0])));
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409, 409, 409]);
  assert.equal((await Prescription.findOne({ pin })).sales.length, 1);
});

test('recepta wygasa po 30 dniach', async () => {
  const { _id, pin } = await issue();
  await Prescription.collection.updateOne(
    { _id: new mongoose.Types.ObjectId(_id) },
    { $set: { createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000) } }
  );
  const found = await call('POST', '/api/prescriptions/lookup', { role: 'pharmacist', body: { pesel: PESEL, pin } });
  assert.equal(found.data.expired, true);
  assert.equal((await buy(pin, [0])).status, 409);
  assert.equal((await call('GET', '/api/prescriptions/stats/active', { role: 'admin' })).data.count, 0);
});

test('zgadywanie PIN jest blokowane po 5 próbach', async () => {
  const { pin } = await issue();
  const wrong = pin === '1111' ? '2222' : '1111';
  const lookup = value => call('POST', '/api/prescriptions/lookup', { role: 'pharmacist', body: { pesel: PESEL, pin: value } });
  assert.equal((await lookup({ $ne: null })).status, 400);
  for (let i = 0; i < 5; i++) assert.equal((await lookup(wrong)).status, 404);
  assert.equal((await lookup(pin)).status, 429);
  assert.equal((await buy(pin, [0])).status, 429);
});

test('usuwanie recept', async () => {
  const { _id } = await issue();
  const remove = id => call('DELETE', `/api/prescriptions/${id}`, { role: 'admin' });
  assert.equal((await remove('abc')).status, 400);
  assert.equal((await remove(_id)).status, 200);
  assert.equal((await remove(_id)).status, 404);
});
