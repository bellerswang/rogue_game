import { mkdirSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContract } from '../creature-data/validate.mjs'
import {
  renderCreature,
  scaleNearest,
  silhouetteFrame,
  creatureBounds,
  inspectCreature,
  silhouetteMask,
  silhouetteIoU,
  envelopeOverflow,
  organOverlapRatio,
} from './render.js'
import { compositeIndexGrid } from './lithic.js'
import { encodePng, blit, fill } from './png.mjs'
import { drawText } from './font.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = join(root, 'creature-data')
const reviewDir = join(dataDir, 'review')
const exportDir = join(dataDir, 'exports')
const artifactDir = '/opt/cursor/artifacts'
for (const dir of [reviewDir, exportDir, artifactDir]) mkdirSync(dir, { recursive: true })

const { catalog, styles, recipes } = loadContract(dataDir)
const style = styles.lithic
const sampleIds = Array.from({ length: 12 }, (_, i) => `sample_lithic_${String(i + 1).padStart(2, '0')}`)

function savePng(name, width, height, rgba) {
  const png = encodePng(width, height, rgba)
  writeFileSync(join(exportDir, name), png)
  writeFileSync(join(artifactDir, name), png)
}

function blank(width, height, color) {
  const rgba = new Uint8ClampedArray(width * height * 4)
  fill(rgba, ...color)
  return rgba
}

function paste(dst, dstW, frame, x, y, scale) {
  const scaled = scaleNearest(frame, scale)
  blit(dst, dstW, scaled.rgba, scaled.width, scaled.height, x, y)
}

function emptyRecipe(skeletonId) {
  return {
    schema_version: 2,
    id: `${skeletonId}_empty`,
    skeleton: skeletonId,
    style: 'lithic',
    material: 'flesh',
    organs: Object.fromEntries(Object.keys(catalog.skeletons[skeletonId].slots).map((slot) => [slot, null])),
  }
}

function typicalRecipe(skeletonId) {
  const picks = {
    skel_swimmer: { head: 'head_opabinia_proboscis', back: 'back_trilobite_carapace', tail: 'tail_forked_caudal' },
    skel_crawler: { head: 'head_tiktaalik_snout', back: 'back_arthropleura_plates', tail: 'tail_scorpion_sting' },
    skel_flyer: { head: 'head_dunkleosteus_jaw', back: 'back_meganeura_wings', tail: 'tail_forked_caudal' },
    skel_myriapod: { head: 'head_trilobite_shield', back: 'back_arthropleura_plates' },
    skel_arthropod: { head: 'head_eurypterid_pincer', back: 'back_crinoid_crown', tail: 'tail_hallucigenia_spines' },
    skel_cephalopod: { head: 'head_trilobite_shield', back: 'back_ray_dorsal_fin' },
    skel_drifter: { top: 'top_jelly_crown', bottom: 'bottom_jelly_tentacles' },
  }
  const organs = {}
  for (const slot of Object.keys(catalog.skeletons[skeletonId].slots)) {
    organs[slot] = { id: picks[skeletonId][slot], level: 2 }
  }
  return { schema_version: 2, id: `${skeletonId}_full`, skeleton: skeletonId, style: 'lithic', material: 'flesh', organs }
}

function relL(hex) {
  const n = hex.replace('#', '')
  const rgb = [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}

function partArea(part) {
  let n = 0
  for (const v of part.indices) if (v > 1) n++
  return n
}

function overlapPct(a, b) {
  let overlap = 0
  let area = 0
  for (let i = 0; i < a.indices.length; i++) {
    const af = a.indices[i] > 1
    if (af) area++
    if (af && b.indices[i] > 1) overlap++
  }
  return area ? overlap / area : 0
}

const legend = `index legend
0 transparent
1 outline #14151A
2 body dark
3 body mid
4 body light
5 eye
6 material light
7 attack dark
8 attack mid
9 attack light
10 defence dark
11 defence mid
12 defence light
13 mobility dark
14 mobility mid
15 mobility light
16 material dark
`

{
  const ids = Object.keys(catalog.skeletons)
  const scale = 3
  const cellW = 192 * scale + 12
  const cellH = 144 * scale + 24
  const width = ids.length * cellW
  const height = 2 * cellH + 36
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'SPECIES EMPTY AND FULL', 12, 8, [238, 230, 210], 2)
  ids.forEach((id, i) => {
    paste(rgba, width, renderCreature(catalog, emptyRecipe(id), style), i * cellW + 6, 32, scale)
    paste(rgba, width, renderCreature(catalog, typicalRecipe(id), style), i * cellW + 6, 32 + cellH, scale)
    drawText(rgba, width, id.replace('skel_', '').toUpperCase(), i * cellW + 6, 32 + 144 * scale + 4, [220, 210, 190], 2)
  })
  savePng('lithic-species-sheet.png', width, height, rgba)
}

