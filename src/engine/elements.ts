import type { Element, TypeRelation } from '../types/game'

const BEATS: Record<Element, Element> = {
  fire: 'grass',
  grass: 'water',
  water: 'electric',
  electric: 'fire',
}

export function getTypeMultiplier(attack: Element, defend: Element): number {
  if (BEATS[attack] === defend) return 1.5
  if (BEATS[defend] === attack) return 0.7
  return 1
}

export function getTypeRelation(attack: Element, defend: Element): TypeRelation {
  const multiplier = getTypeMultiplier(attack, defend)
  if (multiplier > 1) return 'super'
  if (multiplier < 1) return 'resist'
  return 'neutral'
}

export const ELEMENT_LABEL: Record<Element, string> = {
  fire: '火',
  grass: '草',
  water: '水',
  electric: '电',
}

export const ELEMENT_COLOR: Record<Element, string> = {
  fire: '#e85d04',
  grass: '#2d6a4f',
  water: '#1d4e89',
  electric: '#ca8a04',
}
