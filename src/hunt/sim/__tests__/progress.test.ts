import { describe, expect, it } from 'vitest'
import absorbJson from '../../data/absorb.json'
import partsJson from '../../data/parts.json'
import preyJson from '../../data/prey.json'
import rulesJson from '../../data/rules.json'
import { loadGameData } from '../data'
import { chooseStartPart, createRun, openStartChoice } from '../run'
import { preyPreview, recapContent, rollStartChoice, readStartChoice } from '../../configAdapter'
import type { GameData } from '../types'

function data(): GameData {
  return loadGameData({
    rules: rulesJson,
    prey: preyJson,
    parts: partsJson,
    absorb: absorbJson,
  })
}

function seq(values: number[]): () => number {
  let i = 0
  return () => {
    const value = values[Math.min(i, values.length - 1)] ?? 0
    i += 1
    return value
  }
}

describe('start choice', () => {
  it('rolls the configured count from the pool with no duplicates', () => {
    const loaded = data()
    const choice = readStartChoice(loaded)
    expect(choice.count).toBe(loaded.tuning.startChoiceCount)
    const rolled = rollStartChoice(choice.pool, choice.count, seq([0.1, 0.8, 0.3, 0.6, 0.2]))
    expect(rolled).toHaveLength(choice.count)
    expect(new Set(rolled).size).toBe(rolled.length)
    for (const id of rolled) expect(choice.pool).toContain(id)
  })

  it('falls back to every base part when the pool is missing', () => {
    const loaded = data()
    const choice = readStartChoice({
      ...loaded,
      rules: { ...loaded.rules, startChoice: { count: 3 } },
    })
    const baseIds = loaded.parts.filter((part) => part.category === 'base').map((part) => part.id)
    expect(choice.pool).toEqual(baseIds)
    expect(choice.count).toBe(3)
  })

  it('equips the picked start part onto its slot', () => {
    let state = createRun(data(), { seed: 21, rng: seq([0.2, 0.7, 0.4, 0.9]) })
    state = openStartChoice(state)
    expect(state.phase).toBe('startPick')
    expect(state.startChoices).toHaveLength(readStartChoice(state.data).count)
    const picked = state.startChoices[0]!
    state = chooseStartPart(state, picked)
    const part = state.data.partsById[picked]!
    expect(state.player.slots[part.slot]).toBe(picked)
    expect(state.phase).toBe('play')
  })
})

describe('prey preview labels', () => {
  it('builds drop and weak-to label data, and treats missing weakTo as empty', () => {
    const loaded = data()
    const beetle = loaded.preyById.iron_beetle!
    const preview = preyPreview(loaded, beetle)
    expect(preview.drops.map((item) => item.id)).toEqual(beetle.drops)
    expect(preview.drops.every((item) => item.name.length > 0)).toBe(true)
    expect(preview.weakTo.map((item) => item.id)).toEqual(beetle.weakTo)
    expect(preview.compact.length).toBeGreaterThan(0)
    expect(preview.expanded).toContain('掉落：')
    expect(preview.expanded).toContain('怕：')
    expect(preview.compact).toContain('怕 ')
    expect(preview.compact).not.toMatch(/怕\d/)
    expect(preview.weakFamilies.map((item) => item.name)).toEqual(['钳', '翼', '壳'])

    const missing = preyPreview(loaded, { ...beetle, weakTo: undefined, counterPartIds: [] })
    expect(missing.weakTo).toEqual([])
    const fallback = preyPreview(loaded, { ...beetle, weakTo: undefined })
    expect(fallback.weakTo.map((item) => item.id)).toEqual(beetle.counterPartIds)

    const tagged = preyPreview(loaded, { ...beetle, weakTo: ['dive_grab', 'pincer'] })
    expect(tagged.weakTo.map((item) => item.name)).toEqual(['俯冲抓取', '钳子'])
    expect(tagged.weakFamilies.map((item) => item.name)).toEqual(['翼', '钳'])
    expect(tagged.expanded).toContain('怕：翼/钳')
  })
})

describe('run recap', () => {
  it('lists equipped part names for head, back and tail', () => {
    const state = createRun(data(), {
      seed: 22,
      grantParts: ['long_tentacle', 'wings', 'dive_grab'],
    })
    const recap = recapContent(state)
    expect(state.player.maxHp).toBe(state.rules.player.hp)
    expect(recap.slots).toEqual([
      { slot: 'head', label: '头部', name: '缠绕触须' },
      { slot: 'back', label: '背部', name: '翅膀' },
      { slot: 'tail', label: '尾部', name: '俯冲抓取' },
    ])
  })
})
