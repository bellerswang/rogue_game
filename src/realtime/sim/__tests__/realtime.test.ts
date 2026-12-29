import { describe, expect, it } from 'vitest'
import bossJson from '../../data/boss.json'
import monstersJson from '../../data/monsters.json'
import partsJson from '../../data/parts.json'
import rulesJson from '../../data/rules.json'
import {
  BEHAVIOR_TYPES,
  EFFECT_TYPES,
  MOVE_TYPES,
  STATUS_TYPES,
  applyDamage,
  assertKnownBehavior,
  assertKnownEffect,
  assertKnownMove,
  assertKnownStatus,
  createRun,
  currentActiveSkill,
  loadGameData,
  resolvePartOffer,
  scaleStat,
  tick,
  type GameData,
  type InputFrame,
  type RunState,
} from '../index'

const idle: InputFrame = { moveX: 0, moveY: 0, skill: false }

function data(): GameData {
  return loadGameData({
    rules: rulesJson,
    monsters: monstersJson,
    parts: partsJson,
    boss: bossJson,
  })
}

function always(value: number): () => number {
  return () => value
}

function uniformPacks(monsterId: string, clue = false) {
  return Array.from({ length: data().rules.packsPerMap }, () => ({ monsterId, clue }))
}

function resolveOffers(state: RunState, choice: 'equip' | 'discard' = 'equip'): RunState {
  let next = state
  while (next.pendingOffer) next = resolvePartOffer(next, choice)
  return next
}

function killAllSmalls(state: RunState, packId: number): RunState {
  const next = structuredClone(state)
  const pack = next.packs[packId]
  if (pack && !pack.activated && next.packs.filter((item) => item.activated).length < next.rules.packsToClear) {
    pack.activated = true
  }
  for (const monster of next.monsters) {
    if (monster.packId === packId && monster.role === 'small') {
      monster.hp = 0
      monster.alive = false
    }
  }
  return resolveOffers(tick(next, 0, idle))
}

function grantEssence(state: RunState, monsterId: string, amount: number): RunState {
  const next = structuredClone(state)
  next.essence[monsterId] = (next.essence[monsterId] ?? 0) + amount
  return tick(next, 0, idle)
}

function offer(state: RunState, partId: string): RunState {
  const next = structuredClone(state)
  next.pendingOffer = { partId }
  next.paused = true
  next.phase = 'offer'
  return next
}

function forceOpenExit(state: RunState): RunState {
  const next = structuredClone(state)
  next.packsCleared = next.rules.packsToClear
  next.exitOpen = true
  for (const pack of next.packs) pack.cleared = true
  next.monsters = next.monsters.filter((m) => m.role === 'boss')
  next.pendingOffer = null
  next.paused = false
  next.phase = 'play'
  return next
}

function leaveThroughExit(state: RunState): RunState {
  const next = structuredClone(state)
  next.player.x = next.exit.x
  next.player.y = next.exit.y
  next.wantsLeave = true
  return tick(next, 0.016, idle)
}

function advance(state: RunState, seconds: number): RunState {
  let next = state
  const step = 0.05
  for (let t = 0; t < seconds; t += step) next = tick(next, step, idle)
  return next
}

