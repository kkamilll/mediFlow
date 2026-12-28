const { test } = require('node:test');
const assert = require('node:assert/strict');
const createDemoApi = require('../demo/api');

function storage() {
  const items = new Map();
  return {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key)
  };
}

function start() {
  const api = createDemoApi({ data: storage(), session: storage() });
  const login = (role, password) => api.handle('POST', '/api/login', { role, password }).status;
  return { api, login };
}

const PESEL = '44051401359';

test('demo: role i hasła', () => {
  const { api, login } = start();
  assert.equal(api.handle('GET', '/api/prescriptions').status, 401);
  assert.equal(login('admin', 'x'), 401);
  assert.equal(login('doctor', 'lekarz123'), 200);
  assert.equal(api.handle('GET', '/api/prescriptions').status, 403);
  api.handle('POST', '/api/logout');
  assert.equal(api.handle('GET', '/api/prescriptions').status, 401);
});

test('demo: wystawienie i realizacja recepty', () => {
  const { api, login } = start();
  login('doctor', 'lekarz123');
  const medications = [{ name: 'Lek', dosage: '1-0-0', quantity: 1, price: 300, canDiscount: true }];
  assert.equal(api.handle('POST', '/api/prescriptions', { pesel: '12345678901', medications }).status, 400);
  assert.equal(api.handle('POST', '/api/prescriptions', { pesel: PESEL, medications: [null] }).status, 400);
  const issued = api.handle('POST', '/api/prescriptions', { pesel: PESEL, medications });
  assert.equal(issued.status, 201);

  login('pharmacist', 'farmaceuta123');
  const request = { pesel: PESEL, pin: issued.body.pin, indices: [0], promoCode: 'RABAT20' };
  const sold = api.handle('POST', '/api/prescriptions/buy', request);
  assert.equal(sold.body.receipt.total, 240);
  assert.equal(sold.body.status, 'used');
  assert.equal(api.handle('POST', '/api/prescriptions/buy', request).status, 409);
});

test('demo: dane przykładowe, wygasła recepta i usuwanie', () => {
  const { api, login } = start();
  login('pharmacist', 'farmaceuta123');
  assert.equal(api.handle('POST', '/api/prescriptions/lookup', { pesel: PESEL, pin: '1234' }).status, 200);
  assert.equal(api.handle('POST', '/api/prescriptions/buy', { pesel: PESEL, pin: '1357', indices: [0] }).status, 409);

  login('admin', 'admin123');
  const list = api.handle('GET', '/api/prescriptions').body;
  assert.equal(list.length, 4);
  assert.equal(list.filter(p => p.expired).length, 1);
  assert.equal(api.handle('DELETE', '/api/prescriptions/used').body.deleted, 1);
  assert.equal(api.handle('DELETE', `/api/prescriptions/${list[0]._id}`).status, 200);
  assert.equal(api.handle('GET', '/api/prescriptions').body.length, 2);
});
