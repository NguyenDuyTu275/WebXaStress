import { GROUND_Y } from '../campus'
import type { GameEngine } from '../engine'
import { chance, pick, rand } from '../rng'
import { sprite } from '../sprites'
import { BaseEffect } from './base'

interface Rock {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  rot: number
  vr: number
  alive: boolean
  big: boolean
  shape: number[]
}

/** ☄️ Mưa thiên thạch, kết thúc bằng một khối thiên thạch khổng lồ */
export class MeteorEffect extends BaseEffect {
  readonly methodId = 'meteor'
  private rocks: Rock[] = []
  private schedule: { at: number; big: boolean }[] = []

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('meteor')
    for (let i = 0; i < 12; i++) this.schedule.push({ at: 0.6 + i * 0.38 + rand(-0.12, 0.12), big: false })
    this.schedule.push({ at: 5.9, big: true })
    this.schedule.sort((a, b) => a.at - b.at)
  }

  private spawnRock(big: boolean) {
    const e = this.e
    const alive = e.aliveBuildings()
    let tx: number
    if (big) {
      const main = e.buildings.find((b) => b.kind === 'main' && !b.gone)
      tx = main ? main.x + main.w / 2 : e.W / 2
    } else if (alive.length && chance(0.75)) {
      const b = pick(alive)
      tx = b.x + rand(10, b.w - 10)
    } else {
      tx = rand(120, e.W - 60)
    }
    const size = big ? 2.3 : rand(0.6, 1.25)
    const speed = big ? 430 : rand(520, 720)
    const angle = rand(0.95, 1.2)
    const vx = -Math.cos(angle) * speed
    const vy = Math.sin(angle) * speed
    const y0 = -80 - size * 30
    const T = (GROUND_Y - 80 - y0) / vy
    this.rocks.push({
      x: tx - vx * T,
      y: y0,
      vx,
      vy,
      size,
      rot: rand(0, 6),
      vr: rand(-3, 3),
      alive: true,
      big,
      shape: Array.from({ length: 8 }, () => rand(0.75, 1.15)),
    })
    e.sound.whistle(big ? 1.6 : Math.min(1.2, T * 0.9), big ? 0.22 : 0.06)
    if (big) e.popText('THIÊN THẠCH KHỔNG LỒ!!!', e.W / 2, 140, { size: 38, color: '#ff8a65', life: 1.6, vy: -10 })
  }

  protected tick(dt: number) {
    while (this.schedule.length && this.t >= this.schedule[0].at) this.spawnRock(this.schedule.shift()!.big)
    for (const r of this.rocks) {
      if (!r.alive) continue
      r.x += r.vx * dt
      r.y += r.vy * dt
      r.rot += r.vr * dt
      const n = r.big ? 5 : 2
      for (let i = 0; i < n; i++) {
        this.e.particles.spawn({
          x: r.x - r.vx * 0.012 * i + rand(-4, 4) * r.size,
          y: r.y - r.vy * 0.012 * i + rand(-4, 4) * r.size,
          vx: -r.vx * 0.05,
          vy: -r.vy * 0.05,
          size: rand(18, 30) * r.size,
          grow: -10,
          max: rand(0.3, 0.55),
          sprites: ['yellow', 'orange', 'red'],
          additive: true,
        })
      }
      if (chance(0.4)) {
        this.e.particles.spawn({
          x: r.x,
          y: r.y,
          vx: rand(-10, 10),
          vy: rand(-20, 0),
          size: 14 * r.size,
          grow: 22,
          max: rand(1, 1.6),
          sprites: ['smokeGray', 'smokeLight'],
          alpha: 0.4,
          fadeIn: true,
        })
      }
      const hit = this.e.buildingAt(r.x, r.y)
      if (hit || r.y >= GROUND_Y - 2) this.impact(r, !hit)
    }
    if (!this.schedule.length && this.rocks.every((r) => !r.alive) && this.t > 7) this.done = true
  }

  private impact(r: Rock, ground: boolean) {
    const e = this.e
    r.alive = false
    const s = r.size
    e.explode(r.x, r.y, r.big ? 2.2 : 0.8 + s * 0.4, { silent: r.big })
    e.damageArea(r.x, r.y, 60 + 55 * s, r.big ? 70 : 16 + 12 * s, 'meteor', {
      ignite: chance(0.6) ? 0.55 : 0,
      burn: 0.2,
      debrisPower: 1.2,
      uproot: r.big,
    })
    if (ground) e.addCrater(r.x, 40 + 30 * s)
    e.addScorch(r.x, 90 + 60 * s, 0.55)
    e.debris(r.x, r.y, '#3e3530', Math.round(8 + s * 6), 1.3)
    if (r.big) {
      e.flash('#ffd9a0', 0.65, 1.5)
      e.addTrauma(0.85)
      e.sound.explosion(2)
      e.ring(r.x, r.y, 460)
      e.popText('ẦMMM!!!', r.x, r.y - 130, { size: 66, color: '#ff7043' })
    } else if (chance(0.4)) {
      e.popText(pick(['BÙM!', 'RẦM!', 'ẦM!']), r.x, r.y - 60, { size: 32 })
    }
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    for (const r of this.rocks) {
      if (!r.alive) continue
      const s = r.size
      ctx.globalCompositeOperation = 'lighter'
      const g = 70 * s
      ctx.drawImage(sprite('orange'), r.x - g / 2, r.y - g / 2, g, g)
      ctx.globalCompositeOperation = 'source-over'
      ctx.save()
      ctx.translate(r.x, r.y)
      ctx.rotate(r.rot)
      ctx.fillStyle = '#4a3b33'
      ctx.beginPath()
      const rr = 11 * s
      r.shape.forEach((k, i) => {
        const a = (i / r.shape.length) * Math.PI * 2
        if (i === 0) ctx.moveTo(Math.cos(a) * rr * k, Math.sin(a) * rr * k)
        else ctx.lineTo(Math.cos(a) * rr * k, Math.sin(a) * rr * k)
      })
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#ff9e40'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.restore()
    }
  }
}
