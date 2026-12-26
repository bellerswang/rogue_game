export type Element = 'fire' | 'grass' | 'water' | 'electric'

export type SkillType = 'basic' | 'tactical'
export type SkillTarget = 'enemy' | 'self'

export type StatusId = 'burn' | 'poison' | 'thorns' | 'slow' | 'charge'

export type GeneCategory = 'positive' | 'double_edged' | 'freak_counter'

export type GeneTrigger =
  | 'onBasicAttack'
  | 'onSwitchIn'
  | 'onBattleStart'
  | 'passive'
  | 'onTurnEnd'
  | 'onAttack'
  | 'onSkillUse'
  | 'onHit'
  | 'onCalculateAtk'
  | 'inBackline'

export type IntentKind =
  | 'attack'
  | 'buff'
  | 'debuffAll'
  | 'buffAndDebuff'
  | 'attackAndDebuff'

export type EnemyTier = 'normal' | 'elite' | 'boss'
export type PetTier = 'normal' | 'rare' | 'perfect'

export interface BaseStats {
  hp: number
  atk: number
  spd: number
}

export interface Species {
  id: string
  name: string
  element: Element
  emoji: string
  baseStats: BaseStats
  innateGeneId: string
  skillIds: string[]
  desc: string
}

export type SkillEffect =
  | { kind: 'damage'; atkMultiplier: number; flat: number }
  | { kind: 'selfDamage'; flat: number }
  | { kind: 'applyStatus'; status: StatusId; stacks: number; duration: number }
  | { kind: 'gainShield'; flat: number }
  | { kind: 'delayedDamage'; delayTurns: number; flat: number; element: Element }
  | { kind: 'cleanseDebuffs'; healPerDebuff: number; baseHeal: number }
  | { kind: 'switchNextAlly'; grantShield: number }
  | { kind: 'shatterShield'; bonusDamageIfShielded: number }

export interface Skill {
  id: string
  name: string
  element: Element
  type: SkillType
  cooldown: number
  target: SkillTarget
  effects: SkillEffect[]
  desc: string
}

export interface GeneEffect {
  applyStatusToTarget?: StatusId
  stacks?: number
  duration?: number
  gainShield?: number
  spdMod?: number
  healSelf?: number
  atkMod?: number
  selfDamageOnTurnEnd?: number
  flatDamageBonus?: number
  selfDamage?: number
  maxHpMod?: number
  tacticalCooldownMod?: number
  minCooldown?: number
  extraDamageTaken?: number
  reflectTrueDamage?: number
  preventHealing?: boolean
  atkBonusPerDebuffStack?: number
  flatDamageBonusIfActedSecond?: number
  frontlineAtkMod?: number
  grantFrontlineShieldOnTurnEnd?: number
  flatDamageModIfNoShield?: number
  damageMultiplierIfShielded?: number
  stealShield?: number
}

export interface Gene {
  id: string
  name: string
  category: GeneCategory
  trigger: GeneTrigger
  effect: GeneEffect
  desc: string
}

export interface IntentStep {
  name: string
  kind: IntentKind
  hits?: number
  damage?: number
  gainShield?: number
  status?: StatusId
  stacks?: number
  duration?: number
  desc: string
}

export interface EnemyConfig {
  stage: number
  tier: EnemyTier
  id: string
  name: string
  element: Element
  emoji: string
  stats: BaseStats
  mechanicNote: string
  intentPattern: IntentStep[]
}

export interface StatusInstance {
  status: StatusId
  stacks: number
  duration: number
}

export interface Pet {
  uid: string
  speciesId: string
  name: string
  element: Element
  emoji: string
  desc: string
  maxHp: number
  hp: number
  atk: number
  spd: number
  geneIds: string[]
  skillIds: string[]
  shield: number
  statuses: StatusInstance[]
  cooldowns: Record<string, number>
  fainted: boolean
  tier: PetTier
}

export interface EnemyCombatant {
  id: string
  name: string
  element: Element
  emoji: string
  maxHp: number
  hp: number
  atk: number
  spd: number
  shield: number
  statuses: StatusInstance[]
  geneIds: string[]
  fainted: boolean
  tier: EnemyTier
  mechanicNote: string
  intentPattern: IntentStep[]
}

export interface DelayedDamage {
  remainingTurns: number
  flat: number
  element: Element
  source: 'player' | 'enemy'
}

export type TypeRelation = 'super' | 'resist' | 'neutral'

export type BattleSide = 'player' | 'enemy'

export type BattleEvent =
  | {
      type: 'damage'
      target: BattleSide
      amount: number
      hpDamage: number
      shieldDamage: number
      multiplier: number
      relation: TypeRelation
      label?: string
    }
  | { type: 'heal'; target: BattleSide; amount: number }
  | { type: 'shield'; target: BattleSide; amount: number; petIndex?: number }
  | { type: 'status'; target: BattleSide; status: StatusId; stacks: number; petIndex?: number }
  | { type: 'switch'; fromIndex: number; toIndex: number }
  | { type: 'faint'; target: BattleSide; petIndex?: number }
  | { type: 'message'; text: string }
  | { type: 'cleanse'; target: BattleSide; count: number }

export interface BattleState {
  squad: Pet[]
  activeIndex: number
  enemy: EnemyCombatant
  intentIndex: number
  turn: number
  delayed: DelayedDamage[]
  events: BattleEvent[]
  lastFeedback: string
  result: 'ongoing' | 'victory' | 'defeat'
  actedFirst: BattleSide | null
}

export type RunPhase =
  | 'title'
  | 'starter'
  | 'battle'
  | 'reward'
  | 'victory'
  | 'defeat'

export type RewardKind = 'catch' | 'extract' | 'hybrid'

export interface CatchOffer {
  pet: Pet
  revealed: boolean
}

export interface RewardState {
  kind: RewardKind | null
  flipped: boolean
  catchOffer: CatchOffer | null
  extractGeneId: string | null
  hybridGeneId: string | null
  hybridFromUid: string | null
  hybridToUid: string | null
  pendingReplace: boolean
}

export interface RunState {
  phase: RunPhase
  stage: number
  squad: Pet[]
  selectedStarterIds: string[]
  activeIndex: number
  battle: BattleState | null
  reward: RewardState | null
  battlesWon: number
}
