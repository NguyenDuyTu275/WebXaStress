import { GROUND_Y, type Building } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, pick, rand } from '../rng'
import { BaseEffect } from './base'

/** 🔥 Ném một ngọn đuốc, lửa bùng lên rồi lan sang các tòa nhà bên cạnh */
export class FireEffect extends BaseEffect {
  readonly methodId = 'fire'
  private readonly duration = 10
  private torch = { x: -30, y: 560, vx: 0, vy: 0, rot: 0, active: true }
  private ignited = new Set<Building>()
  private announcedSpread = false

  constructor(engine: GameEngine) {
    super(engine)
    const alive = engine.aliveBuildings()
    const target = alive.length ? pick(alive) : null
    const tx = target ? target.x + target.w / 2 : engine.W / 2
    const ty = target ? GROUND_Y - visibleHeight(target) * 0.5 : GROUND_Y - 20
    const T = 1.1
    const g = 520
    this.torch.vx = (tx - this.torch.x) / T
    this.torch.vy = (ty - this.torch.y - 0.5 * g * T * T) / T
    this.mood('fire')
    engine.sound.whoosh()
  }

  protected tick(dt: number) {
    const torch = this.torch
    if (torch.active) {
      torch.vy += 520 * dt
      torch.x += torch.vx * dt
      torch.y += torch.vy * dt
      torch.rot += dt * 12
      this.e.flame(torch.x, torch.y, 0.7)
      const hit = this.e.buildingAt(torch.x, torch.y)
      if (hit || torch.y >= GROUND_Y || torch.x > this.e.W + 40) {
        torch.active = false
        const b =
          hit ??
          this.e
            .aliveBuildings()
            .sort((a, c) => Math.abs(a.x + a.w / 2 - torch.x) - Math.abs(c.x + c.w / 2 - torch.x))[0]
        if (b) {
          b.fire = 1
          b.fireSource = 'fire'
          this.ignited.add(b)
        }
        this.e.explode(torch.x, torch.y, 0.7, { silent: true })
        this.e.sound.whoosh()
        this.e.popText('PHỪNG!', torch.x, torch.y - 50, { size: 40, color: '#ff9800' })
      }
    } else if (this.t < this.duration) {
      for (const b of this.e.buildings) {
        if (b.gone) continue
        if (b.fire > 0.05 && b.fireSource === 'fire') this.ignited.add(b)
        if (this.ignited.has(b)) b.fire = Math.min(1, b.fire + 0.22 * dt)
      }
      // Lửa lan nhanh sang tòa bên cạnh
      for (const b of [...this.ignited]) {
        if (b.fire < 0.5 || b.gone) continue
        for (const o of this.e.buildings) {
          if (o.gone || this.ignited.has(o) || o.build < 1) continue
          const gap = Math.max(o.x - (b.x + b.w), b.x - (o.x + o.w))
          if (gap < 90 && chance(dt * 0.45)) {
            o.fire = Math.max(o.fire, 0.35)
            o.fireSource = 'fire'
            this.ignited.add(o)
            if (!this.announcedSpread) {
              this.announcedSpread = true
              this.e.popText('LỬA LAN RỘNG!', o.x + o.w / 2, this.e.topY(o) - 40, { size: 30, color: '#ffab40' })
            }
          }
        }
        for (const t of this.e.trees) {
          if (!t.gone && t.burned < 0.1 && t.x > b.x - 60 && t.x < b.x + b.w + 60 && chance(dt * 0.5)) t.burned = 0.12
        }
      }
      // Thỉnh thoảng có vụ nổ nhỏ (bình gas căng tin, máy lạnh...)
      if (chance(dt * 0.6) && this.ignited.size) {
        const b = pick([...this.ignited])
        if (!b.gone && b.hp > 0) {
          const x = b.x + rand(12, b.w - 12)
          const y = GROUND_Y - b.lift - rand(10, Math.max(12, visibleHeight(b) - 10))
          this.e.explode(x, y, 0.55)
          this.e.damageBuilding(b, 7, 'fire', { hitX: x, hitY: y, holeScale: 0.8 })
          if (chance(0.5)) this.e.popText(pick(['BỤP!', 'XÈO!', 'BÙNG!']), x, y - 30, { size: 26, color: '#ffcc80' })
        }
      }
    }
    if (this.t > this.duration + 1.5) this.done = true
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    const t = this.torch
    if (!t.active) return
    ctx.save()
    ctx.translate(t.x, t.y)
    ctx.rotate(t.rot)
    ctx.fillStyle = '#6d4c41'
    ctx.fillRect(-3, 0, 6, 34)
    ctx.fillStyle = '#3e2723'
    ctx.fillRect(-5, -4, 10, 8)
    ctx.restore()
  }
}
