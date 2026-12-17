import { GROUND_Y } from '../campus'
import type { GameEngine } from '../engine'
import { chance, pick, rand } from '../rng'
import { BaseEffect } from './base'

type MState = 'walk' | 'roar' | 'bite'

const S = 1.05
const STRIDE = 30
const GREEN = '#5b8c3a'
const DARK = '#3f6b27'
const BELLY = '#b3cf73'

/** 🦖 Khủng long bạo chúa khổng lồ đi ngang trường: giẫm, gầm, cắn */
export class MonsterEffect extends BaseEffect {
  readonly methodId = 'monster'
  private x: number
  private readonly dir = -1
  private walkPhase = 0
  private state: MState = 'walk'
  private stateT = 0
  private biteCooldown = 2
  private roared = 0
  private jaw = 0
  private lunge = 0
  private lastSign = 1
  private bitten = false
  private roarFired = false

  constructor(engine: GameEngine) {
    super(engine)
    this.x = engine.W + 300
    engine.sound.stomp()
    engine.popText('KHỦNG LONG!!!', engine.W / 2, 150, { size: 46, color: '#aed581', life: 1.6, vy: -10 })
  }

  /** Đổi tọa độ cục bộ (nhìn sang phải) sang tọa độ thế giới */
  private world(lx: number, ly: number) {
    return { x: this.x + this.dir * lx * S, y: GROUND_Y + ly * S }
  }

  private mouth() {
    return this.world(190 + 40 * this.lunge, -268 + 120 * this.lunge)
  }

  private biteTarget() {
    const reach = this.world(215, -170)
    return this.e.standingBuildings().find((b) => reach.x >= b.x - 10 && reach.x <= b.x + b.w + 10 && this.e.topY(b) < GROUND_Y - 150)
  }

  protected tick(dt: number) {
    const e = this.e
    this.stateT += dt
    switch (this.state) {
      case 'walk': {
        this.x += this.dir * 115 * dt
        this.walkPhase += dt * 4.4
        this.jaw = Math.max(0, this.jaw - dt * 3)
        this.lunge = Math.max(0, this.lunge - dt * 3)
        const sign = Math.cos(this.walkPhase) >= 0 ? 1 : -1
        if (sign !== this.lastSign) {
          this.lastSign = sign
          this.step(sign < 0 ? 'front' : 'back')
        }
        this.biteCooldown -= dt
        if (this.roared === 0 && this.x < e.W - 120) this.enter('roar')
        else if (this.roared === 1 && this.x < e.W * 0.42) this.enter('roar')
        else if (this.biteCooldown <= 0 && this.biteTarget()) this.enter('bite')
        // Đuôi quét phía sau
        if (chance(dt * 2)) {
          const tail = this.world(-300, -120)
          e.damageArea(tail.x, tail.y, 45, 6, 'monster', { debrisPower: 0.6 })
        }
        if (this.x < -420) this.done = true
        break
      }
      case 'roar': {
        this.jaw = Math.min(1, this.jaw + dt * 5)
        this.lunge = Math.min(0.25, this.lunge + dt * 2)
        if (!this.roarFired && this.stateT > 0.15) {
          this.roarFired = true
          const m = this.mouth()
          e.sound.roar()
          e.addTrauma(0.5)
          e.popText('GRAOOOO!', m.x - 40, m.y - 60, { size: 48, color: '#c5e1a5', life: 1.4 })
          e.ring(m.x, m.y, 260, 'rgba(220,255,200,', 0.6)
          e.ring(m.x, m.y, 380, 'rgba(220,255,200,', 0.9)
          e.damageArea(m.x - 180, m.y + 60, 300, 4, 'monster', { holes: false, debris: false })
        }
        if (this.stateT > 1.5) {
          this.roared++
          this.enter('walk')
        }
        break
      }
      case 'bite': {
        const k = this.stateT
        if (k < 0.4) {
          this.jaw = Math.min(1, this.jaw + dt * 4)
          this.lunge = Math.min(1, k / 0.4)
        } else if (k < 0.7) {
          this.jaw = Math.max(0, this.jaw - dt * 6)
          if (!this.bitten) {
            this.bitten = true
            const m = this.mouth()
            e.damageArea(m.x, m.y + 15, 80, 30, 'monster', { debrisPower: 1.3 })
            e.sound.crunch()
            e.addTrauma(0.3)
            e.popText(pick(['RẮC!', 'NGOẠM!', 'NHAI NHAI!', 'CẮN!']), m.x, m.y - 40, { size: 34, color: '#ffe082' })
          }
        } else {
          this.lunge = Math.max(0, 1 - (k - 0.7) / 0.4)
        }
        if (k > 1.1) {
          this.biteCooldown = rand(1.8, 2.8)
          this.enter('walk')
        }
        break
      }
    }
  }

