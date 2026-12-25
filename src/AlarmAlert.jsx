import React, { useEffect } from 'react'
import { startRinging } from './ringer'

function formatTime(iso) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('pt-BR', { hour12: false })
}

export default function AlarmAlert({ alert, onClose, onRepeat }) {
  useEffect(() => (alert ? startRinging() : undefined), [alert])

  if (!alert) return null

  return (
    <div className="alarm-overlay" role="alertdialog" aria-modal="true" aria-labelledby="alarm-title">
      <div className="alarm-modal">
        <div className="alarm-bell" aria-hidden="true">
          <span className="alarm-bell-ring" />
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.73 21a2 2 0 0 1-3.46 0" />
          </svg>
        </div>

        <p className="alarm-eyebrow">Alarme de chegada</p>
        <h2 id="alarm-title">Você chegou ao destino!</h2>
        <p className="alarm-destination">{alert.name || 'Ponto de destino'}</p>

        <div className="alarm-meta">
          <div>
            <span>Disparado às</span>
            <strong>{formatTime(alert.triggeredAt)}</strong>
          </div>
          <div>
            <span>Distância reportada</span>
            <strong>{alert.distance || 'Dentro do raio'}</strong>
          </div>
          {alert.pausedAt && (
            <div>
              <span>Serviço pausado às</span>
              <strong>{formatTime(alert.pausedAt)}</strong>
            </div>
          )}
        </div>

        {alert.mock && <p className="alarm-mock-tag">Exemplo com dados mock (Av. Paulista)</p>}

        <div className="alarm-actions">
          {onRepeat && (
            <button type="button" className="btn" onClick={onRepeat}>
              Repetir exemplo
            </button>
          )}
          <button type="button" className="btn primary btn-lg" onClick={onClose}>
            Dispensar alarme
          </button>
        </div>
      </div>
    </div>
  )
}
