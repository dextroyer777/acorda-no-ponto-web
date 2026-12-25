import React, { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Circle, useMap, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

const DEFAULT_CENTER = [-23.5505, -46.6333]

const hereIcon = L.divIcon({
  className: 'here-icon',
  html: '<span class="here-pulse"></span><span class="here-dot"></span>',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
})

function ClickToSet({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

function SizeFix() {
  const map = useMap()
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 80)
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', onResize)
    }
  }, [map])
  return null
}

function PanTo({ focus }) {
  const map = useMap()
  useEffect(() => {
    if (!focus?.center) return
    const [lat, lng] = focus.center
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    map.setView([lat, lng], focus.zoom || 16, { animate: true })
  }, [focus?.key])
  return null
}

function RecenterButton({ center }) {
  const map = useMap()
  if (!center) return null
  return (
    <button
      type="button"
      className="recenter-btn"
      onClick={() => map.setView(center, 16, { animate: true })}
      aria-label="Ir para minha localização"
      title="Minha localização"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
      </svg>
    </button>
  )
}

export default function MapView({ me, destination, radiusMeters, onPick, locating, focus }) {
  const hasMe = Number.isFinite(me?.latitude) && Number.isFinite(me?.longitude)
  const hasDest = Number.isFinite(destination?.latitude) && Number.isFinite(destination?.longitude)
  const center = hasMe ? [me.latitude, me.longitude] : (hasDest ? [destination.latitude, destination.longitude] : DEFAULT_CENTER)

  return (
    <div className="map-shell">
      <MapContainer center={center} zoom={hasMe || hasDest ? 16 : 13} className="map-main" zoomControl={false} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <SizeFix />
        <ClickToSet onPick={onPick} />
        <PanTo focus={focus} />
        <RecenterButton center={hasMe ? [me.latitude, me.longitude] : null} />
        {hasMe && (
          <>
            <Marker position={[me.latitude, me.longitude]} icon={hereIcon} />
            {Number.isFinite(me.accuracy) && me.accuracy > 0 && me.accuracy < 2000 && (
              <Circle
                center={[me.latitude, me.longitude]}
                radius={me.accuracy}
                pathOptions={{ color: '#7aa7d6', fillColor: '#7aa7d6', fillOpacity: 0.08, weight: 1 }}
              />
            )}
          </>
        )}
        {hasDest && <Marker position={[destination.latitude, destination.longitude]} />}
        {hasDest && Number.isFinite(Number(radiusMeters)) && Number(radiusMeters) > 0 && (
          <Circle
            center={[destination.latitude, destination.longitude]}
            radius={Number(radiusMeters)}
            pathOptions={{ color: '#8fc7ab', fillColor: '#8fc7ab', fillOpacity: 0.13, weight: 2 }}
          />
        )}
      </MapContainer>

      {locating && (
        <div className="map-locating">
          <span className="spinner" /> Obtendo sua localização...
        </div>
      )}

      <div className="map-legend">
        <span className="legend-item"><span className="dot me" /> Você</span>
        <span className="legend-item"><span className="dot dest" /> Alarme</span>
      </div>
    </div>
  )
}
