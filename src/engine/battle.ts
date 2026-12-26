import { getEnemyLootGenes, getSkill } from '../data'
import type {
  BattleEvent,
  BattleState,
  Element,
  EnemyCombatant,
  EnemyConfig,
  IntentStep,
  Pet,
  Skill,
  StatusId,
  TypeRelation,
} from '../types/game'
import { applyDamage, applyHeal } from './damage'
import { getTypeMultiplier, getTypeRelation } from './elements'
import {
  effectiveAtk,
  effectiveSpd,
  petGenes,
  preventsHealing,
  tacticalCooldown,
} from './genes'
import { clonePet, resetPetForBattle } from './pets'
import { addStatus, getStatus, removeDebuffs, tickDurations } from './status'

export type PlayerAction = { type: 'skill'; skillId: string } | { type: 'switch'; index: number }

function cloneEnemy(enemy: EnemyCombatant): EnemyCombatant {
  return {
    ...enemy,
    statuses: enemy.statuses.map((s) => ({ ...s })),
    geneIds: [...enemy.geneIds],
    intentPattern: enemy.intentPattern.map((step) => ({ ...step })),
  }
}

export function cloneBattle(state: BattleState, keepEvents = false): BattleState {
  return {
    ...state,
    squad: state.squad.map(clonePet),
    enemy: cloneEnemy(state.enemy),
    delayed: state.delayed.map((d) => ({ ...d })),
    events: keepEvents ? [...state.events] : [],
    lastFeedback: state.lastFeedback,
  }
}

function push(state: BattleState, event: BattleEvent, feedback?: string) {
  state.events.push(event)
  if (feedback) state.lastFeedback = feedback
}

function activePet(state: BattleState): Pet {
  return state.squad[state.activeIndex]
}

function livingIndexes(state: BattleState): number[] {
  return state.squad.map((p, i) => (p.fainted || p.hp <= 0 ? -1 : i)).filter((i) => i >= 0)
}

function markFaint(pet: Pet) {
  if (pet.hp <= 0) {
    pet.hp = 0
    pet.fainted = true
    pet.shield = 0
  }
}

function healPet(state: BattleState, pet: Pet, amount: number, side: 'player' | 'enemy' = 'player') {
  if (amount <= 0 || pet.fainted) return
  if (side === 'player' && preventsHealing(pet)) {
    push(state, { type: 'message', text: `${pet.name}的剧毒体质无法治疗` }, `${pet.name}无法被治疗`)
    return
  }
  const result = applyHeal(pet, amount)
  pet.hp = result.hp
  if (result.healed > 0) {
    push(state, { type: 'heal', target: side, amount: result.healed }, `${pet.name}回复 ${result.healed}`)
  }
}

function grantShield(state: BattleState, target: Pet | EnemyCombatant, amount: number, side: 'player' | 'enemy', petIndex?: number) {
  if (amount <= 0) return
  target.shield += amount
  const name = 'name' in target ? target.name : '敌人'
  push(state, { type: 'shield', target: side, amount, petIndex }, `${name}获得 ${amount} 护盾`)
}

function applyStatusTo(
  state: BattleState,
  target: Pet | EnemyCombatant,
  status: StatusId,
  stacks: number,
  duration: number,
  side: 'player' | 'enemy',
  petIndex?: number,
) {
  target.statuses = addStatus(target.statuses, status, stacks, duration)
  push(state, { type: 'status', target: side, status, stacks, petIndex })
}

function hurtPet(
  state: BattleState,
  pet: Pet,
  amount: number,
  opts: { pierce?: boolean; fromHit?: boolean; relation?: TypeRelation; multiplier?: number; label?: string } = {},
) {
  const extra = opts.fromHit
    ? petGenes(pet).reduce((sum, g) => sum + (g.effect.extraDamageTaken ?? 0), 0)
    : 0
  const incoming = Math.max(0, amount + extra)
  const result = applyDamage(pet, incoming, opts.pierce)
  pet.hp = result.hp
  pet.shield = result.shield
  markFaint(pet)
  push(
    state,
    {
      type: 'damage',
      target: 'player',
      amount: incoming,
      hpDamage: result.hpDamage,
      shieldDamage: result.shieldDamage,
      multiplier: opts.multiplier ?? 1,
      relation: opts.relation ?? 'neutral',
      label: opts.label,
    },
    opts.label ?? `${pet.name}受到 ${incoming} 伤害`,
  )
  return result
}

