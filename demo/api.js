// Zamiennik API dla wersji demo: te same odpowiedzi co server/app.js, dane w pamięci przeglądarki.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('../public/js/shared'));
    else root.createDemoApi = factory(root.mediFlow);
})(typeof self !== 'undefined' ? self : this, function (rules) {
    const DATA_KEY = 'mediflow_demo_data';
    const ROLE_KEY = 'mediflow_demo_role';
    const DAY_MS = 24 * 60 * 60 * 1000;
    const PASSWORDS = new Map([['doctor', 'lekarz123'], ['pharmacist', 'farmaceuta123'], ['admin', 'admin123']]);

    const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    const med = (name, dosage, quantity, price, canDiscount = true) => ({ name, dosage, quantity, price, canDiscount, status: 'pending' });

    function dispense(prescription, indices, promoCode, date) {
        const selected = indices.map(i => prescription.medications[i]);
        const { subtotal, percent, discount, total } = rules.calculatePrice(selected, promoCode);
        selected.forEach(m => { m.status = 'done'; });
        if (prescription.medications.every(m => m.status === 'done')) prescription.status = 'used';
        const receipt = { indices, subtotal, percent, discount, total, promoCode, date: date.toISOString() };
        prescription.sales.push(receipt);
        return receipt;
    }

    function seed() {
        const create = (pesel, pin, daysAgo, medications) => ({
            _id: newId(), pesel, pin, status: 'active', medications, sales: [],
            createdAt: new Date(Date.now() - daysAgo * DAY_MS).toISOString()
        });
        const list = [
            create('44051401359', '1234', 1, [
                med('Amoksycylina', '1-0-1 przez 7 dni', 2, 34.5),
                med('Insulina Lantus', '0-0-1', 3, 189.9),
                med('Witamina D3', '1-0-0', 1, 24.99, false)
            ]),
            create('02070803628', '5678', 6, [med('Ibuprofen', 'w razie bólu', 1, 18.99), med('Omeprazol', '1-0-0', 2, 27.5)]),
            create('02070803628', '2468', 12, [med('Salbutamol', 'w razie duszności', 2, 112)]),
            create('44051401359', '1357', 45, [med('Ketoprofen', '1-0-1', 1, 21.3)])
        ];
        dispense(list[1], [0], '', new Date(Date.now() - 5 * DAY_MS));
        dispense(list[2], [0], 'RABAT20', new Date(Date.now() - 11 * DAY_MS));
        return list;
    }

    return function createDemoApi({ data, session }) {
        const save = list => data.setItem(DATA_KEY, JSON.stringify(list));

        function load() {
            try {
                const list = JSON.parse(data.getItem(DATA_KEY));
                if (Array.isArray(list)) return list;
            } catch { /* uszkodzone dane: zaczynamy od przykładowych */ }
            const list = seed();
            save(list);
            return list;
        }

        const withValidity = p => {
            const expiresAt = new Date(new Date(p.createdAt).getTime() + rules.VALIDITY_MS);
            return { ...p, expiresAt: expiresAt.toISOString(), expired: p.status === 'active' && expiresAt.getTime() <= Date.now() };
        };
        const reply = (status, body) => ({ status, body });
        const fail = (status, error) => reply(status, { error });
        const getRole = () => session.getItem(ROLE_KEY);

        function find(list, { pesel, pin }) {
            if (!/^\d{11}$/.test(pesel) || !/^\d{4}$/.test(pin)) return { error: fail(400, 'Invalid PESEL or PIN format') };
            const prescription = list.find(p => p.pesel === pesel && p.pin === pin);
            return prescription ? { prescription } : { error: fail(404, 'Prescription not found') };
        }

        function issue({ pesel, medications }) {
            if (!rules.isValidPesel(pesel)) return fail(400, 'Invalid PESEL number');
            if (!Array.isArray(medications) || medications.length === 0 || medications.length > rules.LIMITS.medications) {
                return fail(400, 'Invalid number of medications');
            }
            const parsed = medications.map(rules.parseMedication);
            if (parsed.includes(null)) return fail(400, 'Invalid medication data');

            const list = load();
            let pin;
            do {
                pin = String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, '0');
            } while (list.some(p => p.pesel === pesel && p.pin === pin));

            const prescription = {
                _id: newId(), pesel, pin, status: 'active', sales: [], createdAt: new Date().toISOString(),
                medications: parsed.map(m => ({ ...m, status: 'pending' }))
            };
            save([prescription, ...list]);
            return reply(201, withValidity(prescription));
        }

        function lookup(body) {
            const { prescription, error } = find(load(), body);
            return error || reply(200, withValidity(prescription));
        }

        function buy(body) {
            const { indices, promoCode = '' } = body;
            if (!Array.isArray(indices) || indices.length === 0 || new Set(indices).size !== indices.length) {
                return fail(400, 'Invalid medication indices');
            }
            if (promoCode !== '' && !rules.PROMO_CODES.has(promoCode)) return fail(400, 'Invalid promo code');

            const list = load();
            const { prescription, error } = find(list, body);
            if (error) return error;
            if (withValidity(prescription).expired) return fail(409, 'Prescription has expired');
            if (!indices.every(i => Number.isInteger(i) && i >= 0 && i < prescription.medications.length)) {
                return fail(400, 'Invalid medication indices');
            }
            if (indices.some(i => prescription.medications[i].status === 'done')) {
                return fail(409, 'Medication has already been dispensed');
            }

            const receipt = dispense(prescription, indices, promoCode, new Date());
            save(list);
            return reply(200, { success: true, medications: prescription.medications, status: prescription.status, receipt });
        }

        function remove(id) {
            const list = load();
            const rest = list.filter(p => (id === 'used' ? p.status !== 'used' : p._id !== id));
            if (id !== 'used' && rest.length === list.length) return fail(404, 'Prescription not found');
            save(rest);
            return reply(200, { success: true, deleted: list.length - rest.length });
        }

        function handle(method, path, body = {}) {
            if (path === '/api/login') {
                if (!PASSWORDS.has(body.role) || PASSWORDS.get(body.role) !== body.password) return fail(401, 'Invalid role or password');
                session.setItem(ROLE_KEY, body.role);
                return reply(200, { role: body.role });
            }
            if (path === '/api/logout') {
                session.removeItem(ROLE_KEY);
                return reply(200, { success: true });
            }

            const routes = {
                'POST /api/prescriptions': ['doctor', () => issue(body)],
                'POST /api/prescriptions/lookup': ['pharmacist', () => lookup(body)],
                'POST /api/prescriptions/buy': ['pharmacist', () => buy(body)],
                'GET /api/prescriptions': ['admin', () => reply(200, load()
                    .map(withValidity)
                    .sort((a, b) => b.createdAt.localeCompare(a.createdAt)))]
            };
            const deleted = method === 'DELETE' && path.match(/^\/api\/prescriptions\/(used|[0-9a-f]{24})$/);
            const [role, action] = deleted ? ['admin', () => remove(deleted[1])] : routes[`${method} ${path}`] || [];

            if (!action) return fail(404, 'Not found');
            if (!getRole()) return fail(401, 'Login required');
            return getRole() === role ? action() : fail(403, 'Access denied');
        }

        return { handle, getRole, reset: () => data.removeItem(DATA_KEY) };
    };
});
