export interface Vitality {
  hp: number
  shield: number
  maxHp: number
}

export interface DamageResult {
  hp: number
  shield: number
  hpDamage: number
  shieldDamage: number
}

export function applyDamage(target: Vitality, amount: number, pierceShield = false): DamageResult {
  const incoming = Math.max(0, Math.round(amount))
  if (pierceShield) {
    const hpDamage = Math.min(target.hp, incoming)
    return {
      hp: target.hp - hpDamage,
      shield: target.shield,
      hpDamage,
      shieldDamage: 0,
    }
  }
  const shieldDamage = Math.min(target.shield, incoming)
  const leftover = incoming - shieldDamage
  const hpDamage = Math.min(target.hp, leftover)
  return {
    hp: target.hp - hpDamage,
    shield: target.shield - shieldDamage,
    hpDamage,
    shieldDamage,
  }
}

export function applyHeal(target: Vitality, amount: number): { hp: number; healed: number } {
  const healed = Math.max(0, Math.min(target.maxHp - target.hp, Math.round(amount)))
  return { hp: target.hp + healed, healed }
}
