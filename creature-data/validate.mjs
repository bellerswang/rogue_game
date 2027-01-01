import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const FORBIDDEN_SKELETON_KEYS = ['color', 'colour', 'palette', 'texture', 'materials', 'fill', 'outline_color']
const FORBIDDEN_STYLE_KEYS = ['hitbox', 'hurtbox', 'reach', 'locomotion', 'joints', 'slots', 'skeletons', 'max_organs']

function hasForbiddenKey(value, keys) {
  if (!value || typeof value !== 'object') return null
  for (const [key, child] of Object.entries(value)) {
    if (keys.includes(key)) return key
    const nested = hasForbiddenKey(child, keys)
    if (nested) return nested
  }
  return null
}

function looksLikeHexColor(value) {
  if (typeof value === 'string' && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(value)) return true
  if (!value || typeof value !== 'object') return false
  return Object.values(value).some(looksLikeHexColor)
}

export function validateCatalog(catalog) {
  const errors = []
  if (!catalog || typeof catalog !== 'object') return { ok: false, errors: ['catalog is not an object'] }
  if (catalog.schema_version !== 2) errors.push('catalog.schema_version must be 2')
  if (looksLikeHexColor(catalog)) errors.push('skeleton catalog must not contain colours')
  const leaked = hasForbiddenKey(catalog, FORBIDDEN_SKELETON_KEYS)
  if (leaked) errors.push(`skeleton catalog must not contain ${leaked}`)
  const skeletons = catalog.skeletons ?? {}
  if (Object.keys(skeletons).length < 3) errors.push('need at least 3 skeletons')
  for (const [id, skel] of Object.entries(skeletons)) {
    if (!skel.locomotion) errors.push(`${id} missing locomotion`)
    if (!skel.core) errors.push(`${id} missing core envelope`)
    if (!skel.joints?.length) errors.push(`${id} missing joint hierarchy`)
    if (!skel.slots || !Object.keys(skel.slots).length) errors.push(`${id} missing slots`)
    if (skel.max_organs !== Object.keys(skel.slots ?? {}).length) {
      errors.push(`${id} max_organs must match slot count`)
    }
    for (const [slotId, slot] of Object.entries(skel.slots ?? {})) {
      if (!catalog.slot_types?.[slot.type]) errors.push(`${id}.${slotId} has unknown slot type`)
      if (!slot.socket || !slot.envelope || !slot.max_length) errors.push(`${id}.${slotId} missing socket/envelope`)
    }
  }
  for (const [id, organ] of Object.entries(catalog.organs ?? {})) {
    if (!organ.slot_types?.length) errors.push(`${id} missing slot_types`)
    if (!organ.skeletons?.length) errors.push(`${id} missing skeletons`)
    if (!['attack', 'defence', 'mobility'].includes(organ.role)) errors.push(`${id} has invalid role`)
    for (const level of ['1', '2', '3']) {
      const spec = organ.levels?.[level]
      if (!spec) errors.push(`${id} missing level ${level}`)
      else if (!spec.hitbox || !spec.hurtbox || spec.reach == null) errors.push(`${id} level ${level} missing combat boxes`)
    }
    if (!organ.anim?.idle || !organ.anim?.attack || !organ.anim?.hit) errors.push(`${id} missing animation data`)
    for (const skelId of organ.skeletons ?? []) {
      if (!skeletons[skelId]) errors.push(`${id} references unknown skeleton ${skelId}`)
    }
  }
  return { ok: errors.length === 0, errors }
}

export function validateStyle(style) {
  const errors = []
  if (!style || typeof style !== 'object') return { ok: false, errors: ['style is not an object'] }
  if (style.schema_version !== 2) errors.push('style.schema_version must be 2')
  if (!style.id) errors.push('style.id missing')
  if (!style.materials || !Object.keys(style.materials).length) errors.push('style.materials missing')
  if (!style.shapes) errors.push('style.shapes missing')
  const leaked = hasForbiddenKey(style, FORBIDDEN_STYLE_KEYS)
  if (leaked) errors.push(`style pack must not contain ${leaked}`)
  for (const [id, material] of Object.entries(style.materials ?? {})) {
    const legacy = material.body && material.roles
    const indexed = material.palette && material.palette['1'] && material.palette['8']
    if (!legacy && !indexed) errors.push(`material ${id} missing body/roles or indexed palette`)
  }
  return { ok: errors.length === 0, errors }
}

