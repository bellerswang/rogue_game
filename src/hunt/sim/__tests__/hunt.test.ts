import { describe, expect, it } from 'vitest'
import absorbJson from '../../data/absorb.json'
import partsJson from '../../data/parts.json'
import preyJson from '../../data/prey.json'
import rulesJson from '../../data/rules.json'
import { assertKnownEffect, assertKnownMove, assertKnownStatus } from '../data'
import {
  createRun,
  loadGameData,
  pickAutoFaceTarget,
  resolvePartOffer,
  tick,
  type GameData,
  type InputFrame,
  type RunState,
} from '../index'

const idle: InputFrame = {
  moveX: 0,
  moveY: 0,
  attack: false,
  dodge: false,
  devour: false,
  skillHead: false,
  skillBack: false,
  skillTail: false,
}

function data(): GameData {
  return loadGameData({
    rules: rulesJson,
    prey: preyJson,
    parts: partsJson,
    absorb: absorbJson,
  })
}

function always(value: number): () => number {
  return () => value
}

function seq(values: number[]): () => number {
  let i = 0
  return () => {
    const value = values[Math.min(i, values.length - 1)] ?? 0
    i += 1
    return value
  }
}

function press(partial: Partial<InputFrame> = {}): InputFrame {
  return { ...idle, ...partial }
}

function preyOf(state: RunState, defId: string) {
  const found = state.prey.find((item) => item.defId === defId && !item.devoured)
  if (!found) throw new Error(`missing prey ${defId}`)
  return found
}

function standInFront(state: RunState, defId: string, gap = 1.15): RunState {
  const next = structuredClone(state)
  const prey = preyOf(next, defId)
  prey.aggro = true
  prey.facingX = 0
  prey.facingY = 1
  prey.cycle = 'recovery'
  prey.phaseLeft = 2
  prey.pose = 'recover'
  next.player.x = prey.x
  next.player.y = prey.y + gap
  next.player.facingX = 0
  next.player.facingY = -1
  return next
}

function standBehind(state: RunState, defId: string, gap = 1.15): RunState {
  const next = structuredClone(state)
  const prey = preyOf(next, defId)
  prey.aggro = true
  prey.facingX = 0
  prey.facingY = 1
  prey.cycle = 'recovery'
  prey.phaseLeft = 2
  prey.pose = 'recover'
  next.player.x = prey.x
  next.player.y = prey.y - gap
  next.player.facingX = 0
  next.player.facingY = 1
  return next
}

function waitCombo(state: RunState): RunState {
  let next = state
  for (let i = 0; i < 40 && next.player.comboElapsed > 0; i += 1) next = tick(next, 0.05, idle)
  return next
}

function attackOnce(state: RunState): RunState {
  return waitCombo(tick(state, 0.016, press({ attack: true })))
}

describe('hunt data', () => {
  it('loads official configs and rejects unknown types', () => {
    const loaded = data()
    expect(loaded.rules.player.combo).toHaveLength(3)
    expect(loaded.prey.filter((item) => item.role === 'prey')).toHaveLength(3)
    expect(loaded.prey.some((item) => item.role === 'boss')).toBe(true)
    expect(loaded.parts.filter((item) => item.category === 'base')).toHaveLength(5)
    expect(loaded.parts.filter((item) => item.category === 'mutation')).toHaveLength(5)
    expect(loaded.parts.filter((item) => item.category === 'fusion')).toHaveLength(4)
    expect(() => assertKnownMove('laser')).toThrow(/unknown move type/)
    expect(() => assertKnownEffect('beam')).toThrow(/unknown effect type/)
    expect(() => assertKnownStatus('poison')).toThrow(/unknown status type/)
    expect(() =>
      loadGameData({
        rules: rulesJson,
        prey: [{ ...(preyJson as Array<{ moves: Array<{ type: string }> }>)[0], moves: [{ type: 'laser' }] }],
        parts: partsJson,
        absorb: absorbJson,
      }),
    ).toThrow(/unknown move type/)
  })
})

