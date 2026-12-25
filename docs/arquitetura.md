# Arquitetura do microserviço (referência)

## Camadas

- **domain**: `WakeAlarm`, `Geofence` (Haversine), `GeoPoint` (`distanceMetersTo`), `AlarmArrived`. Sem dependência de framework.
- **application**: casos de uso `RegisterWakeAlarm`, `ListActiveWakeAlarms`, `ReportLocation`; controle de estado `ArrivalPauseState`; portas `ActiveWakeAlarmQuery`, `WakeAlarmRegistration`, `ArrivalOutbox`, `PendingArrivalEvents`.
- **adapters.in.web**: `WakeAlarmController`, `ReportLocationController`, `ServiceStateController`, DTOs, `ApiExceptionHandler`.
- **adapters.out.persistence**: entidades JPA + repositórios + adaptadores (SQLite). Outbox transacional.
- **adapters.out.messaging**: `KafkaArrivalPublisher` (agendado, lê outbox e publica; respeita a pausa).
- **config**: `ClockConfiguration`, `OpenApiConfiguration`.

## Garantias

- **Disparo único**: `triggerIfActive` atualiza somente quando `status=ACTIVE` e retorna contagem; só então grava o evento na outbox (mesma transação).
- **Pausa na chegada**: `ArrivalPauseState.pauseOnArrival` registra `pausedAt` e suspende `KafkaArrivalPublisher`, evitando chamadas/erros repetidos quando não há broker. Se a publicação falhar, `pauseOnPublishFailure` também pausa com timestamp.
- **Reativação por deslocamento**: cada `POST /api/v1/location-reports` mede o deslocamento desde a última posição (`GeoPoint.distanceMetersTo`); apenas com movimento >= `app.arrival.movement-threshold-meters` (padrão 30 m) o serviço reativa e grava `lastMovementAt`. O estado é consultável em `GET /api/v1/service-state`.
- **At-least-once**: publicação pode repetir em falha após envio; consumidor deve ser idempotente (chave = `alarmId`).

## Front (camada de apresentação)

- `api.js` encapsula `/api/v1` (inclui `getServiceState`); `vite.config.js` faz proxy `/api -> localhost:8080`.
- `App.jsx` mantém estado de GPS, CEP/destino, raio, alarmes, log do exemplo mock e estado do alerta.
- `AlarmAlert.jsx` renderiza o alerta visual de chegada (modal `alertdialog`) quando o aparelho entra no raio (`arrival.js`) ou no exemplo mock.
- O modo mock usa coordenadas fixas (Av. Paulista) e chama a API real, exercitando todo o fluxo sem GPS físico.

## Configuração (backend)

- `DATABASE_URL` (default `jdbc:sqlite:acorda-no-ponto.db`)
- `KAFKA_BOOTSTRAP_SERVERS` (default `localhost:9092`)
- `KAFKA_MAX_BLOCK_MS` (default `3000`)
- `ALARM_ARRIVED_TOPIC` (default `alarm-arrived`)
- `OUTBOX_PUBLISH_DELAY_MS` (default `1000`)
- `MOVEMENT_THRESHOLD_METERS` (default `30`)
