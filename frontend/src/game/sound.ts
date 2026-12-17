/**
 * Âm thanh được tổng hợp trực tiếp bằng Web Audio API (không cần file âm thanh).
 */
type Stoppable = { stop: () => void }

const MASTER_VOLUME = 0.55

export class SoundFX {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noise: AudioBuffer | null = null
  private loops = new Set<Stoppable>()
  private last: Record<string, number> = {}
  muted = false

  unlock() {
    if (!this.ctx) {
      const AC =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -16
      comp.ratio.value = 8
      const master = ctx.createGain()
      master.gain.value = this.muted ? 0 : MASTER_VOLUME
      master.connect(comp)
      comp.connect(ctx.destination)
      const len = ctx.sampleRate * 2
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      this.ctx = ctx
      this.master = master
      this.noise = buf
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }

  setMuted(muted: boolean) {
    this.muted = muted
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.ctx.currentTime, 0.05)
  }

  stopAll() {
    for (const l of this.loops) l.stop()
    this.loops.clear()
  }

  dispose() {
    this.stopAll()
    void this.ctx?.close()
    this.ctx = null
    this.master = null
  }

  /* ------------------------------ tiện ích nội bộ ----------------------------- */

  private ready(key?: string, gapMs = 0): AudioContext | null {
    if (!this.ctx || !this.master || this.muted || this.ctx.state !== 'running') return null
    if (key) {
      const now = performance.now()
      if (now - (this.last[key] ?? 0) < gapMs) return null
      this.last[key] = now
    }
    return this.ctx
  }

  private noiseSrc(ctx: AudioContext): AudioBufferSourceNode {
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    src.loop = true
    return src
  }

  private filter(ctx: AudioContext, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    return f
  }

  /** Tạo GainNode với đường bao attack/decay dạng mũ */
  private env(ctx: AudioContext, t: number, attack: number, peak: number, decay: number): GainNode {
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
    return g
  }

  /** Âm kéo dài (gió, mưa, rung) có fade in/out và có thể dừng sớm */
  private sustain(ctx: AudioContext, duration: number, volume: number, fadeIn = 0.6, fadeOut = 1.2) {
    const t = ctx.currentTime
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(volume, t + fadeIn)
    g.gain.setValueAtTime(volume, t + Math.max(fadeIn, duration - fadeOut))
    g.gain.linearRampToValueAtTime(0.0001, t + duration)
    g.connect(this.master!)
    return g
  }

