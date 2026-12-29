import { applyDamage } from './damage'
import { assertKnownBehavior, assertKnownEffect, assertKnownMove, scaleStat } from './data'
import { angleBetween, clamp, dist, mulberry32, norm, pointToSegmentDistance, rotate } from './math'
import type {
  ActiveSkillView,
  CreateRunOptions,
  Faction,
  GameData,
  InputFrame,
  MonsterState,
  MoveDef,
  PackSeed,
  PartDef,
  PlayerState,
  RunState,
  StatusInstance,
  StatusSpec,
} from './types'

const rngByRun = new Map<string, () => number>()
let runSerial = 1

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
  let oy = y
  for (const floater of state.floats) {
    if (Math.hypot(floater.x - x, floater.y - oy) < 0.7) oy -= 0.55
  }
  state.floats.push({ id: nid(state, 'f'), x, y: oy, text, color, life: 0.85 })
}

function equippedParts(state: RunState): PartDef[] {
  const parts: PartDef[] = []
  for (const slot of state.rules.skeleton.slots) {
    const id = state.player.slots[slot]
    if (!id) continue
    const part = state.data.partsById[id]
    if (part) parts.push(part)
  }
  return parts
}

function refreshPlayerStats(state: RunState): void {
  const sk = state.rules.skeleton
  let speed = sk.speed
  let attack = sk.attack
  for (const part of equippedParts(state)) {
    if (part.effect.type === 'stat_mod') {
      if (part.effect.stat === 'speed') speed += part.effect.add ?? 0
      else if (part.effect.stat === 'attack') attack += part.effect.add ?? 0
      else throw new Error(`unknown stat_mod stat: ${part.effect.stat}`)
    } else {
      assertKnownEffect(part.effect.type)
    }
  }
  state.player.speed = speed
  state.player.attack = attack
}

function syncSkillHud(state: RunState): void {
  const skill = currentActiveSkill(state)
  state.player.skillCooldown = state.player.skillCooldowns[skill.id] ?? 0
  state.player.skillCooldownMax = skill.cooldown
  state.lastSkillId = skill.id
}

export function currentActiveSkill(state: RunState): ActiveSkillView {
  const headId = state.player.slots.head
  const head = headId ? state.data.partsById[headId] : undefined
  if (head?.kind === 'active') {
    return {
      id: head.id,
      name: head.name,
      cooldown: head.effect.cooldown ?? 0,
      effect: head.effect,
    }
  }
  const fallback = state.rules.skeleton.defaultActive
  return {
    id: fallback.id,
    name: fallback.name,
    cooldown: fallback.effect.cooldown ?? 0,
    effect: fallback.effect,
  }
}

function makePlayer(data: GameData): PlayerState {
  const sk = data.rules.skeleton
  return {
    x: data.tuning.spawn.x,
    y: data.tuning.spawn.y,
    hp: sk.hp,
    maxHp: sk.hp,
    shield: 0,
    shieldTimer: 0,
    dashInvulnerable: 0,
    hitProtect: 0,
    invulnerable: 0,
    speed: sk.speed,
    attack: sk.attack,
    attackTimer: 0,
    facingX: 1,
    facingY: 0,
    lastMoveX: 1,
    lastMoveY: 0,
    slots: { head: null, back: null, tail: null },
    equipHistory: [],
    skillCooldown: 0,
    skillCooldownMax: sk.defaultActive.effect.cooldown ?? 0,
    skillCooldowns: { [sk.defaultActive.id]: 0 },
    passiveTimers: {},
    statuses: [],
    dashTimer: 0,
    dashDuration: 0,
    dashDirX: 1,
    dashDirY: 0,
    dashSpeed: 0,
    dashDamage: 0,
    dashWidth: 0,
    dashHitIds: [],
    dashStartX: data.tuning.spawn.x,
    dashStartY: data.tuning.spawn.y,
    radius: data.tuning.playerRadius,
    hitFlash: 0,
    equipFlash: 0,
  }
}

function scalingFor(state: RunState): { hp: number; attack: number } {
  if (state.mapIndex >= state.rules.mapCount) return { hp: 1, attack: 1 }
  return state.rules.mapScaling[state.mapIndex] ?? { hp: 1, attack: 1 }
}

function scaleMoves(moves: MoveDef[], attackMul: number): MoveDef[] {
  return moves.map((move) => ({
    ...move,
    damage: scaleStat(move.damage, attackMul),
    status: move.status ? { ...move.status } : undefined,
  }))
}

function baseMonster(partial: Partial<MonsterState> & Pick<MonsterState, 'id' | 'defId' | 'name' | 'color' | 'role' | 'packId' | 'x' | 'y' | 'hp' | 'maxHp' | 'speed' | 'attack' | 'radius' | 'behavior' | 'contactRange' | 'moves' | 'essencePerKill' | 'clueVisual' | 'spawnOrder'>): MonsterState {
  return {
    alive: true,
    contactTimer: 0,
    hopTimer: 0,
    hopAir: 0,
    hopTargetX: partial.x,
    hopTargetY: partial.y,
    swoopTimer: 0,
    swoopSign: 1,
    spitTimer: 0,
    firstMoveDelay: 0,
    recoverTimer: 0,
    nextMoveIndex: 0,
    moveCooldowns: partial.moves.map(() => 0),
    windupLeft: 0,
    activeMove: -1,
    lockedX: 0,
    lockedY: 0,
    lockedDirX: 1,
    lockedDirY: 0,
    chargeLeft: 0,
    chargeSpeed: 0,
    chargeWidth: 0,
    chargeDamage: 0,
    chargeHit: false,
    forcedMove: null,
    statuses: [],
    hitFlash: 0,
    looted: false,
    ...partial,
  }
}

function spawnSmall(
  state: RunState,
  packId: number,
  monsterId: string,
  x: number,
  y: number,
  clueVisual: boolean,
): MonsterState {
  const def = state.data.monstersById[monsterId]
  if (!def) throw new Error(`unknown monster ${monsterId}`)
  assertKnownBehavior(def.behavior)
  const scale = scalingFor(state)
  const radius = state.data.tuning.smallRadius * (clueVisual ? state.data.tuning.clueScale : 1)
  return baseMonster({
    id: nid(state, 'm'),
    defId: def.id,
    name: def.name,
    color: def.color,
    role: 'small',
    packId,
    x,
    y,
    hp: scaleStat(def.hp, scale.hp),
    maxHp: scaleStat(def.hp, scale.hp),
    speed: def.speed,
    attack: scaleStat(def.attack, scale.attack),
    radius,
    behavior: def.behavior,
    contactRange: state.data.tuning.smallContactRange,
    moves: [],
    essencePerKill: def.essencePerKill,
    clueVisual,
    spawnOrder: state.nextId,
  })
}

