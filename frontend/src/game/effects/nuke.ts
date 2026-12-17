import { GROUND_Y, type Building } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { clamp, easeOutCubic, rand } from '../rng'
import { sprite } from '../sprites'
import { BaseEffect } from './base'

interface Puff {
  ang: number
  rad: number
  r: number
  spin: number
  heat: number
  h: number
}

/** ☢️ Bom hạt nhân: còi báo động, chớp trắng, sóng xung kích và đám mây hình nấm */
export class NukeEffect extends BaseEffect {
  readonly methodId = 'nuke'
  private readonly gx: number
  private readonly detT = 2.6
  private bombY = -120
  private detonated = false
  private waveR = 0
  private hit = new Set<Building>()
  private cap: Puff[] = []
  private stem: Puff[] = []
  private skirt: Puff[] = []

  constructor(engine: GameEngine) {
    super(engine)
    const main = engine.buildings.find((b) => b.kind === 'main' && !b.gone)
    this.gx = main ? main.x + main.w / 2 : engine.W / 2
    engine.sound.siren(this.detT)
    engine.popText('⚠ CẢNH BÁO HẠT NHÂN ⚠', engine.W / 2, 170, { size: 40, color: '#ffeb3b', life: 2.4, vy: 0 })
    for (let i = 0; i < 46; i++) {
      this.cap.push({ ang: rand(0, Math.PI * 2), rad: rand(0.25, 1), r: rand(26, 46), spin: rand(0.5, 1.1), heat: rand(0.5, 1), h: 0 })
    }
    for (let i = 0; i < 20; i++) {
      this.stem.push({ ang: rand(0, 6), rad: rand(-1, 1), r: rand(18, 30), spin: rand(1, 2), heat: rand(0.4, 1), h: i / 20 })
    }
    for (let i = 0; i < 18; i++) {
      this.skirt.push({ ang: rand(0, Math.PI * 2), rad: rand(0.4, 1), r: rand(28, 50), spin: rand(0.3, 0.7), heat: rand(0.3, 0.8), h: 0 })
    }
  }

  protected tick(dt: number) {
    const e = this.e
    if (!this.detonated) {
      const k = this.t / this.detT
      this.bombY = -120 + (GROUND_Y - 160 + 120) * k * k
      if (this.t >= this.detT) this.detonate()
      return
    }
    const k = this.t - this.detT
    this.waveR += dt * 820
    for (const b of e.buildings) {
      if (b.gone || this.hit.has(b) || b.build < 1) continue
      const d = Math.abs(b.x + b.w / 2 - this.gx) - b.w / 2
      if (d > this.waveR) continue
      this.hit.add(b)
      const dir = b.x + b.w / 2 >= this.gx ? 1 : -1
      const vh = visibleHeight(b)
      e.damageBuilding(b, 175, 'nuke', {
        burn: 0.95,
        ignite: 0.7,
        hitX: b.x + b.w / 2,
        hitY: GROUND_Y - vh * 0.6,
        debrisPower: 1.4,
      })
      b.tiltTarget = dir * rand(0.06, 0.2)
      for (let i = 0; i < 22; i++) {
        e.particles.spawn({
          kind: 'debris',
          x: b.x + rand(0, b.w),
          y: GROUND_Y - rand(0, vh),
          vx: dir * rand(250, 700),
          vy: rand(-260, -40),
          gravity: 700,
          w: rand(3, 9),
          h: rand(3, 7),
          color: i % 3 ? b.color : '#3a2a22',
          vr: rand(-12, 12),
          max: rand(1.5, 3),
          ground: GROUND_Y + rand(4, 30),
        })
      }
    }
    for (const t of e.trees) {
      if (t.gone || Math.abs(t.x - this.gx) > this.waveR) continue
      if (Math.abs(t.x - this.gx) < 420) {
        t.gone = true
        e.debris(t.x, GROUND_Y - t.size, '#3b3027', 8, 1.5)
      } else {
        t.burned = 1
        t.tilt = (t.x > this.gx ? 1 : -1) * 0.4
      }
    }
    for (const c of this.cap) c.ang += c.spin * dt
    for (const s of this.stem) s.ang += s.spin * dt
    for (const s of this.skirt) s.ang += s.spin * dt
    if (k > 1.2 && k < 9) {
      for (let i = 0; i < 3; i++) {
        e.particles.spawn({
          kind: 'ash',
          x: rand(-20, e.W + 20),
          y: -10,
          vx: rand(-10, 20),
          vy: rand(30, 60),
          sway: 25,
          size: rand(1.5, 3),
          color: '#a19a92',
          max: rand(6, 10),
          alpha: 0.8,
        })
      }
    }
    if (k < 2 && Math.random() < 0.8) {
      e.particles.spawn({
        x: this.gx + rand(-260, 260),
        y: GROUND_Y - rand(0, 60),
        vx: rand(-60, 60),
        vy: rand(-80, -20),
        size: rand(60, 110),
        grow: 40,
        max: rand(2, 3.5),
        sprites: ['orange', 'red', 'smokeDark'],
        alpha: 0.7,
        additive: true,
      })
    }
    if (k > 10.2) this.done = true
  }

