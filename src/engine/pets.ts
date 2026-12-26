import { getSpecies } from '../data'
import type { Pet, PetTier, Species } from '../types/game'
import { maxHpMod } from './genes'

let uidSeq = 0

export function nextUid(prefix: string): string {
  uidSeq += 1
  return `${prefix}_${uidSeq}`
}

export interface CreatePetOptions {
  uid?: string
  tier?: PetTier
  extraGeneIds?: string[]
  bonusHp?: number
  bonusAtk?: number
  bonusSpd?: number
}

export function createPetFromSpecies(species: Species, options: CreatePetOptions = {}): Pet {
  const geneIds = [species.innateGeneId, ...(options.extraGeneIds ?? [])]
  const maxHp = Math.max(1, species.baseStats.hp + (options.bonusHp ?? 0) + maxHpMod(geneIds))
  return {
    uid: options.uid ?? nextUid(species.id),
    speciesId: species.id,
    name: species.name,
    element: species.element,
    emoji: species.emoji,
    desc: species.desc,
    maxHp,
    hp: maxHp,
    atk: species.baseStats.atk + (options.bonusAtk ?? 0),
    spd: species.baseStats.spd + (options.bonusSpd ?? 0),
    geneIds,
    skillIds: [...species.skillIds],
    shield: 0,
    statuses: [],
    cooldowns: {},
    fainted: false,
    tier: options.tier ?? 'normal',
  }
}

export function clonePet(pet: Pet): Pet {
  return {
    ...pet,
    geneIds: [...pet.geneIds],
    skillIds: [...pet.skillIds],
    statuses: pet.statuses.map((s) => ({ ...s })),
    cooldowns: { ...pet.cooldowns },
  }
}

export function resetPetForBattle(pet: Pet): Pet {
  const next = clonePet(pet)
  next.shield = 0
  next.statuses = []
  next.cooldowns = {}
  next.fainted = next.hp <= 0
  return next
}

export function recomputeMaxHp(pet: Pet): Pet {
  const species = getSpecies(pet.speciesId)
  const tierBonus = pet.tier === 'perfect' ? 8 : pet.tier === 'rare' ? 4 : 0
  const maxHp = Math.max(1, species.baseStats.hp + tierBonus + maxHpMod(pet.geneIds))
  const ratio = pet.maxHp > 0 ? pet.hp / pet.maxHp : 1
  return {
    ...pet,
    maxHp,
    hp: Math.max(0, Math.min(maxHp, Math.round(maxHp * ratio))),
    fainted: pet.hp <= 0,
  }
}
