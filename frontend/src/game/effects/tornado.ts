import { GROUND_Y, type Building } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, clamp, rand } from '../rng'
import { sprite } from '../sprites'
import { BaseEffect } from './base'

interface Orbit {
  ang: number
  h: number
  r: number
  w: number
  hgt: number
  color: string
  spin: number
  rot: number
  leaf: boolean
}

const TOP_Y = 26

/** 🌪️ Lốc xoáy quét ngang trường, hút mảnh vỡ, mái nhà, cây cối lên trời */
export class TornadoEffect extends BaseEffect {
  readonly methodId = 'tornado'
  private x = -200
  private readonly speed: number
  private orbit: Orbit[] = []
  private touched = new Set<Building>()

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('storm')
    this.speed = (engine.W + 420) / 10.5
    engine.sound.wind(11.5)
    engine.popText('LỐC XOÁY!!!', engine.W / 2, 150, { size: 46, color: '#cfd8dc', life: 1.6, vy: -10 })
  }

  private get cx() {
    return this.x + Math.sin(this.t * 1.7) * 30
  }

  private halfWidth(h: number) {
    return 22 + Math.pow(h, 1.6) * 165
  }

  private sway(h: number) {
    return Math.sin(this.t * 3 + h * 6) * 18 * h
  }

  private addOrbit(color: string, n: number, big = false, leaf = false) {
    for (let i = 0; i < n; i++) {
      if (this.orbit.length > 220) return
      this.orbit.push({
        ang: rand(0, Math.PI * 2),
        h: rand(0, 0.3),
        r: rand(0.5, 1.1),
        w: big ? rand(14, 26) : rand(3, 9),
        hgt: big ? rand(5, 9) : rand(3, 8),
        color,
        spin: rand(3, 6),
        rot: rand(0, 6),
        leaf,
      })
    }
  }

  protected tick(dt: number) {
    const e = this.e
    this.x += this.speed * dt
    const cx = this.cx
    for (const b of e.buildings) {
      if (b.gone || b.build < 1) continue
      const dist = Math.abs(b.x + b.w / 2 - cx) - b.w / 2
      if (dist >= 60) continue
      const k = 1 - Math.max(0, dist) / 60
      if (!this.touched.has(b)) {
        this.touched.add(b)
        if (!b.roofGone && b.kind !== 'gate') {
          b.roofGone = true
          this.addOrbit(b.roofColor, 6, true)
          e.popText('BAY MÁI!', b.x + b.w / 2, e.topY(b) - 40, { size: 28, color: '#eceff1' })
        }
      }
      e.damageBuilding(b, 30 * k * dt, 'tornado', { windowBreak: 2 * dt })
      if (chance(dt * 6 * k)) {
        const vh = visibleHeight(b)
        e.damageBuilding(b, 5, 'tornado', {
          hitX: clamp(cx, b.x, b.x + b.w),
          hitY: GROUND_Y - b.lift - rand(0, vh),
          holeScale: 0.8,
          debris: false,
        })
        this.addOrbit(b.color, 3)
      }
      b.shake = Math.max(b.shake, 3 * k)
      b.tiltTarget = clamp(b.tiltTarget + 0.025 * k * dt, -0.1, 0.1)
    }
    for (const t of e.trees) {
      if (!t.gone && Math.abs(t.x - cx) < 50) {
        t.gone = true
        this.addOrbit('#4f9a43', 6, false, true)
        this.addOrbit('#6b4a2f', 1, true)
      }
    }
    if (chance(dt * 25)) {
      e.particles.spawn({
        x: cx + rand(-70, 70),
        y: GROUND_Y - rand(0, 20),
        vx: rand(-80, 80),
        vy: rand(-60, -10),
        size: rand(40, 70),
        grow: 30,
        max: rand(1, 2),
        sprites: ['dust', 'smokeLight'],
        alpha: 0.6,
        fadeIn: true,
      })
    }
    for (let i = this.orbit.length - 1; i >= 0; i--) {
      const o = this.orbit[i]
      o.ang += o.spin * dt
      o.rot += dt * 8
      o.h += dt * 0.22
      if (o.h > 1) {
        const p = this.orbitPos(o)
        e.particles.spawn({
          kind: o.leaf ? 'leaf' : 'debris',
          x: p.x,
          y: p.y,
          vx: rand(-350, 350),
          vy: rand(-200, 0),
          gravity: 600,
          w: o.w,
          h: o.hgt,
          size: 5,
          color: o.color,
          vr: rand(-10, 10),
          max: 3,
          ground: GROUND_Y + rand(2, 26),
        })
        this.orbit.splice(i, 1)
      }
    }
    if (this.x > e.W + 220) {
      for (const o of this.orbit) o.h = 1.01
      this.done = this.orbit.length === 0 || this.x > e.W + 400
    }
  }

  private orbitPos(o: Orbit) {
    const y = GROUND_Y - (GROUND_Y - TOP_Y) * o.h
    return { x: this.cx + this.sway(o.h) + Math.cos(o.ang) * this.halfWidth(o.h) * o.r, y: y + Math.sin(o.ang) * 8 }
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    const cx = this.cx
    const steps = 24
    const g = ctx.createLinearGradient(0, TOP_Y, 0, GROUND_Y)
    g.addColorStop(0, 'rgba(80,86,98,0.6)')
    g.addColorStop(1, 'rgba(140,130,118,0.8)')
    ctx.fillStyle = g
    ctx.beginPath()
    for (let i = 0; i <= steps; i++) {
      const h = i / steps
      const y = GROUND_Y - (GROUND_Y - TOP_Y) * h
      const x = cx + this.sway(h) - this.halfWidth(h)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    for (let i = steps; i >= 0; i--) {
      const h = i / steps
      const y = GROUND_Y - (GROUND_Y - TOP_Y) * h
      ctx.lineTo(cx + this.sway(h) + this.halfWidth(h), y)
    }
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = 'rgba(225,228,235,0.38)'
    ctx.lineWidth = 2
    for (let j = 0; j < 16; j++) {
      const h = (j / 16 + this.t * 0.35) % 1
      const y = GROUND_Y - (GROUND_Y - TOP_Y) * h
      const hw = this.halfWidth(h)
      const ph = this.t * 9 + j
      ctx.beginPath()
      ctx.ellipse(cx + this.sway(h), y, hw * 0.9, 5 + h * 10, 0, 0.1 + (ph % 1.5), 2.2 + (ph % 1.5))
      ctx.stroke()
    }
    for (const o of this.orbit) {
      const p = this.orbitPos(o)
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(o.rot)
      ctx.fillStyle = o.color
      if (o.leaf) {
        ctx.beginPath()
        ctx.ellipse(0, 0, 5, 2.5, 0, 0, Math.PI * 2)
        ctx.fill()
      } else {
        ctx.fillRect(-o.w / 2, -o.hgt / 2, o.w, o.hgt)
      }
      ctx.restore()
    }
    ctx.globalAlpha = 0.6
    ctx.drawImage(sprite('dust'), cx - 120, GROUND_Y - 70, 240, 110)
    ctx.globalAlpha = 1
  }
}