function hurtEnemy(
  state: BattleState,
  amount: number,
  opts: { pierce?: boolean; relation?: TypeRelation; multiplier?: number; label?: string } = {},
) {
  const enemy = state.enemy
  const result = applyDamage(enemy, amount, opts.pierce)
  enemy.hp = result.hp
  enemy.shield = result.shield
  if (enemy.hp <= 0) {
    enemy.hp = 0
    enemy.fainted = true
    enemy.shield = 0
  }
  push(
    state,
    {
      type: 'damage',
      target: 'enemy',
      amount: Math.max(0, Math.round(amount)),
      hpDamage: result.hpDamage,
      shieldDamage: result.shieldDamage,
      multiplier: opts.multiplier ?? 1,
      relation: opts.relation ?? 'neutral',
      label: opts.label,
    },
    opts.label,
  )
  return result
}

function reflectFromPet(state: BattleState, pet: Pet) {
  const thorns = getStatus(pet.statuses, 'thorns')
  if (thorns) {
    hurtEnemy(state, thorns.stacks, { pierce: true, label: `${pet.name}反伤 ${thorns.stacks}` })
  }
  for (const gene of petGenes(pet)) {
    if (gene.effect.reflectTrueDamage) {
      hurtEnemy(state, gene.effect.reflectTrueDamage, {
        pierce: true,
        label: `${pet.name}反刺 ${gene.effect.reflectTrueDamage}`,
      })
      push(state, { type: 'message', text: `${pet.name}玻璃反刺！` }, `${pet.name}反刺 ${gene.effect.reflectTrueDamage}`)
    }
  }
}

function computePlayerDamage(
  state: BattleState,
  pet: Pet,
  skill: Skill,
  atkMultiplier: number,
  flat: number,
): { damage: number; multiplier: number; relation: TypeRelation } {
  const multiplier = getTypeMultiplier(skill.element, state.enemy.element)
  const relation = getTypeRelation(skill.element, state.enemy.element)
  let raw = effectiveAtk(pet, true) * atkMultiplier + flat
  for (const gene of petGenes(pet)) {
    if (gene.trigger === 'onAttack' || gene.trigger === 'onBasicAttack') {
      if (gene.effect.flatDamageBonus) raw += gene.effect.flatDamageBonus
      if (gene.effect.flatDamageBonusIfActedSecond && state.actedFirst === 'enemy') {
        raw += gene.effect.flatDamageBonusIfActedSecond
      }
      if (gene.effect.flatDamageModIfNoShield && state.enemy.shield <= 0) {
        raw += gene.effect.flatDamageModIfNoShield
      }
      if (gene.effect.damageMultiplierIfShielded && state.enemy.shield > 0) {
        raw *= gene.effect.damageMultiplierIfShielded
      }
    }
  }
  const charge = getStatus(pet.statuses, 'charge')
  if (charge) raw += charge.stacks
  const damage = Math.max(0, Math.round(raw * multiplier))
  return { damage, multiplier, relation }
}

function afterPlayerAttack(state: BattleState, pet: Pet, skill: Skill) {
  if (getStatus(pet.statuses, 'charge')) {
    pet.statuses = pet.statuses.filter((s) => s.status !== 'charge')
  }
  for (const gene of petGenes(pet)) {
    if (gene.trigger === 'onAttack' || (gene.trigger === 'onBasicAttack' && skill.type === 'basic')) {
      if (gene.effect.applyStatusToTarget && gene.effect.stacks && gene.effect.duration) {
        applyStatusTo(
          state,
          state.enemy,
          gene.effect.applyStatusToTarget,
          gene.effect.stacks,
          gene.effect.duration,
          'enemy',
        )
      }
      if (gene.effect.stealShield && state.enemy.shield > 0) {
        const stolen = Math.min(gene.effect.stealShield, state.enemy.shield)
        state.enemy.shield -= stolen
        pet.shield += stolen
        push(state, { type: 'message', text: `${pet.name}吸取 ${stolen} 护盾` }, `${pet.name}噬盾 ${stolen}`)
      }
      if (gene.effect.selfDamage) {
        hurtPet(state, pet, gene.effect.selfDamage, { label: `${pet.name}血契自损 ${gene.effect.selfDamage}` })
      }
    }
  }
}

