const INDEX = { transparent: 0, outline: 1, shadow: 2, mid: 3, highlight: 4, accent: 5 }

function hexToRgb(hex) {
  const n = hex.replace('#', '')
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)]
}

function makeGrid(w, h) {
  return { w, h, data: new Uint8Array(w * h) }
}

function setPx(grid, x, y, v) {
  x |= 0
  y |= 0
  if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return
  grid.data[y * grid.w + x] = v
}

function getPx(grid, x, y) {
  if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return 0
  return grid.data[y * grid.w + x]
}

function fillEllipse(grid, cx, cy, rx, ry, v = INDEX.mid) {
  const x0 = Math.floor(cx - rx)
  const x1 = Math.ceil(cx + rx)
  const y0 = Math.floor(cy - ry)
  const y1 = Math.ceil(cy + ry)
  const rx2 = Math.max(0.6, rx) ** 2
  const ry2 = Math.max(0.6, ry) ** 2
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) setPx(grid, x, y, v)
    }
  }
}

function fillRect(grid, x, y, w, h, v = INDEX.mid) {
  const x0 = Math.round(x)
  const y0 = Math.round(y)
  const x1 = x0 + Math.max(1, Math.round(w))
  const y1 = y0 + Math.max(1, Math.round(h))
  for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) setPx(grid, xx, yy, v)
}

function fillPoly(grid, pts, v = INDEX.mid) {
  let minY = Infinity
  let maxY = -Infinity
  for (const p of pts) {
    minY = Math.min(minY, p[1])
    maxY = Math.max(maxY, p[1])
  }
  minY = Math.floor(minY)
  maxY = Math.ceil(maxY)
  for (let y = minY; y <= maxY; y++) {
    const ys = y + 0.5
    const xs = []
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const yi = pts[i][1]
      const yj = pts[j][1]
      if ((yi > ys) === (yj > ys)) continue
      const x = pts[i][0] + ((ys - yi) * (pts[j][0] - pts[i][0])) / (yj - yi)
      xs.push(x)
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.ceil(xs[k] - 0.5)
      const x1 = Math.floor(xs[k + 1] - 0.5)
      for (let x = x0; x <= x1; x++) setPx(grid, x, y, v)
    }
  }
}

function thickLine(grid, x0, y0, x1, y1, radius, v = INDEX.mid) {
  const dx = x1 - x0
  const dy = y1 - y0
  const len2 = dx * dx + dy * dy
  const r = Math.max(1, radius)
  const minX = Math.floor(Math.min(x0, x1) - r - 1)
  const maxX = Math.ceil(Math.max(x0, x1) + r + 1)
  const minY = Math.floor(Math.min(y0, y1) - r - 1)
  const maxY = Math.ceil(Math.max(y0, y1) + r + 1)
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5
      const py = y + 0.5
      let u = 0
      if (len2 > 0) u = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2))
      const qx = x0 + dx * u
      const qy = y0 + dy * u
      const ddx = px - qx
      const ddy = py - qy
      if (ddx * ddx + ddy * ddy <= r * r) setPx(grid, x, y, v)
    }
  }
}

function shadeInterior(grid) {
  const next = grid.data.slice()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const i = y * grid.w + x
      if (!grid.data[i]) continue
      const up = getPx(grid, x, y - 1)
      const down = getPx(grid, x, y + 1)
      const left = getPx(grid, x - 1, y)
      if (!up || !left) next[i] = INDEX.highlight
      else if (!down) next[i] = INDEX.shadow
      else next[i] = INDEX.mid
    }
  }
  grid.data = next
}

function addOutline(grid) {
  const next = grid.data.slice()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (grid.data[y * grid.w + x]) continue
      if (
        getPx(grid, x - 1, y) > 1 ||
        getPx(grid, x + 1, y) > 1 ||
        getPx(grid, x, y - 1) > 1 ||
        getPx(grid, x, y + 1) > 1
      ) {
        next[y * grid.w + x] = INDEX.outline
      }
    }
  }
  grid.data = next
}

function drawPikaia(grid, cx, cy) {
  fillEllipse(grid, cx + 1, cy, 8, 4.4)
  fillEllipse(grid, cx + 5, cy, 5, 3.4)
  fillPoly(grid, [
    [cx - 11, cy],
    [cx - 5, cy - 3],
    [cx - 5, cy + 3],
  ])
}

