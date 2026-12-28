let currentPres = null;
let promoCode = '';
let receipt = null;

document.getElementById('v-btn').addEventListener('click', verify);
document.getElementById('apply-promo-btn').addEventListener('click', applyPromo);
document.getElementById('buy-btn').addEventListener('click', finalizeTransaction);
document.getElementById('print-btn').addEventListener('click', () => window.print());
document.getElementById('med-list').addEventListener('change', updateSummary);
window.addEventListener('mediflow:langchange', () => {
    if (currentPres) {
        const checkedIndices = new Set(
            Array.from(document.querySelectorAll('.m-check:checked:not(:disabled)'))
                .map(c => parseInt(c.dataset.idx))
        );
        render(checkedIndices);
    }
});

function lookupErrorKey(status) {
    if (status === 429) return 'pharmacy.errTooMany';
    return status === 404 ? 'pharmacy.errNotFound' : 'ui.errServer';
}

async function verify() {
    const pesel = document.getElementById('v-pesel').value.trim();
    const pin = document.getElementById('v-pin').value.trim();
    if (!/^\d{11}$/.test(pesel) || !/^\d{4}$/.test(pin)) return UI.toast(I18N.t('pharmacy.errInvalidCreds'), 'warning');

    const btn = document.getElementById('v-btn');
    btn.disabled = true;
    btn.innerText = I18N.t('pharmacy.searching');

    try {
        const res = await UI.api('/api/prescriptions/lookup', {
            method: 'POST',
            body: JSON.stringify({ pesel, pin })
        });
        if (!res.ok) throw new Error(I18N.t(lookupErrorKey(res.status)));
        
        currentPres = await res.json();
        document.getElementById('content').classList.remove('hidden');
        promoCode = '';
        receipt = null;
        document.getElementById('promo-input').value = '';
        render();
        
        document.getElementById('content').scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
        currentPres = null;
        UI.toast(err instanceof TypeError ? I18N.t('ui.errServer') : err.message, 'error');
        document.getElementById('content').classList.add('hidden');
    } finally {
        btn.disabled = false;
        btn.innerText = I18N.t('pharmacy.fetchBtn');
    }
}

function render(checkedIndices = null) {
    const list = document.getElementById('med-list');
    const allDone = currentPres.medications.every(m => m.status === 'done');
    const closed = allDone || currentPres.expired;

    document.getElementById('pres-banner')?.remove();
    if (closed) {
        const prefix = allDone ? 'pharmacy.allDone' : 'pharmacy.expired';
        const colors = allDone
            ? 'background:#f0fdf4;border:2px solid #22c55e;color:#15803d;'
            : 'background:#fffbeb;border:2px solid #f59e0b;color:#b45309;';
        const banner = document.createElement('div');
        banner.id = 'pres-banner';
        banner.style.cssText = `${colors}border-radius:10px;padding:18px 24px;margin-bottom:16px;display:flex;align-items:center;gap:14px;font-weight:700;`;
        banner.innerHTML = `<span style="font-size:1.8rem;">${allDone ? '✅' : '⏰'}</span><div><div>${I18N.t(`${prefix}Title`)}</div><div style="font-weight:500;font-size:0.85rem;margin-top:2px;">${I18N.t(`${prefix}Desc`)}</div></div>`;
        list.parentElement.insertBefore(banner, list);
    }
    document.getElementById('buy-btn').disabled = closed;
    document.getElementById('buy-btn').style.opacity = closed ? '0.5' : '1';

    list.innerHTML = currentPres.medications.map((m, i) => `
        <div class="list-item ${receipt && !receipt.indices.includes(i) ? 'no-print' : ''}" style="${m.status === 'done' ? 'background: #f1f5f9; opacity: 0.7;' : ''}">
            <div style="display: flex; gap: 16px; align-items: center; flex: 1;">
                <input type="checkbox" id="m-check-${i}" class="m-check" data-idx="${i}" 
                       ${m.status === 'done' ? 'checked disabled' : currentPres.expired ? 'disabled' : (checkedIndices && checkedIndices.has(i) ? 'checked' : '')} 
                       style="width: 22px; height: 22px; cursor: pointer; accent-color: var(--primary);">
                <label for="m-check-${i}" style="cursor: pointer; flex: 1;">
                    <div style="font-weight: 700; ${m.status === 'done' ? 'text-decoration: line-through; color: var(--text-muted);' : ''}">
                        ${UI.escapeHtml(m.name)} ${m.canDiscount ? `<span class="discount-badge">${I18N.t('badge.refundable')}</span>` : ''}
                    </div>
                    <div style="font-size: 0.85rem; color: var(--text-muted);">${UI.escapeHtml(m.dosage)} • ${m.quantity} ${I18N.t('unit.pack')} • ${m.price.toFixed(2)} PLN</div>
                </label>
            </div>
            <div style="text-align: right;">
                <span style="font-size: 0.7rem; font-weight: 800; padding: 4px 8px; border-radius: 4px; border: 1px solid ${m.status === 'done' ? 'var(--secondary)' : 'var(--accent)'}; color: ${m.status === 'done' ? 'var(--secondary)' : 'var(--accent)'}; text-transform: uppercase;">
                    ${m.status === 'done' ? I18N.t('pharmacy.statusDone') : I18N.t('pharmacy.statusPending')}
                </span>
            </div>
        </div>
    `).join('');

    updateSummary();
}

