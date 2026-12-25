# Acorda no Ponto — Web (Documentação + Demo)

Front-end React (Vite) que documenta e demonstra o microserviço **Acorda no Ponto**, com mapa interativo, alerta visual de chegada e exemplo com dados mock.

## O que este projeto representa

Este front descreve e permite testar o microserviço construído em `../acorda-no-ponto`:

- Cadastro de alarmes por geofence (`POST /api/v1/alarms`)
- Listagem de alarmes ativos (`GET /api/v1/alarms?userId=...`)
- Reporte de localização e disparo por chegada (`POST /api/v1/location-reports`)
- **Alerta em tela** (`AlarmAlert.jsx`) quando o alarme dispara: modal com nome do destino, horário do disparo, distância e, no exemplo, timestamp de pausa do serviço
- **Pausa por timestamp**: ao chegar, o backend grava `pausedAt` e interrompe o publicador; só reativa com deslocamento >= 30 m (`GET /api/v1/service-state`)
- Regra de negócio: geofence circular (Haversine), 1 disparo por alarme (transição atômica `ACTIVE -> TRIGGERED`)
- Persistência SQLite + outbox transacional + publicação Kafka (`alarm-arrived`)

## UX

- **Destino**: informe o CEP (detecção automática via ViaCEP + geocodificação Nominatim/OSM) ou clique no **ícone de mira** para marcar o ponto exato no mapa Leaflet.
- **Onde você está**: localização automática por GPS (`watchPosition`), exibida como ponto azul pulsante; sem campos manuais de latitude/longitude.
- **Raio**: ajuste de 50 m a 2 km.
- **Chegada automática**: com a página aberta, cada leitura do GPS confere os alarmes ativos; ao entrar no raio o alerta aparece sozinho, mesmo sem rede. O servidor é avisado na chegada e a cada 30 m de deslocamento.
- **Som e vibração**: o alerta toca e vibra até ser dispensado. O navegador só libera som depois do primeiro toque na tela; *Testar som* confirma o volume. Com alarme ligado, a tela fica acesa.
- **Limite**: com a tela apagada ou a página fechada o navegador para o GPS e o alarme não toca. Para isso é preciso um aplicativo.
- **Alerta em tela**: disparo real ou simulado abre um modal de alarme com botão *Dispensar* (e *Repetir simulação* no modo simulado).
- **Simular chegada**: o botão *Simular chegada na Av. Paulista* usa um usuário separado, para não disparar alarmes reais, e coordenadas fixas da Av. Paulista (raio 200 m) contra a API real, simula 1 km → 500 m → 100 m (tempos acelerados), mostra o log timestampado, dispara o alerta em tela e demonstra a pausa/reativação do serviço. Não exige deslocamento físico nem GPS.
- **Visual**: o mapa ocupa a tela e o resto flutua em relevo sobre ele; a ilha do topo mostra a distância até o alarme e abre com a lista; tema claro ou escuro conforme o sistema; responsivo para Android.

## Pré-requisitos

- Node.js 18+ (npm)
- Backend do microserviço rodando em `http://localhost:8080`

## Rodar

```bash
npm install
npm run dev
```

Acesse: <http://localhost:5173>

O servidor de desenvolvimento faz proxy de `/api` para `http://localhost:8080` (ver `vite.config.js`).

> Para geolocalização por GPS no celular, use `localhost` ou HTTPS (contexto seguro).

## Build

```bash
npm run build
npm run preview
```

## Estrutura

- `src/App.jsx` — UI (CEP, mapa, GPS, criação/verificação de alarme, exemplo mock)
- `src/AlarmAlert.jsx` — modal de alerta visual de chegada
- `src/ringer.js` — toque e vibração do alarme
- `src/useWakeLock.js` — mantém a tela acesa com alarme ligado
- `src/MapView.jsx` — mapa Leaflet (posição atual, destino, raio, seleção de ponto)
- `src/arrival.js` — regra de chegada (distância, raio, deslocamento)
- `src/api.js` — cliente da API do microserviço
- `src/StatusIsland.jsx` + `src/useSpringSize.js` — ilha do topo e a mola que a abre
- `src/mapFocus.js` — centraliza o mapa na parte que o painel não cobre
- `src/styles.css` — cores e relevo em variáveis, claro e escuro
- `docs/` — documentação do front e referência do microserviço

## Testes

```bash
npm test
npm run coverage
```

Rodam sem backend, internet nem GPS: `src/test/fakes.js` imita a API, o GPS e o áudio. O mapa é o Leaflet de verdade.
