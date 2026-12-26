import { getEnemyByStage, getSpecies } from '../data'
import type { Pet, RunState } from '../types/game'
import { startBattle } from './battle'
import { createPetFromSpecies } from './pets'
import { createRewardState } from './rewards'

export const SAVE_KEY = 'gene-pet-roguelike-run-v1'

export function createNewRun(): RunState {
  return {
    phase: 'title',
    stage: 1,
    squad: [],
    selectedStarterIds: [],
    activeIndex: 0,
    battle: null,
    reward: null,
    battlesWon: 0,
  }
}

export function startRunWithSquad(speciesIds: string[]): RunState {
  if (speciesIds.length !== 3) throw new Error('需要选择三只宠物')
  const squad = speciesIds.map((id) => createPetFromSpecies(getSpecies(id)))
  const run: RunState = {
    phase: 'battle',
    stage: 1,
    squad,
    selectedStarterIds: speciesIds,
    activeIndex: 0,
    battle: null,
    reward: null,
    battlesWon: 0,
  }
  return beginBattle(run)
}

export function beginBattle(run: RunState): RunState {
  const enemy = getEnemyByStage(run.stage)
  const squad = run.squad.map((pet) => ({
    ...pet,
    hp: pet.hp > 0 ? pet.hp : Math.max(1, Math.round(pet.maxHp * 0.35)),
    fainted: false,
    shield: 0,
    statuses: [],
    cooldowns: {},
  }))
  const battle = startBattle(squad, enemy)
  const preferred = run.activeIndex
  if (squad[preferred] && squad[preferred].hp > 0) battle.activeIndex = preferred
  return {
    ...run,
    phase: 'battle',
    squad,
    battle,
    reward: null,
  }
}

function persistSquadFromBattle(run: RunState): Pet[] {
  if (!run.battle) return run.squad
  return run.battle.squad.map((pet) => ({
    ...pet,
    shield: 0,
    statuses: [],
    cooldowns: {},
    fainted: pet.hp <= 0,
  }))
}

export function finishBattleVictory(run: RunState): RunState {
  const activeIndex = run.battle?.activeIndex ?? run.activeIndex
  const squad = persistSquadFromBattle(run).map((pet) => {
    const healed = Math.min(pet.maxHp, pet.hp + Math.max(2, Math.round(pet.maxHp * 0.2)))
    return { ...pet, hp: pet.fainted ? Math.max(1, Math.round(pet.maxHp * 0.35)) : healed, fainted: false }
  })
  const battlesWon = run.battlesWon + 1
  if (run.stage >= 6) {
    return {
      ...run,
      squad,
      battle: null,
      reward: null,
      battlesWon,
      activeIndex,
      phase: 'victory',
    }
  }
  return {
    ...run,
    squad,
    battle: null,
    reward: createRewardState(),
    battlesWon,
    activeIndex,
    phase: 'reward',
  }
}

export function finishBattleDefeat(run: RunState): RunState {
  return {
    ...run,
    squad: persistSquadFromBattle(run),
    activeIndex: run.battle?.activeIndex ?? run.activeIndex,
    phase: 'defeat',
  }
}

export function advanceAfterReward(run: RunState, squad: Pet[]): RunState {
  return beginBattle({
    ...run,
    squad,
    stage: run.stage + 1,
    reward: null,
  })
}

export function restartRun(): RunState {
  return {
    ...createNewRun(),
    phase: 'starter',
  }
}

export function saveRun(run: RunState) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(run))
}

export function loadRun(): RunState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as RunState
    return { ...createNewRun(), ...parsed, activeIndex: parsed.activeIndex ?? 0 }
  } catch {
    return null
  }
}

export function clearRun() {
  localStorage.removeItem(SAVE_KEY)
}
