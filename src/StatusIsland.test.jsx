import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import StatusIsland from './StatusIsland'

function setup() {
  render(
    <>
      <StatusIsland tone="on" title="955 m" detail="até Casa">
        <button type="button">Fica aberta</button>
        <button type="button" data-close-island>Fecha</button>
      </StatusIsland>
      <p>fora</p>
    </>,
  )
  return screen.getByRole('button', { name: '955 m até Casa' })
}

test('abre e fecha no clique', async () => {
  const head = setup()
  expect(head.getAttribute('aria-expanded')).toBe('false')
  expect(document.querySelector('#island-body').hasAttribute('inert')).toBe(true)

  await userEvent.click(head)
  expect(head.getAttribute('aria-expanded')).toBe('true')
  expect(document.querySelector('#island-body').hasAttribute('inert')).toBe(false)

  await userEvent.click(head)
  expect(head.getAttribute('aria-expanded')).toBe('false')
})

test.each([
  ['Esc', () => userEvent.keyboard('{Escape}')],
  ['clique fora', () => userEvent.click(screen.getByText('fora'))],
  ['item que pede para fechar', () => userEvent.click(screen.getByText('Fecha'))],
])('fecha com %s', async (_, action) => {
  const head = setup()
  await userEvent.click(head)
  await action()
  expect(head.getAttribute('aria-expanded')).toBe('false')
})

test('clique dentro e outras teclas não fecham', async () => {
  const head = setup()
  await userEvent.click(head)
  await userEvent.click(screen.getByText('Fica aberta'))
  await userEvent.keyboard('a')
  expect(head.getAttribute('aria-expanded')).toBe('true')
})
