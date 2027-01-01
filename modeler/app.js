import {
  renderCreature,
  scaleNearest,
  silhouetteFrame,
  compareBuilds,
  exportAtlas,
} from './render.js'

const DATA_ROOT = new URL('../creature-data/', import.meta.url)

const state = {
  catalog: null,
  styles: {},
  recipes: [],
  recipe: {
    schema_version: 2,
    id: 'draft',
    name: '草稿',
    skeleton: 'skel_swimmer',
    style: 'lithic',
    material: 'flesh',
    organs: {
      head: { id: 'head_anomalocaris_claw', level: 2 },
      back: { id: 'back_orthoceras_shell', level: 2 },
      tail: { id: 'tail_stegosaurus_spikes', level: 2 },
    },
  },
  pose: 'idle',
  overlay: false,
  facing: 1,
  t: 0,
}

const $ = (id) => document.getElementById(id)

async function loadJson(path) {
  const res = await fetch(new URL(path, DATA_ROOT))
  if (!res.ok) throw new Error(`无法读取 ${path}`)
  return res.json()
}

function currentStyle() {
  return state.styles[state.recipe.style]
}

function skeleton() {
  return state.catalog.skeletons[state.recipe.skeleton]
}

function organsFor(slotType) {
  return Object.entries(state.catalog.organs).filter(([, organ]) => (
    organ.slot_types.includes(slotType) && organ.skeletons.includes(state.recipe.skeleton)
  ))
}

function resetOrgansForSkeleton() {
  const next = {}
  for (const slotId of Object.keys(skeleton().slots)) next[slotId] = state.recipe.organs[slotId] ?? null
  state.recipe.organs = next
}

function fillSkeletonSelect() {
  const select = $('skeleton')
  select.replaceChildren()
  for (const [id, skel] of Object.entries(state.catalog.skeletons)) select.add(new Option(skel.name, id))
  select.value = state.recipe.skeleton
}

function fillStyleSelect() {
  const select = $('style')
  select.replaceChildren()
  for (const [id, style] of Object.entries(state.styles)) select.add(new Option(style.name, id))
  select.value = state.recipe.style
}

function fillMaterials() {
  const box = $('materials')
  box.replaceChildren()
  for (const id of Object.keys(currentStyle().materials)) {
    const button = document.createElement('button')
    button.textContent = id
    button.className = state.recipe.material === id ? 'on' : ''
    button.onclick = () => {
      state.recipe.material = id
      sync()
    }
    box.append(button)
  }
}

function fillSlots() {
  const root = $('slots')
  root.replaceChildren()
  for (const [slotId, slot] of Object.entries(skeleton().slots)) {
    const label = document.createElement('label')
    label.textContent = `${slotId} · ${slot.grow}`
    const select = document.createElement('select')
    select.add(new Option('无', ''))
    for (const [id, organ] of organsFor(slot.type)) select.add(new Option(organ.name, id))
    select.value = state.recipe.organs[slotId]?.id ?? ''
    select.onchange = () => {
      state.recipe.organs[slotId] = select.value ? { id: select.value, level: state.recipe.organs[slotId]?.level ?? 2 } : null
      sync()
    }
    const chips = document.createElement('div')
    chips.className = 'chips'
    for (const level of [1, 2, 3]) {
      const button = document.createElement('button')
      button.textContent = `Lv${level}`
      button.className = state.recipe.organs[slotId]?.level === level ? 'on' : ''
      button.disabled = !state.recipe.organs[slotId]
      button.onclick = () => {
        if (!state.recipe.organs[slotId]) return
        state.recipe.organs[slotId].level = level
        sync()
      }
      chips.append(button)
    }
    label.append(select, chips)
    root.append(label)
  }
}

function blitNearest(ctx, frame, dx, dy, scale, flip = 1) {
  const img = ctx.createImageData(frame.width, frame.height)
  img.data.set(frame.rgba)
  const off = document.createElement('canvas')
  off.width = frame.width
  off.height = frame.height
  off.getContext('2d').putImageData(img, 0, 0)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.translate(dx + (flip < 0 ? frame.width * scale : 0), dy)
  ctx.scale(flip * scale, scale)
  ctx.drawImage(off, 0, 0)
  ctx.restore()
}

function currentFrame() {
  return renderCreature(state.catalog, state.recipe, currentStyle(), {
    pose: state.pose,
    t: state.t,
    attackSlot: Object.keys(skeleton().slots)[0],
    overlay: state.overlay,
  })
}

function drawHero() {
  const canvas = $('hero')
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#0b1c22'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const frame = currentFrame()
  const scale = 4
  blitNearest(ctx, frame, Math.round((canvas.width - frame.width * scale) / 2), Math.round((canvas.height - frame.height * scale) / 2), scale, state.facing)
}

