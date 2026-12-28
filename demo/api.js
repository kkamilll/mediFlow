// API wersji demo: operacje z core/handlers.js, dane w pamięci przeglądarki.
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/handlers'));
    else root.createDemoApi = factory(root.mediFlowCore);
})(typeof self !== 'undefined' ? self : this, function (core) {
    const DATA_KEY = 'mediflow_demo_data';
    const ROLE_KEY = 'mediflow_demo_role';
    const DAY_MS = 24 * 60 * 60 * 1000;
    const PASSWORDS = new Map([['doctor', 'lekarz123'], ['pharmacist', 'farmaceuta123'], ['admin', 'admin123']]);

    const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
    const daysAgo = days => new Date(Date.now() - days * DAY_MS);

    function sampleData() {
        const med = (name, dosage, quantity, price, canDiscount = true) => ({ name, dosage, quantity, price, canDiscount, status: 'pending' });
        const create = (pesel, pin, days, medications) => ({
            _id: newId(), __v: 0, pesel, pin, status: 'active', medications, sales: [], createdAt: daysAgo(days)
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
        core.dispense(list[1], [0], '', daysAgo(5));
        core.dispense(list[2], [0], 'RABAT20', daysAgo(11));
        return list;
    }

    function createStore(storage) {
        const save = list => storage.setItem(DATA_KEY, JSON.stringify(list));

        // Odczyt przy każdej operacji, żeby kilka otwartych kart nie nadpisywało sobie danych.
        function load() {
            try {
                const list = JSON.parse(storage.getItem(DATA_KEY));
                if (Array.isArray(list)) return list;
            } catch { /* uszkodzone dane: zaczynamy od przykładowych */ }
            save(sampleData());
            return JSON.parse(storage.getItem(DATA_KEY));
        }

        function removeWhere(test) {
            const list = load();
            const rest = list.filter(p => !test(p));
            save(rest);
            return list.length - rest.length;
        }

        return {
            list: async () => load(),
            find: async (pesel, pin) => load().find(p => p.pesel === pesel && p.pin === pin) || null,
            pins: async pesel => load().filter(p => p.pesel === pesel).map(p => p.pin),
            async create(data) {
                const created = { _id: newId(), __v: 0, ...data };
                save([created, ...load()]);
                return created;
            },
            async update({ _id, __v, status, medications, sales }) {
                const list = load();
                const current = list.find(p => p._id === _id && p.__v === __v);
                if (!current) return false;
                Object.assign(current, { __v: __v + 1, status, medications, sales });
                save(list);
                return true;
            },
            remove: async id => removeWhere(p => p._id === id) > 0,
            removeUsed: async () => removeWhere(p => p.status === 'used')
        };
    }

    return function createDemoApi({ data, session }) {
        const store = createStore(data);
        const getRole = () => session.getItem(ROLE_KEY);

        async function handle(method, path, body = {}) {
            if (path === '/api/login') {
                if (!PASSWORDS.has(body.role) || PASSWORDS.get(body.role) !== body.password) {
                    return { status: 401, body: { error: 'Invalid role or password' } };
                }
                session.setItem(ROLE_KEY, body.role);
                return { status: 200, body: { role: body.role } };
            }
            if (path === '/api/logout') {
                session.removeItem(ROLE_KEY);
                return { status: 200, body: { success: true } };
            }
            return core.execute({ store, role: getRole() }, method, path, body);
        }

        return { handle, getRole, reset: () => data.removeItem(DATA_KEY) };
    };
});
