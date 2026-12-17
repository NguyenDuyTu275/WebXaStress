import type { University } from '../types'
import { createRng, hashString, mixHex, shade } from './rng'

export const WORLD_W = 1280
export const WORLD_H = 720
export const GROUND_Y = 600

export type RoofKind = 'flat' | 'gable' | 'dome' | 'tower' | 'arch'
export type BuildingKind = 'main' | 'hall' | 'library' | 'dorm' | 'office' | 'canteen' | 'gym' | 'lab' | 'gate'

/** Lỗ thủng: x tính từ mép trái tòa nhà, y là độ cao so với mặt đất */
export interface Hole {
  x: number
  y: number
  r: number
  pts: number[]
}

/** Vết nứt: dãy điểm [x1,y1,x2,y2,...] cùng hệ tọa độ với Hole */
export interface Crack {
  pts: number[]
}

export interface Building {
  id: number
  kind: BuildingKind
  label: string
  x: number
  w: number
  h: number
  floors: number
  cols: number
  color: string
  trim: string
  glass: string
  roof: RoofKind
  roofColor: string
  seed: number
  hp: number
  maxHp: number
  /** Trọng số khi tính % phá hủy (theo diện tích) */
  weight: number
  holes: Hole[]
  cracks: Crack[]
  /** 0 = đèn sáng, 1 = kính tối, 2 = vỡ */
  windows: Uint8Array
  burn: number
  fire: number
  fireSource: string | null
  collapse: number
  collapseTarget: number
  tilt: number
  tiltTarget: number
  lift: number
  scale: number
  gone: boolean
  wet: number
  infected: number
  shake: number
  roofGone: boolean
  jag: number[]
  /** Tiến độ xây dựng 0..1 (dùng cho hiệu ứng xây lại) */
  build: number
  buildDelay: number
  destroyed: boolean
  banner: string | null
  bannerFont: number
}

export interface Tree {
  x: number
  size: number
  burned: number
  gone: boolean
  tilt: number
  seed: number
  tall: boolean
}

export interface Cloud {
  x: number
  y: number
  s: number
  speed: number
}

export interface SkylineBlock {
  x: number
  w: number
  h: number
  lit: number
}

export interface Campus {
  buildings: Building[]
  trees: Tree[]
  clouds: Cloud[]
  skyline: SkylineBlock[]
}

interface Blueprint {
  kind: BuildingKind
  label: string
  w: [number, number]
  h: [number, number]
  roofs: RoofKind[]
}

const BLUEPRINTS: Blueprint[] = [
  { kind: 'hall', label: 'Giảng đường A', w: [170, 220], h: [190, 260], roofs: ['flat', 'gable'] },
  { kind: 'hall', label: 'Giảng đường B', w: [160, 210], h: [170, 240], roofs: ['flat'] },
  { kind: 'library', label: 'Thư viện', w: [170, 210], h: [190, 240], roofs: ['dome', 'gable'] },
  { kind: 'dorm', label: 'Ký túc xá', w: [120, 150], h: [270, 340], roofs: ['flat'] },
  { kind: 'office', label: 'Phòng Đào tạo', w: [130, 165], h: [210, 280], roofs: ['flat', 'gable'] },
  { kind: 'canteen', label: 'Căng tin', w: [130, 160], h: [110, 140], roofs: ['flat', 'arch'] },
  { kind: 'gym', label: 'Nhà thi đấu', w: [190, 230], h: [140, 170], roofs: ['arch'] },
  { kind: 'lab', label: 'Phòng thí nghiệm', w: [140, 170], h: [200, 260], roofs: ['flat'] },
  { kind: 'office', label: 'Phòng Khảo thí', w: [130, 160], h: [200, 250], roofs: ['flat', 'gable'] },
  { kind: 'hall', label: 'Hội trường', w: [180, 220], h: [160, 210], roofs: ['gable', 'arch'] },
]

const WALL_COLORS = ['#f1e3c6', '#f3d27a', '#dcdcd6', '#e9c9c0', '#cfe0ec', '#f2f1ea', '#e8d5b0', '#d8c3a5']
const ROOF_COLORS = ['#b0452f', '#9c3b2a', '#7a4b3a', '#4f6d7a', '#5c7457']

export function durabilityMultiplier(u: University): number {
  return 0.7 + u.durability * 0.06
}

