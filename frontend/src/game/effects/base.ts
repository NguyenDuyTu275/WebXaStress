import type { Effect, GameEngine } from '../engine'

export abstract class BaseEffect implements Effect {
  abstract readonly methodId: string
  done = false
  /** Thời gian (giây) kể từ khi hiệu ứng bắt đầu */
  protected t = 0
  protected readonly e: GameEngine
  private releases: (() => void)[] = []

  constructor(engine: GameEngine) {
    this.e = engine
  }

  /** Đổi màu bầu trời theo thảm họa, tự trả lại khi hiệu ứng kết thúc */
  protected mood(name: string) {
    this.releases.push(this.e.pushMood(name))
  }

  protected releaseMoods() {
    for (const release of this.releases) release()
    this.releases = []
  }

  update(dt: number) {
    this.t += dt
    this.tick(dt)
  }

  protected abstract tick(dt: number): void

  dispose() {
    this.releaseMoods()
  }
}
