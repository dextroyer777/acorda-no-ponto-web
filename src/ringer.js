// Toque do alarme feito no próprio navegador, sem arquivo de áudio.
// O navegador só libera som depois de um toque na tela: por isso unlockSound() roda nos cliques.
const RING_EVERY_MS = 1200
const BEEPS = [[880, 0], [1175, 0.2], [880, 0.4], [1175, 0.6]]
const VIBRATION = [500, 150, 500]

let context = null
const listeners = new Set()

const isReady = () => context?.state === 'running'
const notify = () => listeners.forEach((listener) => listener(isReady()))

/** Avisa quando o som fica liberado ou bloqueado; devolve a função que cancela o aviso. */
export function watchSound(listener) {
  listeners.add(listener)
  listener(isReady())
  return () => listeners.delete(listener)
}

export async function unlockSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  if (!context) {
    context = new AudioContextClass()
    context.onstatechange = notify
  }
  try {
    if (!isReady()) await context.resume()
  } catch {
    // continua bloqueado; a tela mostra o aviso
  }
  notify()
}

function beep(frequency, delay) {
  const start = context.currentTime + delay
  const oscillator = context.createOscillator()
  const volume = context.createGain()
  oscillator.type = 'square'
  oscillator.frequency.value = frequency
  volume.gain.setValueAtTime(0.0001, start)
  volume.gain.exponentialRampToValueAtTime(0.6, start + 0.02)
  volume.gain.exponentialRampToValueAtTime(0.0001, start + 0.17)
  oscillator.connect(volume).connect(context.destination)
  oscillator.start(start)
  oscillator.stop(start + 0.18)
}

function playTune() {
  if (isReady()) BEEPS.forEach(([frequency, delay]) => beep(frequency, delay))
}

/** Toca e vibra até a função devolvida ser chamada. */
export function startRinging() {
  let stopped = false
  const vibrate = () => navigator.vibrate?.(VIBRATION)

  vibrate()
  // liberar o som leva um instante: a primeira volta espera por ele
  unlockSound().then(() => { if (!stopped) playTune() })
  const timer = setInterval(() => {
    vibrate()
    playTune()
  }, RING_EVERY_MS)

  return () => {
    stopped = true
    clearInterval(timer)
    navigator.vibrate?.(0)
  }
}