describe('combo', () => {
  it('advances a manual three-hit combo and then resets', () => {
    let state = standBehind(createRun(data(), { seed: 1 }), 'iron_beetle')
    state = tick(state, 0.016, press({ attack: true }))
    expect(state.player.comboIndex).toBe(1)
    state = waitCombo(state)
    state = tick(state, 0.016, press({ attack: true }))
    expect(state.player.comboIndex).toBe(2)
    state = waitCombo(state)
    state = tick(state, 0.016, press({ attack: true }))
    expect(state.player.comboIndex).toBe(3)
    state = waitCombo(state)
    expect(state.player.comboIndex).toBe(0)
  })

  it('does not auto-attack when the player never presses attack', () => {
    let state = standBehind(createRun(data(), { seed: 1 }), 'iron_beetle')
    const hp = preyOf(state, 'iron_beetle').hp
    for (let i = 0; i < 20; i += 1) state = tick(state, 0.05, idle)
    expect(preyOf(state, 'iron_beetle').hp).toBe(hp)
  })
})

describe('dodge invulnerability', () => {
  it('ignores prey damage during the dodge invulnerability window', () => {
    let state = standInFront(createRun(data(), { seed: 2 }), 'iron_beetle', 0.9)
    const prey = preyOf(state, 'iron_beetle')
    prey.cycle = 'active'
    prey.activeMoveId = 'horn_charge'
    prey.phaseLeft = 0.2
    prey.lockedDirX = 0
    prey.lockedDirY = 1
    prey.chargeLeft = 2
    prey.chargeHit = false
    const hp = state.player.hp
    state = tick(state, 0.016, press({ dodge: true, moveY: 1 }))
    expect(state.player.invulnerable).toBeGreaterThan(0)
    state = tick(state, 0.08, idle)
    expect(state.player.hp).toBe(hp)
  })
})

describe('front armour', () => {
  it('reduces damage when hitting the beetle from the front', () => {
    const base = createRun(data(), { seed: 3 })
    let front = standInFront(base, 'iron_beetle')
    let back = standBehind(base, 'iron_beetle')
    const frontHp = preyOf(front, 'iron_beetle').hp
    const backHp = preyOf(back, 'iron_beetle').hp
    front = attackOnce(front)
    back = attackOnce(back)
    const frontLost = frontHp - preyOf(front, 'iron_beetle').hp
    const backLost = backHp - preyOf(back, 'iron_beetle').hp
    expect(frontLost).toBeGreaterThan(0)
    expect(backLost).toBeGreaterThan(frontLost)
    expect(front.lastHitKind).toBe('armor')
  })
})

describe('airborne immunity', () => {
  it('lets ground attacks miss a flying bat', () => {
    let state = standBehind(createRun(data(), { seed: 4 }), 'night_bat')
    const bat = preyOf(state, 'night_bat')
    bat.statuses.airborne = 2
    const hp = bat.hp
    state = attackOnce(state)
    expect(preyOf(state, 'night_bat').hp).toBe(hp)
    expect(state.lastHitKind).toBe('miss_air')
  })

  it('lets wings hit an airborne bat', () => {
    let state = standBehind(createRun(data(), { seed: 4, grantParts: ['wings'] }), 'night_bat')
    preyOf(state, 'night_bat').statuses.airborne = 2
    const hp = preyOf(state, 'night_bat').hp
    state = tick(state, 0.016, press({ skillBack: true }))
    expect(state.player.airborne).toBeGreaterThan(0)
    const bat = preyOf(state, 'night_bat')
    state.player.x = bat.x
    state.player.y = bat.y - 1.15
    state.player.facingX = 0
    state.player.facingY = 1
    bat.statuses.airborne = 2
    state = tick(state, 0.016, press({ attack: true }))
    state = tick(state, 0.12, idle)
    expect(preyOf(state, 'night_bat').hp).toBeLessThan(hp)
  })
})

