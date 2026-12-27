# MediFlow

Aplikacja do wystawiania i realizacji e-recept. Projekt na przedmiot *Organizacja usług komercyjnych w Internecie* na Politechnice Poznańskiej.

![Podgląd aplikacji MediFlow](docs/preview.jpg)

## Funkcje

- **Lekarz (`doctor.html`):** wystawianie e-recept z kontrolą numeru PESEL, leki z dawkowaniem i refundacją, 4-cyfrowy PIN
- **Farmaceuta (`pharmacy.html`):** wyszukiwanie po PESEL i PIN, pełna lub częściowa realizacja, paragon
- **Administrator (`admin.html`):** statystyki na żywo, lista recept z filtrami, usuwanie
- **Rabaty na leki refundowane:** 5% od 200 zł, 15% od 500 zł, 25% od 1000 zł albo kody `MEDI10` i `RABAT20`; liczy się wyższy
- **Języki:** polski i angielski

## Uruchomienie

Wymaga Node.js 18 lub nowszego oraz MongoDB (lokalnie lub Atlas).

```bash
npm install
npm start    # http://localhost:3000
```

| Komenda | Opis |
| --- | --- |
| `npm run dev` | Uruchomienie z restartem po zmianach |
| `npm run win-start`, `npm run win-dev` | To samo w Windows, ze zwolnieniem portu 3000 |

## Konfiguracja

Skopiuj [`.env.example`](.env.example) do `.env`.

| Zmienna | Domyślnie | Opis |
| --- | --- | --- |
| `PORT` | `3000` | Port serwera |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/mediflow` | Adres bazy |

## Budowa

Node.js, Express, MongoDB (Mongoose), interfejs w HTML, CSS i JavaScript.

```
server/   API i modele danych
public/   strony lekarza, farmaceuty i administratora
docs/     opis API
```

Endpointy: [docs/api.md](docs/api.md).

## Autor i licencja

[Kamil](https://github.com/kkamilll). Licencja [MIT](LICENSE).