function spawnLeader(state: RunState, packId: number, monsterId: string, x: number, y: number): MonsterState {
  const def = state.data.monstersById[monsterId]
  if (!def) throw new Error(`unknown monster ${monsterId}`)
  const scale = scalingFor(state)
  for (const move of def.leader.moves) assertKnownMove(move.type)
  const monster = baseMonster({
    id: nid(state, 'L'),
    defId: def.id,
    name: def.leader.name,
    color: def.color,
    role: 'leader',
    packId,
    x,
    y,
    hp: scaleStat(def.leader.hp, scale.hp),
    maxHp: scaleStat(def.leader.hp, scale.hp),
    speed: def.leader.speed,
    attack: scaleStat(def.leader.attack, scale.attack),
    radius: state.data.tuning.leaderRadius,
    behavior: 'chase',
    contactRange: state.data.tuning.leaderContactRange,
    moves: scaleMoves(def.leader.moves, scale.attack),
    essencePerKill: 0,
    clueVisual: false,
    spawnOrder: state.nextId,
  })
  monster.firstMoveDelay = state.data.tuning.firstMoveDelay
  return monster
}

function spawnBoss(state: RunState): MonsterState {
  const boss = state.data.boss
  for (const move of boss.moves) assertKnownMove(move.type)
  const pos = state.data.tuning.bossPos
  const monster = baseMonster({
    id: nid(state, 'B'),
    defId: 'boss',
    name: boss.name,
    color: '#c9a227',
    role: 'boss',
    packId: -1,
    x: pos.x,
    y: pos.y,
    hp: boss.hp,
    maxHp: boss.hp,
    speed: boss.speed,
    attack: boss.attack,
    radius: state.data.tuning.bossRadius,
    behavior: 'chase',
    contactRange: state.data.tuning.bossContactRange,
    moves: boss.moves.map((move) => ({ ...move, status: move.status ? { ...move.status } : undefined })),
    essencePerKill: 0,
    clueVisual: false,
    spawnOrder: state.nextId,
  })
  monster.firstMoveDelay = state.data.tuning.firstMoveDelay
  return monster
}

function randomPacks(state: RunState, rng: () => number): PackSeed[] {
  const ids = state.data.monsters.map((m) => m.id)
  const seeds: PackSeed[] = []
  for (let i = 0; i < state.rules.packsPerMap; i++) {
    seeds.push({
      monsterId: ids[Math.floor(rng() * ids.length)] ?? ids[0]!,
      clue: rng() < state.rules.clueChance,
    })
  }
  return seeds
}

function activatePassives(state: RunState): void {
  for (const part of equippedParts(state)) {
    if (part.kind !== 'passive') continue
    if (part.effect.type === 'shield') {
      state.player.shield = Math.max(state.player.shield, part.effect.amount ?? 0)
      if ((part.effect.duration ?? 0) > 0) state.player.shieldTimer = part.effect.duration ?? 0
      state.player.passiveTimers[part.id] = part.effect.interval ?? 0
    } else if (part.effect.type === 'aoe' && part.effect.interval) {
      state.player.passiveTimers[part.id] = 0
    }
  }
}

function buildMap(state: RunState, seedPacks?: PackSeed[]): void {
  const tuning = state.data.tuning
  state.projectiles = []
  state.zones = []
  state.telegraphs = []
  state.orbs = []
  state.floats = []
  state.wantsLeave = false
  state.packsCleared = 0
  state.exitOpen = false
  state.monsters = []
  state.packs = []

  if (state.mapIndex >= state.rules.mapCount) {
    state.mapWidth = tuning.bossMapWidth
    state.mapHeight = tuning.bossMapHeight
    state.player.x = tuning.bossSpawn.x
    state.player.y = tuning.bossSpawn.y
    state.exit = { x: -99, y: -99 }
    state.exitOpen = false
    state.monsters.push(spawnBoss(state))
    activatePassives(state)
    return
  }

  state.mapWidth = tuning.mapWidth
  state.mapHeight = tuning.mapHeight
  state.player.x = tuning.spawn.x
  state.player.y = tuning.spawn.y
  state.exit = { ...tuning.exit }

  const rng = rngOf(state)
  const seeds = seedPacks ?? randomPacks(state, rng)
  if (seeds.length !== state.rules.packsPerMap) {
    throw new Error('seedPacks length must equal packsPerMap')
  }

  seeds.forEach((seed, i) => {
    const center = tuning.packCenters[i]!
    const def = state.data.monstersById[seed.monsterId]
    if (!def) throw new Error(`unknown monster ${seed.monsterId}`)
    const clueKind: 'none' | 'large' | 'nest' = seed.clue ? (rng() < 0.5 ? 'large' : 'nest') : 'none'
    state.packs.push({
      id: i,
      monsterId: seed.monsterId,
      clue: seed.clue,
      clueKind,
      x: center.x,
      y: center.y,
      activated: false,
      cleared: false,
      retreated: false,
      leaderRolled: false,
    })
    for (let n = 0; n < def.packSize; n++) {
      const ang = (Math.PI * 2 * n) / def.packSize
      const x = center.x + Math.cos(ang) * tuning.packSpread
      const y = center.y + Math.sin(ang) * tuning.packSpread
      state.monsters.push(spawnSmall(state, i, seed.monsterId, x, y, clueKind === 'large' && n === 0))
    }
  })
  activatePassives(state)
}

