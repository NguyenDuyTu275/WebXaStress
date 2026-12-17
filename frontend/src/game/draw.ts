import { GROUND_Y, WORLD_H, WORLD_W, type Building, type Cloud, type SkylineBlock, type Tree } from './campus'
import { clamp, easeOutCubic, mixHex, shade } from './rng'

export const FONT_UI = '"Be Vietnam Pro", "Segoe UI", system-ui, sans-serif'
export const FONT_FX = '"Bungee", "Impact", "Arial Black", sans-serif'

export function visibleHeight(b: Building): number {
  return b.h * (1 - b.collapse) * easeOutCubic(clamp(b.build, 0, 1))
}

/* ----------------------------- BẦU TRỜI & NỀN ----------------------------- */

export function drawSky(ctx: CanvasRenderingContext2D, top: string, bottom: string) {
  const g = ctx.createLinearGradient(0, 0, 0, GROUND_Y)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  ctx.fillStyle = g
  ctx.fillRect(-60, -60, WORLD_W + 120, GROUND_Y + 60)
}

export function drawSun(ctx: CanvasRenderingContext2D, alpha: number) {
  if (alpha <= 0.02) return
  const x = 1095
  const y = 100
  const g = ctx.createRadialGradient(x, y, 20, x, y, 130)
  g.addColorStop(0, `rgba(255,250,215,${0.85 * alpha})`)
  g.addColorStop(1, 'rgba(255,240,180,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, 130, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = `rgba(255,248,214,${alpha})`
  ctx.beginPath()
  ctx.arc(x, y, 34, 0, Math.PI * 2)
  ctx.fill()
}

export function drawClouds(ctx: CanvasRenderingContext2D, clouds: Cloud[], color: string, alpha: number) {
  ctx.fillStyle = color
  ctx.globalAlpha = alpha
  for (const c of clouds) {
    const s = c.s
    ctx.beginPath()
    ctx.ellipse(c.x, c.y, 46 * s, 20 * s, 0, 0, Math.PI * 2)
    ctx.ellipse(c.x + 34 * s, c.y + 6 * s, 36 * s, 16 * s, 0, 0, Math.PI * 2)
    ctx.ellipse(c.x - 36 * s, c.y + 7 * s, 32 * s, 14 * s, 0, 0, Math.PI * 2)
    ctx.ellipse(c.x + 6 * s, c.y - 13 * s, 30 * s, 18 * s, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
}

export function drawSkyline(ctx: CanvasRenderingContext2D, blocks: SkylineBlock[], color: string, night: number) {
  ctx.fillStyle = color
  for (const b of blocks) ctx.fillRect(b.x, GROUND_Y - b.h, b.w, b.h)
  if (night > 0.05) {
    ctx.fillStyle = `rgba(255,214,140,${0.55 * night})`
    for (const b of blocks) {
      let s = Math.floor(b.lit * 9973) + 1
      for (let y = GROUND_Y - b.h + 10; y < GROUND_Y - 12; y += 14) {
        for (let x = b.x + 6; x < b.x + b.w - 8; x += 11) {
          s = (s * 16807) % 2147483647
          if (s % 5 === 0) ctx.fillRect(x, y, 4, 6)
        }
      }
    }
  }
}

export function drawGround(ctx: CanvasRenderingContext2D) {
  // Sân lát gạch
  const pave = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 24)
  pave.addColorStop(0, '#aaa499')
  pave.addColorStop(1, '#8d877c')
  ctx.fillStyle = pave
  ctx.fillRect(-60, GROUND_Y, WORLD_W + 120, 24)
  ctx.strokeStyle = 'rgba(0,0,0,0.10)'
  ctx.lineWidth = 1
  ctx.beginPath()
  for (let x = -40; x < WORLD_W + 40; x += 38) {
    ctx.moveTo(x, GROUND_Y)
    ctx.lineTo(x - 12, GROUND_Y + 24)
  }
  ctx.stroke()
  // Bó vỉa
  ctx.fillStyle = '#d4cfc4'
  ctx.fillRect(-60, GROUND_Y + 24, WORLD_W + 120, 5)
  // Bãi cỏ
  const grass = ctx.createLinearGradient(0, GROUND_Y + 29, 0, GROUND_Y + 78)
  grass.addColorStop(0, '#68a84c')
  grass.addColorStop(1, '#4a8a36')
  ctx.fillStyle = grass
  ctx.fillRect(-60, GROUND_Y + 29, WORLD_W + 120, 49)
  ctx.fillStyle = 'rgba(255,255,255,0.05)'
  for (let x = -40; x < WORLD_W + 40; x += 80) ctx.fillRect(x, GROUND_Y + 29, 40, 49)
  // Đường nhựa
  ctx.fillStyle = '#45464c'
  ctx.fillRect(-60, GROUND_Y + 78, WORLD_W + 120, WORLD_H - GROUND_Y - 78 + 60)
  ctx.fillStyle = '#f2f2f2'
  for (let x = -20; x < WORLD_W + 40; x += 70) ctx.fillRect(x, GROUND_Y + 98, 36, 4)
}

/* --------------------------------- TÒA NHÀ -------------------------------- */

export function drawBuilding(ctx: CanvasRenderingContext2D, b: Building, time: number) {
  if (b.gone) return
  const vh = visibleHeight(b)
  if (vh < 2) return
  const hw = b.w / 2
  const sx = b.shake > 0.05 ? Math.sin(time * 57 + b.seed) * b.shake : 0

  ctx.save()
  ctx.translate(b.x + hw + sx, GROUND_Y - b.lift)
  if (b.tilt) ctx.rotate(b.tilt)
  if (b.scale !== 1) ctx.scale(b.scale, b.scale)

  const intactTop = b.collapse < 0.03 && b.build >= 1
  if (intactTop && !b.roofGone && b.kind !== 'gate') drawRoof(ctx, b, time)

  // Đường viền thân nhà, đỉnh lởm chởm khi bị sập
  const jagAmp = Math.min(46, b.h * 0.16) * clamp(b.collapse * 5, 0, 1)
  const n = b.jag.length
  ctx.beginPath()
  ctx.moveTo(-hw, 0)
  for (let i = 0; i < n; i++) ctx.lineTo(-hw + (b.w * i) / (n - 1), -vh + b.jag[i] * jagAmp)
  ctx.lineTo(hw, 0)
  ctx.closePath()

  ctx.save()
  ctx.clip()
  if (b.kind === 'gate') drawGateBody(ctx, b)
  else drawFacade(ctx, b)
  drawDamage(ctx, b)
  ctx.restore()

  if (b.kind !== 'gate') {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'
    ctx.lineWidth = 1.5
    ctx.stroke()
  }
  if (b.fire > 0.02 && b.build >= 1) drawFire(ctx, b, time, vh, jagAmp)
  ctx.restore()
}

/* ------------------------------- LỬA HOẠT HÌNH ------------------------------ */

const FLAME_LAYERS: [string, number][] = [
  ['#e2401b', 1],
  ['#ff9a1f', 0.68],
  ['#ffe46b', 0.38],
]

/** Số giả ngẫu nhiên 0..1 cố định theo (a, b) – để cửa sổ nào cháy không nhảy lung tung mỗi khung hình */
function hash01(a: number, b: number): number {
  let h = (Math.imul(a, 374761393) + Math.imul(b + 1, 668265263)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return (h >>> 0) / 4294967296
}

/** Một lưỡi lửa ba lớp (đỏ – cam – vàng), gốc tại (x, y), ngọn uốn theo sway */
function flameTongue(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, sway: number) {
  for (const [color, k] of FLAME_LAYERS) {
    const ww = w * k
    const hh = h * k
    const tx = x + sway * k
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(x - ww / 2, y)
    ctx.bezierCurveTo(x - ww / 2, y - hh * 0.5, tx - ww * 0.12, y - hh * 0.72, tx, y - hh)
    ctx.bezierCurveTo(tx + ww * 0.12, y - hh * 0.72, x + ww / 2, y - hh * 0.5, x + ww / 2, y)
    ctx.quadraticCurveTo(x, y + ww * 0.35, x - ww / 2, y)
    ctx.fill()
  }
}

/** Lửa phụt ra từ cửa sổ và cháy rừng rực trên mái của tòa nhà đang cháy (toạ độ cục bộ của tòa nhà) */
function drawFire(ctx: CanvasRenderingContext2D, b: Building, time: number, vh: number, jagAmp: number) {
  const f = Math.min(1, b.fire)
  const hw = b.w / 2

  // Ánh lửa hắt lên tường và không khí xung quanh
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  const r0 = Math.max(b.w, vh) * 0.8
  const glow = ctx.createRadialGradient(0, -vh * 0.55, 8, 0, -vh * 0.55, r0)
  glow.addColorStop(0, `rgba(255,110,25,${0.32 * f})`)
  glow.addColorStop(1, 'rgba(255,80,0,0)')
  ctx.fillStyle = glow
  ctx.fillRect(-r0, -vh * 0.55 - r0, r0 * 2, r0 * 2)
  ctx.restore()

  // Phòng bốc cháy: cửa sổ đỏ rực, lửa liếm ra ngoài
  if (b.kind !== 'gate') {
    const floorH = b.h / b.floors
    const marginX = 10
    const colW = (b.w - marginX * 2) / b.cols
    const doorW = b.kind === 'main' ? 56 : b.kind === 'gym' ? 44 : 28
    for (let fl = 0; fl < b.floors; fl++) {
      const wy = -(fl + 1) * floorH + floorH * 0.24
      if (wy < -vh + jagAmp + 6) break
      const wh = floorH * 0.52
      for (let c = 0; c < b.cols; c++) {
        const k = fl * b.cols + c
        const r = hash01(b.seed, k)
        if (r > f * 0.8) continue
        const wx = -hw + marginX + c * colW + colW * 0.18
        const ww = colW * 0.64
        if (fl === 0 && Math.abs(wx + ww / 2) < doorW / 2 + 6) continue
        ctx.fillStyle = '#ff6a1a'
        ctx.fillRect(wx, wy, ww, wh)
        ctx.fillStyle = '#ffd24a'
        ctx.fillRect(wx + ww * 0.18, wy + wh * 0.4, ww * 0.64, wh * 0.6)
        const flick = 0.78 + 0.22 * Math.sin(time * (9 + r * 7) + k * 1.7) + 0.1 * Math.sin(time * 23 + k)
        flameTongue(ctx, wx + ww / 2, wy + wh * 0.4, ww * 1.15, wh * (0.8 + f * 0.9) * flick, Math.sin(time * 5 + k) * ww * 0.3)
      }
    }
  }

  // Lửa cháy dọc mép trên (mái hoặc đỉnh lởm chởm sau khi sập)
  const n = Math.max(3, Math.round(b.w / 20))
  const last = b.jag.length - 1
  for (let i = 0; i < n; i++) {
    const r = hash01(b.seed + 7, i)
    if (r > 0.25 + f * 0.75) continue
    const t = (i + 0.5) / n
    const jx = t * last
    const j0 = Math.floor(jx)
    const j1 = Math.min(last, j0 + 1)
    const jag = b.jag[j0] + (b.jag[j1] - b.jag[j0]) * (jx - j0)
    const y = -vh + jag * jagAmp + 5
    const flick = 0.72 + 0.28 * Math.sin(time * (8 + r * 7) + i * 2.3) + 0.14 * Math.sin(time * 19 + i * 5)
    const h = (14 + 50 * f) * flick * (0.65 + r * 0.7)
    flameTongue(ctx, -hw + t * b.w, y, (b.w / n) * 1.6, h, Math.sin(time * 4 + i * 1.3) * 7)
  }
}

function drawFacade(ctx: CanvasRenderingContext2D, b: Building) {
  const hw = b.w / 2
  const H = b.h
  ctx.fillStyle = b.color
  ctx.fillRect(-hw, -H, b.w, H)
  const side = ctx.createLinearGradient(-hw, 0, hw, 0)
  side.addColorStop(0, 'rgba(255,255,255,0.12)')
  side.addColorStop(0.55, 'rgba(0,0,0,0)')
  side.addColorStop(1, 'rgba(0,0,0,0.18)')
  ctx.fillStyle = side
  ctx.fillRect(-hw, -H, b.w, H)

  const floorH = H / b.floors
  // Viền tầng mang màu của trường
  ctx.fillStyle = b.trim
  ctx.globalAlpha = 0.55
  for (let f = 1; f < b.floors; f++) ctx.fillRect(-hw, -f * floorH - 1.5, b.w, 3)
  ctx.globalAlpha = 1
  ctx.fillStyle = shade(b.color, -0.28)
  ctx.fillRect(-hw, -9, b.w, 9)

  // Cửa sổ
  const marginX = 10
  const colW = (b.w - marginX * 2) / b.cols
  const doorW = b.kind === 'main' ? 56 : b.kind === 'gym' ? 44 : 28
  const sill = shade(b.color, -0.22)
  for (let f = 0; f < b.floors; f++) {
    const wy = -(f + 1) * floorH + floorH * 0.24
    const wh = floorH * 0.52
    for (let c = 0; c < b.cols; c++) {
      const wx = -hw + marginX + c * colW + colW * 0.18
      const ww = colW * 0.64
      if (f === 0 && Math.abs(wx + ww / 2) < doorW / 2 + 6) continue
      const state = b.windows[f * b.cols + c]
      if (state === 0) {
        ctx.fillStyle = '#ffe39a'
        ctx.fillRect(wx, wy, ww, wh)
      } else if (state === 1) {
        ctx.fillStyle = b.glass
        ctx.fillRect(wx, wy, ww, wh)
        ctx.fillStyle = 'rgba(255,255,255,0.22)'
        ctx.fillRect(wx + 2, wy + 2, ww * 0.35, wh - 4)
      } else {
        ctx.fillStyle = '#151311'
        ctx.fillRect(wx, wy, ww, wh)
        ctx.fillStyle = 'rgba(170,200,225,0.55)'
        ctx.beginPath()
        ctx.moveTo(wx, wy)
        ctx.lineTo(wx + ww * 0.45, wy)
        ctx.lineTo(wx, wy + wh * 0.55)
        ctx.closePath()
        ctx.moveTo(wx + ww, wy + wh)
        ctx.lineTo(wx + ww * 0.55, wy + wh)
        ctx.lineTo(wx + ww, wy + wh * 0.4)
        ctx.closePath()
        ctx.fill()
      }
      ctx.fillStyle = sill
      ctx.fillRect(wx - 1, wy + wh, ww + 2, 2.5)
    }
  }

  // Cửa ra vào
  const dh = Math.min(floorH * 0.84, 52)
  ctx.fillStyle = '#5a3d2b'
  ctx.fillRect(-doorW / 2, -dh, doorW, dh)
  ctx.fillStyle = 'rgba(165,205,235,0.6)'
  ctx.fillRect(-doorW / 2 + 4, -dh + 4, doorW / 2 - 6, dh - 8)
  ctx.fillRect(2, -dh + 4, doorW / 2 - 6, dh - 8)
  if (b.kind === 'main') {
    ctx.fillStyle = shade(b.color, -0.35)
    ctx.fillRect(-doorW / 2 - 14, -4, doorW + 28, 4)
    ctx.fillRect(-doorW / 2 - 8, -8, doorW + 16, 4)
  }

  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (b.banner) {
    const bw = b.w - 24
    const by = -H + 12
    if (!b.bannerFont) {
      let fs = 16
      ctx.font = `800 ${fs}px ${FONT_UI}`
      while (ctx.measureText(b.banner).width > bw - 14 && fs > 7) {
        fs -= 0.5
        ctx.font = `800 ${fs}px ${FONT_UI}`
      }
      b.bannerFont = fs
    }
    ctx.fillStyle = shade(b.trim, -0.12)
    ctx.fillRect(-bw / 2, by, bw, 28)
    ctx.strokeStyle = 'rgba(255,215,0,0.85)'
    ctx.lineWidth = 1.5
    ctx.strokeRect(-bw / 2 + 2, by + 2, bw - 4, 24)
    ctx.fillStyle = '#ffe27a'
    ctx.font = `800 ${b.bannerFont}px ${FONT_UI}`
    ctx.fillText(b.banner, 0, by + 14.5)
  } else {
    ctx.font = `700 11px ${FONT_UI}`
    const tw = ctx.measureText(b.label).width + 14
    const ly = -H + 6
    ctx.fillStyle = 'rgba(22,32,58,0.88)'
    ctx.fillRect(-tw / 2, ly, tw, 17)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(b.label, 0, ly + 9)
  }
}

function drawGateBody(ctx: CanvasRenderingContext2D, b: Building) {
  const hw = b.w / 2
  const H = b.h
  // Hàng rào cổng sắt
  ctx.fillStyle = '#3b3b3f'
  for (let x = -hw + 24; x < hw - 24; x += 8) ctx.fillRect(x, -64, 3, 64)
  ctx.fillRect(-hw + 22, -64, b.w - 44, 4)
  ctx.fillRect(-hw + 22, -34, b.w - 44, 3)
  // Hai cột cổng
  ctx.fillStyle = b.color
  ctx.fillRect(-hw, -H + 30, 24, H - 30)
  ctx.fillRect(hw - 24, -H + 30, 24, H - 30)
  ctx.fillStyle = 'rgba(0,0,0,0.15)'
  ctx.fillRect(-hw + 16, -H + 30, 8, H - 30)
  ctx.fillRect(hw - 8, -H + 30, 8, H - 30)
  // Biển tên
  ctx.fillStyle = b.trim
  ctx.fillRect(-hw - 4, -H, b.w + 8, 32)
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  ctx.fillRect(-hw - 4, -H + 28, b.w + 8, 4)
  ctx.fillStyle = '#ffe27a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `800 17px ${FONT_UI}`
  ctx.fillText(b.label, 0, -H + 15)
}

function drawRoof(ctx: CanvasRenderingContext2D, b: Building, time: number) {
  const hw = b.w / 2
  const H = b.h
  switch (b.roof) {
    case 'flat': {
      ctx.fillStyle = shade(b.color, -0.22)
      ctx.fillRect(-hw - 3, -H - 7, b.w + 6, 7)
      // Bồn nước inox đặc trưng mái nhà Việt Nam
      const tx = -hw + 18 + (b.seed % Math.max(1, b.w - 70))
      ctx.fillStyle = '#7d7d7d'
      ctx.fillRect(tx + 4, -H - 15, 3, 9)
      ctx.fillRect(tx + 27, -H - 15, 3, 9)
      const tg = ctx.createLinearGradient(0, -H - 33, 0, -H - 15)
      tg.addColorStop(0, '#f4f6f8')
      tg.addColorStop(0.5, '#b9c0c6')
      tg.addColorStop(1, '#e3e7ea')
      ctx.fillStyle = tg
      ctx.beginPath()
      ctx.roundRect(tx, -H - 33, 34, 18, 8)
      ctx.fill()
      if (b.w > 150) {
        ctx.fillStyle = '#cfd3d6'
        ctx.fillRect(hw - 40, -H - 17, 22, 10)
        ctx.fillStyle = '#9aa0a5'
        ctx.beginPath()
        ctx.arc(hw - 29, -H - 12, 3.5, 0, Math.PI * 2)
        ctx.fill()
      }
      break
    }
    case 'gable': {
      const rh = Math.min(70, b.w * 0.27)
      ctx.fillStyle = b.roofColor
      ctx.beginPath()
      ctx.moveTo(-hw - 10, -H)
      ctx.lineTo(0, -H - rh)
      ctx.lineTo(hw + 10, -H)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = 'rgba(0,0,0,0.18)'
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let k = 1; k < 5; k++) {
        const y = -H - (rh * k) / 5
        const half = (hw + 10) * (1 - k / 5)
        ctx.moveTo(-half, y)
        ctx.lineTo(half, y)
      }
      ctx.stroke()
      ctx.fillStyle = shade(b.roofColor, -0.3)
      ctx.fillRect(-hw - 12, -H - 3, b.w + 24, 5)
      break
    }
    case 'dome': {
      ctx.fillStyle = shade(b.color, -0.18)
      ctx.fillRect(-hw - 3, -H - 7, b.w + 6, 7)
      const r = Math.min(hw * 0.55, 70)
      const dg = ctx.createLinearGradient(-r, 0, r, 0)
      dg.addColorStop(0, '#7fb0ad')
      dg.addColorStop(1, '#3f6f6c')
      ctx.fillStyle = dg
      ctx.beginPath()
      ctx.arc(0, -H - 7, r, Math.PI, 0)
      ctx.fill()
      ctx.fillStyle = '#d9b44a'
      ctx.fillRect(-2, -H - 7 - r - 16, 4, 16)
      ctx.beginPath()
      ctx.arc(0, -H - 7 - r - 18, 4, 0, Math.PI * 2)
      ctx.fill()
      break
    }
    case 'arch': {
      ctx.fillStyle = b.roofColor
      ctx.beginPath()
      ctx.moveTo(-hw - 5, -H)
      ctx.quadraticCurveTo(0, -H - 62, hw + 5, -H)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'
      ctx.lineWidth = 2
      ctx.beginPath()
      for (let k = -3; k <= 3; k++) {
        ctx.moveTo(k * (hw / 4), -H)
        ctx.lineTo(k * (hw / 7), -H - 28 + Math.abs(k) * 4)
      }
      ctx.stroke()
      break
    }
    case 'tower': {
      ctx.fillStyle = shade(b.color, -0.2)
      ctx.fillRect(-hw - 3, -H - 7, b.w + 6, 7)
      const tw = 66
      ctx.fillStyle = shade(b.color, -0.06)
      ctx.fillRect(-tw / 2, -H - 86, tw, 80)
      ctx.strokeStyle = 'rgba(0,0,0,0.3)'
      ctx.lineWidth = 1.5
      ctx.strokeRect(-tw / 2, -H - 86, tw, 80)
      // Đồng hồ chạy theo giờ thật
      const cy = -H - 50
      ctx.fillStyle = '#fbfbf5'
      ctx.beginPath()
      ctx.arc(0, cy, 21, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = b.trim
      ctx.lineWidth = 3
      ctx.stroke()
      const now = new Date()
      const mAng = ((now.getMinutes() + now.getSeconds() / 60) / 60) * Math.PI * 2 - Math.PI / 2
      const hAng = (((now.getHours() % 12) + now.getMinutes() / 60) / 12) * Math.PI * 2 - Math.PI / 2
      ctx.strokeStyle = '#222'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(0, cy)
      ctx.lineTo(Math.cos(hAng) * 10, cy + Math.sin(hAng) * 10)
      ctx.moveTo(0, cy)
      ctx.lineTo(Math.cos(mAng) * 16, cy + Math.sin(mAng) * 16)
      ctx.stroke()
      // Mái chóp và cờ hiệu
      ctx.fillStyle = b.roofColor
      ctx.beginPath()
      ctx.moveTo(-tw / 2 - 7, -H - 86)
      ctx.lineTo(0, -H - 128)
      ctx.lineTo(tw / 2 + 7, -H - 86)
      ctx.closePath()
      ctx.fill()
      ctx.strokeStyle = '#555'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(0, -H - 128)
      ctx.lineTo(0, -H - 168)
      ctx.stroke()
      const wave = Math.sin(time * 4) * 4
      ctx.fillStyle = b.trim
      ctx.beginPath()
      ctx.moveTo(1, -H - 167)
      ctx.quadraticCurveTo(18, -H - 165 + wave, 34, -H - 160)
      ctx.quadraticCurveTo(18, -H - 154 + wave, 1, -H - 150)
      ctx.closePath()
      ctx.fill()
      break
    }
  }
}

function drawDamage(ctx: CanvasRenderingContext2D, b: Building) {
  const hw = b.w / 2
  if (b.wet > 0.01) {
    const wh = b.wet * b.h
    ctx.fillStyle = 'rgba(80,58,30,0.30)'
    ctx.fillRect(-hw, -wh, b.w, wh)
    ctx.fillStyle = 'rgba(70,50,25,0.6)'
    ctx.fillRect(-hw, -wh - 2, b.w, 3)
  }
  if (b.infected > 0.01) {
    ctx.fillStyle = `rgba(80,170,40,${b.infected * 0.38})`
    ctx.fillRect(-hw, -b.h, b.w, b.h)
    ctx.fillStyle = `rgba(110,200,60,${0.4 + b.infected * 0.4})`
    for (let i = 0; i < 9; i++) {
      const x = -hw + ((b.seed * (i + 3) * 7919) % Math.max(1, b.w - 4))
      const y = -b.h + 14 + ((i * 53 + b.seed) % Math.max(1, b.h * 0.7))
      ctx.fillRect(x, y, 3, (14 + ((b.seed + i * 31) % 40)) * b.infected)
    }
  }
  if (b.burn > 0.01) {
    ctx.fillStyle = `rgba(22,14,10,${b.burn * 0.8})`
    ctx.fillRect(-hw, -b.h, b.w, b.h)
  }
  if (b.holes.length) {
    const edge = shade(b.color, -0.45)
    for (const hole of b.holes) {
      const cx = -hw + hole.x
      const cy = -hole.y
      const n = hole.pts.length
      ctx.beginPath()
      for (let k = 0; k < n; k++) {
        const ang = (k / n) * Math.PI * 2
        const rr = hole.r * hole.pts[k]
        const px = cx + Math.cos(ang) * rr
        const py = cy + Math.sin(ang) * rr
        if (k === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.fillStyle = '#1c1612'
      ctx.fill()
      if (b.fire > 0.15) {
        ctx.fillStyle = `rgba(255,120,30,${0.4 * b.fire})`
        ctx.fill()
      }
      ctx.strokeStyle = edge
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.strokeStyle = 'rgba(140,128,115,0.85)'
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx - hole.r * 0.6, cy - hole.r * 0.25)
      ctx.lineTo(cx + hole.r * 0.5, cy + hole.r * 0.3)
      ctx.moveTo(cx - hole.r * 0.2, cy + hole.r * 0.5)
      ctx.lineTo(cx + hole.r * 0.1, cy - hole.r * 0.55)
      ctx.stroke()
    }
  }
  if (b.cracks.length) {
    ctx.strokeStyle = 'rgba(30,22,16,0.75)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    for (const c of b.cracks) {
      ctx.moveTo(-hw + c.pts[0], -c.pts[1])
      for (let i = 2; i < c.pts.length; i += 2) ctx.lineTo(-hw + c.pts[i], -c.pts[i + 1])
    }
    ctx.stroke()
  }
}

export function drawRubble(ctx: CanvasRenderingContext2D, b: Building) {
  if (b.gone || b.collapse < 0.02) return
  const k = clamp(b.collapse / 0.93, 0, 1)
  const cx = b.x + b.w / 2
  const rw = b.w * 0.6 + 10
  const rh = Math.min(66, b.w * 0.26 + b.h * 0.07) * k
  const base = mixHex(shade(b.color, -0.35), '#1a1410', b.burn * 0.6)
  ctx.fillStyle = base
  ctx.beginPath()
  ctx.moveTo(cx - rw, GROUND_Y + 2)
  ctx.quadraticCurveTo(cx - rw * 0.45, GROUND_Y - rh * 1.15, cx, GROUND_Y - rh)
  ctx.quadraticCurveTo(cx + rw * 0.5, GROUND_Y - rh * 1.1, cx + rw, GROUND_Y + 2)
  ctx.closePath()
  ctx.fill()
  const colors = [shade(b.color, -0.12), shade(b.color, -0.5), b.glass, '#8b8680']
  let s = b.seed
  for (let i = 0; i < 16; i++) {
    s = (s * 16807) % 2147483647
    const u = s / 2147483647
    s = (s * 16807) % 2147483647
    const v = s / 2147483647
    const px = cx + (u - 0.5) * rw * 1.6
    const surf = rh * Math.max(0, 1 - Math.abs(px - cx) / rw)
    const py = GROUND_Y - surf * (0.3 + v * 0.75)
    const size = 5 + v * 11 * k
    ctx.fillStyle = mixHex(colors[i % colors.length], '#1a1410', b.burn * 0.5)
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(u * 3)
    ctx.fillRect(-size / 2, -size / 3, size, size * 0.66)
    ctx.restore()
  }
}

/* --------------------------------- CÂY XANH -------------------------------- */

export function drawTree(ctx: CanvasRenderingContext2D, t: Tree, time: number) {
  if (t.gone) return
  const s = t.size
  ctx.save()
  ctx.translate(t.x, GROUND_Y + 4)
  ctx.rotate(t.tilt + Math.sin(time * 1.3 + t.seed) * 0.015)
  ctx.fillStyle = t.burned > 0.5 ? '#2a1d14' : '#6b4a2f'
  ctx.fillRect(-s * 0.09, -s * 1.3, s * 0.18, s * 1.3)
  if (t.burned < 0.8) {
    const k = 1 - t.burned * 0.45
    ctx.fillStyle = mixHex('#4a9e46', '#262019', t.burned)
    ctx.beginPath()
    if (t.tall) {
      ctx.ellipse(0, -s * 1.75, s * 0.48 * k, s * 0.95 * k, 0, 0, Math.PI * 2)
    } else {
      ctx.arc(-s * 0.36, -s * 1.3, s * 0.5 * k, 0, Math.PI * 2)
      ctx.arc(s * 0.36, -s * 1.35, s * 0.5 * k, 0, Math.PI * 2)
      ctx.arc(0, -s * 1.72, s * 0.6 * k, 0, Math.PI * 2)
    }
    ctx.fill()
    ctx.fillStyle = `rgba(255,255,255,${0.12 * (1 - t.burned)})`
    ctx.beginPath()
    ctx.arc(-s * 0.15, -s * (t.tall ? 2.05 : 1.85), s * 0.22, 0, Math.PI * 2)
    ctx.fill()
  } else {
    ctx.strokeStyle = '#2a1d14'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -s * 1.2)
    ctx.lineTo(-s * 0.4, -s * 1.7)
    ctx.moveTo(0, -s * 1.3)
    ctx.lineTo(s * 0.35, -s * 1.8)
    ctx.moveTo(0, -s * 1.25)
    ctx.lineTo(0, -s * 1.9)
    ctx.stroke()
  }
  ctx.restore()
}
