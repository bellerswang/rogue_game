import tuningJson from '../data/tuning.json'
import {
  BEHAVIOR_TYPES,
  EFFECT_TYPES,
  MOVE_TYPES,
  SLOT_IDS,
  STATUS_TYPES,
  type BossDef,
  type GameData,
  type MonsterDef,
  type MoveDef,
  type PartDef,
  type RulesDef,
  type StatusSpec,
  type TuningDef,
} from './types'

export function assertKnownEffect(type: string): void {
  if (!(EFFECT_TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown effect type: ${type}`)
  }
}

export function assertKnownMove(type: string): void {
  if (!(MOVE_TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown move type: ${type}`)
  }
}

export function assertKnownBehavior(type: string): void {
  if (!(BEHAVIOR_TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown behavior type: ${type}`)
  }
}

export function assertKnownStatus(type: string): void {
  if (!(STATUS_TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown status type: ${type}`)
  }
}

function assertStatus(status: StatusSpec | undefined, where: string): void {
  if (!status) return
  try {
    assertKnownStatus(status.type)
  } catch {
    throw new Error(`unknown status type: ${status.type} (${where})`)
  }
}

function assertMove(move: MoveDef, where: string): void {
  assertKnownMove(move.type)
  assertStatus(move.status, where)
}

export function loadGameData(raw: {
  rules: unknown
  monsters: unknown
  parts: unknown
  boss: unknown
  tuning?: unknown
}): GameData {
  const rules = raw.rules as RulesDef
  const monsters = raw.monsters as MonsterDef[]
  const parts = raw.parts as PartDef[]
  const boss = raw.boss as BossDef
  const tuning = (raw.tuning ?? tuningJson) as TuningDef

  if (!rules?.skeleton?.defaultActive?.effect) {
    throw new Error('invalid rules: missing skeleton.defaultActive')
  }
  assertKnownEffect(rules.skeleton.defaultActive.effect.type)

  if (!Array.isArray(monsters) || monsters.length === 0) throw new Error('invalid monsters')
  if (!Array.isArray(parts) || parts.length === 0) throw new Error('invalid parts')

  const monstersById: Record<string, MonsterDef> = {}
  for (const monster of monsters) {
    assertKnownBehavior(monster.behavior)
    if (!monster.leader?.moves) throw new Error(`monster ${monster.id} missing leader moves`)
    for (const move of monster.leader.moves) assertMove(move, `${monster.id} leader`)
    monstersById[monster.id] = monster
  }

  const partsById: Record<string, PartDef> = {}
  for (const part of parts) {
    assertKnownEffect(part.effect.type)
    assertStatus(part.effect.status, part.id)
    if (!(SLOT_IDS as readonly string[]).includes(part.slot)) {
      throw new Error(`unknown slot: ${part.slot}`)
    }
    if (part.kind === 'active' && part.slot !== 'head') {
      throw new Error(`active part ${part.id} must use the head slot`)
    }
    if (part.kind === 'active' && part.effect.cooldown === undefined) {
      throw new Error(`active part ${part.id} missing effect.cooldown`)
    }
    if (!monstersById[part.monsterId]) throw new Error(`part ${part.id} references unknown monster`)
    partsById[part.id] = part
  }

  for (const monster of monsters) {
    if (!partsById[monster.smallPartId] || !partsById[monster.bigPartId]) {
      throw new Error(`monster ${monster.id} references missing parts`)
    }
  }

  if (!boss?.moves) throw new Error('invalid boss')
  for (const move of boss.moves) assertMove(move, 'boss')

  if (tuning.packCenters.length !== rules.packsPerMap) {
    throw new Error('tuning.packCenters must match packsPerMap')
  }

  return { rules, monsters, parts, boss, tuning, monstersById, partsById }
}

export function scaleStat(base: number, multiplier: number): number {
  return Math.floor(base * multiplier + 0.5 + 0.000001)
}
