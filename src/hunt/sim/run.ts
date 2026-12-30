import { readStartChoice, rollStartChoice, weaknessIds } from '../configAdapter'
import { loadGameData } from './data'
import {
  AGGRO_RANGE,
  DIVE_GRAB_RADIUS,
  GUARD_MOVE_MUL,
  PULL_FRONT,
  VANISH_SPEED_MUL,
  VANISH_TELL,
} from './effectsRules'
import { angleBetween, applyMuls, clamp, dist, mulberry32, norm, pointToSegmentDistance } from './math'
import type {
  AbsorbResult,
  CreateRunOptions,
  CyclePhase,
  GameData,
  GradeId,
  InputFrame,
  MoveDef,
  OutcomeId,
  PartDef,
  PreyDef,
  PreyState,
  RevealSpec,
  RunState,
  SlotId,
  StatusMap,
  StatusType,
} from './types'

const rngByRun = new Map<string, () => number>()
let runSerial = 1

const idleInput: InputFrame = {
  moveX: 0,
  moveY: 0,
  attack: false,
  dodge: false,
  devour: false,
  skillHead: false,
  skillBack: false,
  skillTail: false,
}

function emptyStatus(): StatusMap {
  return {
    airborne: 0,
    grounded: 0,
    invisible: 0,
    flipped: 0,
    rooted: 0,
    staggered: 0,
    downed: 0,
    guarding: 0,
  }
}

function nid(state: RunState, prefix: string): string {
  state.nextId += 1
  return `${prefix}${state.nextId}`
}

function rngOf(state: RunState): () => number {
  const rng = rngByRun.get(state.runId)
  if (!rng) throw new Error('missing rng for run')
  return rng
}

function cloneState(state: RunState): RunState {
  return structuredClone(state)
}

function addFloat(state: RunState, x: number, y: number, text: string, color: string): void {
  if (state.floats.some((floater) => floater.text === text && Math.hypot(floater.x - x, floater.y - y) < 1.1)) return
  let oy = y
  let ox = x
  for (const floater of state.floats) {
    if (Math.hypot(floater.x - ox, floater.y - oy) < 0.85) {
      oy -= 0.42
      ox += 0.28
    }
  }
  state.floats.push({ id: nid(state, 'f'), x: ox, y: oy, text, color, life: state.data.tuning.floatLife })
}

function notice(state: RunState, text: string): void {
  state.notice = text
  state.noticeSeq += 1
}

function preyDef(state: RunState, prey: PreyState): PreyDef {
  return state.data.preyById[prey.defId]!
}

function moveById(def: PreyDef, id: string | null): MoveDef | null {
  if (!id) return null
  return def.moves.find((move) => move.id === id) ?? null
}

function equipped(state: RunState): PartDef[] {
  const list: PartDef[] = []
  for (const slot of ['head', 'back', 'tail'] as SlotId[]) {
    const id = state.player.slots[slot]
    if (!id) continue
    const part = state.data.partsById[id]
    if (part) list.push(part)
  }
  return list
}

function revealSpec(state: RunState): RevealSpec | null {
  for (const part of equipped(state)) {
    if (part.effect.type === 'reveal') {
      return {
        radius: part.effect.radius ?? 0,
        weakPointDamageAdd: part.effect.weakPointDamageAdd ?? 0,
        weakPointBreakAdd: part.effect.weakPointBreakAdd ?? 0,
      }
    }
    if (part.effect.reveal) return part.effect.reveal
  }
  return null
}

function speedAdd(state: RunState): number {
  return equipped(state).reduce((sum, part) => sum + (part.drawback?.speedAdd ?? 0), 0)
}

function playerBusy(state: RunState): boolean {
  const p = state.player
  return p.comboElapsed > 0 || p.rooted > 0 || p.recoveryLock > 0
}

function refreshStatus(map: StatusMap, type: StatusType, duration: number): void {
  map[type] = Math.max(map[type], duration)
}

function tickStatuses(map: StatusMap, dt: number): void {
  for (const key of Object.keys(map) as StatusType[]) {
    if (key === 'downed') continue
    map[key] = Math.max(0, map[key] - dt)
  }
}

function makePrey(state: RunState, def: PreyDef, x: number, y: number): PreyState {
  return {
    id: nid(state, 'p'),
    defId: def.id,
    name: def.name,
    color: def.color,
    role: def.role,
    x,
    y,
    spawnX: x,
    spawnY: y,
    hp: def.hp,
    maxHp: def.hp,
    speed: def.speed,
    radius: def.radius,
    facingX: 0,
    facingY: 1,
    break: 0,
    breakMax: def.breakMax,
    alive: true,
    devoured: false,
    aggro: def.role === 'boss',
    hitsTaken: 0,
    fightHitsTaken: 0,
    knockdownFromBreak: false,
    statuses: emptyStatus(),
    cycle: 'idle',
    patternIndex: 0,
    phaseLeft: 0,
    activeMoveId: null,
    lockedX: x,
    lockedY: y,
    lockedDirX: 0,
    lockedDirY: 1,
    chargeLeft: 0,
    chargeHit: false,
    slamResolved: false,
    lineResolved: false,
    diveLanded: false,
    airHoldLeft: 0,
    vanishTell: false,
    pose: 'idle',
    hitFlash: 0,
    footprints: [],
    footprintTimer: 0,
    revealed: false,
    weakPoint: false,
  }
}

function grantPart(state: RunState, partId: string): void {
  const part = state.data.partsById[partId]
  if (!part) return
  state.player.slots[part.slot] = part.id
}

export function createRun(data: GameData, options: CreateRunOptions = {}): RunState {
  const loaded = data.preyById ? data : loadGameData(data as never)
  const runId = `hunt-${runSerial}`
  runSerial += 1
  rngByRun.set(runId, options.rng ?? mulberry32(options.seed ?? Date.now()))
  const rules = loaded.rules
  const spawn = loaded.tuning.playerSpawn
  const state: RunState = {
    runId,
    phase: 'play',
    paused: false,
    time: 0,
    hitstop: 0,
    bossWait: 0,
    rules,
    data: loaded,
    player: {
      x: spawn.x,
      y: spawn.y,
      hp: rules.player.hp,
      maxHp: rules.player.hp,
      radius: rules.player.radius,
      facingX: 0,
      facingY: -1,
      slots: { head: null, back: null, tail: null },
      comboIndex: 0,
      comboElapsed: 0,
      comboHitDone: false,
      comboWindowLeft: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      dodgeDirX: 0,
      dodgeDirY: -1,
      invulnerable: 0,
      hurtInvulnerable: 0,
      hitFlash: 0,
      skillCooldowns: { head: 0, back: 0, tail: 0 },
      guardTimer: 0,
      parryTimer: 0,
      airborne: 0,
      rooted: 0,
      recoveryLock: 0,
      statuses: emptyStatus(),
    },
    prey: [],
    bossSpawned: false,
    telegraphs: [],
    floats: [],
    pendingReveal: null,
    pendingOffer: null,
    revealLeft: 0,
    notice: null,
    noticeSeq: 0,
    nextId: 1,
    lastHitKind: 'none',
    startChoices: [],
  }

  const preyDefs = loaded.prey.filter((item) => item.role === 'prey')
  preyDefs.forEach((def, index) => {
    const spawnPos = rules.arena.preySpawns[index] ?? [rules.arena.width / 2, rules.arena.height / 2]
    const prey = makePrey(state, def, spawnPos[0] ?? 0, spawnPos[1] ?? 0)
    if (options.startAt === 'boss') {
      prey.devoured = true
      prey.alive = false
      prey.hp = 0
    }
    state.prey.push(prey)
  })
  for (const partId of rules.player.startParts) grantPart(state, partId)
  for (const partId of options.grantParts ?? []) grantPart(state, partId)
  if (options.startAt === 'boss') spawnBoss(state)
  return state
}

