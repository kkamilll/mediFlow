(function () {
    const api = createDemoApi({ data: localStorage, session: sessionStorage });

    // Pełna wersja sprawdza dostęp do stron na serwerze, tutaj robi to przeglądarka.
    const page = location.pathname.split('/').pop().replace(/\.html$/, '');
    const pageRole = { doctor: 'doctor', pharmacy: 'pharmacist', admin: 'admin' }[page];
    if (pageRole && api.getRole() !== pageRole) location.replace(`login.html?role=${pageRole}`);

    const realFetch = window.fetch.bind(window);
    window.fetch = async (url, options = {}) => {
        if (typeof url !== 'string' || !url.startsWith('/api/')) return realFetch(url, options);
        const { status, body } = await api.handle(options.method || 'GET', url, options.body ? JSON.parse(options.body) : {});
        return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    };

    const TEXTS = {
        pl: {
            notice: 'Wersja demo. Nie wpisuj prawdziwych danych, wszystko zostaje tylko w tej przeglądarce.',
            reset: 'Przywróć dane przykładowe',
            login: 'Hasła demo: lekarz <b>lekarz123</b>, farmaceuta <b>farmaceuta123</b>, administrator <b>admin123</b>',
            doctor: 'Przykładowy PESEL: <b>44051401359</b>',
            pharmacy: 'Przykładowa recepta: PESEL <b>44051401359</b>, PIN <b>1234</b>. Kod rabatowy: <b>RABAT20</b>'
        },
        en: {
            notice: 'Demo version. Do not enter real data, everything stays in this browser only.',
            reset: 'Restore sample data',
            login: 'Demo passwords: doctor <b>lekarz123</b>, pharmacist <b>farmaceuta123</b>, admin <b>admin123</b>',
            doctor: 'Sample PESEL: <b>44051401359</b>',
            pharmacy: 'Sample prescription: PESEL <b>44051401359</b>, PIN <b>1234</b>. Promo code: <b>RABAT20</b>'
        }
    };

    const bar = document.createElement('div');
    bar.className = 'demo-bar';
    const notice = document.createElement('span');
    const hint = document.createElement('span');
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.addEventListener('click', () => {
        api.reset();
        location.reload();
    });
    bar.append(notice, hint, reset);
    document.body.prepend(bar);

    function translate() {
        const texts = TEXTS[I18N.lang];
        notice.textContent = texts.notice;
        reset.textContent = texts.reset;
        hint.innerHTML = Object.hasOwn(texts, page) ? texts[page] : '';
        hint.hidden = !hint.innerHTML;
    }
    window.addEventListener('mediflow:langchange', translate);
    translate();
})();