describe('config loading', () => {
  it('loads the live JSON and covers every listed type', () => {
    const game = data()
    expect(game.monsters.length).toBeGreaterThan(0)
    expect(game.parts.length).toBeGreaterThan(0)
    for (const part of game.parts) expect(EFFECT_TYPES).toContain(part.effect.type)
    for (const monster of game.monsters) {
      expect(BEHAVIOR_TYPES).toContain(monster.behavior)
      expect(monster.packSize * monster.essencePerKill).toBeGreaterThanOrEqual(game.rules.essenceThreshold)
      for (const move of monster.leader.moves) expect(MOVE_TYPES).toContain(move.type)
    }
    for (const move of game.boss.moves) expect(MOVE_TYPES).toContain(move.type)
    for (const part of game.parts.filter((p) => p.kind === 'active')) {
      expect(part.slot).toBe('head')
      expect(part.effect.cooldown).toBeGreaterThan(0)
    }
  })

  it('fails loudly on unknown effect, move, behavior and status types', () => {
    expect(() => assertKnownEffect('explode')).toThrow(/unknown effect/i)
    expect(() => assertKnownMove('beam')).toThrow(/unknown move/i)
    expect(() => assertKnownBehavior('teleport')).toThrow(/unknown behavior/i)
    expect(() => assertKnownStatus('stun')).toThrow(/unknown status/i)
    expect(() =>
      loadGameData({
        rules: rulesJson,
        monsters: monstersJson,
        parts: [{ ...partsJson[0], effect: { type: 'explode' } }, ...partsJson.slice(1)],
        boss: bossJson,
      }),
    ).toThrow(/unknown effect/i)
  })
})

describe('map scaling', () => {
  it('rounds with the configured multiplier formula', () => {
    const game = data()
    expect(scaleStat(10, 1)).toBe(10)
    const sample = game.monsters[0]!
    for (const [index, scale] of game.rules.mapScaling.entries()) {
      let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(sample.id) })
      for (let map = 0; map < index; map++) state = leaveThroughExit(forceOpenExit(state))
      const spawned = state.monsters.find((m) => m.role === 'small')!
      const def = game.monstersById[spawned.defId]!
      expect(spawned.maxHp).toBe(scaleStat(def.hp, scale.hp))
      expect(spawned.attack).toBe(scaleStat(def.attack, scale.attack))
    }
  })

  it('does not scale the boss', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    for (let map = 0; map < game.rules.mapCount; map++) state = leaveThroughExit(forceOpenExit(state))
    const boss = state.monsters.find((m) => m.role === 'boss')!
    expect(boss.maxHp).toBe(game.boss.hp)
    expect(boss.attack).toBe(game.boss.attack)
    expect(boss.moves[0]?.damage).toBe(game.boss.moves[0]?.damage)
  })
})

describe('essence thresholds across maps', () => {
  it('keeps essence by type across maps, grants the small part at the threshold, and clears the counter', () => {
    const game = data()
    const monster = game.monsters[0]!
    const threshold = game.rules.essenceThreshold
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(monster.id) })
    state = grantEssence(state, monster.id, threshold - 2)
    expect(state.essence[monster.id]).toBe(threshold - 2)
    expect(state.pendingOffer).toBeNull()

    state = leaveThroughExit(forceOpenExit(state))
    expect(state.mapIndex).toBe(1)
    expect(state.essence[monster.id]).toBe(threshold - 2)

    state = grantEssence(state, monster.id, 4)
    expect(state.pendingOffer?.partId).toBe(monster.smallPartId)
    expect(state.essence[monster.id]).toBe(0)
    expect(state.paused).toBe(true)
  })

  it('tracks each monster type separately and clearing one pack grants that type small part', () => {
    const game = data()
    const monster = game.monsters[1] ?? game.monsters[0]!
    const after = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(monster.id) })
    const killed = (() => {
      const next = structuredClone(after)
      next.packs[0]!.activated = true
      for (const unit of next.monsters) {
        if (unit.packId === 0 && unit.role === 'small') {
          unit.hp = 0
          unit.alive = false
        }
      }
      return tick(next, 0, idle)
    })()
    expect(killed.pendingOffer?.partId).toBe(monster.smallPartId)
    expect(killed.essence[monster.id]).toBe(0)
  })
})

