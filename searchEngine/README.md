# Silnik wyszukiwania Spotlly

Silnik C++20 Crow nasłuchuje na porcie `8080`. Spring Boot przesyła stan miejsca przez
`POST /api/v1/engine/spots/sync`. Indeks R-tree w pamięci obejmuje aktywne miejsca.

## Budowanie i testy

Wymagane są CMake, kompilator C++20, nagłówki Boost i standalone Asio.
Crow i GoogleTest pobiera CMake.

```sh
cmake -S searchEngine -B searchEngine/build
cmake --build searchEngine/build
ctest --test-dir searchEngine/build --output-on-failure
./searchEngine/build/spotly_search_engine
```

## Wyszukiwanie

`GET /api/v1/engine/spots/search` bez parametrów zwraca dotychczasową listę aktywnych miejsc.

| Parametr | Znaczenie |
| --- | --- |
| `latitude` | Szerokość geograficzna od −90 do 90 stopni. |
| `longitude` | Długość geograficzna od −180 do 180 stopni. |
| `radius_km` | Dodatni promień w kilometrach. Podaj go razem z obiema współrzędnymi. |
| `max_price` | Maksymalna cena za godzinę w PLN. Zero wybiera miejsca bezpłatne. |
| `vehicle_size` | Rozmiar pojazdu `COMPACT`, `SEDAN`, `SUV` albo `VAN`. Miejsce pasuje, jeśli obsługuje ten lub większy rozmiar. |
| `ev_charging` | `true` wybiera miejsca z ładowarką, a `false` miejsca bez ładowarki. |
| `max_height` | Dodatnia wysokość pojazdu w metrach. Miejsce musi mieć udokumentowany prześwit co najmniej tej wysokości. |

Filtry łączą się przez AND i działają również bez współrzędnych. Silnik pobiera kandydatów z
prostokąta wyznaczonego na podstawie promienia, a następnie oblicza odległość po łuku
wielkiego koła wzorem haversine. Prostokąt może przeciąć południk ±180° lub objąć biegun.

Każdy wynik zawiera `spot_id`, `latitude`, `longitude` i `hourly_rate`. Zapytania
geograficzne zwracają dodatkowo `distance_km`. Wyniki z promieniem lub filtrami są
sortowane malejąco według wyniku `100 − 15 × odległość_km − 3 × cena_za_godzinę`.
Bez współrzędnych sortowanie zależy od ceny. Przy remisie decydują kolejno mniejsza
odległość, niższa cena i identyfikator miejsca.

Brak dopasowań zwraca `200 OK` z `{"count":0,"spots":[]}`. Błędna wartość parametru
lub niepełne współrzędne z promieniem zwracają `400 Bad Request`.

Wyszukiwanie pracuje na spójnym stanie miejsc z chwili odczytu indeksu. Po przyjęciu dezaktywacji
nowe odczyty pomijają miejsce. Wyszukiwanie, które pobrało dane przed dezaktywacją,
może zakończyć się z poprzednim stanem. Duplikaty i starsze rewizje są obsługiwane
przez istniejącą synchronizację.

## Przykłady curl

Jeśli lokalny silnik jest pusty, dodaj przykładowe miejsce.

```sh
curl --fail-with-body -sS -X POST http://localhost:8080/api/v1/engine/spots/sync \
  -H 'Content-Type: application/json' \
  -d '{
    "spot_id": "demo-krakow",
    "revision": 1,
    "latitude": 50.06465,
    "longitude": 19.94498,
    "hourly_rate": 12.50,
    "max_vehicle_size": "SUV",
    "max_height_meters": 2.10,
    "has_ev_charging": true,
    "is_active": true
  }'
```

Szukaj w promieniu 2 km, z łącznym filtrowaniem po cenie, rozmiarze, ładowarce i prześwicie.

```sh
curl --fail-with-body -sS -G http://localhost:8080/api/v1/engine/spots/search \
  --data-urlencode 'latitude=50.06465' \
  --data-urlencode 'longitude=19.94498' \
  --data-urlencode 'radius_km=2' \
  --data-urlencode 'max_price=15' \
  --data-urlencode 'vehicle_size=SUV' \
  --data-urlencode 'ev_charging=true' \
  --data-urlencode 'max_height=2.05'
```

Sprawdź listę aktywnych miejsc oraz filtrowanie bez lokalizacji.

```sh
curl -sS http://localhost:8080/api/v1/engine/spots/search
curl -sS 'http://localhost:8080/api/v1/engine/spots/search?max_price=15&ev_charging=false'
```

Sprawdź odpowiedź `400` dla ujemnego promienia.

```sh
curl -i 'http://localhost:8080/api/v1/engine/spots/search?latitude=50&longitude=19&radius_km=-1'
```

## Integracja ze Spring Boot

Obecny zapis i synchronizacja działają z dotychczasowym kontraktem. Jeśli Spring Boot
ma udostępniać wyszukiwanie geograficzne aplikacji mobilnej, jego endpoint powinien
przekazać parametry do Crow i zachować kolejność wyników oraz `distance_km` przy
uzupełnianiu danych miejsc z PostgreSQL. Sprawdzenie aktualnej aktywności w bazie pozwoli
pominąć miejsca, których dezaktywacja jeszcze oczekuje na synchronizację.