{
  const organIds = Object.keys(catalog.organs)
  const scale = 2
  const cellW = 192 * scale + 8
  const cellH = 144 * scale + 18
  const width = 3 * cellW
  const height = organIds.length * cellH + 32
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'ORGAN CATALOGUE L1 L2 L3', 12, 8, [238, 230, 210], 2)
  organIds.forEach((organId, row) => {
    const organ = catalog.organs[organId]
    const skelId = organ.skeletons[0]
    const slotId = Object.entries(catalog.skeletons[skelId].slots).find(([, slot]) => organ.slot_types.includes(slot.type))[0]
    ;[1, 2, 3].forEach((level, col) => {
      const recipe = emptyRecipe(skelId)
      recipe.organs[slotId] = { id: organId, level }
      paste(rgba, width, renderCreature(catalog, recipe, style), col * cellW + 4, 28 + row * cellH, scale)
    })
    drawText(rgba, width, organId.replaceAll('_', ' ').toUpperCase(), 8, 28 + row * cellH + 144 * scale + 2, [220, 210, 190], 1)
  })
  savePng('lithic-organ-catalogue.png', width, height, rgba)
}

{
  const scale = 3
  const cols = 4
  const cellW = 192 * scale + 12
  const cellH = 144 * scale + 24
  const width = cols * cellW
  const height = 3 * cellH + 32
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'TWELVE LITHIC SAMPLES', 12, 8, [238, 230, 210], 2)
  sampleIds.forEach((id, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    paste(rgba, width, renderCreature(catalog, recipes[id], style), col * cellW + 6, 28 + row * cellH, scale)
    drawText(rgba, width, id.replace('sample_', '').toUpperCase(), col * cellW + 6, 28 + row * cellH + 144 * scale + 4, [220, 210, 190], 2)
  })
  savePng('lithic-flesh-samples.png', width, height, rgba)
}

{
  const scale = 2
  const cellW = 192 * scale + 8
  const width = sampleIds.length * cellW
  const height = 144 * scale + 36
  const rgba = blank(width, height, [244, 241, 234, 255])
  drawText(rgba, width, 'PHONE SILHOUETTES', 8, 6, [30, 28, 24], 2)
  sampleIds.forEach((id, i) => {
    paste(rgba, width, silhouetteFrame(renderCreature(catalog, recipes[id], style)), i * cellW + 4, 24, scale)
  })
  savePng('lithic-silhouette-sheet.png', width, height, rgba)
}

{
  const scale = 4
  const cellW = 192 * scale + 16
  const width = 2 * cellW
  const height = 144 * scale + 48
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'ACT 1 BONE AND ACT 2 FLESH', 12, 8, [238, 230, 210], 2)
  paste(rgba, width, renderCreature(catalog, recipes.sample_act1_bone, style), 8, 28, scale)
  paste(rgba, width, renderCreature(catalog, recipes.sample_act2_flesh, style), cellW + 8, 28, scale)
  drawText(rgba, width, 'ACT1 BONE', 8, 28 + 144 * scale + 4, [220, 210, 190], 2)
  drawText(rgba, width, 'ACT2 FLESH', cellW + 8, 28 + 144 * scale + 4, [220, 210, 190], 2)
  savePng('lithic-act-materials.png', width, height, rgba)
}

for (const file of readdirSync(reviewDir)) {
  if (file.startsWith('sample_lithic_')) unlinkSync(join(reviewDir, file))
}