function spawnBoss(state: RunState): void {
  const def = state.data.prey.find((item) => item.role === 'boss')
  if (!def) return
  const pos = state.rules.arena.bossSpawn
  state.bossSpawned = true
  state.prey.push(makePrey(state, def, pos[0] ?? 12, pos[1] ?? 8))
  notice(state, `${def.name}出现了`)
}

function clampArena(state: RunState, x: number, y: number, radius: number): { x: number; y: number } {
  const pad = state.data.tuning.wallPadding + radius
  return {
    x: clamp(x, pad, state.rules.arena.width - pad),
    y: clamp(y, pad, state.rules.arena.height - pad),
  }
}

function fromFront(targetFacingX: number, targetFacingY: number, tx: number, ty: number, ax: number, ay: number, arc: number): boolean {
  return angleBetween(targetFacingX, targetFacingY, ax - tx, ay - ty) <= arc / 2
}

function preyLocked(prey: PreyState): boolean {
  return prey.statuses.flipped > 0 || prey.statuses.rooted > 0 || prey.statuses.staggered > 0 || prey.statuses.downed > 0
}

function interruptPrey(state: RunState, prey: PreyState): void {
  prey.cycle = 'idle'
  prey.phaseLeft = 0
  prey.activeMoveId = null
  prey.chargeLeft = 0
  prey.airHoldLeft = 0
  prey.vanishTell = false
  state.telegraphs = state.telegraphs.filter((tel) => tel.preyId !== prey.id)
}

function canSeePrey(prey: PreyState): boolean {
  if (prey.statuses.invisible <= 0) return true
  return prey.revealed
}

function canHitPrey(state: RunState, prey: PreyState, fromAir: boolean): boolean {
  if (!prey.alive || prey.devoured) return false
  if (!canSeePrey(prey)) {
    state.lastHitKind = 'miss_invis'
    addFloat(state, prey.x, prey.y - 0.8, '看不见', '#9ad0b0')
    return false
  }
  if (prey.statuses.airborne > 0 && !fromAir && state.player.airborne <= 0) {
    state.lastHitKind = 'miss_air'
    addFloat(state, prey.x, prey.y - 0.8, '够不着', '#9ecbff')
    return false
  }
  return true
}

export function pickAutoFaceTarget(
  player: { x: number; y: number },
  preyList: PreyState[],
  range: number,
): PreyState | null {
  let best: PreyState | null = null
  let bestD = range
  for (const prey of preyList) {
    if (!prey.alive || prey.devoured) continue
    if (prey.statuses.downed > 0) continue
    if (prey.statuses.invisible > 0 && !prey.revealed) continue
    const d = dist(player.x, player.y, prey.x, prey.y)
    if (d > range || d >= bestD) continue
    best = prey
    bestD = d
  }
  return best
}

function skillNeedsFacing(state: RunState, slot: SlotId): boolean {
  const id = state.player.slots[slot]
  if (!id) return false
  const part = state.data.partsById[id]
  if (!part || part.kind !== 'active') return false
  return part.effect.type === 'grab' || part.effect.type === 'leap' || part.effect.type === 'pull'
}

function autoFaceNearest(state: RunState): void {
  const target = pickAutoFaceTarget(state.player, state.prey, state.data.tuning.autoFaceRange)
  if (!target) return
  const dir = norm(target.x - state.player.x, target.y - state.player.y)
  if (dir.x === 0 && dir.y === 0) return
  state.player.facingX = dir.x
  state.player.facingY = dir.y
}

function weaknessOf(state: RunState, prey: PreyState): string[] {
  return weaknessIds(preyDef(state, prey))
}

function isPincerSkill(part: PartDef | null | undefined): boolean {
  if (!part) return false
  return part.family === 'pincer' || part.effect.type === 'grab' || Boolean(part.effect.grab) || Boolean(part.effect.parryFlip)
}

function isCounterHit(state: RunState, prey: PreyState, part: PartDef | null): boolean {
  const weak = weaknessOf(state, prey)
  if (part && weak.includes(part.id)) return true
  if (prey.statuses.flipped > 0) return true
  if (state.player.airborne > 0) {
    const wing = equipped(state).find((item) => item.family === 'wings' || weak.includes(item.id) && item.effect.type === 'leap')
    if (wing && weak.includes(wing.id)) return true
  }
  return false
}

