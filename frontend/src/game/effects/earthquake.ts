import { GROUND_Y } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, clamp, pick, rand } from '../rng'
import { BaseEffect } from './base'

/** 🫨 Động đất: rung lắc liên tục, nứt tường, vỡ kính, nghiêng nhà, nứt toác mặt đất */
export class EarthquakeEffect extends BaseEffect {
  readonly methodId = 'earthquake'
  private readonly duration = 9
  private cracked = false
  private shouts = [3, 5.2]

  constructor(engine: GameEngine) {
    super(engine)
    engine.sound.rumble(this.duration, 0.9)
    engine.popText('ĐỘNG ĐẤT 9 ĐỘ RICHTER!', engine.W / 2, 160, { size: 38, color: '#ffcc80', life: 2, vy: -10 })
  }

  private intensity() {
    const t = this.t
    if (t < 2) return t / 2
    if (t < 6.5) return 1
    if (t < this.duration) return 1 - (t - 6.5) / 2.5
    return 0
  }

  protected tick(dt: number) {
    const e = this.e
    const I = this.intensity()
    e.quake(0.5 * I + rand(0, 0.1) * I)
    for (const b of e.buildings) {
      if (b.gone || b.build < 1) continue
      const hf = b.h / 260
      b.shake = Math.max(b.shake, 4 * I)
      e.damageBuilding(b, 6.2 * I * hf * dt, 'earthquake', { windowBreak: 1.2 * I * dt })
      const vh = visibleHeight(b)
      if (vh < 12) continue
      if (chance(dt * 1.4 * I)) {
        e.damageBuilding(b, 3, 'earthquake', {
          hitX: b.x + rand(5, b.w - 5),
          hitY: GROUND_Y - rand(5, vh - 5),
          holes: false,
          debrisPower: 0.4,
        })
      }
      if (chance(dt * 1.2 * I)) e.debris(b.x + rand(0, b.w), e.topY(b) + 4, b.color, 3, 0.4)
      if (chance(dt * 0.8 * I)) e.shards(b.x + rand(0, b.w), GROUND_Y - rand(10, vh), 5)
      if (this.t > 3 && I > 0.8 && b.tiltTarget === 0 && chance(dt * 0.25)) b.tiltTarget = rand(-0.07, 0.07)
    }
    for (const t of e.trees) if (!t.gone && chance(dt * I * 0.3)) t.tilt = clamp(t.tilt + rand(-0.15, 0.15), -0.5, 0.5)
    if (chance(dt * 6 * I)) e.dust(rand(0, e.W), GROUND_Y - 4, 0.6, 1)
    if (!this.cracked && this.t > 2.2) {
      this.cracked = true
      for (let i = 0; i < 3; i++) {
        let x = rand(80, e.W - 80)
        let y = GROUND_Y + rand(6, 70)
        const dir = chance(0.5) ? 1 : -1
        const pts = [x, y]
        const n = Math.floor(rand(9, 14))
        for (let k = 0; k < n; k++) {
          x += dir * rand(25, 60)
          y = clamp(y + rand(-10, 10), GROUND_Y + 3, e.H - 4)
          pts.push(x, y)
        }
        e.groundCracks.push({ pts, progress: 0 })
      }
    }
    while (this.shouts.length && this.t >= this.shouts[0]) {
      this.shouts.shift()
      e.popText(pick(['RẦM RẦM!', 'ẦM ẦM...', 'RUNG QUÁ!']), rand(300, e.W - 300), rand(180, 300), { size: 36, color: '#ffe0b2' })
    }
    if (this.t > this.duration) this.done = true
  }
}
