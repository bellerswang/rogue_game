import type { GameData, PartDef, PreyDef, RunState, SlotId } from './sim/types'

export interface StartChoiceConfig {
  count: number
  pool: string[]
}

export interface PreviewPart {
  id: string
  name: string
}

export interface PreyPreview {
  drops: PreviewPart[]
  weakTo: PreviewPart[]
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
  return { count, pool }
}

export function rollStartChoice(pool: string[], count: number, rng: () => number): string[] {
  const bag = [...pool]
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1))
    const swap = bag[i]!
    bag[i] = bag[j]!
    bag[j] = swap
  }
  return bag.slice(0, Math.min(count, bag.length))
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

export function preyPreview(data: GameData, prey: PreyDef): PreyPreview {
  const drops = (prey.drops ?? []).map((id) => resolvePreviewPart(data, id))
  const weakTo = (prey.weakTo ?? []).map((token) => resolvePreviewPart(data, token))
  const dropText = names(drops)
  const weakText = names(weakTo)
  const compact = [dropText, weakText].filter(Boolean).join(' · ')
  const expanded = weakText ? `掉落：${dropText} · 怕：${weakText}` : `掉落：${dropText}`
  return { drops, weakTo, compact, expanded }
}

export function recapContent(state: RunState): { slots: RecapSlot[] } {
  const slots = (['head', 'back', 'tail'] as SlotId[]).map((slot) => {
    const id = state.player.slots[slot]
    const part: PartDef | undefined = id ? state.data.partsById[id] : undefined
    return { slot, label: SLOT_LABEL[slot], name: part?.name ?? '空' }
  })
  return { slots }
}
