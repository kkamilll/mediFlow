let allPrescriptions = [];
let currentFilter = 'all';

const esc = str => UI.escapeHtml(str);

const statusOf = p => (p.expired ? 'expired' : p.status);
const STATUS_KEYS = { active: 'admin.statusActive', used: 'admin.statusUsed', expired: 'admin.statusExpired' };
const salesTotal = p => (p.sales || []).reduce((sum, s) => sum + s.total, 0);

function getFiltered() {
    const query = document.getElementById('admin-search').value.trim().toLowerCase();

    return allPrescriptions.filter(p => {
        if (currentFilter !== 'all' && statusOf(p) !== currentFilter) return false;
        if (!query) return true;
        const inPesel = (p.pesel || '').includes(query);
        const inPin = (p.pin || '').includes(query);
        const inMeds = (p.medications || []).some(m => (m.name || '').toLowerCase().includes(query));
        return inPesel || inPin || inMeds;
    });
}

function renderPrescriptions() {
    const container = document.getElementById('admin-prescriptions');
    const filtered = getFiltered();

    if (filtered.length === 0) {
        container.innerHTML = `<div class="admin-empty">${I18N.t('admin.empty')}</div>`;
        return;
    }

    container.innerHTML = filtered.map(p => {
        const status = statusOf(p);
        const sold = salesTotal(p);

        const medsHtml = (p.medications || []).map(m => {
            const done = m.status === 'done';
            const medStatusColor = done ? 'var(--secondary)' : 'var(--accent)';
            const medStatusLabel = done ? I18N.t('pharmacy.statusDone') : I18N.t('pharmacy.statusPending');
            return `
                <div class="pres-med-line">
                    <span>
                        <strong style="${done ? 'text-decoration: line-through; color: var(--text-muted);' : ''}">${esc(m.name)}</strong>
                        ${m.canDiscount ? `<span class="discount-badge">${I18N.t('badge.refundable')}</span>` : ''}
                        <span style="color: var(--text-muted);">• ${esc(m.dosage)} • ${m.quantity} ${I18N.t('unit.pack')} • ${Number(m.price).toFixed(2)} PLN</span>
                    </span>
                    <span style="font-size: 0.7rem; font-weight: 800; color: ${medStatusColor}; text-transform: uppercase;">${medStatusLabel}</span>
                </div>
            `;
        }).join('');

        return `
            <div class="pres-row">
                <div class="pres-row-head">
                    <div class="pres-meta">
                        <span><strong>PESEL:</strong> ${esc(p.pesel)}</span>
                        <span class="pin-pill">PIN: ${esc(p.pin)}</span>
                        <span class="status-pill status-pill-${status}">${I18N.t(STATUS_KEYS[status])}</span>
                        <span style="font-size: 0.78rem; color: var(--text-muted);">${UI.formatDate(p.createdAt, true)} • ${I18N.t('pres.validUntil')}: ${UI.formatDate(p.expiresAt)}</span>
                        ${sold ? `<span style="font-size: 0.78rem; font-weight: 700;">${sold.toFixed(2)} PLN</span>` : ''}
                    </div>
                    <button type="button" class="btn btn-danger"
                        style="width: auto; padding: 6px 12px; font-size: 0.75rem;"
                        data-delete="${esc(p._id)}">
                        ${I18N.t('admin.deleteOne')}
                    </button>
                </div>
                <div class="pres-meds">${medsHtml}</div>
            </div>
        `;
    }).join('');
}

async function loadStats(manual = false) {
    const btn = document.getElementById('refresh-btn');
    if (manual) { btn.style.animation = 'spin 0.6s linear'; setTimeout(() => btn.style.animation = '', 700); }
    try {
        const res = await UI.api('/api/prescriptions');
        if (!res.ok) throw new Error('Failed');
        allPrescriptions = await res.json();

        const activeCount = allPrescriptions.filter(p => statusOf(p) === 'active').length;
        const usedCount = allPrescriptions.filter(p => p.status === 'used').length;

        document.getElementById('stat-active').innerText = activeCount;
        document.getElementById('stat-used').innerText = usedCount;
        document.getElementById('stat-expired').innerText = allPrescriptions.filter(p => p.expired).length;
        document.getElementById('stat-sales').innerText =
            allPrescriptions.reduce((sum, p) => sum + salesTotal(p), 0).toFixed(2) + ' PLN';
        const now = new Date();
        document.getElementById('last-updated').innerText =
            `(${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')})`;

        renderPrescriptions();
    } catch {
        document.getElementById('stat-active').innerText = '?';
        document.getElementById('stat-used').innerText = '?';
        document.getElementById('stat-expired').innerText = '?';
        document.getElementById('stat-sales').innerText = '?';
        if (manual) UI.toast(I18N.t('admin.loadError'), 'error');
    }
}

