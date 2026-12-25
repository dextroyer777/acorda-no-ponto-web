import { useEffect, useRef } from 'react'

const STIFFNESS = 15
const DAMPING_OPEN = 0.74 // passa uns 3% do tamanho e assenta
const DAMPING_CLOSE = 1 // fechar nunca quica

/** Leva largura e altura do elemento até o alvo como uma mola. Parada, não gasta quadro. */
export default function useSpringSize(ref, width, height, open) {
  const motion = useRef(null)

  useEffect(() => {
    const element = ref.current
    if (!element || !width || !height) return undefined

    const paint = ({ w, h }) => {
      element.style.width = `${w}px`
      element.style.height = `${h}px`
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!motion.current || still) {
      motion.current = { w: width, h: height, vw: 0, vh: 0 }
      paint(motion.current)
      return undefined
    }

    const damping = open ? DAMPING_OPEN : DAMPING_CLOSE
    const state = motion.current
    let frame = 0
    let last = performance.now()

    function step(now) {
      // passos curtos: com o quadro atrasado, a mola não dispara
      let elapsed = Math.min((now - last) / 1000, 0.064)
      last = now
      while (elapsed > 0) {
        const dt = Math.min(elapsed, 0.008)
        state.vw += (STIFFNESS ** 2 * (width - state.w) - 2 * damping * STIFFNESS * state.vw) * dt
        state.vh += (STIFFNESS ** 2 * (height - state.h) - 2 * damping * STIFFNESS * state.vh) * dt
        state.w += state.vw * dt
        state.h += state.vh * dt
        elapsed -= dt
      }
      const resting = Math.abs(width - state.w) + Math.abs(height - state.h) < 0.3
        && Math.abs(state.vw) + Math.abs(state.vh) < 4
      if (resting) Object.assign(state, { w: width, h: height, vw: 0, vh: 0 })
      else frame = requestAnimationFrame(step)
      paint(state)
    }

    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [ref, width, height, open])
}
