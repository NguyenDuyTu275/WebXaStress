import { GROUND_Y, type Building } from '../campus'
import { visibleHeight } from '../draw'
import type { GameEngine } from '../engine'
import { chance, pick, rand } from '../rng'
import { BaseEffect } from './base'

type ZState = 'rise' | 'walk' | 'climb' | 'attack' | 'fall' | 'leave'

interface Zombie {
  x: number
  climb: number
  climbMax: number
  dir: 1 | -1
  speed: number
  state: ZState
  target: Building | null
  phase: number
  shirt: string
  skin: string
  hitTimer: number
  alpha: number
  riseT: number
  fallV: number
  scale: number
  sink: number
}

const SHIRTS = ['#e0e0e0', '#5c6bc0', '#8d6e63', '#26a69a', '#ef5350', '#78909c', '#ffca28', '#ab47bc']
const LINES = ['NÃOOO...', 'GRRR!', 'ĐIỂM... ĐIỂM...', 'HỌC LẠI...', 'ỨỨ...', 'DEADLINE...', 'TÍN CHỈ...']

/** 🧟 Zombie tràn vào khuôn viên, leo lên tường và gặm nát tòa nhà */
export class ZombieEffect extends BaseEffect {
  readonly methodId = 'zombie'
  private readonly duration = 15
  private readonly total: number
  private zs: Zombie[] = []
  private spawned = 0
  private spawnTimer = 0
  private fog = 0

  constructor(engine: GameEngine) {
    super(engine)
    this.mood('night')
    const m = engine.multiplier('zombie')
    this.total = m > 1 ? 48 : m < 1 ? 22 : 34
    engine.sound.groan()
    engine.popText('ZOMBIE ĐẾN!!!', engine.W / 2, 170, { size: 46, color: '#9ccc65', life: 1.8, vy: -10 })
  }

  private spawnOne() {
    const e = this.e
    const fromGround = chance(0.3)
    const dir: 1 | -1 = chance(0.5) ? 1 : -1
    const x = fromGround ? rand(200, e.W - 60) : dir === 1 ? rand(-60, -15) : e.W + rand(15, 60)
    const skin = pick(['#8bc34a', '#9ccc65', '#7cb342', '#aed581'])
    this.zs.push({
      x,
      climb: 0,
      climbMax: 0,
      dir,
      speed: rand(30, 56),
      state: fromGround ? 'rise' : 'walk',
      target: null,
      phase: rand(0, 6),
      shirt: pick(SHIRTS),
      skin,
      hitTimer: rand(0.4, 1.1),
      alpha: 1,
      riseT: 0,
      fallV: 0,
      scale: rand(0.9, 1.15),
      sink: 0,
    })
    if (fromGround) e.debris(x, GROUND_Y + 4, '#5d4037', 6, 0.5)
  }

  private pickTarget(z: Zombie): Building | null {
    const alive = this.e.aliveBuildings()
    if (!alive.length) return null
    let best: Building | null = null
    let bestD = Infinity
    for (const b of alive) {
      const d = Math.abs(b.x + b.w / 2 - z.x) + rand(0, 160)
      if (d < bestD) {
        bestD = d
        best = b
      }
    }
    return best
  }