  private detonate() {
    const e = this.e
    this.detonated = true
    e.flash('#ffffff', 1.5, 0.55)
    e.addTrauma(1)
    e.sound.nuke()
    this.mood('nuke')
    e.addScorch(this.gx, 1000, 0.85)
    e.addCrater(this.gx, 170)
    e.explode(this.gx, GROUND_Y - 150, 3.2, { silent: true })
    e.ring(this.gx, GROUND_Y - 100, 1100, 'rgba(255,255,255,', 1.3)
    e.popText('BÙÙÙMMM!!!', e.W / 2, 250, { size: 84, color: '#ffeb3b', life: 2.4, vy: -20 })
  }

  drawBack(ctx: CanvasRenderingContext2D) {
    if (!this.detonated) return
    const k = this.t - this.detT
    const rise = easeOutCubic(clamp(k / 4.5, 0, 1))
    const capY = GROUND_Y - 70 - rise * 390
    const capW = 60 + rise * 210
    const capH = 30 + rise * 80
    const fade = k > 7.5 ? clamp(1 - (k - 7.5) / 2.7, 0, 1) : 1
    const heat = clamp(1 - k / 5.5, 0, 1)
    const smokeA = sprite('smokeGray')
    const smokeD = sprite('smokeDark')
    const fire = sprite('orange')
    const hot = sprite('yellow')
    const draw = (img: HTMLCanvasElement, x: number, y: number, size: number, a: number, additive = false) => {
      if (a <= 0.01) return
      ctx.globalAlpha = Math.min(1, a)
      ctx.globalCompositeOperation = additive ? 'lighter' : 'source-over'
      ctx.drawImage(img, x - size / 2, y - size / 2, size, size)
    }
    for (const s of this.skirt) {
      const x = this.gx + Math.cos(s.ang) * (120 + rise * 200) * s.rad
      const y = GROUND_Y - 20 + Math.sin(s.ang) * 12
      draw(smokeA, x, y, s.r * 3 * (0.5 + rise), 0.75 * fade)
    }
    for (const s of this.stem) {
      const y = GROUND_Y - (GROUND_Y - capY) * s.h
      const wob = Math.sin(s.ang + s.h * 8) * 8 + s.rad * 10
      const r = (s.r + 14 * rise) * (1 - s.h * 0.25)
      draw(s.h > 0.5 ? smokeA : smokeD, this.gx + wob, y, r * 2.6, 0.9 * fade)
      draw(fire, this.gx + wob, y, r * 2.2, heat * s.heat * 0.7 * fade, true)
    }
    for (const c of this.cap) {
      const x = this.gx + Math.cos(c.ang) * capW * c.rad
      const y = capY + Math.sin(c.ang) * capH * 0.45 * c.rad - (1 - c.rad) * capH * 0.35
      const size = c.r * 2.8 * (0.6 + rise * 0.7)
      draw(c.rad > 0.6 ? smokeD : smokeA, x, y, size, 0.95 * fade)
      draw(c.heat > 0.75 ? hot : fire, x, y, size * 0.85, heat * c.heat * 0.85 * fade, true)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  drawTop(ctx: CanvasRenderingContext2D) {
    if (this.detonated) {
      const k = this.t - this.detT
      if (k < 2.5) {
        const a = clamp(1 - k / 2.5, 0, 1)
        const g = ctx.createRadialGradient(this.gx, GROUND_Y - 120, 10, this.gx, GROUND_Y - 120, 380)
        g.addColorStop(0, `rgba(255,255,230,${a})`)
        g.addColorStop(0.4, `rgba(255,190,80,${a * 0.6})`)
        g.addColorStop(1, 'rgba(255,120,40,0)')
        ctx.fillStyle = g
        ctx.fillRect(this.gx - 400, GROUND_Y - 520, 800, 640)
      }
      return
    }
    // Viền đỏ nhấp nháy cảnh báo
    const pulse = 0.12 + 0.12 * Math.sin(this.t * 10)
    ctx.fillStyle = `rgba(255,0,0,${pulse})`
    ctx.fillRect(0, 0, this.e.W, this.e.H)
    // Quả bom đang rơi
    ctx.save()
    ctx.translate(this.gx, this.bombY)
    ctx.rotate(Math.sin(this.t * 5) * 0.06)
    ctx.fillStyle = '#4e5b31'
    ctx.beginPath()
    ctx.moveTo(-14, -34)
    ctx.lineTo(-22, -50)
    ctx.lineTo(22, -50)
    ctx.lineTo(14, -34)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#f9d71c'
    ctx.beginPath()
    ctx.ellipse(0, 0, 18, 38, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#3b3b3b'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = '#111'
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 3
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.arc(0, 0, 13, a - 0.5, a + 0.5)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#f9d71c'
    ctx.beginPath()
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.beginPath()
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}
