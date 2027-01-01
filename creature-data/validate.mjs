import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const SLOTS = ['head', 'back', 'tail']

export function validateCatalog(catalog) {
  const errors = []
  if (!catalog || typeof catalog !== 'object') return { ok: false, errors: ['catalog is not an object'] }
  if (catalog.schema_version !== 1) errors.push('catalog.schema_version must be 1')
  if (!catalog.bodies?.body_pikaia) errors.push('missing body_pikaia')
  for (const slot of SLOTS) {
    if (!catalog.slots?.[slot]) errors.push(`missing slot ${slot}`)
  }
  for (const [id, organ] of Object.entries(catalog.organs ?? {})) {
    if (!SLOTS.includes(organ.slot)) errors.push(`${id} has invalid slot`)
    if (!['attack', 'defence', 'mobility'].includes(organ.role)) errors.push(`${id} has invalid role`)
    for (const level of ['1', '2', '3']) {
      if (!organ.levels?.[level]) errors.push(`${id} missing level ${level}`)
    }
  }
  for (const material of ['bone', 'flesh', 'biomech', 'cosmic']) {
    if (!catalog.materials?.[material]) errors.push(`missing material ${material}`)
  }
  return { ok: errors.length === 0, errors }
}

export function validateRecipe(recipe, catalog) {
  const errors = []
  if (!recipe || typeof recipe !== 'object') return { ok: false, errors: ['recipe is not an object'] }
  if (recipe.schema_version !== 1) errors.push('recipe.schema_version must be 1')
  if (!catalog.bodies?.[recipe.body]) errors.push(`unknown body ${recipe.body}`)
  if (!catalog.materials?.[recipe.material]) errors.push(`unknown material ${recipe.material}`)
  if (!recipe.organs || typeof recipe.organs !== 'object') {
    errors.push('organs must be an object')
    return { ok: false, errors }
  }
  const keys = Object.keys(recipe.organs)
  if (keys.length !== 3 || SLOTS.some((slot) => !keys.includes(slot))) {
    errors.push('organs must contain exactly head, back, tail')
  }
  for (const extra of keys) {
    if (!SLOTS.includes(extra)) errors.push(`extra slot ${extra}`)
  }
  for (const slot of SLOTS) {
    const equipped = recipe.organs[slot]
    if (equipped == null) continue
    if (typeof equipped !== 'object') {
      errors.push(`${slot} must be null or {id, level}`)
      continue
    }
    if ('grafts' in equipped || 'children' in equipped) errors.push(`${slot} nested grafts are not allowed`)
    const organ = catalog.organs?.[equipped.id]
    if (!organ) errors.push(`unknown organ ${equipped.id}`)
    else if (organ.slot !== slot) errors.push(`${equipped.id} cannot attach to ${slot}`)
    if (![1, 2, 3].includes(equipped.level)) errors.push(`${slot} level must be 1, 2 or 3`)
  }
  return { ok: errors.length === 0, errors }
}

export function loadContract(dataDir) {
  const catalog = JSON.parse(readFileSync(join(dataDir, 'catalog.json'), 'utf8'))
  const catalogCheck = validateCatalog(catalog)
  if (!catalogCheck.ok) {
    throw new Error(`invalid catalog: ${catalogCheck.errors.join('; ')}`)
  }
  const recipes = {}
  const recipeDir = join(dataDir, 'recipes')
  for (const file of readdirSync(recipeDir)) {
    if (!file.endsWith('.json')) continue
    const recipe = JSON.parse(readFileSync(join(recipeDir, file), 'utf8'))
    const check = validateRecipe(recipe, catalog)
    if (!check.ok) throw new Error(`${file}: ${check.errors.join('; ')}`)
    recipes[recipe.id ?? file.replace(/\.json$/, '')] = recipe
  }
  return { catalog, recipes }
}

const isMain = process.argv[1] && process.argv[1].endsWith('validate.mjs')
if (isMain) {
  const dataDir = new URL('.', import.meta.url).pathname
  const { catalog, recipes } = loadContract(dataDir)
  console.log(`catalog ok, ${Object.keys(recipes).length} recipes, schema_version ${catalog.schema_version}`)
}