function updateSummary() {
    const checks = document.querySelectorAll('.m-check:checked:not(:disabled)');
    const selected = Array.from(checks).map(c => currentPres.medications[parseInt(c.dataset.idx)]);

    // Po sprzedaży pokazujemy kwoty z serwera, dopóki nie zaczyna się kolejne zaznaczanie.
    const showReceipt = Boolean(receipt) && selected.length === 0;
    const price = MediFlow.calculatePrice(selected, promoCode);
    const { eligible, autoPercent, promoPercent } = price;
    const { subtotal, percent, discount, total } = showReceipt ? receipt : price;

    document.getElementById('s-subtotal').innerText = subtotal.toFixed(2) + " PLN";
    document.getElementById('s-perc').innerText = `(${percent}%)`;
    document.getElementById('s-disc').innerText = `-${discount.toFixed(2)} PLN`;
    document.getElementById('s-total').innerText = total.toFixed(2) + " PLN";
    document.getElementById('receipt-date').innerText = receipt ? UI.formatDate(receipt.date, true) : '';
    document.getElementById('print-btn').style.display = showReceipt ? 'block' : 'none';

    const bar = document.getElementById('p-bar');
    bar.style.width = Math.min((eligible / 1000) * 100, 100) + '%';

    const tip = document.getElementById('promo-tip');
    if (selected.length === 0) {
        tip.innerText = I18N.t('pharmacy.tipSelect');
        tip.style.background = "#f8fafc";
        tip.style.color = "var(--text-muted)";
    } else if (eligible === 0) {
        tip.innerText = I18N.t('pharmacy.tipNotEligible');
        tip.style.background = "#fff1f2";
        tip.style.color = "#be123c";
    } else if (promoPercent > 0) {
        const key = promoPercent >= autoPercent ? 'pharmacy.tipPromoActive' : 'pharmacy.tipAutoBetter';
        tip.innerText = I18N.t(key, { code: promoCode, bonus: promoPercent, auto: autoPercent });
        tip.style.background = "#f0fdf4";
        tip.style.color = "var(--secondary)";
    } else {
        if (eligible < 200) {
            tip.innerText = I18N.t('pharmacy.tipTier1', { amount: (200 - eligible).toFixed(2) });
            tip.style.background = "#fffbeb";
            tip.style.color = "#b45309";
        } else if (eligible < 500) {
            tip.innerText = I18N.t('pharmacy.tipTier2', { amount: (500 - eligible).toFixed(2) });
            tip.style.background = "#f0fdf4";
            tip.style.color = "var(--secondary)";
        } else if (eligible < 1000) {
            tip.innerText = I18N.t('pharmacy.tipTier3', { amount: (1000 - eligible).toFixed(2) });
            tip.style.background = "#f0fdf4";
            tip.style.color = "var(--secondary)";
        } else {
            tip.innerText = I18N.t('pharmacy.tipMax');
            tip.style.background = "#f0fdf4";
            tip.style.color = "var(--secondary)";
        }
    }
}

function applyPromo() {
    const val = document.getElementById('promo-input').value.trim().toUpperCase();
    if (MediFlow.PROMO_CODES.has(val)) {
        promoCode = val;
        if (currentPres) updateSummary();
        UI.toast(I18N.t('pharmacy.promoApplied', { code: val, bonus: MediFlow.PROMO_CODES.get(val) }), 'success');
    } else if (val === "") {
        UI.toast(I18N.t('pharmacy.promoEmpty'), 'warning');
    } else {
        UI.toast(I18N.t('pharmacy.promoInvalid', { code: val }), 'error');
    }
}

async function finalizeTransaction() {
    const checks = document.querySelectorAll('.m-check:checked:not(:disabled)');
    const indices = Array.from(checks).map(c => parseInt(c.dataset.idx));
    
    if (indices.length === 0) return UI.toast(I18N.t('pharmacy.errSelectMed'), 'warning');

    const confirmed = await UI.confirm({
        message: I18N.t('pharmacy.confirmFinalize'),
        confirmText: I18N.t('ui.dispenseConfirmBtn')
    });
    if (!confirmed) return;

    let sold = false;
    const btn = document.getElementById('buy-btn');
    btn.disabled = true;
    btn.innerText = I18N.t('pharmacy.processing');

    try {
        const res = await UI.api('/api/prescriptions/buy', {
            method: 'POST',
            body: JSON.stringify({
                pesel: currentPres.pesel,
                pin: currentPres.pin,
                indices,
                promoCode
            })
        });
        if (!res.ok) {
            UI.toast(I18N.t(res.status === 409 ? 'pharmacy.errConflict' : 'pharmacy.errFinalize'), 'error');
            return;
        }

        const data = await res.json();
        receipt = data.receipt;
        sold = true;
        currentPres.medications = data.medications;
        currentPres.status = data.status;
        UI.toast(I18N.t('pharmacy.successFinalize'), 'success');
    } catch (err) {
        UI.toast(I18N.t('pharmacy.errFinalize'), 'error');
    } finally {
        btn.innerText = I18N.t('pharmacy.buyBtn');
        render(new Set(sold ? [] : indices));
    }
}