  protected tick(dt: number) {
    const e = this.e
    this.fog = Math.min(1, this.fog + dt * 0.5)
    if (this.t < 9.5 && this.spawned < this.total) {
      this.spawnTimer -= dt
      while (this.spawnTimer <= 0 && this.spawned < this.total) {
        this.spawnOne()
        this.spawned++
        this.spawnTimer += 9.5 / this.total
      }
    }
    const ending = this.t > this.duration
    for (const z of this.zs) {
      z.phase += dt * 6
      const tgt = z.target
      const tgtDead = !tgt || tgt.gone || tgt.hp <= 0
      switch (z.state) {
        case 'rise':
          z.riseT += dt * 0.8
          if (chance(dt * 8)) e.debris(z.x, GROUND_Y + 2, '#5d4037', 1, 0.3)
          if (z.riseT >= 1) z.state = 'walk'
          break
        case 'walk': {
          if (ending) {
            z.state = 'leave'
            break
          }
          if (tgtDead) z.target = this.pickTarget(z)
          const b = z.target
          if (!b) {
            z.x += z.dir * z.speed * dt
            break
          }
          const tx = Math.min(Math.max(z.x, b.x + 8), b.x + b.w - 8)
          if (Math.abs(tx - z.x) < 2) {
            z.state = 'climb'
            z.climbMax = rand(0.12, 0.85) * visibleHeight(b)
          } else {
            z.dir = tx > z.x ? 1 : -1
            z.x += z.dir * z.speed * dt
          }
          break
        }
        case 'climb':
          if (tgtDead || ending) {
            z.state = 'fall'
            break
          }
          z.climb += dt * 38
          if (z.climb >= Math.min(z.climbMax, visibleHeight(tgt!) - 12)) z.state = 'attack'
          break
        case 'attack': {
          if (tgtDead || ending) {
            z.state = 'fall'
            break
          }
          const b = tgt!
          const vh = visibleHeight(b)
          if (z.climb > vh - 10) z.climb = Math.max(0, vh - 10)
          z.hitTimer -= dt
          if (z.hitTimer <= 0) {
            z.hitTimer = rand(0.7, 1.3)
            const hy = GROUND_Y - b.lift - z.climb - 16
            e.damageBuilding(b, 2.0, 'zombie', {
              hitX: z.x,
              hitY: hy,
              holes: chance(0.35),
              holeScale: 0.6,
              debrisPower: 0.5,
            })
            b.infected = Math.min(1, b.infected + 0.05)
            for (let i = 0; i < 3; i++) {
              e.particles.spawn({
                x: z.x,
                y: hy,
                vx: rand(-60, 60),
                vy: rand(-80, 0),
                gravity: 500,
                size: rand(5, 9),
                max: rand(0.4, 0.8),
                sprites: ['green'],
                alpha: 0.8,
              })
            }
            if (chance(0.1)) {
              e.sound.groan()
              e.popText(pick(LINES), z.x, hy - 30, { size: 17, color: '#c5e1a5', life: 1.1 })
            }
          }
          break
        }
        case 'fall':
          z.fallV += 600 * dt
          z.climb -= z.fallV * dt
          if (z.climb <= 0) {
            z.climb = 0
            z.fallV = 0
            z.target = null
            z.state = ending ? 'leave' : 'walk'
          }
          break
        case 'leave':
          z.sink += dt * 22
          z.alpha -= dt * 0.7
          break
      }
    }
    this.zs = this.zs.filter((z) => z.alpha > 0 && z.x > -120 && z.x < e.W + 120)
    if (ending && (this.zs.length === 0 || this.t > this.duration + 4)) this.done = true
  }

  drawFront(ctx: CanvasRenderingContext2D) {
    for (const z of this.zs) this.drawZombie(ctx, z)
    const a = this.fog * (this.t > this.duration ? Math.max(0, 1 - (this.t - this.duration) / 3) : 1)
    if (a > 0.01) {
      const g = ctx.createLinearGradient(0, GROUND_Y - 90, 0, this.e.H)
      g.addColorStop(0, 'rgba(120,200,90,0)')
      g.addColorStop(1, `rgba(120,200,90,${0.22 * a})`)
      ctx.fillStyle = g
      ctx.fillRect(0, GROUND_Y - 90, this.e.W, this.e.H - GROUND_Y + 90)
    }
  }

  private drawZombie(ctx: CanvasRenderingContext2D, z: Zombie) {
    const s = z.scale
    const rising = z.state === 'rise'
    ctx.save()
    if (rising) {
      ctx.beginPath()
      ctx.rect(z.x - 40, 0, 80, GROUND_Y + 6)
      ctx.clip()
    }
    const yOff = rising ? (1 - z.riseT) * 40 : z.sink
    ctx.translate(z.x, GROUND_Y - z.climb + yOff)
    ctx.scale(z.dir * s, s)
    ctx.globalAlpha = Math.max(0, z.alpha)
    const walking = z.state === 'walk' || z.state === 'leave'
    const climbing = z.state === 'climb' || z.state === 'attack'
    const sw = walking ? Math.sin(z.phase) : climbing ? Math.sin(z.phase * 0.8) : 0
    ctx.lineCap = 'round'
    ctx.strokeStyle = '#34405a'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.moveTo(0, -16)
    ctx.lineTo(sw * 6, 0)
    ctx.moveTo(0, -16)
    ctx.lineTo(-sw * 6, 0)
    ctx.stroke()
    ctx.fillStyle = z.shirt
    ctx.beginPath()
    ctx.roundRect(-6, -32, 12, 17, 3)
    ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.fillRect(-2, -20, 5, 4)
    ctx.strokeStyle = z.skin
    ctx.lineWidth = 3.5
    ctx.beginPath()
    if (climbing) {
      ctx.moveTo(-1, -29)
      ctx.lineTo(-5 + sw * 3, -45)
      ctx.moveTo(2, -29)
      ctx.lineTo(6 - sw * 3, -45)
    } else {
      ctx.moveTo(2, -29)
      ctx.lineTo(16, -30 + sw * 2)
      ctx.moveTo(2, -26)
      ctx.lineTo(15, -25 - sw * 2)
    }
    ctx.stroke()
    ctx.fillStyle = z.skin
    ctx.beginPath()
    ctx.arc(1, -38 + Math.sin(z.phase * 0.5) * 0.8, 6.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#d50000'
    ctx.beginPath()
    ctx.arc(3.8, -39, 1.4, 0, Math.PI * 2)
    ctx.arc(-0.6, -39, 1.4, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#33691e'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(0, -35)
    ctx.lineTo(4.5, -35.5)
    ctx.stroke()
    ctx.restore()
  }
}
