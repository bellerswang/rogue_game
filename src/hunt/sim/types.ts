export const SLOT_IDS = ['head', 'back', 'tail'] as const
export const GRADE_IDS = ['S', 'A', 'B'] as const
export const OUTCOME_IDS = ['normal', 'mutation', 'fusion'] as const
export const EFFECT_TYPES = ['grab', 'guard', 'leap', 'pull', 'reveal'] as const
export const MOVE_TYPES = ['charge', 'slam', 'line', 'takeoff', 'dive', 'vanish'] as const
export const STATUS_TYPES = [
  'airborne',
  'grounded',
  'invisible',
  'flipped',
  'rooted',
  'staggered',
  'downed',
  'guarding',
] as const

export type SlotId = (typeof SLOT_IDS)[number]
export type GradeId = (typeof GRADE_IDS)[number]
export type OutcomeId = (typeof OUTCOME_IDS)[number]
export type EffectType = (typeof EFFECT_TYPES)[number]
export type MoveType = (typeof MOVE_TYPES)[number]
export type StatusType = (typeof STATUS_TYPES)[number]
export type PreyRole = 'prey' | 'boss'
export type CyclePhase = 'idle' | 'windup' | 'active' | 'recovery' | 'gap'

export interface ComboHitDef {
  damage: number
  break: number
  windup: number
  duration: number
  range: number
  arc: number
  knockback: number
}

export interface RulesDef {
  arena: {
    width: number
    height: number
    preySpawns: number[][]
    bossSpawn: number[]
  }
  startChoice?: {
    count?: number
    pool?: string[]
    pick?: number
    distinct?: boolean
    required?: boolean
    pause?: boolean
    autoEquip?: boolean
  }
  recommendedFirstPreyId?: string
  player: {
    hp: number
    speed: number
    radius: number
    slots: SlotId[]
    startParts: string[]
    combo: ComboHitDef[]
    comboReset: number
    dodge: {
      distance: number
      duration: number
      invulnerable: number
      cooldown: number
    }
    hurtInvulnerable: number
    hitstop: number
  }
  facing: { frontArc: number }
  break: {
    downDuration: number
    recoveryMultiplier: number
    counterMultiplier: number
    devourRange: number
    missedDevour: string
  }
  rating: {
    hpEmptyGrade: GradeId
    sMaxHitsTaken: number
    aMaxHitsTaken: number
  }
  absorb: {
    healOnDevour: number
    pauseOnChoice: boolean
  }
  boss: { appearDelay: number }
  timeEstimate: {
    travelPerPrey: number
    absorbChoice: number
    bossIntro: number
  }
}

export interface FrontArmorTrait {
  damagePercent: number
  breakPercent: number
}

export interface FlipLimitTrait {
  allowedPhases: string[]
  damagePercent: number
  breakPercent: number
  maxDuration: number
  skillBreakPercent?: number
}

export interface PreyTraits {
  frontArmor: FrontArmorTrait | null
  flight: { groundHitsMiss: boolean } | null
  stealth: { footprints: boolean } | null
  flipLimit?: FlipLimitTrait | null
}

export interface MoveDef {
  id: string
  name: string
  type: string
  windup: number
  active: number
  recovery: number
  gap: number
  damage: number
  selfState: string | null
  distance?: number
  speed?: number
  width?: number
  radius?: number
  angle?: number
  range?: number
  hideDuringGap?: boolean
  airDuration?: number
  airBeforeDive?: number
}

export interface PreyDef {
  id: string
  name: string
  role: PreyRole
  hp: number
  breakMax: number
  speed: number
  radius: number
  color: string
  traits: PreyTraits
  counterPartIds: string[]
  drops: string[]
  weakTo?: string[]
  movePattern: string[]
  moves: MoveDef[]
}

export interface RevealSpec {
  radius: number
  weakPointDamageAdd: number
  weakPointBreakAdd: number
}

export interface TongueSpec {
  range: number
  width: number
  damage: number
  break: number
  groundDuration: number
}

export interface PartEffect {
  type: string
  cooldown?: number
  range?: number
  arc?: number
  damage?: number
  break?: number
  flipDuration?: number
  holdDuration?: number
  selfRoot?: number
  guardDuration?: number
  parryWindow?: number
  parryStagger?: number
  reflectDamage?: number
  reflectBreak?: number
  parryFlip?: boolean
  distance?: number
  airborneDuration?: number
  landRecovery?: number
  landRadius?: number
  grab?: boolean
  groundDuration?: number
  tongue?: TongueSpec
  radius?: number
  weakPointDamageAdd?: number
  weakPointBreakAdd?: number
  width?: number
  selfRecovery?: number
  reveal?: RevealSpec
}

export interface PartDrawback {
  text: string
  selfRoot?: number
  speedAdd?: number
  landRecovery?: number
  selfRecovery?: number
}

export interface PartDef {
  id: string
  name: string
  category: 'base' | 'mutation' | 'fusion'
  family: string
  slot: SlotId
  kind: 'active' | 'passive'
  sourcePreyIds: string[]
  fusedFrom?: string[]
  desc: string
  effect: PartEffect
  drawback: PartDrawback | null
  pixels: { shape: string; color: string; accent?: string; layers: string[] }
}

export interface AbsorbDef {
  grades: Record<GradeId, Record<OutcomeId, number>>
  dropPick: string
  mutationOf: Record<string, string>
  fusionFallback: OutcomeId
  fusionUsesFamily: boolean
  recipes: Array<{ id: string; inputs: string[]; result: string }>
}

