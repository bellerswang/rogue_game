import {
  renderCreature,
  scaleNearest,
  silhouetteFrame,
  compareBuilds,
} from './render.js'

const DATA_ROOT = new URL('../creature-data/', import.meta.url)
const SLOTS = ['head', 'back', 'tail']

const state = {
  catalog: null,
  recipes: [],
  recipe: {
    schema_version: 1,
    id: 'draft',
    name: '草稿',
    body: 'body_pikaia',
    material: 'flesh',
    organs: {
      head: { id: 'head_anomalocaris_claw', level: 2 },
      back: { id: 'back_orthoceras_shell', level: 2 },
      tail: { id: 'tail_stegosaurus_spikes', level: 2 },
    },
  },
  pose: 'idle',
  facing: 1,
  t: 0,
}

const $ = (id) => document.getElementById(id)

async function loadJson(path) {
  const res = await fetch(new URL(path, DATA_ROOT))
  if (!res.ok) throw new Error(`无法读取 ${path}`)
  return res.json()
}

function organsFor(slot) {
  return Object.entries(state.catalog.organs).filter(([, organ]) => organ.slot === slot)
}

function fillSelect(slot) {
  const select = $(slot)
  select.replaceChildren()
  select.add(new Option('无', ''))
  for (const [id, organ] of organsFor(slot)) select.add(new Option(organ.name, id))
  const equipped = state.recipe.organs[slot]
  select.value = equipped?.id ?? ''
}

function fillLevels(slot) {
  const box = $(`${slot}-level`)
  box.replaceChildren()
  for (const level of [1, 2, 3]) {
    const button = document.createElement('button')
    button.textContent = `Lv${level}`
    button.className = state.recipe.organs[slot]?.level === level ? 'on' : ''
    button.disabled = !state.recipe.organs[slot]
    button.onclick = () => {
      if (!state.recipe.organs[slot]) return
      state.recipe.organs[slot].level = level
      sync()
    }
    box.append(button)
  }
}

function fillMaterials() {
  const box = $('materials')
  box.replaceChildren()
  for (const [id, material] of Object.entries(state.catalog.materials)) {
    const button = document.createElement('button')
    button.textContent = material.name
    button.className = state.recipe.material === id ? 'on' : ''
    button.onclick = () => {
      state.recipe.material = id
      sync()
    }
    box.append(button)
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
  return renderCreature(state.catalog, state.recipe, {
    pose: state.pose,
    t: state.t,
    attackSlot: 'head',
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
  const dx = Math.round((canvas.width - frame.width * scale) / 2)
  const dy = Math.round((canvas.height - frame.height * scale) / 2)
  blitNearest(ctx, frame, dx, dy, scale, state.facing)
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
  const dx = Math.round(canvas.width * 0.34 - (frame.width * scale) / 2)
  const dy = Math.round(canvas.height * 0.48 - (frame.height * scale) / 2)
  blitNearest(ctx, frame, dx, dy, scale, state.facing)
  ctx.fillStyle = '#63f5cc'
  ctx.fillRect(70, 330, 36, 36)
  ctx.fillStyle = '#ff746d'
  ctx.fillRect(740, 330, 36, 36)
}

function drawSheet() {
  const canvas = $('sheet')
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#f4f1ea'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  const recipes = state.recipes.length ? state.recipes : [state.recipe]
  const { warnings } = compareBuilds(state.catalog, recipes)
  const cell = Math.floor(canvas.width / recipes.length)
  recipes.forEach((recipe, i) => {
    const sil = silhouetteFrame(renderCreature(state.catalog, { ...recipe, material: state.recipe.material }))
    const scale = 2
    const dx = i * cell + Math.round((cell - sil.width * scale) / 2)
    const dy = 28
    blitNearest(ctx, sil, dx, dy, scale, 1)
  })
  const list = $('warnings')
  list.replaceChildren()
  if (!warnings.length) {
    const item = document.createElement('li')
    item.textContent = '没有剪影过近或器官过度重叠的警告。'
    item.style.color = '#9aada8'
    list.append(item)
  } else {
    for (const warning of warnings) {
      const item = document.createElement('li')
      item.textContent = warning.type === 'similar'
        ? `剪影过近：${warning.a} / ${warning.b}（IoU ${warning.value.toFixed(2)}）`
        : `器官重叠过多：${warning.a}（${warning.value.toFixed(2)}）`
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
  for (const slot of SLOTS) {
    fillSelect(slot)
    fillLevels(slot)
  }
  fillMaterials()
  $('idle').classList.toggle('on', state.pose === 'idle')
  $('attack').classList.toggle('on', state.pose === 'attack')
  drawHero()
  drawPhone()
  drawSheet()
}

function bind() {
  for (const slot of SLOTS) {
    $(slot).onchange = () => {
      const id = $(slot).value
      state.recipe.organs[slot] = id ? { id, level: state.recipe.organs[slot]?.level ?? 2 } : null
      sync()
    }
  }
  $('idle').onclick = () => { state.pose = 'idle'; sync() }
  $('attack').onclick = () => { state.pose = 'attack'; sync() }
  $('flip').onclick = () => { state.facing *= -1; sync() }
  $('refresh-sheet').onclick = drawSheet
  $('export-json').onclick = () => {
    download('creature-recipe.json', new Blob([JSON.stringify(state.recipe, null, 2)], { type: 'application/json' }))
  }
  $('export-png').onclick = async () => {
    download('creature.png', await frameToBlob(currentFrame(), 6))
  }
  $('export-frames').onclick = async () => {
    const idle = renderCreature(state.catalog, state.recipe, { pose: 'idle', t: 0 })
    const attack = renderCreature(state.catalog, state.recipe, { pose: 'attack', t: 0.5, attackSlot: 'head' })
    const scale = 4
    const a = scaleNearest(idle, scale)
    const b = scaleNearest(attack, scale)
    const canvas = document.createElement('canvas')
    canvas.width = a.width + b.width
    canvas.height = a.height
    const ctx = canvas.getContext('2d')
    const put = (frame, x) => {
      const img = ctx.createImageData(frame.width, frame.height)
      img.data.set(frame.rgba)
      const off = document.createElement('canvas')
      off.width = frame.width
      off.height = frame.height
      off.getContext('2d').putImageData(img, 0, 0)
      ctx.drawImage(off, x, 0)
    }
    put(a, 0)
    put(b, a.width)
    canvas.toBlob((blob) => download('creature-frames.png', blob), 'image/png')
  }
}

async function boot() {
  try {
    state.catalog = await loadJson('catalog.json')
    const ids = [
      'sample_anomalocaris_hunter',
      'sample_dunkleosteus_sail',
      'sample_sabre_meganeura',
      'sample_orthoceras_club',
      'sample_dimetrodon_claw',
      'sample_thagomizer_wings',
      'sample_full_level3',
      'sample_starter_claw',
    ]
    state.recipes = await Promise.all(ids.map((id) => loadJson(`recipes/${id}.json`)))
    bind()
    sync()
    $('status').textContent = '头向前，背向上，尾向后。'
    const freeze = new URLSearchParams(location.search).has('freeze')
    if (freeze) return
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
    $('status').textContent = `${error.message}。请用本地服务器打开，不要直接用文件协议。`
  }
}

boot()
