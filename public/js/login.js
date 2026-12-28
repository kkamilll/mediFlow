const PAGES = { doctor: 'doctor.html', pharmacist: 'pharmacy.html', admin: 'admin.html' };

const roleSelect = document.getElementById('login-role');
const requestedRole = new URLSearchParams(location.search).get('role');
if (Object.hasOwn(PAGES, requestedRole)) roleSelect.value = requestedRole;

document.getElementById('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const password = document.getElementById('login-password');
    const btn = document.getElementById('login-btn');
    btn.disabled = true;

    try {
        const res = await fetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: roleSelect.value, password: password.value })
        });
        if (res.ok) {
            location.href = PAGES[roleSelect.value];
            return;
        }
        const key = { 401: 'login.errInvalid', 429: 'login.errTooMany' }[res.status] || 'ui.errServer';
        UI.toast(I18N.t(key), 'error');
        password.select();
    } catch {
        UI.toast(I18N.t('ui.errServer'), 'error');
    } finally {
        btn.disabled = false;
    }
});