describe('equip / replace / discard', () => {
  it('equips into an empty slot, replaces an occupied slot, and discard leaves gear unchanged', () => {
    const game = data()
    const tailSmall = game.parts.find((p) => p.slot === 'tail' && p.tier === 'small')!
    const tailBig = game.parts.find((p) => p.slot === 'tail' && p.tier === 'big')!
    const backSmall = game.parts.find((p) => p.slot === 'back' && p.tier === 'small')!
    let state = createRun(game, { rng: always(0.99) })
    state = resolvePartOffer(offer(state, tailSmall.id), 'equip')
    expect(state.player.slots.tail).toBe(tailSmall.id)

    state = resolvePartOffer(offer(state, tailBig.id), 'equip')
    expect(state.player.slots.tail).toBe(tailBig.id)

    state = offer(state, backSmall.id)
    const before = structuredClone(state.player.slots)
    state = resolvePartOffer(state, 'discard')
    expect(state.player.slots).toEqual(before)
  })

  it('re-equipping the same part does not stack stats', () => {
    const game = data()
    const attackPart = game.parts.find((p) => p.effect.type === 'stat_mod' && p.effect.stat === 'attack')
    if (!attackPart) return
    let state = createRun(game, { rng: always(0.99) })
    state = resolvePartOffer(offer(state, attackPart.id), 'equip')
    const attack = state.player.attack
    state = resolvePartOffer(offer(state, attackPart.id), 'equip')
    expect(state.player.slots[attackPart.slot]).toBe(attackPart.id)
    expect(state.player.attack).toBe(attack)
  })
})

describe('active skill selection', () => {
  it('uses the head active part when equipped, otherwise the default dash', () => {
    const game = data()
    const actives = game.parts.filter((p) => p.kind === 'active')
    const passiveHead = game.parts.find((p) => p.slot === 'head' && p.kind === 'passive')
    let state = createRun(game, { rng: always(0.99) })
    expect(currentActiveSkill(state).id).toBe(game.rules.skeleton.defaultActive.id)

    const tail = game.parts.find((p) => p.slot === 'tail')!
    state = resolvePartOffer(offer(state, tail.id), 'equip')
    expect(currentActiveSkill(state).id).toBe(game.rules.skeleton.defaultActive.id)

    for (const active of actives) {
      state = resolvePartOffer(offer(state, active.id), 'equip')
      expect(currentActiveSkill(state).id).toBe(active.id)
    }

    if (passiveHead) {
      state = resolvePartOffer(offer(state, passiveHead.id), 'equip')
      expect(currentActiveSkill(state).id).toBe(game.rules.skeleton.defaultActive.id)
    }

    state = resolvePartOffer(offer(state, actives[0]!.id), 'discard')
    expect(currentActiveSkill(state).id).toBe(game.rules.skeleton.defaultActive.id)
  })
})

describe('pack clearing and exit gating', () => {
  it('shows pack type and clue on enter, opens exit after enough packs, and blocks early leave', () => {
    const game = data()
    const ids = game.monsters.map((m) => m.id)
    const seedPacks = Array.from({ length: game.rules.packsPerMap }, (_, i) => ({
      monsterId: ids[i % ids.length]!,
      clue: i % 2 === 0,
    }))
    let state = createRun(game, { rng: always(0.99), seedPacks })
    expect(state.packs.map((p) => p.monsterId)).toEqual(seedPacks.map((p) => p.monsterId))
    expect(state.packs.map((p) => p.clue)).toEqual(seedPacks.map((p) => p.clue))
    expect(state.exitOpen).toBe(false)

    state = leaveThroughExit(state)
    expect(state.mapIndex).toBe(0)
    state.player.x = state.data.tuning.spawn.x
    state.player.y = state.data.tuning.spawn.y

    for (let i = 0; i < game.rules.packsToClear - 1; i++) state = killAllSmalls(state, i)
    expect(state.packsCleared).toBe(game.rules.packsToClear - 1)
    expect(state.exitOpen).toBe(false)

    state = killAllSmalls(state, game.rules.packsToClear - 1)
    expect(state.packsCleared).toBe(game.rules.packsToClear)
    expect(state.exitOpen).toBe(true)

    state = killAllSmalls(state, game.rules.packsToClear)
    expect(state.packsCleared).toBe(game.rules.packsToClear)
    expect(state.packs[game.rules.packsToClear]?.activated).toBe(false)
    expect(state.packs[game.rules.packsToClear]?.cleared).toBe(false)
    expect(state.exitOpen).toBe(true)
  })

  it('heals when entering later maps, not at the start of map 1', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    expect(state.player.hp).toBe(game.rules.skeleton.hp)
    state.player.hp = Math.max(1, game.rules.skeleton.hp - game.rules.healBetweenMaps - 3)
    const before = state.player.hp
    state = leaveThroughExit(forceOpenExit(state))
    expect(state.mapIndex).toBe(1)
    expect(state.player.hp).toBe(Math.min(game.rules.skeleton.hp, before + game.rules.healBetweenMaps))
  })
})

