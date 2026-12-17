import { GROUND_Y, type Building } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, clamp, easeOutCubic, lerp, pick, rand } from '../rng'
import { BaseEffect } from './base'

type Phase = 'enter' | 'move' | 'beam' | 'lift' | 'laser' | 'exit'

interface Laser {
  x1: number
  y1: number
  x2: number
  y2: number
  life: number
}

const HOVER_Y = 96

/** 🛸 Đĩa bay bắt cóc các tòa nhà lớn nhất bằng tia hút, rồi bắn laser dọn dẹp */
export class UfoEffect extends BaseEffect {
  readonly methodId = 'ufo'
  private x = -160
  private y = -80
  private phase: Phase = 'enter'
  private phaseT = 0
  private targets: Building[]
  private current: Building | null = null
  private liftSpeed = 0
  private lasers: Laser[] = []
  private shots = 0
  private shotTimer = 0
  private laserDir = 1

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('alien')
    const m = engine.multiplier('ufo')
    const count = m < 1 ? 1 : m > 1 ? 3 : 2
    this.targets = engine
      .aliveBuildings()
      .filter((b) => b.kind !== 'gate')
      .sort((a, b) => b.weight - a.weight)
      .slice(0, count)
      .sort((a, b) => a.x - b.x)
    engine.sound.ufoHum(14)
    engine.popText('UFO XUẤT HIỆN!!!', engine.W / 2, 160, { size: 42, color: '#80cbc4', life: 1.8, vy: -10 })
  }

  private setPhase(p: Phase) {
    this.phase = p
    this.phaseT = 0
  }

  protected tick(dt: number) {
    const e = this.e
    this.phaseT += dt
    switch (this.phase) {
      case 'enter': {
        const k = easeOutCubic(clamp(this.phaseT / 1.4, 0, 1))
        this.y = lerp(-80, HOVER_Y, k)
        this.x = lerp(-160, this.targets[0] ? this.targets[0].x + this.targets[0].w / 2 : e.W / 2, k * 0.6)
        if (this.phaseT > 1.4) this.setPhase('move')
        break
      }
      case 'move': {
        while (this.targets.length && (this.targets[0].gone || this.targets[0].hp <= 0)) this.targets.shift()
        this.current = this.targets[0] ?? null
        if (!this.current) {
          this.setPhase('laser')
          break
        }
        const tx = this.current.x + this.current.w / 2
        const dx = tx - this.x
        this.x += Math.sign(dx) * Math.min(Math.abs(dx), 280 * dt)
        this.y = HOVER_Y + Math.sin(this.t * 2) * 4
        if (Math.abs(dx) < 3) {
          this.setPhase('beam')
          e.sound.beam(3.4)
        }
        break
      }
      case 'beam': {
        const b = this.current!
        if (b.gone) {
          this.setPhase('move')
          break
        }
        b.shake = 3
        if (chance(dt * 30)) {
          e.particles.spawn({
            x: b.x + rand(0, b.w),
            y: GROUND_Y - rand(0, 40),
            vy: rand(-160, -90),
            size: rand(6, 12),
            max: rand(0.8, 1.4),
            sprites: ['cyan'],
            additive: true,
          })
        }
        if (this.phaseT > 1.2) {
          this.liftSpeed = 20
          this.setPhase('lift')
          e.popText('HÚÚÚT!', this.x, this.y + 60, { size: 30, color: '#a7ffeb' })
        }
        break
      }
      case 'lift': {
        const b = this.current!
        this.liftSpeed += 140 * dt
        b.lift += this.liftSpeed * dt
        const travel = GROUND_Y - this.y - 30
        b.scale = lerp(1, 0.18, clamp(b.lift / travel, 0, 1))
        b.shake = 1.5
        if (chance(dt * 12)) e.debris(b.x + rand(0, b.w), GROUND_Y - b.lift, '#6d4c41', 2, 0.3)
        if (b.lift >= travel) {
          e.eraseBuilding(b, 'ufo')
          e.addCrater(b.x + b.w / 2, b.w * 0.7)
          e.sound.zap()
          e.popText('VÚT!', this.x, this.y + 40, { size: 34, color: '#a7ffeb' })
          e.news(`🛸 ${b.label} đã bị người ngoài hành tinh bắt cóc!`)
          this.targets.shift()
          this.setPhase('move')
        }
        break
      }
      case 'laser': {
        this.x += this.laserDir * 300 * dt
        if (this.x > e.W - 140) this.laserDir = -1
        if (this.x < 140) this.laserDir = 1
        this.y = HOVER_Y + Math.sin(this.t * 3) * 6
        this.shotTimer -= dt
        if (this.shotTimer <= 0 && this.shots < 8) {
          this.shotTimer = 0.32
          this.shots++
          const standing = e.standingBuildings()
          const b = standing.length ? pick(standing) : null
          const hx = b ? b.x + rand(8, b.w - 8) : rand(100, e.W - 100)
          const hy = b ? e.topY(b) + rand(5, Math.max(6, visibleHeight(b) * 0.7)) : GROUND_Y
          this.lasers.push({ x1: this.x, y1: this.y + 16, x2: hx, y2: hy, life: 0.16 })
          e.damageArea(hx, hy, 50, 12, 'ufo', { burn: 0.2, ignite: chance(0.25) ? 0.4 : 0 })
          e.explode(hx, hy, 0.5, { tint: 'green', silent: true })
          e.sound.laser()
        }
        if (this.shots >= 8 && this.shotTimer <= 0) this.setPhase('exit')
        break
      }
      case 'exit':
        this.y -= 420 * dt
        this.x += 520 * dt
        if (this.y < -140) this.done = true
        break
    }
    for (const l of this.lasers) l.life -= dt
    this.lasers = this.lasers.filter((l) => l.life > 0)
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    const b = this.current
    if (!b || (this.phase !== 'beam' && this.phase !== 'lift')) return
    const intro = this.phase === 'beam' ? clamp(this.phaseT / 0.3, 0, 1) : 1
    const left = b.x - 14
    const right = b.x + b.w + 14
    const g = ctx.createLinearGradient(0, this.y, 0, GROUND_Y)
    g.addColorStop(0, `rgba(150,255,215,${0.45 * intro})`)
    g.addColorStop(1, `rgba(150,255,215,${0.1 * intro})`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(this.x - 26, this.y + 14)
    ctx.lineTo(this.x + 26, this.y + 14)
    ctx.lineTo(right, GROUND_Y + 6)
    ctx.lineTo(left, GROUND_Y + 6)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = `rgba(200,255,235,${0.5 * intro})`
    ctx.lineWidth = 2
    const span = GROUND_Y - this.y
    for (let i = 0; i < 6; i++) {
      const k = ((i / 6 + this.t * 0.6) % 1)
      const y = GROUND_Y - k * span
      const half = lerp((right - left) / 2, 26, k)
      ctx.beginPath()
      ctx.ellipse(lerp((left + right) / 2, this.x, k), y, half, 6, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  drawTop(ctx: CanvasRenderingContext2D) {
    for (const l of this.lasers) {
      ctx.strokeStyle = 'rgba(120,255,120,0.45)'
      ctx.lineWidth = 9
      ctx.beginPath()
      ctx.moveTo(l.x1, l.y1)
      ctx.lineTo(l.x2, l.y2)
      ctx.stroke()
      ctx.strokeStyle = '#eaffea'
      ctx.lineWidth = 2.5
      ctx.stroke()
    }
    ctx.save()
    ctx.translate(this.x, this.y)
    ctx.rotate(Math.sin(this.t * 1.3) * 0.05)
    ctx.fillStyle = 'rgba(160,235,255,0.55)'
    ctx.beginPath()
    ctx.ellipse(0, -8, 30, 24, 0, Math.PI, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#76ff03'
    ctx.beginPath()
    ctx.arc(0, -14, 8.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#111'
    ctx.beginPath()
    ctx.ellipse(-3.5, -15, 2.4, 3.6, -0.3, 0, Math.PI * 2)
    ctx.ellipse(3.5, -15, 2.4, 3.6, 0.3, 0, Math.PI * 2)
    ctx.fill()
    const body = ctx.createLinearGradient(0, -12, 0, 14)
    body.addColorStop(0, '#eef2f5')
    body.addColorStop(0.5, '#9aa6b2')
    body.addColorStop(1, '#5d6873')
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.ellipse(0, 2, 80, 17, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#4a545e'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(0, 4, 80, 8, 0, 0, Math.PI)
    ctx.stroke()
    const colors = ['#ff5252', '#ffeb3b', '#69f0ae', '#40c4ff']
    for (let i = 0; i < 8; i++) {
      const lx = -63 + i * 18
      ctx.fillStyle = colors[(i + Math.floor(this.t * 8)) % colors.length]
      ctx.beginPath()
      ctx.arc(lx, 6 + Math.abs(lx) * 0.03, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = 'rgba(170,255,225,0.85)'
    ctx.beginPath()
    ctx.ellipse(0, 15, 26, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}
