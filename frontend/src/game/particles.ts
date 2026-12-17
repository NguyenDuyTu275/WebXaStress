import { sprite, type SpriteName } from './sprites'

export type ParticleKind = 'sprite' | 'debris' | 'spark' | 'paper' | 'drop' | 'shard' | 'leaf' | 'ash'

export interface Particle {
  kind: ParticleKind
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
  grow: number
  rot: number
  vr: number
  gravity: number
  /** Hệ số cản không khí (1/giây) */
  drag: number
  alpha: number
  color: string
  /** Chuỗi sprite đổi dần theo tuổi thọ (vd. vàng -> cam -> đỏ -> khói) */
  sprites: SpriteName[] | null
  additive: boolean
  /** 0 = sau các tòa nhà, 1 = trước các tòa nhà */
  layer: 0 | 1
  /** y của mặt đất để hạt dừng lại (0 = không va chạm) */
  ground: number
  bounce: number
  w: number
  h: number
  sway: number
  /** Hạt khói xuất hiện dần thay vì hiện ngay */
  fadeIn: boolean
}

const MAX_PARTICLES = 3200

export class ParticleSystem {
  list: Particle[] = []

  spawn(p: Partial<Particle> & { x: number; y: number }): Particle {
    const particle: Particle = {
      kind: 'sprite',
      vx: 0,
      vy: 0,
      life: 0,
      max: 1,
      size: 10,
      grow: 0,
      rot: Math.random() * Math.PI * 2,
      vr: 0,
      gravity: 0,
      drag: 0,
      alpha: 1,
      color: '#ffffff',
      sprites: null,
      additive: false,
      layer: 1,
      ground: 0,
      bounce: 0,
      w: 4,
      h: 4,
      sway: 0,
      fadeIn: false,
      ...p,
    }
    if (this.list.length >= MAX_PARTICLES) {
      this.list[Math.floor(Math.random() * this.list.length)] = particle
    } else {
      this.list.push(particle)
    }
    return particle
  }

  clear() {
    this.list.length = 0
  }

  update(dt: number) {
    const list = this.list
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      p.life += dt
      if (p.life >= p.max) {
        list[i] = list[list.length - 1]
        list.pop()
        continue
      }
      p.vy += p.gravity * dt
      if (p.drag) {
        const d = Math.exp(-p.drag * dt)
        p.vx *= d
        p.vy *= d
      }
      p.x += p.vx * dt + (p.sway ? Math.sin(p.life * 3 + p.rot) * p.sway * dt : 0)
      p.y += p.vy * dt
      p.rot += p.vr * dt
      p.size = Math.max(0.1, p.size + p.grow * dt)
      if (p.ground && p.y > p.ground) {
        p.y = p.ground
        if (p.bounce > 0 && p.vy > 60) {
          p.vy = -p.vy * p.bounce
          p.vx *= 0.6
          p.vr *= 0.5
        } else {
          p.vy = 0
          p.vx *= 0.85
          p.vr = 0
        }
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D, layer: 0 | 1) {
    // Vẽ hạt thường trước, hạt phát sáng (cộng màu) sau
    this.drawPass(ctx, layer, false)
    ctx.globalCompositeOperation = 'lighter'
    this.drawPass(ctx, layer, true)
    ctx.globalCompositeOperation = 'source-over'
    ctx.globalAlpha = 1
  }

  private drawPass(ctx: CanvasRenderingContext2D, layer: 0 | 1, additive: boolean) {
    for (const p of this.list) {
      if (p.layer !== layer || p.additive !== additive) continue
      const t = p.life / p.max
      let a = p.alpha * (1 - t)
      if (p.fadeIn) a *= Math.min(1, t * 6)
      if (a <= 0.01) continue
      ctx.globalAlpha = a
      switch (p.kind) {
        case 'sprite': {
          const seq = p.sprites ?? ['white']
          const img = sprite(seq[Math.min(seq.length - 1, Math.floor(t * seq.length))])
          const s = p.size
          ctx.drawImage(img, p.x - s / 2, p.y - s / 2, s, s)
          break
        }
        case 'debris': {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
          ctx.restore()
          break
        }
        case 'spark': {
          ctx.strokeStyle = p.color
          ctx.lineWidth = p.size
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035)
          ctx.stroke()
          break
        }
        case 'paper': {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.scale(1, Math.cos(p.life * 4 + p.rot) * 0.6 + 0.4)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h)
          ctx.fillStyle = 'rgba(60,60,80,0.45)'
          for (let k = 0; k < 3; k++) ctx.fillRect(-p.w / 2 + 2, -p.h / 2 + 3 + k * 3.2, p.w - 4, 1)
          ctx.restore()
          break
        }
        case 'drop': {
          ctx.strokeStyle = p.color
          ctx.lineWidth = p.size
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02)
          ctx.stroke()
          break
        }
        case 'shard': {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.moveTo(0, -p.size)
          ctx.lineTo(p.size * 0.7, p.size * 0.6)
          ctx.lineTo(-p.size * 0.6, p.size * 0.4)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
          break
        }
        case 'leaf': {
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
          break
        }
        case 'ash': {
          ctx.fillStyle = p.color
          ctx.fillRect(p.x, p.y, p.size, p.size)
          break
        }
      }
    }
  }
}