function drawAnomalocarisClaw(grid, ax, ay, length, bulk) {
  const reach = length
  const thick = Math.max(2.2, bulk * 0.7)
  thickLine(grid, ax, ay - 1, ax + reach * 0.42, ay - bulk - 1, thick)
  thickLine(grid, ax + reach * 0.42, ay - bulk - 1, ax + reach, ay - 2, thick * 0.85)
  thickLine(grid, ax, ay + 1, ax + reach * 0.42, ay + bulk + 1, thick)
  thickLine(grid, ax + reach * 0.42, ay + bulk + 1, ax + reach, ay + 2, thick * 0.85)
  fillEllipse(grid, ax + 1, ay, thick + 0.4, thick)
}

function drawDunkleosteusJaw(grid, ax, ay, length, bulk) {
  const h = Math.max(5, bulk)
  fillPoly(grid, [
    [ax - 2, ay],
    [ax, ay - h],
    [ax + length * 0.55, ay - h - 1],
    [ax + length + 1, ay - h * 0.35],
    [ax + length + 2, ay - 1],
    [ax + length * 0.35, ay - 1],
    [ax, ay],
  ])
  fillPoly(grid, [
    [ax - 1, ay + 2],
    [ax + length * 0.3, ay + 3],
    [ax + length + 1, ay + h * 0.55],
    [ax + length - 1, ay + h],
    [ax + 1, ay + h * 0.7],
    [ax - 2, ay + 3],
  ])
  fillRect(grid, ax + length - 1, ay, 3, 2, INDEX.accent)
}

function drawSabreTooth(grid, ax, ay, length, bulk) {
  fillEllipse(grid, ax + 2, ay, 3.4, 2.6)
  const thick = Math.max(2, Math.round(bulk * 0.55))
  thickLine(grid, ax + 3, ay + 1, ax + 4, ay + length, thick * 0.55)
  thickLine(grid, ax + 3 + thick + 2, ay + 1, ax + 5 + thick + 2, ay + length - 1, thick * 0.55)
  fillPoly(grid, [
    [ax + 3, ay + length - 1],
    [ax + 5, ay + length + 2],
    [ax + 2, ay + length],
  ])
  fillPoly(grid, [
    [ax + 6 + thick, ay + length - 2],
    [ax + 8 + thick, ay + length + 1],
    [ax + 5 + thick, ay + length - 1],
  ])
}

function drawOrthoceras(grid, ax, ay, length, bulk) {
  const base = Math.max(5, bulk)
  fillPoly(grid, [
    [ax - base * 0.7, ay + 1],
    [ax + base * 0.7, ay + 1],
    [ax + base * 0.22, ay - length],
    [ax - base * 0.22, ay - length],
  ])
  const bands = Math.max(2, Math.floor(length / 7))
  for (let i = 1; i <= bands; i++) {
    const t = i / (bands + 1)
    const y = ay - length * t
    const w = base * (1.3 - t * 0.9)
    fillRect(grid, ax - w * 0.5, y, Math.max(3, w), 2, INDEX.shadow)
  }
}

function drawDimetrodonSail(grid, ax, ay, length, bulk) {
  const half = Math.max(6, bulk * 0.7)
  fillPoly(grid, [
    [ax - half, ay + 1],
    [ax + half, ay + 1],
    [ax + half * 0.15, ay - length],
    [ax - half * 0.35, ay - length * 0.92],
  ])
  thickLine(grid, ax - half * 0.45, ay, ax - half * 0.2, ay - length * 0.78, 1.15, INDEX.highlight)
  thickLine(grid, ax, ay, ax - 1, ay - length + 1, 1.15, INDEX.highlight)
  thickLine(grid, ax + half * 0.4, ay, ax + half * 0.12, ay - length * 0.7, 1.15, INDEX.highlight)
}

function drawMeganeuraWings(grid, ax, ay, length, bulk) {
  fillPoly(grid, [
    [ax + 1, ay],
    [ax + length, ay - 1],
    [ax + length * 0.55, ay - bulk * 0.35],
    [ax + length * 0.28, ay - length],
    [ax - 1, ay - length * 0.28],
  ])
  fillPoly(grid, [
    [ax - 1, ay],
    [ax - length * 0.95, ay - 1],
    [ax - length * 0.5, ay - bulk * 0.3],
    [ax - length * 0.22, ay - length * 0.92],
    [ax + 1, ay - length * 0.24],
  ])
}

