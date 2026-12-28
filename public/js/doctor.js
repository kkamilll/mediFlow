let medications = [];
let issued = null;

document.getElementById('add-med-btn').addEventListener('click', addMed);
document.getElementById('save-btn').addEventListener('click', savePrescription);
document.getElementById('issue-another-btn').addEventListener('click', () => location.reload());
document.getElementById('print-pres-btn').addEventListener('click', () => window.print());
document.getElementById('med-items').addEventListener('click', e => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    medications.splice(Number(btn.dataset.remove), 1);
    renderMeds();
});
window.addEventListener('mediflow:langchange', () => {
    renderMeds();
    if (issued) renderIssued();
});

function addMed() {
    const name = document.getElementById('med-name').value.trim();
    const qty = Number(document.getElementById('med-qty').value);
    const price = parseFloat(document.getElementById('med-price').value);
    const dosage = document.getElementById('med-dosage').value.trim();
    const promo = document.getElementById('med-promo').checked;

    if (!name) { UI.toast(I18N.t('doctor.errName'), 'warning'); return; }
    if (!Number.isInteger(qty) || qty < 1 || qty > 100) { UI.toast(I18N.t('doctor.errQty'), 'warning'); return; }
    if (isNaN(price) || price < 0.01 || price > 100000) { UI.toast(I18N.t('doctor.errPrice'), 'warning'); return; }
    if (!dosage) { UI.toast(I18N.t('doctor.errDosage'), 'warning'); return; }

    if (medications.length >= 20) { UI.toast(I18N.t('doctor.errTooMany'), 'warning'); return; }

    medications.push({ name, quantity: qty, price, dosage, canDiscount: promo });
    renderMeds();

    document.getElementById('med-name').value = '';
    document.getElementById('med-price').value = '';
    document.getElementById('med-dosage').value = '';
    document.getElementById('med-qty').value = '1';
    document.getElementById('med-name').focus();
}

function renderMeds() {
    const container = document.getElementById('med-items');
    const empty = document.getElementById('empty-msg');
    
    if (medications.length > 0) {
        empty.classList.add('hidden');
    } else {
        empty.classList.remove('hidden');
    }

    container.innerHTML = medications.map((m, i) => `
        <div class="list-item animate-in" style="animation-delay: ${i * 0.05}s">
            <div style="flex: 1;">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-weight: 700; color: var(--text);">${UI.escapeHtml(m.name)}</span>
                    ${m.canDiscount ? `<span class="discount-badge">${I18N.t('badge.refundable')}</span>` : ''}
                </div>
                <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 4px;">
                    ${UI.escapeHtml(m.dosage)} • ${m.quantity} ${I18N.t('unit.pack')} • <strong>${m.price.toFixed(2)} PLN</strong>
                </div>
            </div>
            <button class="btn btn-danger" style="width: auto; padding: 6px 12px; font-size: 0.75rem;" data-remove="${i}">${I18N.t('doctor.removeBtn')}</button>
        </div>
    `).join('');
}

function renderIssued() {
    const meds = issued.medications
        .map(m => `<li>${UI.escapeHtml(m.name)}, ${UI.escapeHtml(m.dosage)}, ${m.quantity} ${I18N.t('unit.pack')}</li>`)
        .join('');
    document.getElementById('issued-details').innerHTML = `
        <div><strong>PESEL:</strong> ${UI.escapeHtml(issued.pesel)}</div>
        <div><strong>${I18N.t('pres.validUntil')}:</strong> ${UI.formatDate(issued.expiresAt)}</div>
        <ul style="margin: 8px 0 0 20px;">${meds}</ul>
    `;
}

async function savePrescription() {
    const peselInput = document.getElementById('pesel');
    const pesel = peselInput.value.trim();
    const peselError = document.getElementById('pesel-error');
    
    if (!mediFlow.isValidPesel(pesel)) {
        peselInput.classList.add('invalid');
        peselError.style.display = 'block';
        return;
    }
    peselInput.classList.remove('invalid');
    peselError.style.display = 'none';

    if (medications.length === 0) {
        UI.toast(I18N.t('doctor.errNoMeds'), 'warning');
        return;
    }

    const btn = document.getElementById('save-btn');
    btn.disabled = true;
    btn.innerText = I18N.t('doctor.saving');

    try {
        const res = await UI.api('/api/prescriptions', {
            method: 'POST',
            body: JSON.stringify({ pesel, medications })
        });
        
        if (!res.ok) throw new Error("Server error");
        
        issued = await res.json();
        renderIssued();
        document.getElementById('final-pin').innerText = issued.pin;
        document.getElementById('result-overlay').classList.remove('hidden');
    } catch (err) {
        UI.toast(I18N.t('doctor.errServer'), 'error');
    } finally {
        btn.disabled = false;
        btn.innerText = I18N.t('doctor.saveBtn');
    }
}
