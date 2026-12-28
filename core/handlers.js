// Operacje na receptach, wspólne dla serwera (server/app.js) i wersji demo (demo/api.js).
// Każda wersja podaje własny magazyn danych:
//   list()              -> recepty od najnowszej
//   find(pesel, pin)    -> recepta albo null
//   pins(pesel)         -> zajęte kody PIN pacjenta
//   create(recepta)     -> zapisana recepta
//   update(recepta)     -> false, gdy recepta zmieniła się od czasu odczytu
//   remove(id)          -> false, gdy recepty nie ma
//   removeUsed()        -> liczba usuniętych
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('../public/js/shared'));
    else root.mediFlowCore = factory(root.mediFlow);
})(typeof self !== 'undefined' ? self : this, function (rules) {
    const { LIMITS, PROMO_CODES, VALIDITY_MS, calculatePrice, isValidPesel, parseMedication } = rules;
    const PIN_COUNT = 10000;

    class HttpError extends Error {
        constructor(status, message) {
            super(message);
            this.status = status;
        }
    }
    const fail = (status, message) => { throw new HttpError(status, message); };

    function withValidity(prescription) {
        const expiresAt = new Date(new Date(prescription.createdAt).getTime() + VALIDITY_MS);
        const expired = prescription.status === 'active' && expiresAt.getTime() <= Date.now();
        return { ...prescription, expiresAt, expired };
    }

    async function generatePin(store, pesel) {
        const taken = new Set(await store.pins(pesel));
        if (taken.size >= PIN_COUNT) fail(409, 'No free PIN for this patient');
        let pin;
        do {
            pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % PIN_COUNT).padStart(4, '0');
        } while (taken.has(pin));
        return pin;
    }

    // PIN ma tylko 4 cyfry, dlatego serwer przekazuje licznik prób (pinAttempts) dla numeru PESEL.
    async function findByPin({ store, pinAttempts }, { pesel, pin }) {
        if (typeof pesel !== 'string' || !/^\d{11}$/.test(pesel) || typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
            fail(400, 'Invalid PESEL or PIN format');
        }
        if (pinAttempts?.isBlocked(pesel)) fail(429, 'Too many failed attempts, try again later');

        pinAttempts?.hit(pesel);
        const prescription = await store.find(pesel, pin);
        if (!prescription) fail(404, 'Prescription not found');
        pinAttempts?.reset(pesel);
        return withValidity(prescription);
    }

    function dispense(prescription, indices, promoCode = '', date = new Date()) {
        const selected = indices.map(i => prescription.medications[i]);
        const { subtotal, percent, discount, total } = calculatePrice(selected, promoCode);
        const receipt = { indices, subtotal, percent, discount, total, promoCode, date };

        selected.forEach(m => { m.status = 'done'; });
        if (prescription.medications.every(m => m.status === 'done')) prescription.status = 'used';
        prescription.sales.push(receipt);
        return receipt;
    }

    async function issue({ store }, { pesel, medications }) {
        if (!isValidPesel(pesel)) fail(400, 'Invalid PESEL number');
        if (!Array.isArray(medications) || medications.length === 0 || medications.length > LIMITS.medications) {
            fail(400, `Prescription must contain 1-${LIMITS.medications} medications`);
        }
        const parsed = medications.map(parseMedication);
        const invalid = parsed.indexOf(null);
        if (invalid !== -1) fail(400, `Invalid medication data at position ${invalid + 1}`);

        const created = await store.create({
            pesel,
            pin: await generatePin(store, pesel),
            status: 'active',
            medications: parsed.map(m => ({ ...m, status: 'pending' })),
            sales: [],
            createdAt: new Date()
        });
        return { status: 201, body: withValidity(created) };
    }

    async function buy(ctx, body) {
        const { indices, promoCode = '' } = body;
        if (!Array.isArray(indices) || indices.length === 0 || new Set(indices).size !== indices.length) {
            fail(400, 'Invalid medication indices');
        }
        if (promoCode !== '' && !PROMO_CODES.has(promoCode)) fail(400, 'Invalid promo code');

        const prescription = await findByPin(ctx, body);
        const { medications } = prescription;
        if (prescription.expired) fail(409, 'Prescription has expired');
        if (!indices.every(i => Number.isInteger(i) && i >= 0 && i < medications.length)) {
            fail(400, 'Invalid medication indices');
        }
        if (indices.some(i => medications[i].status === 'done')) fail(409, 'Medication has already been dispensed');

        const receipt = dispense(prescription, indices, promoCode);
        if (!await ctx.store.update(prescription)) fail(409, 'Prescription was changed in the meantime');
        return { body: { success: true, medications, status: prescription.status, receipt } };
    }

    async function remove({ store }, body, id) {
        if (!/^[0-9a-f]{24}$/i.test(id)) fail(400, 'Invalid prescription ID');
        if (!await store.remove(id)) fail(404, 'Prescription not found');
        return { body: { success: true } };
    }

    const list = async store => (await store.list()).map(withValidity);
    const count = async (store, test) => ({ body: { count: (await list(store)).filter(test).length } });

    const ROUTES = [
        ['POST', /^\/api\/prescriptions$/, 'doctor', issue],
        ['POST', /^\/api\/prescriptions\/lookup$/, 'pharmacist', async (ctx, body) => ({ body: await findByPin(ctx, body) })],
        ['POST', /^\/api\/prescriptions\/buy$/, 'pharmacist', buy],
        ['GET', /^\/api\/prescriptions$/, 'admin', async ({ store }) => ({ body: await list(store) })],
        ['GET', /^\/api\/prescriptions\/stats\/active$/, 'admin', ({ store }) => count(store, p => p.status === 'active' && !p.expired)],
        ['GET', /^\/api\/prescriptions\/stats\/used$/, 'admin', ({ store }) => count(store, p => p.status === 'used')],
        ['DELETE', /^\/api\/prescriptions\/used$/, 'admin', async ({ store }) => ({ body: { success: true, deleted: await store.removeUsed() } })],
        ['DELETE', /^\/api\/prescriptions\/([^/]+)$/, 'admin', remove]
    ];

    // ctx: { store, role, pinAttempts? }. Nieoczekiwane błędy (np. bazy) przechodzą dalej.
    async function execute(ctx, method, path, body = {}) {
        try {
            const route = ROUTES.find(([m, pattern]) => m === method && pattern.test(path));
            if (!route) fail(404, 'Not found');
            const [, pattern, role, handler] = route;
            if (!ctx.role) fail(401, 'Login required');
            if (ctx.role !== role) fail(403, 'Access denied');
            return { status: 200, ...await handler(ctx, body, path.match(pattern)[1]) };
        } catch (err) {
            if (err instanceof HttpError) return { status: err.status, body: { error: err.message } };
            throw err;
        }
    }

    return { execute, dispense };
});