function hurtPrey(
  state: RunState,
  prey: PreyState,
  damage: number,
  breakGain: number,
  knockback: number,
  opts: { fromAir?: boolean; part?: PartDef | null; fromX: number; fromY: number },
): boolean {
  if (!canHitPrey(state, prey, Boolean(opts.fromAir))) return false
  const def = preyDef(state, prey)
  const armor = def.traits.frontArmor
  const front =
    Boolean(armor) &&
    prey.statuses.flipped <= 0 &&
    fromFront(prey.facingX, prey.facingY, prey.x, prey.y, opts.fromX, opts.fromY, state.rules.facing.frontArc)

  const dmgMuls: number[] = []
  const brkMuls: number[] = []
  let kind: RunState['lastHitKind'] = 'normal'
  if (front && armor) {
    dmgMuls.push(armor.damagePercent / 100)
    brkMuls.push(armor.breakPercent / 100)
    kind = 'armor'
    addFloat(state, prey.x + 0.7, prey.y - 0.35, '硬壳挡住', '#d0c0a0')
  }
  if (prey.statuses.flipped > 0) {
    const limit = def.traits.flipLimit
    if (limit) {
      dmgMuls.push(limit.damagePercent / 100)
      brkMuls.push(limit.breakPercent / 100)
    } else {
      dmgMuls.push(2)
      brkMuls.push(state.rules.break.counterMultiplier)
    }
  } else {
    if (prey.cycle === 'recovery' || prey.statuses.staggered > 0) {
      brkMuls.push(state.rules.break.recoveryMultiplier)
      if (kind === 'normal') kind = 'punish'
      /* recovery ring already marks the punish window */
    }
    if (isCounterHit(state, prey, opts.part ?? null)) {
      const limit = def.traits.flipLimit
      const skillBreak = limit?.skillBreakPercent
      if (skillBreak != null && isPincerSkill(opts.part)) brkMuls.push(skillBreak / 100)
      else brkMuls.push(state.rules.break.counterMultiplier)
      if (kind === 'normal') kind = 'counter'
    }
  }

  let dmg = applyMuls(damage, dmgMuls)
  let brk = applyMuls(breakGain, brkMuls)
  if (prey.weakPoint) {
    const spec = revealSpec(state)
    if (spec) {
      dmg += spec.weakPointDamageAdd
      brk += spec.weakPointBreakAdd
    }
  }

  prey.hp = Math.max(0, prey.hp - dmg)
  prey.break += brk
  prey.hitFlash = Math.max(state.data.tuning.hitFlash, state.data.tuning.attackFlash)
  if (knockback > 0 && prey.statuses.flipped <= 0 && prey.statuses.downed <= 0) {
    const dir = norm(prey.x - opts.fromX, prey.y - opts.fromY)
    const dest = clampArena(state, prey.x + dir.x * knockback, prey.y + dir.y * knockback, prey.radius)
    prey.x = dest.x
    prey.y = dest.y
  }
  state.hitstop = Math.max(state.hitstop, state.rules.player.hitstop, state.data.tuning.attackHitstop)
  state.lastHitKind = kind
  addFloat(state, prey.x - 0.55, prey.y - 0.85, `${dmg}`, front ? '#cbbba6' : '#fff4c2')

  if (prey.break >= prey.breakMax) knockDown(state, prey, true)
  else if (prey.hp <= 0) knockDown(state, prey, false)
  return true
}

function knockDown(state: RunState, prey: PreyState, fromBreak: boolean): void {
  const flipped = prey.statuses.flipped
  prey.statuses = emptyStatus()
  prey.statuses.downed = fromBreak ? state.rules.break.downDuration : 9999
  if (fromBreak) prey.statuses.flipped = flipped
  prey.knockdownFromBreak = fromBreak
  interruptPrey(state, prey)
  prey.pose = 'down'
  addFloat(state, prey.x, prey.y - 1.2, fromBreak ? '破防倒地' : '力竭倒地', '#ffe08a')
}

function canFlipTarget(state: RunState, prey: PreyState, brokeThisHit: boolean): boolean {
  const limit = preyDef(state, prey).traits.flipLimit
  if (!limit) return true
  if (brokeThisHit && limit.allowedPhases.includes('breakDown')) return true
  if (prey.cycle === 'recovery' && limit.allowedPhases.includes('recovery')) return true
  if (prey.statuses.downed > 0 && prey.knockdownFromBreak && limit.allowedPhases.includes('breakDown')) return true
  return false
}

function flipDurationFor(state: RunState, prey: PreyState, requested: number): number {
  const limit = preyDef(state, prey).traits.flipLimit
  return limit ? Math.min(requested, limit.maxDuration) : requested
}

function tryFlip(state: RunState, prey: PreyState, duration: number, allowedBefore: boolean, brokeThisHit: boolean): boolean {
  if (!preyDef(state, prey).traits.frontArmor) return false
  if (!canFlipTarget(state, prey, brokeThisHit) && !allowedBefore) return false
  if (preyDef(state, prey).traits.flipLimit && !allowedBefore && !brokeThisHit) return false
  refreshStatus(prey.statuses, 'flipped', flipDurationFor(state, prey, duration))
  if (prey.statuses.downed <= 0) interruptPrey(state, prey)
  prey.pose = prey.statuses.downed > 0 ? 'down' : 'flipped'
  addFloat(state, prey.x, prey.y - 1, '掀翻', '#ffe08a')
  return true
}

function playerAirborne(state: RunState): boolean {
  return state.player.airborne > 0
}

function groundMove(type: string): boolean {
  return type === 'charge' || type === 'slam' || type === 'line' || type === 'vanish' || type === 'dive'
}

function hurtPlayer(state: RunState, damage: number, prey: PreyState | null, moveType: string | null): void {
  if (damage <= 0) return
  if (state.player.invulnerable > 0 || state.player.dodgeTimer > 0) return
  if (state.player.hurtInvulnerable > 0) return
  if (playerAirborne(state) && moveType && groundMove(moveType)) return

  const incomingFront = prey
    ? fromFront(state.player.facingX, state.player.facingY, state.player.x, state.player.y, prey.x, prey.y, state.rules.facing.frontArc)
    : true

  if (state.player.parryTimer > 0 && incomingFront && prey) {
    const shell = equipped(state).find((part) => part.effect.type === 'guard')
    const allowedBefore = canFlipTarget(state, prey, false)
    if (shell?.effect.parryFlip) {
      if (preyDef(state, prey).traits.frontArmor) {
        if (!tryFlip(state, prey, shell.effect.flipDuration ?? 1.8, allowedBefore, false)) {
          interruptPrey(state, prey)
          refreshStatus(prey.statuses, 'staggered', shell.effect.parryStagger ?? 1.2)
        }
      } else {
        interruptPrey(state, prey)
        refreshStatus(prey.statuses, 'rooted', shell.effect.holdDuration ?? 1)
      }
    } else {
      interruptPrey(state, prey)
      refreshStatus(prey.statuses, 'staggered', shell?.effect.parryStagger ?? 1.2)
    }
    if ((shell?.effect.reflectDamage ?? 0) > 0 || (shell?.effect.reflectBreak ?? 0) > 0) {
      hurtPrey(state, prey, shell?.effect.reflectDamage ?? 0, shell?.effect.reflectBreak ?? 0, 0, {
        part: shell ?? null,
        fromX: state.player.x,
        fromY: state.player.y,
      })
    }
    addFloat(state, state.player.x, state.player.y - 0.8, '弹反', '#ffe08a')
    state.player.parryTimer = 0
    return
  }

  if (state.player.guardTimer > 0 && incomingFront) {
    addFloat(state, state.player.x, state.player.y - 0.8, '格挡', '#d0c0a0')
    return
  }

  state.player.hp = Math.max(0, state.player.hp - damage)
  state.player.hitFlash = state.data.tuning.hitFlash
  state.player.hurtInvulnerable = state.rules.player.hurtInvulnerable
  if (prey) {
    prey.fightHitsTaken += 1
    prey.hitsTaken += 1
  }
  addFloat(state, state.player.x, state.player.y - 0.7, `-${damage}`, '#e25555')
  if (state.player.hp <= 0) {
    state.phase = 'defeat'
    state.paused = true
  }
}