describe('invisibility', () => {
  it('makes hidden chameleon attacks miss until tentacle reveals it', () => {
    let hidden = standBehind(createRun(data(), { seed: 5 }), 'chameleon')
    const lizard = preyOf(hidden, 'chameleon')
    lizard.statuses.invisible = 2
    lizard.footprintTimer = 0
    const hp = lizard.hp
    hidden = tick(hidden, 0.25, idle)
    expect(preyOf(hidden, 'chameleon').footprints.length).toBeGreaterThan(0)
    hidden = attackOnce(hidden)
    expect(preyOf(hidden, 'chameleon').hp).toBe(hp)
    expect(hidden.lastHitKind).toBe('miss_invis')

    let revealed = standBehind(createRun(data(), { seed: 5, grantParts: ['tentacle'] }), 'chameleon')
    preyOf(revealed, 'chameleon').statuses.invisible = 2
    revealed = tick(revealed, 0.05, idle)
    expect(preyOf(revealed, 'chameleon').revealed).toBe(true)
    revealed = attackOnce(revealed)
    expect(preyOf(revealed, 'chameleon').hp).toBeLessThan(hp)
  })
})

describe('break bar and knockdown', () => {
  it('fills the break bar faster during recovery and knocks the prey down', () => {
    let punish = standBehind(createRun(data(), { seed: 6 }), 'chameleon')
    let idleHit = standBehind(createRun(data(), { seed: 6 }), 'chameleon')
    preyOf(punish, 'chameleon').cycle = 'recovery'
    preyOf(punish, 'chameleon').phaseLeft = 0.8
    preyOf(punish, 'chameleon').activeMoveId = 'tongue_lash'
    preyOf(punish, 'chameleon').pose = 'recover'
    preyOf(idleHit, 'chameleon').cycle = 'windup'
    preyOf(idleHit, 'chameleon').phaseLeft = 1.2
    preyOf(idleHit, 'chameleon').activeMoveId = 'tongue_lash'
    punish = tick(punish, 0.016, press({ attack: true }))
    punish = tick(punish, 0.12, idle)
    idleHit = tick(idleHit, 0.016, press({ attack: true }))
    idleHit = tick(idleHit, 0.12, idle)
    expect(preyOf(punish, 'chameleon').break).toBeGreaterThan(preyOf(idleHit, 'chameleon').break)

    const down = standBehind(createRun(data(), { seed: 6 }), 'chameleon')
    preyOf(down, 'chameleon').break = preyOf(down, 'chameleon').breakMax - 1
    const after = attackOnce(down)
    expect(preyOf(after, 'chameleon').statuses.downed).toBeGreaterThan(0)
    expect(preyOf(after, 'chameleon').knockdownFromBreak).toBe(true)
  })
})

describe('data-driven vitals', () => {
  it('reads player hp, devour heal and grade thresholds from the json tables', () => {
    const loaded = data()
    expect(loaded.rules.player.hp).toBe(rulesJson.player.hp)
    expect(loaded.rules.absorb.healOnDevour).toBe(rulesJson.absorb.healOnDevour)
    expect(loaded.rules.rating.sMaxHitsTaken).toBe(rulesJson.rating.sMaxHitsTaken)
    expect(loaded.rules.rating.aMaxHitsTaken).toBe(rulesJson.rating.aMaxHitsTaken)

    let state = createRun(loaded, { seed: 7 })
    expect(state.player.hp).toBe(loaded.rules.player.hp)
    expect(state.player.maxHp).toBe(loaded.rules.player.hp)

    state = standBehind(state, 'chameleon', 1.0)
    state.player.hp = Math.max(1, loaded.rules.player.hp - loaded.rules.absorb.healOnDevour - 4)
    const before = state.player.hp
    const lizard = preyOf(state, 'chameleon')
    lizard.statuses.downed = 3
    lizard.knockdownFromBreak = true
    lizard.fightHitsTaken = loaded.rules.rating.sMaxHitsTaken
    lizard.hp = 10
    state = tick(state, 0.016, press({ devour: true }))
    expect(state.player.hp).toBe(Math.min(loaded.rules.player.hp, before + loaded.rules.absorb.healOnDevour))
    expect(state.pendingReveal?.grade).toBe('S')

    let edged = standBehind(createRun(loaded, { seed: 7, rng: always(0) }), 'chameleon', 1.0)
    const prey = preyOf(edged, 'chameleon')
    prey.statuses.downed = 3
    prey.knockdownFromBreak = true
    prey.fightHitsTaken = loaded.rules.rating.sMaxHitsTaken + 1
    prey.hp = 10
    edged = tick(edged, 0.016, press({ devour: true }))
    expect(edged.pendingReveal?.grade).toBe(loaded.rules.rating.sMaxHitsTaken + 1 <= loaded.rules.rating.aMaxHitsTaken ? 'A' : 'B')
  })
})