describe('leader spawning', () => {
  it('rolls once when smalls die and keeps the pack uncleared until the leader dies', () => {
    const game = data()
    const monster = game.monsters.find((m) => m.behavior === 'chase') ?? game.monsters[0]!
    let state = createRun(game, {
      rng: always(0),
      seedPacks: uniformPacks(monster.id, true),
    })
    state = killAllSmalls(state, 0)
    const leaders = state.monsters.filter((m) => m.role === 'leader' && m.packId === 0)
    expect(leaders).toHaveLength(1)
    expect(leaders[0]?.name).toBe(monster.leader.name)
    expect(state.packs[0]?.cleared).toBe(false)

    const raw = structuredClone(state)
    const leader = raw.monsters.find((m) => m.role === 'leader' && m.packId === 0)!
    leader.hp = 0
    leader.alive = false
    state = tick(raw, 0, idle)
    expect(state.packs[0]?.cleared).toBe(true)
    expect(state.pendingOffer?.partId).toBe(monster.bigPartId)
  })

  it('does not spawn a leader when the roll fails, and never rolls twice', () => {
    const game = data()
    const monster = game.monsters[0]!
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(monster.id, false) })
    state = killAllSmalls(state, 0)
    expect(state.monsters.some((m) => m.role === 'leader')).toBe(false)
    expect(state.packs[0]?.cleared).toBe(true)
    state = tick(state, 0.5, idle)
    expect(state.monsters.filter((m) => m.role === 'leader' && m.packId === 0)).toHaveLength(0)
  })
})

describe('damage, status and i-frames', () => {
  it('applies dash invulnerability, then hit protection, then shield, then hp', () => {
    const target = { hp: 10, shield: 4, dashInvulnerable: 0, hitProtect: 0 }
    expect(applyDamage(target, 3, 'direct').dealt).toBe(3)
    expect(target.shield).toBe(1)
    target.hitProtect = 0.4
    expect(applyDamage(target, 9, 'direct').dealt).toBe(0)
    expect(applyDamage(target, 1, 'dot').dealt).toBe(1)
    expect(target.shield).toBe(0)
    target.dashInvulnerable = 0.2
    target.hitProtect = 0
    expect(applyDamage(target, 3, 'dot').dealt).toBe(0)
  })

  it('ticks a status once per interval through its duration', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    const monster = state.monsters.find((m) => m.role === 'small')!
    state.packs[monster.packId]!.activated = true
    monster.hp = 20
    monster.maxHp = 20
    monster.statuses.push({
      type: 'poison',
      damage: 1,
      interval: 1,
      remaining: 3,
      tickTimer: 1,
      source: 'player',
    })
    state = advance(state, 3.05)
    const after = state.monsters.find((m) => m.id === monster.id)!
    expect(after.hp).toBe(17)
  })
})

