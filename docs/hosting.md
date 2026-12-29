# Hosting

## Porównanie

| | GitHub Pages (demo) | Na komputerze (teraz) | Własny serwer (VPS) | Render |
| --- | --- | --- | --- | --- |
| Baza | w przeglądarce | MongoDB | MongoDB na serwerze albo Atlas | MongoDB Atlas |
| Gdzie są dane | localStorage, tylko na tym urządzeniu | baza `mediflow` w lokalnym MongoDB | adres w `MONGO_URI` | adres w `MONGO_URI` |
| Logowanie i blokady | tylko pokazowe | tak | tak | tak |
| HTTPS | jest | niepotrzebny | Caddy lub Nginx | jest |
| Zmiany w kodzie | nie | nie | nie | nie |

Aplikacja nie zapisuje danych w plikach, więc hosting nie potrzebuje trwałego dysku.

## GitHub Pages

W repozytorium ustaw Settings → Pages → Source: **GitHub Actions**. Każdy push do `main` publikuje nową wersję.

## Render + MongoDB Atlas

1. W Atlas utwórz bazę i użytkownika, a w Network Access zezwól na połączenia z Rendera.
2. W Render dodaj Web Service z tego repozytorium: build `npm ci`, start `npm start`.
3. Ustaw zmienne: `HOST=0.0.0.0`, `NODE_ENV=production`, `TRUST_PROXY=1`, `MONGO_URI` i trzy hasła ról. `PORT` ustawia Render.

## Własny serwer

Zmienne są te same, a aplikacja musi działać za reverse proxy z HTTPS, bo bez niego logowanie nie zadziała.

## Kopie zapasowe

Aplikacja nie robi ich sama. Użyj `mongodump` i trzymaj kopie poza serwerem.
