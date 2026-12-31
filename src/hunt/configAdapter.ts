import type { GameData, PartDef, PreyDef, RunState, SlotId } from './sim/types'

export interface StartChoiceConfig {
  count: number
  pool: string[]
  pick: number
  distinct: boolean
  required: boolean
  pause: boolean
  autoEquip: boolean
}

export interface PreviewPart {
  id: string
  name: string
}

export interface PreyPreview {
  drops: PreviewPart[]
  weakTo: PreviewPart[]
  dropFamilies: PreviewPart[]
  weakFamilies: PreviewPart[]
  compact: string
  expanded: string
}

export interface RecapSlot {
  slot: SlotId
  label: string
  name: string
}

const SLOT_LABEL: Record<SlotId, string> = { head: '头部', back: '背部', tail: '尾部' }

function basePartIds(data: GameData): string[] {
  return data.parts.filter((part) => part.category === 'base').map((part) => part.id)
}

export function readStartChoice(data: GameData): StartChoiceConfig {
  const raw = data.rules.startChoice
  const poolSource = raw?.pool?.length ? raw.pool : basePartIds(data)
  const pool = poolSource.filter((id) => Boolean(data.partsById[id]))
  const count = Math.max(0, Math.min(raw?.count ?? data.tuning.startChoiceCount, pool.length))
  return {
    count,
    pool,
    pick: raw?.pick ?? 1,
    distinct: raw?.distinct ?? true,
    required: raw?.required ?? true,
    pause: raw?.pause ?? true,
    autoEquip: raw?.autoEquip ?? true,
  }
}

export function rollStartChoice(pool: string[], count: number, rng: () => number, distinct = true): string[] {
  if (!distinct) {
    return Array.from({ length: Math.min(count, pool.length) }, () => pool[Math.floor(rng() * pool.length)]!).filter(Boolean)
  }
  const bag = [...pool]
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const swap = bag[i]!
    bag[i] = bag[j]!
    bag[j] = swap
  }
  return bag.slice(0, Math.min(count, bag.length))
}

export function weaknessIds(prey: PreyDef): string[] {
  if (prey.weakTo) return prey.weakTo
  return prey.counterPartIds ?? []
}

function resolvePreviewPart(data: GameData, token: string): PreviewPart {
  const part = data.partsById[token]
  if (part) return { id: part.id, name: part.name }
  const family = data.parts.find((item) => item.family === token || item.category === token)
  if (family) return { id: token, name: family.name }
  return { id: token, name: token }
}

function names(parts: PreviewPart[]): string {
  return parts.map((part) => part.name).join('/')
}

function baseFamiliesOf(data: GameData, partId: string): string[] {
  const part = data.partsById[partId]
  if (!part) return []
  if (part.category === 'fusion' && part.fusedFrom?.length) {
    return part.fusedFrom.flatMap((source) => baseFamiliesOf(data, source))
  }
  return [part.family]
}

function familyGlyph(data: GameData, family: string): PreviewPart {
  const glyph = data.tuning.preyFamilyGlyphs[family]
  const base = data.parts.find((part) => part.category === 'base' && (part.id === family || part.family === family))
  return { id: family, name: glyph ?? base?.name.slice(0, 1) ?? family }
}

function collapseFamilies(data: GameData, ids: string[]): PreviewPart[] {
  const seen = new Set<string>()
  const families: PreviewPart[] = []
  for (const id of ids) {
    for (const family of baseFamiliesOf(data, id)) {
      if (seen.has(family)) continue
      seen.add(family)
      families.push(familyGlyph(data, family))
    }
  }
  return families
}

export function preyPreview(data: GameData, prey: PreyDef): PreyPreview {
  const drops = (prey.drops ?? []).map((id) => resolvePreviewPart(data, id))
  const weakTo = weaknessIds(prey).map((token) => resolvePreviewPart(data, token))
  const dropFamilies = collapseFamilies(data, prey.drops ?? [])
  const weakFamilies = collapseFamilies(data, weaknessIds(prey))
  const dropText = names(dropFamilies)
  const weakText = names(weakFamilies)
  const compact = weakText ? `掉 ${dropText} · 怕 ${weakText}` : `掉 ${dropText}`
  const expanded = weakText ? `掉落：${dropText}\n怕：${weakText}` : `掉落：${dropText}`
  return { drops, weakTo, dropFamilies, weakFamilies, compact, expanded }
}

export function recapContent(state: RunState): { slots: RecapSlot[] } {
  const slots = (['head', 'back', 'tail'] as SlotId[]).map((slot) => {
    const id = state.player.slots[slot]
    const part: PartDef | undefined = id ? state.data.partsById[id] : undefined
    return { slot, label: SLOT_LABEL[slot], name: part?.name ?? '空' }
  })
  return { slots }
}
