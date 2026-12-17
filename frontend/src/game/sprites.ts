/**
 * Sprite gradient tròn được vẽ sẵn một lần, dùng lại cho hàng nghìn hạt
 * (lửa, khói, bụi, ánh sáng) để vẽ nhanh hơn nhiều so với tạo gradient mỗi khung hình.
 */
export type SpriteName =
  | 'white'
  | 'yellow'
  | 'orange'
  | 'red'
  | 'smokeDark'
  | 'smokeGray'
  | 'smokeLight'
  | 'dust'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'purple'

const SPRITE_COLORS: Record<SpriteName, [string, string]> = {
  white: ['rgba(255,255,255,1)', 'rgba(255,255,255,0)'],
  yellow: ['rgba(255,244,190,1)', 'rgba(255,200,60,0)'],
  orange: ['rgba(255,170,60,1)', 'rgba(255,90,20,0)'],
  red: ['rgba(230,70,30,0.9)', 'rgba(120,20,10,0)'],
  smokeDark: ['rgba(40,36,34,0.85)', 'rgba(40,36,34,0)'],
  smokeGray: ['rgba(110,106,104,0.75)', 'rgba(110,106,104,0)'],
  smokeLight: ['rgba(200,198,195,0.7)', 'rgba(200,198,195,0)'],
  dust: ['rgba(196,170,128,0.75)', 'rgba(196,170,128,0)'],
  green: ['rgba(150,255,120,1)', 'rgba(60,200,60,0)'],
  cyan: ['rgba(170,255,240,1)', 'rgba(60,220,200,0)'],
  blue: ['rgba(190,220,255,1)', 'rgba(80,140,255,0)'],
  purple: ['rgba(230,170,255,1)', 'rgba(150,60,255,0)'],
}

const SIZE = 64
const cache = new Map<SpriteName, HTMLCanvasElement>()

export function sprite(name: SpriteName): HTMLCanvasElement {
  let c = cache.get(name)
  if (c) return c
  c = document.createElement('canvas')
  c.width = SIZE
  c.height = SIZE
  const g = c.getContext('2d')!
  const [inner, outer] = SPRITE_COLORS[name]
  const grad = g.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE / 2)
  grad.addColorStop(0, inner)
  grad.addColorStop(0.45, inner.replace(/[\d.]+\)$/, (m) => `${parseFloat(m) * 0.55})`))
  grad.addColorStop(1, outer)
  g.fillStyle = grad
  g.fillRect(0, 0, SIZE, SIZE)
  cache.set(name, c)
  return c
}
