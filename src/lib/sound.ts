/**
 * Zero-dependency Web Audio synthesizer for instant, high-volume buzzer audio.
 * Unlocked synchronously inside user pointer/click gestures.
 */

let sharedCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctx) return null
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new Ctx()
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {})
  }
  return sharedCtx
}

export function unlockAudio() {
  try {
    getAudioContext()
  } catch {
    // Ignore audio unlock failures
  }
}

/**
 * Loud, punchy classroom game-show buzzer sound played immediately on tap.
 */
export function playBuzzerSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    const duration = 0.42

    // Compressor maximizes perceived loudness without digital clipping
    const compressor = ctx.createDynamicsCompressor()
    compressor.threshold.setValueAtTime(-14, now)
    compressor.knee.setValueAtTime(12, now)
    compressor.ratio.setValueAtTime(10, now)
    compressor.attack.setValueAtTime(0.002, now)
    compressor.release.setValueAtTime(0.15, now)

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2400, now)
    filter.frequency.exponentialRampToValueAtTime(1100, now + duration)

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.001, now)
    master.gain.linearRampToValueAtTime(1.0, now + 0.008)
    master.gain.setValueAtTime(0.95, now + duration - 0.1)
    master.gain.exponentialRampToValueAtTime(0.001, now + duration)

    filter.connect(compressor)
    compressor.connect(master)
    master.connect(ctx.destination)

    const voices: Array<{ type: OscillatorType; freq: number; gain: number }> = [
      { type: 'sawtooth', freq: 185, gain: 0.55 },
      { type: 'square', freq: 277.18, gain: 0.4 },
      { type: 'sawtooth', freq: 370, gain: 0.45 },
      { type: 'triangle', freq: 92.5, gain: 0.5 },
    ]

    voices.forEach((v, idx) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = v.type
      osc.frequency.setValueAtTime(v.freq, now)
      g.gain.setValueAtTime(v.gain, now)
      osc.connect(g)
      g.connect(filter)
      osc.start(now)
      osc.stop(now + duration)
      if (idx === 0) {
        osc.onended = () => {
          filter.disconnect()
          compressor.disconnect()
          master.disconnect()
        }
      }
    })
  } catch {
    // Ignore audio errors on unsupported devices
  }
}

/**
 * Short double-tone alert for the host screen when a player buzzes first.
 */
export function playHostAlertSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    const notes = [587.33, 880]
    notes.forEach((freq, i) => {
      const start = now + i * 0.09
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(freq, start)
      g.gain.setValueAtTime(0.001, start)
      g.gain.linearRampToValueAtTime(0.7, start + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.23)
    })
  } catch {
    // Ignore audio errors
  }
}

/**
 * Distinct low double-beep when the read/answer timer expires.
 */
export function playTimeUpSound() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    ;[0, 0.16].forEach((offset) => {
      const start = now + offset
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(220, start)
      g.gain.setValueAtTime(0.001, start)
      g.gain.linearRampToValueAtTime(0.45, start + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.13)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.14)
    })
  } catch {
    // Ignore audio errors
  }
}

/**
 * Sparkle chime when the host awards or deducts points.
 */
export function playScoreTwinkle(positive: boolean) {
  try {
    const ctx = getAudioContext()
    if (!ctx) return

    const now = ctx.currentTime
    const notes = positive ? [659.25, 880, 1174.66] : [392, 293.66]
    notes.forEach((freq, i) => {
      const start = now + i * 0.065
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, start)
      g.gain.setValueAtTime(0.001, start)
      g.gain.linearRampToValueAtTime(0.55, start + 0.01)
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.2)
      osc.connect(g)
      g.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 0.21)
    })
  } catch {
    // Ignore audio errors
  }
}
