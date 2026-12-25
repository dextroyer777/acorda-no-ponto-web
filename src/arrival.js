const EARTH_RADIUS_METERS = 6371000

// Mesmo limiar do backend (app.arrival.movement-threshold-meters)
export const MOVEMENT_METERS = 30

const toRad = (degrees) => (degrees * Math.PI) / 180

export function distanceMeters(from, to) {
  const dLat = toRad(to.latitude - from.latitude)
  const dLon = toRad(to.longitude - from.longitude)
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(from.latitude)) * Math.cos(toRad(to.latitude)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(a))
}

/** Alarmes ativos cujo raio contém a posição. */
export function alarmsReached(position, alarms) {
  return alarms.filter((alarm) => alarm.status === 'ACTIVE' && distanceMeters(position, alarm) <= alarm.radiusMeters)
}

/** Verdadeiro na primeira leitura e a cada deslocamento relevante depois dela. */
export function movedEnough(position, lastReported) {
  return !lastReported || distanceMeters(lastReported, position) >= MOVEMENT_METERS
}
