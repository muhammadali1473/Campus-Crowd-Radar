'use client'

// Short confirmation tones, made with the Web Audio API (no audio files).
let ctx: AudioContext | null = null

export function unlockSound() {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
}

function tone(freq: number, start: number, length: number, volume = 0.15) {
  if (!ctx) return
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'sine'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, ctx.currentTime + start)
  gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(ctx.currentTime + start)
  osc.stop(ctx.currentTime + start + length + 0.05)
}

export const beep = {
  ok: () => { tone(740, 0, 0.14); tone(988, 0.12, 0.2) },
  late: () => { tone(660, 0, 0.16); tone(660, 0.2, 0.16) },
  fail: () => tone(220, 0, 0.3),
}