  private enter(s: MState) {
    this.state = s
    this.stateT = 0
    this.bitten = false
    this.roarFired = false
  }

  private step(which: 'front' | 'back') {
    const e = this.e
    const footLx = which === 'front' ? 40 + STRIDE * Math.sin(this.walkPhase) : -30 - STRIDE * Math.sin(this.walkPhase)
    const foot = this.world(footLx + 10, 0)
    e.sound.stomp()
    e.addTrauma(0.22)
    e.dust(foot.x, GROUND_Y - 4, 0.8, 4)
    e.damageArea(foot.x, GROUND_Y - 25, 70, 14, 'monster', { debrisPower: 0.8, uproot: true })
    if (chance(0.25)) e.popText('RẦM!', foot.x, GROUND_Y - 70, { size: 26, color: '#ffcc80', life: 0.8 })
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    const ph = this.walkPhase
    const bob = this.state === 'walk' ? -Math.abs(Math.sin(ph)) * 6 : 0
    const tailWave = Math.sin(this.t * 2.2) * 16
    ctx.save()
    ctx.translate(this.x, GROUND_Y)
    ctx.scale(this.dir * S, S)
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    this.leg(ctx, -30 - STRIDE * Math.sin(ph), Math.max(0, -Math.cos(ph)) * 20, DARK, bob)

    // Đuôi
    ctx.fillStyle = GREEN
    ctx.beginPath()
    ctx.moveTo(-20, -222 + bob)
    ctx.quadraticCurveTo(-160, -205 + tailWave * 0.4, -310, -122 + tailWave)
    ctx.quadraticCurveTo(-160, -148, -10, -148 + bob)
    ctx.closePath()
    ctx.fill()

    // Thân
    ctx.beginPath()
    ctx.ellipse(20, -190 + bob, 102, 62, -0.25, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = BELLY
    ctx.beginPath()
    ctx.ellipse(48, -163 + bob, 60, 28, -0.35, 0, Math.PI * 2)
    ctx.fill()

    // Gai lưng
    ctx.fillStyle = DARK
    for (let i = 0; i < 9; i++) {
      const k = i / 8
      const bx = -150 + k * 240
      const by = -205 - Math.sin(k * Math.PI) * 50 + bob + (k < 0.35 ? (0.35 - k) * 40 : 0)
      ctx.beginPath()
      ctx.moveTo(bx - 9, by + 4)
      ctx.lineTo(bx, by - 18)
      ctx.lineTo(bx + 9, by + 4)
      ctx.closePath()
      ctx.fill()
    }

    // Cổ
    const hx = 128 + 40 * this.lunge
    const hy = -282 + 120 * this.lunge + bob
    ctx.fillStyle = GREEN
    ctx.beginPath()
    ctx.moveTo(62, -236 + bob)
    ctx.quadraticCurveTo(98, -262 + bob, hx - 4, hy - 8)
    ctx.lineTo(hx + 26, hy + 24)
    ctx.quadraticCurveTo(110, -196 + bob, 84, -168 + bob)
    ctx.closePath()
    ctx.fill()

    // Tay ngắn ngủn
    const wave = Math.sin(this.t * 6) * 0.3
    ctx.strokeStyle = GREEN
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.moveTo(92, -172 + bob)
    ctx.lineTo(110, -158 + bob + wave * 10)
    ctx.lineTo(120, -166 + bob + wave * 14)
    ctx.stroke()
    ctx.strokeStyle = '#f5f5dc'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(120, -166 + bob + wave * 14)
    ctx.lineTo(126, -162 + bob + wave * 14)
    ctx.stroke()

    // Đầu
    ctx.save()
    ctx.translate(hx, hy)
    ctx.rotate(this.lunge * 0.55)
    const jawA = this.jaw * 0.55
    // Miệng trong
    ctx.fillStyle = '#7b1f1f'
    ctx.beginPath()
    ctx.moveTo(-6, 4)
    ctx.lineTo(80, 2)
    ctx.lineTo(Math.cos(jawA) * 76, 6 + Math.sin(jawA) * 76)
    ctx.closePath()
    ctx.fill()
    // Hàm dưới
    ctx.save()
    ctx.translate(-6, 6)
    ctx.rotate(jawA)
    ctx.fillStyle = DARK
    ctx.beginPath()
    ctx.moveTo(0, -2)
    ctx.lineTo(74, 0)
    ctx.quadraticCurveTo(70, 13, 50, 15)
    ctx.lineTo(0, 13)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#fffde7'
    for (let i = 12; i < 70; i += 10) {
      ctx.beginPath()
      ctx.moveTo(i, 0)
      ctx.lineTo(i + 3.5, -7)
      ctx.lineTo(i + 7, 0)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
    // Hộp sọ
    ctx.fillStyle = GREEN
    ctx.beginPath()
    ctx.moveTo(-18, -22)
    ctx.quadraticCurveTo(20, -34, 60, -24)
    ctx.quadraticCurveTo(86, -18, 86, 0)
    ctx.lineTo(20, 5)
    ctx.lineTo(-18, 14)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#fffde7'
    for (let i = 16; i < 82; i += 10) {
      ctx.beginPath()
      ctx.moveTo(i, 2)
      ctx.lineTo(i + 3.5, 10)
      ctx.lineTo(i + 7, 2)
      ctx.closePath()
      ctx.fill()
    }
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(22, -13, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = this.state === 'roar' ? '#d32f2f' : '#111'
    ctx.beginPath()
    ctx.arc(24, -13, 3.6, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = DARK
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(12, -22)
    ctx.lineTo(32, -19)
    ctx.stroke()
    ctx.fillStyle = DARK
    ctx.beginPath()
    ctx.arc(76, -12, 2.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    this.leg(ctx, 40 + STRIDE * Math.sin(ph), Math.max(0, Math.cos(ph)) * 20, GREEN, bob)
    ctx.restore()
  }

  private leg(ctx: CanvasRenderingContext2D, footX: number, lift: number, color: string, bob: number) {
    const hipX = footX > 0 ? 25 : -5
    const hipY = -158 + bob
    const kneeX = (hipX + footX) / 2 + 22
    const kneeY = -82 - lift * 0.5
    const footY = -12 - lift
    ctx.strokeStyle = color
    ctx.lineWidth = 46
    ctx.beginPath()
    ctx.moveTo(hipX, hipY)
    ctx.lineTo(kneeX, kneeY)
    ctx.stroke()
    ctx.lineWidth = 26
    ctx.beginPath()
    ctx.moveTo(kneeX, kneeY)
    ctx.lineTo(footX, footY)
    ctx.stroke()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.ellipse(footX + 14, footY + 6, 30, 10, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f5f5dc'
    for (let i = 0; i < 3; i++) {
      ctx.beginPath()
      ctx.moveTo(footX + 30 + i * 4, footY + 2 + i * 3)
      ctx.lineTo(footX + 44 + i * 3, footY + 6 + i * 3)
      ctx.lineTo(footX + 30 + i * 4, footY + 9 + i * 3)
      ctx.closePath()
      ctx.fill()
    }
  }
}