function inArc(state: RunState, prey: PreyState, range: number, arc: number): boolean {
  if (dist(state.player.x, state.player.y, prey.x, prey.y) > range + prey.radius) return false
  return angleBetween(state.player.facingX, state.player.facingY, prey.x - state.player.x, prey.y - state.player.y) <= arc / 2
}

function livingPrey(state: RunState): PreyState[] {
  return state.prey.filter((prey) => prey.alive && !prey.devoured)
}

function startCombo(state: RunState): void {
  const p = state.player
  if (p.dodgeTimer > 0 || playerBusy(state) || p.comboElapsed > 0) return
  autoFaceNearest(state)
  const combo = state.rules.player.combo
  let next = 0
  if (p.comboIndex > 0 && p.comboIndex < combo.length && p.comboWindowLeft > 0) next = p.comboIndex
  p.comboIndex = next + 1
  p.comboElapsed = combo[next]?.duration ?? 0.56
  p.comboHitDone = false
  p.comboWindowLeft = 0
}

function resolveComboHit(state: RunState): void {
  const hit = state.rules.player.combo[state.player.comboIndex - 1]
  if (!hit) return
  let hitAny = false
  for (const prey of livingPrey(state)) {
    if (!inArc(state, prey, hit.range, hit.arc)) continue
    hitAny =
      hurtPrey(state, prey, hit.damage, hit.break, hit.knockback, {
        fromX: state.player.x,
        fromY: state.player.y,
      }) || hitAny
  }
  if (!hitAny && state.lastHitKind !== 'miss_air' && state.lastHitKind !== 'miss_invis') state.lastHitKind = 'none'
}

function tryDodge(state: RunState, input: InputFrame): void {
  const p = state.player
  if (p.dodgeCooldown > 0 || p.dodgeTimer > 0) return
  const dodge = state.rules.player.dodge
  let dx = input.moveX
  let dy = input.moveY
  if (Math.hypot(dx, dy) < 0.2) {
    dx = p.facingX
    dy = p.facingY
  }
  const dir = norm(dx, dy)
  p.dodgeDirX = dir.x
  p.dodgeDirY = dir.y
  p.facingX = dir.x
  p.facingY = dir.y
  p.dodgeTimer = dodge.duration
  p.invulnerable = dodge.invulnerable
  p.comboIndex = 0
  p.comboElapsed = 0
  p.comboWindowLeft = 0
  p.rooted = 0
  p.recoveryLock = 0
}

function nearestOnLine(state: RunState, range: number, width: number): PreyState | null {
  let best: PreyState | null = null
  let bestD = range + 1
  const dir = norm(state.player.facingX, state.player.facingY)
  const ax = state.player.x
  const ay = state.player.y
  const bx = ax + dir.x * range
  const by = ay + dir.y * range
  for (const prey of livingPrey(state)) {
    const d = pointToSegmentDistance(prey.x, prey.y, ax, ay, bx, by)
    if (d > width / 2 + prey.radius) continue
    const along = dist(ax, ay, prey.x, prey.y)
    if (along < bestD) {
      best = prey
      bestD = along
    }
  }
  return best
}

function applyGrab(state: RunState, prey: PreyState, part: PartDef, damage: number, brk: number, flip: number, hold: number): void {
  const allowedBefore = canFlipTarget(state, prey, false)
  const breakBefore = prey.break
  hurtPrey(state, prey, damage, brk, 0, { part, fromX: state.player.x, fromY: state.player.y, fromAir: state.player.airborne > 0 })
  const brokeThisHit = prey.knockdownFromBreak && prey.statuses.downed > 0 && breakBefore < prey.breakMax
  if (preyDef(state, prey).traits.frontArmor) {
    tryFlip(state, prey, flip, allowedBefore, brokeThisHit)
  } else if (!preyDef(state, prey).traits.flipLimit) {
    interruptPrey(state, prey)
    refreshStatus(prey.statuses, 'rooted', hold)
  }
}

function useSkill(state: RunState, slot: SlotId): void {
  const id = state.player.slots[slot]
  if (!id) return
  const part = state.data.partsById[id]
  if (!part || part.kind !== 'active') return
  if (state.player.skillCooldowns[slot] > 0) return
  if (playerBusy(state) && state.player.dodgeTimer <= 0) return
  const effect = part.effect
  state.player.skillCooldowns[slot] = effect.cooldown ?? 3

  if (effect.type === 'grab') {
    for (const prey of livingPrey(state)) {
      if (!inArc(state, prey, effect.range ?? 2, effect.arc ?? 90)) continue
      applyGrab(state, prey, part, effect.damage ?? 0, effect.break ?? 0, effect.flipDuration ?? 1.8, effect.holdDuration ?? 1)
    }
    if (effect.selfRoot) state.player.rooted = effect.selfRoot
  } else if (effect.type === 'guard') {
    state.player.guardTimer = effect.guardDuration ?? 0.5
    state.player.parryTimer = effect.parryWindow ?? 0.18
    refreshStatus(state.player.statuses, 'guarding', effect.guardDuration ?? 0.5)
  } else if (effect.type === 'leap') {
    let dx = state.player.facingX
    let dy = state.player.facingY
    const dir = norm(dx, dy)
    const dest = clampArena(
      state,
      state.player.x + dir.x * (effect.distance ?? 3),
      state.player.y + dir.y * (effect.distance ?? 3),
      state.player.radius,
    )
    state.player.x = dest.x
    state.player.y = dest.y
    state.player.airborne = effect.airborneDuration ?? 1.3
    refreshStatus(state.player.statuses, 'airborne', state.player.airborne)
    if (effect.tongue) {
      const prey = nearestOnLine(state, effect.tongue.range, effect.tongue.width)
      if (prey) {
        hurtPrey(state, prey, effect.tongue.damage, effect.tongue.break, 0, {
          part,
          fromX: state.player.x,
          fromY: state.player.y,
          fromAir: true,
        })
        if (prey.statuses.airborne > 0) {
          prey.statuses.airborne = 0
          refreshStatus(prey.statuses, 'grounded', effect.tongue.groundDuration)
        }
      }
    }
    state.player.recoveryLock = 0
    ;(state.player as { pendingLand?: PartDef }).pendingLand = part
  } else if (effect.type === 'pull') {
    const prey = nearestOnLine(state, effect.range ?? 6, effect.width ?? 0.8)
    if (prey) {
      hurtPrey(state, prey, effect.damage ?? 0, effect.break ?? 0, 0, {
        part,
        fromX: state.player.x,
        fromY: state.player.y,
        fromAir: true,
      })
      if (prey.statuses.airborne > 0) {
        prey.statuses.airborne = 0
        refreshStatus(prey.statuses, 'grounded', effect.groundDuration ?? 2.5)
      }
      if (prey.statuses.flipped <= 0 && prey.statuses.downed <= 0) {
        const dir = norm(state.player.facingX, state.player.facingY)
        const dest = clampArena(
          state,
          state.player.x + dir.x * PULL_FRONT,
          state.player.y + dir.y * PULL_FRONT,
          prey.radius,
        )
        prey.x = dest.x
        prey.y = dest.y
      }
    }
    if (effect.selfRecovery) state.player.recoveryLock = effect.selfRecovery
  }
}

