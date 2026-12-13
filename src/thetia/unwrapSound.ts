/* The sound of unwrapping the advent gift, made in the browser with Web Audio (no audio file to load):
   a satin ribbon pulled loose, paper rustling open, then a soft wintry chime as the calendar appears.
   Only ever played from the tap on the gift, so browsers allow it. */
type Ctx = AudioContext
let shared: Ctx | null = null

function noise(ctx: Ctx, seconds: number) {
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  return src
}

/** Satin ribbon sliding off: a quick rising swish. */
function swish(ctx: Ctx, out: AudioNode, at: number) {
  const src = noise(ctx, .35), bp = ctx.createBiquadFilter(), g = ctx.createGain()
  bp.type = 'bandpass'; bp.Q.value = 1.2
  bp.frequency.setValueAtTime(900, at); bp.frequency.exponentialRampToValueAtTime(4200, at + .3)
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(.5, at + .06); g.gain.exponentialRampToValueAtTime(.001, at + .33)
  src.connect(bp).connect(g).connect(out); src.start(at); src.stop(at + .35)
}

/** Wrapping paper crinkling open: many tiny, uneven crackles. */
function rustle(ctx: Ctx, out: AudioNode, at: number, seconds: number) {
  const src = noise(ctx, seconds), hp = ctx.createBiquadFilter(), g = ctx.createGain()
  hp.type = 'highpass'; hp.frequency.value = 1800
  g.gain.setValueAtTime(0, at)
  for (let t = 0; t < seconds; t += .025 + Math.random() * .045) {
    const peak = (.15 + Math.random() * .5) * (1 - t / seconds * .6)
    g.gain.setValueAtTime(.02, at + t); g.gain.linearRampToValueAtTime(peak, at + t + .006); g.gain.exponentialRampToValueAtTime(.02, at + t + .03)
  }
  g.gain.linearRampToValueAtTime(0, at + seconds)
  src.connect(hp).connect(g).connect(out); src.start(at); src.stop(at + seconds)
}

/** A soft bell chime, like frost catching the light. */
function chime(ctx: Ctx, out: AudioNode, at: number) {
  ;[1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) => {
    const t = at + i * .085, o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain()
    o.type = 'sine'; o.frequency.value = f
    o2.type = 'sine'; o2.frequency.value = f * 2.76 // bell overtone
    const g2 = ctx.createGain(); g2.gain.value = .18
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .01); g.gain.exponentialRampToValueAtTime(.0008, t + 1.6)
    o.connect(g); o2.connect(g2).connect(g); g.connect(out)
    o.start(t); o2.start(t); o.stop(t + 1.7); o2.stop(t + 1.7)
  })
}

export function playUnwrap() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    shared ??= new AC()
    const ctx = shared
    void ctx.resume()
    const master = ctx.createGain()
    master.gain.value = .55
    master.connect(ctx.destination)
    const now = ctx.currentTime + .02
    swish(ctx, master, now)          // bow pops, ribbon slides off
    rustle(ctx, master, now + .3, .9) // lid lifts, paper falls open
    chime(ctx, master, now + .75)     // the calendar rises
  } catch { /* sound is a nice extra; never break the unwrap */ }
}