describe('devour grading', () => {
  it('awards S for a clean break knockdown and B if hp was emptied', () => {
    let clean = standBehind(createRun(data(), { seed: 7, rng: always(0) }), 'chameleon', 1.0)
    const lizard = preyOf(clean, 'chameleon')
    lizard.statuses.downed = 3
    lizard.knockdownFromBreak = true
    lizard.fightHitsTaken = 0
    lizard.hp = 10
    clean = tick(clean, 0.016, press({ devour: true }))
    expect(clean.pendingReveal?.grade).toBe('S')

    let messy = standBehind(createRun(data(), { seed: 7, rng: always(0) }), 'chameleon', 1.0)
    const fallen = preyOf(messy, 'chameleon')
    fallen.statuses.downed = 9999
    fallen.knockdownFromBreak = false
    fallen.fightHitsTaken = 6
    fallen.hp = 0
    messy = tick(messy, 0.016, press({ devour: true }))
    expect(messy.pendingReveal?.grade).toBe('B')
  })
})

describe('part outcomes and fusion', () => {
  it('rolls normal and mutation outcomes from absorb odds', () => {
    const startReveal = (rngValue: number) => {
      let state = standBehind(createRun(data(), { seed: 8, rng: always(rngValue) }), 'chameleon', 1.0)
      const lizard = preyOf(state, 'chameleon')
      lizard.statuses.downed = 3
      lizard.knockdownFromBreak = true
      lizard.fightHitsTaken = 0
      state = tick(state, 0.016, press({ devour: true }))
      return state
    }
    const normal = startReveal(0)
    expect(normal.pendingReveal?.outcome).toBe('normal')
    expect(normal.data.partsById[normal.pendingReveal!.partId]?.category).toBe('base')

    const mutation = startReveal(0.6)
    expect(mutation.pendingReveal?.outcome).toBe('mutation')
    expect(mutation.data.partsById[mutation.pendingReveal!.partId]?.category).toBe('mutation')
  })

  it('fuses wings with equipped pincer into dive grab', () => {
    let state = standBehind(
      createRun(data(), { seed: 9, rng: seq([0, 0.99]), grantParts: ['pincer'] }),
      'night_bat',
      1.0,
    )
    const bat = preyOf(state, 'night_bat')
    bat.statuses.downed = 3
    bat.knockdownFromBreak = true
    bat.fightHitsTaken = 0
    state = tick(state, 0.016, press({ devour: true }))
    expect(state.pendingReveal?.outcome).toBe('fusion')
    expect(state.pendingReveal?.partId).toBe('dive_grab')
    state.revealLeft = 0
    state = tick(state, 0.016, idle)
    const equipped = resolvePartOffer(state, 'equip')
    expect(equipped.player.slots.tail).toBe('dive_grab')
  })
})

describe('equip and replace', () => {
  it('pauses on offer and replaces an occupied slot', () => {
    let state = createRun(data(), { seed: 10, grantParts: ['tongue'] })
    state.phase = 'offer'
    state.paused = true
    state.pendingOffer = { partId: 'tentacle', grade: 'A', outcome: 'normal', fusedFrom: null }
    const hp = state.player.hp
    state = tick(state, 0.2, press({ attack: true, moveX: 1 }))
    expect(state.player.hp).toBe(hp)
    expect(state.paused).toBe(true)
    state = resolvePartOffer(state, 'equip')
    expect(state.player.slots.head).toBe('tentacle')
    expect(state.phase).toBe('play')
  })
})

