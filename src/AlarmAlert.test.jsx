import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import AlarmAlert from './AlarmAlert'
import { startRinging } from './ringer'

vi.mock('./ringer', () => ({ startRinging: vi.fn() }))
const stop = vi.fn()

beforeEach(() => {
  stop.mockClear()
  startRinging.mockReset().mockReturnValue(stop)
})

const alert = { name: 'Casa', triggeredAt: '2026-12-25T22:00:00Z', distance: '120 m' }

test('sem alarme não mostra nem toca', () => {
  const { container } = render(<AlarmAlert alert={null} />)
  expect(container.innerHTML).toBe('')
  expect(startRinging).not.toHaveBeenCalled()
})

test('mostra o destino e toca até sumir', () => {
  const { rerender } = render(<AlarmAlert alert={alert} onClose={() => {}} />)

  expect(screen.getByRole('alertdialog', { name: 'Você chegou!' })).toBeTruthy()
  expect(screen.getByText('Casa')).toBeTruthy()
  expect(screen.getByText('120 m')).toBeTruthy()
  expect(screen.getByText(new Date(alert.triggeredAt).toLocaleTimeString('pt-BR', { hour12: false }))).toBeTruthy()
  expect(startRinging).toHaveBeenCalledTimes(1)
  expect(stop).not.toHaveBeenCalled()

  rerender(<AlarmAlert alert={null} onClose={() => {}} />)
  expect(stop).toHaveBeenCalledTimes(1)
})

test('os botões chamam a ação certa', async () => {
  const onClose = vi.fn()
  const onRepeat = vi.fn()
  render(<AlarmAlert alert={{ ...alert, mock: true }} onClose={onClose} onRepeat={onRepeat} />)

  await userEvent.click(screen.getByText('Dispensar alarme'))
  await userEvent.click(screen.getByText('Repetir simulação'))

  expect(onClose).toHaveBeenCalledTimes(1)
  expect(onRepeat).toHaveBeenCalledTimes(1)
})

test.each([undefined, 'isto não é data'])('dado faltando (%s) não quebra o alarme', (triggeredAt) => {
  render(<AlarmAlert alert={{ triggeredAt }} onClose={() => {}} />)
  expect(screen.getByText('Ponto de destino')).toBeTruthy()
  expect(screen.getByText('Dentro do raio')).toBeTruthy()
  expect(screen.getByText('—')).toBeTruthy()
  expect(screen.queryByText('Repetir simulação')).toBeNull()
})