function landLeap(state: RunState): void {
  const part = (state.player as { pendingLand?: PartDef }).pendingLand
  if (!part) return
  const effect = part.effect
  if ((effect.damage ?? 0) > 0 && effect.landRadius) {
    for (const prey of livingPrey(state)) {
      if (dist(state.player.x, state.player.y, prey.x, prey.y) <= effect.landRadius + prey.radius) {
        hurtPrey(state, prey, effect.damage ?? 0, effect.break ?? 0, 0, {
          part,
          fromX: state.player.x,
          fromY: state.player.y,
          fromAir: true,
        })
      }
    }
  }
  if (effect.grab) {
    for (const prey of livingPrey(state)) {
      if (dist(state.player.x, state.player.y, prey.x, prey.y) > DIVE_GRAB_RADIUS + prey.radius) continue
      if (prey.statuses.airborne > 0 && !preyDef(state, prey).traits.frontArmor) {
        hurtPrey(state, prey, effect.damage ?? 0, effect.break ?? 0, 0, {
          part,
          fromX: state.player.x,
          fromY: state.player.y,
          fromAir: true,
        })
        prey.statuses.airborne = 0
        refreshStatus(prey.statuses, 'grounded', effect.groundDuration ?? 2)
      } else {
        applyGrab(state, prey, part, effect.damage ?? 0, effect.break ?? 0, effect.flipDuration ?? 1.8, effect.holdDuration ?? 1)
      }
    }
  }
  if (effect.landRecovery) state.player.recoveryLock = effect.landRecovery
  delete (state.player as { pendingLand?: PartDef }).pendingLand
}

function gradeFor(prey: PreyState, rules: RunState['rules']): GradeId {
  if (!prey.knockdownFromBreak) return rules.rating.hpEmptyGrade
  if (prey.fightHitsTaken <= rules.rating.sMaxHitsTaken) return 'S'
  if (prey.fightHitsTaken <= rules.rating.aMaxHitsTaken) return 'A'
  return 'B'
}

function rollOutcome(state: RunState, grade: GradeId): OutcomeId {
  const odds = state.data.absorb.grades[grade]
  const r = rngOf(state)() * 100
  if (r < odds.normal) return 'normal'
  if (r < odds.normal + odds.mutation) return 'mutation'
  return 'fusion'
}

function familyOf(state: RunState, partId: string): string {
  return state.data.partsById[partId]?.family ?? partId
}

function findFusion(state: RunState, incomingId: string): { result: string; consume: string } | null {
  const incomingFamily = familyOf(state, incomingId)
  for (const recipe of state.data.absorb.recipes) {
    const [a, b] = recipe.inputs
    if (!a || !b) continue
    for (const slot of ['head', 'back', 'tail'] as SlotId[]) {
      const equippedId = state.player.slots[slot]
      if (!equippedId) continue
      const equippedFamily = familyOf(state, equippedId)
      const match = state.data.absorb.fusionUsesFamily
        ? (a === incomingFamily && b === equippedFamily) || (b === incomingFamily && a === equippedFamily)
        : (a === incomingId && b === equippedId) || (b === incomingId && a === equippedId)
      if (match) return { result: recipe.result, consume: equippedId }
    }
  }
  return null
}

function resolveAbsorb(state: RunState, prey: PreyState): AbsorbResult | null {
  const drops = preyDef(state, prey).drops
  if (!drops.length) return null
  const grade = gradeFor(prey, state.rules)
  const dropIndex = Math.min(drops.length - 1, Math.floor(rngOf(state)() * drops.length))
  const rolledPartId = drops[dropIndex] ?? drops[0]!
  let outcome = rollOutcome(state, grade)
  let partId = rolledPartId
  let fusedFrom: string[] | null = null
  if (outcome === 'mutation') {
    partId = state.data.absorb.mutationOf[rolledPartId] ?? rolledPartId
  } else if (outcome === 'fusion') {
    const fusion = findFusion(state, rolledPartId)
    if (fusion) {
      partId = fusion.result
      fusedFrom = [rolledPartId, fusion.consume]
    } else {
      outcome = state.data.absorb.fusionFallback
      partId = outcome === 'mutation' ? (state.data.absorb.mutationOf[rolledPartId] ?? rolledPartId) : rolledPartId
    }
  }
  return { grade, outcome, rolledPartId, partId, fusedFrom, preyId: prey.defId }
}

function tryDevour(state: RunState): void {
  for (const prey of livingPrey(state)) {
    if (prey.statuses.downed <= 0) continue
    if (dist(state.player.x, state.player.y, prey.x, prey.y) > state.rules.break.devourRange + prey.radius) continue
    prey.devoured = true
    prey.alive = false
    if (prey.role === 'boss') {
      state.phase = 'victory'
      state.paused = true
      notice(state, `吞噬${prey.name}`)
      return
    }
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.rules.absorb.healOnDevour)
    const result = resolveAbsorb(state, prey)
    notice(state, `吞噬${prey.name}`)
    if (!result) {
      afterDevour(state)
      return
    }
    state.pendingReveal = result
    state.phase = 'reveal'
    state.paused = true
    state.revealLeft = state.data.tuning.revealDuration
    return
  }
}

function afterDevour(state: RunState): void {
  const remaining = state.prey.filter((prey) => prey.role === 'prey' && !prey.devoured)
  if (remaining.length === 0 && !state.bossSpawned) {
    state.phase = 'bossWait'
    state.paused = false
    state.bossWait = state.rules.boss.appearDelay
  }
}

export function openStartChoice(state: RunState): RunState {
  const next = cloneState(state)
  const choice = readStartChoice(next.data)
  next.startChoices = rollStartChoice(choice.pool, choice.count, rngOf(next), choice.distinct)
  next.phase = 'startPick'
  next.paused = choice.pause
  next.revealLeft = next.data.tuning.revealDuration
  return next
}