export function createRun(data: GameData, options: CreateRunOptions = {}): RunState {
  const runId = `run-${runSerial++}`
  const rng = options.rng ?? mulberry32(options.seed ?? Date.now() >>> 0)
  rngByRun.set(runId, rng)
  const essence: Record<string, number> = {}
  for (const monster of data.monsters) essence[monster.id] = 0

  const state: RunState = {
    runId,
    phase: 'play',
    paused: false,
    time: 0,
    mapIndex: 0,
    rules: data.rules,
    data,
    player: makePlayer(data),
    monsters: [],
    packs: [],
    packsCleared: 0,
    exitOpen: false,
    exit: { ...data.tuning.exit },
    essence,
    pendingOffer: null,
    offerQueue: [],
    notice: null,
    noticeSeq: 0,
    projectiles: [],
    zones: [],
    telegraphs: [],
    orbs: [],
    floats: [],
    wantsLeave: false,
    nextId: 1,
    mapWidth: data.tuning.mapWidth,
    mapHeight: data.tuning.mapHeight,
    lastSkillId: data.rules.skeleton.defaultActive.id,
  }
  refreshPlayerStats(state)
  syncSkillHud(state)
  buildMap(state, options.seedPacks)
  return state
}

function engagedPackCount(state: RunState): number {
  return state.packs.filter((pack) => pack.activated).length
}

function packIsEngaged(state: RunState, packId: number): boolean {
  if (packId < 0) return true
  return !!state.packs[packId]?.activated
}

function retreatOtherPacks(state: RunState): boolean {
  if (state.mapIndex >= state.rules.mapCount) return false
  if (engagedPackCount(state) < state.rules.packsToClear && state.packsCleared < state.rules.packsToClear) return false
  let retreatedAny = false
  for (const pack of state.packs) {
    if (pack.cleared || pack.activated || pack.retreated) continue
    pack.retreated = true
    pack.activated = false
    retreatedAny = true
    for (const monster of state.monsters) {
      if (monster.packId !== pack.id || !monster.alive) continue
      monster.alive = false
      monster.hp = 0
      monster.looted = true
      monster.statuses = []
    }
  }
  return retreatedAny
}

function announceRetreat(state: RunState): void {
  state.notice = '其余怪堆已撤离'
  state.noticeSeq += 1
}

function isEquippedDuplicate(state: RunState, partId: string): boolean {
  const part = state.data.partsById[partId]
  if (!part) return false
  return state.player.slots[part.slot] === part.id
}

function noteDuplicate(state: RunState, partId: string): void {
  const part = state.data.partsById[partId]
  state.notice = part ? `已有${part.name}` : '已有相同部位'
  state.noticeSeq += 1
}

function presentOffer(state: RunState, partId: string): boolean {
  if (!state.data.partsById[partId]) throw new Error(`unknown part ${partId}`)
  if (isEquippedDuplicate(state, partId)) {
    noteDuplicate(state, partId)
    return false
  }
  state.pendingOffer = { partId }
  state.paused = true
  state.phase = 'offer'
  return true
}

function queueOffer(state: RunState, partId: string): void {
  if (!state.data.partsById[partId]) throw new Error(`unknown part ${partId}`)
  if (state.pendingOffer) state.offerQueue.push(partId)
  else presentOffer(state, partId)
}

function resumeAfterOffer(state: RunState): void {
  state.pendingOffer = null
  while (state.offerQueue.length > 0) {
    const partId = state.offerQueue.shift()!
    if (presentOffer(state, partId)) return
  }
  state.paused = false
  state.phase = state.player.hp <= 0 ? 'defeat' : 'play'
}

function checkEssenceThresholds(state: RunState): void {
  const threshold = state.rules.essenceThreshold
  for (const monster of state.data.monsters) {
    const count = state.essence[monster.id] ?? 0
    if (count >= threshold) {
      state.essence[monster.id] = 0
      queueOffer(state, monster.smallPartId)
    }
  }
}

function grantEssence(state: RunState, monster: MonsterState): void {
  if (!packIsEngaged(state, monster.packId)) return
  const amount = monster.essencePerKill
  if (amount <= 0) return
  state.essence[monster.defId] = (state.essence[monster.defId] ?? 0) + amount
  const def = state.data.monstersById[monster.defId]
  for (let i = 0; i < amount; i++) {
    state.orbs.push({
      id: nid(state, 'o'),
      x: monster.x,
      y: monster.y,
      monsterId: monster.defId,
      color: def?.color ?? '#fff',
      delay: state.data.tuning.essenceOrbDelay * i,
    })
  }
}

function livingEnemies(state: RunState): MonsterState[] {
  return state.monsters.filter((m) => m.alive && m.hp > 0 && packIsEngaged(state, m.packId))
}

function applyStatus(target: { statuses: StatusInstance[] }, spec: StatusSpec, source: Faction): void {
  const existing = target.statuses.find((s) => s.type === spec.type && s.source === source)
  if (existing) {
    existing.damage = Math.max(existing.damage, spec.damage)
    existing.remaining = Math.max(existing.remaining, spec.duration)
    return
  }
  target.statuses.push({
    type: spec.type,
    damage: spec.damage,
    interval: spec.interval,
    remaining: spec.duration,
    tickTimer: spec.interval,
    source,
  })
}

function syncInvuln(state: RunState): void {
  state.player.invulnerable = Math.max(state.player.dashInvulnerable, state.player.hitProtect)
}

function hurtPlayer(
  state: RunState,
  amount: number,
  source: 'direct' | 'dot',
  attacker?: MonsterState | null,
): boolean {
  const result = applyDamage(state.player, amount, source)
  if (result.blocked || result.dealt <= 0) return false
  if (source === 'direct') {
    state.player.hitProtect = state.data.tuning.playerIFrames
    syncInvuln(state)
  }
  state.player.hitFlash = state.data.tuning.hitFlash
  addFloat(state, state.player.x, state.player.y - 0.6, `-${result.dealt}`, '#ff6b6b')
  if (source === 'direct' && attacker?.alive) {
    const thorns = equippedParts(state).find((p) => p.effect.type === 'thorns')
    if (thorns) hurtEnemy(state, attacker, thorns.effect.damage ?? 0)
  }
  return true
}

function hurtEnemy(state: RunState, enemy: MonsterState, amount: number): void {
  if (!enemy.alive) return
  if (!packIsEngaged(state, enemy.packId)) return
  const dummy = { hp: enemy.hp, shield: 0, dashInvulnerable: 0, hitProtect: 0 }
  const result = applyDamage(dummy, amount, 'direct')
  enemy.hp = dummy.hp
  if (result.dealt > 0) {
    enemy.hitFlash = state.data.tuning.hitFlash
    addFloat(state, enemy.x, enemy.y - 0.5, `-${result.dealt}`, '#ffe08a')
  }
  if (enemy.hp <= 0) {
    enemy.alive = false
    enemy.statuses = []
  }
}

