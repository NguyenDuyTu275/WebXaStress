import { GROUND_Y, type Building } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, clamp, pick, rand, randInt } from '../rng'
import { BaseEffect } from './base'

interface Charge {
  b: Building | null
  lx: number
  ly: number
  x: number
  fuse: number
  exploded: boolean
  tilt: number
}

/** 🧨 Gài thuốc nổ, đếm ngược 3-2-1 rồi nổ dây chuyền */
export class TntEffect extends BaseEffect {
  readonly methodId = 'tnt'
  private charges: Charge[] = []
  private countdown = 0
  private readonly lastFuse: number

  constructor(engine: GameEngine) {
    super(engine)
    const alive = engine.aliveBuildings()
    const count = randInt(7, 9)
    for (let i = 0; i < count; i++) {
      const b = alive.length ? pick(alive) : null
      const lx = b ? rand(18, b.w - 18) : 0
      const ly = b && chance(0.45) ? rand(24, Math.max(28, visibleHeight(b) - 24)) : 0
      this.charges.push({
        b,
        lx,
        ly,
        x: b ? b.x + lx : rand(160, engine.W - 60),
        fuse: 1.9 + i * 0.32 + rand(0, 0.15),
        exploded: false,
        tilt: rand(-0.15, 0.15),
      })
    }
    this.lastFuse = Math.max(...this.charges.map((c) => c.fuse))
    engine.sound.fuse(this.lastFuse)
  }

  private pos(c: Charge) {
    if (c.b && !c.b.gone) {
      const ly = Math.min(c.ly, Math.max(0, visibleHeight(c.b) - 14))
      return { x: c.b.x + c.lx, y: GROUND_Y - c.b.lift - ly - 12 }
    }
    return { x: c.x, y: GROUND_Y - 12 }
  }

  protected tick() {
    const marks = [0.05, 0.65, 1.25]
    while (this.countdown < 3 && this.t >= marks[this.countdown]) {
      this.e.popText(String(3 - this.countdown), this.e.W / 2, 210, { size: 96, color: '#ff5252', life: 0.6, vy: 0 })
      this.e.sound.beep(this.countdown === 2 ? 1320 : 880)
      this.countdown++
    }
    for (const c of this.charges) {
      if (c.exploded) continue
      const p = this.pos(c)
      const remain = clamp((c.fuse - this.t) / c.fuse, 0, 1)
      // Đầu ngòi nổ (tính theo góc nghiêng của bó thuốc)
      const tx = 6 + remain * 6
      const ty = -16 - remain * 12
      const cos = Math.cos(c.tilt)
      const sin = Math.sin(c.tilt)
      const sx = p.x + tx * cos - ty * sin
      const sy = p.y + tx * sin + ty * cos
      if (chance(0.85)) {
        this.e.particles.spawn({
          kind: 'spark',
          x: sx,
          y: sy,
          vx: rand(-90, 90),
          vy: rand(-140, -20),
          gravity: 300,
          size: 1.4,
          color: pick(['#ffeb3b', '#ff9800', '#ffffff']),
          max: rand(0.15, 0.35),
          additive: true,
        })
      }
      if (this.t >= c.fuse) {
        c.exploded = true
        this.e.explode(p.x, p.y, 1.1)
        this.e.damageArea(p.x, p.y, 140, 40, 'tnt', { burn: 0.12, ignite: chance(0.3) ? 0.45 : 0 })
        this.e.addScorch(p.x, 120, 0.5)
        this.e.popText(pick(['BÙM!', 'ẦM!', 'BÙMMM!', 'ĐOÀNG!', 'RẦM!']), p.x, p.y - 70, { size: 40 })
      }
    }
    if (this.t > this.lastFuse + 1.6) this.done = true
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    for (const c of this.charges) {
      if (c.exploded) continue
      const p = this.pos(c)
      const remain = clamp((c.fuse - this.t) / c.fuse, 0, 1)
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(c.tilt)
      for (let k = -1; k <= 1; k++) {
        ctx.fillStyle = '#c62828'
        ctx.beginPath()
        ctx.roundRect(k * 7 - 3.5, -12, 7, 24, 2)
        ctx.fill()
        ctx.fillStyle = '#ef5350'
        ctx.fillRect(k * 7 - 2.5, -11, 1.6, 22)
      }
      ctx.fillStyle = '#212121'
      ctx.fillRect(-11.5, -3, 23, 6)
      ctx.fillStyle = '#ffeb3b'
      ctx.font = 'bold 5px sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText('TNT', 0, 0.3)
      ctx.strokeStyle = '#3e2723'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(0, -12)
      ctx.quadraticCurveTo(3, -16 - remain * 8, 6 + remain * 6, -16 - remain * 12)
      ctx.stroke()
      if (Math.floor(this.t * 6) % 2 === 0) {
        ctx.fillStyle = '#ff1744'
        ctx.beginPath()
        ctx.arc(0, 8, 2, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.restore()
    }
  }
}
