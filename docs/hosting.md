# Hosting

| | GitHub Pages (demo) | Serwer |
| --- | --- | --- |
| Dane | w przeglądarce, na jednym urządzeniu | wspólne, w MongoDB |
| Logowanie i blokady | tylko pokazowe | tak |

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
