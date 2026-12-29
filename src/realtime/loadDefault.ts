import boss from './data/boss.json'
import monsters from './data/monsters.json'
import parts from './data/parts.json'
import rules from './data/rules.json'
import { loadGameData } from './sim'

export function loadDefaultData() {
  return loadGameData({ rules, monsters, parts, boss })
}
