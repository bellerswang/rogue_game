export const EFFECT_TYPES = ['aoe', 'cone', 'dash', 'shield', 'stat_mod', 'thorns'] as const
export const MOVE_TYPES = ['slam', 'charge', 'projectile', 'zone', 'cone'] as const
export const BEHAVIOR_TYPES = ['chase', 'hop', 'swoop', 'spit'] as const
export const STATUS_TYPES = ['poison', 'burn'] as const
export const SLOT_IDS = ['head', 'back', 'tail'] as const

export type EffectType = (typeof EFFECT_TYPES)[number]
export type MoveType = (typeof MOVE_TYPES)[number]
export type BehaviorType = (typeof BEHAVIOR_TYPES)[number]
export type StatusType = (typeof STATUS_TYPES)[number]
export type SlotId = (typeof SLOT_IDS)[number]
export type Faction = 'player' | 'enemy'

export interface StatusSpec {
  type: StatusType
  damage: number
  interval: number
  duration: number
}

export interface StatusInstance {
  type: string
  damage: number
  interval: number
  remaining: number
  tickTimer: number
  source: Faction
}

export interface DashEffect {
  type: 'dash'
  cooldown?: number
  distance: number
  duration: number
  damage: number
  invulnerable: number
  width?: number
}

export interface PartEffect {
  type: string
  cooldown?: number
  interval?: number
  radius?: number
  damage?: number
  status?: StatusSpec
  amount?: number
  duration?: number
  stat?: string
  add?: number
  distance?: number
  invulnerable?: number
  width?: number
  range?: number
  angle?: number
}

export interface PartDef {
  id: string
  name: string
  monsterId: string
  tier: 'small' | 'big'
  slot: SlotId
  kind: 'passive' | 'active'
  desc: string
  effect: PartEffect
  pixels: { shape: string; color: string }
}

export interface MoveDef {
  type: string
  windup: number
  cooldown: number
  damage: number
  radius?: number
  distance?: number
  speed?: number
  width?: number
  count?: number
  spread?: number
  range?: number
  angle?: number
  duration?: number
  tickInterval?: number
  status?: StatusSpec
}

export interface MonsterDef {
  id: string
  name: string
  color: string
  packSize: number
  essencePerKill: number
  hp: number
  speed: number
  attack: number
  behavior: string
  smallPartId: string
  bigPartId: string
  leader: {
    name: string
    hp: number
    speed: number
    attack: number
    moves: MoveDef[]
  }
}

export interface BossDef {
  name: string
  hp: number
  speed: number
  attack: number
  moves: MoveDef[]
}

export interface RulesDef {
  skeleton: {
    hp: number
    speed: number
    attack: number
    attackInterval: number
    attackRange: number
    slots: SlotId[]
    defaultActive: {
      id: string
      name: string
      effect: DashEffect
    }
  }
  essenceThreshold: number
  packsPerMap: number
  packsToClear: number
  mapCount: number
  clueChance: number
  leaderChance: number
  leaderChanceWithClue: number
  healBetweenMaps: number
  mapScaling: Array<{ hp: number; attack: number }>
}

export interface TuningDef {
  playerRadius: number
  smallRadius: number
  leaderRadius: number
  bossRadius: number
  clueScale: number
  playerIFrames: number
  smallContactRange: number
  leaderContactRange: number
  bossContactRange: number
  contactInterval: number
  firstMoveDelay: number
  moveRecover: number
  hopInterval: number
  hopAirTime: number
  swoopPeriod: number
  swoopAngleDeg: number
  swoopCloseRange: number
  spitApproachRange: number
  spitRetreatRange: number
  spitInterval: number
  spitProjectileSpeed: number
  spitProjectileRadius: number
  spitProjectileRange: number
  packActivateRange: number
  skillAimRange: number
  mapWidth: number
  mapHeight: number
  bossMapWidth: number
  bossMapHeight: number
  wallPadding: number
  exitRadius: number
  spawn: { x: number; y: number }
  exit: { x: number; y: number }
  bossSpawn: { x: number; y: number }
  bossPos: { x: number; y: number }
  packCenters: Array<{ x: number; y: number }>
  packSpread: number
  essenceOrbSpeed: number
  essenceOrbDelay: number
  hitFlash: number
  equipFlash: number
  cameraLerp: number
  viewTiles: number
  joystickRadiusPx: number
  joystickDeadzone: number
  skillKey: string
  tilePx: number
}

