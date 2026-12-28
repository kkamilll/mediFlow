# API

Zapytania `POST` przyjmują JSON. Sesja jest w ciasteczku HttpOnly ustawianym przy logowaniu.

| Metoda | Endpoint | Rola | Opis |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/login` | brak | Logowanie: `role` (`doctor`, `pharmacist`, `admin`) i `password` |
| `POST` | `/api/logout` | brak | Wylogowanie |
| `POST` | `/api/prescriptions` | lekarz | Wystawienie recepty (`pesel`, `medications`) i zwrot kodu PIN |
| `POST` | `/api/prescriptions/lookup` | farmaceuta | Pobranie recepty po `pesel` i `pin` |
| `POST` | `/api/prescriptions/buy` | farmaceuta | Realizacja leków (`pesel`, `pin`, `indices`, opcjonalnie `promoCode`) i zwrot paragonu |
| `GET` | `/api/prescriptions` | administrator | Lista wszystkich recept |
| `GET` | `/api/prescriptions/stats/active` | administrator | Liczba ważnych, niezrealizowanych recept |
| `GET` | `/api/prescriptions/stats/used` | administrator | Liczba zrealizowanych recept |
| `DELETE` | `/api/prescriptions/used` | administrator | Usunięcie wszystkich zrealizowanych recept |
| `DELETE` | `/api/prescriptions/:id` | administrator | Usunięcie pojedynczej recepty |

Błędy mają postać `{ "error": "opis" }`: `400` błędne dane, `401` brak logowania, `403` zła rola, `404` brak recepty, `409` recepta wygasła lub lek już wydany, `429` za dużo prób.