function triggerSwitchIn(state: BattleState, pet: Pet, index: number) {
  for (const gene of petGenes(pet)) {
    if (gene.trigger === 'onSwitchIn' && gene.effect.gainShield) {
      grantShield(state, pet, gene.effect.gainShield, 'player', index)
    }
  }
}

function triggerBattleStart(state: BattleState) {
  state.squad.forEach((pet, index) => {
    if (pet.fainted) return
    for (const gene of petGenes(pet)) {
      if (gene.trigger === 'onBattleStart' && gene.effect.gainShield) {
        grantShield(state, pet, gene.effect.gainShield, 'player', index)
      }
    }
  })
}

function applySkillEffects(state: BattleState, pet: Pet, skill: Skill) {
  let didAttack = false
  for (const effect of skill.effects) {
    if (state.enemy.fainted && effect.kind !== 'selfDamage' && effect.kind !== 'gainShield') {
      if (effect.kind === 'damage' || effect.kind === 'applyStatus' || effect.kind === 'shatterShield' || effect.kind === 'delayedDamage') {
        continue
      }
    }
    switch (effect.kind) {
      case 'shatterShield': {
        if (state.enemy.shield > 0) {
          const broken = state.enemy.shield
          state.enemy.shield = 0
          push(state, { type: 'message', text: `碎盾 ${broken}` }, `电磁碎盾！清除 ${broken} 护盾`)
          const bonus = computePlayerDamage(state, pet, skill, 0, effect.bonusDamageIfShielded)
          hurtEnemy(state, bonus.damage, {
            multiplier: bonus.multiplier,
            relation: bonus.relation,
            label: `碎盾追加 ${bonus.damage}`,
          })
          didAttack = true
        }
        break
      }
      case 'damage': {
        const hit = computePlayerDamage(state, pet, skill, effect.atkMultiplier, effect.flat)
        const relationText =
          hit.relation === 'super' ? '克制 ×1.5!' : hit.relation === 'resist' ? '抵抗 ×0.7' : ''
        hurtEnemy(state, hit.damage, {
          multiplier: hit.multiplier,
          relation: hit.relation,
          label: `${skill.name} ${hit.damage}${relationText ? ` ${relationText}` : ''}`,
        })
        didAttack = true
        break
      }
      case 'selfDamage': {
        hurtPet(state, pet, effect.flat, { label: `${pet.name}反伤自损 ${effect.flat}` })
        break
      }
      case 'applyStatus': {
        const targetIsSelf = skill.target === 'self'
        if (targetIsSelf) {
          applyStatusTo(state, pet, effect.status, effect.stacks, effect.duration, 'player', state.activeIndex)
        } else {
          applyStatusTo(state, state.enemy, effect.status, effect.stacks, effect.duration, 'enemy')
        }
        break
      }
      case 'gainShield': {
        grantShield(state, pet, effect.flat, 'player', state.activeIndex)
        break
      }
      case 'delayedDamage': {
        state.delayed.push({
          remainingTurns: effect.delayTurns + 1,
          flat: effect.flat,
          element: effect.element,
          source: 'player',
        })
        push(state, { type: 'message', text: '埋下延迟喷发' }, '熔岩核心已埋下')
        break
      }
      case 'cleanseDebuffs': {
        const cleaned = removeDebuffs(pet.statuses)
        pet.statuses = cleaned.statuses
        push(state, { type: 'cleanse', target: 'player', count: cleaned.removed }, `驱散 ${cleaned.removed} 种负面`)
        healPet(state, pet, effect.baseHeal + cleaned.removed * effect.healPerDebuff)
        break
      }
      case 'switchNextAlly': {
        const next = nextLivingIndex(state, state.activeIndex)
        if (next !== null && next !== state.activeIndex) {
          const from = state.activeIndex
          state.activeIndex = next
          push(state, { type: 'switch', fromIndex: from, toIndex: next }, `轮换至 ${state.squad[next].name}`)
          grantShield(state, state.squad[next], effect.grantShield, 'player', next)
          triggerSwitchIn(state, state.squad[next], next)
        }
        break
      }
    }
  }
  if (didAttack) afterPlayerAttack(state, pet, skill)
}

