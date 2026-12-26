import { getGene, getSkill } from '../data'
import { effectiveAtk, effectiveSpd } from '../engine'
import type { Element, GeneCategory, GeneTrigger, Pet, PetTier, StatusInstance } from '../types/game'
import { STATUS_LABEL } from '../engine'
import { TIER_LABEL } from '../engine/rewards'

export function hpPct(hp: number, maxHp: number): number {
  if (maxHp <= 0) return 0
  return Math.max(0, Math.min(100, (hp / maxHp) * 100))
}

export function shieldPct(shield: number, maxHp: number): number {
  if (maxHp <= 0) return 0
  return Math.max(0, Math.min(100, (shield / maxHp) * 100))
}

export function geneLabel(id: string): string {
  return getGene(id).name
}

export function skillName(id: string): string {
  return getSkill(id).name
}

export function statusText(statuses: StatusInstance[]): string {
  if (statuses.length === 0) return ''
  return statuses.map((s) => `${STATUS_LABEL[s.status]}${s.stacks}`).join(' · ')
}

export function petCombatLine(pet: Pet, frontline: boolean): string {
  return `HP ${pet.hp}/${pet.maxHp} · 攻 ${effectiveAtk(pet, frontline)} · 速 ${effectiveSpd(pet)}`
}

export function tierText(tier: PetTier): string {
  return TIER_LABEL[tier]
}

export function elementClass(element: Element): string {
  return element
}

export const CATEGORY_LABEL: Record<GeneCategory, string> = {
  positive: '正面基因',
  double_edged: '双刃基因',
  freak_counter: '怪胎反制',
}

export const TRIGGER_LABEL: Record<GeneTrigger, string> = {
  onBasicAttack: '普攻时',
  onSwitchIn: '上场时',
  onBattleStart: '开战时',
  passive: '被动',
  onTurnEnd: '回合结束',
  onAttack: '攻击时',
  onSkillUse: '使用技能时',
  onHit: '受击时',
  onCalculateAtk: '计算攻击时',
  inBackline: '后台时',
}
