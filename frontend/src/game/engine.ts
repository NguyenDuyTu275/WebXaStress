import type { University } from '../types'
import { generateCampus, GROUND_Y, WORLD_H, WORLD_W, type Building, type Campus, type Tree } from './campus'
import {
  drawBuilding,
  drawClouds,
  drawGround,
  drawRubble,
  drawSky,
  drawSkyline,
  drawSun,
  drawTree,
  FONT_FX,
  visibleHeight,
} from './draw'
import { createEffect } from './effects'
import { ParticleSystem } from './particles'
import { chance, clamp, lerp, mixHex, pick, rand, randInt, shade } from './rng'
import { SoundFX } from './sound'
import type { SpriteName } from './sprites'

export interface Effect {
  readonly methodId: string
  done: boolean
  update(dt: number): void
  /** Vẽ phía sau các tòa nhà */
  drawBack?(ctx: CanvasRenderingContext2D): void
  /** Vẽ phía trước các tòa nhà, dưới lớp hạt */
  drawFront?(ctx: CanvasRenderingContext2D): void
  /** Vẽ trên cùng */
  drawTop?(ctx: CanvasRenderingContext2D): void
  dispose?(): void
}

export interface DamageOpts {
  hitX?: number
  hitY?: number
  holes?: boolean
  holeScale?: number
  debris?: boolean
  debrisPower?: number
  burn?: number
  ignite?: number
  /** Bỏ qua hệ số kháng/yếu của trường */
  force?: boolean
  intensity?: number
  windowBreak?: number
  /** Có làm bật gốc cây không (lốc xoáy, hạt nhân) */
  uproot?: boolean
}

export interface EngineStatus {
  destruction: number
  running: string[]
  razed: boolean
  buildingsLeft: number
  buildingsTotal: number
  rebuilding: boolean
}

export interface EngineCallbacks {
  onStatus?(s: EngineStatus): void
  onNews?(text: string): void
  onAttackEnd?(methodId: string, damage: number, razed: boolean): void
  onRazed?(): void
  onModifier?(kind: 'resist' | 'weak', quip: string): void
}

interface Mood {
  top: string
  bottom: string
  overlay: [number, number, number, number]
  sun: number
  clouds: string
  night: number
}

const BASE_MOOD: Mood = {
  top: '#4fa3e3',
  bottom: '#cdeeff',
  overlay: [0, 0, 0, 0],
  sun: 1,
  clouds: '#ffffff',
  night: 0,
}

const MOODS: Record<string, Mood> = {
  storm: { top: '#222d38', bottom: '#5c6b78', overlay: [20, 30, 45, 0.3], sun: 0, clouds: '#56606b', night: 0.35 },
  night: { top: '#060a16', bottom: '#2a2340', overlay: [10, 28, 18, 0.42], sun: 0, clouds: '#2d3440', night: 1 },
  fire: { top: '#4a2a1e', bottom: '#f08a4b', overlay: [90, 30, 0, 0.12], sun: 0.2, clouds: '#6d5a52', night: 0.25 },
  meteor: { top: '#1d0f2a', bottom: '#e0603f', overlay: [60, 10, 30, 0.2], sun: 0, clouds: '#4a3550', night: 0.6 },
  alien: { top: '#05141c', bottom: '#2f6f6a', overlay: [0, 40, 40, 0.3], sun: 0, clouds: '#22403f', night: 0.9 },
  deadline: { top: '#3b3b44', bottom: '#a7a7ad', overlay: [40, 40, 50, 0.18], sun: 0, clouds: '#d0d0d0', night: 0.1 },
  nuke: { top: '#3a120a', bottom: '#ff8a3d', overlay: [120, 40, 0, 0.22], sun: 0, clouds: '#5a3a30', night: 0.4 },
}

interface TextPop {
  text: string
  x: number
  y: number
  vy: number
  life: number
  max: number
  size: number
  color: string
  rot: number
}

interface Ring {
  x: number
  y: number
  max: number
  life: number
  maxLife: number
  color: string
}

interface Crater {
  x: number
  w: number
}

interface Scorch {
  x: number
  w: number
  a: number
}

export interface GroundCrack {
  pts: number[]
  progress: number
}

interface PaperSheet {
  x: number
  off: number
  rot: number
  tone: string
}

const STATUS_INTERVAL = 0.1

export class GameEngine {
  readonly W = WORLD_W
  readonly H = WORLD_H
  readonly groundY = GROUND_Y
  readonly particles = new ParticleSystem()
  readonly sound = new SoundFX()
  readonly university: University

  campus!: Campus
  buildings: Building[] = []
  trees: Tree[] = []
  effects: Effect[] = []
  texts: TextPop[] = []
  rings: Ring[] = []
  craters: Crater[] = []
  scorches: Scorch[] = []
  groundCracks: GroundCrack[] = []
  paperPile = 0
  time = 0