function clampToMap(state: RunState, x: number, y: number, radius: number): { x: number; y: number } {
  const pad = state.data.tuning.wallPadding + radius
  return {
    x: clamp(x, pad, state.mapWidth - pad),
    y: clamp(y, pad, state.mapHeight - pad),
  }
}

function nearestEnemy(state: RunState, range: number): MonsterState | null {
  let nearest: MonsterState | null = null
  let nearestD = Infinity
  for (const enemy of livingEnemies(state)) {
    const d = dist(state.player.x, state.player.y, enemy.x, enemy.y)
    if (d > range) continue
    if (!nearest || d < nearestD - 1e-8 || (Math.abs(d - nearestD) <= 1e-8 && enemy.spawnOrder < nearest.spawnOrder)) {
      nearest = enemy
      nearestD = d
    }
  }
  return nearest
}

function skillDirection(state: RunState, input: InputFrame): { x: number; y: number } {
  if (Math.hypot(input.moveX, input.moveY) > 0.01) return norm(input.moveX, input.moveY)
  const aimed = nearestEnemy(state, state.data.tuning.skillAimRange)
  if (aimed) return norm(aimed.x - state.player.x, aimed.y - state.player.y)
  if (Math.hypot(state.player.facingX, state.player.facingY) > 0.01) {
    return norm(state.player.facingX, state.player.facingY)
  }
  return { x: 1, y: 0 }
}

function fireAoe(state: RunState, radius: number, damage: number, status?: StatusSpec): boolean {
  let hit = false
  for (const enemy of livingEnemies(state)) {
    const pack = state.packs[enemy.packId]
    if (enemy.role === 'small' && pack && !pack.activated) continue
    if (dist(enemy.x, enemy.y, state.player.x, state.player.y) <= radius) {
      hurtEnemy(state, enemy, damage)
      if (status && enemy.alive) applyStatus(enemy, status, 'player')
      hit = true
    }
  }
  return hit
}

function castActive(state: RunState, input: InputFrame): void {
  const skill = currentActiveSkill(state)
  if ((state.player.skillCooldowns[skill.id] ?? 0) > 0) return
  const effect = skill.effect
  assertKnownEffect(effect.type)
  const dir = skillDirection(state, input)
  state.player.facingX = dir.x
  state.player.facingY = dir.y

  if (effect.type === 'dash') {
    const duration = effect.duration ?? 0.15
    const distance = effect.distance ?? 3
    state.player.dashDuration = duration
    state.player.dashTimer = duration
    state.player.dashDirX = dir.x
    state.player.dashDirY = dir.y
    state.player.dashSpeed = duration > 0 ? distance / duration : 0
    state.player.dashDamage = effect.damage ?? 0
    state.player.dashWidth = effect.width ?? 0
    state.player.dashHitIds = []
    state.player.dashStartX = state.player.x
    state.player.dashStartY = state.player.y
    state.player.dashInvulnerable = Math.max(state.player.dashInvulnerable, effect.invulnerable ?? 0)
    syncInvuln(state)
  } else if (effect.type === 'aoe') {
    fireAoe(state, effect.radius ?? 0, effect.damage ?? 0, effect.status)
  } else if (effect.type === 'cone') {
    const range = effect.range ?? 0
    const angle = effect.angle ?? 0
    for (const enemy of livingEnemies(state)) {
      const dx = enemy.x - state.player.x
      const dy = enemy.y - state.player.y
      const d = Math.hypot(dx, dy)
      if (d <= range && (d < 0.001 || angleBetween(dir.x, dir.y, dx, dy) <= angle / 2)) {
        hurtEnemy(state, enemy, effect.damage ?? 0)
        if (effect.status && enemy.alive) applyStatus(enemy, effect.status, 'player')
      }
    }
  } else {
    throw new Error(`unknown effect type: ${effect.type}`)
  }

  state.player.skillCooldowns[skill.id] = skill.cooldown
  syncSkillHud(state)
}

function updatePassives(state: RunState, dt: number): void {
  for (const part of equippedParts(state)) {
    if (part.kind !== 'passive') continue
    if (part.effect.type === 'shield') {
      const interval = part.effect.interval ?? 0
      state.player.passiveTimers[part.id] = (state.player.passiveTimers[part.id] ?? interval) - dt
      if ((state.player.passiveTimers[part.id] ?? 0) <= 0) {
        state.player.shield = Math.max(state.player.shield, part.effect.amount ?? 0)
        if ((part.effect.duration ?? 0) > 0) state.player.shieldTimer = part.effect.duration ?? 0
        state.player.passiveTimers[part.id] = interval
      }
    } else if (part.effect.type === 'aoe' && part.effect.interval) {
      const interval = part.effect.interval
      const ready = (state.player.passiveTimers[part.id] ?? 0) <= 0
      if (ready) {
        const fired = fireAoe(state, part.effect.radius ?? 0, part.effect.damage ?? 0, part.effect.status)
        if (fired) state.player.passiveTimers[part.id] = interval
      } else {
        state.player.passiveTimers[part.id] = (state.player.passiveTimers[part.id] ?? 0) - dt
      }
    } else if (part.effect.type !== 'stat_mod' && part.effect.type !== 'thorns') {
      assertKnownEffect(part.effect.type)
    }
  }
}