  private track(nodes: (AudioScheduledSourceNode | null)[], gain: GainNode, endAt: number) {
    const ctx = this.ctx!
    const handle: Stoppable = {
      stop: () => {
        try {
          gain.gain.cancelScheduledValues(ctx.currentTime)
          gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.08)
          for (const n of nodes) n?.stop(ctx.currentTime + 0.4)
        } catch {
          /* đã dừng */
        }
        this.loops.delete(handle)
      },
    }
    this.loops.add(handle)
    for (const n of nodes) n?.stop(endAt)
    nodes[0]?.addEventListener('ended', () => this.loops.delete(handle))
    return handle
  }

  /* --------------------------------- hiệu ứng -------------------------------- */

  explosion(size = 1) {
    const ctx = this.ready('explosion', 40)
    if (!ctx) return
    const t = ctx.currentTime
    const s = Math.min(1.6, size)
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 2600)
    lp.frequency.setValueAtTime(2600, t)
    lp.frequency.exponentialRampToValueAtTime(60, t + 0.5 + 0.8 * s)
    const g = this.env(ctx, t, 0.005, 0.85 * s, 0.7 + 0.9 * s)
    src.connect(lp).connect(g).connect(this.master!)
    src.start(t, Math.random() * 1.5)
    src.stop(t + 2 + s)
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(120, t)
    o.frequency.exponentialRampToValueAtTime(30, t + 0.55)
    const og = this.env(ctx, t, 0.004, 0.9 * s, 0.5 + 0.4 * s)
    o.connect(og).connect(this.master!)
    o.start(t)
    o.stop(t + 1.4 + s)
  }

  nuke() {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 1400)
    lp.frequency.setValueAtTime(1400, t)
    lp.frequency.exponentialRampToValueAtTime(35, t + 5)
    const g = this.env(ctx, t, 0.01, 1.2, 6)
    src.connect(lp).connect(g).connect(this.master!)
    src.start(t)
    src.stop(t + 7)
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(70, t)
    o.frequency.exponentialRampToValueAtTime(18, t + 3.5)
    const og = this.env(ctx, t, 0.01, 1.2, 4)
    o.connect(og).connect(this.master!)
    o.start(t)
    o.stop(t + 4.5)
  }

  whistle(duration = 1.2, volume = 0.12) {
    const ctx = this.ready('whistle', 90)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sine'
    o.frequency.setValueAtTime(2300, t)
    o.frequency.exponentialRampToValueAtTime(420, t + duration)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(volume, t + 0.15)
    g.gain.setValueAtTime(volume, t + duration * 0.9)
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration + 0.05)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + duration + 0.1)
  }

  fuse(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const src = this.noiseSrc(ctx)
    const hp = this.filter(ctx, 'highpass', 3500)
    const g = this.sustain(ctx, duration, 0.07, 0.05, 0.1)
    src.connect(hp).connect(g)
    src.start()
    this.track([src], g, ctx.currentTime + duration)
  }

  crackle() {
    const ctx = this.ready('crackle', 55)
    if (!ctx) return
    const t = ctx.currentTime
    const src = this.noiseSrc(ctx)
    const bp = this.filter(ctx, 'bandpass', 1800 + Math.random() * 2200, 1.2)
    const g = this.env(ctx, t, 0.002, 0.08 + Math.random() * 0.12, 0.03 + Math.random() * 0.06)
    src.connect(bp).connect(g).connect(this.master!)
    src.start(t, Math.random())
    src.stop(t + 0.15)
  }

  whoosh() {
    const ctx = this.ready('whoosh', 100)
    if (!ctx) return
    const t = ctx.currentTime
    const src = this.noiseSrc(ctx)
    const bp = this.filter(ctx, 'bandpass', 250, 0.9)
    bp.frequency.setValueAtTime(250, t)
    bp.frequency.exponentialRampToValueAtTime(2200, t + 0.5)
    const g = this.env(ctx, t, 0.08, 0.5, 0.7)
    src.connect(bp).connect(g).connect(this.master!)
    src.start(t)
    src.stop(t + 1)
  }

  thunder() {
    const ctx = this.ready('thunder', 120)
    if (!ctx) return
    const t = ctx.currentTime
    const crack = this.noiseSrc(ctx)
    const hp = this.filter(ctx, 'highpass', 1200)
    const cg = this.env(ctx, t, 0.002, 0.7, 0.18)
    crack.connect(hp).connect(cg).connect(this.master!)
    crack.start(t)
    crack.stop(t + 0.3)
    const rumble = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 320)
    lp.frequency.setValueAtTime(320, t)
    lp.frequency.exponentialRampToValueAtTime(70, t + 2.5)
    const rg = this.env(ctx, t + 0.05, 0.1, 0.9, 2.6)
    rumble.connect(lp).connect(rg).connect(this.master!)
    rumble.start(t, Math.random())
    rumble.stop(t + 3.2)
  }

  groan() {
    const ctx = this.ready('groan', 350)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    const base = 75 + Math.random() * 45
    o.frequency.setValueAtTime(base * 1.15, t)
    o.frequency.linearRampToValueAtTime(base * 0.8, t + 1.1)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 5 + Math.random() * 3
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 7
    lfo.connect(lfoGain).connect(o.frequency)
    const lp = this.filter(ctx, 'lowpass', 650, 3)
    const g = this.env(ctx, t, 0.18, 0.11, 1)
    o.connect(lp).connect(g).connect(this.master!)
    o.start(t)
    lfo.start(t)
    o.stop(t + 1.3)
    lfo.stop(t + 1.3)
  }

  ufoHum(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const g = this.sustain(ctx, duration, 0.07, 1, 1.5)
    const o = ctx.createOscillator()
    o.frequency.value = 320
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 6
    const lg = ctx.createGain()
    lg.gain.value = 70
    lfo.connect(lg).connect(o.frequency)
    const o2 = ctx.createOscillator()
    o2.type = 'triangle'
    o2.frequency.value = 160
    o.connect(g)
    o2.connect(g)
    o.start()
    o2.start()
    lfo.start()
    this.track([o, o2, lfo], g, ctx.currentTime + duration)
  }

  beam(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const g = this.sustain(ctx, duration, 0.06, 0.3, 0.5)
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = 110
    const bp = this.filter(ctx, 'bandpass', 900, 4)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 3
    const lg = ctx.createGain()
    lg.gain.value = 500
    lfo.connect(lg).connect(bp.frequency)
    o.connect(bp).connect(g)
    o.start()
    lfo.start()
    this.track([o, lfo], g, ctx.currentTime + duration)
  }

  laser() {
    const ctx = this.ready('laser', 60)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'square'
    o.frequency.setValueAtTime(1900, t)
    o.frequency.exponentialRampToValueAtTime(160, t + 0.2)
    const g = this.env(ctx, t, 0.005, 0.07, 0.2)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + 0.3)
  }

  zap() {
    const ctx = this.ready('zap', 200)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'triangle'
    o.frequency.setValueAtTime(200, t)
    o.frequency.exponentialRampToValueAtTime(2400, t + 0.6)
    const g = this.env(ctx, t, 0.02, 0.15, 0.6)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + 0.8)
  }

  wind(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const src = this.noiseSrc(ctx)
    const bp = this.filter(ctx, 'bandpass', 500, 0.9)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = 0.35
    const lg = ctx.createGain()
    lg.gain.value = 280
    lfo.connect(lg).connect(bp.frequency)
    const g = this.sustain(ctx, duration, 0.5, 1.2, 2)
    src.connect(bp).connect(g)
    src.start()
    lfo.start()
    this.track([src, lfo], g, ctx.currentTime + duration)
  }

  rain(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const src = this.noiseSrc(ctx)
    const hp = this.filter(ctx, 'highpass', 900)
    const lp = this.filter(ctx, 'lowpass', 7000)
    const g = this.sustain(ctx, duration, 0.16, 1.5, 2.5)
    src.connect(hp).connect(lp).connect(g)
    src.start()
    this.track([src], g, ctx.currentTime + duration)
  }

  rumble(duration: number, volume = 0.6) {
    const ctx = this.ready()
    if (!ctx) return
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 110)
    const g = this.sustain(ctx, duration, volume, 1, 1.8)
    src.connect(lp).connect(g)
    src.start()
    this.track([src], g, ctx.currentTime + duration)
  }

  rustle(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const src = this.noiseSrc(ctx)
    const hp = this.filter(ctx, 'highpass', 2600)
    const g = this.sustain(ctx, duration, 0.09, 0.8, 1.5)
    const lfo = ctx.createOscillator()
    lfo.type = 'square'
    lfo.frequency.value = 9
    const lg = ctx.createGain()
    lg.gain.value = 0.03
    lfo.connect(lg).connect(g.gain)
    src.connect(hp).connect(g)
    src.start()
    lfo.start()
    this.track([src, lfo], g, ctx.currentTime + duration)
  }

  siren(duration: number) {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'sawtooth'
    for (let k = 0; k < duration / 0.6; k++) {
      o.frequency.setValueAtTime(k % 2 ? 620 : 880, t + k * 0.6)
      o.frequency.linearRampToValueAtTime(k % 2 ? 880 : 620, t + (k + 1) * 0.6)
    }
    const lp = this.filter(ctx, 'lowpass', 1800)
    const g = this.sustain(ctx, duration, 0.08, 0.2, 0.4)
    o.connect(lp).connect(g)
    o.start(t)
    this.track([o], g, t + duration)
  }

  stomp() {
    const ctx = this.ready('stomp', 80)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(75, t)
    o.frequency.exponentialRampToValueAtTime(26, t + 0.4)
    const og = this.env(ctx, t, 0.004, 1, 0.45)
    o.connect(og).connect(this.master!)
    o.start(t)
    o.stop(t + 0.6)
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 220)
    const g = this.env(ctx, t, 0.004, 0.7, 0.35)
    src.connect(lp).connect(g).connect(this.master!)
    src.start(t, Math.random())
    src.stop(t + 0.5)
  }

  roar() {
    const ctx = this.ready('roar', 800)
    if (!ctx) return
    const t = ctx.currentTime
    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(1024)
    for (let i = 0; i < curve.length; i++) {
      const x = (i / curve.length) * 2 - 1
      curve[i] = Math.tanh(x * 4)
    }
    shaper.curve = curve
    const bp = this.filter(ctx, 'bandpass', 650, 0.8)
    const g = this.env(ctx, t, 0.12, 0.5, 1.8)
    const oscs: OscillatorNode[] = []
    for (const detune of [0, 7, -9]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.detune.value = detune * 10
      o.frequency.setValueAtTime(190, t)
      o.frequency.linearRampToValueAtTime(150, t + 0.6)
      o.frequency.exponentialRampToValueAtTime(60, t + 1.9)
      o.connect(shaper)
      oscs.push(o)
    }
    const src = this.noiseSrc(ctx)
    const nbp = this.filter(ctx, 'bandpass', 1100, 1)
    src.connect(nbp).connect(shaper)
    shaper.connect(bp).connect(g).connect(this.master!)
    for (const o of oscs) {
      o.start(t)
      o.stop(t + 2.1)
    }
    src.start(t)
    src.stop(t + 2.1)
  }

  thud() {
    const ctx = this.ready('thud', 60)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(140, t)
    o.frequency.exponentialRampToValueAtTime(45, t + 0.25)
    const g = this.env(ctx, t, 0.003, 0.7, 0.3)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + 0.4)
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 500)
    const ng = this.env(ctx, t, 0.003, 0.4, 0.15)
    src.connect(lp).connect(ng).connect(this.master!)
    src.start(t, Math.random())
    src.stop(t + 0.25)
  }

  punch() {
    const ctx = this.ready('punch', 50)
    if (!ctx) return
    const t = ctx.currentTime
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 1100)
    const g = this.env(ctx, t, 0.002, 0.55, 0.09)
    src.connect(lp).connect(g).connect(this.master!)
    src.start(t, Math.random())
    src.stop(t + 0.15)
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(170, t)
    o.frequency.exponentialRampToValueAtTime(55, t + 0.12)
    const og = this.env(ctx, t, 0.002, 0.6, 0.13)
    o.connect(og).connect(this.master!)
    o.start(t)
    o.stop(t + 0.2)
  }

  crunch() {
    const ctx = this.ready('crunch', 120)
    if (!ctx) return
    const t = ctx.currentTime
    for (let k = 0; k < 4; k++) {
      const src = this.noiseSrc(ctx)
      const bp = this.filter(ctx, 'bandpass', 1400 + Math.random() * 1500, 1.5)
      const g = this.env(ctx, t + k * 0.07, 0.003, 0.35, 0.06)
      src.connect(bp).connect(g).connect(this.master!)
      src.start(t + k * 0.07, Math.random())
      src.stop(t + k * 0.07 + 0.1)
    }
  }

  collapse() {
    const ctx = this.ready('collapse', 300)
    if (!ctx) return
    const t = ctx.currentTime
    const src = this.noiseSrc(ctx)
    const lp = this.filter(ctx, 'lowpass', 600)
    lp.frequency.setValueAtTime(600, t)
    lp.frequency.exponentialRampToValueAtTime(70, t + 1.6)
    const g = this.env(ctx, t, 0.05, 0.6, 1.7)
    src.connect(lp).connect(g).connect(this.master!)
    src.start(t, Math.random())
    src.stop(t + 2)
  }

  splash() {
    const ctx = this.ready('splash', 120)
    if (!ctx) return
    const t = ctx.currentTime
    const src = this.noiseSrc(ctx)
    const bp = this.filter(ctx, 'bandpass', 1100, 0.8)
    bp.frequency.setValueAtTime(2200, t)
    bp.frequency.exponentialRampToValueAtTime(500, t + 0.4)
    const g = this.env(ctx, t, 0.01, 0.3, 0.4)
    src.connect(bp).connect(g).connect(this.master!)
    src.start(t, Math.random())
    src.stop(t + 0.5)
  }

  beep(freq = 880) {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.type = 'square'
    o.frequency.value = freq
    const g = this.env(ctx, t, 0.005, 0.08, 0.14)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + 0.2)
  }

  pop() {
    const ctx = this.ready('pop', 30)
    if (!ctx) return
    const t = ctx.currentTime
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(900, t)
    o.frequency.exponentialRampToValueAtTime(280, t + 0.08)
    const g = this.env(ctx, t, 0.003, 0.12, 0.08)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + 0.15)
  }

  build() {
    const ctx = this.ready()
    if (!ctx) return
    const t = ctx.currentTime
    for (let k = 0; k < 10; k++) {
      const o = ctx.createOscillator()
      o.type = 'triangle'
      o.frequency.value = 900 + (k % 3) * 300
      const g = this.env(ctx, t + k * 0.13, 0.003, 0.09, 0.08)
      o.connect(g).connect(this.master!)
      o.start(t + k * 0.13)
      o.stop(t + k * 0.13 + 0.12)
    }
  }
}
