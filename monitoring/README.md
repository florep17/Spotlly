# Monitoring i testy Spotlly

Uruchom Docker Desktop, a następnie wykonaj z głównego katalogu repozytorium.

```bash
docker compose -f api/docker-compose.yml up -d --build --wait
docker compose -f api/docker-compose.yml ps
curl -fsS http://localhost:8080/health
curl -fsS http://localhost:8080/metrics
curl -fsS http://localhost:8081/actuator/prometheus
```

Flyway zachowuje wersję `V3` migracji `sync_revision`. Migracja recenzji ma
osobny numer `V4`.

Crow loguje zakończone żądania `search` i `sync` z poziomem, statusem HTTP i czasem
obsługi. Błędy walidacji mają zdarzenie `validation_error`, a nieobsłużone wyjątki
`handler_exception` i ogólną odpowiedź `500`. Logi aplikacji pomijają dane zapytań i tokeny.
`/health` zwraca liczbę aktywnych miejsc w R-tree oraz liczniki żądań, błędów i błędów
serwera. Liczniki dotyczą `search` i `sync` i zaczynają się od zera po restarcie.

## Dashboard i alerty

- [Grafana — Spotlly Service Overview](http://localhost:3000/d/spotly-overview/spotlly-service-overview).
  Domyślny lokalny login to `admin`, z hasłem `spotly-local` przy pierwszym uruchomieniu.
  Hasło startowe można ustawić przez `GRAFANA_ADMIN_PASSWORD` przed utworzeniem wolumenu.
- [Prometheus — Targets](http://localhost:9090/targets) i [reguły alertów](http://localhost:9090/alerts).
- [Alertmanager](http://localhost:9093) pokazuje aktywne alerty. Lokalny odbiornik służy
  do demonstracji w UI, bez skonfigurowanego kanału powiadomień.

Reguły wykrywają niedostępność API lub Crow przez 15 s, ponad 5% odpowiedzi 5xx
lub latencję HTTP p95 ponad 1 s przez 30 s. Wskaźniki HTTP są liczone z ostatnich
pięciu minut.

Aby wypełnić wykresy i zobaczyć błąd walidacji, wykonaj kilka zapytań.

```bash
for i in {1..20}; do
  curl -fsS http://localhost:8080/api/v1/engine/spots/search > /dev/null
  curl -fsS http://localhost:8081/api/v1/spots/all > /dev/null
  sleep 1
done
curl -i 'http://localhost:8080/api/v1/engine/spots/search?latitude=91&longitude=19&radius_km=2'
docker compose -f api/docker-compose.yml logs --tail=20 search-engine
```

Na lokalnym stosie możesz zatrzymać Crow, zobaczyć `SearchEngineDown` w Alertmanagerze
i przywrócić usługę.

```bash
docker compose -f api/docker-compose.yml stop search-engine
sleep 25
curl -fsS http://localhost:9093/api/v2/alerts
docker compose -f api/docker-compose.yml up -d --wait search-engine
```

## Weryfikacja automatyczna

```bash
cmake -S searchEngine -B searchEngine/build
cmake --build searchEngine/build
ctest --test-dir searchEngine/build --output-on-failure

docker compose -f api/docker-compose.yml exec -T prometheus \
  promtool check config /etc/prometheus/prometheus.yml
docker compose -f api/docker-compose.yml exec -T prometheus \
  promtool test rules /etc/prometheus/spotly.rules.test.yml

npm --prefix tests/bdd ci
npm --prefix tests/bdd test
```

Cucumber wymaga Node.js 22.12+, 24 lub 26+, Docker Compose i uruchomionego lokalnego stosu.
Sprawdza `400`, `401`, `403` oraz odtworzenie miejsca z PostgreSQL po restarcie Crow.
Test tworzy lokalnych użytkowników i dezaktywuje stworzone miejsca po scenariuszu.
GoogleTest sprawdza zamianę wyjątku obsługi żądania Crow na `500` bez ujawniania szczegółów.

Scenariusz OAuth jest oznaczony jako `@oauth`. Klient aplikacji wysyła `id_token` na
`POST /api/v1/auth/oauth/google`. W tym stanie projektu Spring Boot nie ma obsługi
tego endpointu. Gdy API będzie je udostępniać, ustaw `SPOTLY_GOOGLE_ID_TOKEN`
na aktualny token konta testowego i uruchom `npm --prefix tests/bdd run test:oauth`.