export interface TuningDef {
  tilePx: number
  viewTiles: number
  cameraLerp: number
  cameraFocusPreyWeight: number
  hitFlash: number
  joystickRadiusPx: number
  joystickDeadzone: number
  floatLife: number
  revealDuration: number
  bannerDuration: number
  telegraphFillAlpha: number
  punishGlow: number
  footprintAlpha: number
  footprintInterval: number
  footprintLife: number
  airShadowScale: number
  hudSafeTop: number
  controlBarPx: number
  wallPadding: number
  playerSpawn: { x: number; y: number }
  preyIdleRadius: number
  startChoiceCount: number
  preyPreviewRange: number
  preyLabelFont: number
  preyLabelCompactFont: number
  preyLabelTelegraphAlpha: number
  preyLabelTelegraphScale: number
  preyLabelOffset: number
  preyLabelGap: number
  preyLabelLineGap: number
  preyStatusSide: number
  preyLabelEdgePad: number
  preyFamilyGlyphs: Record<string, string>
  recapCanvas: number
  recapTile: number
  autoFaceRange: number
  swingDuration: number
  attackHitstop: number
  attackFlash: number
  playerBodyPx: number
  playerPixelDivisor: number
  playerPixelMin: number
  partGrowDuration: number
  partSkillDuration: number
  partReach: {
    wing: number
    claw: number
    coil: number
    headAnchor: number
    tailAnchor: number
  }
  partShapes: Record<string, { size: number; color: string; accent: string }>
}

export interface GameData {
  rules: RulesDef
  prey: PreyDef[]
  parts: PartDef[]
  absorb: AbsorbDef
  tuning: TuningDef
  preyById: Record<string, PreyDef>
  partsById: Record<string, PartDef>
}

export interface InputFrame {
  moveX: number
  moveY: number
  attack: boolean
  dodge: boolean
  devour: boolean
  skillHead: boolean
  skillBack: boolean
  skillTail: boolean
}

export interface CreateRunOptions {
  rng?: () => number
  seed?: number
  startAt?: 'arena' | 'boss'
  grantParts?: string[]
}

export interface StatusMap {
  airborne: number
  grounded: number
  invisible: number
  flipped: number
  rooted: number
  staggered: number
  downed: number
  guarding: number
}

export interface PlayerState {
  x: number
  y: number
  hp: number
  maxHp: number
  radius: number
  facingX: number
  facingY: number
  slots: Record<SlotId, string | null>
  comboIndex: number
  comboElapsed: number
  comboHitDone: boolean
  comboWindowLeft: number
  dodgeTimer: number
  dodgeCooldown: number
  dodgeDirX: number
  dodgeDirY: number
  invulnerable: number
  hurtInvulnerable: number
  hitFlash: number
  skillCooldowns: Record<SlotId, number>
  guardTimer: number
  parryTimer: number
  airborne: number
  rooted: number
  recoveryLock: number
  statuses: StatusMap
}

export interface Footprint {
  x: number
  y: number
  life: number
}

export interface PreyState {
  id: string
  defId: string
  name: string
  color: string
  role: PreyRole
  x: number
  y: number
  spawnX: number
  spawnY: number
  hp: number
  maxHp: number
  speed: number
  radius: number
  facingX: number
  facingY: number
  break: number
  breakMax: number
  alive: boolean
  devoured: boolean
  aggro: boolean
  hitsTaken: number
  fightHitsTaken: number
  knockdownFromBreak: boolean
  statuses: StatusMap
  cycle: CyclePhase
  patternIndex: number
  phaseLeft: number
  activeMoveId: string | null
  lockedX: number
  lockedY: number
  lockedDirX: number
  lockedDirY: number
  chargeLeft: number
  chargeHit: boolean
  slamResolved: boolean
  lineResolved: boolean
  diveLanded: boolean
  airHoldLeft: number
  vanishTell: boolean
  pose: string
  hitFlash: number
  footprints: Footprint[]
  footprintTimer: number
  revealed: boolean
  weakPoint: boolean
}

export interface TelegraphState {
  preyId: string
  kind: 'circle' | 'line' | 'cone' | 'dive' | 'flash'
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
  name: string
}

export interface FloatText {
  id: string
  x: number
  y: number
  text: string
  color: string
  life: number
}

export interface AbsorbResult {
  grade: GradeId
  outcome: OutcomeId
  rolledPartId: string
  partId: string
  fusedFrom: string[] | null
  preyId: string
}

export interface PendingOffer {
  partId: string
  grade: GradeId
  outcome: OutcomeId
  fusedFrom: string[] | null
}

export interface RunState {
  runId: string
  phase: 'play' | 'reveal' | 'offer' | 'defeat' | 'victory' | 'bossWait' | 'startPick'
  paused: boolean
  time: number
  hitstop: number
  bossWait: number
  rules: RulesDef
  data: GameData
  player: PlayerState
  prey: PreyState[]
  bossSpawned: boolean
  telegraphs: TelegraphState[]
  floats: FloatText[]
  pendingReveal: AbsorbResult | null
  pendingOffer: PendingOffer | null
  revealLeft: number
  notice: string | null
  noticeSeq: number
  nextId: number
  lastHitKind: 'none' | 'normal' | 'punish' | 'counter' | 'armor' | 'miss_air' | 'miss_invis'
  startChoices: string[]
}