function updatePlayer(state: RunState, dt: number, input: InputFrame): void {
  const p = state.player
  p.dashInvulnerable = Math.max(0, p.dashInvulnerable - dt)
  p.hitProtect = Math.max(0, p.hitProtect - dt)
  syncInvuln(state)
  p.hitFlash = Math.max(0, p.hitFlash - dt)
  p.equipFlash = Math.max(0, p.equipFlash - dt)
  for (const id of Object.keys(p.skillCooldowns)) {
    p.skillCooldowns[id] = Math.max(0, (p.skillCooldowns[id] ?? 0) - dt)
  }
  if (p.shieldTimer > 0) {
    p.shieldTimer -= dt
    if (p.shieldTimer <= 0) {
      p.shieldTimer = 0
      p.shield = 0
    }
  }

  if (input.skill) castActive(state, input)
  updatePassives(state, dt)

  if (p.dashTimer > 0) {
    const step = p.dashSpeed * dt
    const next = clampToMap(state, p.x + p.dashDirX * step, p.y + p.dashDirY * step, p.radius)
    const blocked = dist(p.x, p.y, next.x, next.y) < step - 1e-6
    p.x = next.x
    p.y = next.y
    p.dashTimer -= dt
    if (p.dashDamage > 0) {
      for (const enemy of livingEnemies(state)) {
        if (p.dashHitIds.includes(enemy.id)) continue
        const d = pointToSegmentDistance(enemy.x, enemy.y, p.dashStartX, p.dashStartY, p.x, p.y)
        if (d <= p.dashWidth / 2) {
          p.dashHitIds.push(enemy.id)
          hurtEnemy(state, enemy, p.dashDamage)
        }
      }
    }
    if (blocked || p.dashTimer <= 0) {
      p.dashTimer = 0
      if (blocked) p.dashInvulnerable = 0
      syncInvuln(state)
    }
    syncSkillHud(state)
    return
  }

  const mag = Math.hypot(input.moveX, input.moveY)
  if (mag > 0.01) {
    const dir = norm(input.moveX, input.moveY)
    p.lastMoveX = dir.x
    p.lastMoveY = dir.y
    p.facingX = dir.x
    p.facingY = dir.y
    const next = clampToMap(state, p.x + dir.x * p.speed * dt, p.y + dir.y * p.speed * dt, p.radius)
    p.x = next.x
    p.y = next.y
  } else {
    const aimed = nearestEnemy(state, state.rules.skeleton.attackRange)
    if (aimed) {
      const dir = norm(aimed.x - p.x, aimed.y - p.y)
      p.facingX = dir.x
      p.facingY = dir.y
    }
  }

  p.attackTimer = Math.max(0, p.attackTimer - dt)
  const target = nearestEnemy(state, state.rules.skeleton.attackRange)
  if (target && p.attackTimer <= 0) {
    hurtEnemy(state, target, p.attack)
    p.attackTimer = state.rules.skeleton.attackInterval
  }
  syncSkillHud(state)
}

function separateBodies(state: RunState): void {
  const units = state.monsters.filter((m) => m.alive)
  for (let i = 0; i < units.length; i++) {
    const a = units[i]!
    const minPlayer = state.player.radius + a.radius
    const pd = dist(a.x, a.y, state.player.x, state.player.y)
    if (pd < minPlayer) {
      const dir = pd < 1e-4 ? { x: 1, y: 0 } : norm(a.x - state.player.x, a.y - state.player.y)
      const push = (minPlayer - pd) * 0.94
      const next = clampToMap(state, a.x + dir.x * push, a.y + dir.y * push, a.radius)
      a.x = next.x
      a.y = next.y
    }
    for (let j = i + 1; j < units.length; j++) {
      const b = units[j]!
      const minD = (a.radius + b.radius) * 0.92
      const d = dist(a.x, a.y, b.x, b.y)
      if (d >= minD) continue
      const dir = d < 1e-4 ? { x: 1, y: 0 } : norm(a.x - b.x, a.y - b.y)
      const push = (minD - d) * 0.5
      const na = clampToMap(state, a.x + dir.x * push, a.y + dir.y * push, a.radius)
      const nb = clampToMap(state, b.x - dir.x * push, b.y - dir.y * push, b.radius)
      a.x = na.x
      a.y = na.y
      b.x = nb.x
      b.y = nb.y
    }
  }
}

function moveToward(state: RunState, m: MonsterState, tx: number, ty: number, dt: number, speed = m.speed): void {
  const dir = norm(tx - m.x, ty - m.y)
  const next = clampToMap(state, m.x + dir.x * speed * dt, m.y + dir.y * speed * dt, m.radius)
  m.x = next.x
  m.y = next.y
}

function tryContact(state: RunState, m: MonsterState): boolean {
  if (m.contactTimer > 0) return false
  if (dist(m.x, m.y, state.player.x, state.player.y) > m.contactRange) return false
  hurtPlayer(state, m.attack, 'direct', m)
  m.contactTimer = state.data.tuning.contactInterval
  return true
}

function updateSmall(state: RunState, m: MonsterState, dt: number): void {
  const pack = state.packs[m.packId]
  if (!pack?.activated) return
  assertKnownBehavior(m.behavior)
  m.contactTimer = Math.max(0, m.contactTimer - dt)
  const px = state.player.x
  const py = state.player.y
  const d = dist(m.x, m.y, px, py)
  const t = state.data.tuning

  if (m.behavior === 'chase') {
    moveToward(state, m, px, py, dt)
    tryContact(state, m)
  } else if (m.behavior === 'hop') {
    if (m.hopAir > 0) {
      m.hopAir -= dt
      const remain = dist(m.x, m.y, m.hopTargetX, m.hopTargetY)
      const step = ((m.speed * t.hopInterval) / t.hopAirTime) * dt
      if (remain > 0) {
        const dir = norm(m.hopTargetX - m.x, m.hopTargetY - m.y)
        const travel = Math.min(step, remain)
        m.x += dir.x * travel
        m.y += dir.y * travel
      }
      const clamped = clampToMap(state, m.x, m.y, m.radius)
      m.x = clamped.x
      m.y = clamped.y
      if (m.hopAir <= 0) {
        m.hopAir = 0
        tryContact(state, m)
      }
    } else {
      m.hopTimer -= dt
      if (m.hopTimer <= 0) {
        m.hopTimer = t.hopInterval
        const maxHop = m.speed * t.hopInterval
        const hop = Math.min(maxHop, d)
        const dir = d < 1e-6 ? { x: 0, y: 0 } : norm(px - m.x, py - m.y)
        m.hopTargetX = m.x + dir.x * hop
        m.hopTargetY = m.y + dir.y * hop
        m.hopAir = t.hopAirTime
      }
    }
  } else if (m.behavior === 'swoop') {
    if (d <= t.swoopCloseRange) {
      moveToward(state, m, px, py, dt)
    } else {
      m.swoopTimer -= dt
      if (m.swoopTimer <= 0) {
        m.swoopTimer = t.swoopPeriod
        m.swoopSign *= -1
      }
      const dir = norm(px - m.x, py - m.y)
      const swung = rotate(dir.x, dir.y, t.swoopAngleDeg * m.swoopSign)
      const next = clampToMap(state, m.x + swung.x * m.speed * dt, m.y + swung.y * m.speed * dt, m.radius)
      m.x = next.x
      m.y = next.y
    }
    tryContact(state, m)
  } else if (m.behavior === 'spit') {
    if (d > t.spitApproachRange) moveToward(state, m, px, py, dt)
    else if (d < t.spitRetreatRange) moveToward(state, m, m.x - (px - m.x), m.y - (py - m.y), dt)
    m.spitTimer -= dt
    if (m.spitTimer <= 0) {
      m.spitTimer = t.spitInterval
      const dir = norm(px - m.x, py - m.y)
      state.projectiles.push({
        id: nid(state, 'p'),
        x: m.x,
        y: m.y,
        vx: dir.x * t.spitProjectileSpeed,
        vy: dir.y * t.spitProjectileSpeed,
        radius: t.spitProjectileRadius,
        damage: m.attack,
        rangeLeft: t.spitProjectileRange,
        from: 'enemy',
        ownerId: m.id,
      })
    }
    tryContact(state, m)
  } else {
    throw new Error(`unknown behavior type: ${m.behavior}`)
  }
}

