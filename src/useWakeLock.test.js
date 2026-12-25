import { act, renderHook } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import useWakeLock from './useWakeLock'

function fakeWakeLock() {
  const locks = []
  const request = vi.fn(async () => {
    const lock = { release: vi.fn() }
    locks.push(lock)
    return lock
  })
  vi.stubGlobal('navigator', { wakeLock: { request } })
  return { request, locks }
}
const settle = () => act(async () => {})

test('segura a tela enquanto ativo e solta no fim', async () => {
  const { request, locks } = fakeWakeLock()

  const { rerender } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: false } })
  await settle()
  expect(request).not.toHaveBeenCalled()

  rerender({ active: true })
  await settle()
  expect(request).toHaveBeenCalledWith('screen')
  expect(locks[0].release).not.toHaveBeenCalled()

  rerender({ active: false })
  expect(locks[0].release).toHaveBeenCalledTimes(1)
})

test('pede de novo quando a página volta para a frente', async () => {
  const { request } = fakeWakeLock()
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  renderHook(() => useWakeLock(true))
  await settle()
  expect(request).not.toHaveBeenCalled()

  visibility.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  await settle()
  expect(request).toHaveBeenCalledTimes(1)
})

test('trava que chega depois do fim é solta na hora', async () => {
  const { locks } = fakeWakeLock()
  const { unmount } = renderHook(() => useWakeLock(true))
  unmount()
  await settle()
  expect(locks[0].release).toHaveBeenCalledTimes(1)
})

test('recusa ou falta de suporte não quebram a tela', async () => {
  const { request } = fakeWakeLock()
  request.mockRejectedValue(new Error('bateria fraca'))
  renderHook(() => useWakeLock(true)).unmount()
  await settle()

  vi.stubGlobal('navigator', {})
  renderHook(() => useWakeLock(true))
})
