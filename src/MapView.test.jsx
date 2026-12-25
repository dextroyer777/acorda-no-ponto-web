import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { focusOn } from './mapFocus'
import MapView from './MapView'
import { PAULISTA, northOf } from './test/fakes'

vi.mock('./mapFocus', () => ({ focusOn: vi.fn() }))

const nowhere = { latitude: null, longitude: null }
const count = (selector) => document.querySelectorAll(selector).length

test('sem posição nem destino mostra só o mapa', () => {
  render(<MapView me={nowhere} destination={nowhere} radiusMeters={200} onPick={() => {}} />)
  expect(count('.here-icon')).toBe(0)
  expect(count('.pin-icon')).toBe(0)
  expect(screen.queryByLabelText('Ir para minha localização')).toBeNull()
})

test('mostra a pessoa, a precisão, o destino e o raio', () => {
  render(<MapView me={{ ...PAULISTA, accuracy: 20 }} destination={northOf(PAULISTA, 100)} radiusMeters={200} onPick={() => {}} />)
  expect(count('.here-icon')).toBe(1)
  expect(count('.accuracy-area')).toBe(1)
  expect(count('.pin-icon')).toBe(1)
  expect(count('.alarm-area')).toBe(1)
})

test('precisão ruim demais e raio zero não viram círculo', () => {
  render(<MapView me={{ ...PAULISTA, accuracy: 5000 }} destination={PAULISTA} radiusMeters={0} onPick={() => {}} />)
  expect(count('.accuracy-area')).toBe(0)
  expect(count('.alarm-area')).toBe(0)
})

test('tocar no mapa devolve a coordenada do ponto', () => {
  const onPick = vi.fn()
  render(<MapView me={PAULISTA} destination={nowhere} radiusMeters={200} onPick={onPick} />)

  // o mapa falso tem 800x600: o meio dele é o centro da vista
  fireEvent.click(document.querySelector('.leaflet-container'), { clientX: 400, clientY: 300 })

  const [latitude, longitude] = onPick.mock.calls[0]
  expect(latitude).toBeCloseTo(PAULISTA.latitude, 4)
  expect(longitude).toBeCloseTo(PAULISTA.longitude, 4)
})

test('leva o mapa ao foco pedido e à posição da pessoa', () => {
  const props = { me: PAULISTA, destination: nowhere, radiusMeters: 200, onPick: () => {} }
  const { rerender } = render(<MapView {...props} />)

  rerender(<MapView {...props} focus={{ center: [1, 2], zoom: 14, key: 1 }} />)
  expect(focusOn).toHaveBeenLastCalledWith(expect.anything(), [1, 2], 14)
  rerender(<MapView {...props} focus={{ center: [3, 4], key: 2 }} />)
  expect(focusOn).toHaveBeenLastCalledWith(expect.anything(), [3, 4], 16)

  const calls = focusOn.mock.calls.length
  rerender(<MapView {...props} focus={{ center: [null, null], key: 3 }} />)
  expect(focusOn).toHaveBeenCalledTimes(calls)

  fireEvent.click(screen.getByLabelText('Ir para minha localização'))
  expect(focusOn).toHaveBeenLastCalledWith(expect.anything(), [PAULISTA.latitude, PAULISTA.longitude], 16)
})

test('acompanha a mudança de tamanho da janela e avisa que está localizando', () => {
  vi.useFakeTimers()
  render(<MapView me={nowhere} destination={PAULISTA} radiusMeters={200} onPick={() => {}} locating />)
  act(() => { vi.advanceTimersByTime(100) })
  fireEvent(window, new Event('resize'))
  expect(screen.getByText(/Obtendo sua localização/)).toBeTruthy()
})