function nextLivingIndex(state: BattleState, from: number): number | null {
  for (let step = 1; step <= state.squad.length; step += 1) {
    const idx = (from + step) % state.squad.length
    const pet = state.squad[idx]
    if (!pet.fainted && pet.hp > 0) return idx
  }
  return null
}

function ensureActiveAlive(state: BattleState) {
  const current = activePet(state)
  if (!current.fainted && current.hp > 0) return
  push(state, { type: 'faint', target: 'player', petIndex: state.activeIndex }, `${current.name}倒下了`)
  const next = nextLivingIndex(state, state.activeIndex)
  if (next === null) {
    state.result = 'defeat'
    return
  }
  const from = state.activeIndex
  state.activeIndex = next
  push(state, { type: 'switch', fromIndex: from, toIndex: next }, `${state.squad[next].name}紧急上场`)
  triggerSwitchIn(state, state.squad[next], next)
}

function checkBattleEnd(state: BattleState) {
  if (state.enemy.hp <= 0) {
    state.enemy.fainted = true
    state.result = 'victory'
    push(state, { type: 'faint', target: 'enemy' }, `${state.enemy.name}被击败`)
    return
  }
  if (livingIndexes(state).length === 0) {
    state.result = 'defeat'
  }
}

export function getCurrentIntent(state: BattleState): IntentStep {
  const pattern = state.enemy.intentPattern
  return pattern[state.intentIndex % pattern.length]
}

export function createEnemyCombatant(config: EnemyConfig): EnemyCombatant {
  return {
    id: config.id,
    name: config.name,
    element: config.element,
    emoji: config.emoji,
    maxHp: config.stats.hp,
    hp: config.stats.hp,
    atk: config.stats.atk,
    spd: config.stats.spd,
    shield: 0,
    statuses: [],
    geneIds: getEnemyLootGenes(config.id),
    fainted: false,
    tier: config.tier,
    mechanicNote: config.mechanicNote,
    intentPattern: config.intentPattern.map((step) => ({ ...step })),
  }
}

export function startBattle(squad: Pet[], enemy: EnemyConfig): BattleState {
  const state: BattleState = {
    squad: squad.map(resetPetForBattle),
    activeIndex: squad.findIndex((p) => p.hp > 0),
    enemy: createEnemyCombatant(enemy),
    intentIndex: 0,
    turn: 1,
    delayed: [],
    events: [],
    lastFeedback: `${enemy.name}出现了`,
    result: 'ongoing',
    actedFirst: null,
  }
  if (state.activeIndex < 0) state.activeIndex = 0
  triggerBattleStart(state)
  state.lastFeedback = '战斗开始，先看敌人意图再行动'
  return state
}

function assertOngoing(state: BattleState) {
  if (state.result !== 'ongoing') throw new Error('战斗已结束')
}

function assertSkillReady(pet: Pet, skillId: string) {
  if (!pet.skillIds.includes(skillId)) throw new Error('该宠物没有这个技能')
  if ((pet.cooldowns[skillId] ?? 0) > 0) throw new Error('技能冷却中')
}

function mutatePlayerSkill(next: BattleState, skillId: string) {
  assertOngoing(next)
  const pet = activePet(next)
  if (pet.fainted) throw new Error('当前宠物已倒下')
  assertSkillReady(pet, skillId)
  const skill = getSkill(skillId)
  push(next, { type: 'message', text: `${pet.name}使用${skill.name}` }, `${pet.name}使出${skill.name}`)
  applySkillEffects(next, pet, skill)
  if (skill.type === 'tactical') {
    pet.cooldowns[skillId] = tacticalCooldown(skill.cooldown, pet)
    for (const gene of petGenes(pet)) {
      if (gene.trigger === 'onSkillUse' && gene.effect.selfDamage) {
        hurtPet(next, pet, gene.effect.selfDamage, { label: `${pet.name}透支自损 ${gene.effect.selfDamage}` })
      }
    }
  } else if (skill.cooldown > 0) {
    pet.cooldowns[skillId] = skill.cooldown
  }
  ensureActiveAlive(next)
  checkBattleEnd(next)
}

