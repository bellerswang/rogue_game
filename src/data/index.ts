import type { EnemyConfig, Gene, Skill, Species } from '../types/game'
import enemiesJson from './enemies.json'
import genesJson from './genes.json'
import skillsJson from './skills.json'
import speciesJson from './species.json'

export const SPECIES = speciesJson as Species[]
export const SKILLS = skillsJson as Skill[]
export const GENES = genesJson as Gene[]
export const ENEMIES = enemiesJson as EnemyConfig[]

export const SPECIES_BY_ID = Object.fromEntries(SPECIES.map((s) => [s.id, s])) as Record<string, Species>
export const SKILLS_BY_ID = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<string, Skill>
export const GENES_BY_ID = Object.fromEntries(GENES.map((g) => [g.id, g])) as Record<string, Gene>
export const ENEMIES_BY_STAGE = Object.fromEntries(ENEMIES.map((e) => [e.stage, e])) as Record<number, EnemyConfig>

/** Enemy loot genes aligned to each fight's mechanicNote. enemies.json has no gene list. */
export const ENEMY_LOOT_GENES: Record<string, string[]> = {
  en_spark_bug: ['gene_swift_feet', 'gene_static_barrier'],
  en_moss_golem: ['gene_heavy_armor', 'gene_shell_guard'],
  en_venom_hydra: ['gene_toxic_body', 'gene_glass_thorns'],
  en_flame_hound: ['gene_ember_spark', 'gene_overclock'],
  en_frost_knight: ['gene_ultra_slow', 'gene_heavy_armor'],
  en_aegis_chimera: ['gene_shield_eater', 'gene_glass_cannon', 'gene_static_barrier'],
}

export function getSpecies(id: string): Species {
  const species = SPECIES_BY_ID[id]
  if (!species) throw new Error(`Unknown species: ${id}`)
  return species
}

export function getSkill(id: string): Skill {
  const skill = SKILLS_BY_ID[id]
  if (!skill) throw new Error(`Unknown skill: ${id}`)
  return skill
}

export function getGene(id: string): Gene {
  const gene = GENES_BY_ID[id]
  if (!gene) throw new Error(`Unknown gene: ${id}`)
  return gene
}

export function getEnemyByStage(stage: number): EnemyConfig {
  const enemy = ENEMIES_BY_STAGE[stage]
  if (!enemy) throw new Error(`Unknown stage: ${stage}`)
  return enemy
}

export function getEnemyLootGenes(enemyId: string): string[] {
  return ENEMY_LOOT_GENES[enemyId] ?? []
}