function moveRange(move: MoveDef): number {
  if (move.type === 'slam') return move.radius ?? 0
  if (move.type === 'charge') return move.distance ?? 0
  if (move.type === 'projectile' || move.type === 'cone' || move.type === 'zone') return move.range ?? 0
  throw new Error(`unknown move type: ${move.type}`)
}

function startMove(state: RunState, m: MonsterState, index: number): void {
  const move = m.moves[index]
  if (!move) return
  assertKnownMove(move.type)
  m.activeMove = index
  m.windupLeft = move.windup
  m.moveCooldowns[index] = move.cooldown
  m.nextMoveIndex = (index + 1) % m.moves.length
  const dir = norm(state.player.x - m.x, state.player.y - m.y)
  m.lockedDirX = dir.x
  m.lockedDirY = dir.y
  m.lockedX = move.type === 'zone' ? state.player.x : m.x
  m.lockedY = move.type === 'zone' ? state.player.y : m.y

  const telegraphBase = {
    id: nid(state, 't'),
    x: m.lockedX,
    y: m.lockedY,
    dirX: dir.x,
    dirY: dir.y,
    remaining: move.windup,
    max: move.windup,
    damage: move.damage,
  }
  if (move.type === 'slam' || move.type === 'zone') {
    state.telegraphs.push({
      ...telegraphBase,
      kind: 'circle',
      radius: move.radius ?? 1,
      length: 0,
      width: 0,
      angle: 0,
    })
  } else if (move.type === 'charge') {
    state.telegraphs.push({
      ...telegraphBase,
      kind: 'line',
      x: m.x,
      y: m.y,
      radius: 0,
      length: move.distance ?? 0,
      width: move.width ?? 1,
      angle: 0,
    })
  } else if (move.type === 'projectile') {
    const count = move.count ?? 1
    const spread = move.spread ?? 0
    const base = Math.atan2(dir.y, dir.x)
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : -((count - 1) * spread) / 2 + i * spread
      const ang = base + (offset * Math.PI) / 180
      state.telegraphs.push({
        ...telegraphBase,
        kind: 'projectile',
        x: m.x,
        y: m.y,
        dirX: Math.cos(ang),
        dirY: Math.sin(ang),
        radius: 0,
        length: move.range ?? 6,
        width: 0.18,
        angle: 0,
      })
    }
  } else if (move.type === 'cone') {
    state.telegraphs.push({
      ...telegraphBase,
      kind: 'cone',
      x: m.x,
      y: m.y,
      radius: move.range ?? 1,
      length: move.range ?? 1,
      width: 0,
      angle: move.angle ?? 45,
    })
  }
}

function beginRecover(state: RunState, m: MonsterState): void {
  m.recoverTimer = state.data.tuning.moveRecover
  m.activeMove = -1
  m.windupLeft = 0
}

function executeMove(state: RunState, m: MonsterState): void {
  const move = m.moves[m.activeMove]
  if (!move) {
    m.activeMove = -1
    return
  }
  assertKnownMove(move.type)
  if (move.type === 'slam') {
    if (dist(state.player.x, state.player.y, m.x, m.y) <= (move.radius ?? 0)) {
      hurtPlayer(state, move.damage, 'direct', m)
    }
    beginRecover(state, m)
  } else if (move.type === 'charge') {
    m.chargeLeft = move.distance ?? 0
    m.chargeSpeed = move.speed ?? 10
    m.chargeWidth = move.width ?? 1
    m.chargeDamage = move.damage
    m.chargeHit = false
    m.windupLeft = 0
  } else if (move.type === 'projectile') {
    const count = move.count ?? 1
    const spread = move.spread ?? 0
    const base = Math.atan2(m.lockedDirY, m.lockedDirX)
    for (let i = 0; i < count; i++) {
      const offset = count === 1 ? 0 : -((count - 1) * spread) / 2 + i * spread
      const ang = base + (offset * Math.PI) / 180
      const speed = move.speed ?? 6
      state.projectiles.push({
        id: nid(state, 'p'),
        x: m.x,
        y: m.y,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        radius: move.radius ?? 0.3,
        damage: move.damage,
        rangeLeft: move.range ?? 8,
        status: move.status,
        from: 'enemy',
        ownerId: m.id,
      })
    }
    beginRecover(state, m)
  } else if (move.type === 'cone') {
    const dx = state.player.x - m.x
    const dy = state.player.y - m.y
    const d = Math.hypot(dx, dy)
    if (d <= (move.range ?? 0) && (d < 0.001 || angleBetween(m.lockedDirX, m.lockedDirY, dx, dy) <= (move.angle ?? 0) / 2)) {
      const hit = hurtPlayer(state, move.damage, 'direct', m)
      if (hit && move.status) applyStatus(state.player, move.status, 'enemy')
    }
    beginRecover(state, m)
  } else if (move.type === 'zone') {
    state.zones.push({
      id: nid(state, 'z'),
      x: m.lockedX,
      y: m.lockedY,
      radius: move.radius ?? 1,
      damage: move.damage,
      remaining: move.duration ?? 1,
      duration: move.duration ?? 1,
      tickInterval: move.tickInterval ?? 1,
      tickTimer: move.tickInterval ?? 1,
      elapsed: 0,
      ownerId: m.id,
      status: move.status,
    })
    if (dist(state.player.x, state.player.y, m.lockedX, m.lockedY) <= (move.radius ?? 1)) {
      const hit = hurtPlayer(state, move.damage, 'direct', null)
      if (hit && move.status) applyStatus(state.player, move.status, 'enemy')
    }
    beginRecover(state, m)
  } else {
    throw new Error(`unknown move type: ${move.type}`)
  }
}

