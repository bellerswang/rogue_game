import type { StatusId, StatusInstance } from '../types/game'

export const DEBUFFS: StatusId[] = ['burn', 'poison', 'slow']
export const BUFFS: StatusId[] = ['thorns', 'charge']

export const STATUS_LABEL: Record<StatusId, string> = {
  burn: '灼烧',
  poison: '中毒',
  thorns: '反伤',
  slow: '减速',
  charge: '蓄电',
}

export function cloneStatuses(statuses: StatusInstance[]): StatusInstance[] {
  return statuses.map((s) => ({ ...s }))
}

export function getStatus(statuses: StatusInstance[], id: StatusId): StatusInstance | undefined {
  return statuses.find((s) => s.status === id)
}

export function addStatus(
  statuses: StatusInstance[],
  status: StatusId,
  stacks: number,
  duration: number,
): StatusInstance[] {
  const next = cloneStatuses(statuses)
  const existing = next.find((s) => s.status === status)
  if (existing) {
    existing.stacks += stacks
    existing.duration = Math.max(existing.duration, duration)
  } else {
    next.push({ status, stacks, duration })
  }
  return next
}

export function removeDebuffs(statuses: StatusInstance[]): { statuses: StatusInstance[]; removed: number } {
  const kept = statuses.filter((s) => !DEBUFFS.includes(s.status))
  return { statuses: kept, removed: statuses.length - kept.length }
}

export function debuffStackCount(statuses: StatusInstance[]): number {
  return statuses
    .filter((s) => DEBUFFS.includes(s.status))
    .reduce((sum, s) => sum + s.stacks, 0)
}

export function tickDurations(statuses: StatusInstance[]): StatusInstance[] {
  return statuses
    .map((s) => ({ ...s, duration: s.duration - 1 }))
    .filter((s) => s.duration > 0 && s.stacks > 0)
}
