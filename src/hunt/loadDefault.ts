import absorb from './data/absorb.json'
import parts from './data/parts.json'
import prey from './data/prey.json'
import rules from './data/rules.json'
import { loadGameData } from './sim'

export function loadDefaultData() {
  return loadGameData({ rules, prey, parts, absorb })
}