async function deleteOne(id) {
    const { pesel, pin } = allPrescriptions.find(p => p._id === id);
    const confirmed = await UI.confirm({
        message: I18N.t('admin.deleteOneConfirm', { pesel, pin }),
        confirmText: I18N.t('ui.deleteConfirmBtn'),
        danger: true
    });
    if (!confirmed) return;

    try {
        const res = await UI.api(`/api/prescriptions/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed');
        UI.toast(I18N.t('admin.deleteOneSuccess'), 'success');
        loadStats();
    } catch {
        UI.toast(I18N.t('admin.deleteOneError'), 'error');
    }
}

async function clearUsed() {
    const usedCount = document.getElementById('stat-used').innerText;
    if (usedCount === '0' || usedCount === '-' || usedCount === '?') {
        return UI.toast(I18N.t('index.noUsedAlert'), 'info');
    }
    const confirmed = await UI.confirm({
        message: I18N.t('index.clearConfirm', { count: usedCount }),
        confirmText: I18N.t('ui.deleteConfirmBtn'),
        danger: true
    });
    if (!confirmed) return;

    const btn = document.getElementById('clear-btn');
    btn.disabled = true;
    btn.innerText = I18N.t('index.deleting');

    try {
        const res = await UI.api('/api/prescriptions/used', { method: 'DELETE' });
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        UI.toast(I18N.t('index.clearSuccess', { count: data.deleted }), 'success');
        loadStats();
    } catch {
        UI.toast(I18N.t('index.clearError'), 'error');
    } finally {
        btn.disabled = false;
        btn.textContent = I18N.t('index.clearBtn');
    }
}

// Komórka zaczynająca się od =, +, - lub @ zostałaby w Excelu wykonana jako formuła.
function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s]*[=+\-@]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
}

function exportCsv() {
    const rows = getFiltered();
    if (rows.length === 0) return UI.toast(I18N.t('admin.empty'), 'info');

    const header = ['csv.issued', 'pres.validUntil', 'csv.pesel', 'csv.status', 'csv.meds', 'csv.sales'].map(k => I18N.t(k));
    const lines = rows.map(p => [
        UI.formatDate(p.createdAt, true),
        UI.formatDate(p.expiresAt),
        `${p.pesel.slice(0, 2)}*******${p.pesel.slice(-2)}`,
        I18N.t(STATUS_KEYS[statusOf(p)]),
        p.medications.map(m => `${m.name} x${m.quantity}`).join(', '),
        salesTotal(p).toFixed(2).replace('.', I18N.lang === 'pl' ? ',' : '.')
    ]);

    const csv = '\uFEFF' + [header, ...lines].map(row => row.map(csvCell).join(';')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `mediflow-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

document.getElementById('refresh-btn').addEventListener('click', () => loadStats(true));
document.getElementById('clear-btn').addEventListener('click', clearUsed);
document.getElementById('export-btn').addEventListener('click', exportCsv);
document.getElementById('admin-prescriptions').addEventListener('click', e => {
    const btn = e.target.closest('[data-delete]');
    if (btn) deleteOne(btn.dataset.delete);
});

document.querySelectorAll('.filter-tab').forEach(tab => {
    tab.addEventListener('click', () => {
        currentFilter = tab.dataset.filter;
        document.querySelectorAll('.filter-tab').forEach(t => t.classList.toggle('active', t === tab));
        renderPrescriptions();
    });
});

document.getElementById('admin-search').addEventListener('input', renderPrescriptions);
window.addEventListener('mediflow:langchange', renderPrescriptions);

loadStats();
setInterval(() => loadStats(), 15000);