describe('boss flipLimit', () => {
  it('lets claw parts flip the boss only in recovery or break knockdown, with capped duration and 1.5x damage', () => {
    const limit = data().preyById.alpha_chimera!.traits.flipLimit!
    expect(limit.allowedPhases).toEqual(['breakDown', 'recovery'])
    expect(limit.maxDuration).toBe(1.5)

    let blocked = standInFront(createRun(data(), { seed: 12, startAt: 'boss', grantParts: ['pincer'] }), 'alpha_chimera')
    const bossBlocked = preyOf(blocked, 'alpha_chimera')
    bossBlocked.cycle = 'windup'
    bossBlocked.phaseLeft = 1
    bossBlocked.activeMoveId = 'armor_charge'
    const hpBefore = bossBlocked.hp
    blocked = tick(blocked, 0.016, press({ skillTail: true }))
    expect(preyOf(blocked, 'alpha_chimera').hp).toBeLessThan(hpBefore)
    expect(preyOf(blocked, 'alpha_chimera').statuses.flipped).toBe(0)
    expect(preyOf(blocked, 'alpha_chimera').cycle).toBe('windup')

    let open = standBehind(createRun(data(), { seed: 12, startAt: 'boss', grantParts: ['pincer'] }), 'alpha_chimera')
    const bossOpen = preyOf(open, 'alpha_chimera')
    bossOpen.cycle = 'recovery'
    bossOpen.phaseLeft = 1.2
    bossOpen.activeMoveId = 'armor_charge'
    open = tick(open, 0.016, press({ skillTail: true }))
    expect(preyOf(open, 'alpha_chimera').statuses.flipped).toBeGreaterThan(0)
    expect(preyOf(open, 'alpha_chimera').statuses.flipped).toBeLessThanOrEqual(limit.maxDuration)

    const flipped = preyOf(open, 'alpha_chimera')
    const hpFlipped = flipped.hp
    open.player.x = flipped.x
    open.player.y = flipped.y - 1.15
    open.player.facingX = 0
    open.player.facingY = 1
    open.hitstop = 0
    open = tick(open, 0.016, press({ attack: true }))
    open = tick(open, 0.12, idle)
    const lost = hpFlipped - preyOf(open, 'alpha_chimera').hp
    expect(lost).toBe(Math.max(1, Math.floor(open.rules.player.combo[0]!.damage * (limit.damagePercent / 100) + 1e-9)))
  })

  it('uses skillBreakPercent instead of the counter multiplier for pincer skills on an unflipped boss', () => {
    const loaded = data()
    const limit = loaded.preyById.alpha_chimera!.traits.flipLimit!
    expect(limit.skillBreakPercent).toBe(100)
    const pincer = loaded.partsById.pincer!
    let state = standBehind(createRun(loaded, { seed: 12, startAt: 'boss', grantParts: ['pincer'] }), 'alpha_chimera')
    const boss = preyOf(state, 'alpha_chimera')
    boss.cycle = 'recovery'
    boss.phaseLeft = 1.2
    const before = boss.break
    state = tick(state, 0.016, press({ skillTail: true }))
    const gained = preyOf(state, 'alpha_chimera').break - before
    const expected = Math.max(
      1,
      Math.floor(
        (pincer.effect.break ?? 0) *
          loaded.rules.break.recoveryMultiplier *
          ((limit.skillBreakPercent ?? 100) / 100) +
          1e-9,
      ),
    )
    expect(gained).toBe(expected)
    expect(gained).toBeLessThan(
      Math.floor((pincer.effect.break ?? 0) * loaded.rules.break.recoveryMultiplier * loaded.rules.break.counterMultiplier + 1e-9),
    )
  })
})