function drawPhone() {
  const canvas = $('phone')
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#091c26'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#122e36'
  ctx.fillRect(24, 48, 796, 250)
  const frame = currentFrame()
  const scale = 2
  blitNearest(ctx, frame, Math.round(canvas.width * 0.34 - (frame.width * scale) / 2), Math.round(canvas.height * 0.48 - (frame.height * scale) / 2), scale, state.facing)
}

function drawSheet() {
  const canvas = $('sheet')
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#f4f1ea'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const recipes = state.recipes.length ? state.recipes : [state.recipe]
  const { warnings } = compareBuilds(state.catalog, recipes, currentStyle())
  const cell = Math.floor(canvas.width / recipes.length)
  recipes.forEach((recipe, i) => {
    const sil = silhouetteFrame(renderCreature(state.catalog, { ...recipe, style: state.recipe.style, material: state.recipe.material }, currentStyle()))
    const scale = Math.max(1, Math.floor((cell - 4) / sil.width))
    blitNearest(ctx, sil, i * cell + Math.round((cell - sil.width * scale) / 2), 28, scale, 1)
  })
  const list = $('warnings')
  list.replaceChildren()
  if (!warnings.length) {
    const item = document.createElement('li')
    item.textContent = '没有超范围、重叠或剪影过近的警告。'
    item.style.color = '#9aada8'
    list.append(item)
  } else {
    for (const warning of warnings) {
      const item = document.createElement('li')
      item.textContent = warning.type === 'similar'
        ? `剪影过近：${warning.a} / ${warning.b}`
        : `${warning.type}：${warning.id ?? warning.a}（${Number(warning.value).toFixed(2)}）`
      list.append(item)
    }
  }
}

function download(name, blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

function frameToBlob(frame, scale = 4) {
  const scaled = scaleNearest(frame, scale)
  const canvas = document.createElement('canvas')
  canvas.width = scaled.width
  canvas.height = scaled.height
  const ctx = canvas.getContext('2d')
  const img = ctx.createImageData(scaled.width, scaled.height)
  img.data.set(scaled.rgba)
  ctx.putImageData(img, 0, 0)
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

function sync() {
  fillSkeletonSelect()
  fillStyleSelect()
  fillMaterials()
  fillSlots()
  $('idle').classList.toggle('on', state.pose === 'idle')
  $('attack').classList.toggle('on', state.pose === 'attack')
  $('hit').classList.toggle('on', state.pose === 'hit')
  $('overlay').classList.toggle('on', state.overlay)
  drawHero()
  drawPhone()
  drawSheet()
}

function bind() {
  $('skeleton').onchange = () => {
    state.recipe.skeleton = $('skeleton').value
    resetOrgansForSkeleton()
    sync()
  }
  $('style').onchange = () => {
    state.recipe.style = $('style').value
    if (!currentStyle().materials[state.recipe.material]) state.recipe.material = Object.keys(currentStyle().materials)[0]
    sync()
  }
  $('idle').onclick = () => { state.pose = 'idle'; sync() }
  $('attack').onclick = () => { state.pose = 'attack'; sync() }
  $('hit').onclick = () => { state.pose = 'hit'; sync() }
  $('overlay').onclick = () => { state.overlay = !state.overlay; sync() }
  $('flip').onclick = () => { state.facing *= -1; sync() }
  $('refresh-sheet').onclick = drawSheet
  $('export-json').onclick = () => {
    download('creature-recipe.json', new Blob([JSON.stringify(state.recipe, null, 2)], { type: 'application/json' }))
  }
  $('export-png').onclick = async () => {
    download('creature.png', await frameToBlob(currentFrame(), 6))
  }
  $('export-atlas').onclick = async () => {
    const atlas = exportAtlas(state.catalog, state.recipe, currentStyle())
    download('creature-atlas.png', await frameToBlob(atlas, 2))
    download('creature-atlas.json', new Blob([JSON.stringify(atlas.json, null, 2)], { type: 'application/json' }))
  }
}

async function boot() {
  try {
    state.catalog = await loadJson('catalog.json')
    const index = await loadJson('styles/index.json')
    for (const id of index.styles) state.styles[id] = await loadJson(`styles/${id}/style.json`)
    const ids = [
      'sample_lithic_01', 'sample_lithic_02', 'sample_lithic_03', 'sample_lithic_04',
      'sample_lithic_05', 'sample_lithic_06', 'sample_lithic_07', 'sample_lithic_08',
      'sample_lithic_09', 'sample_lithic_10', 'sample_lithic_11', 'sample_lithic_12',
    ]
    state.recipes = await Promise.all(ids.map((id) => loadJson(`recipes/${id}.json`)))
    bind()
    sync()
    $('status').textContent = '骨架和风格包已分开。'
    if (new URLSearchParams(location.search).has('freeze')) return
    const tick = (now) => {
      state.t = now / 1000
      if (state.pose === 'idle') {
        drawHero()
        drawPhone()
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  } catch (error) {
    $('status').textContent = `${error.message}。请用本地服务器打开。`
  }
}

boot()