describe('every config effect and move', () => {
  it('resolves every part effect type from the live config', () => {
    const game = data()
    const seen = new Set<string>()
    for (const part of game.parts) {
      seen.add(part.effect.type)
      let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
      state = resolvePartOffer(offer(state, part.id), 'equip')
      if (part.kind === 'active') {
        const enemy = state.monsters.find((m) => m.alive)!
        enemy.x = state.player.x + 1
        enemy.y = state.player.y
        state = tick(state, 0.016, { moveX: 1, moveY: 0, skill: true })
      } else {
        const enemy = state.monsters.find((m) => m.alive)!
        state.player.x = enemy.x
        state.player.y = enemy.y
        for (const pack of state.packs) pack.activated = true
        state = advance(state, Math.max(0.6, part.effect.interval ?? 0.6))
      }
      expect(state.player.hp).toBeGreaterThan(0)
    }
    for (const type of seen) expect(EFFECT_TYPES).toContain(type)
    expect(seen.size).toBe(new Set(game.parts.map((p) => p.effect.type)).size)
  })

  it('resolves every leader and boss move type from the live config', () => {
    const game = data()
    const seen = new Set<string>()
    for (const monster of game.monsters) for (const move of monster.leader.moves) seen.add(move.type)
    for (const move of game.boss.moves) seen.add(move.type)

    const beetle = game.monsters.find((m) => m.leader.moves.some((mv) => mv.type === 'slam')) ?? game.monsters[0]!
    let state = createRun(game, { rng: always(0), seedPacks: uniformPacks(beetle.id, true) })
    state = killAllSmalls(state, 0)
    const leader = state.monsters.find((m) => m.role === 'leader')!
    for (const move of beetle.leader.moves) {
      const next = structuredClone(state)
      const unit = next.monsters.find((m) => m.id === leader.id)!
      unit.forcedMove = move.type
      unit.firstMoveDelay = 0
      unit.x = next.player.x + 1.5
      unit.y = next.player.y
      state = advance(next, 2.6)
    }

    let bossState = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    for (let map = 0; map < game.rules.mapCount; map++) bossState = leaveThroughExit(forceOpenExit(bossState))
    const boss = bossState.monsters.find((m) => m.role === 'boss')!
    for (const move of game.boss.moves) {
      const next = structuredClone(bossState)
      const unit = next.monsters.find((m) => m.id === boss.id)!
      unit.forcedMove = move.type
      unit.firstMoveDelay = 0
      unit.x = next.player.x + 1.5
      unit.y = next.player.y
      bossState = advance(next, 2.6)
    }
    expect([...seen].sort()).toEqual([...MOVE_TYPES].filter((type) => seen.has(type)).sort())
    expect(seen.size).toBeGreaterThan(0)
    expect(STATUS_TYPES).toEqual(['poison', 'burn'])
  })

  it('runs each configured small-monster behavior', () => {
    const game = data()
    for (const monster of game.monsters) {
      let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(monster.id) })
      const unit = state.monsters.find((m) => m.role === 'small')!
      const before = { x: unit.x, y: unit.y }
      state.player.x = unit.x + 8
      state.player.y = unit.y
      for (const pack of state.packs) pack.activated = true
      if (unit.behavior === 'spit') {
        for (const m of state.monsters) if (m.behavior === 'spit') m.spitTimer = 0.01
      }
      state = advance(state, 1.4)
      const after = state.monsters.find((m) => m.id === unit.id)
      expect(after).toBeTruthy()
      if (monster.behavior === 'spit') {
        expect(state.projectiles.length + (after && (after.x !== before.x || after.y !== before.y) ? 1 : 0)).toBeGreaterThan(0)
      } else {
        expect(after!.x !== before.x || after!.y !== before.y).toBe(true)
      }
    }
  })
})

describe('auto attack', () => {
  it('reduces the nearest enemy HP when the player is inside attack range', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    const target = state.monsters[0]!
    state.player.x = target.x
    state.player.y = target.y + Math.min(1.5, game.rules.skeleton.attackRange - 0.2)
    state.packs[target.packId]!.activated = true
    const before = new Map(state.monsters.map((m) => [m.id, m.hp]))
    state = tick(state, 0.016, idle)
    const damaged = state.monsters.some((m) => (before.get(m.id) ?? m.hp) > m.hp)
    expect(damaged).toBe(true)
  })
})

