import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateCatalog, validateRecipe, loadContract } from '../creature-data/validate.mjs'
import {
  renderCreature,
  silhouetteMask,
  silhouetteIoU,
  organOverlapRatio,
  creatureBounds,
} from './render.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = join(root, 'creature-data')

let failed = 0
function assert(cond, msg) {
  if (!cond) {
    failed += 1
    console.error('FAIL', msg)
  } else {
    console.log('ok', msg)
  }
}

const catalog = JSON.parse(readFileSync(join(dataDir, 'catalog.json'), 'utf8'))
const sampleIds = [
  'sample_anomalocaris_hunter',
  'sample_dunkleosteus_sail',
  'sample_sabre_meganeura',
  'sample_orthoceras_club',
  'sample_dimetrodon_claw',
  'sample_thagomizer_wings',
  'sample_full_level3',
  'sample_starter_claw',
]

assert(catalog.schema_version === 1, 'catalog schema_version is 1')
assert(validateCatalog(catalog).ok, 'catalog validates')

const loaded = loadContract(dataDir)
assert(loaded.catalog.schema_version === 1, 'loadContract reads catalog')
assert(Object.keys(loaded.recipes).length >= 6, 'at least 6 sample recipes')

for (const id of sampleIds) {
  const recipe = loaded.recipes[id]
  assert(!!recipe, `recipe ${id} exists`)
  const result = validateRecipe(recipe, catalog)
  assert(result.ok, `recipe ${id} validates: ${result.errors?.join('; ') ?? ''}`)
  assert(recipe.body === 'body_pikaia', `${id} uses pikaia body`)
  const slots = Object.keys(recipe.organs)
  assert(slots.length === 3 && slots.includes('head') && slots.includes('back') && slots.includes('tail'), `${id} has exactly three slots`)
}

const bad = validateRecipe({ schema_version: 1, body: 'nope', material: 'flesh', organs: { head: null, back: null, tail: null } }, catalog)
assert(!bad.ok, 'unknown body is rejected')

const nested = validateRecipe({
  schema_version: 1,
  body: 'body_pikaia',
  material: 'flesh',
  organs: { head: { id: 'head_anomalocaris_claw', level: 1, grafts: [] }, back: null, tail: null },
}, catalog)
assert(!nested.ok, 'nested grafts are rejected')

const wrongSlot = validateRecipe({
  schema_version: 1,
  body: 'body_pikaia',
  material: 'flesh',
  organs: { head: { id: 'tail_ankylosaurus_club', level: 1 }, back: null, tail: null },
}, catalog)
assert(!wrongSlot.ok, 'organ in the wrong slot is rejected')

const recipe = loaded.recipes.sample_anomalocaris_hunter
const frame = renderCreature(catalog, recipe, { pose: 'idle', t: 0 })
assert(frame.width > 16 && frame.height > 16, 'render has a usable canvas')
assert(frame.rgba.length === frame.width * frame.height * 4, 'rgba buffer size matches')
assert(frame.parts.body && frame.parts.head && frame.parts.back && frame.parts.tail, 'each part has its own mask')

function countOutline(part) {
  let n = 0
  for (let i = 0; i < part.indices.length; i++) if (part.indices[i] === 1) n++
  return n
}
assert(countOutline(frame.parts.head) > 8, 'head organ has its own outline')
assert(countOutline(frame.parts.back) > 8, 'back organ has its own outline')
assert(countOutline(frame.parts.tail) > 8, 'tail organ has its own outline')
assert(countOutline(frame.parts.body) > 8, 'body has its own outline')

const sil = silhouetteMask(frame)
let filled = 0
for (const v of sil) filled += v
assert(filled > 40, 'silhouette has filled pixels')

const bounds = creatureBounds(frame)
const creatureH = bounds.maxY - bounds.minY + 1
assert(creatureH >= 18, 'assembled creature is large enough to read')

const l1 = renderCreature(catalog, { ...recipe, organs: {
  head: { id: 'head_anomalocaris_claw', level: 1 },
  back: { id: 'back_dimetrodon_sail', level: 1 },
  tail: { id: 'tail_stegosaurus_spikes', level: 1 },
} }, { pose: 'idle', t: 0 })
const l3 = renderCreature(catalog, { ...recipe, organs: {
  head: { id: 'head_anomalocaris_claw', level: 3 },
  back: { id: 'back_dimetrodon_sail', level: 3 },
  tail: { id: 'tail_stegosaurus_spikes', level: 3 },
} }, { pose: 'idle', t: 0 })
const area = (mask) => mask.reduce((n, v) => n + v, 0)
assert(area(silhouetteMask(l3)) > area(silhouetteMask(l1)) * 1.25, 'level 3 silhouette is noticeably larger than level 1')

const attack = renderCreature(catalog, recipe, { pose: 'attack', t: 0.5, attackSlot: 'head' })
assert(area(silhouetteMask(attack)) > area(silhouetteMask(frame)), 'attack pose extends the silhouette')

const a = silhouetteMask(renderCreature(catalog, loaded.recipes.sample_anomalocaris_hunter))
const b = silhouetteMask(renderCreature(catalog, loaded.recipes.sample_dunkleosteus_sail))
const iou = silhouetteIoU(a, b, frame.width, frame.height)
assert(iou < 0.92, `distinct builds are not near-identical silhouettes (iou=${iou.toFixed(3)})`)

const overlap = organOverlapRatio(frame)
assert(overlap < 0.22, `organs do not pile onto each other (overlap=${overlap.toFixed(3)})`)

for (const material of ['bone', 'flesh', 'biomech', 'cosmic']) {
  const painted = renderCreature(catalog, { ...recipe, material })
  let opaque = 0
  for (let i = 3; i < painted.rgba.length; i += 4) if (painted.rgba[i] === 255) opaque++
  assert(opaque > 40, `${material} material paints opaque pixels`)
}

if (failed) {
  console.error(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall tests passed')
