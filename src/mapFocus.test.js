import { afterEach, expect, test, vi } from 'vitest'
import { focusOn } from './mapFocus'

const map = () => ({
  getContainer: () => ({ getBoundingClientRect: () => ({ left: 0, right: 1200, width: 1200 }) }),
  project: () => ({ add: ([x, y]) => ({ x, y }) }),
  unproject: (point) => point,
  setView: vi.fn(),
})
function panelAt(left) {
  document.body.innerHTML = '<section class="panel"></section>'
  document.querySelector('.panel').getBoundingClientRect = () => ({ left })
}
afterEach(() => { document.body.innerHTML = '' })

test('no computador, desloca metade do que o painel cobre', () => {
  panelAt(800)
  const target = map()
  focusOn(target, [1, 2], 16)
  expect(target.setView).toHaveBeenCalledWith({ x: 200, y: 0 }, 16, { animate: true })
})

test('no celular o painel fica embaixo e não desloca', () => {
  panelAt(0)
  const target = map()
  focusOn(target, [1, 2], 16)
  expect(target.setView.mock.calls[0][0]).toEqual({ x: 0, y: 0 })
})

test('sem painel, centraliza direto', () => {
  const target = map()
  focusOn(target, [1, 2], 14)
  expect(target.setView).toHaveBeenCalledWith({ x: 0, y: 0 }, 14, { animate: true })
})
