import { GROUND_Y } from '../campus'
import type { GameEngine } from '../engine'
import { chance, clamp, pick, rand } from '../rng'
import { BaseEffect } from './base'

interface Bolt {
  pts: number[]
  branches: number[][]
  life: number
  max: number
}

/** ⚡ Mây đen kéo tới, sét giáng liên tục xuống những tòa nhà cao nhất */
export class LightningEffect extends BaseEffect {
  readonly methodId = 'lightning'
  private bolts: Bolt[] = []
  private schedule: number[] = []
  private cloud = 0

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('storm')
    for (let i = 0; i < 14; i++) this.schedule.push(1 + i * 0.48 + rand(-0.15, 0.15))
    this.schedule.sort((a, b) => a - b)
    engine.sound.rain(9.5)
    engine.sound.rumble(9.5, 0.25)
  }

  private pickTarget() {
    const e = this.e
    const standing = e.standingBuildings()
    if (standing.length && chance(0.88)) {
      // Ưu tiên tòa cao (sét thích cột thu lôi)
      const weights = standing.map((b) => Math.pow(GROUND_Y - e.topY(b), 2))
      let r = Math.random() * weights.reduce((s, w) => s + w, 0)
      for (let i = 0; i < standing.length; i++) {
        r -= weights[i]
        if (r <= 0) {
          const b = standing[i]
          return { x: b.x + rand(8, b.w - 8), y: e.topY(b) + rand(0, 16) }
        }
      }
    }
    return { x: rand(80, e.W - 80), y: GROUND_Y }
  }

  private makePath(x1: number, y1: number, x2: number, y2: number, spread: number, depth: number): number[] {
    let pts = [x1, y1, x2, y2]
    let off = spread
    for (let d = 0; d < depth; d++) {
      const next: number[] = []
      for (let i = 0; i < pts.length - 2; i += 2) {
        const ax = pts[i]
        const ay = pts[i + 1]
        const bx = pts[i + 2]
        const by = pts[i + 3]
        next.push(ax, ay, (ax + bx) / 2 + rand(-off, off), (ay + by) / 2 + rand(-off * 0.3, off * 0.3))
      }
      next.push(pts[pts.length - 2], pts[pts.length - 1])
      pts = next
      off *= 0.55
    }
    return pts
  }

  private strike() {
    const e = this.e
    const { x, y } = this.pickTarget()
    const pts = this.makePath(x + rand(-140, 140), 30, x, y, 90, 6)
    const branches: number[][] = []
    for (let i = 0; i < 2; i++) {
      const idx = Math.floor(rand(0.2, 0.7) * (pts.length / 2)) * 2
      const bx = pts[idx]
      const by = pts[idx + 1]
      branches.push(this.makePath(bx, by, bx + rand(-120, 120), by + rand(60, 140), 40, 4))
    }
    this.bolts.push({ pts, branches, life: 0, max: 0.38 })
    e.flash('#dfe8ff', 0.45, 3.5)
    e.sound.thunder()
    e.explode(x, y, 0.55, { tint: 'blue', silent: true, noSmoke: true })
    e.damageArea(x, y, 60, 22, 'lightning', { ignite: chance(0.45) ? 0.6 : 0, burn: 0.15 })
    e.popText(pick(['XẸT!', 'ĐÙNG!', 'RẮC RẮC!', 'ĐOÀNG!']), x, y - 50, { size: 34, color: '#e1f5fe' })
  }

  protected tick(dt: number) {
    this.cloud = this.t < 8.6 ? Math.min(1, this.cloud + dt) : Math.max(0, this.cloud - dt * 0.8)
    while (this.schedule.length && this.t >= this.schedule[0]) {
      this.schedule.shift()
      this.strike()
    }
    for (const b of this.bolts) b.life += dt
    this.bolts = this.bolts.filter((b) => b.life < b.max)
    if (this.t < 8.6) {
      for (let i = 0; i < 2; i++) {
        this.e.particles.spawn({
          kind: 'drop',
          x: rand(-50, this.e.W + 50),
          y: rand(-20, 300),
          vx: 120,
          vy: 900,
          size: 1,
          color: 'rgba(200,215,235,0.5)',
          max: 0.8,
          ground: GROUND_Y + 40,
        })
      }
    }
    if (this.t > 10) this.done = true
  }

  drawTop(ctx: CanvasRenderingContext2D) {
    if (this.cloud > 0.01) {
      ctx.fillStyle = `rgba(32,36,46,${0.88 * this.cloud})`
      ctx.beginPath()
      for (let i = 0; i < 12; i++) {
        const cx = (i / 11) * (this.e.W + 160) - 80 + Math.sin(this.t * 0.6 + i) * 12
        ctx.ellipse(cx, 10 + (i % 3) * 14, 90, 46, 0, 0, Math.PI * 2)
      }
      ctx.fill()
    }
    for (const b of this.bolts) {
      const k = b.life / b.max
      const flicker = k < 0.25 ? 1 : k < 0.4 ? 0.35 : k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45
      const a = clamp(flicker, 0, 1)
      const stroke = (pts: number[], width: number, color: string) => {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.beginPath()
        ctx.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1])
        ctx.stroke()
      }
      ctx.lineJoin = 'round'
      stroke(b.pts, 12, `rgba(150,180,255,${a * 0.3})`)
      stroke(b.pts, 3.2, `rgba(255,255,255,${a})`)
      for (const br of b.branches) stroke(br, 1.6, `rgba(225,235,255,${a * 0.85})`)
    }
  }
}