export function chooseStartPart(state: RunState, partId: string): RunState {
  const next = cloneState(state)
  if (next.phase !== 'startPick' || !next.startChoices.includes(partId)) return next
  const choice = readStartChoice(next.data)
  if (choice.autoEquip) grantPart(next, partId)
  const part = next.data.partsById[partId]
  if (part) notice(next, `已装备 ${part.name}`)
  next.startChoices = []
  next.phase = 'play'
  next.paused = false
  next.revealLeft = 0
  return next
}

export function resolvePartOffer(state: RunState, choice: 'equip' | 'discard'): RunState {
  const next = cloneState(state)
  const offer = next.pendingOffer
  if (!offer) return next
  if (choice === 'equip') {
    const part = next.data.partsById[offer.partId]
    if (part) {
      if (offer.fusedFrom) {
        for (const source of offer.fusedFrom) {
          for (const slot of ['head', 'back', 'tail'] as SlotId[]) {
            if (next.player.slots[slot] === source) next.player.slots[slot] = null
          }
        }
      }
      next.player.slots[part.slot] = part.id
      notice(next, `已装备 ${part.name}`)
    }
  } else {
    notice(next, '已放弃部位')
  }
  next.pendingOffer = null
  next.pendingReveal = null
  next.paused = false
  next.phase = 'play'
  afterDevour(next)
  return next
}

function currentMove(state: RunState, prey: PreyState): MoveDef | null {
  return moveById(preyDef(state, prey), prey.activeMoveId)
}

function startMove(state: RunState, prey: PreyState, move: MoveDef): void {
  prey.activeMoveId = move.id
  prey.cycle = 'windup'
  prey.phaseLeft = move.windup
  prey.pose = move.type
  prey.slamResolved = false
  prey.lineResolved = false
  prey.diveLanded = false
  prey.chargeHit = false
  prey.vanishTell = false
  prey.airHoldLeft = 0
  const dir = norm(state.player.x - prey.x, state.player.y - prey.y)
  prey.facingX = dir.x
  prey.facingY = dir.y
  prey.lockedDirX = dir.x
  prey.lockedDirY = dir.y
  prey.lockedX = state.player.x
  prey.lockedY = state.player.y
  let kind: 'circle' | 'line' | 'cone' | 'dive' | 'flash' = 'line'
  if (move.type === 'slam') kind = (move.angle ?? 360) >= 360 ? 'circle' : 'cone'
  else if (move.type === 'dive') kind = 'dive'
  else if (move.type === 'takeoff' || move.type === 'vanish') kind = 'flash'
  state.telegraphs.push({
    preyId: prey.id,
    kind,
    x: move.type === 'dive' ? prey.lockedX : prey.x + (kind === 'line' ? dir.x * prey.radius : 0),
    y: move.type === 'dive' ? prey.lockedY : prey.y + (kind === 'line' ? dir.y * prey.radius : 0),
    dirX: dir.x,
    dirY: dir.y,
    radius: move.radius ?? 1.5,
    length: move.distance ?? move.range ?? 4,
    width: move.width ?? 1,
    angle: move.angle ?? 60,
    remaining: move.windup,
    max: move.windup,
    damage: move.damage,
    name: move.name,
  })
}

function beginNextMove(state: RunState, prey: PreyState): void {
  const def = preyDef(state, prey)
  for (let i = 0; i < def.movePattern.length; i += 1) {
    const id = def.movePattern[prey.patternIndex % def.movePattern.length]!
    prey.patternIndex = (prey.patternIndex + 1) % def.movePattern.length
    const move = moveById(def, id)
    if (!move) continue
    if ((move.type === 'takeoff' || move.type === 'dive') && prey.statuses.grounded > 0) continue
    if (move.type === 'dive' && prey.statuses.airborne <= 0 && !move.airBeforeDive) continue
    startMove(state, prey, move)
    return
  }
}

function enterPhase(prey: PreyState, phase: CyclePhase, duration: number): void {
  prey.cycle = phase
  prey.phaseLeft = duration
  if (phase === 'recovery') prey.pose = 'recover'
  if (phase === 'gap') prey.pose = 'gap'
}

function finishMove(state: RunState, prey: PreyState, move: MoveDef): void {
  state.telegraphs = state.telegraphs.filter((tel) => tel.preyId !== prey.id)
  if (move.type === 'takeoff') {
    beginNextMove(state, prey)
    return
  }
  if (move.recovery > 0) enterPhase(prey, 'recovery', move.recovery)
  else if (move.gap > 0) enterPhase(prey, 'gap', move.gap)
  else beginNextMove(state, prey)
}

function resolveActiveStart(state: RunState, prey: PreyState, move: MoveDef): void {
  if (move.type === 'slam' && !prey.slamResolved) {
    prey.slamResolved = true
    const d = dist(prey.x, prey.y, state.player.x, state.player.y)
    const ang = angleBetween(prey.lockedDirX, prey.lockedDirY, state.player.x - prey.x, state.player.y - prey.y)
    const inRange = d <= (move.radius ?? 2) + state.player.radius
    const inAngle = (move.angle ?? 360) >= 360 || ang <= (move.angle ?? 360) / 2
    if (inRange && inAngle) hurtPlayer(state, move.damage, prey, move.type)
  } else if (move.type === 'line' && !prey.lineResolved) {
    prey.lineResolved = true
    const bx = prey.x + prey.lockedDirX * (move.range ?? 5)
    const by = prey.y + prey.lockedDirY * (move.range ?? 5)
    const d = pointToSegmentDistance(state.player.x, state.player.y, prey.x, prey.y, bx, by)
    if (d <= (move.width ?? 0.8) / 2 + state.player.radius) hurtPlayer(state, move.damage, prey, move.type)
  } else if (move.type === 'takeoff') {
    refreshStatus(prey.statuses, 'airborne', move.active + (move.airDuration ?? 0))
  } else if (move.type === 'dive' && move.airBeforeDive && prey.airHoldLeft <= 0 && prey.statuses.airborne <= 0) {
    refreshStatus(prey.statuses, 'airborne', move.airBeforeDive + move.active)
    prey.airHoldLeft = move.airBeforeDive
  } else if (move.type === 'vanish') {
    refreshStatus(prey.statuses, 'invisible', move.active)
  } else if (move.type === 'charge') {
    prey.chargeLeft = move.distance ?? 6
  }
}