const glyphs = '0123456789ABCDEFG'
for (const id of sampleIds) {
  const recipe = recipes[id]
  const frame = renderCreature(catalog, recipe, style)
  const grid = compositeIndexGrid(frame)
  const bounds = creatureBounds(frame)
  const lines = [
    `id ${id}`,
    `style lithic material ${recipe.material} skeleton ${recipe.skeleton}`,
    `canvas ${frame.width}x${frame.height}`,
    `bbox ${bounds.minX},${bounds.minY} ${bounds.maxX},${bounds.maxY}`,
    legend.trim(),
    'grid',
  ]
  for (let y = bounds.minY; y <= bounds.maxY; y++) {
    let row = ''
    for (let x = bounds.minX; x <= bounds.maxX; x++) row += glyphs[grid[y * frame.width + x]]
    lines.push(row)
  }
  const text = lines.join('\n') + '\n'
  writeFileSync(join(reviewDir, `${id}.txt`), text)
  writeFileSync(join(artifactDir, `${id}.txt`), text)

  const palette = style.materials[recipe.material].palette
  const bodyLum = relL(palette['3'])
  const organLums = []
  const organs = {}
  for (const [slot, part] of Object.entries(frame.parts)) {
    if (slot === 'body') continue
    const mid = part.role === 'attack' ? '8' : part.role === 'defence' ? '11' : '14'
    organLums.push(relL(palette[mid]))
    organs[slot] = {
      area: partArea(part),
      overlap_with_body_pct: Number((overlapPct(part, frame.parts.body) * 100).toFixed(2)),
    }
  }
  const metrics = {
    id,
    bbox: bounds,
    silhouette_area: [...compositeIndexGrid(frame)].filter(Boolean).length,
    body_area: partArea(frame.parts.body),
    organs,
    body_organ_contrast: {
      body_mid_luminance: Number(bodyLum.toFixed(4)),
      organ_mid_luminance_min: Number(Math.min(...organLums).toFixed(4)),
      delta: Number((Math.min(...organLums) - bodyLum).toFixed(4)),
    },
  }
  const json = JSON.stringify(metrics, null, 2) + '\n'
  writeFileSync(join(reviewDir, `${id}.metrics.json`), json)
  writeFileSync(join(artifactDir, `${id}.metrics.json`), json)
}

const combo = { checked: 0, overflow: [], overlap: [], similar: [] }
for (const [skelId, skel] of Object.entries(catalog.skeletons)) {
  for (const [organId, organ] of Object.entries(catalog.organs)) {
    const slotId = Object.entries(skel.slots).find(([, slot]) => organ.slot_types.includes(slot.type) && organ.skeletons.includes(skelId))?.[0]
    if (!slotId) continue
    for (const level of [1, 2, 3]) {
      const recipe = emptyRecipe(skelId)
      recipe.id = `${skelId}__${organId}__${level}`
      recipe.organs[slotId] = { id: organId, level }
      const frame = renderCreature(catalog, recipe, style)
      combo.checked++
      const overflow = envelopeOverflow(catalog, recipe, frame)
      const overlap = organOverlapRatio(frame)
      if (overflow) combo.overflow.push({ id: recipe.id, overflow })
      if (overlap > (catalog.checks?.organ_overlap_warn ?? 0.18)) combo.overlap.push({ id: recipe.id, overlap })
    }
  }
}
const sampleMasks = sampleIds.map((id) => ({ id, mask: silhouetteMask(renderCreature(catalog, recipes[id], style)) }))
for (let i = 0; i < sampleMasks.length; i++) {
  combo.similar.push(...inspectCreature(catalog, recipes[sampleMasks[i].id], style).warnings)
  for (let j = i + 1; j < sampleMasks.length; j++) {
    const iou = silhouetteIoU(sampleMasks[i].mask, sampleMasks[j].mask)
    if (iou > (catalog.checks?.silhouette_iou_warn ?? 0.82)) {
      combo.similar.push({ a: sampleMasks[i].id, b: sampleMasks[j].id, iou: Number(iou.toFixed(3)) })
    }
  }
}
writeFileSync(join(reviewDir, 'combo-report.json'), JSON.stringify(combo, null, 2) + '\n')
writeFileSync(join(artifactDir, 'combo-report.json'), JSON.stringify(combo, null, 2) + '\n')
console.log('lithic artifacts exported', combo.checked, 'combos', combo.overflow.length, 'overflow', combo.overlap.length, 'overlap', combo.similar.length, 'similar')
