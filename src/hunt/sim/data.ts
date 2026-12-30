import tuningJson from '../data/tuning.json'
import {
  EFFECT_TYPES,
  MOVE_TYPES,
  SLOT_IDS,
  STATUS_TYPES,
  type AbsorbDef,
  type GameData,
  type MoveDef,
  type PartDef,
  type PreyDef,
  type RulesDef,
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

export function assertKnownStatus(type: string): void {
  if (!(STATUS_TYPES as readonly string[]).includes(type)) {
    throw new Error(`unknown status type: ${type}`)
  }
}

function assertMove(move: MoveDef, where: string): void {
  try {
    assertKnownMove(move.type)
  } catch {
    throw new Error(`unknown move type: ${move.type} (${where})`)
  }
  if (move.selfState) {
    try {
      assertKnownStatus(move.selfState)
    } catch {
      throw new Error(`unknown status type: ${move.selfState} (${where})`)
    }
  }
}

export function loadGameData(raw: {
  rules: unknown
  prey: unknown
  parts: unknown
  absorb: unknown
  tuning?: unknown
}): GameData {
  const rules = raw.rules as RulesDef
  const prey = raw.prey as PreyDef[]
  const parts = raw.parts as PartDef[]
  const absorb = raw.absorb as AbsorbDef
  const tuning = (raw.tuning ?? tuningJson) as TuningDef

  if (!rules?.player?.combo?.length) throw new Error('invalid rules: missing player.combo')
  if (!Array.isArray(prey) || prey.length === 0) throw new Error('invalid prey')
  if (!Array.isArray(parts) || parts.length === 0) throw new Error('invalid parts')
  if (!absorb?.grades?.S || !absorb.grades.A || !absorb.grades.B) throw new Error('invalid absorb')

  const preyById: Record<string, PreyDef> = {}
  for (const item of prey) {
    if (!item.moves?.length) throw new Error(`prey ${item.id} missing moves`)
    if (!item.movePattern?.length) throw new Error(`prey ${item.id} missing movePattern`)
    for (const move of item.moves) assertMove(move, item.id)
    for (const id of item.movePattern) {
      if (!item.moves.some((move) => move.id === id)) {
        throw new Error(`prey ${item.id} movePattern references missing move ${id}`)
      }
    }
    preyById[item.id] = item
  }

  const partsById: Record<string, PartDef> = {}
  for (const part of parts) {
    if (!(SLOT_IDS as readonly string[]).includes(part.slot)) {
      throw new Error(`part ${part.id} has invalid slot`)
    }
    try {
      assertKnownEffect(part.effect.type)
    } catch {
      throw new Error(`unknown effect type: ${part.effect.type} (${part.id})`)
    }
    partsById[part.id] = part
  }

  return { rules, prey, parts, absorb, tuning, preyById, partsById }
}
