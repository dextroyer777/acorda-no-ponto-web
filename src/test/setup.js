import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

// O jsdom não desenha: aqui entra o mínimo que o Leaflet e a ilha precisam para montar de verdade
SVGSVGElement.prototype.createSVGRect = () => ({})
Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 800 })
Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 600 })

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { this.callback = callback }
    observe() { this.callback() }
    disconnect() {}
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