export interface GameData {
  rules: RulesDef
  monsters: MonsterDef[]
  parts: PartDef[]
  boss: BossDef
  tuning: TuningDef
  monstersById: Record<string, MonsterDef>
  partsById: Record<string, PartDef>
}

export interface InputFrame {
  moveX: number
  moveY: number
  skill: boolean
}

export interface PackSeed {
  monsterId: string
  clue: boolean
}

export interface CreateRunOptions {
  rng?: () => number
  seed?: number
  seedPacks?: PackSeed[]
}

export interface PlayerState {
  x: number
  y: number
  hp: number
  maxHp: number
  shield: number
  shieldTimer: number
  dashInvulnerable: number
  hitProtect: number
  invulnerable: number
  speed: number
  attack: number
  attackTimer: number
  facingX: number
  facingY: number
  lastMoveX: number
  lastMoveY: number
  slots: Record<SlotId, string | null>
  equipHistory: string[]
  skillCooldown: number
  skillCooldownMax: number
  skillCooldowns: Record<string, number>
  passiveTimers: Record<string, number>
  statuses: StatusInstance[]
  dashTimer: number
  dashDuration: number
  dashDirX: number
  dashDirY: number
  dashSpeed: number
  dashDamage: number
  dashWidth: number
  dashHitIds: string[]
  dashStartX: number
  dashStartY: number
  radius: number
  hitFlash: number
  equipFlash: number
}

export interface MonsterState {
  id: string
  defId: string
  name: string
  color: string
  role: 'small' | 'leader' | 'boss'
  packId: number
  x: number
  y: number
  hp: number
  maxHp: number
  speed: number
  attack: number
  radius: number
  behavior: string
  alive: boolean
  contactTimer: number
  hopTimer: number
  hopAir: number
  hopTargetX: number
  hopTargetY: number
  swoopTimer: number
  swoopSign: number
  spitTimer: number
  firstMoveDelay: number
  recoverTimer: number
  nextMoveIndex: number
  contactRange: number
  moves: MoveDef[]
  moveCooldowns: number[]
  windupLeft: number
  activeMove: number
  spawnOrder: number
  lockedX: number
  lockedY: number
  lockedDirX: number
  lockedDirY: number
  chargeLeft: number
  chargeSpeed: number
  chargeWidth: number
  chargeDamage: number
  chargeHit: boolean
  forcedMove: string | null
  statuses: StatusInstance[]
  hitFlash: number
  clueVisual: boolean
  essencePerKill: number
  looted: boolean
}

export interface PackState {
  id: number
  monsterId: string
  clue: boolean
  clueKind: 'none' | 'large' | 'nest'
  x: number
  y: number
  activated: boolean
  cleared: boolean
  retreated: boolean
  leaderRolled: boolean
}

export interface ProjectileState {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  damage: number
  rangeLeft: number
  status?: StatusSpec
  from: Faction
  ownerId: string | null
}

export interface ZoneState {
  id: string
  x: number
  y: number
  radius: number
  damage: number
  remaining: number
  tickInterval: number
  tickTimer: number
  elapsed: number
  duration: number
  ownerId: string
  status?: StatusSpec
}

export interface TelegraphState {
  id: string
  kind: 'circle' | 'line' | 'cone' | 'projectile'
  x: number
  y: number
  dirX: number
  dirY: number
  radius: number
  length: number
  width: number
  angle: number
  remaining: number
  max: number
  damage: number
}

export interface OrbState {
  id: string
  x: number
  y: number
  monsterId: string
  color: string
  delay: number
}

export interface FloatText {
  id: string
  x: number
  y: number
  text: string
  color: string
  life: number
}

export interface RunState {
  runId: string
  phase: 'play' | 'offer' | 'defeat' | 'victory'
  paused: boolean
  time: number
  mapIndex: number
  rules: RulesDef
  data: GameData
  player: PlayerState
  monsters: MonsterState[]
  packs: PackState[]
  packsCleared: number
  exitOpen: boolean
  exit: { x: number; y: number }
  essence: Record<string, number>
  pendingOffer: { partId: string } | null
  offerQueue: string[]
  notice: string | null
  noticeSeq: number
  projectiles: ProjectileState[]
  zones: ZoneState[]
  telegraphs: TelegraphState[]
  orbs: OrbState[]
  floats: FloatText[]
  wantsLeave: boolean
  nextId: number
  mapWidth: number
  mapHeight: number
  lastSkillId: string
}

export interface ActiveSkillView {
  id: string
  name: string
  cooldown: number
  effect: PartEffect | DashEffect
}
