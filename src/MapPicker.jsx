import React, { useEffect, useMemo, useState } from 'react'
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

function ClickToSet({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

function Recenter({ center }) {
  const map = useMap()
  useEffect(() => {
    if (!center) return
    const [lat, lng] = center
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return
    const current = map.getCenter()
    const dist = Math.abs(current.lat - lat) + Math.abs(current.lng - lng)
    if (dist > 0.0001) map.setView([lat, lng], Math.max(map.getZoom(), 15), { animate: true })
  }, [center, map])
  return null
}

export default function MapPicker({
  latitude,
  longitude,
  onChange,
  radiusMeters,
  height = 280,
  label = 'Selecione no mapa',
}) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')

  const lat = Number(latitude)
  const lng = Number(longitude)
  const hasPoint = Number.isFinite(lat) && Number.isFinite(lng)
  const center = useMemo(() => (hasPoint ? [lat, lng] : DEFAULT_CENTER), [hasPoint, lat, lng])

  function pick(latVal, lngVal) {
    onChange(Number(latVal.toFixed(6)), Number(lngVal.toFixed(6)))
  }

  async function search(e) {
    e.preventDefault()
    const q = query.trim()
    if (!q) return
    setSearching(true)
    setSearchError('')
    setResults([])
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`
      const res = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setResults(Array.isArray(data) ? data : [])
      if (!data || data.length === 0) setSearchError('Nenhum local encontrado. Tente outro termo.')
    } catch (err) {
      setSearchError('Não foi possível buscar o local. Tente novamente.')
    } finally {
      setSearching(false)
    }
  }

  function chooseResult(r) {
    const nlat = Number(r.lat)
    const nlng = Number(r.lon)
    if (Number.isFinite(nlat) && Number.isFinite(nlng)) {
      pick(nlat, nlng)
      setResults([])
      setQuery((r.display_name || '').split(',').slice(0, 2).join(', ') || query)
    }
  }

  return (
    <div className="map-picker">
      <div className="map-picker-head">
        <span className="field-label">{label}</span>
        <span className="muted small">Clique no mapa ou busque um endereço</span>
      </div>

      <form className="map-search" onSubmit={search}>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar endereço ou lugar (ex.: Av. Paulista, São Paulo)"
          aria-label="Buscar endereço"
        />
        <button type="submit" className="btn" disabled={searching}>{searching ? 'Buscando...' : 'Buscar'}</button>
      </form>

      {searchError && <div className="map-search-error">{searchError}</div>}
      {results.length > 0 && (
        <ul className="map-results">
          {results.map((r) => (
            <li key={r.place_id}>
              <button type="button" onClick={() => chooseResult(r)}>
                {r.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="map-wrap" style={{ height }}>
        <MapContainer center={center} zoom={hasPoint ? 15 : 13} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickToSet onPick={pick} />
          <Recenter center={hasPoint ? [lat, lng] : null} />
          {hasPoint && <Marker position={[lat, lng]} />}
          {hasPoint && Number.isFinite(Number(radiusMeters)) && Number(radiusMeters) > 0 && (
            <Circle center={[lat, lng]} radius={Number(radiusMeters)} pathOptions={{ color: '#1f7a5c', fillColor: '#2f9a76', fillOpacity: 0.12, weight: 2 }} />
          )}
        </MapContainer>
      </div>

      <div className="map-coords">
        <span className="coord-pill"><span className="muted">Lat</span> {hasPoint ? lat.toFixed(6) : '—'}</span>
        <span className="coord-pill"><span className="muted">Lng</span> {hasPoint ? lng.toFixed(6) : '—'}</span>
        {hasPoint && <span className="muted small map-hint">Coordenadas preenchidas pelo mapa.</span>}
      </div>
    </div>
  )
}
