import { GROUND_Y } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, easeInOut, rand } from '../rng'
import { BaseEffect } from './base'

type FloaterKind = 'chair' | 'duck' | 'bike' | 'slipper' | 'desk' | 'ball'

interface Floater {
  kind: FloaterKind
  x: number
  vx: number
  phase: number
}

interface Drop {
  x: number
  y: number
  len: number
  speed: number
}

/** 🌊 Mưa lớn, nước dâng ngập trường rồi rút đi, để lại vết bùn */
export class FloodEffect extends BaseEffect {
  readonly methodId = 'flood'
  private readonly duration = 16
  private readonly maxLevel: number
  private level = 0
  private floaters: Floater[] = []
  private drops: Drop[] = []

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('storm')
    const m = engine.multiplier('flood')
    this.maxLevel = m < 1 ? 130 : m > 1 ? 300 : 235
    engine.sound.rain(this.duration)
    for (let i = 0; i < 170; i++) {
      this.drops.push({ x: rand(-100, engine.W + 100), y: rand(-engine.H, engine.H), len: rand(12, 22), speed: rand(700, 1000) })
    }
    const kinds: FloaterKind[] = ['chair', 'chair', 'duck', 'bike', 'slipper', 'slipper', 'desk', 'ball', 'chair']
    for (const kind of kinds) {
      this.floaters.push({ kind, x: rand(0, engine.W), vx: rand(-30, 30) || 12, phase: rand(0, 6) })
    }
    engine.popText('MƯA TO QUÁ!!!', engine.W / 2, 150, { size: 42, color: '#90caf9', life: 1.6, vy: -10 })
  }

  private surfaceY() {
    return GROUND_Y + 40 - this.level
  }

  private waveY(x: number) {
    return this.surfaceY() + Math.sin(x * 0.02 + this.t * 2) * 4 + Math.sin(x * 0.045 - this.t * 2.7) * 2.5
  }

  protected tick(dt: number) {
    const e = this.e
    const t = this.t
    const M = this.maxLevel
    this.level =
      t < 1.5 ? 0 : t < 7.5 ? easeInOut((t - 1.5) / 6) * M : t < 11 ? M : t < 15.5 ? (1 - easeInOut((t - 11) / 4.5)) * M : 0
    const depth = Math.max(0, this.level - 40)
    if (depth > 0) {
      for (const b of e.buildings) {
        if (b.gone || b.build < 1) continue
        const sub = Math.min(depth, visibleHeight(b))
        b.wet = Math.max(b.wet, sub / b.h)
        e.damageBuilding(b, 2.6 * (sub / 100) * dt, 'flood', { windowBreak: (0.6 * dt * sub) / 100 })
        if (depth > 80 && chance(dt * 0.35)) {
          const x = b.x + rand(10, b.w - 10)
          const y = GROUND_Y - rand(10, Math.min(depth, visibleHeight(b)))
          e.damageBuilding(b, 7, 'flood', { hitX: x, hitY: y, debris: false })
          e.sound.splash()
        }
      }
      for (const tr of e.trees) if (!tr.gone && depth > tr.size * 1.5 && chance(dt * 0.3)) tr.tilt = rand(-0.4, 0.4)
      if (chance(dt * 10)) {
        e.particles.spawn({
          x: rand(0, e.W),
          y: this.surfaceY() + rand(0, 30),
          vy: rand(-40, -20),
          size: rand(4, 8),
          max: rand(0.5, 1),
          sprites: ['white'],
          alpha: 0.35,
        })
      }
    }
    for (const f of this.floaters) {
      f.x += f.vx * dt
      f.phase += dt * 2
      if (f.x < -50) f.x = e.W + 40
      if (f.x > e.W + 50) f.x = -40
    }
    const rainOn = t < this.duration - 2
    for (const d of this.drops) {
      d.y += d.speed * dt
      d.x += d.speed * 0.22 * dt
      const floor = Math.min(this.surfaceY(), GROUND_Y + 80)
      if (d.y > floor) {
        if (chance(0.15)) {
          e.particles.spawn({
            kind: 'drop',
            x: d.x,
            y: floor,
            vx: rand(-40, 40),
            vy: rand(-120, -60),
            gravity: 600,
            size: 1.2,
            color: 'rgba(210,225,245,0.7)',
            max: 0.3,
          })
        }
        d.y = rainOn ? rand(-120, -10) : 99999
        d.x = rand(-200, e.W)
      }
    }
    if (chance(dt * 0.15)) {
      e.flash('#e3ecff', 0.25, 3)
      e.sound.thunder()
    }
    if (t > this.duration) this.done = true
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    if (this.level < 1) return
    const sy = this.surfaceY()
    const g = ctx.createLinearGradient(0, sy, 0, this.e.H)
    g.addColorStop(0, 'rgba(128,100,62,0.80)')
    g.addColorStop(1, 'rgba(70,52,32,0.92)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(-60, this.e.H + 60)
    for (let x = -60; x <= this.e.W + 60; x += 16) ctx.lineTo(x, this.waveY(x))
    ctx.lineTo(this.e.W + 60, this.e.H + 60)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(235,220,190,0.6)'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let x = -60; x <= this.e.W + 60; x += 16) {
      if (x === -60) ctx.moveTo(x, this.waveY(x))
      else ctx.lineTo(x, this.waveY(x))
    }
    ctx.stroke()
    if (this.level > 25) for (const f of this.floaters) this.drawFloater(ctx, f)
  }

  drawTop(ctx: CanvasRenderingContext2D) {
    ctx.strokeStyle = 'rgba(200,215,235,0.5)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    for (const d of this.drops) {
      if (d.y > 5000) continue
      ctx.moveTo(d.x, d.y)
      ctx.lineTo(d.x - d.len * 0.22, d.y - d.len)
    }
    ctx.stroke()
  }

  private drawFloater(ctx: CanvasRenderingContext2D, f: Floater) {
    ctx.save()
    ctx.translate(f.x, this.waveY(f.x) - 2)
    ctx.rotate(Math.sin(f.phase) * 0.15)
    switch (f.kind) {
      case 'chair':
        // Ghế nhựa đỏ huyền thoại
        ctx.fillStyle = '#e53935'
        ctx.fillRect(-11, -5, 22, 5)
        ctx.fillRect(7, -22, 5, 18)
        ctx.fillRect(-10, 0, 3, 6)
        ctx.fillRect(7, 0, 3, 6)
        break
      case 'duck':
        ctx.fillStyle = '#ffd54f'
        ctx.beginPath()
        ctx.ellipse(0, -5, 11, 7, 0, 0, Math.PI * 2)
        ctx.arc(7, -13, 5.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ff7043'
        ctx.fillRect(11, -14, 6, 3)
        ctx.fillStyle = '#222'
        ctx.fillRect(8, -15, 2, 2)
        break
      case 'bike':
        // Xe máy chết máy giữa dòng
        ctx.fillStyle = '#1e88e5'
        ctx.beginPath()
        ctx.moveTo(-18, -4)
        ctx.quadraticCurveTo(-10, -18, 6, -14)
        ctx.lineTo(16, -6)
        ctx.lineTo(16, 0)
        ctx.lineTo(-18, 0)
        ctx.closePath()
        ctx.fill()
        ctx.fillStyle = '#263238'
        ctx.fillRect(-8, -20, 14, 4)
        ctx.fillRect(12, -22, 2, 12)
        ctx.fillRect(8, -23, 9, 2)
        break
      case 'slipper':
        // Dép tổ ong
        ctx.fillStyle = f.vx > 0 ? '#f5f5f5' : '#bbdefb'
        ctx.beginPath()
        ctx.ellipse(0, -2, 12, 5, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(0,0,0,0.25)'
        for (let i = -8; i <= 8; i += 4) ctx.fillRect(i, -3, 2, 2)
        break
      case 'desk':
        ctx.fillStyle = '#8d6e63'
        ctx.fillRect(-20, -8, 40, 5)
        ctx.fillStyle = '#6d4c41'
        ctx.fillRect(-18, -3, 3, 7)
        ctx.fillRect(15, -3, 3, 7)
        break
      case 'ball':
        ctx.fillStyle = '#fafafa'
        ctx.beginPath()
        ctx.arc(0, -6, 8, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#212121'
        ctx.beginPath()
        ctx.arc(0, -6, 3, 0, Math.PI * 2)
        ctx.fill()
        break
    }
    ctx.restore()
  }
}