export function validateRecipe(recipe, catalog, styles = {}) {
  const errors = []
  if (!recipe || typeof recipe !== 'object') return { ok: false, errors: ['recipe is not an object'] }
  if (recipe.schema_version !== 2) errors.push('recipe.schema_version must be 2')
  const skeleton = catalog.skeletons?.[recipe.skeleton]
  if (!skeleton) errors.push(`unknown skeleton ${recipe.skeleton}`)
  if (styles && Object.keys(styles).length && !styles[recipe.style]) errors.push(`unknown style ${recipe.style}`)
  const style = styles?.[recipe.style]
  if (style && !style.materials?.[recipe.material]) errors.push(`unknown material ${recipe.material}`)
  if (!recipe.organs || typeof recipe.organs !== 'object') {
    errors.push('organs must be an object')
    return { ok: false, errors }
  }
  if (skeleton) {
    const slotIds = Object.keys(skeleton.slots)
    const keys = Object.keys(recipe.organs)
    if (keys.length !== slotIds.length || slotIds.some((slot) => !keys.includes(slot))) {
      errors.push(`organs must match skeleton slots: ${slotIds.join(', ')}`)
    }
    let equippedCount = 0
    for (const slotId of slotIds) {
      const equipped = recipe.organs[slotId]
      if (equipped == null) continue
      equippedCount += 1
      if (typeof equipped !== 'object') {
        errors.push(`${slotId} must be null or {id, level}`)
        continue
      }
      if ('grafts' in equipped || 'children' in equipped) errors.push(`${slotId} nested grafts are not allowed`)
      const organ = catalog.organs?.[equipped.id]
      const slot = skeleton.slots[slotId]
      if (!organ) errors.push(`unknown organ ${equipped.id}`)
      else {
        if (!organ.slot_types.includes(slot.type)) errors.push(`${equipped.id} cannot attach to ${slot.type}`)
        if (!organ.skeletons.includes(recipe.skeleton)) errors.push(`${equipped.id} does not fit ${recipe.skeleton}`)
        const spec = organ.levels?.[String(equipped.level)]
        const scale = skeleton.level_size?.[String(equipped.level)]
        if (spec && scale && spec.length * scale.length > slot.max_length) {
          errors.push(`${equipped.id} level ${equipped.level} exceeds ${slotId} max_length`)
        }
      }
      if (![1, 2, 3].includes(equipped.level)) errors.push(`${slotId} level must be 1, 2 or 3`)
    }
    if (equippedCount > skeleton.max_organs) errors.push(`too many organs for ${recipe.skeleton}`)
  }
  return { ok: errors.length === 0, errors }
}

export function loadStyles(dataDir) {
  const index = JSON.parse(readFileSync(join(dataDir, 'styles', 'index.json'), 'utf8'))
  const styles = {}
  for (const id of index.styles) {
    const style = JSON.parse(readFileSync(join(dataDir, 'styles', id, 'style.json'), 'utf8'))
    const check = validateStyle(style)
    if (!check.ok) throw new Error(`style ${id}: ${check.errors.join('; ')}`)
    styles[id] = style
  }
  return styles
}

export function loadContract(dataDir) {
  const catalog = JSON.parse(readFileSync(join(dataDir, 'catalog.json'), 'utf8'))
  const catalogCheck = validateCatalog(catalog)
  if (!catalogCheck.ok) throw new Error(`invalid catalog: ${catalogCheck.errors.join('; ')}`)
  const styles = loadStyles(dataDir)
  const recipes = {}
  const recipeDir = join(dataDir, 'recipes')
  for (const file of readdirSync(recipeDir)) {
    if (!file.endsWith('.json')) continue
    const recipe = JSON.parse(readFileSync(join(recipeDir, file), 'utf8'))
    const check = validateRecipe(recipe, catalog, styles)
    if (!check.ok) throw new Error(`${file}: ${check.errors.join('; ')}`)
    recipes[recipe.id ?? file.replace(/\.json$/, '')] = recipe
  }
  return { catalog, styles, recipes }
}

const isMain = process.argv[1] && process.argv[1].endsWith('validate.mjs')
if (isMain) {
  const dataDir = new URL('.', import.meta.url).pathname
  const { catalog, styles, recipes } = loadContract(dataDir)
  console.log(`catalog ok, ${Object.keys(catalog.skeletons).length} skeletons, ${Object.keys(styles).length} styles, ${Object.keys(recipes).length} recipes, schema_version ${catalog.schema_version}`)
}

export function stylePath(dataDir, id) {
  const path = join(dataDir, 'styles', id, 'style.json')
  return existsSync(path) ? path : null
}