function updateCaster(state: RunState, m: MonsterState, dt: number): void {
  m.contactTimer = Math.max(0, m.contactTimer - dt)
  for (let i = 0; i < m.moveCooldowns.length; i++) {
    m.moveCooldowns[i] = Math.max(0, (m.moveCooldowns[i] ?? 0) - dt)
  }
  m.firstMoveDelay = Math.max(0, m.firstMoveDelay - dt)

  if (m.forcedMove) {
    const idx = m.moves.findIndex((mv) => mv.type === m.forcedMove)
    if (idx >= 0 && m.activeMove < 0 && m.chargeLeft <= 0 && m.windupLeft <= 0) {
      startMove(state, m, idx)
    }
    m.forcedMove = null
  }

  if (m.windupLeft > 0) {
    m.windupLeft -= dt
    if (m.windupLeft <= 0) executeMove(state, m)
    return
  }

  if (m.chargeLeft > 0) {
    const step = Math.min(m.chargeLeft, m.chargeSpeed * dt)
    const next = clampToMap(state, m.x + m.lockedDirX * step, m.y + m.lockedDirY * step, m.radius)
    const traveled = dist(m.x, m.y, next.x, next.y)
    const fromX = m.x
    const fromY = m.y
    m.x = next.x
    m.y = next.y
    m.chargeLeft -= traveled
    if (!m.chargeHit) {
      const pathDist = pointToSegmentDistance(state.player.x, state.player.y, fromX, fromY, m.x, m.y)
      if (pathDist <= m.chargeWidth / 2) {
        hurtPlayer(state, m.chargeDamage, 'direct', m)
        m.chargeHit = true
      }
    }
    if (traveled < step - 1e-6) m.chargeLeft = 0
    if (m.chargeLeft <= 0) beginRecover(state, m)
    return
  }

  if (m.recoverTimer > 0) {
    m.recoverTimer -= dt
    return
  }

  if (m.firstMoveDelay <= 0 && m.moves.length > 0) {
    const d = dist(m.x, m.y, state.player.x, state.player.y)
    for (let n = 0; n < m.moves.length; n++) {
      const i = (m.nextMoveIndex + n) % m.moves.length
      const move = m.moves[i]!
      if ((m.moveCooldowns[i] ?? 0) > 0) continue
      if (d <= moveRange(move)) {
        startMove(state, m, i)
        return
      }
    }
  }

  moveToward(state, m, state.player.x, state.player.y, dt)
  tryContact(state, m)
}

function ownerOf(state: RunState, id: string | null): MonsterState | null {
  if (!id) return null
  return state.monsters.find((m) => m.id === id) ?? null
}

function updateProjectiles(state: RunState, dt: number): void {
  const keep = []
  for (const shot of state.projectiles) {
    const step = Math.hypot(shot.vx, shot.vy) * dt
    shot.x += shot.vx * dt
    shot.y += shot.vy * dt
    shot.rangeLeft -= step
    let dead = shot.rangeLeft <= 0
    if (!dead && shot.from === 'enemy') {
      if (dist(shot.x, shot.y, state.player.x, state.player.y) <= shot.radius + state.player.radius) {
        const hit = hurtPlayer(state, shot.damage, 'direct', ownerOf(state, shot.ownerId))
        if (hit && shot.status) applyStatus(state.player, shot.status, 'enemy')
        dead = true
      }
    }
    if (!dead) keep.push(shot)
  }
  state.projectiles = keep
}

function updateZones(state: RunState, dt: number): void {
  const keep = []
  for (const zone of state.zones) {
    const owner = ownerOf(state, zone.ownerId)
    if (owner && !owner.alive) continue
    zone.elapsed += dt
    zone.remaining = zone.duration - zone.elapsed
    zone.tickTimer -= dt
    while (zone.tickTimer <= 1e-8 && zone.elapsed < zone.duration - 1e-8) {
      if (dist(state.player.x, state.player.y, zone.x, zone.y) <= zone.radius) {
        const hit = hurtPlayer(state, zone.damage, 'direct', null)
        if (hit && zone.status) applyStatus(state.player, zone.status, 'enemy')
      }
      zone.tickTimer += zone.tickInterval
    }
    if (zone.elapsed < zone.duration) keep.push(zone)
  }
  state.zones = keep
}

function tickStatuses(
  state: RunState,
  target: { statuses: StatusInstance[] },
  dt: number,
  isPlayer: boolean,
  enemy?: MonsterState,
): void {
  const keep: StatusInstance[] = []
  for (const status of target.statuses) {
    status.remaining -= dt
    status.tickTimer -= dt
    while (status.tickTimer <= 1e-8 && status.remaining >= -1e-8) {
      if (isPlayer) hurtPlayer(state, status.damage, 'dot')
      else if (enemy) hurtEnemy(state, enemy, status.damage)
      status.tickTimer += status.interval
    }
    if (status.remaining > 1e-8) keep.push(status)
  }
  target.statuses = keep
}

function processDeaths(state: RunState): void {
  for (const monster of state.monsters) {
    if (monster.alive || monster.hp > 0) continue
    if (monster.looted) continue
    monster.looted = true
    monster.statuses = []
    addFloat(state, monster.x, monster.y, '击破', '#fff')
    if (monster.role === 'small') grantEssence(state, monster)
    if (monster.role === 'leader' && packIsEngaged(state, monster.packId)) {
      const def = state.data.monstersById[monster.defId]
      if (def) queueOffer(state, def.bigPartId)
    }
    if (monster.role === 'boss') {
      state.phase = 'victory'
      state.paused = true
    }
  }

  checkEssenceThresholds(state)

  for (const pack of state.packs) {
    if (pack.cleared || !pack.activated) continue
    const smallsAlive = state.monsters.some((m) => m.packId === pack.id && m.role === 'small' && m.alive)
    if (smallsAlive) continue
    if (!pack.leaderRolled) {
      pack.leaderRolled = true
      const chance = pack.clue ? state.rules.leaderChanceWithClue : state.rules.leaderChance
      if (rngOf(state)() < chance) {
        state.monsters.push(spawnLeader(state, pack.id, pack.monsterId, pack.x, pack.y))
        addFloat(state, pack.x, pack.y - 1, '头目出现', '#ffd166')
        continue
      }
    }
    const leaderAlive = state.monsters.some((m) => m.packId === pack.id && m.role === 'leader' && m.alive)
    if (!leaderAlive) {
      pack.cleared = true
      state.packsCleared += 1
    }
  }

  if (state.mapIndex < state.rules.mapCount && state.packsCleared >= state.rules.packsToClear) {
    state.exitOpen = true
  }
  if (retreatOtherPacks(state)) announceRetreat(state)
}

