import { expect, test, vi } from 'vitest'
import { createAlarm, getServiceState, listAlarms, reportLocation } from './api'

const respond = (status, text) => vi.stubGlobal('fetch', vi.fn(async () => new Response(text, { status })))

test('cada função chama a sua rota', async () => {
  respond(200, '{"ok":true}')

  await createAlarm({ name: 'Casa' })
  await reportLocation({ latitude: 1 })
  await listAlarms('a b')
  expect(await getServiceState()).toEqual({ ok: true })

  expect(fetch.mock.calls.map(([url, options]) => [options.method, url, options.body])).toEqual([
    ['POST', '/api/v1/alarms', '{"name":"Casa"}'],
    ['POST', '/api/v1/location-reports', '{"latitude":1}'],
    [undefined, '/api/v1/alarms?userId=a%20b', undefined],
    [undefined, '/api/v1/service-state', undefined],
  ])
  expect(fetch.mock.calls[0][1].headers['Content-Type']).toBe('application/json')
})

test('resposta vazia vira null', async () => {
  respond(200, '')
  expect(await getServiceState()).toBeNull()
})

test.each([
  ['{"error":"Regra violada"}', 'Regra violada'],
  ['{"message":"Falhou"}', 'Falhou'],
  ['', 'Erro HTTP 500'],
])('erro %s vira a mensagem "%s"', async (body, message) => {
  respond(500, body)
  await expect(getServiceState()).rejects.toThrow(message)
})
