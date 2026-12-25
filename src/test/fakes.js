import { act } from '@testing-library/react'
import { vi } from 'vitest'

export const PAULISTA = { latitude: -23.561414, longitude: -46.655881 }
export const northOf = (point, meters) => ({ ...point, latitude: point.latitude + meters / 111195 })

/** API em memória com as mesmas rotas do backend, mais ViaCEP e Nominatim. */
export function fakeServer(alarms = []) {
  const server = { alarms: [...alarms], reports: [], down: new Set(), cep: null, geocode: [], paused: false }
  const reply = (status, body) => new Response(body === null ? '' : JSON.stringify(body), { status })

  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    const path = String(url)
    if ([...server.down].some((part) => path.includes(part))) throw new Error('sem rede')
    const body = options.body ? JSON.parse(options.body) : null
    if (path.includes('viacep')) return server.cep ? reply(200, server.cep) : reply(500, null)
    if (path.includes('nominatim')) return reply(200, server.geocode)
    if (path.endsWith('/service-state')) {
      return reply(200, { paused: server.paused, pausedAt: server.paused ? '2026-12-25T22:00:00Z' : null })
    }
    if (path.endsWith('/location-reports')) {
      server.reports.push(body)
      const reached = server.alarms.filter((a) => a.userId === body.userId && a.status === 'ACTIVE'
        && Math.abs(a.latitude - body.latitude) * 111195 <= a.radiusMeters)
      reached.forEach((a) => { a.status = 'TRIGGERED' })
      return reply(200, { triggeredCount: reached.length, alarmIds: reached.map((a) => a.id) })
    }
    if (options.method === 'POST') {
      const created = { id: `novo-${server.alarms.length}`, status: 'ACTIVE', ...body }
      server.alarms.push(created)
      return reply(201, created)
    }
    const userId = new URL(path, 'http://x').searchParams.get('userId')
    return reply(200, server.alarms.filter((a) => a.userId === userId && a.status === 'ACTIVE').map((a) => ({ ...a })))
  }))
  return server
}

/** GPS falso: move() entrega uma leitura; com error, a localização falha com aquele código. */
export function fakeGps(start, error = null) {
  const gps = { position: start, error, watcher: null, clearWatch: vi.fn() }
  const reading = () => ({ coords: { ...gps.position, accuracy: 12 } })
  vi.stubGlobal('navigator', Object.create(window.navigator, {
    vibrate: { value: vi.fn(), configurable: true },
    geolocation: {
      configurable: true,
      value: {
        getCurrentPosition: (ok, fail) => (gps.error ? fail({ code: gps.error }) : ok(reading())),
        watchPosition: (ok) => { gps.watcher = ok; return 7 },
        clearWatch: gps.clearWatch,
      },
    },
  }))
  gps.move = (position) => act(async () => {
    gps.position = position
    gps.watcher(reading())
  })
  return gps
}

/** Áudio falso; blocked imita o navegador que recusa o som. */
export function fakeAudio({ blocked = false } = {}) {
  const audio = { beeps: 0, blocked, contexts: [] }
  vi.stubGlobal('AudioContext', class {
    constructor() {
      this.state = 'suspended'
      this.currentTime = 0
      audio.contexts.push(this)
    }

    async resume() {
      if (audio.blocked) throw new Error('bloqueado')
      this.state = 'running'
    }

    createGain() {
      const node = { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: () => node }
      return node
    }

    createOscillator() {
      return { frequency: {}, connect: (next) => next, start: () => { audio.beeps += 1 }, stop() {} }
    }
  })
  return audio
}
