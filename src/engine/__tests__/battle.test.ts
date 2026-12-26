import { describe, expect, it } from 'vitest'
import { getEnemyByStage, getSkill, getSpecies } from '../../data'
import type { BattleState, Pet } from '../../types/game'
import {
  applyDamage,
  createPetFromSpecies,
  executePlayerSkill,
  getCurrentIntent,
  getTypeMultiplier,
  getTypeRelation,
  startBattle,
  switchActivePet,
  takeTurn,
} from '../index'

function living(pet: Pet, patch: Partial<Pet> = {}): Pet {
  return { ...pet, ...patch, fainted: false }
}

function battleWith(speciesIds: string[], stage = 1): BattleState {
  const squad = speciesIds.map((id, i) => createPetFromSpecies(getSpecies(id), { uid: `p${i}` }))
  return startBattle(squad, getEnemyByStage(stage))
}

describe('type multipliers', () => {
  it('applies the 4-element cycle at ×1.5 / ×0.7 / ×1.0', () => {
    expect(getTypeMultiplier('fire', 'grass')).toBe(1.5)
    expect(getTypeMultiplier('grass', 'water')).toBe(1.5)
    expect(getTypeMultiplier('water', 'electric')).toBe(1.5)
    expect(getTypeMultiplier('electric', 'fire')).toBe(1.5)

    expect(getTypeMultiplier('grass', 'fire')).toBe(0.7)
    expect(getTypeMultiplier('water', 'grass')).toBe(0.7)
    expect(getTypeMultiplier('electric', 'water')).toBe(0.7)
    expect(getTypeMultiplier('fire', 'electric')).toBe(0.7)

    expect(getTypeMultiplier('fire', 'fire')).toBe(1)
    expect(getTypeMultiplier('fire', 'water')).toBe(1)
    expect(getTypeRelation('fire', 'grass')).toBe('super')
    expect(getTypeRelation('grass', 'fire')).toBe('resist')
    expect(getTypeRelation('fire', 'water')).toBe('neutral')
  })

  it('scales skill damage by the type multiplier', () => {
    const state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 2)
    const before = state.enemy.hp
    const next = executePlayerSkill(state, 'sk_fire_claw')
    const dealt = before - next.enemy.hp
    const fox = getSpecies('sp_ember_fox')
    expect(dealt).toBe(Math.round(fox.baseStats.atk * 1.0 * 1.5))
    expect(next.events.some((e) => e.type === 'damage' && e.relation === 'super')).toBe(true)
  })
})

describe('shield absorption', () => {
  it('absorbs damage with shield before HP', () => {
    const result = applyDamage({ hp: 20, shield: 8, maxHp: 20 }, 5)
    expect(result.shieldDamage).toBe(5)
    expect(result.hpDamage).toBe(0)
    expect(result.hp).toBe(20)
    expect(result.shield).toBe(3)
  })

  it('spills leftover damage into HP after shield breaks', () => {
    const result = applyDamage({ hp: 20, shield: 4, maxHp: 20 }, 10)
    expect(result.shieldDamage).toBe(4)
    expect(result.hpDamage).toBe(6)
    expect(result.hp).toBe(14)
    expect(result.shield).toBe(0)
  })

  it('lets bubble wall soak the next incoming hit', () => {
    let state = battleWith(['sp_tide_crab', 'sp_ember_fox', 'sp_volt_lynx'], 1)
    state = {
      ...state,
      squad: state.squad.map((p, i) => (i === 0 ? living(p, { spd: 99 }) : p)),
      enemy: { ...state.enemy, spd: 1 },
    }
    const afterShield = executePlayerSkill(state, 'sk_bubble_wall')
    expect(afterShield.squad[0].shield).toBeGreaterThanOrEqual(10)
    const hpBefore = afterShield.squad[0].hp
    const afterHit = takeTurn(afterShield, { type: 'skill', skillId: 'sk_water_jet' })
    const crab = afterHit.squad[0]
    expect(crab.hp).toBe(hpBefore)
    expect(crab.shield).toBeLessThan(afterShield.squad[0].shield)
  })
})