  private readonly canvas: HTMLCanvasElement
  private readonly ctx: CanvasRenderingContext2D
  private readonly cb: EngineCallbacks
  private readonly resizeObs: ResizeObserver
  private paperSheets: PaperSheet[] = []
  private trauma = 0
  private flashAlpha = 0
  private flashColor = '#ffffff'
  private flashDecay = 2
  private moodRefs = new Map<string, number>()
  private moodWeights = new Map<string, number>()
  private dealtBy: Record<string, number> = {}
  private effectStart = new Map<Effect, number>()
  private razed = false
  private razedReported = false
  private totalWeight = 1
  private raf = 0
  private lastTs = 0
  private statusTimer = 0
  private lastStatusKey = ''
  private lastPunch = 0
  private scale = 1
  private offsetX = 0
  private offsetY = 0
  private disposed = false

  constructor(canvas: HTMLCanvasElement, university: University, callbacks: EngineCallbacks = {}) {
    this.canvas = canvas
    this.university = university
    this.cb = callbacks
    this.ctx = canvas.getContext('2d')!
    this.loadCampus(false)
    this.paperSheets = Array.from({ length: 140 }, () => ({
      x: rand(-20, WORLD_W + 20),
      off: rand(0, 1),
      rot: rand(-0.6, 0.6),
      tone: pick(['#ffffff', '#f3efe4', '#e9eef7', '#fff6d6']),
    }))
    this.resizeObs = new ResizeObserver(() => this.resize())
    this.resizeObs.observe(canvas)
    this.resize()
    void document.fonts?.ready.then(() => {
      for (const b of this.buildings) b.bannerFont = 0
    })
  }

  /* ------------------------------- vòng đời -------------------------------- */

  start() {
    this.lastTs = performance.now()
    const loop = (ts: number) => {
      if (this.disposed) return
      const dt = Math.min(0.05, Math.max(0, (ts - this.lastTs) / 1000))
      this.lastTs = ts
      this.update(dt)
      this.render()
      this.raf = requestAnimationFrame(loop)
    }
    this.raf = requestAnimationFrame(loop)
  }

