import { renderHook } from '@testing-library/react'
import { beforeEach, expect, test, vi } from 'vitest'
import useSpringSize from './useSpringSize'

let element
let widths

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  element = document.createElement('div')
  widths = []
})

function mount(props) {
  return renderHook(({ w, h, open }) => useSpringSize({ current: element }, w, h, open), { initialProps: props })
}
function run(frames) {
  for (let i = 0; i < frames; i += 1) {
    vi.advanceTimersToNextFrame()
    widths.push(parseFloat(element.style.width))
  }
}
const withMotion = () => vi.stubGlobal('matchMedia', () => ({ matches: false }))

test('a primeira medida entra sem animação', () => {
  withMotion()
  mount({ w: 100, h: 48, open: false })
  expect(element.style.width).toBe('100px')
  expect(element.style.height).toBe('48px')
  expect(vi.getTimerCount()).toBe(0)
})

test('abrir passa um pouco do tamanho, assenta e para de gastar quadros', () => {
  withMotion()
  const { rerender } = mount({ w: 100, h: 48, open: false })
  rerender({ w: 300, h: 200, open: true })
  run(120)

  expect(Math.max(...widths)).toBeGreaterThan(302)
  expect(Math.max(...widths)).toBeLessThan(312)
  expect(element.style.width).toBe('300px')
  expect(element.style.height).toBe('200px')
  expect(vi.getTimerCount()).toBe(0)
})

test('fechar nunca quica', () => {
  withMotion()
  const { rerender } = mount({ w: 300, h: 200, open: true })
  rerender({ w: 100, h: 48, open: false })
  run(120)

  expect(Math.min(...widths)).toBeGreaterThanOrEqual(99.7)
  expect(element.style.width).toBe('100px')
})

test('quem pediu menos movimento recebe o tamanho direto', () => {
  const { rerender } = mount({ w: 100, h: 48, open: false })
  rerender({ w: 300, h: 200, open: true })
  expect(element.style.width).toBe('300px')
  expect(vi.getTimerCount()).toBe(0)
})

test('sem medida ainda, não mexe no elemento', () => {
  mount({ w: 0, h: 48, open: false })
  expect(element.style.width).toBe('')
})