function drawStegosaurusSpikes(grid, ax, ay, length, bulk) {
  thickLine(grid, ax + 1, ay, ax - 4, ay, 2.1)
  const spikes = [
    { x: ax - length, y: ay - bulk * 0.55 },
    { x: ax - length * 0.92, y: ay + bulk * 0.5 },
    { x: ax - length * 0.55, y: ay - bulk * 0.85 },
    { x: ax - length * 0.5, y: ay + bulk * 0.75 },
  ]
  for (const tip of spikes) {
    fillPoly(grid, [
      [ax - 3, ay - 2],
      [ax - 3, ay + 2],
      [tip.x, tip.y],
    ])
  }
}

function drawAnkylosaurusClub(grid, ax, ay, length, bulk) {
  thickLine(grid, ax + 1, ay, ax - length + bulk * 0.55, ay, Math.max(2.2, bulk * 0.32))
  fillEllipse(grid, ax - length, ay, bulk * 0.78, bulk * 0.7)
}

const SHAPES = {
  anomalocaris_claw: drawAnomalocarisClaw,
  dunkleosteus_jaw: drawDunkleosteusJaw,
  sabre_tooth: drawSabreTooth,
  orthoceras_shell: drawOrthoceras,
  dimetrodon_sail: drawDimetrodonSail,
  meganeura_wings: drawMeganeuraWings,
  stegosaurus_spikes: drawStegosaurusSpikes,
  ankylosaurus_club: drawAnkylosaurusClub,
}

function applyTexture(kind, index, x, y) {
  if (index <= 1) return index
  if (kind === 'cracks') {
    if (x % 11 === 0 && y % 5 < 2) return Math.max(2, index - 1)
  } else if (kind === 'bands') {
    if (y % 7 === 0) return Math.max(2, index - 1)
  } else if (kind === 'seams') {
    if (x % 9 === 0) return Math.max(2, index - 1)
  } else if (kind === 'blotches') {
    if ((x >> 2) % 2 === 0 && (y >> 2) % 2 === 0) return Math.min(4, index + (index === 3 ? 1 : 0))
  }
  return index
}

function paintGrid(rgba, grid, palette, texture, originX, originY) {
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      let idx = grid.data[y * grid.w + x]
      if (!idx) continue
      idx = applyTexture(texture, idx, x - originX, y - originY)
      const hex = palette[String(idx)] ?? palette[idx]
      if (!hex) continue
      const [r, g, b] = hexToRgb(hex)
      const o = (y * grid.w + x) * 4
      rgba[o] = r
      rgba[o + 1] = g
      rgba[o + 2] = b
      rgba[o + 3] = 255
    }
  }
}

function slotOffset(slot, pose, attackSlot, level) {
  if (pose !== 'attack' || attackSlot !== slot) return { x: 0, y: 0, grow: 0 }
  const extra = 3 + level
  if (slot === 'head') return { x: extra, y: 0, grow: 1 }
  if (slot === 'back') return { x: 0, y: -extra, grow: 1 }
  return { x: -extra, y: 0, grow: 1 }
}

export function renderCreature(catalog, recipe, options = {}) {
  const pose = options.pose ?? 'idle'
  const t = options.t ?? 0
  const attackSlot = options.attackSlot ?? 'head'
  const [w, h] = catalog.display?.native_canvas ?? [128, 96]
  const body = catalog.bodies[recipe.body]
  const material = catalog.materials[recipe.material]
  const bob = pose === 'idle' ? Math.round(Math.sin(t * 4)) : 0
  const cx = body.anchor[0]
  const cy = body.anchor[1] + bob

  const parts = {}
  const bodyGrid = makeGrid(w, h)
  drawPikaia(bodyGrid, cx, cy)
  shadeInterior(bodyGrid)
  addOutline(bodyGrid)
  parts.body = { indices: bodyGrid.data, role: 'body', origin: [cx, cy] }

  for (const slot of ['tail', 'back', 'head']) {
    const equipped = recipe.organs[slot]
    if (!equipped) continue
    const organ = catalog.organs[equipped.id]
    const level = organ.levels[String(equipped.level)]
    const grow = slotOffset(slot, pose, attackSlot, equipped.level)
    const ax = cx + body.slots[slot].anchor[0] + grow.x
    const ay = cy + body.slots[slot].anchor[1] + grow.y
    const grid = makeGrid(w, h)
    const length = level.length + grow.grow * 2
    const bulk = level.bulk + grow.grow
    SHAPES[organ.shape](grid, ax, ay, length, bulk)
    shadeInterior(grid)
    addOutline(grid)
    parts[slot] = { indices: grid.data, role: organ.role, origin: [ax, ay] }
  }

  const rgba = new Uint8ClampedArray(w * h * 4)
  const order = ['tail', 'body', 'back', 'head']
  for (const key of order) {
    const part = parts[key]
    if (!part) continue
    const palette = part.role === 'body' ? material.body : material.roles[part.role]
    paintGrid(rgba, { w, h, data: part.indices }, palette, material.texture, part.origin[0], part.origin[1])
  }

  return { width: w, height: h, rgba, parts, recipe }
}

