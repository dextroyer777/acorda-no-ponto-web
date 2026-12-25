import React, { useEffect, useRef, useState } from 'react'
import useSpringSize from './useSpringSize'

const HEAD_HEIGHT = 46
const BORDER = 2

/** Ilha no topo do mapa: fechada, diz o essencial; aberta, mostra o que vier em children. */
export default function StatusIsland({ tone, title, detail, children }) {
  const [open, setOpen] = useState(false)
  const [size, setSize] = useState({ head: 0, body: 0, bodyWidth: 0 })
  const island = useRef(null)
  const head = useRef(null)
  const body = useRef(null)

  useEffect(() => {
    const measure = () => setSize({
      head: head.current.offsetWidth,
      body: body.current.offsetHeight,
      bodyWidth: body.current.offsetWidth,
    })
    const observer = new ResizeObserver(measure)
    observer.observe(head.current)
    observer.observe(body.current)
    return () => observer.disconnect()
  }, [])

  useSpringSize(
    island,
    size.head && (open ? Math.max(size.bodyWidth, size.head) : size.head) + BORDER,
    HEAD_HEIGHT + (open ? size.body : 0) + BORDER,
    open,
  )

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    const onPress = (e) => { if (!island.current.contains(e.target)) setOpen(false) }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPress)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPress)
    }
  }, [open])

  function closeIfAsked(e) {
    if (e.target.closest('[data-close-island]')) setOpen(false)
  }

  return (
    <div ref={island} className={`island ${open ? 'open' : ''}`}>
      <button
        ref={head}
        type="button"
        className="island-head"
        aria-expanded={open}
        aria-controls="island-body"
        onClick={() => setOpen((current) => !current)}
      >
        <span className={`lamp ${tone}`} aria-hidden="true" />
        <strong>{title}</strong>
        {detail && <span className="island-detail">{detail}</span>}
      </button>
      <div ref={body} id="island-body" className="island-body" inert={open ? undefined : ''} onClick={closeIfAsked}>
        {children}
      </div>
    </div>
  )
}
