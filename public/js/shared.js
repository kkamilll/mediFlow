// Wspólne reguły dla przeglądarki i serwera (server/app.js ładuje ten sam plik).
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.mediFlow = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    const TIERS = [
        { from: 1000, percent: 25 },
        { from: 500, percent: 15 },
        { from: 200, percent: 5 }
    ];
    const PROMO_CODES = new Map([['MEDI10', 10], ['RABAT20', 20]]);

    const LIMITS = { medications: 20, text: 200, quantity: 100, price: 100000 };
    const VALIDITY_MS = 30 * 24 * 60 * 60 * 1000;

    function isValidPesel(pesel) {
        if (typeof pesel !== 'string' || !/^\d{11}$/.test(pesel)) return false;

        const weights = [1, 3, 7, 9, 1, 3, 7, 9, 1, 3];
        const sum = weights.reduce((acc, w, i) => acc + w * Number(pesel[i]), 0);
        if ((10 - (sum % 10)) % 10 !== Number(pesel[10])) return false;

        // Stulecie jest zakodowane w miesiącu: +80 to XIX w., +20 to XXI w. itd.
        const rawMonth = Number(pesel.slice(2, 4));
        const century = [1900, 2000, 2100, 2200, 1800][Math.floor(rawMonth / 20)];
        const year = century + Number(pesel.slice(0, 2));
        const month = rawMonth % 20;
        const day = Number(pesel.slice(4, 6));
        const date = new Date(Date.UTC(year, month - 1, day));
        return month >= 1 && month <= 12 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
    }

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

    function calculatePrice(medications, promoCode = '') {
        const cents = list => list.reduce((sum, m) => sum + Math.round(m.price * 100) * m.quantity, 0);
        const subtotal = cents(medications);
        const eligible = cents(medications.filter(m => m.canDiscount));

        const tier = TIERS.find(t => eligible >= t.from * 100);
        const autoPercent = tier ? tier.percent : 0;
        const promoPercent = PROMO_CODES.get(promoCode) || 0;
        const percent = Math.max(autoPercent, promoPercent);
        const discount = Math.round(eligible * percent / 100);

        return {
            subtotal: subtotal / 100,
            eligible: eligible / 100,
            autoPercent,
            promoPercent,
            percent,
            discount: discount / 100,
            total: (subtotal - discount) / 100
        };
    }

    return { PROMO_CODES, LIMITS, VALIDITY_MS, isValidPesel, parseMedication, calculatePrice };
});