function mutateSwitch(next: BattleState, index: number) {
  assertOngoing(next)
  if (index === next.activeIndex) throw new Error('已经在场上')
  const target = next.squad[index]
  if (!target || target.fainted || target.hp <= 0) throw new Error('无法切换到该宠物')
  const from = next.activeIndex
  next.activeIndex = index
  push(next, { type: 'switch', fromIndex: from, toIndex: index }, `换上${target.name}`)
  triggerSwitchIn(next, next.squad[index], index)
}

export function executePlayerSkill(state: BattleState, skillId: string): BattleState {
  const next = cloneBattle(state)
  mutatePlayerSkill(next, skillId)
  return next
}

export function switchActivePet(state: BattleState, index: number): BattleState {
  const next = cloneBattle(state)
  mutateSwitch(next, index)
  return next
}

function enemySpd(state: BattleState): number {
  const slow = getStatus(state.enemy.statuses, 'slow')
  return Math.max(0, state.enemy.spd - (slow?.stacks ?? 0))
}

function dealEnemyHit(state: BattleState, damage: number) {
  const pet = activePet(state)
  if (pet.fainted) return
  const multiplier = getTypeMultiplier(state.enemy.element, pet.element)
  const relation = getTypeRelation(state.enemy.element, pet.element)
  const amount = Math.max(0, Math.round(damage * multiplier))
  hurtPet(state, pet, amount, {
    fromHit: true,
    multiplier,
    relation,
    label: `${state.enemy.name}攻击 ${amount}`,
  })
  if (!pet.fainted) reflectFromPet(state, pet)
}

function executeEnemyIntent(state: BattleState) {
  const intent = getCurrentIntent(state)
  push(state, { type: 'message', text: `${state.enemy.name}：${intent.name}` }, `${state.enemy.name}使出${intent.name}`)
  const hits = intent.hits ?? 1
  if (intent.kind === 'attack' || intent.kind === 'attackAndDebuff') {
    for (let i = 0; i < hits; i += 1) {
      if (state.result !== 'ongoing') break
      dealEnemyHit(state, intent.damage ?? 0)
      ensureActiveAlive(state)
      checkBattleEnd(state)
    }
  }
  if (intent.kind === 'buff' || intent.kind === 'buffAndDebuff') {
    grantShield(state, state.enemy, intent.gainShield ?? 0, 'enemy')
  }
  if (intent.status && intent.stacks && intent.duration) {
    if (intent.kind === 'debuffAll') {
      state.squad.forEach((pet, index) => {
        if (!pet.fainted) applyStatusTo(state, pet, intent.status!, intent.stacks!, intent.duration!, 'player', index)
      })
    } else if (intent.kind === 'attackAndDebuff' || intent.kind === 'buffAndDebuff') {
      const pet = activePet(state)
      if (!pet.fainted) {
        applyStatusTo(state, pet, intent.status, intent.stacks, intent.duration, 'player', state.activeIndex)
      }
    }
  }
  state.intentIndex = (state.intentIndex + 1) % state.enemy.intentPattern.length
}

function applyDot(state: BattleState, unit: Pet | EnemyCombatant, side: 'player' | 'enemy', pet?: Pet) {
  const burn = getStatus(unit.statuses, 'burn')
  if (burn) {
    if (side === 'player' && pet) hurtPet(state, pet, burn.stacks, { pierce: true, label: `${pet.name}灼烧 ${burn.stacks}` })
    if (side === 'enemy') hurtEnemy(state, burn.stacks, { pierce: true, label: `${state.enemy.name}灼烧 ${burn.stacks}` })
  }
  const poison = getStatus(unit.statuses, 'poison')
  if (poison) {
    if (side === 'player' && pet) hurtPet(state, pet, poison.stacks, { pierce: true, label: `${pet.name}中毒 ${poison.stacks}` })
    if (side === 'enemy') hurtEnemy(state, poison.stacks, { pierce: true, label: `${state.enemy.name}中毒 ${poison.stacks}` })
    poison.stacks -= 1
  }
}