  destroy() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resizeObs.disconnect()
    for (const e of this.effects) e.dispose?.()
    this.effects = []
    this.sound.dispose()
  }

  private loadCampus(animate: boolean) {
    this.campus = generateCampus(this.university)
    this.buildings = this.campus.buildings
    this.trees = this.campus.trees
    this.totalWeight = this.buildings.reduce((s, b) => s + b.weight, 0) || 1
    if (animate) {
      const order = [...this.buildings].sort((a, b) => a.x - b.x)
      order.forEach((b, i) => {
        b.build = 0
        b.buildDelay = i * 0.14
      })
    }
  }

  private resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const cw = this.canvas.clientWidth || WORLD_W
    const ch = this.canvas.clientHeight || WORLD_H
    this.canvas.width = Math.round(cw * dpr)
    this.canvas.height = Math.round(ch * dpr)
    this.scale = Math.min(this.canvas.width / WORLD_W, this.canvas.height / WORLD_H)
    this.offsetX = (this.canvas.width - WORLD_W * this.scale) / 2
    this.offsetY = (this.canvas.height - WORLD_H * this.scale) / 2
  }

  /** Đổi tọa độ chuột trên màn hình sang tọa độ thế giới game */
  toWorld(clientX: number, clientY: number) {
    const rect = this.canvas.getBoundingClientRect()
    const px = (clientX - rect.left) * (this.canvas.width / rect.width)
    const py = (clientY - rect.top) * (this.canvas.height / rect.height)
    return { x: (px - this.offsetX) / this.scale, y: (py - this.offsetY) / this.scale }
  }

  /* ------------------------------ điều khiển ------------------------------- */

  isRunning(methodId: string) {
    return this.effects.some((e) => e.methodId === methodId)
  }

  get rebuilding() {
    return this.buildings.some((b) => b.build < 1)
  }

  trigger(methodId: string): boolean {
    this.sound.unlock()
    if (this.isRunning(methodId) || this.rebuilding) return false
    const effect = createEffect(methodId, this)
    if (!effect) return false
    this.effects.push(effect)
    this.effectStart.set(effect, this.dealtBy[methodId] ?? 0)
    const u = this.university
    if (u.resist?.methodId === methodId) {
      this.cb.onModifier?.('resist', u.resist.quip)
      this.popText('KHÁNG CỰ! ×0.5', WORLD_W / 2, 150, { size: 30, color: '#7cc4ff' })
    }
    if (u.weak?.methodId === methodId) {
      this.cb.onModifier?.('weak', u.weak.quip)
      this.popText('ĐIỂM YẾU! ×1.75', WORLD_W / 2, 150, { size: 30, color: '#ff6b6b' })
    }
    this.emitStatus(true)
    return true
  }

  /** Đấm tay không: click trực tiếp lên khuôn viên */
  punch(x: number, y: number) {
    const now = performance.now()
    if (now - this.lastPunch < 85 || this.rebuilding) return
    this.lastPunch = now
    this.sound.unlock()
    this.sound.punch()
    const b = this.buildingAt(x, y)
    this.popText(pick(['BỐP!', 'BỤP!', 'RẮC!', 'HỰ!', 'CHÁT!', 'BỊCH!']), x + rand(-10, 10), y - 26, {
      size: 22,
      color: '#ffffff',
      life: 0.7,
    })
    for (let i = 0; i < 10; i++) {
      const a = rand(0, Math.PI * 2)
      const sp = rand(120, 300)
      this.particles.spawn({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        gravity: 500,
        size: 1.6,
        color: '#fff3c4',
        max: rand(0.15, 0.35),
        additive: true,
      })
    }
    if (b) {
      this.damageBuilding(b, 3.5, 'punch', { hitX: x, hitY: y, holeScale: 0.8, debrisPower: 0.7 })
    } else {
      this.dust(x, Math.min(y, GROUND_Y + 10), 1, 3)
    }
    this.addTrauma(0.07)
  }

  rebuild() {
    for (const e of this.effects) e.dispose?.()
    this.effects = []
    this.effectStart.clear()
    this.sound.stopAll()
    this.particles.clear()
    this.texts = []
    this.rings = []
    this.craters = []
    this.scorches = []
    this.groundCracks = []
    this.paperPile = 0
    this.moodRefs.clear()
    this.dealtBy = {}
    this.razed = false
    this.razedReported = false
    this.flashAlpha = 0
    this.loadCampus(true)
    this.sound.unlock()
    this.sound.build()
    this.emitStatus(true)
  }

  setMuted(muted: boolean) {
    this.sound.setMuted(muted)
  }

  /* ---------------------------- tiện ích cho hiệu ứng ---------------------------- */

  news(text: string) {
    this.cb.onNews?.(text)
  }

  pushMood(name: string): () => void {
    this.moodRefs.set(name, (this.moodRefs.get(name) ?? 0) + 1)
    let released = false
    return () => {
      if (released) return
      released = true
      this.moodRefs.set(name, Math.max(0, (this.moodRefs.get(name) ?? 0) - 1))
    }
  }

  addTrauma(amount: number) {
    this.trauma = Math.min(1, this.trauma + amount)
  }

  /** Giữ màn hình rung ở mức tối thiểu (dùng cho động đất) */
  quake(level: number) {
    this.trauma = Math.max(this.trauma, Math.min(1, level))
  }

  flash(color: string, alpha: number, decay = 2) {
    this.flashColor = color
    this.flashAlpha = Math.max(this.flashAlpha, alpha)
    this.flashDecay = decay
  }

  popText(
    text: string,
    x: number,
    y: number,
    o: { size?: number; color?: string; life?: number; vy?: number } = {},
  ) {
    this.texts.push({
      text,
      x,
      y,
      vy: o.vy ?? -38,
      life: 0,
      max: o.life ?? 1.2,
      size: o.size ?? 32,
      color: o.color ?? '#ffd54f',
      rot: rand(-0.12, 0.12),
    })
    if (this.texts.length > 40) this.texts.shift()
  }

  ring(x: number, y: number, max: number, color = 'rgba(255,240,220,', life = 0.45) {
    this.rings.push({ x, y, max, life: 0, maxLife: life, color })
  }

  addCrater(x: number, w: number) {
    this.craters.push({ x, w })
    if (this.craters.length > 30) this.craters.shift()
  }

  addScorch(x: number, w: number, a = 0.6) {
    this.scorches.push({ x, w, a })
    if (this.scorches.length > 30) this.scorches.shift()
  }

  aliveBuildings(): Building[] {
    return this.buildings.filter((b) => !b.gone && b.hp > 0 && b.build >= 1)
  }

  standingBuildings(): Building[] {
    return this.buildings.filter((b) => !b.gone && b.build >= 1 && visibleHeight(b) > 10)
  }

  topY(b: Building): number {
    return GROUND_Y - b.lift - visibleHeight(b)
  }

  buildingAt(x: number, y: number): Building | null {
    for (let i = this.buildings.length - 1; i >= 0; i--) {
      const b = this.buildings[i]
      if (b.gone || b.build < 1) continue
      if (x >= b.x && x <= b.x + b.w && y <= GROUND_Y - b.lift && y >= this.topY(b)) return b
    }
    return null
  }

  multiplier(src: string): number {
    const u = this.university
    if (u.resist?.methodId === src) return 0.5
    if (u.weak?.methodId === src) return 1.75
    return 1
  }

  destruction(): number {
    let lost = 0
    for (const b of this.buildings) lost += b.weight * (1 - Math.max(0, b.hp) / b.maxHp)
    return clamp((lost / this.totalWeight) * 100, 0, 100)
  }

  /* --------------------------------- sát thương --------------------------------- */

  damageArea(x: number, y: number, r: number, amount: number, src: string, o: DamageOpts = {}): number {
    let total = 0
    for (const b of this.buildings) {
      if (b.gone || b.build < 1) continue
      const x0 = b.x
      const x1 = b.x + b.w
      const y1 = GROUND_Y - b.lift
      const y0 = Math.min(y1 - 4, this.topY(b))
      const nx = clamp(x, x0, x1)
      const ny = clamp(y, y0, y1)
      const d = Math.hypot(x - nx, y - ny)
      if (d > r) continue
      const fall = 1 - (d / r) * 0.7
      total += this.damageBuilding(b, amount * fall, src, { ...o, hitX: nx, hitY: ny, intensity: fall })
    }
    for (const t of this.trees) {
      if (t.gone) continue
      const d = Math.hypot(x - t.x, y - (GROUND_Y - t.size))
      if (d > r + t.size) continue
      const k = 1 - d / (r + t.size)
      if ((o.uproot && amount * k > 15) || amount * k > 45) {
        t.gone = true
        this.debris(t.x, GROUND_Y - t.size, '#5a8f3c', 10, 1.2)
        this.debris(t.x, GROUND_Y - t.size * 0.5, '#6b4a2f', 5, 1)
      } else {
        t.tilt = clamp(t.tilt + (t.x > x ? 1 : -1) * k * 0.25, -0.5, 0.5)
        if (o.ignite || o.burn) t.burned = Math.max(t.burned, 0.12)
      }
    }
    return total
  }

  damageBuilding(b: Building, amount: number, src: string, o: DamageOpts = {}): number {
    if (b.gone || b.build < 1 || amount <= 0) return 0
    const raw = amount * (o.force ? 1 : this.multiplier(src))
    const dmg = Math.min(Math.max(0, b.hp), raw)
    if (dmg > 0) {
      b.hp -= dmg
      this.dealtBy[src] = (this.dealtBy[src] ?? 0) + ((dmg / b.maxHp) * b.weight * 100) / this.totalWeight
    }
    const k = o.intensity ?? 1
    if (o.hitX !== undefined && o.hitY !== undefined) {
      const vh = visibleHeight(b)
      const lx = clamp(o.hitX - b.x, 0, b.w)
      const ly = clamp(GROUND_Y - b.lift - o.hitY, 0, vh)
      if (o.holes !== false && raw >= 4 && b.holes.length < 48 && vh > 12) {
        const r = clamp(raw * 0.75, 7, 36) * (o.holeScale ?? 1) * rand(0.75, 1.2)
        b.holes.push({
          x: lx + rand(-6, 6),
          y: clamp(ly + rand(-6, 6), r * 0.4, Math.max(r * 0.4, vh)),
          r,
          pts: Array.from({ length: 9 }, () => rand(0.55, 1.15)),
        })
      }
      if (raw >= 3 && chance(0.6) && b.cracks.length < 44) {
        const pts = [lx, ly]
        let cx = lx
        let cy = ly
        const segs = randInt(3, 6)
        for (let i = 0; i < segs; i++) {
          cx = clamp(cx + rand(-14, 14), 0, b.w)
          cy = clamp(cy + rand(-16, 8), 0, b.h)
          pts.push(cx, cy)
        }
        b.cracks.push({ pts })
      }
      const broke = this.breakWindowsNear(b, lx, ly, Math.min(90, raw * 2.4))
      if (broke > 0) this.shards(o.hitX, o.hitY, Math.min(14, broke * 2))
      if (o.debris !== false) this.debris(o.hitX, o.hitY, b.color, Math.min(26, 4 + raw * 0.5), o.debrisPower ?? 1)
    }
    if (o.windowBreak && chance(o.windowBreak)) b.windows[randInt(0, b.windows.length - 1)] = 2
    if (o.burn) b.burn = Math.min(1, b.burn + o.burn * k)
    if (o.ignite) {
      b.fire = Math.min(1, Math.max(b.fire, o.ignite * k))
      b.fireSource = src
    }
    b.shake = Math.max(b.shake, Math.min(7, raw * 0.25))
    this.updateCollapseTarget(b)
    if (b.hp <= 0.001 && !b.destroyed) {
      b.destroyed = true
      this.onBuildingDestroyed(b)
    }
    return dmg
  }

  /** Xóa sổ hoàn toàn một tòa nhà (UFO bắt cóc) */
  eraseBuilding(b: Building, src: string) {
    if (b.hp > 0) this.damageBuilding(b, b.hp + 1, src, { force: true, holes: false, debris: false })
    b.gone = true
    b.fire = 0
  }

  private breakWindowsNear(b: Building, lx: number, ly: number, radius: number): number {
    const floorH = b.h / b.floors
    const colW = (b.w - 20) / b.cols
    let broke = 0
    for (let f = 0; f < b.floors; f++) {
      const wy = (f + 0.5) * floorH
      if (Math.abs(wy - ly) > radius) continue
      for (let c = 0; c < b.cols; c++) {
        const wx = 10 + (c + 0.5) * colW
        const idx = f * b.cols + c
        if (b.windows[idx] !== 2 && Math.hypot(wx - lx, wy - ly) < radius) {
          b.windows[idx] = 2
          broke++
        }
      }
    }
    return broke
  }

  private updateCollapseTarget(b: Building) {
    const ratio = 1 - Math.max(0, b.hp) / b.maxHp
    b.collapseTarget = b.hp <= 0.001 ? 0.93 : ratio < 0.45 ? 0 : Math.min(0.93, ((ratio - 0.45) / 0.55) * 0.9)
  }

  private onBuildingDestroyed(b: Building) {
    this.sound.collapse()
    this.dust(b.x + b.w / 2, GROUND_Y - 10, b.w / 60, 18)
    if (b.tiltTarget === 0) b.tiltTarget = rand(-0.05, 0.05)
    this.popText('SẬP!', b.x + b.w / 2, this.topY(b) - 30, { size: 30, color: '#ff8a65' })
    this.news(`💥 ${b.kind === 'gate' ? `Cổng trường ${b.label}` : b.label} đã đổ sập hoàn toàn!`)
  }

  /* ----------------------------------- hiệu ứng hạt ----------------------------------- */

  explode(
    x: number,
    y: number,
    size = 1,
    o: { tint?: 'fire' | 'green' | 'blue' | 'purple'; silent?: boolean; noSmoke?: boolean } = {},
  ) {
    const seq: SpriteName[] =
      o.tint === 'green'
        ? ['white', 'green', 'green']
        : o.tint === 'blue'
          ? ['white', 'blue', 'cyan']
          : o.tint === 'purple'
            ? ['white', 'purple', 'purple']
            : ['white', 'yellow', 'orange', 'red']
    this.particles.spawn({ x, y, size: 150 * size, grow: 320 * size, max: 0.3, sprites: ['white'], additive: true, alpha: 0.9 })
    const n = Math.round(16 * size)
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2)
      const sp = rand(40, 270) * size
      this.particles.spawn({
        x: x + rand(-8, 8) * size,
        y: y + rand(-8, 8) * size,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40 * size,
        drag: 3.2,
        size: rand(26, 58) * size,
        grow: rand(20, 60) * size,
        max: rand(0.45, 0.95),
        sprites: seq,
        additive: true,
      })
    }
    for (let i = 0; i < 18 * size; i++) {
      const a = rand(0, Math.PI * 2)
      const sp = rand(200, 520) * size
      this.particles.spawn({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 120,
        gravity: 650,
        drag: 1.2,
        size: rand(1.2, 2.4),
        color: pick(['#ffd54f', '#ffb300', '#fff3c4']),
        max: rand(0.4, 0.9),
        additive: true,
        ground: GROUND_Y + 30,
      })
    }
    if (!o.noSmoke) {
      for (let i = 0; i < 9 * size; i++) {
        this.particles.spawn({
          x: x + rand(-20, 20) * size,
          y: y + rand(-20, 10) * size,
          vx: rand(-30, 30),
          vy: rand(-70, -25) * size,
          drag: 0.6,
          size: rand(40, 70) * size,
          grow: rand(25, 55),
          max: rand(2, 3.6),
          sprites: ['smokeDark', 'smokeGray'],
          alpha: 0.75,
          fadeIn: true,
        })
      }
    }
    this.ring(x, y, 150 * size)
    this.addTrauma(0.28 * size)
    if (!o.silent) this.sound.explosion(size)
  }

  debris(x: number, y: number, color: string, n: number, power = 1) {
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        kind: 'debris',
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: rand(-220, 220) * power,
        vy: rand(-340, -60) * power,
        gravity: 900,
        drag: 0.3,
        w: rand(3, 9),
        h: rand(3, 8),
        color: chance(0.25) ? shade(color, -0.4) : chance(0.3) ? '#8a8580' : color,
        vr: rand(-10, 10),
        max: rand(1.6, 3.2),
        ground: GROUND_Y + rand(2, 26),
        bounce: 0.3,
      })
    }
  }

  dust(x: number, y: number, width: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        x: x + rand(-30, 30) * width,
        y: y + rand(-10, 6),
        vx: rand(-50, 50),
        vy: rand(-38, -8),
        drag: 0.8,
        size: rand(36, 76),
        grow: rand(20, 40),
        max: rand(1.8, 3.4),
        sprites: ['dust', 'smokeLight'],
        alpha: 0.75,
        fadeIn: true,
      })
    }
  }

  shards(x: number, y: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        kind: 'shard',
        x,
        y,
        vx: rand(-160, 160),
        vy: rand(-200, 20),
        gravity: 900,
        size: rand(2, 4.5),
        color: 'rgba(200,230,255,0.9)',
        vr: rand(-12, 12),
        max: rand(0.8, 1.6),
        ground: GROUND_Y + rand(2, 20),
      })
    }
  }

  flame(x: number, y: number, scale = 1) {
    this.particles.spawn({
      x,
      y,
      vx: rand(-14, 14),
      vy: rand(-95, -45) * scale,
      size: rand(18, 34) * scale,
      grow: -8,
      max: rand(0.5, 1),
      sprites: ['yellow', 'orange', 'red'],
      additive: true,
      alpha: 0.9,
    })
  }

  smoke(x: number, y: number, scale = 1, dark = true) {
    this.particles.spawn({
      x,
      y,
      vx: rand(8, 28),
      vy: rand(-70, -40) * scale,
      size: rand(26, 40) * scale,
      grow: rand(30, 45),
      max: rand(3, 5),
      sprites: dark ? ['smokeDark', 'smokeGray'] : ['smokeGray', 'smokeLight'],
      alpha: 0.65,
      fadeIn: true,
    })
  }

  /* --------------------------------- cập nhật --------------------------------- */

  private update(dt: number) {
    this.time += dt

    for (const name of Object.keys(MOODS)) {
      const target = (this.moodRefs.get(name) ?? 0) > 0 ? 1 : 0
      const w = this.moodWeights.get(name) ?? 0
      this.moodWeights.set(name, w + (target - w) * Math.min(1, dt * 1.4))
    }

    for (const c of this.campus.clouds) {
      c.x += c.speed * dt
      if (c.x > WORLD_W + 120) c.x = -120
    }

    for (const b of this.buildings) this.updateBuilding(b, dt)
    this.updateTrees(dt)

    for (const e of [...this.effects]) {
      e.update(dt)
      if (e.done) this.finishEffect(e)
    }

    this.particles.update(dt)

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]
      t.life += dt
      t.y += t.vy * dt
      if (t.life >= t.max) this.texts.splice(i, 1)
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]
      r.life += dt
      if (r.life >= r.maxLife) this.rings.splice(i, 1)
    }
    for (const c of this.groundCracks) c.progress = Math.min(1, c.progress + dt * 1.5)

    this.trauma = Math.max(0, this.trauma - dt * 0.9)
    this.flashAlpha = Math.max(0, this.flashAlpha - dt * this.flashDecay)
    if (!this.effects.some((e) => e.methodId === 'deadline')) this.paperPile = Math.max(0, this.paperPile - dt * 1.5)

    if (!this.razed && !this.rebuilding && this.destruction() >= 99.5) {
      this.razed = true
      this.cb.onRazed?.()
    }

    this.statusTimer += dt
    if (this.statusTimer >= STATUS_INTERVAL) {
      this.statusTimer = 0
      this.emitStatus(false)
    }
  }

  private updateBuilding(b: Building, dt: number) {
    if (b.build < 1) {
      if (b.buildDelay > 0) {
        b.buildDelay -= dt
      } else {
        b.build = Math.min(1, b.build + dt / 1.1)
        if (chance(0.5)) this.dust(b.x + rand(0, b.w), GROUND_Y - 4, 0.3, 1)
        if (chance(dt * 6)) this.sound.pop()
      }
      return
    }
    if (b.gone) return
    b.shake = Math.max(0, b.shake - dt * 14)
    b.tilt += (b.tiltTarget - b.tilt) * Math.min(1, dt * 3)
    if (b.collapse < b.collapseTarget) {
      b.collapse = Math.min(b.collapseTarget, b.collapse + dt * 0.5)
      const top = this.topY(b)
      if (chance(0.7)) this.debris(b.x + rand(0, b.w), top + 6, b.color, 1, 0.5)
      if (chance(0.35)) this.dust(b.x + rand(0, b.w), GROUND_Y - 6, 0.4, 1)
      if (chance(0.25)) this.dust(b.x + rand(0, b.w), top + 10, 0.3, 1)
    }
    if (b.fire > 0.01) this.updateFire(b, dt)
  }

  private updateFire(b: Building, dt: number) {
    const f = b.fire
    const vh = visibleHeight(b)
    const baseY = GROUND_Y - b.lift
    let n = f * (b.w / 40) * dt * 12
    while (n > 0) {
      if (Math.random() < n) {
        const y = baseY - vh * (0.15 + Math.random() * 0.85)
        this.flame(b.x + rand(6, b.w - 6), y, 0.6 + f * 0.6)
      }
      n -= 1
    }
    if (chance(f * dt * 6)) this.smoke(b.x + rand(10, b.w - 10), baseY - vh - 30 - f * 30, 1 + f * 0.4)
    if (chance(f * dt * 4)) {
      this.particles.spawn({
        kind: 'spark',
        x: b.x + rand(0, b.w),
        y: baseY - vh,
        vx: rand(-30, 40),
        vy: rand(-120, -60),
        gravity: -10,
        size: 1.5,
        color: '#ffb74d',
        max: rand(1, 2),
        additive: true,
      })
    }
    this.damageBuilding(b, 5.2 * f * dt, b.fireSource ?? 'fire', { windowBreak: 0.5 * dt })
    b.burn = Math.min(1, b.burn + 0.09 * f * dt)
    b.fire = Math.max(0, b.fire - dt * (b.hp <= 0 ? 0.2 : 0.11))
    if (chance(f * dt * 2.5)) this.sound.crackle()
    if (f > 0.55) {
      for (const o of this.buildings) {
        if (o === b || o.gone || o.fire >= f * 0.6) continue
        const gap = Math.max(o.x - (b.x + b.w), b.x - (o.x + o.w))
        if (gap < 46) {
          o.fire = Math.min(1, o.fire + 0.07 * dt * f)
          o.fireSource ??= b.fireSource
        }
      }
      for (const t of this.trees) {
        if (!t.gone && t.burned < 0.1 && t.x > b.x - 30 && t.x < b.x + b.w + 30 && chance(dt * 0.3)) t.burned = 0.12
      }
    }
  }

  private updateTrees(dt: number) {
    for (const t of this.trees) {
      if (t.gone || t.burned < 0.1 || t.burned >= 0.9) continue
      t.burned = Math.min(0.9, t.burned + dt * 0.1)
      if (chance(dt * 14)) this.flame(t.x + rand(-t.size * 0.4, t.size * 0.4), GROUND_Y - t.size * rand(1.2, 1.9), 0.7)
      if (chance(dt * 2)) this.smoke(t.x, GROUND_Y - t.size * 2, 0.7)
    }
  }

  private finishEffect(e: Effect) {
    this.effects = this.effects.filter((x) => x !== e)
    e.dispose?.()
    const start = this.effectStart.get(e) ?? 0
    this.effectStart.delete(e)
    const damage = Math.round(((this.dealtBy[e.methodId] ?? 0) - start) * 10) / 10
    let razed = false
    if (this.razed && !this.razedReported) {
      razed = true
      this.razedReported = true
    }
    this.cb.onAttackEnd?.(e.methodId, Math.max(0, Math.min(100, damage)), razed)
    this.emitStatus(true)
  }

  private emitStatus(force: boolean) {
    const destruction = this.destruction()
    const running = this.effects.map((e) => e.methodId)
    const left = this.buildings.filter((b) => !b.gone && b.hp > 0).length
    const rebuilding = this.rebuilding
    const key = `${destruction.toFixed(1)}|${running.join(',')}|${this.razed}|${left}|${rebuilding}`
    if (!force && key === this.lastStatusKey) return
    this.lastStatusKey = key
    this.cb.onStatus?.({
      destruction,
      running,
      razed: this.razed,
      buildingsLeft: left,
      buildingsTotal: this.buildings.length,
      rebuilding,
    })
  }

  /* ------------------------------------ vẽ ------------------------------------ */

  private currentMood(): Mood {
    let { top, bottom, sun, clouds, night } = BASE_MOOD
    let ov: [number, number, number, number] = [0, 0, 0, 0]
    for (const [name, mood] of Object.entries(MOODS)) {
      const w = this.moodWeights.get(name) ?? 0
      if (w < 0.002) continue
      top = mixHex(top, mood.top, w)
      bottom = mixHex(bottom, mood.bottom, w)
      sun = lerp(sun, mood.sun, w)
      clouds = mixHex(clouds, mood.clouds, w)
      night = lerp(night, mood.night, w)
      ov = [
        lerp(ov[0], mood.overlay[0], w),
        lerp(ov[1], mood.overlay[1], w),
        lerp(ov[2], mood.overlay[2], w),
        lerp(ov[3], mood.overlay[3], w),
      ]
    }
    return { top, bottom, sun, clouds, night, overlay: ov }
  }

  private render() {
    const ctx = this.ctx
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#0d0f14'
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX, this.offsetY)

    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, WORLD_W, WORLD_H)
    ctx.clip()

    const shakeAmt = this.trauma * this.trauma * 24
    if (shakeAmt > 0.1) ctx.translate(rand(-1, 1) * shakeAmt, rand(-1, 1) * shakeAmt)

    const m = this.currentMood()
    drawSky(ctx, m.top, m.bottom)
    drawSun(ctx, m.sun)
    drawClouds(ctx, this.campus.clouds, m.clouds, 0.85)
    drawSkyline(ctx, this.campus.skyline, mixHex(m.bottom, '#1e2a38', 0.5), m.night)
    for (const e of this.effects) e.drawBack?.(ctx)
    this.particles.draw(ctx, 0)
    drawGround(ctx)
    this.drawGroundMarks(ctx)

    for (const b of this.buildings) drawBuilding(ctx, b, this.time)
    for (const b of this.buildings) drawRubble(ctx, b)
    for (const t of this.trees) drawTree(ctx, t, this.time)
    this.drawPaperPile(ctx)

    if (m.overlay[3] > 0.005) {
      const [r, g, b, a] = m.overlay
      ctx.fillStyle = `rgba(${r | 0},${g | 0},${b | 0},${a})`
      ctx.fillRect(-60, -60, WORLD_W + 120, WORLD_H + 120)
    }

    for (const e of this.effects) e.drawFront?.(ctx)
    this.particles.draw(ctx, 1)
    for (const e of this.effects) e.drawTop?.(ctx)
    this.drawRings(ctx)
    this.drawTexts(ctx)
    ctx.restore()

    if (this.flashAlpha > 0.003) {
      ctx.globalAlpha = Math.min(1, this.flashAlpha)
      ctx.fillStyle = this.flashColor
      ctx.fillRect(0, 0, WORLD_W, WORLD_H)
      ctx.globalAlpha = 1
    }
  }

  private drawGroundMarks(ctx: CanvasRenderingContext2D) {
    for (const s of this.scorches) {
      const g = ctx.createRadialGradient(s.x, GROUND_Y + 10, 0, s.x, GROUND_Y + 10, s.w / 2)
      g.addColorStop(0, `rgba(20,14,10,${s.a})`)
      g.addColorStop(1, 'rgba(20,14,10,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.ellipse(s.x, GROUND_Y + 12, s.w / 2, 30, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const c of this.craters) {
      ctx.fillStyle = '#4a3a2c'
      ctx.beginPath()
      ctx.ellipse(c.x, GROUND_Y + 8, c.w / 2 + 6, 13, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#211812'
      ctx.beginPath()
      ctx.ellipse(c.x, GROUND_Y + 9, c.w / 2, 9, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    if (this.groundCracks.length) {
      ctx.strokeStyle = '#1b1410'
      ctx.lineWidth = 3
      ctx.beginPath()
      for (const c of this.groundCracks) {
        const segs = Math.floor((c.pts.length / 2 - 1) * c.progress)
        ctx.moveTo(c.pts[0], c.pts[1])
        for (let i = 1; i <= segs; i++) ctx.lineTo(c.pts[i * 2], c.pts[i * 2 + 1])
      }
      ctx.stroke()
    }
  }

  private drawPaperPile(ctx: CanvasRenderingContext2D) {
    if (this.paperPile < 1) return
    const h = this.paperPile
    const surface = (x: number) => GROUND_Y + 10 - h + Math.sin(x * 0.03) * 5 + Math.sin(x * 0.11) * 2
    ctx.fillStyle = '#f2eee4'
    ctx.beginPath()
    ctx.moveTo(-60, WORLD_H)
    for (let x = -60; x <= WORLD_W + 60; x += 20) ctx.lineTo(x, surface(x))
    ctx.lineTo(WORLD_W + 60, WORLD_H)
    ctx.closePath()
    ctx.fill()
    for (const s of this.paperSheets) {
      const y = surface(s.x) + s.off * Math.min(h, 90)
      ctx.save()
      ctx.translate(s.x, y)
      ctx.rotate(s.rot)
      ctx.fillStyle = s.tone
      ctx.fillRect(-11, -7, 22, 14)
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'
      ctx.lineWidth = 1
      ctx.strokeRect(-11, -7, 22, 14)
      ctx.fillStyle = 'rgba(70,70,110,0.35)'
      ctx.fillRect(-8, -3, 16, 1)
      ctx.fillRect(-8, 1, 12, 1)
      ctx.restore()
    }
  }

  private drawRings(ctx: CanvasRenderingContext2D) {
    for (const r of this.rings) {
      const t = r.life / r.maxLife
      ctx.strokeStyle = `${r.color}${(1 - t) * 0.8})`
      ctx.lineWidth = 6 * (1 - t) + 1
      ctx.beginPath()
      ctx.arc(r.x, r.y, r.max * (0.15 + 0.85 * Math.sqrt(t)), 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  private drawTexts(ctx: CanvasRenderingContext2D) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    for (const t of this.texts) {
      const k = t.life / t.max
      const pop = k < 0.15 ? 0.4 + (k / 0.15) * 0.8 : k < 0.25 ? 1.2 - ((k - 0.15) / 0.1) * 0.2 : 1
      ctx.save()
      ctx.translate(t.x, t.y)
      ctx.rotate(t.rot)
      ctx.scale(pop, pop)
      ctx.globalAlpha = k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1
      ctx.font = `${t.size}px ${FONT_FX}`
      ctx.lineWidth = Math.max(3, t.size * 0.16)
      ctx.strokeStyle = '#1a0f08'
      ctx.strokeText(t.text, 0, 0)
      ctx.fillStyle = t.color
      ctx.fillText(t.text, 0, 0)
      ctx.restore()
    }
    ctx.globalAlpha = 1
  }
}
