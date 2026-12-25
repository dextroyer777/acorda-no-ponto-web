# Documentação — Acorda no Ponto (Web)

Este diretório documenta o front React que representa o microserviço `acorda-no-ponto`.

## Objetivo

Fornecer uma visão navegável e uma UI de teste para o microserviço de alarmes por geolocalização.

## Microserviço representado

- **Nome:** Acorda no Ponto (backend)
- **Local:** `../acorda-no-ponto/backend`
- **Estilo:** Arquitetura hexagonal (domain / application / adapters)
- **Stack:** Java 21, Spring Boot, SQLite (JPA), Kafka (outbox), Redis (planejado)

### Fluxo de negócio

1. Cliente cadastra um alarme (usuário + nome + lat/lon + raio).
2. Cliente reporta a posição atual do usuário.
3. Para cada alarme ativo dentro do raio, o sistema registra a chegada **uma única vez** (transação atômica) e grava evento na outbox.
4. Um publicador agendado envia eventos pendentes ao Kafka (`alarm-arrived`) e os marca como publicados.

### API consumida por este front

| Método | Rota | Body/Query | Resposta |
|---|---|---|---|
| POST | `/api/v1/alarms` | `{ userId, name, latitude, longitude, radiusMeters }` | `WakeAlarmResponse` |
| GET | `/api/v1/alarms?userId=` | `userId` (UUID) | `WakeAlarmResponse[]` |
| POST | `/api/v1/location-reports` | `{ userId, latitude, longitude }` | `{ triggeredCount, alarmIds[] }` |

## Execução integrada

1. Subir Kafka (opcional): na raiz do backend `docker compose up -d`
2. Subir backend: `mvn spring-boot:run` (porta 8080)
3. Subir front: `npm run dev` (porta 5173)