function makeBuilding(
  rng: ReturnType<typeof createRng>,
  id: number,
  kind: BuildingKind,
  label: string,
  x: number,
  w: number,
  h: number,
  roof: RoofKind,
  color: string,
  trim: string,
  hpMult: number,
): Building {
  const floorH = kind === 'gym' || kind === 'canteen' ? 46 : kind === 'dorm' ? 30 : 36
  const floors = Math.max(1, Math.round(h / floorH))
  const cols = Math.max(2, Math.floor((w - 20) / (kind === 'dorm' ? 24 : 30)))
  const windows = new Uint8Array(floors * cols)
  for (let i = 0; i < windows.length; i++) windows[i] = rng.chance(0.22) ? 0 : 1
  const maxHp = 100 * hpMult * (kind === 'gate' ? 0.6 : 1)
  return {
    id,
    kind,
    label,
    x,
    w,
    h,
    floors,
    cols,
    color,
    trim,
    glass: rng.pick(['#5d7fa3', '#6c8fb0', '#4f6f8f']),
    roof,
    roofColor: rng.pick(ROOF_COLORS),
    seed: rng.int(1, 1e6),
    hp: maxHp,
    maxHp,
    weight: w * h,
    holes: [],
    cracks: [],
    windows,
    burn: 0,
    fire: 0,
    fireSource: null,
    collapse: 0,
    collapseTarget: 0,
    tilt: 0,
    tiltTarget: 0,
    lift: 0,
    scale: 1,
    gone: false,
    wet: 0,
    infected: 0,
    shake: 0,
    roofGone: false,
    jag: Array.from({ length: 9 }, () => rng.next()),
    build: 1,
    buildDelay: 0,
    destroyed: false,
    banner: null,
    bannerFont: 0,
  }
}

export function generateCampus(u: University): Campus {
  const rng = createRng(hashString(u.id))
  const hpMult = durabilityMultiplier(u)
  const buildings: Building[] = []
  let id = 0

  // Cổng trường bên trái
  buildings.push(
    makeBuilding(rng, id++, 'gate', u.shortName, 22, 132, 118, 'flat', '#e8e2d4', shade(u.color, -0.1), hpMult),
  )

  // Tòa nhà chính ở giữa, mang tên trường
  const mainW = rng.int(250, 290)
  const mainH = rng.int(320, 370)
  const mainX = Math.round(WORLD_W / 2 - mainW / 2 + rng.range(-30, 50))
  const main = makeBuilding(
    rng,
    id++,
    'main',
    'Nhà Hiệu bộ',
    mainX,
    mainW,
    mainH,
    rng.pick<RoofKind>(['tower', 'tower', 'dome']),
    mixHex(u.color, '#f6f1e7', 0.8),
    shade(u.color, -0.05),
    hpMult,
  )
  main.banner = u.name.toUpperCase()
  buildings.push(main)

  const pool = [...BLUEPRINTS]
  const take = (maxW: number): Blueprint | null => {
    const fits = pool.filter((b) => b.w[0] <= maxW)
    if (!fits.length) return null
    const bp = rng.pick(fits)
    pool.splice(pool.indexOf(bp), 1)
    return bp
  }

  const fill = (start: number, end: number) => {
    let cursor = start
    while (end - cursor >= 115) {
      const bp = take(end - cursor)
      if (!bp) break
      const w = Math.min(rng.int(bp.w[0], bp.w[1]), end - cursor)
      const h = rng.int(bp.h[0], bp.h[1])
      const color = rng.pick(WALL_COLORS)
      buildings.push(
        makeBuilding(rng, id++, bp.kind, bp.label, cursor, w, h, rng.pick(bp.roofs), color, shade(u.color, -0.05), hpMult),
      )
      cursor += w + rng.int(18, 40)
    }
  }
  fill(176, mainX - rng.int(18, 34))
  fill(mainX + mainW + rng.int(18, 34), WORLD_W - 14)

  // Sắp xếp: tòa cao vẽ trước, cổng vẽ cuối cùng (đứng phía trước)
  buildings.sort((a, b) => {
    if (a.kind === 'gate') return 1
    if (b.kind === 'gate') return -1
    return b.h - a.h
  })

  // Cây xanh
  const trees: Tree[] = []
  const treeCount = rng.int(9, 13)
  for (let i = 0; i < treeCount; i++) {
    const x = rng.range(170, WORLD_W - 20)
    trees.push({ x, size: rng.range(24, 42), burned: 0, gone: false, tilt: 0, seed: rng.int(1, 1e6), tall: rng.chance(0.35) })
  }
  trees.push({ x: 14, size: 30, burned: 0, gone: false, tilt: 0, seed: 7, tall: true })
  trees.sort((a, b) => a.x - b.x)

  const clouds: Cloud[] = Array.from({ length: 6 }, () => ({
    x: rng.range(0, WORLD_W),
    y: rng.range(40, 200),
    s: rng.range(0.6, 1.3),
    speed: rng.range(6, 16),
  }))

  const skyline: SkylineBlock[] = []
  let sx = -10
  while (sx < WORLD_W + 10) {
    const w = rng.int(40, 110)
    skyline.push({ x: sx, w, h: rng.int(70, 230), lit: rng.next() })
    sx += w + rng.int(-6, 10)
  }

  return { buildings, trees, clouds, skyline }
}
