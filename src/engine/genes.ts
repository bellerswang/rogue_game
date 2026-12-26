import { getGene } from '../data'
import type { Gene, Pet } from '../types/game'
import { debuffStackCount } from './status'

export function genesOf(geneIds: string[]): Gene[] {
  return geneIds.map((id) => getGene(id))
}

export function petGenes(pet: Pet): Gene[] {
  return genesOf(pet.geneIds)
}

export function hasTrigger(pet: Pet, trigger: Gene['trigger']): Gene[] {
  return petGenes(pet).filter((g) => g.trigger === trigger)
}

export function passiveSpdMod(pet: Pet): number {
  return petGenes(pet).reduce((sum, g) => sum + (g.effect.spdMod ?? 0), 0)
}

export function passiveAtkMod(pet: Pet, isFrontline: boolean): number {
  let mod = 0
  for (const gene of petGenes(pet)) {
    if (gene.effect.atkMod) mod += gene.effect.atkMod
    if (gene.effect.atkBonusPerDebuffStack) {
      mod += gene.effect.atkBonusPerDebuffStack * debuffStackCount(pet.statuses)
    }
    if (isFrontline && gene.effect.frontlineAtkMod) mod += gene.effect.frontlineAtkMod
  }
  return mod
}

export function maxHpMod(geneIds: string[]): number {
  return genesOf(geneIds).reduce((sum, g) => sum + (g.effect.maxHpMod ?? 0), 0)
}

export function preventsHealing(pet: Pet): boolean {
  return petGenes(pet).some((g) => g.effect.preventHealing)
}

export function effectiveAtk(pet: Pet, isFrontline: boolean): number {
  return Math.max(1, pet.atk + passiveAtkMod(pet, isFrontline))
}

export function effectiveSpd(pet: Pet): number {
  const slow = pet.statuses.find((s) => s.status === 'slow')
  return Math.max(0, pet.spd + passiveSpdMod(pet) - (slow?.stacks ?? 0))
}

export function tacticalCooldown(base: number, pet: Pet): number {
  const haste = petGenes(pet).find((g) => g.effect.tacticalCooldownMod !== undefined)
  if (!haste) return base
  const reduced = base + (haste.effect.tacticalCooldownMod ?? 0)
  return Math.max(haste.effect.minCooldown ?? 1, reduced)
}