function updateActive(state: RunState, prey: PreyState, move: MoveDef, dt: number): void {
  if (move.type === 'charge') {
    const speed = move.speed ?? 12
    const step = Math.min(prey.chargeLeft, speed * dt)
    prey.x += prey.lockedDirX * step
    prey.y += prey.lockedDirY * step
    prey.chargeLeft -= step
    const hit = dist(prey.x, prey.y, state.player.x, state.player.y) <= (move.width ?? 1.4) / 2 + state.player.radius + prey.radius * 0.2
    if (!prey.chargeHit && hit) {
      prey.chargeHit = true
      hurtPlayer(state, move.damage, prey, move.type)
    }
    const clamped = clampArena(state, prey.x, prey.y, prey.radius)
    if (clamped.x !== prey.x || clamped.y !== prey.y || prey.chargeLeft <= 0) {
      prey.x = clamped.x
      prey.y = clamped.y
      prey.phaseLeft = 0
    }
  } else if (move.type === 'dive') {
    if (prey.airHoldLeft > 0) {
      prey.airHoldLeft -= dt
      prey.lockedX = state.player.x
      prey.lockedY = state.player.y
      const tel = state.telegraphs.find((item) => item.preyId === prey.id)
      if (tel) {
        tel.x = prey.lockedX
        tel.y = prey.lockedY
      }
      prey.phaseLeft += dt
      if (prey.airHoldLeft <= 0) {
        prey.lockedX = state.player.x
        prey.lockedY = state.player.y
      }
      return
    }
    prey.x += (prey.lockedX - prey.x) * Math.min(1, dt * 8)
    prey.y += (prey.lockedY - prey.y) * Math.min(1, dt * 8)
  } else if (move.type === 'vanish') {
    prey.statuses.invisible = Math.max(prey.statuses.invisible, 0.05)
    const dir = norm(state.player.x - prey.x, state.player.y - prey.y)
    prey.x += dir.x * prey.speed * VANISH_SPEED_MUL * dt
    prey.y += dir.y * prey.speed * VANISH_SPEED_MUL * dt
    if (prey.phaseLeft <= VANISH_TELL) {
      prey.vanishTell = true
      prey.facingX = dir.x
      prey.facingY = dir.y
      prey.lockedDirX = dir.x
      prey.lockedDirY = dir.y
    }
  }
}

function endActive(state: RunState, prey: PreyState, move: MoveDef): void {
  if (move.type === 'dive' && !prey.diveLanded) {
    prey.diveLanded = true
    prey.statuses.airborne = 0
    prey.x = prey.lockedX
    prey.y = prey.lockedY
    if (dist(prey.x, prey.y, state.player.x, state.player.y) <= (move.radius ?? 1.6) + state.player.radius) {
      hurtPlayer(state, move.damage, prey, move.type)
    }
  }
  if (move.type === 'vanish') {
    prey.statuses.invisible = 0
    const dir = norm(prey.lockedDirX, prey.lockedDirY)
    const bx = prey.x + dir.x * (move.range ?? 2)
    const by = prey.y + dir.y * (move.range ?? 2)
    const d = pointToSegmentDistance(state.player.x, state.player.y, prey.x, prey.y, bx, by)
    if (d <= (move.width ?? 1.2) / 2 + state.player.radius && dist(prey.x, prey.y, state.player.x, state.player.y) <= (move.range ?? 2) + state.player.radius) {
      hurtPlayer(state, move.damage, prey, move.type)
    }
  }
  if (move.selfState === 'airborne' && move.type !== 'dive') {
    /* takeoff already applied */
  }
  finishMove(state, prey, move)
}

function updateReveal(state: RunState): void {
  const spec = revealSpec(state)
  for (const prey of state.prey) {
    prey.revealed = false
    prey.weakPoint = false
    if (!spec) continue
    if (!preyDef(state, prey).traits.stealth) continue
    if (dist(state.player.x, state.player.y, prey.x, prey.y) <= spec.radius) {
      prey.revealed = true
      prey.weakPoint = prey.statuses.invisible > 0 || Boolean(preyDef(state, prey).traits.stealth)
    }
  }
}

function updatePrey(state: RunState, prey: PreyState, dt: number): void {
  if (!prey.alive || prey.devoured) return
  const def = preyDef(state, prey)
  prey.hitFlash = Math.max(0, prey.hitFlash - dt)
  tickStatuses(prey.statuses, dt)
  for (const print of prey.footprints) print.life -= dt
  prey.footprints = prey.footprints.filter((print) => print.life > 0)

  if (prey.statuses.downed > 0) {
    prey.pose = 'down'
    prey.statuses.flipped = Math.max(0, prey.statuses.flipped - dt)
    if (prey.knockdownFromBreak) {
      prey.statuses.downed -= dt
      if (prey.statuses.downed <= 0) {
        prey.statuses.downed = 0
        prey.statuses.flipped = 0
        prey.break = 0
        prey.pose = 'idle'
        prey.cycle = 'idle'
      }
    }
    return
  }

  if (!prey.aggro) {
    if (dist(prey.x, prey.y, state.player.x, state.player.y) <= AGGRO_RANGE) prey.aggro = true
    else return
  }

  if (preyLocked(prey)) {
    prey.pose = prey.statuses.flipped > 0 ? 'flipped' : prey.statuses.staggered > 0 ? 'stun' : 'rooted'
    return
  }

  if (prey.statuses.invisible > 0 && def.traits.stealth?.footprints) {
    prey.footprintTimer -= dt
    if (prey.footprintTimer <= 0) {
      prey.footprints.push({ x: prey.x, y: prey.y, life: state.data.tuning.footprintLife })
      prey.footprintTimer = state.data.tuning.footprintInterval
    }
  }

  if (prey.cycle === 'idle') {
    beginNextMove(state, prey)
    return
  }

  const move = currentMove(state, prey)
  if (!move) {
    if (prey.cycle === 'recovery' || prey.cycle === 'gap') {
      prey.phaseLeft -= dt
      if (prey.phaseLeft <= 0) prey.cycle = 'idle'
      return
    }
    prey.cycle = 'idle'
    return
  }

  if (prey.cycle === 'windup') {
    prey.pose = move.type
    prey.phaseLeft -= dt
    const tel = state.telegraphs.find((item) => item.preyId === prey.id)
    if (tel) tel.remaining = Math.max(0, prey.phaseLeft)
    if (prey.phaseLeft <= 0) {
      prey.cycle = 'active'
      prey.phaseLeft = move.active
      resolveActiveStart(state, prey, move)
    }
    return
  }

  if (prey.cycle === 'active') {
    prey.phaseLeft -= dt
    updateActive(state, prey, move, dt)
    if (prey.phaseLeft <= 0) endActive(state, prey, move)
    return
  }

  if (prey.cycle === 'recovery') {
    prey.pose = 'recover'
    prey.phaseLeft -= dt
    if (prey.phaseLeft <= 0) {
      if (move.gap > 0) enterPhase(prey, 'gap', move.gap)
      else beginNextMove(state, prey)
    }
    return
  }

  if (prey.cycle === 'gap') {
    prey.pose = 'gap'
    prey.phaseLeft -= dt
    const dir = norm(state.player.x - prey.x, state.player.y - prey.y)
    prey.facingX = dir.x
    prey.facingY = dir.y
    if (dist(prey.x, prey.y, state.player.x, state.player.y) > 1.4) {
      prey.x += dir.x * prey.speed * dt
      prey.y += dir.y * prey.speed * dt
    }
    if (move.hideDuringGap) refreshStatus(prey.statuses, 'invisible', Math.max(0.05, prey.phaseLeft))
    else if (move.hideDuringGap === false) prey.statuses.invisible = 0
    const clamped = clampArena(state, prey.x, prey.y, prey.radius)
    prey.x = clamped.x
    prey.y = clamped.y
    if (prey.phaseLeft <= 0) {
      if (move.hideDuringGap) prey.statuses.invisible = 0
      beginNextMove(state, prey)
    }
  }
}

