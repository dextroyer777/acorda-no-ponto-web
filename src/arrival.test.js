import test from 'node:test'
import assert from 'node:assert/strict'
import { alarmsReached, distanceMeters, movedEnough } from './arrival.js'

const paulista = { latitude: -23.561414, longitude: -46.655881 }
const northOf = (point, meters) => ({ ...point, latitude: point.latitude + meters / 111195 })
const alarm = (over = {}) => ({ id: '1', status: 'ACTIVE', radiusMeters: 200, ...paulista, ...over })

test('distância em metros', () => {
  assert.equal(distanceMeters(paulista, paulista), 0)
  assert.ok(Math.abs(distanceMeters(paulista, northOf(paulista, 500)) - 500) < 1)
})

test('chega dentro do raio, não antes', () => {
  assert.equal(alarmsReached(northOf(paulista, 201), [alarm()]).length, 0)
  assert.equal(alarmsReached(northOf(paulista, 199), [alarm()]).length, 1)
})

test('alarme que já disparou não conta', () => {
  assert.equal(alarmsReached(paulista, [alarm({ status: 'TRIGGERED' })]).length, 0)
})

test('dois alarmes no mesmo lugar chegam juntos', () => {
  assert.equal(alarmsReached(paulista, [alarm(), alarm({ id: '2' })]).length, 2)
})

test('só avisa o servidor na primeira leitura ou depois de 30 m', () => {
  assert.equal(movedEnough(paulista, null), true)
  assert.equal(movedEnough(northOf(paulista, 29), paulista), false)
  assert.equal(movedEnough(northOf(paulista, 31), paulista), true)
})