describe('cooldowns', () => {
  it('puts tactical skills on cooldown and blocks reuse until it expires', () => {
    let state = battleWith(['sp_tide_crab', 'sp_ember_fox', 'sp_volt_lynx'], 1)
    state = executePlayerSkill(state, 'sk_bubble_wall')
    const crab = state.squad[0]
    expect(crab.cooldowns.sk_bubble_wall).toBe(getSkill('sk_bubble_wall').cooldown)
    expect(() => executePlayerSkill(state, 'sk_bubble_wall')).toThrow(/冷却/)

    state = takeTurn(
      startBattle(
        [createPetFromSpecies(getSpecies('sp_tide_crab'), { uid: 'c' })].concat(
          battleWith(['sp_ember_fox', 'sp_volt_lynx']).squad.slice(1),
        ),
        getEnemyByStage(1),
      ),
      { type: 'skill', skillId: 'sk_bubble_wall' },
    )
    expect(state.squad[0].cooldowns.sk_bubble_wall).toBeGreaterThan(0)
    expect(() => takeTurn(state, { type: 'skill', skillId: 'sk_bubble_wall' })).toThrow(/冷却/)
  })
})

describe('switching', () => {
  it('rotates a living bench pet into the active slot', () => {
    const state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 1)
    const next = switchActivePet(state, 1)
    expect(next.activeIndex).toBe(1)
    expect(next.squad[1].speciesId).toBe('sp_tide_crab')
    expect(next.events.some((e) => e.type === 'switch')).toBe(true)
  })

  it('triggers onSwitchIn genes such as 登场硬壳', () => {
    const state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 1)
    const next = switchActivePet(state, 1)
    expect(next.squad[1].shield).toBe(6)
  })

  it('rejects switching to a fainted pet', () => {
    const state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 1)
    const fainted: BattleState = {
      ...state,
      squad: state.squad.map((p, i) => (i === 1 ? { ...p, hp: 0, fainted: true } : p)),
    }
    expect(() => switchActivePet(fainted, 1)).toThrow(/无法/)
  })
})

describe('gene triggers', () => {
  it('applies 静电护膜 shield at battle start', () => {
    const state = battleWith(['sp_coil_eel', 'sp_ember_fox', 'sp_tide_crab'], 1)
    expect(state.squad[0].shield).toBe(5)
  })

  it('adds burn on basic attacks for 火星附着', () => {
    const state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 1)
    const next = executePlayerSkill(state, 'sk_fire_claw')
    const burn = next.enemy.statuses.find((s) => s.status === 'burn')
    expect(burn?.stacks).toBe(1)
  })

  it('reflects true damage when 玻璃反刺 is hit', () => {
    let state = battleWith(['sp_thorn_slime', 'sp_ember_fox', 'sp_tide_crab'], 1)
    state = {
      ...state,
      squad: state.squad.map((p, i) => (i === 0 ? living(p, { spd: 1, shield: 0 }) : p)),
      enemy: { ...state.enemy, spd: 99, hp: 24, shield: 0 },
    }
    const next = takeTurn(state, { type: 'skill', skillId: 'sk_vine_whip' })
    expect(next.enemy.hp).toBeLessThan(24 - 4)
    expect(next.events.some((e) => e.type === 'message' && e.text.includes('反刺'))).toBe(true)
  })

  it('grants frontline shield from backline 后台寄生 at turn end', () => {
    let state = battleWith(['sp_ember_fox', 'sp_abyss_leech', 'sp_tide_crab'], 1)
    state = {
      ...state,
      squad: state.squad.map((p, i) => (i === 0 ? living(p, { shield: 0, spd: 99 }) : p)),
      enemy: { ...state.enemy, spd: 1 },
    }
    const next = takeTurn(state, { type: 'skill', skillId: 'sk_fire_claw' })
    expect(next.squad[0].shield).toBeGreaterThanOrEqual(3)
  })

  it('prevents healing for 剧毒体质', () => {
    let state = battleWith(['sp_spore_moth', 'sp_ember_fox', 'sp_tide_crab'], 1)
    state = {
      ...state,
      squad: state.squad.map((p, i) =>
        i === 0 ? living(p, { hp: 10, statuses: [{ status: 'poison', stacks: 2, duration: 3 }] }) : p,
      ),
    }
    const next = executePlayerSkill(state, 'sk_cleanse_breeze')
    expect(next.squad[0].hp).toBe(10)
    expect(next.squad[0].statuses.some((s) => s.status === 'poison')).toBe(false)
  })
})

describe('enemy intent telegraph', () => {
  it('exposes the current intentPattern step before the player acts', () => {
    const state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 1)
    const intent = getCurrentIntent(state)
    expect(intent.name).toBe('电弧轻击')
    expect(intent.kind).toBe('attack')
    expect(intent.damage).toBe(5)
  })

  it('advances the intent loop after the enemy acts', () => {
    let state = battleWith(['sp_ember_fox', 'sp_tide_crab', 'sp_volt_lynx'], 1)
    state = takeTurn(state, { type: 'skill', skillId: 'sk_fire_claw' })
    if (state.result === 'ongoing') {
      expect(getCurrentIntent(state).name).toBe('静电蓄能')
    }
  })
})
