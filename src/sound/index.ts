import { usePrefs } from '../store'

/** The only sounds Thirvive ever makes. Closed union: no click/hover/nav cues. */
export type Cue = 'worldEnter' | 'simStart' | 'simComplete' | 'planSaved' | 'actionVerified'

type Note = { f: number; t: number; d: number; g?: number; type?: OscillatorType }

const CUES: Record<Cue, Note[]> = {
  // soft rising fifth with a low pad
  worldEnter: [
    { f: 196, t: 0, d: 0.55, g: 0.05, type: 'sine' },
    { f: 293.66, t: 0.08, d: 0.48, g: 0.04, type: 'sine' },
    { f: 392, t: 0.16, d: 0.4, g: 0.03, type: 'triangle' },
  ],
  simStart: [{ f: 440, t: 0, d: 0.18, g: 0.035, type: 'sine' }],
  simComplete: [
    { f: 523.25, t: 0, d: 0.22, g: 0.04, type: 'sine' },
    { f: 659.25, t: 0.1, d: 0.3, g: 0.035, type: 'sine' },
  ],
  planSaved: [
    { f: 392, t: 0, d: 0.2, g: 0.04, type: 'triangle' },
    { f: 587.33, t: 0.09, d: 0.32, g: 0.035, type: 'sine' },
  ],
  actionVerified: [
    { f: 523.25, t: 0, d: 0.24, g: 0.035, type: 'sine' },
    { f: 659.25, t: 0.08, d: 0.26, g: 0.032, type: 'sine' },
    { f: 783.99, t: 0.16, d: 0.4, g: 0.03, type: 'sine' },
  ],
}

let ctx: AudioContext | null = null

export function playCue(cue: Cue): void {
  if (!usePrefs.getState().sound) return
  if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const now = ctx.currentTime + 0.01
    const master = ctx.createGain()
    master.gain.value = 0.9
    master.connect(ctx.destination)
    for (const n of CUES[cue]) {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = n.type ?? 'sine'
      osc.frequency.value = n.f
      const start = now + n.t
      g.gain.setValueAtTime(0, start)
      g.gain.linearRampToValueAtTime(n.g ?? 0.04, start + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, start + n.d)
      osc.connect(g).connect(master)
      osc.start(start)
      osc.stop(start + n.d + 0.05)
    }
  } catch {
    // audio unavailable: stay silent
  }
}
