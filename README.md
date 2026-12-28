# mediFlow

[![CI](https://github.com/kkamilll/mediFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/kkamilll/mediFlow/actions/workflows/ci.yml)

Aplikacja do wystawiania i realizacji e-recept. Projekt na przedmiot *Organizacja usług komercyjnych w Internecie* na Politechnice Poznańskiej.

**[Demo w przeglądarce](https://kkamilll.github.io/mediFlow/)** (dane tylko w Twojej przeglądarce, hasła są na ekranie logowania)

![Podgląd aplikacji mediFlow](docs/preview.jpg)

## Funkcje

- **Lekarz (`doctor.html`):** wystawianie e-recept z kontrolą numeru PESEL, leki z dawkowaniem i refundacją, 4-cyfrowy PIN, wydruk dla pacjenta
- **Farmaceuta (`pharmacy.html`):** wyszukiwanie po PESEL i PIN, pełna lub częściowa realizacja, paragon
- **Administrator (`admin.html`):** statystyki i sprzedaż, lista recept z filtrami, eksport CSV, usuwanie
- **Ważność:** recepta wygasa po 30 dniach
- **Rabaty na leki refundowane:** 5% od 200 zł, 15% od 500 zł, 25% od 1000 zł albo kody `MEDI10` i `RABAT20`; liczy się wyższy
- **Języki:** polski i angielski

## Uruchomienie

Wymaga Node.js 20.19 lub nowszego oraz MongoDB (lokalnie lub Atlas).

```bash
npm install
npm start    # http://localhost:3000
```

| Komenda | Opis |
| --- | --- |
| `npm run dev` | Uruchomienie z restartem po zmianach |
| `npm run win-start`, `npm run win-dev` | To samo w Windows, ze zwolnieniem portu 3000 |
| `npm test` | Testy API i bezpieczeństwa (wymagają lokalnej MongoDB) |
| `npm run build:demo` | Wersja demo bez serwera w `dist/` |

| Konto demo (tylko lokalnie) | Hasło |
| --- | --- |
| Lekarz | `lekarz123` |
| Farmaceuta | `farmaceuta123` |
| Administrator | `admin123` |

## Konfiguracja

Skopiuj [`.env.example`](.env.example) do `.env`.

| Zmienna | Domyślnie | Opis |
| --- | --- | --- |
| `PORT`, `HOST` | `3000`, `127.0.0.1` | Port i adres nasłuchu |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/mediflow` | Adres bazy |
| `DOCTOR_PASSWORD`, `PHARMACIST_PASSWORD`, `ADMIN_PASSWORD` | konta demo | Hasła ról, na serwerze wymagane (min. 12 znaków) |
| `NODE_ENV` | | `production` na serwerze z HTTPS |
| `TRUST_PROXY` | | `1` tylko za zewnętrznym proxy |

## Hosting

| | GitHub Pages (demo) | Serwer |
| --- | --- | --- |
| Dane | w przeglądarce, na jednym urządzeniu | wspólne, w MongoDB |
| Logowanie i blokady | tylko pokazowe | tak |

**GitHub Pages:** w repozytorium ustaw Settings → Pages → Source: **GitHub Actions**. Każdy push do `main` publikuje nową wersję.

**Render + MongoDB Atlas:**

1. W Atlas utwórz bazę i użytkownika, a w Network Access zezwól na połączenia z Rendera.
2. W Render dodaj Web Service z tego repozytorium: build `npm ci`, start `npm start`.
3. Ustaw zmienne: `HOST=0.0.0.0`, `NODE_ENV=production`, `TRUST_PROXY=1`, `MONGO_URI` i trzy hasła ról. `PORT` ustawia Render.

Na innym serwerze zmienne są te same, a aplikacja musi działać za reverse proxy z HTTPS, bo bez niego logowanie nie zadziała.

## Bezpieczeństwo

Role z osobnymi hasłami, sesje w ciasteczkach HttpOnly, blokada po 10 błędnych logowaniach i 5 błędnych kodach PIN, walidacja danych i ceny liczone na serwerze, nagłówki CSP. To projekt edukacyjny, nie wprowadzaj do niego prawdziwych danych pacjentów.

## Budowa

Node.js, Express, MongoDB (Mongoose), interfejs w HTML, CSS i JavaScript.

```
core/     operacje na receptach, wspólne dla serwera i demo
server/   serwer, logowanie i zapis w MongoDB
public/   strony lekarza, farmaceuty i administratora
demo/     zapis w przeglądarce, dla GitHub Pages
test/     testy (node:test)
docs/     opis API
```

Endpointy: [docs/api.md](docs/api.md). Plany rozwoju: [TODO.md](TODO.md).

## Autor i licencja

[Kamil](https://github.com/kkamilll). Licencja [MIT](LICENSE).
