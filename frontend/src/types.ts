export interface MethodModifier {
  methodId: string
  quip: string
}

export interface University {
  id: string
  name: string
  shortName: string
  district: string
  category: string
  color: string
  durability: number
  motto: string
  resist?: MethodModifier
  weak?: MethodModifier
}

export interface DestructionMethod {
  id: string
  name: string
  icon: string
  description: string
  power: number
  duration: number
  news: string[]
}

export interface TopUniversity {
  universityId: string
  name: string
  shortName: string
  color: string
  attacks: number
  razed: number
  damage: number
  lastAt: string | null
}

export interface TopMethod {
  methodId: string
  name: string
  icon: string
  uses: number
}

export interface RecentEvent {
  universityId: string
  methodId: string
  damage: number
  razed: boolean
  at: string
  shortName: string
  universityName: string
  methodName: string
  methodIcon: string
}

export interface StatsSummary {
  totalAttacks: number
  totalRazed: number
  topUniversities: TopUniversity[]
  topMethods: TopMethod[]
  recent: RecentEvent[]
  perUniversity: Record<string, { attacks: number; razed: number }>
}

export interface RecordResult {
  universityId: string
  attacks: number
  razed: number
  totalAttacks: number
}
