import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadContract } from '../creature-data/validate.mjs'
import {
  renderCreature,
  scaleNearest,
  animationFrames,
  exportAtlas,
  inspectCreature,
} from './render.js'
import { encodePng, blit, fill } from './png.mjs'
import { drawText } from './font.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = join(root, 'creature-data')
const exportDir = join(dataDir, 'exports')
const artifactDir = '/opt/cursor/artifacts'
mkdirSync(exportDir, { recursive: true })
mkdirSync(artifactDir, { recursive: true })

const { catalog, styles, recipes } = loadContract(dataDir)
const style = styles.debug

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

function paste(dst, dstW, frame, x, y, scale) {
  const scaled = scaleNearest(frame, scale)
  blit(dst, dstW, scaled.rgba, scaled.width, scaled.height, x, y)
}

function emptyRecipe(skeletonId) {
  return {
    schema_version: 2,
    id: `${skeletonId}_empty`,
    skeleton: skeletonId,
    style: 'debug',
    material: 'flesh',
    organs: Object.fromEntries(Object.keys(catalog.skeletons[skeletonId].slots).map((slot) => [slot, null])),
  }
}

const loadedBySkel = {
  skel_swimmer: recipes.sample_swimmer_loaded,
  skel_crawler: recipes.sample_crawler_loaded,
  skel_flyer: recipes.sample_flyer_loaded,
  skel_myriapod: recipes.sample_myriapod_loaded,
}

{
  const ids = Object.keys(catalog.skeletons)
  const scale = 4
  const cellW = 160 * scale + 24
  const cellH = 112 * scale + 36
  const width = ids.length * cellW
  const height = cellH * 2 + 40
  const rgba = blank(width, height, [16, 28, 32, 255])
  drawText(rgba, width, 'DEBUG SKELETONS EMPTY / LOADED', 12, 10, [232, 220, 180], 2)
  ids.forEach((id, i) => {
    paste(rgba, width, renderCreature(catalog, emptyRecipe(id), style), i * cellW + 12, 36, scale)
    drawText(rgba, width, `${id.replace('skel_', '')} EMPTY`, i * cellW + 12, 36 + 112 * scale + 6, [220, 230, 220], 2)
    paste(rgba, width, renderCreature(catalog, loadedBySkel[id], style), i * cellW + 12, 36 + cellH, scale)
    drawText(rgba, width, `${id.replace('skel_', '')} LOADED`, i * cellW + 12, 36 + cellH + 112 * scale + 6, [220, 230, 220], 2)
  })
  save('skeleton-sheet-debug.png', width, height, rgba)
}

{
  const ids = Object.keys(catalog.skeletons)
  const scale = 4
  const cellW = 160 * scale + 24
  const cellH = 112 * scale + 36
  const width = ids.length * cellW
  const height = cellH + 40
  const rgba = blank(width, height, [16, 28, 32, 255])
  drawText(rgba, width, 'SOCKET AND ENVELOPE OVERLAY', 12, 10, [232, 220, 180], 2)
  ids.forEach((id, i) => {
    paste(rgba, width, renderCreature(catalog, loadedBySkel[id], style, { overlay: true }), i * cellW + 12, 36, scale)
    drawText(rgba, width, id.replace('skel_', '').toUpperCase(), i * cellW + 12, 36 + 112 * scale + 6, [220, 230, 220], 2)
  })
  save('skeleton-overlay-debug.png', width, height, rgba)
}

{
  const recipe = recipes.sample_swimmer_loaded
  const frames = animationFrames(catalog, recipe, style).filter((frame) => frame.name.startsWith('idle_') || frame.name.startsWith('attack_'))
  const scale = 3
  const cellW = 160 * scale + 8
  const width = frames.length * cellW
  const height = 112 * scale + 40
  const rgba = blank(width, height, [16, 28, 32, 255])
  drawText(rgba, width, 'IDLE AND ATTACK FRAMES', 12, 8, [232, 220, 180], 2)
  frames.forEach((frame, i) => {
    paste(rgba, width, frame, i * cellW + 4, 28, scale)
  })
  save('animation-strip-swimmer.png', width, height, rgba)

  const atlas = exportAtlas(catalog, recipe, style)
  save('sample_swimmer_loaded-atlas.png', atlas.width, atlas.height, atlas.rgba)
  writeFileSync(join(exportDir, 'sample_swimmer_loaded-atlas.json'), JSON.stringify(atlas.json, null, 2))
  writeFileSync(join(artifactDir, 'sample_swimmer_loaded-atlas.json'), JSON.stringify(atlas.json, null, 2))
}

const warnings = Object.values(loadedBySkel).flatMap((recipe) => inspectCreature(catalog, recipe, style).warnings)
writeFileSync(join(exportDir, 'warnings.json'), JSON.stringify(warnings, null, 2))
writeFileSync(join(artifactDir, 'warnings.json'), JSON.stringify(warnings, null, 2))
console.log('exported', warnings.length, 'warnings')