describe('pause, death and boss victory', () => {
  it('does not advance cooldowns while a part offer pause is open', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99) })
    const skillId = currentActiveSkill(state).id
    state.player.skillCooldowns[skillId] = 2
    state.player.skillCooldown = 2
    state = offer(state, game.parts[0]!.id)
    const paused = tick(state, 1, idle)
    expect(paused.player.skillCooldowns[skillId]).toBe(2)
    expect(paused.time).toBe(state.time)
  })

  it('ends the run on death and can restart immediately', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99) })
    state.player.hp = 0
    state = tick(state, 0.016, idle)
    expect(state.phase).toBe('defeat')
    state = createRun(game, { rng: always(0.5) })
    expect(state.phase).toBe('play')
    expect(state.mapIndex).toBe(0)
    expect(state.player.hp).toBe(game.rules.skeleton.hp)
  })
})

describe('body separation', () => {
  it('pushes a monster off the player center instead of stacking there', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    const monster = state.monsters[0]!
    monster.x = state.player.x
    monster.y = state.player.y
    for (const pack of state.packs) pack.activated = true
    state = advance(state, 0.35)
    const after = state.monsters.find((m) => m.id === monster.id)!
    const dist = Math.hypot(after.x - state.player.x, after.y - state.player.y)
    expect(dist).toBeGreaterThan(state.player.radius)
  })

  it('softly separates overlapping monsters', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    const a = state.monsters[0]!
    const b = state.monsters[1]!
    a.x = state.player.x + 4
    a.y = state.player.y
    b.x = a.x
    b.y = a.y
    for (const pack of state.packs) pack.activated = true
    state = advance(state, 0.35)
    const afterA = state.monsters.find((m) => m.id === a.id)!
    const afterB = state.monsters.find((m) => m.id === b.id)!
    const dist = Math.hypot(afterA.x - afterB.x, afterA.y - afterB.y)
    expect(dist).toBeGreaterThan((afterA.radius + afterB.radius) * 0.45)
  })

  it('keeps a pile of monsters from covering the player center', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks('bat') })
    for (const monster of state.monsters) {
      monster.x = state.player.x
      monster.y = state.player.y
    }
    for (const pack of state.packs) pack.activated = true
    state = advance(state, 0.4)
    for (const monster of state.monsters.filter((m) => m.alive && m.packId === 0)) {
      const dist = Math.hypot(monster.x - state.player.x, monster.y - state.player.y)
      expect(dist).toBeGreaterThan(state.player.radius + monster.radius * 0.7)
    }
  })
})