function endTurn(state: BattleState) {
  const stillPending: typeof state.delayed = []
  for (const delayed of state.delayed) {
    const remaining = delayed.remainingTurns - 1
    if (remaining <= 0) {
      const multiplier = getTypeMultiplier(delayed.element, state.enemy.element)
      const relation = getTypeRelation(delayed.element, state.enemy.element)
      const amount = Math.max(0, Math.round(delayed.flat * multiplier))
      hurtEnemy(state, amount, { multiplier, relation, label: `延迟喷发 ${amount}` })
    } else {
      stillPending.push({ ...delayed, remainingTurns: remaining })
    }
  }
  state.delayed = stillPending

  state.squad.forEach((pet) => {
    if (!pet.fainted) applyDot(state, pet, 'player', pet)
  })
  if (!state.enemy.fainted) applyDot(state, state.enemy, 'enemy')

  const front = activePet(state)
  if (!front.fainted) {
    for (const gene of petGenes(front)) {
      if (gene.trigger === 'onTurnEnd') {
        if (gene.effect.healSelf) healPet(state, front, gene.effect.healSelf)
        if (gene.effect.selfDamageOnTurnEnd) {
          hurtPet(state, front, gene.effect.selfDamageOnTurnEnd, {
            label: `${front.name}过载自损 ${gene.effect.selfDamageOnTurnEnd}`,
          })
        }
      }
    }
  }

  state.squad.forEach((pet, index) => {
    if (index === state.activeIndex || pet.fainted) return
    for (const gene of petGenes(pet)) {
      if (gene.trigger === 'inBackline' && gene.effect.grantFrontlineShieldOnTurnEnd && !front.fainted) {
        grantShield(state, front, gene.effect.grantFrontlineShieldOnTurnEnd, 'player', state.activeIndex)
      }
    }
  })

  state.squad.forEach((pet) => {
    pet.statuses = tickDurations(pet.statuses)
    for (const skillId of Object.keys(pet.cooldowns)) {
      pet.cooldowns[skillId] = Math.max(0, (pet.cooldowns[skillId] ?? 0) - 1)
    }
    markFaint(pet)
  })
  state.enemy.statuses = tickDurations(state.enemy.statuses)

  ensureActiveAlive(state)
  checkBattleEnd(state)
  if (state.result === 'ongoing') {
    state.turn += 1
  }
}

function performPlayerAction(state: BattleState, action: PlayerAction) {
  if (action.type === 'switch') {
    mutateSwitch(state, action.index)
    return
  }
  mutatePlayerSkill(state, action.skillId)
}

export function takeTurn(state: BattleState, action: PlayerAction): BattleState {
  const next = cloneBattle(state)
  assertOngoing(next)
  if (action.type === 'skill') {
    assertSkillReady(activePet(next), action.skillId)
  } else {
    const target = next.squad[action.index]
    if (!target || target.fainted || action.index === next.activeIndex) throw new Error('无法切换到该宠物')
  }

  const playerFirst = effectiveSpd(activePet(next)) >= enemySpd(next)
  next.actedFirst = playerFirst ? 'player' : 'enemy'

  if (playerFirst) {
    performPlayerAction(next, action)
    checkBattleEnd(next)
    if (next.result === 'ongoing') executeEnemyIntent(next)
  } else {
    executeEnemyIntent(next)
    checkBattleEnd(next)
    if (next.result === 'ongoing') performPlayerAction(next, action)
  }

  if (next.result === 'ongoing') endTurn(next)
  else checkBattleEnd(next)
  return next
}

export function skillRelation(skill: Skill, enemyElement: Element): TypeRelation {
  return getTypeRelation(skill.element, enemyElement)
}

export { applyDamage }
