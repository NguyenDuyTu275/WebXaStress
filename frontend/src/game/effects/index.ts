import type { Effect, GameEngine } from '../engine'
import { DeadlineEffect } from './deadline'
import { EarthquakeEffect } from './earthquake'
import { FireEffect } from './fire'
import { FloodEffect } from './flood'
import { LightningEffect } from './lightning'
import { MeteorEffect } from './meteor'
import { MonsterEffect } from './monster'
import { NukeEffect } from './nuke'
import { TntEffect } from './tnt'
import { TornadoEffect } from './tornado'
import { UfoEffect } from './ufo'
import { ZombieEffect } from './zombie'

const FACTORIES: Record<string, (e: GameEngine) => Effect> = {
  tnt: (e) => new TntEffect(e),
  fire: (e) => new FireEffect(e),
  meteor: (e) => new MeteorEffect(e),
  nuke: (e) => new NukeEffect(e),
  zombie: (e) => new ZombieEffect(e),
  tornado: (e) => new TornadoEffect(e),
  flood: (e) => new FloodEffect(e),
  ufo: (e) => new UfoEffect(e),
  monster: (e) => new MonsterEffect(e),
  lightning: (e) => new LightningEffect(e),
  earthquake: (e) => new EarthquakeEffect(e),
  deadline: (e) => new DeadlineEffect(e),
}

export function createEffect(methodId: string, engine: GameEngine): Effect | null {
  const factory = FACTORIES[methodId]
  return factory ? factory(engine) : null
}

export const SUPPORTED_EFFECTS = Object.keys(FACTORIES)