function updateOrbs(state: RunState, dt: number): void {
  const keep = []
  for (const orb of state.orbs) {
    if (orb.delay > 0) {
      orb.delay -= dt
      keep.push(orb)
      continue
    }
    const dir = norm(state.player.x - orb.x, state.player.y - orb.y)
    orb.x += dir.x * state.data.tuning.essenceOrbSpeed * dt
    orb.y += dir.y * state.data.tuning.essenceOrbSpeed * dt
    if (dist(orb.x, orb.y, state.player.x, state.player.y) > 0.35) keep.push(orb)
  }
  state.orbs = keep
}

function maybeLeave(state: RunState): void {
  if (state.mapIndex >= state.rules.mapCount) return
  if (!state.exitOpen) {
    state.wantsLeave = false
    return
  }
  const near = dist(state.player.x, state.player.y, state.exit.x, state.exit.y) <= state.data.tuning.exitRadius
  if (!near && !state.wantsLeave) return
  state.wantsLeave = false
  state.mapIndex += 1
  state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.rules.healBetweenMaps)
  state.player.statuses = []
  state.player.dashInvulnerable = 0
  state.player.hitProtect = 0
  syncInvuln(state)
  buildMap(state)
}

function unequipSlot(state: RunState, slot: PartDef['slot']): void {
  const prev = state.player.slots[slot]
  if (!prev) return
  const part = state.data.partsById[prev]
  if (part?.effect.type === 'shield') {
    state.player.shield = 0
    state.player.shieldTimer = 0
  }
  delete state.player.skillCooldowns[prev]
  delete state.player.passiveTimers[prev]
}

export function resolvePartOffer(state: RunState, choice: 'equip' | 'discard'): RunState {
  const next = cloneState(state)
  if (!next.pendingOffer) return next
  const part = next.data.partsById[next.pendingOffer.partId] as PartDef | undefined
  if (!part) throw new Error(`unknown part ${next.pendingOffer.partId}`)
  if (choice === 'equip') {
    const already = next.player.slots[part.slot] === part.id
    if (!already) unequipSlot(next, part.slot)
    next.player.slots[part.slot] = part.id
    next.player.equipHistory.push(part.id)
    next.player.equipFlash = next.data.tuning.equipFlash
    if (part.kind === 'active' && next.player.skillCooldowns[part.id] === undefined) {
      next.player.skillCooldowns[part.id] = 0
    }
    if (part.kind === 'passive') {
      if (part.effect.type === 'shield') {
        next.player.shield = Math.max(next.player.shield, part.effect.amount ?? 0)
        next.player.passiveTimers[part.id] = part.effect.interval ?? 0
      } else if (part.effect.type === 'aoe' && part.effect.interval) {
        next.player.passiveTimers[part.id] = 0
      }
    }
    refreshPlayerStats(next)
    syncSkillHud(next)
    addFloat(next, next.player.x, next.player.y - 1, `装备 ${part.name}`, part.pixels.color)
  }
  resumeAfterOffer(next)
  return next
}

export function tick(state: RunState, dt: number, input: InputFrame): RunState {
  const next = cloneState(state)
  if (next.phase === 'defeat' || next.phase === 'victory') return next
  if (next.paused || next.phase === 'offer') return next

  if (next.player.hp <= 0) {
    next.phase = 'defeat'
    next.paused = true
    return next
  }

  next.time += dt

  for (const pack of next.packs) {
    if (pack.activated) continue
    if (engagedPackCount(next) >= next.rules.packsToClear) break
    if (dist(next.player.x, next.player.y, pack.x, pack.y) <= next.data.tuning.packActivateRange) {
      pack.activated = true
      for (const monster of next.monsters) {
        if (monster.packId === pack.id && monster.behavior === 'spit') {
          monster.spitTimer = next.data.tuning.spitInterval
        }
        if (monster.packId === pack.id && monster.behavior === 'hop') {
          monster.hopTimer = next.data.tuning.hopInterval
        }
      }
    }
  }
  let retreatedNow = retreatOtherPacks(next)

  if (dt > 0) {
    updatePlayer(next, dt, input)
    for (const monster of next.monsters) {
      if (!monster.alive) continue
      monster.hitFlash = Math.max(0, monster.hitFlash - dt)
      if (monster.role === 'small') updateSmall(next, monster, dt)
      else if (packIsEngaged(next, monster.packId)) updateCaster(next, monster, dt)
    }
    separateBodies(next)
    updateProjectiles(next, dt)
    updateZones(next, dt)
    tickStatuses(next, next.player, dt, true)
    for (const monster of next.monsters) {
      if (monster.alive) tickStatuses(next, monster, dt, false, monster)
    }
    updateOrbs(next, dt)
    for (const floater of next.floats) floater.life -= dt
    next.floats = next.floats.filter((f) => f.life > 0)
    for (const tel of next.telegraphs) tel.remaining -= dt
    next.telegraphs = next.telegraphs.filter((t) => t.remaining > 0)
  } else {
    checkEssenceThresholds(next)
  }

  processDeaths(next)
  if (retreatedNow) announceRetreat(next)

  if (next.player.hp <= 0) {
    next.phase = 'defeat'
    next.paused = true
    return next
  }

  if (!next.paused) maybeLeave(next)
  syncSkillHud(next)
  return next
}

export function requestLeave(state: RunState): RunState {
  const next = cloneState(state)
  next.wantsLeave = true
  return tick(next, 0, { moveX: 0, moveY: 0, skill: false })
}
