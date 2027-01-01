import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContract } from '../creature-data/validate.mjs'
import {
  renderCreature,
  scaleNearest,
  silhouetteFrame,
  compareBuilds,
} from './render.js'
import { encodePng, blit, fill } from './png.mjs'
import { drawText } from './font.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = join(root, 'creature-data')
const exportDir = join(dataDir, 'exports')
const artifactDir = '/opt/cursor/artifacts'
mkdirSync(exportDir, { recursive: true })
mkdirSync(artifactDir, { recursive: true })

const { catalog, recipes } = loadContract(dataDir)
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
const samples = sampleIds.map((id) => recipes[id])

function save(name, width, height, rgba) {
  const png = encodePng(width, height, rgba)
  writeFileSync(join(exportDir, name), png)
  writeFileSync(join(artifactDir, name), png)
}

function blank(width, height, color) {
  const rgba = new Uint8ClampedArray(width * height * 4)
  fill(rgba, ...color)
  return rgba
}

function pasteFrame(dst, dstW, frame, x, y, scale) {
  const scaled = scaleNearest(frame, scale)
  blit(dst, dstW, scaled.rgba, scaled.width, scaled.height, x, y)
  return scaled
}

for (const recipe of samples) {
  const frame = renderCreature(catalog, { ...recipe, material: 'flesh' })
  const big = scaleNearest(frame, 8)
  save(`${recipe.id}.png`, big.width, big.height, big.rgba)
}

{
  const cols = 4
  const rows = 2
  const scale = 6
  const cellW = 128 * scale + 24
  const cellH = 96 * scale + 48
  const width = cols * cellW
  const height = rows * cellH + 36
  const rgba = blank(width, height, [16, 28, 32, 255])
  drawText(rgba, width, 'FLESH SAMPLES', 16, 10, [232, 220, 180], 2)
  samples.forEach((recipe, i) => {
    const col = i % cols
    const row = Math.floor(i / cols)
    const frame = renderCreature(catalog, { ...recipe, material: 'flesh' })
    const x = col * cellW + 12
    const y = 36 + row * cellH
    pasteFrame(rgba, width, frame, x, y, scale)
    drawText(rgba, width, recipe.id.replace('sample_', '').slice(0, 18), x, y + 96 * scale + 8, [220, 230, 220], 2)
  })
  save('contact-sheet-flesh.png', width, height, rgba)
}

{
  const recipe = { ...recipes.sample_anomalocaris_hunter }
  const materials = ['bone', 'flesh', 'biomech', 'cosmic']
  const scale = 7
  const cellW = 128 * scale + 28
  const width = materials.length * cellW
  const height = 96 * scale + 70
  const rgba = blank(width, height, [16, 28, 32, 255])
  drawText(rgba, width, 'ONE CREATURE FOUR MATERIALS', 16, 10, [232, 220, 180], 2)
  materials.forEach((material, i) => {
    const frame = renderCreature(catalog, { ...recipe, material })
    const x = i * cellW + 14
    pasteFrame(rgba, width, frame, x, 40, scale)
    drawText(rgba, width, material, x, 40 + 96 * scale + 8, [220, 230, 220], 2)
  })
  save('materials-four.png', width, height, rgba)
}

{
  const scale = 2
  const cellW = 128 * scale + 16
  const width = samples.length * cellW
  const height = 96 * scale + 56
  const rgba = blank(width, height, [244, 241, 234, 255])
  drawText(rgba, width, 'SILHOUETTES PHONE SIZE', 12, 8, [30, 28, 24], 2)
  samples.forEach((recipe, i) => {
    const sil = silhouetteFrame(renderCreature(catalog, recipe))
    pasteFrame(rgba, width, sil, i * cellW + 8, 32, scale)
  })
  save('silhouette-sheet.png', width, height, rgba)
}

{
  const base = recipes.sample_dimetrodon_claw
  const scale = 7
  const cellW = 128 * scale + 28
  const width = 3 * cellW
  const height = 96 * scale + 70
  const rgba = blank(width, height, [16, 28, 32, 255])
  drawText(rgba, width, 'LEVELS 1 2 3', 16, 10, [232, 220, 180], 2)
  ;[1, 2, 3].forEach((level, i) => {
    const recipe = {
      ...base,
      material: 'flesh',
      organs: {
        head: { id: 'head_anomalocaris_claw', level },
        back: { id: 'back_dimetrodon_sail', level },
        tail: { id: 'tail_stegosaurus_spikes', level },
      },
    }
    const frame = renderCreature(catalog, recipe)
    const x = i * cellW + 14
    pasteFrame(rgba, width, frame, x, 40, scale)
    drawText(rgba, width, `LV${level}`, x, 40 + 96 * scale + 8, [220, 230, 220], 2)
  })
  save('levels-1-2-3.png', width, height, rgba)
}

{
  const recipe = recipes.sample_anomalocaris_hunter
  const idle = scaleNearest(renderCreature(catalog, recipe, { pose: 'idle', t: 0 }), 6)
  const attack = scaleNearest(renderCreature(catalog, recipe, { pose: 'attack', t: 0.4, attackSlot: 'head' }), 6)
  const width = idle.width + attack.width
  const height = idle.height
  const rgba = blank(width, height, [16, 28, 32, 255])
  blit(rgba, width, idle.rgba, idle.width, idle.height, 0, 0)
  blit(rgba, width, attack.rgba, attack.width, attack.height, idle.width, 0)
  save('idle-attack-frames.png', width, height, rgba)
}

const { warnings } = compareBuilds(catalog, samples)
writeFileSync(join(exportDir, 'warnings.json'), JSON.stringify(warnings, null, 2))
writeFileSync(join(artifactDir, 'warnings.json'), JSON.stringify(warnings, null, 2))
console.log('exported artifacts', warnings.length, 'warnings')