export function silhouetteMask(frame) {
  const mask = new Uint8Array(frame.width * frame.height)
  for (let i = 0; i < mask.length; i++) mask[i] = frame.rgba[i * 4 + 3] ? 1 : 0
  return mask
}

export function creatureBounds(frame) {
  let minX = frame.width
  let minY = frame.height
  let maxX = 0
  let maxY = 0
  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      if (!frame.rgba[(y * frame.width + x) * 4 + 3]) continue
      minX = Math.min(minX, x)
      minY = Math.min(minY, y)
      maxX = Math.max(maxX, x)
      maxY = Math.max(maxY, y)
    }
  }
  return { minX, minY, maxX, maxY }
}

export function silhouetteIoU(a, b) {
  let inter = 0
  let union = 0
  for (let i = 0; i < a.length; i++) {
    const av = a[i]
    const bv = b[i]
    if (av || bv) union++
    if (av && bv) inter++
  }
  return union ? inter / union : 1
}

export function organOverlapRatio(frame) {
  const slots = ['head', 'back', 'tail'].filter((slot) => frame.parts[slot])
  if (slots.length < 2) return 0
  let worst = 0
  for (let i = 0; i < slots.length; i++) {
    for (let j = i + 1; j < slots.length; j++) {
      const a = frame.parts[slots[i]].indices
      const b = frame.parts[slots[j]].indices
      let overlap = 0
      let area = 0
      for (let k = 0; k < a.length; k++) {
        const af = a[k] > 1
        const bf = b[k] > 1
        if (af) area++
        if (af && bf) overlap++
      }
      if (area) worst = Math.max(worst, overlap / area)
    }
  }
  return worst
}

export function compareBuilds(catalog, recipes) {
  const frames = recipes.map((recipe) => renderCreature(catalog, recipe))
  const warnings = []
  const threshold = catalog.checks?.silhouette_iou_warn ?? 0.82
  const overlapWarn = catalog.checks?.organ_overlap_warn ?? 0.18
  for (let i = 0; i < frames.length; i++) {
    const overlap = organOverlapRatio(frames[i])
    if (overlap > overlapWarn) {
      warnings.push({ type: 'overlap', a: recipes[i].id, value: overlap })
    }
    for (let j = i + 1; j < frames.length; j++) {
      const iou = silhouetteIoU(silhouetteMask(frames[i]), silhouetteMask(frames[j]))
      if (iou > threshold) warnings.push({ type: 'similar', a: recipes[i].id, b: recipes[j].id, value: iou })
    }
  }
  return { frames, warnings }
}

export function scaleNearest(frame, scale) {
  const s = Math.max(1, scale | 0)
  const w = frame.width * s
  const h = frame.height * s
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const si = (Math.floor(y / s) * frame.width + Math.floor(x / s)) * 4
      const di = (y * w + x) * 4
      rgba[di] = frame.rgba[si]
      rgba[di + 1] = frame.rgba[si + 1]
      rgba[di + 2] = frame.rgba[si + 2]
      rgba[di + 3] = frame.rgba[si + 3]
    }
  }
  return { width: w, height: h, rgba }
}

export function silhouetteFrame(frame) {
  const rgba = new Uint8ClampedArray(frame.rgba.length)
  for (let i = 0; i < frame.width * frame.height; i++) {
    if (!frame.rgba[i * 4 + 3]) continue
    rgba[i * 4] = 0
    rgba[i * 4 + 1] = 0
    rgba[i * 4 + 2] = 0
    rgba[i * 4 + 3] = 255
  }
  return { width: frame.width, height: frame.height, rgba }
}
