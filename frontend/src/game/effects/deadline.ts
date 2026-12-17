import { GROUND_Y } from '../campus'
import { FONT_FX, FONT_UI } from '../draw'
import type { GameEngine } from '../engine'
import { pick, rand } from '../rng'
import { BaseEffect } from './base'

interface Book {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vr: number
  w: number
  h: number
  color: string
  title: string
  giant: boolean
  alive: boolean
}

const TITLES = ['GIÁO TRÌNH', 'ĐỒ ÁN', 'BÁO CÁO', 'ĐỀ CƯƠNG', 'BÀI TẬP', 'TIỂU LUẬN']
const COVERS = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f']
const SHOUTS = ['DEADLINE!', 'NỘP BÀI!', 'THI LẠI!', 'HỌC LẠI!', 'F!', 'KHÔNG KỊP!', '23:59!', 'ĐỒ ÁN!']

/** 📚 Hàng tấn giấy tờ, giáo trình trút xuống như mưa, chôn vùi cả trường */
export class DeadlineEffect extends BaseEffect {
  readonly methodId = 'deadline'
  private readonly duration = 11
  private readonly maxPile: number
  private books: Book[] = []
  private bookTimer = 0.6
  private shoutTimer = 1
  private giantDropped = false
  private paperAcc = 0

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('deadline')
    this.maxPile = 105 * Math.min(1.4, engine.multiplier('deadline'))
    engine.sound.rustle(this.duration)
    engine.popText('DEADLINE ĐẾN RỒI!!!', engine.W / 2, 160, { size: 44, color: '#ff5252', life: 1.8, vy: -10 })
  }

  private spawnBook(giant: boolean) {
    const e = this.e
    let x = rand(150, e.W - 60)
    if (giant) {
      const main = e.buildings.find((b) => b.kind === 'main' && !b.gone)
      x = main ? main.x + main.w / 2 : e.W / 2
    }
    this.books.push({
      x,
      y: -60,
      vx: giant ? 0 : rand(-30, 30),
      vy: giant ? 120 : rand(60, 160),
      rot: rand(-0.5, 0.5),
      vr: giant ? 0.4 : rand(-4, 4),
      w: giant ? 170 : rand(38, 52),
      h: giant ? 52 : rand(12, 18),
      color: pick(COVERS),
      title: giant ? 'GIÁO TRÌNH 800 TRANG' : pick(TITLES),
      giant,
      alive: true,
    })
  }

  protected tick(dt: number) {
    const e = this.e
    const raining = this.t < this.duration - 1
    // Mưa giấy
    this.paperAcc += dt * (raining ? 70 : 8)
    while (this.paperAcc >= 1) {
      this.paperAcc -= 1
      const vy = rand(60, 140)
      e.particles.spawn({
        kind: 'paper',
        x: rand(-40, e.W + 40),
        y: -20,
        vx: rand(-40, 60),
        vy,
        sway: 40,
        vr: rand(-3, 3),
        w: rand(12, 18),
        h: rand(15, 20),
        color: pick(['#ffffff', '#fdfbf3', '#f1f6ff', '#fff7d6']),
        max: (GROUND_Y + 10 - e.paperPile + 20) / vy,
        alpha: 1.2,
      })
    }
    if (raining) e.paperPile = Math.min(this.maxPile, e.paperPile + dt * 10)
    for (const b of e.buildings) {
      if (b.gone || b.build < 1 || e.paperPile < 10) continue
      e.damageBuilding(b, 1.0 * (e.paperPile / 100) * dt, 'deadline', { windowBreak: 0.2 * dt })
    }
    this.bookTimer -= dt
    if (this.bookTimer <= 0 && this.t < this.duration - 2.5) {
      this.spawnBook(false)
      this.bookTimer = rand(0.5, 0.85)
    }
    if (!this.giantDropped && this.t > this.duration - 2.8) {
      this.giantDropped = true
      this.spawnBook(true)
      e.sound.whistle(1.5, 0.15)
    }
    this.shoutTimer -= dt
    if (this.shoutTimer <= 0 && raining) {
      this.shoutTimer = rand(0.9, 1.5)
      e.popText(pick(SHOUTS), rand(200, e.W - 200), rand(160, 380), { size: rand(26, 40), color: pick(['#ff5252', '#ffd54f', '#ffffff']) })
    }
    for (const bk of this.books) {
      if (!bk.alive) continue
      bk.vy += (bk.giant ? 500 : 900) * dt
      bk.x += bk.vx * dt
      bk.y += bk.vy * dt
      bk.rot += bk.vr * dt
      const hit = e.buildingAt(bk.x, bk.y + bk.h / 2)
      if (hit || bk.y + bk.h / 2 >= GROUND_Y + 10 - e.paperPile * 0.6) this.impact(bk)
    }
    if (this.t > this.duration + 1 && this.books.every((b) => !b.alive)) this.done = true
  }

  private impact(bk: Book) {
    const e = this.e
    bk.alive = false
    const s = bk.giant ? 2.4 : 1
    e.damageArea(bk.x, bk.y, bk.giant ? 170 : 75, bk.giant ? 45 : 16, 'deadline', { debrisPower: 1 })
    e.sound.thud()
    e.addTrauma(0.12 * s)
    e.dust(bk.x, bk.y, s * 0.6, Math.round(3 * s))
    for (let i = 0; i < 12 * s; i++) {
      e.particles.spawn({
        kind: 'paper',
        x: bk.x,
        y: bk.y,
        vx: rand(-260, 260),
        vy: rand(-320, -60),
        gravity: 300,
        drag: 1.5,
        sway: 30,
        vr: rand(-6, 6),
        w: rand(10, 16),
        h: rand(13, 18),
        color: '#ffffff',
        max: rand(1.2, 2.2),
      })
    }
    if (bk.giant) {
      e.sound.explosion(1.3)
      e.addTrauma(0.6)
      e.popText('HẾT GIỜ!!!', e.W / 2, 220, { size: 70, color: '#ff1744', life: 1.8 })
    }
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    for (const bk of this.books) {
      if (!bk.alive) continue
      ctx.save()
      ctx.translate(bk.x, bk.y)
      ctx.rotate(bk.rot)
      ctx.fillStyle = '#f5f1e6'
      ctx.fillRect(-bk.w / 2 + 3, -bk.h / 2 + 3, bk.w - 3, bk.h - 3)
      ctx.fillStyle = bk.color
      ctx.fillRect(-bk.w / 2, -bk.h / 2, bk.w, bk.h - 3)
      ctx.fillStyle = 'rgba(0,0,0,0.25)'
      ctx.fillRect(-bk.w / 2, -bk.h / 2, 5, bk.h - 3)
      ctx.fillStyle = '#ffffff'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `800 ${bk.giant ? 15 : 8}px ${FONT_UI}`
      ctx.fillText(bk.title, 2, -1.5)
      ctx.restore()
    }
  }

  drawTop(ctx: CanvasRenderingContext2D) {
    if (this.t > this.duration - 0.2) return
    const sec = Math.min(59, 48 + Math.floor((this.t / (this.duration - 0.2)) * 12))
    const blink = Math.floor(this.t * 4) % 2 === 0
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `54px ${FONT_FX}`
    ctx.lineWidth = 8
    ctx.strokeStyle = '#1a0f08'
    const text = `⏰ 23:59:${sec}`
    ctx.strokeText(text, this.e.W / 2, 62)
    ctx.fillStyle = blink && sec >= 55 ? '#ff1744' : '#ffffff'
    ctx.fillText(text, this.e.W / 2, 62)
  }
}
