let audioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const win = window as Window & { webkitAudioContext?: typeof AudioContext }
  const Ctx = typeof AudioContext !== 'undefined' ? AudioContext : win.webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  const ctx = audioCtx
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {})
  }
  return ctx
}

export function playGentleChime(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    // Warm C-major pentatonic gentle bell arpeggio (C5 -> E5 -> G5 -> C6)
    const notes = [
      { freq: 523.25, start: 0, dur: 0.9, gain: 0.14 },
      { freq: 659.25, start: 0.16, dur: 0.95, gain: 0.13 },
      { freq: 783.99, start: 0.32, dur: 1.1, gain: 0.12 },
      { freq: 1046.5, start: 0.5, dur: 1.35, gain: 0.09 }
    ]

    notes.forEach(({ freq, start, dur, gain }) => {
      const osc = ctx.createOscillator()
      const env = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + start)

      env.gain.setValueAtTime(0.0001, now + start)
      env.gain.exponentialRampToValueAtTime(gain, now + start + 0.025)
      env.gain.exponentialRampToValueAtTime(0.0001, now + start + dur)

      osc.connect(env)
      env.connect(ctx.destination)
      osc.start(now + start)
      osc.stop(now + start + dur + 0.05)
    })
  } catch {
    // Audio playback may be unavailable in headless or muted environments
  }
}
