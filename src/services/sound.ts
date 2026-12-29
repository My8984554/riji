import type { AmbientSoundKind } from '../types/riji'

let audioCtx: AudioContext | null = null

interface AmbientNodes {
  kind: AmbientSoundKind
  source: AudioBufferSourceNode
  gain: GainNode
  extraNodes: AudioNode[]
}

let activeAmbient: AmbientNodes | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!audioCtx) {
    audioCtx = new Ctx()
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {})
  }
  return audioCtx
}

export function playGentleChime(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const notes: ReadonlyArray<{ freq: number; start: number; dur: number; gain: number }> = [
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

export function playCheckTick(): void {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, now)
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.065)
    env.gain.setValueAtTime(0.0001, now)
    env.gain.exponentialRampToValueAtTime(0.075, now + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11)
    osc.connect(env)
    env.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.13)
  } catch {}
}

function stopActiveAmbient(): void {
  if (!activeAmbient) return
  const current = activeAmbient
  activeAmbient = null
  try {
    const ctx = audioCtx
    if (ctx) {
      const now = ctx.currentTime
      current.gain.gain.cancelScheduledValues(now)
      current.gain.gain.setTargetAtTime(0.0001, now, 0.08)
    }
    setTimeout(() => {
      try {
        current.source.stop()
        current.source.disconnect()
        current.extraNodes.forEach((n) => {
          try {
            if ('stop' in n && typeof (n as OscillatorNode).stop === 'function') {
              ;(n as OscillatorNode).stop()
            }
          } catch {}
          try {
            n.disconnect()
          } catch {}
        })
        current.gain.disconnect()
      } catch {}
    }, 260)
  } catch {}
}

function buildNoiseBuffer(ctx: AudioContext, kind: Exclude<AmbientSoundKind, 'off'>): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = sampleRate * 4
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const data = buffer.getChannelData(0)

  if (kind === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.96900 * b2 + white * 0.1538520
      b3 = 0.86650 * b3 + white * 0.3104856
      b4 = 0.55000 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.0168980
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045
      b6 = white * 0.115926
    }
  } else {
    // Brownish-filtered smooth base for rain / breeze
    let last = 0
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1
      last = (last + 0.04 * white) / 1.04
      const sparkle = kind === 'rain' ? white * 0.18 : white * 0.04
      data[i] = (last * 2.2 + sparkle) * 0.35
    }
  }
  return buffer
}

export function setAmbientNoise(kind: AmbientSoundKind): void {
  if (kind === 'off') {
    stopActiveAmbient()
    return
  }
  if (activeAmbient?.kind === kind) return
  stopActiveAmbient()

  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const source = ctx.createBufferSource()
    source.buffer = buildNoiseBuffer(ctx, kind)
    source.loop = true

    const filter = ctx.createBiquadFilter()
    const extraNodes: AudioNode[] = [filter]
    if (kind === 'rain') {
      filter.type = 'bandpass'
      filter.frequency.value = 1150
      filter.Q.value = 0.55
    } else if (kind === 'breeze') {
      filter.type = 'lowpass'
      filter.frequency.value = 420
      filter.Q.value = 0.7
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.type = 'sine'
      lfo.frequency.value = 0.14
      lfoGain.gain.value = 140
      lfo.connect(lfoGain)
      lfoGain.connect(filter.frequency)
      lfo.start()
      extraNodes.push(lfo, lfoGain)
    } else {
      filter.type = 'lowpass'
      filter.frequency.value = 1600
    }

    const gain = ctx.createGain()
    const targetVolume = kind === 'rain' ? 0.16 : kind === 'breeze' ? 0.22 : 0.14
    const now = ctx.currentTime
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(targetVolume, now + 0.5)

    source.connect(filter)
    filter.connect(gain)
    gain.connect(ctx.destination)
    source.start()

    activeAmbient = { kind, source, gain, extraNodes }
  } catch {}
}