function updatePlayer(state: RunState, dt: number, input: InputFrame): void {
  const p = state.player
  p.invulnerable = Math.max(0, p.invulnerable - dt)
  p.hurtInvulnerable = Math.max(0, p.hurtInvulnerable - dt)
  p.hitFlash = Math.max(0, p.hitFlash - dt)
  p.guardTimer = Math.max(0, p.guardTimer - dt)
  p.parryTimer = Math.max(0, p.parryTimer - dt)
  p.rooted = Math.max(0, p.rooted - dt)
  p.recoveryLock = Math.max(0, p.recoveryLock - dt)
  p.skillCooldowns.head = Math.max(0, p.skillCooldowns.head - dt)
  p.skillCooldowns.back = Math.max(0, p.skillCooldowns.back - dt)
  p.skillCooldowns.tail = Math.max(0, p.skillCooldowns.tail - dt)
  tickStatuses(p.statuses, dt)

  if (input.dodge) tryDodge(state, input)

  if (p.dodgeTimer > 0) {
    const dodge = state.rules.player.dodge
    const speed = dodge.distance / dodge.duration
    p.x += p.dodgeDirX * speed * dt
    p.y += p.dodgeDirY * speed * dt
    p.dodgeTimer = Math.max(0, p.dodgeTimer - dt)
    if (p.dodgeTimer <= 0) p.dodgeCooldown = dodge.cooldown
  } else {
    p.dodgeCooldown = Math.max(0, p.dodgeCooldown - dt)
    const mag = Math.hypot(input.moveX, input.moveY)
    const canMove = p.comboElapsed <= 0 && p.rooted <= 0 && p.recoveryLock <= 0
    if (canMove && mag > 0.15) {
      const dir = norm(input.moveX, input.moveY)
      p.facingX = dir.x
      p.facingY = dir.y
      let speed = state.rules.player.speed + speedAdd(state)
      if (p.guardTimer > 0) speed *= GUARD_MOVE_MUL
      p.x += dir.x * speed * Math.min(1, mag) * dt
      p.y += dir.y * speed * Math.min(1, mag) * dt
    }
  }

  if (p.comboElapsed > 0) {
    const hit = state.rules.player.combo[p.comboIndex - 1]
    const elapsed = (hit?.duration ?? 0.56) - p.comboElapsed
    p.comboElapsed = Math.max(0, p.comboElapsed - dt)
    if (!p.comboHitDone && hit && elapsed + dt >= hit.windup) {
      p.comboHitDone = true
      resolveComboHit(state)
    }
    if (p.comboElapsed <= 0) {
      if (p.comboIndex >= state.rules.player.combo.length) p.comboIndex = 0
      p.comboWindowLeft = state.rules.player.comboReset
    }
  } else if (p.comboWindowLeft > 0) {
    p.comboWindowLeft = Math.max(0, p.comboWindowLeft - dt)
    if (p.comboWindowLeft <= 0) p.comboIndex = 0
  }

  if (p.airborne > 0) {
    p.airborne = Math.max(0, p.airborne - dt)
    if (p.airborne <= 0) landLeap(state)
  }

  if (input.attack) startCombo(state)
  if (input.skillHead) {
    if (skillNeedsFacing(state, 'head')) autoFaceNearest(state)
    useSkill(state, 'head')
  }
  if (input.skillBack) {
    if (skillNeedsFacing(state, 'back')) autoFaceNearest(state)
    useSkill(state, 'back')
  }
  if (input.skillTail) {
    if (skillNeedsFacing(state, 'tail')) autoFaceNearest(state)
    useSkill(state, 'tail')
  }
  if (input.devour) tryDevour(state)

  const clamped = clampArena(state, p.x, p.y, p.radius)
  p.x = clamped.x
  p.y = clamped.y
}

function separateBodies(state: RunState): void {
  const p = state.player
  for (const prey of state.prey) {
    if (!prey.alive || prey.devoured) continue
    let dx = p.x - prey.x
    let dy = p.y - prey.y
    let d = Math.hypot(dx, dy)
    const min = Math.max(p.radius + prey.radius + 0.12, 1.55)
    if (d >= min) continue
    if (d < 1e-5) {
      dx = p.facingX
      dy = p.facingY
      d = 1
    }
    const push = (min - Math.hypot(p.x - prey.x, p.y - prey.y)) / 2
    const nx = dx / d
    const ny = dy / d
    const playerPos = clampArena(state, p.x + nx * push, p.y + ny * push, p.radius)
    const preyPos = clampArena(state, prey.x - nx * push, prey.y - ny * push, prey.radius)
    p.x = playerPos.x
    p.y = playerPos.y
    prey.x = preyPos.x
    prey.y = preyPos.y
  }
}

export function tick(state: RunState, dt: number, input: InputFrame = idleInput): RunState {
  const next = cloneState(state)
  if (next.phase === 'reveal') {
    next.revealLeft -= dt
    if (next.revealLeft <= 0 && next.pendingReveal) {
      next.phase = 'offer'
      next.pendingOffer = {
        partId: next.pendingReveal.partId,
        grade: next.pendingReveal.grade,
        outcome: next.pendingReveal.outcome,
        fusedFrom: next.pendingReveal.fusedFrom,
      }
    }
    return next
  }
  if (next.phase === 'bossWait') {
    next.bossWait -= dt
    if (next.bossWait <= 0) {
      spawnBoss(next)
      next.phase = 'play'
    }
    return next
  }
  if (next.paused || next.phase !== 'play') return next

  if (next.hitstop > 0) {
    const freeze = Math.min(next.hitstop, dt)
    next.hitstop -= freeze
    dt -= freeze
    if (dt <= 1e-6) return next
  }

  next.time += dt
  updatePlayer(next, dt, input)
  updateReveal(next)
  for (const prey of next.prey) updatePrey(next, prey, dt)
  separateBodies(next)
  for (const floater of next.floats) floater.life -= dt
  next.floats = next.floats.filter((floater) => floater.life > 0)
  next.telegraphs = next.telegraphs.filter((tel) => tel.remaining > 0)
  return next
}
