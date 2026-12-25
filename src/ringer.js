// Toque do alarme feito no próprio navegador, sem arquivo de áudio.
// O navegador só libera som depois de um toque na tela: por isso unlockSound() roda no primeiro gesto.
const RING_EVERY_MS = 1200
const BEEPS = [[880, 0], [1175, 0.2], [880, 0.4], [1175, 0.6]]
const VIBRATION = [500, 150, 500]

let context = null

export function unlockSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  context = context || new AudioContextClass()
  if (context.state !== 'running') context.resume().catch(() => {})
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

function ringOnce() {
  if (context?.state === 'running') BEEPS.forEach(([frequency, delay]) => beep(frequency, delay))
  navigator.vibrate?.(VIBRATION)
}

/** Toca e vibra até a função devolvida ser chamada. */
export function startRinging() {
  unlockSound()
  ringOnce()
  const timer = setInterval(ringOnce, RING_EVERY_MS)
  return () => {
    clearInterval(timer)
    navigator.vibrate?.(0)
  }
}
