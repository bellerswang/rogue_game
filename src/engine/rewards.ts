import { GENES, SPECIES, getEnemyLootGenes, getGene } from '../data'
import type { CatchOffer, Pet, PetTier, RewardState } from '../types/game'
import { createPetFromSpecies, recomputeMaxHp } from './pets'

const TIER_TABLE: { tier: PetTier; weight: number; bonusHp: number; bonusAtk: number; bonusSpd: number; extraGenes: number }[] = [
  { tier: 'normal', weight: 60, bonusHp: 0, bonusAtk: 0, bonusSpd: 0, extraGenes: 0 },
  { tier: 'rare', weight: 30, bonusHp: 4, bonusAtk: 1, bonusSpd: 0, extraGenes: 1 },
  { tier: 'perfect', weight: 10, bonusHp: 8, bonusAtk: 2, bonusSpd: 1, extraGenes: 2 },
]

export const TIER_LABEL: Record<PetTier, string> = {
  normal: '普通',
  rare: '稀有',
  perfect: '极品',
}

function pickWeightedTier(rng: () => number): (typeof TIER_TABLE)[number] {
  const total = TIER_TABLE.reduce((sum, row) => sum + row.weight, 0)
  let roll = rng() * total
  for (const row of TIER_TABLE) {
    roll -= row.weight
    if (roll <= 0) return row
  }
  return TIER_TABLE[0]
}

function randomGeneId(exclude: string[], rng: () => number): string {
  const pool = GENES.filter((g) => !exclude.includes(g.id))
  const pick = pool[Math.floor(rng() * pool.length)] ?? GENES[0]
  return pick.id
}

export function rollCatchOffer(rng: () => number = Math.random): CatchOffer {
  const species = SPECIES[Math.floor(rng() * SPECIES.length)]
  const tier = pickWeightedTier(rng)
  const extraGeneIds: string[] = []
  for (let i = 0; i < tier.extraGenes; i += 1) {
    extraGeneIds.push(randomGeneId([species.innateGeneId, ...extraGeneIds], rng))
  }
  return {
    revealed: false,
    pet: createPetFromSpecies(species, {
      tier: tier.tier,
      extraGeneIds,
      bonusHp: tier.bonusHp,
      bonusAtk: tier.bonusAtk,
      bonusSpd: tier.bonusSpd,
    }),
  }
}

export function rollExtractGene(enemyId: string, rng: () => number = Math.random): string {
  const loot = getEnemyLootGenes(enemyId)
  if (loot.length === 0) return GENES[Math.floor(rng() * GENES.length)].id
  return loot[Math.floor(rng() * loot.length)]
}

export function createRewardState(): RewardState {
  return {
    kind: null,
    flipped: false,
    catchOffer: null,
    extractGeneId: null,
    hybridGeneId: null,
    hybridFromUid: null,
    hybridToUid: null,
    pendingReplace: false,
  }
}

export function applyCatchReward(squad: Pet[], offer: Pet, replaceUid?: string): Pet[] {
  if (squad.length < 3) return [...squad, offer]
  if (!replaceUid) throw new Error('需要选择替换的宠物')
  return squad.map((pet) => (pet.uid === replaceUid ? offer : pet))
}

export function applyExtractReward(squad: Pet[], targetUid: string, geneId: string): Pet[] {
  return squad.map((pet) => {
    if (pet.uid !== targetUid) return pet
    if (pet.geneIds.includes(geneId)) return pet
    const next = { ...pet, geneIds: [...pet.geneIds, geneId] }
    return recomputeMaxHp(next)
  })
}

export function applyHybridReward(
  squad: Pet[],
  fromUid: string,
  toUid: string,
  rng: () => number = Math.random,
): { squad: Pet[]; geneId: string; mutated: boolean } {
  const from = squad.find((p) => p.uid === fromUid)
  const to = squad.find((p) => p.uid === toUid)
  if (!from || !to) throw new Error('需要选择两只宠物')
  if (fromUid === toUid) throw new Error('不能与自己杂交')

  const transferable = from.geneIds.filter((id) => !to.geneIds.includes(id))
  let geneId = transferable[Math.floor(rng() * transferable.length)]
  let mutated = false
  if (!geneId || rng() < 0.35) {
    geneId = randomGeneId(to.geneIds, rng)
    mutated = true
  }

  const nextSquad = squad.map((pet) => {
    if (pet.uid !== fromUid && pet.uid !== toUid) return pet
    const boosted: Pet = {
      ...pet,
      atk: pet.atk + 1,
      maxHp: pet.maxHp + 3,
      hp: Math.min(pet.maxHp + 3, pet.hp + 3),
      geneIds: [...pet.geneIds],
    }
    if (pet.uid === toUid && !boosted.geneIds.includes(geneId)) {
      boosted.geneIds = [...boosted.geneIds, geneId]
    }
    return recomputeMaxHp(boosted)
  })

  return { squad: nextSquad, geneId, mutated }
}

export function geneName(id: string): string {
  return getGene(id).name
}