describe('boss', () => {
  it('uses front armour, flight and stealth, and can be jumped to', () => {
    let state = createRun(data(), {
      seed: 11,
      startAt: 'boss',
      grantParts: ['pincer', 'wings', 'tentacle'],
    })
    expect(state.bossSpawned).toBe(true)
    const boss = preyOf(state, 'alpha_chimera')
    expect(boss.role).toBe('boss')
    const def = state.data.preyById.alpha_chimera!
    expect(def.traits.frontArmor).not.toBeNull()
    expect(def.traits.flight).not.toBeNull()
    expect(def.traits.stealth).not.toBeNull()
    expect(def.moves.map((move) => move.type)).toEqual(['charge', 'dive', 'vanish'])

    const front = attackOnce(standInFront(state, 'alpha_chimera'))
    const back = attackOnce(standBehind(state, 'alpha_chimera'))
    expect(preyOf(front, 'alpha_chimera').maxHp - preyOf(front, 'alpha_chimera').hp).toBeLessThan(
      preyOf(back, 'alpha_chimera').maxHp - preyOf(back, 'alpha_chimera').hp,
    )

    const flying = standBehind(state, 'alpha_chimera')
    preyOf(flying, 'alpha_chimera').statuses.airborne = 2
    const airHp = preyOf(flying, 'alpha_chimera').hp
    expect(preyOf(attackOnce(flying), 'alpha_chimera').hp).toBe(airHp)
  })
})

describe('auto face and attack feedback', () => {
  it('picks the nearest attackable prey within autoFaceRange and ignores the rest', () => {
    const state = createRun(data(), { seed: 8 })
    const range = state.data.tuning.autoFaceRange
    expect(range).toBe(3.5)
    const near = preyOf(state, 'chameleon')
    const far = preyOf(state, 'iron_beetle')
    const hidden = preyOf(state, 'night_bat')
    state.player.x = 12
    state.player.y = 8
    near.x = 13.2
    near.y = 8
    near.alive = true
    far.x = 12
    far.y = 8 + range + 0.4
    hidden.x = 12.4
    hidden.y = 8
    hidden.statuses.invisible = 2
    hidden.revealed = false
    const picked = pickAutoFaceTarget(state.player, state.prey, range)
    expect(picked?.id).toBe(near.id)

    near.alive = false
    hidden.revealed = true
    const revealed = pickAutoFaceTarget(state.player, state.prey, range)
    expect(revealed?.id).toBe(hidden.id)

    hidden.statuses.downed = 2
    expect(pickAutoFaceTarget(state.player, state.prey, range)).toBeNull()
  })

  it('turns toward a side prey and hits it with a basic attack', () => {
    let state = createRun(data(), { seed: 9 })
    for (const other of state.prey) {
      if (other.defId !== 'chameleon') {
        other.alive = false
        other.devoured = true
      }
    }
    const prey = preyOf(state, 'chameleon')
    prey.aggro = true
    prey.cycle = 'recovery'
    prey.phaseLeft = 2
    prey.pose = 'recover'
    state.player.x = prey.x - 1.2
    state.player.y = prey.y
    state.player.facingX = 0
    state.player.facingY = -1
    const hp = prey.hp
    state = tick(state, 0.016, press({ attack: true }))
    expect(state.player.facingX).toBeGreaterThan(0.7)
    state = tick(state, 0.12, idle)
    expect(preyOf(state, 'chameleon').hp).toBeLessThan(hp)
    expect(state.lastHitKind).not.toBe('none')
  })

  it('reports air, invisible, and beetle-front misses', () => {
    let air = standBehind(createRun(data(), { seed: 10 }), 'night_bat')
    preyOf(air, 'night_bat').statuses.airborne = 2
    air = attackOnce(air)
    expect(air.lastHitKind).toBe('miss_air')
    expect(air.floats.some((floater) => floater.text === '够不着')).toBe(true)

    let hidden = standBehind(createRun(data(), { seed: 11 }), 'chameleon')
    preyOf(hidden, 'chameleon').statuses.invisible = 2
    preyOf(hidden, 'chameleon').revealed = false
    hidden = attackOnce(hidden)
    expect(hidden.lastHitKind).toBe('miss_invis')
    expect(hidden.floats.some((floater) => floater.text === '看不见')).toBe(true)

    let front = standInFront(createRun(data(), { seed: 12 }), 'iron_beetle')
    front = attackOnce(front)
    expect(front.lastHitKind).toBe('armor')
    expect(front.floats.some((floater) => floater.text === '硬壳挡住')).toBe(true)
  })
})
