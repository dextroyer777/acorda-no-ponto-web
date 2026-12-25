import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createAlarm, getServiceState, listAlarms, reportLocation } from './api'
import AlarmAlert from './AlarmAlert'
import MapView from './MapView'
import StatusIsland from './StatusIsland'
import { alarmsReached, distanceMeters, movedEnough } from './arrival'
import { startRinging, unlockSound, watchSound } from './ringer'
import useWakeLock from './useWakeLock'

const USER_ID = 'c0a80123-4567-4890-8123-456789abcdef'
// A simulação usa a API real com outro usuário, para não disparar os alarmes de verdade
const DEMO_USER_ID = 'c0a80123-4567-4890-8123-456789abcde0'

// Dados mock para demonstrar o disparo do alarme sem precisar se deslocar fisicamente
const MOCK_DEST = { latitude: -23.561414, longitude: -46.655881, name: 'Av. Paulista, São Paulo' }
const MOCK_RADIUS = 200
const MOCK_OFFSETS = { '1 km': 1000, '500 m': 500, '100 m': 100, '300 m': 300 }
const mockPointAt = (meters) => ({
  latitude: Number((MOCK_DEST.latitude + meters / 111320).toFixed(6)),
  longitude: MOCK_DEST.longitude,
})
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const nowTime = () => new Date().toLocaleTimeString('pt-BR', { hour12: false })
const formatIsoTime = (iso) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleTimeString('pt-BR', { hour12: false })
}

function fmtMeters(m) {
  if (!Number.isFinite(m)) return '—'
  if (m < 1000) return `${Math.round(m)} m`
  return `${(m / 1000).toFixed(2)} km`
}
function formatCep(value) {
  const digits = (value || '').replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocalização não disponível neste dispositivo.'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({
        latitude: Number(pos.coords.latitude.toFixed(6)),
        longitude: Number(pos.coords.longitude.toFixed(6)),
        accuracy: pos.coords.accuracy,
      }),
      (err) => {
        if (err.code === 1) reject(new Error('Permita o acesso à localização.'))
        else if (err.code === 2) reject(new Error('Não foi possível obter sua localização.'))
        else reject(new Error('Tempo esgotado ao obter localização.'))
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    )
  })
}

async function lookupCep(cep) {
  const digits = cep.replace(/\D/g, '')
  if (digits.length !== 8) return null
  const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`)
  if (!res.ok) throw new Error('Falha ao consultar CEP.')
  const data = await res.json()
  if (data.erro) throw new Error('CEP não encontrado.')

  const address = [data.logradouro, data.bairro, data.localidade, data.uf].filter(Boolean).join(', ')
  const query = [data.logradouro, data.bairro, data.localidade, data.uf, 'Brasil'].filter(Boolean).join(', ')

  // Geocodificação gratuita (Nominatim / OpenStreetMap) para obter lat/lng do CEP
  let point = null
  try {
    const geoRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=${encodeURIComponent(query)}`,
      { headers: { 'Accept-Language': 'pt-BR' } }
    )
    if (geoRes.ok) {
      const geo = await geoRes.json()
      if (Array.isArray(geo) && geo[0]) {
        point = { latitude: Number(geo[0].lat), longitude: Number(geo[0].lon) }
      }
    }
  } catch {
    // Se geocode falhar, ainda retornamos o endereço; o usuário marca no mapa.
  }

  return { address, point, locality: [data.localidade, data.uf].filter(Boolean).join(' - ') }
}

