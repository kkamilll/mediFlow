# API

| Metoda | Endpoint | Opis |
| :--- | :--- | :--- |
| `GET` | `/api/prescriptions` | Lista wszystkich recept |
| `POST` | `/api/prescriptions` | Wystawienie recepty i zwrot kodu PIN |
| `GET` | `/api/prescriptions/:pesel/:pin` | Pobranie recepty po PESEL i PIN |
| `POST` | `/api/prescriptions/buy` | Realizacja wybranych leków |
| `GET` | `/api/prescriptions/stats/active` | Liczba aktywnych recept |
| `GET` | `/api/prescriptions/stats/used` | Liczba zrealizowanych recept |
| `DELETE` | `/api/prescriptions/used` | Usunięcie wszystkich zrealizowanych recept |
| `DELETE` | `/api/prescriptions/:id` | Usunięcie pojedynczej recepty |