describe('pack cap and duplicate parts', () => {
  it('engages at most packsToClear packs when several are pulled at once', () => {
    const game = data()
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(game.monsters[0]!.id) })
    for (const pack of state.packs) {
      pack.x = state.player.x
      pack.y = state.player.y
    }
    state = tick(state, 0.016, idle)
    expect(state.packs.filter((pack) => pack.activated)).toHaveLength(game.rules.packsToClear)
    const blocked = state.packs.find((pack) => !pack.activated)!
    const victim = state.monsters.find((monster) => monster.packId === blocked.id)!
    const hp = victim.hp
    state.player.x = victim.x
    state.player.y = victim.y
    state = tick(state, 0.5, idle)
    expect(state.monsters.find((monster) => monster.id === victim.id)?.hp).toBe(hp)
    expect(state.packs.find((pack) => pack.id === blocked.id)?.activated).toBe(false)
  })

  it('retreats leftover packs after the third clear and still grants that pack reward', () => {
    const game = data()
    const monster = game.monsters[0]!
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(monster.id) })
    for (let i = 0; i < game.rules.packsToClear; i++) state = killAllSmalls(state, i)
    expect(state.packsCleared).toBe(game.rules.packsToClear)
    expect(state.exitOpen).toBe(true)
    expect(state.player.slots[game.partsById[monster.smallPartId]!.slot]).toBe(monster.smallPartId)
    const leftover = state.packs.find((pack) => !pack.cleared)!
    expect(leftover.activated).toBe(false)
    const leftoverUnit = state.monsters.find((unit) => unit.packId === leftover.id && unit.alive)!
    const before = leftoverUnit.hp
    const essenceBefore = state.essence[monster.id]
    state.player.x = leftoverUnit.x
    state.player.y = leftoverUnit.y
    state = tick(state, 0.5, idle)
    expect(state.monsters.find((unit) => unit.id === leftoverUnit.id)?.hp).toBe(before)
    expect(state.essence[monster.id]).toBe(essenceBefore)
    expect(state.packsCleared).toBe(game.rules.packsToClear)

    let leaderRun = createRun(game, { rng: always(0), seedPacks: uniformPacks(monster.id, true) })
    for (let i = 0; i < game.rules.packsToClear - 1; i++) {
      leaderRun.packs[i]!.activated = true
      for (const unit of leaderRun.monsters) {
        if (unit.packId === i && unit.role === 'small') {
          unit.hp = 0
          unit.alive = false
        }
      }
      leaderRun = resolveOffers(tick(leaderRun, 0, idle))
      const spawned = leaderRun.monsters.find((unit) => unit.role === 'leader' && unit.packId === i && unit.alive)
      if (spawned) {
        const raw = structuredClone(leaderRun)
        const live = raw.monsters.find((unit) => unit.id === spawned.id)!
        live.hp = 0
        live.alive = false
        leaderRun = resolveOffers(tick(raw, 0, idle))
      }
    }
    expect(leaderRun.packsCleared).toBe(game.rules.packsToClear - 1)
    const third = structuredClone(leaderRun)
    third.packs[game.rules.packsToClear - 1]!.activated = true
    for (const unit of third.monsters) {
      if (unit.packId === game.rules.packsToClear - 1 && unit.role === 'small') {
        unit.hp = 0
        unit.alive = false
      }
    }
    leaderRun = resolveOffers(tick(third, 0, idle))
    const leader = leaderRun.monsters.find((unit) => unit.role === 'leader' && unit.packId === game.rules.packsToClear - 1)!
    const finish = structuredClone(leaderRun)
    const liveLeader = finish.monsters.find((unit) => unit.id === leader.id)!
    liveLeader.hp = 0
    liveLeader.alive = false
    leaderRun = tick(finish, 0, idle)
    expect(leaderRun.packsCleared).toBe(game.rules.packsToClear)
    expect(leaderRun.pendingOffer?.partId).toBe(monster.bigPartId)
    expect(leaderRun.paused).toBe(true)
  })

  it('skips the offer dialog when the obtained part is already equipped, including queued offers', () => {
    const game = data()
    const monster = game.monsters[0]!
    let state = createRun(game, { rng: always(0.99), seedPacks: uniformPacks(monster.id) })
    state = resolvePartOffer(offer(state, monster.smallPartId), 'equip')
    state = grantEssence(state, monster.id, game.rules.essenceThreshold)
    expect(state.pendingOffer).toBeNull()
    expect(state.paused).toBe(false)
    expect(state.phase).toBe('play')
    expect(state.notice).toContain(game.partsById[monster.smallPartId]!.name)

    const other = game.parts.find((part) => part.id !== monster.smallPartId)!
    state = offer(state, other.id)
    state.offerQueue = [monster.smallPartId]
    state = resolvePartOffer(state, 'discard')
    expect(state.pendingOffer).toBeNull()
    expect(state.paused).toBe(false)
    expect(state.phase).toBe('play')
    expect(state.player.slots[game.partsById[monster.smallPartId]!.slot]).toBe(monster.smallPartId)
  })
})
