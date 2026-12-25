import { useEffect } from 'react'

/** Mantém a tela acesa enquanto houver alarme ligado: com ela apagada, o navegador para o GPS. */
export default function useWakeLock(active) {
  useEffect(() => {
    if (!active || !navigator.wakeLock) return undefined
    let lock = null
    let finished = false

    async function acquire() {
      if (document.visibilityState !== 'visible') return
      try {
        const acquired = await navigator.wakeLock.request('screen')
        if (finished) acquired.release()
        else lock = acquired
      } catch {
        // bateria fraca ou navegador recusou: o aviso na tela continua valendo
      }
    }

    acquire()
    // o navegador solta a trava quando a página sai da frente
    document.addEventListener('visibilitychange', acquire)
    return () => {
      finished = true
      document.removeEventListener('visibilitychange', acquire)
      lock?.release()
    }
  }, [active])
}
