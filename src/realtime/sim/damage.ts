export interface DamageTarget {
  hp: number
  maxHp?: number
  shield: number
  dashInvulnerable?: number
  hitProtect?: number
  invulnerable?: number
}

export function applyDamage(
  target: DamageTarget,
  amount: number,
  kind: 'direct' | 'dot' = 'direct',
): { dealt: number; blocked: boolean } {
  if (amount <= 0) return { dealt: 0, blocked: false }
  const dash = target.dashInvulnerable ?? target.invulnerable ?? 0
  if (dash > 0) return { dealt: 0, blocked: true }
  if (kind === 'direct' && (target.hitProtect ?? 0) > 0) return { dealt: 0, blocked: true }
  let remaining = amount
  let dealt = 0
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, remaining)
    target.shield -= absorbed
    remaining -= absorbed
    dealt += absorbed
  }
  if (remaining > 0) {
    const hpLoss = Math.min(target.hp, remaining)
    target.hp -= hpLoss
    dealt += hpLoss
  }
  if (target.hp < 0) target.hp = 0
  return { dealt, blocked: false }
}
