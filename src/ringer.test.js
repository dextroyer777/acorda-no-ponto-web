import { beforeEach, expect, test, vi } from 'vitest'
import { fakeAudio, fakeGps } from './test/fakes'

let ringer

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules() // o contexto de áudio vive no módulo: cada teste começa com ele fechado
  ringer = await import('./ringer')
  fakeGps({})
})

test('toca na hora, repete e para quando pedem', async () => {
  const audio = fakeAudio()

  const stop = ringer.startRinging()
  await vi.advanceTimersByTimeAsync(0)
  expect(audio.beeps).toBe(4)
  await vi.advanceTimersByTimeAsync(2400)
  expect(audio.beeps).toBe(12)
  expect(navigator.vibrate).toHaveBeenCalledTimes(3)

  stop()
  await vi.advanceTimersByTimeAsync(5000)
  expect(audio.beeps).toBe(12)
  expect(navigator.vibrate).toHaveBeenLastCalledWith(0)
})

test('dispensar antes de o som liberar não deixa sobrar toque', async () => {
  const audio = fakeAudio()

  ringer.startRinging()()
  await vi.advanceTimersByTimeAsync(0)

  expect(audio.beeps).toBe(0)
})

test('com o som bloqueado ainda vibra, e toca assim que liberar', async () => {
  const audio = fakeAudio({ blocked: true })

  const stop = ringer.startRinging()
  await vi.advanceTimersByTimeAsync(1200)
  expect(audio.beeps).toBe(0)
  expect(navigator.vibrate).toHaveBeenCalledTimes(2)

  audio.blocked = false
  await ringer.unlockSound()
  await vi.advanceTimersByTimeAsync(1200)
  expect(audio.beeps).toBe(4)
  stop()
})

test('avisa quando o som libera e quando o sistema bloqueia de novo', async () => {
  const audio = fakeAudio()
  const listener = vi.fn()

  const cancel = ringer.watchSound(listener)
  expect(listener).toHaveBeenLastCalledWith(false)
  await ringer.unlockSound()
  await ringer.unlockSound()
  expect(listener).toHaveBeenLastCalledWith(true)
  expect(audio.contexts).toHaveLength(1)

  audio.contexts[0].state = 'interrupted'
  audio.contexts[0].onstatechange()
  expect(listener).toHaveBeenLastCalledWith(false)

  listener.mockClear()
  cancel()
  audio.contexts[0].onstatechange()
  expect(listener).not.toHaveBeenCalled()
})

test('navegador sem áudio não quebra', async () => {
  vi.stubGlobal('AudioContext', undefined)
  const stop = ringer.startRinging()
  await vi.advanceTimersByTimeAsync(1200)
  stop()
})
