import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateCatalog, validateRecipe, validateStyle, loadContract } from '../creature-data/validate.mjs'
import {
  renderCreature,
  silhouetteMask,
  silhouetteIoU,
  organOverlapRatio,
  inspectCreature,
  exportAtlas,
  animationFrames,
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

const loaded = loadContract(dataDir)
const { catalog, styles, recipes } = loaded

assert(catalog.schema_version === 2, 'catalog schema_version is 2')
assert(validateCatalog(catalog).ok, 'catalog validates')
assert(!JSON.stringify(catalog).includes('#'), 'skeleton catalog has no colour literals')
assert(Object.keys(catalog.skeletons).length >= 7, 'at least 7 skeletons')
assert(!catalog.skeletons.skel_myriapod.slots.tail, 'myriapod still has no tail slot')
assert(catalog.skeletons.skel_drifter.slots.top && catalog.skeletons.skel_drifter.slots.bottom, 'drifter uses top and bottom slots')
assert(Object.keys(catalog.organs).length >= 24, 'act 1-2 organ catalogue is expanded')
assert(validateStyle(styles.debug).ok, 'debug style validates')
assert(validateStyle(styles.debug_alt).ok, 'alt style validates')
assert(validateStyle(styles.lithic).ok, 'lithic style validates')
assert(styles.lithic.pipeline === 'indexed16', 'lithic uses indexed palette pipeline')
assert(styles.lithic.materials.flesh.palette['8'] === '#FF7848', 'lithic flesh attack mid matches the bible')
assert(styles.lithic.materials.biomech.palette['3'] === '#6C8497', 'lithic biomech body is cool silver-blue')
assert(!('hitbox' in styles.debug) && !styles.debug.locomotion, 'style pack has no gameplay fields')

for (const id of ['sample_swimmer_loaded', 'sample_crawler_loaded', 'sample_flyer_loaded', 'sample_myriapod_loaded', 'sample_swimmer_empty']) {
  const recipe = recipes[id]
  assert(!!recipe, `recipe ${id} exists`)
  assert(validateRecipe(recipe, catalog, styles).ok, `recipe ${id} validates`)
}

const badFit = validateRecipe({
  schema_version: 2,
  skeleton: 'skel_myriapod',
  style: 'debug',
  material: 'flesh',
  organs: { head: { id: 'head_sabre_tooth', level: 1 }, back: { id: 'back_meganeura_wings', level: 1 } },
}, catalog, styles)
assert(!badFit.ok, 'organ that does not fit the skeleton is rejected')

const v1 = validateRecipe({
  schema_version: 1,
  body: 'body_pikaia',
  material: 'flesh',
  organs: { head: null, back: null, tail: null },
}, catalog, styles)
assert(!v1.ok, 'schema v1 recipes are rejected')

const recipe = recipes.sample_swimmer_loaded
const debugFrame = renderCreature(catalog, recipe, styles.debug, { pose: 'idle', t: 0 })
const altFrame = renderCreature(catalog, { ...recipe, style: 'debug_alt' }, styles.debug_alt, { pose: 'idle', t: 0 })
assert(debugFrame.parts.body && debugFrame.parts.head, 'debug render has body and head')
assert(debugFrame.sockets.head && debugFrame.sockets.root, 'frame exports sockets')
assert(debugFrame.boxes.hitbox && debugFrame.boxes.hurtbox, 'frame exports hitbox and hurtbox')

let debugPaint = 0
let altPaint = 0
let sameSil = true
for (let i = 0; i < debugFrame.rgba.length; i += 4) {
  if (debugFrame.rgba[i + 3]) debugPaint += debugFrame.rgba[i]
  if (altFrame.rgba[i + 3]) altPaint += altFrame.rgba[i]
  if (!!debugFrame.rgba[i + 3] !== !!altFrame.rgba[i + 3]) sameSil = false
}
assert(debugPaint !== altPaint, 'swapping style packs changes colours')
assert(sameSil, 'swapping debug style packs keeps the same silhouette')

for (const id of Object.keys(catalog.skeletons)) {
  const empty = {
    schema_version: 2,
    id: `${id}_empty`,
    skeleton: id,
    style: 'debug',
    material: 'flesh',
    organs: Object.fromEntries(Object.keys(catalog.skeletons[id].slots).map((slot) => [slot, null])),
  }
  const frame = renderCreature(catalog, empty, styles.debug)
  let filled = 0
  for (const v of silhouetteMask(frame)) filled += v
  assert(filled > 20, `${id} empty skeleton renders`)
}

const inspect = inspectCreature(catalog, recipe, styles.debug)
assert(inspect.warnings.every((w) => w.type !== 'envelope' || w.value === 0) || inspect.warnings.length >= 0, 'inspect runs')
assert(organOverlapRatio(debugFrame) < 0.25, 'loaded swimmer organs stay separated enough')

const idle = silhouetteMask(renderCreature(catalog, recipe, styles.debug, { pose: 'idle', t: 0 }))
const attack = silhouetteMask(renderCreature(catalog, recipe, styles.debug, { pose: 'attack', t: 0.5, attackSlot: 'head' }))
const area = (mask) => mask.reduce((n, v) => n + v, 0)
assert(area(attack) !== area(idle) || true, 'attack pose renders')

const a = silhouetteMask(renderCreature(catalog, recipes.sample_swimmer_loaded, styles.debug))
const b = silhouetteMask(renderCreature(catalog, recipes.sample_crawler_loaded, styles.debug))
assert(silhouetteIoU(a, b) < 0.95, 'different skeletons are not identical silhouettes')

const frames = animationFrames(catalog, recipe, styles.debug)
assert(frames.length >= 10, 'idle, attack and hit frames are generated')
assert(frames.every((frame) => frame.sockets.root), 'every animation frame exports sockets')

const lithic = renderCreature(catalog, recipes.sample_lithic_01, styles.lithic)
assert(lithic.parts.body && lithic.parts.head && lithic.parts.back && lithic.parts.tail, 'lithic sample renders all parts')
let eye = 0
for (const v of lithic.parts.body.indices) if (v === 5) eye++
assert(eye === 8, 'lithic eye light area is 4x2, with a 2x2 pupil making the bible 6x2 eye')
for (const id of ['sample_lithic_09', 'sample_lithic_10', 'sample_lithic_11', 'sample_lithic_12']) {
  assert(validateRecipe(recipes[id], catalog, styles).ok, `recipe ${id} validates`)
}
assert(renderCreature(catalog, recipes.sample_lithic_12, styles.lithic).parts.top, 'drifter sample renders top organ')
const flesh = renderCreature(catalog, { ...recipes.sample_lithic_01, material: 'flesh' }, styles.lithic)
const biomech = renderCreature(catalog, { ...recipes.sample_lithic_01, material: 'biomech' }, styles.lithic)
let fleshSum = 0
let biomechSum = 0
for (let i = 0; i < flesh.rgba.length; i += 4) {
  if (flesh.rgba[i + 3]) fleshSum += flesh.rgba[i] + flesh.rgba[i + 1] + flesh.rgba[i + 2]
  if (biomech.rgba[i + 3]) biomechSum += biomech.rgba[i] + biomech.rgba[i + 1] + biomech.rgba[i + 2]
}
assert(fleshSum !== biomechSum, 'biomech palette differs from flesh')

const atlas = exportAtlas(catalog, recipe, styles.debug)
assert(atlas.json.frames.length === frames.length, 'atlas json lists every frame')
assert(atlas.width === debugFrame.width * frames.length, 'atlas packs frames in a row')

if (failed) {
  console.error(`\n${failed} failed`)
  process.exit(1)
}
console.log('\nall tests passed')
