import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContract } from '../creature-data/validate.mjs'
import { renderCreature, scaleNearest, silhouetteFrame, creatureBounds } from './render.js'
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
const sampleIds = [
  'sample_lithic_01', 'sample_lithic_02', 'sample_lithic_03', 'sample_lithic_04',
  'sample_lithic_05', 'sample_lithic_06', 'sample_lithic_07', 'sample_lithic_08',
]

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
  const scale = 4
  const cols = 4
  const cellW = 192 * scale + 16
  const cellH = 144 * scale + 28
  const width = cols * cellW
  const height = 2 * cellH + 32
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'LITHIC FLESH SAMPLES', 12, 8, [238, 230, 210], 2)
  sampleIds.forEach((id, i) => {
    const frame = renderCreature(catalog, recipes[id], style)
    const col = i % cols
    const row = Math.floor(i / cols)
    paste(rgba, width, frame, col * cellW + 8, 28 + row * cellH, scale)
    drawText(rgba, width, id.replace('sample_', '').toUpperCase(), col * cellW + 8, 28 + row * cellH + 144 * scale + 4, [220, 210, 190], 2)
  })
  savePng('lithic-flesh-samples.png', width, height, rgba)
}

{
  const recipe = recipes.sample_lithic_01
  const materials = ['bone', 'flesh', 'biomech', 'cosmic']
  const scale = 4
  const cellW = 192 * scale + 16
  const width = materials.length * cellW
  const height = 144 * scale + 48
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'ONE CREATURE FOUR MATERIALS', 12, 8, [238, 230, 210], 2)
  materials.forEach((material, i) => {
    const frame = renderCreature(catalog, { ...recipe, material }, style)
    paste(rgba, width, frame, i * cellW + 8, 28, scale)
    drawText(rgba, width, material.toUpperCase(), i * cellW + 8, 28 + 144 * scale + 4, [220, 210, 190], 2)
  })
  savePng('lithic-four-materials.png', width, height, rgba)
}

{
  const base = recipes.sample_lithic_01
  const scale = 4
  const cellW = 192 * scale + 16
  const width = 3 * cellW
  const height = 144 * scale + 48
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'LEVELS 1 2 3', 12, 8, [238, 230, 210], 2)
  ;[1, 2, 3].forEach((level, i) => {
    const recipe = {
      ...base,
      organs: {
        head: { id: 'head_anomalocaris_claw', level },
        back: { id: 'back_orthoceras_shell', level },
        tail: { id: 'tail_stegosaurus_spikes', level },
      },
    }
    paste(rgba, width, renderCreature(catalog, recipe, style), i * cellW + 8, 28, scale)
    drawText(rgba, width, `LV${level}`, i * cellW + 8, 28 + 144 * scale + 4, [220, 210, 190], 2)
  })
  savePng('lithic-levels-1-2-3.png', width, height, rgba)
}

{
  const ids = ['sample_lithic_01', 'sample_lithic_03', 'sample_lithic_05', 'sample_lithic_07']
  const scale = 4
  const cellW = 192 * scale + 16
  const width = ids.length * cellW
  const height = 144 * scale + 48
  const rgba = blank(width, height, [20, 16, 18, 255])
  drawText(rgba, width, 'FOUR SKELETONS LOADED', 12, 8, [238, 230, 210], 2)
  ids.forEach((id, i) => {
    paste(rgba, width, renderCreature(catalog, recipes[id], style), i * cellW + 8, 28, scale)
    drawText(rgba, width, recipes[id].skeleton.replace('skel_', '').toUpperCase(), i * cellW + 8, 28 + 144 * scale + 4, [220, 210, 190], 2)
  })
  savePng('lithic-four-skeletons.png', width, height, rgba)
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

console.log('lithic artifacts exported')