export default function App() {
  const [me, setMe] = useState({ latitude: null, longitude: null, accuracy: null })
  const [locating, setLocating] = useState(false)
  const [locError, setLocError] = useState('')

  const [cep, setCep] = useState('')
  const [cepStatus, setCepStatus] = useState('') // '', 'loading', 'ok', 'error'
  const [cepMessage, setCepMessage] = useState('')
  const [address, setAddress] = useState('')
  const [destination, setDestination] = useState({ latitude: null, longitude: null })
  const [pickMode, setPickMode] = useState(false)

  const [radiusMeters, setRadiusMeters] = useState(200)
  const [name, setName] = useState('')
  const [alarms, setAlarms] = useState([])
  const [saving, setSaving] = useState(false)
  const [checking, setChecking] = useState(false)
  const [message, setMessage] = useState({ type: '', text: '' })
  const [focus, setFocus] = useState(null)

  const [alert, setAlert] = useState(null)
  const [soundReady, setSoundReady] = useState(false)
  const [mockView, setMockView] = useState(false)
  const [mockPosition, setMockPosition] = useState({ latitude: null, longitude: null })
  const [demoRunning, setDemoRunning] = useState(false)
  const [demoLog, setDemoLog] = useState([])
  const [demoState, setDemoState] = useState(null)

  const watchId = useRef(null)
  const didInit = useRef(false)
  const lastCepLookup = useRef('')
  const rungIds = useRef(new Set())
  const lastReported = useRef(null)
  const reporting = useRef(false)
  const awaitingResume = useRef(false)

  const activeAlarm = useMemo(() => alarms.find(a => a.status === 'ACTIVE') || alarms[0] || null, [alarms])
  const selectedPoint = destination.latitude != null ? destination : (activeAlarm ? { latitude: activeAlarm.latitude, longitude: activeAlarm.longitude } : { latitude: null, longitude: null })
  const effectiveRadius = destination.latitude != null ? radiusMeters : (activeAlarm ? activeAlarm.radiusMeters : radiusMeters)

  const distance = useMemo(() => {
    if (!Number.isFinite(me.latitude) || !Number.isFinite(me.longitude)) return null
    if (!Number.isFinite(selectedPoint.latitude) || !Number.isFinite(selectedPoint.longitude)) return null
    return distanceMeters(me, selectedPoint)
  }, [me, selectedPoint])

  const hasMe = Number.isFinite(me.latitude) && Number.isFinite(me.longitude)
  const armed = useMemo(() => alarms
    .map((alarm) => ({ ...alarm, distance: hasMe ? distanceMeters(me, alarm) : null }))
    .sort((a, b) => a.distance - b.distance), [alarms, me, hasMe])

  const status = islandStatus()

  function islandStatus() {
    if (mockView) return { tone: 'on', title: 'Simulação', detail: 'Av. Paulista' }
    if (!hasMe) {
      return locError
        ? { tone: 'bad', title: 'Sem localização', detail: '' }
        : { tone: '', title: 'Localizando…', detail: '' }
    }
    if (armed.length === 0) return { tone: '', title: 'Nenhum alarme', detail: '' }
    return { tone: soundReady ? 'on' : 'warn', title: fmtMeters(armed[0].distance), detail: `até ${armed[0].name}` }
  }

  function showAlarm(alarm) {
    setFocus({ center: [alarm.latitude, alarm.longitude], zoom: 16, key: Date.now() })
  }

  const inside = Number.isFinite(distance) && Number.isFinite(Number(effectiveRadius)) && distance <= Number(effectiveRadius)
  const hasDestination = Number.isFinite(destination.latitude) && Number.isFinite(destination.longitude)

  useWakeLock(alarms.length > 0 || alert !== null)

  useEffect(() => {
    // click, e não pointerdown: no celular, só o fim do toque conta como permissão para o som
    window.addEventListener('click', unlockSound)
    return () => window.removeEventListener('click', unlockSound)
  }, [])

  useEffect(() => watchSound(setSoundReady), [])

  function testSound() {
    const stop = startRinging()
    setTimeout(stop, 1000)
  }

  async function loadAlarms() {
    try {
      const data = await listAlarms(USER_ID)
      setAlarms(Array.isArray(data) ? data : [])
    } catch {
      // silencioso
    }
  }

  async function detectOnce() {
    setLocating(true)
    setLocError('')
    try {
      const pos = await getPosition()
      setMe(pos)
      if (!hasDestination) setFocus({ center: [pos.latitude, pos.longitude], zoom: 16, key: Date.now() })
    } catch (e) {
      setLocError(e.message)
    } finally {
      setLocating(false)
    }
  }

  function startWatching() {
    if (!navigator.geolocation || watchId.current != null) return
    watchId.current = navigator.geolocation.watchPosition(
      (pos) => {
        setMe({
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracy: pos.coords.accuracy,
        })
        setLocError('')
      },
      () => {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 8000 }
    )
  }

  useEffect(() => {
    if (didInit.current) return
    didInit.current = true
    loadAlarms()
    detectOnce().then(() => startWatching())
    return () => {
      if (watchId.current != null && navigator.geolocation) navigator.geolocation.clearWatch(watchId.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function doCepLookup(raw) {
    const digits = (raw || '').replace(/\D/g, '')
    if (digits.length !== 8 || lastCepLookup.current === digits) return
    lastCepLookup.current = digits
    setCepStatus('loading')
    setCepMessage('Buscando CEP...')
    try {
      const result = await lookupCep(digits)
      if (!result) return
      setAddress(result.address || '')
      if (result.point && Number.isFinite(result.point.latitude)) {
        setDestination({ latitude: result.point.latitude, longitude: result.point.longitude })
        setFocus({ center: [result.point.latitude, result.point.longitude], zoom: 16, key: Date.now() })
        setCepStatus('ok')
        setCepMessage(result.address ? `Região encontrada: ${result.address}` : 'CEP localizado no mapa.')
      } else {
        setCepStatus('ok')
        setCepMessage(result.address ? `${result.address}. Marque o ponto exato no mapa.` : 'CEP encontrado. Marque o ponto exato no mapa.')
      }
    } catch (e) {
      setCepStatus('error')
      setCepMessage(e.message || 'Não foi possível buscar o CEP.')
    }
  }

  function onCepChange(e) {
    const formatted = formatCep(e.target.value)
    setCep(formatted)
    const digits = formatted.replace(/\D/g, '')
    if (digits.length < 8) {
      if (cepStatus) { setCepStatus(''); setCepMessage(''); }
      if (lastCepLookup.current !== digits) lastCepLookup.current = ''
    }
    if (digits.length === 8) {
      doCepLookup(digits)
    }
  }

  function onPick(lat, lng) {
    setDestination({ latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) })
    setPickMode(false)
    setCepStatus('ok')
    setCepMessage('Ponto exato definido no mapa.')
    setMessage({ type: '', text: '' })
  }

  function enablePickMode() {
    setPickMode(true)
    setMessage({ type: '', text: '' })
    setCepMessage('Toque no mapa para marcar onde o alarme deve tocar.')
  }

  async function saveAlarm() {
    if (!hasDestination) {
      setMessage({ type: 'error', text: 'Defina o destino: informe o CEP ou marque o ponto no mapa.' })
      return
    }
    setSaving(true)
    setMessage({ type: '', text: '' })
    try {
      const payload = {
        userId: USER_ID,
        name: (name || address || 'Meu destino').trim().slice(0, 60) || 'Meu destino',
        latitude: destination.latitude,
        longitude: destination.longitude,
        radiusMeters: Number(radiusMeters),
      }
      await createAlarm(payload)
      setMessage({ type: 'ok', text: 'Alarme salvo. Ele vai tocar quando você chegar perto.' })
      setDestination({ latitude: null, longitude: null })
      setName('')
      setCep('')
      setAddress('')
      setCepStatus('')
      setCepMessage('')
      lastCepLookup.current = ''
      await loadAlarms()
    } catch (e) {
      setMessage({ type: 'error', text: `Não foi possível salvar. ${e.message}` })
    } finally {
      setSaving(false)
    }
  }

  function ring(reached, position) {
    reached.forEach((alarm) => rungIds.current.add(alarm.id))
    const nearest = Math.min(...reached.map((alarm) => distanceMeters(position, alarm)))
    setMessage({ type: 'ok', text: 'Você chegou! O alarme foi disparado.' })
    setAlert({
      name: reached.map((alarm) => alarm.name).join(', ') || 'Ponto de destino',
      triggeredAt: new Date().toISOString(),
      distance: fmtMeters(nearest),
    })
  }

  // Quem decide tocar é o aparelho; o servidor só registra. Sem rede, o alerta aparece do mesmo jeito
  // e o registro é tentado de novo na próxima leitura do GPS.
  async function trackPosition(position) {
    const reached = alarmsReached(position, alarms)
    const news = reached.filter((alarm) => !rungIds.current.has(alarm.id))
    if (news.length > 0) ring(news, position)

    // Depois da chegada, um último deslocamento é enviado para o backend sair da pausa
    const onTheWay = (alarms.length > 0 || awaitingResume.current) && movedEnough(position, lastReported.current)
    if (reporting.current || (reached.length === 0 && !onTheWay)) return

    reporting.current = true
    try {
      const result = await reportLocation({
        userId: USER_ID,
        latitude: position.latitude,
        longitude: position.longitude,
      })
      lastReported.current = position
      awaitingResume.current = result.triggeredCount > 0
      // sai da lista aqui mesmo: se dependesse de outra consulta e ela falhasse, o alarme ficaria "ligado" para sempre
      if (reached.length > 0) setAlarms((current) => current.filter((alarm) => !reached.some(({ id }) => id === alarm.id)))
    } catch {
      // próxima leitura tenta de novo
    } finally {
      reporting.current = false
    }
  }

  useEffect(() => {
    if (Number.isFinite(me.latitude) && Number.isFinite(me.longitude)) trackPosition(me)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, alarms])

  async function checkArrival() {
    setChecking(true)
    setMessage({ type: '', text: '' })
    try {
      const position = await getPosition()
      const reached = alarmsReached(position, alarms)
      if (reached.length > 0) ring(reached, position)
      else setMessage({ type: 'info', text: 'Ainda não chegou no ponto do alarme.' })
      setMe(position)
    } catch (e) {
      setMessage({ type: 'error', text: e.message || 'Falha ao verificar localização.' })
    } finally {
      setChecking(false)
    }
  }

  function appendDemoLog(text) {
    setDemoLog((prev) => [...prev, `[${nowTime()}] ${text}`])
  }

  async function showServiceState(label) {
    try {
      const state = await getServiceState()
      setDemoState(state)
      appendDemoLog(
        `${label}: paused=${state.paused} pausedAt=${state.pausedAt ? formatIsoTime(state.pausedAt) : '—'}`
      )
      return state
    } catch {
      return null
    }
  }

  async function runMockDemo() {
    setDemoRunning(true)
    setDemoLog([])
    setDemoState(null)
    setMessage({ type: '', text: '' })
    setMockView(true)
    setFocus({ center: [MOCK_DEST.latitude, MOCK_DEST.longitude], zoom: 14, key: Date.now() })

    const mockReport = (meters) =>
      reportLocation({ userId: DEMO_USER_ID, ...mockPointAt(meters) })

    try {
      appendDemoLog('Destino: Av. Paulista, São Paulo (raio 200 m)')
      const created = await createAlarm({
        userId: DEMO_USER_ID,
        name: 'Simulação - Av. Paulista',
        latitude: MOCK_DEST.latitude,
        longitude: MOCK_DEST.longitude,
        radiusMeters: MOCK_RADIUS,
      })
      appendDemoLog(`Alarme criado (id ${String(created.id).slice(0, 8)}…, ${created.status})`)
      await showServiceState('estado inicial')

      setMockPosition(mockPointAt(MOCK_OFFSETS['1 km']))
      appendDemoLog('A 1 km: aguardando 2 min (demo acelerada: 1,2 s)...')
      await sleep(1200)
      await mockReport(MOCK_OFFSETS['1 km'])
      appendDemoLog('A 1 km: em deslocamento, nenhum disparo')
      await showServiceState('em deslocamento')

      setMockPosition(mockPointAt(MOCK_OFFSETS['500 m']))
      appendDemoLog('A 500 m: aguardando 1 min (demo acelerada: 0,8 s)...')
      await sleep(800)
      await mockReport(MOCK_OFFSETS['500 m'])
      appendDemoLog('A 500 m: ainda em deslocamento')
      await showServiceState('em deslocamento')

      setMockPosition(mockPointAt(MOCK_OFFSETS['100 m']))
      appendDemoLog('A 100 m: dentro do raio — enviando localização...')
      const result = await mockReport(MOCK_OFFSETS['100 m'])
      const state = await showServiceState('após chegada')

      if (result.triggeredCount > 0) {
        appendDemoLog(`ALARME DISPAROU! (${result.triggeredCount} alarme)`)
        setAlert({
          name: MOCK_DEST.name,
          triggeredAt: new Date().toISOString(),
          distance: '100 m',
          pausedAt: state?.pausedAt,
          mock: true,
        })
      } else {
        appendDemoLog('Nenhum alarme novo disparado (execute novamente para criar outro).')
      }

      await sleep(600)
      await mockReport(MOCK_OFFSETS['100 m'])
      appendDemoLog('Parado no mesmo ponto: serviço segue pausado')
      await showServiceState('parado')

      setMockPosition(mockPointAt(MOCK_OFFSETS['300 m']))
      appendDemoLog('Voltou a se deslocar (300 m): reativando serviço...')
      await mockReport(MOCK_OFFSETS['300 m'])
      await showServiceState('reativado')
      setFocus({ center: [MOCK_DEST.latitude, MOCK_DEST.longitude], zoom: 14, key: Date.now() })
    } catch (e) {
      appendDemoLog(`Falha na simulação: ${e.message}`)
      setMessage({ type: 'error', text: `Falha na simulação: ${e.message}` })
    } finally {
      setDemoRunning(false)
      await loadAlarms()
    }
  }

  function exitMock() {
    setMockView(false)
    setDemoState(null)
    setFocus(null)
  }

  return (
    <div className="app">
      <StatusIsland {...status}>
        {armed.length > 0 ? (
          <ul className="armed-list">
            {armed.map((alarm) => (
              <li key={alarm.id}>
                <button type="button" data-close-island onClick={() => showAlarm(alarm)}>
                  <span>
                    <strong>{alarm.name}</strong>
                    <small>Toca a {fmtMeters(alarm.radiusMeters)} do ponto</small>
                  </span>
                  <b>{armed.length > 1 ? fmtMeters(alarm.distance) : 'Ver no mapa'}</b>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="island-note">Escolha um destino no painel e salve. A distância até ele aparece aqui.</p>
        )}
        {locError && !hasMe
          ? <button type="button" className="btn btn-block" onClick={detectOnce}>Tentar de novo</button>
          : armed.length > 0 && (
            <button type="button" className="btn btn-block" onClick={checkArrival} disabled={checking}>
              {checking ? 'Verificando…' : 'Verificar agora'}
            </button>
          )}
      </StatusIsland>

      <main className="layout">
        <div className="map-area">
          <MapView
            me={mockView ? mockPosition : me}
            destination={mockView ? MOCK_DEST : selectedPoint}
            radiusMeters={mockView ? MOCK_RADIUS : effectiveRadius}
            onPick={mockView ? () => {} : onPick}
            locating={!mockView && locating && !Number.isFinite(me.latitude)}
            focus={focus}
          />
          {pickMode && !mockView && <div className="pick-hint">Toque no mapa para definir o destino</div>}
          {mockView && <div className="pick-hint mock-hint">Simulação · Av. Paulista</div>}
        </div>

        <section className="panel">
          <div className="panel-title">
            <p className="brand">Acorda no Ponto</p>
            <h1>Onde você quer acordar?</h1>
          </div>

          {message.text && <div className={`msg ${message.type}`}>{message.text}</div>}
          {locError && !Number.isFinite(me.latitude) && (
            <div className="msg error">
              {locError} <button type="button" className="link-btn" onClick={detectOnce}>Tentar de novo</button>
            </div>
          )}

          {alarms.length > 0 && (
            <div className={`armed ${soundReady ? '' : 'muted-sound'}`} role="status">
              <div>
                <strong>{alarms.length === 1 ? 'Alarme ligado' : `${alarms.length} alarmes ligados`}</strong>
                <span>
                  {soundReady
                    ? 'Deixe esta página aberta, com a tela acesa e o volume alto.'
                    : 'O som ainda está bloqueado pelo navegador. Toque em Testar som para liberar.'}
                </span>
              </div>
              <button type="button" className="btn" onClick={testSound}>Testar som</button>
            </div>
          )}

          <div className={`card ${!hasDestination ? 'card-required' : ''}`}>
            <div className="card-head">
              <div>
                <h2>Destino</h2>
                <p className="muted small">O CEP acha a região. Toque no mapa para marcar o ponto exato.</p>
              </div>
            </div>

            <label className="label" htmlFor="cep">CEP</label>
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="3" />
                </svg>
              </span>
              <input
                id="cep"
                type="text"
                inputMode="numeric"
                autoComplete="postal-code"
                className="text-input has-icon has-action"
                placeholder="00000-000"
                value={cep}
                onChange={onCepChange}
                maxLength={9}
              />
              <button
                type="button"
                className={`icon-action ${pickMode ? 'active' : ''}`}
                onClick={enablePickMode}
                title="Marcar destino no mapa"
                aria-label="Marcar destino no mapa"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                </svg>
              </button>
            </div>

            <div className="helper-row">
              <span className={`helper ${cepStatus === 'error' ? 'err' : (cepStatus === 'ok' ? 'ok' : '')}`}>
                {cepStatus === 'loading' ? 'Buscando CEP...' : cepMessage}
              </span>
            </div>

            {address && <div className="address-box">{address}</div>}
            {hasDestination && (
              <div className="dest-confirm">
                <span className="dest-confirm-dot" /> Destino definido no mapa
              </div>
            )}
          </div>

          <div className="card">
            {hasDestination && Number.isFinite(distance) && (
              <div className={`distance-card ${inside ? 'inside' : ''}`}>
                <div>
                  <span className="distance-label">{inside ? 'Dentro do raio' : 'Distância até o ponto'}</span>
                  <div className="distance-value">{fmtMeters(distance)}</div>
                </div>
                <span className="distance-sub">Raio {fmtMeters(Number(effectiveRadius))}</span>
              </div>
            )}

            <div className="field">
              <div className="field-row-between">
                <label htmlFor="radius">Raio do alarme</label>
                <span className="radius-value">{fmtMeters(Number(radiusMeters))}</span>
              </div>
              <input
                id="radius"
                type="range"
                min="50"
                max="2000"
                step="50"
                value={radiusMeters}
                onChange={(e) => setRadiusMeters(Number(e.target.value))}
                className="range"
                style={{ '--fill': (radiusMeters - 50) / 1950 }}
              />
              <div className="range-scale"><span>50 m</span><span>2 km</span></div>
            </div>

            <div className="field">
              <label htmlFor="name">Nome do local (opcional)</label>
              <input
                id="name"
                type="text"
                className="text-input"
                placeholder="Ex.: Casa, trabalho"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
              />
            </div>

            <button type="button" className="btn primary btn-block btn-lg" onClick={saveAlarm} disabled={saving || !hasDestination}>
              {saving ? 'Salvando...' : 'Salvar alarme'}
            </button>
          </div>

          <details className="card demo-card">
            <summary>Simular chegada</summary>
            <div className="demo-body">
              <p className="muted small">Veja o alerta funcionando sem sair do lugar. Seus alarmes não são afetados.</p>

            <button
              type="button"
              className="btn btn-block"
              onClick={runMockDemo}
              disabled={demoRunning}
            >
              {demoRunning ? 'Simulando deslocamento...' : 'Simular chegada na Av. Paulista'}
            </button>

            {mockView && (
              <button type="button" className="btn btn-block" onClick={exitMock}>
                Voltar para minha localização
              </button>
            )}

            {demoLog.length > 0 && (
              <div className="demo-log" aria-live="polite">
                {demoLog.map((line, i) => (
                  <div key={i} className={`demo-log-line ${line.includes('DISPAROU') ? 'hit' : ''}`}>{line}</div>
                ))}
              </div>
            )}
            {demoState && (
              <span className={`demo-state ${demoState.paused ? 'paused' : 'active'}`}>
                Serviço {demoState.paused ? 'PAUSADO' : 'ATIVO'}
                {demoState.pausedAt ? ` · pausedAt ${formatIsoTime(demoState.pausedAt)}` : ''}
              </span>
            )}
            </div>
          </details>

          <p className="footnote">CEP por ViaCEP, mapa por OpenStreetMap.</p>
        </section>
      </main>

      <AlarmAlert
        alert={alert}
        onClose={() => setAlert(null)}
        onRepeat={alert?.mock ? runMockDemo : null}
      />
    </div>
  )
}
