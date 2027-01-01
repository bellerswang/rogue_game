import { renderLithic } from './lithic.js'

const INDEX = { transparent: 0, outline: 1, shadow: 2, mid: 3, highlight: 4 }

function hexToRgb(hex) {
  const n = hex.replace('#', '')
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)]
}

export function makeGrid(w, h) {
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
  const rx2 = Math.max(0.6, rx) ** 2
  const ry2 = Math.max(0.6, ry) ** 2
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) setPx(grid, x, y, v)
    }
  }
}

function fillRect(grid, x, y, w, h, v = INDEX.mid) {
  const x0 = Math.round(x)
  const y0 = Math.round(y)
  for (let yy = y0; yy < y0 + Math.max(1, Math.round(h)); yy++) {
    for (let xx = x0; xx < x0 + Math.max(1, Math.round(w)); xx++) setPx(grid, xx, yy, v)
  }
}

function fillPoly(grid, pts, v = INDEX.mid) {
  let minY = Infinity
  let maxY = -Infinity
  for (const p of pts) {
    minY = Math.min(minY, p[1])
    maxY = Math.max(maxY, p[1])
  }
  for (let y = Math.floor(minY); y <= Math.ceil(maxY); y++) {
    const ys = y + 0.5
    const xs = []
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const yi = pts[i][1]
      const yj = pts[j][1]
      if ((yi > ys) === (yj > ys)) continue
      xs.push(pts[i][0] + ((ys - yi) * (pts[j][0] - pts[i][0])) / (yj - yi))
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) setPx(grid, x, y, v)
    }
  }
}

function thickLine(grid, x0, y0, x1, y1, radius, v = INDEX.mid) {
  const dx = x1 - x0
  const dy = y1 - y0
  const len2 = dx * dx + dy * dy
  const r = Math.max(1, radius)
  for (let y = Math.floor(Math.min(y0, y1) - r - 1); y <= Math.ceil(Math.max(y0, y1) + r + 1); y++) {
    for (let x = Math.floor(Math.min(x0, x1) - r - 1); x <= Math.ceil(Math.max(x0, x1) + r + 1); x++) {
      const px = x + 0.5
      const py = y + 0.5
      let u = 0
      if (len2 > 0) u = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / len2))
      const qx = x0 + dx * u
      const qy = y0 + dy * u
      if ((px - qx) ** 2 + (py - qy) ** 2 <= r * r) setPx(grid, x, y, v)
    }
  }
}

function shadeInterior(grid, mode) {
  if (mode === 'flat') return
  const next = grid.data.slice()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const i = y * grid.w + x
      if (!grid.data[i]) continue
      if (!getPx(grid, x, y - 1) || !getPx(grid, x - 1, y)) next[i] = INDEX.highlight
      else if (!getPx(grid, x, y + 1)) next[i] = INDEX.shadow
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
      if (getPx(grid, x - 1, y) > 1 || getPx(grid, x + 1, y) > 1 || getPx(grid, x, y - 1) > 1 || getPx(grid, x, y + 1) > 1) {
        next[y * grid.w + x] = INDEX.outline
      }
    }
  }
  grid.data = next
}

const DRAW = {
  ellipse(grid, x, y, length, bulk) {
    fillEllipse(grid, x, y, length, bulk)
  },
  capsule(grid, x, y, length, bulk) {
    thickLine(grid, x - length, y, x + length, y, bulk)
  },
  claw(grid, ax, ay, length, bulk) {
    const thick = Math.max(2, bulk * 0.7)
    thickLine(grid, ax, ay - 1, ax + length * 0.45, ay - bulk - 1, thick)
    thickLine(grid, ax + length * 0.45, ay - bulk - 1, ax + length, ay - 2, thick * 0.85)
    thickLine(grid, ax, ay + 1, ax + length * 0.45, ay + bulk + 1, thick)
    thickLine(grid, ax + length * 0.45, ay + bulk + 1, ax + length, ay + 2, thick * 0.85)
    fillEllipse(grid, ax + 1, ay, thick + 0.4, thick)
  },
  jaw(grid, ax, ay, length, bulk) {
    fillPoly(grid, [
      [ax - 2, ay], [ax, ay - bulk], [ax + length * 0.55, ay - bulk - 1],
      [ax + length + 1, ay - bulk * 0.35], [ax + length + 2, ay - 1], [ax, ay],
    ])
    fillPoly(grid, [
      [ax - 1, ay + 2], [ax + length * 0.3, ay + 3], [ax + length + 1, ay + bulk * 0.55],
      [ax + length - 1, ay + bulk], [ax - 2, ay + 3],
    ])
  },
  sabre(grid, ax, ay, length, bulk) {
    fillEllipse(grid, ax + 2, ay, 3.2, 2.4)
    const thick = Math.max(2, Math.round(bulk * 0.55))
    thickLine(grid, ax + 3, ay + 1, ax + 4, ay + length, thick * 0.55)
    thickLine(grid, ax + 6, ay + 1, ax + 8, ay + length - 1, thick * 0.55)
  },
  cone(grid, ax, ay, length, bulk) {
    fillPoly(grid, [
      [ax - bulk * 0.7, ay + 1], [ax + bulk * 0.7, ay + 1],
      [ax + bulk * 0.22, ay - length], [ax - bulk * 0.22, ay - length],
    ])
  },
  sail(grid, ax, ay, length, bulk) {
    const half = Math.max(6, bulk * 0.7)
    fillPoly(grid, [
      [ax - half, ay + 1], [ax + half, ay + 1],
      [ax + half * 0.15, ay - length], [ax - half * 0.35, ay - length * 0.92],
    ])
  },
  wings(grid, ax, ay, length, bulk) {
    fillPoly(grid, [
      [ax + 1, ay], [ax + length, ay - 1], [ax + length * 0.28, ay - length], [ax - 1, ay - length * 0.28],
    ])
    fillPoly(grid, [
      [ax - 1, ay], [ax - length * 0.95, ay - 1], [ax - length * 0.22, ay - length * 0.92], [ax + 1, ay - length * 0.24],
    ])
  },
  spikes(grid, ax, ay, length, bulk) {
    thickLine(grid, ax + 1, ay, ax - 4, ay, 2.1)
    for (const [dx, dy] of [[-length, -bulk * 0.55], [-length * 0.92, bulk * 0.5], [-length * 0.55, -bulk * 0.85], [-length * 0.5, bulk * 0.75]]) {
      fillPoly(grid, [[ax - 3, ay - 2], [ax - 3, ay + 2], [ax + dx, ay + dy]])
    }
  },
  club(grid, ax, ay, length, bulk) {
    thickLine(grid, ax + 1, ay, ax - length + bulk * 0.55, ay, Math.max(2.2, bulk * 0.32))
    fillEllipse(grid, ax - length, ay, bulk * 0.78, bulk * 0.7)
  },
  stub(grid, x, y) {
    fillRect(grid, x - 1, y, 2, 5)
  },
  box(grid, ax, ay, length, bulk, grow) {
    if (grow === 'up') fillRect(grid, ax - bulk / 2, ay - length, bulk, length)
    else if (grow === 'backward') fillRect(grid, ax - length, ay - bulk / 2, length, bulk)
    else fillRect(grid, ax, ay - bulk / 2, length, bulk)
  },
}

export function poseOffset(skeleton, pose, t, attackSlot, organ) {
  const idleAmp = organ?.anim?.idle?.amp ?? 1
  if (pose === 'idle') {
    const bob = Math.round(Math.sin(t * 4) * idleAmp)
    if (skeleton.locomotion === 'swim' || skeleton.locomotion === 'paddle' || skeleton.locomotion === 'jet') {
      return { x: 0, y: bob, extend: 0, phase: 'idle' }
    }
    if (skeleton.locomotion === 'flap' || skeleton.locomotion === 'pulse') {
      return { x: 0, y: Math.round(Math.sin(t * 5) * (idleAmp + 1)), extend: 0, phase: 'idle' }
    }
    return { x: 0, y: Math.round(Math.sin(t * 6) * 0.5), extend: 0, phase: 'idle' }
  }
  if (pose === 'hit') return { x: -2, y: 0, extend: 0, phase: 'hit' }
  const attack = organ?.anim?.attack ?? { windup: 2, strike: 2, recover: 2, extend: 6 }
  const total = attack.windup + attack.strike + attack.recover
  const frame = Math.floor((t % 1) * total)
  let phase = 'recover'
  let extend = 0
  if (frame < attack.windup) {
    phase = 'windup'
    extend = -2
  } else if (frame < attack.windup + attack.strike) {
    phase = 'strike'
    extend = attack.extend
  }
  return { x: 0, y: 0, extend, phase, attackSlot }
}

function slotExtend(slot, poseInfo, slotId) {
  if (poseInfo.phase !== 'strike' && poseInfo.phase !== 'windup') return { x: 0, y: 0 }
  if (poseInfo.attackSlot && poseInfo.attackSlot !== slotId) return { x: 0, y: 0 }
  const d = poseInfo.extend
  if (slot.grow === 'forward') return { x: d, y: 0 }
  if (slot.grow === 'up') return { x: 0, y: -d }
  if (slot.grow === 'down') return { x: 0, y: d }
  return { x: -d, y: 0 }
}

function paintGrid(rgba, grid, ramp, texture) {
  const lut = {
    1: ramp.outline,
    2: ramp.shade,
    3: ramp.fill,
    4: ramp.highlight,
  }
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      let idx = grid.data[y * grid.w + x]
      if (!idx) continue
      if (texture === 'seams' && idx > 1 && x % 9 === 0) idx = 2
      const hex = lut[idx]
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

export function worldSocket(skeleton, slot, poseInfo, slotId) {
  const ext = slotExtend(slot, poseInfo, slotId)
  return [
    skeleton.anchor[0] + slot.socket[0] + poseInfo.x + ext.x,
    skeleton.anchor[1] + slot.socket[1] + poseInfo.y + ext.y,
  ]
}

export function renderCreature(catalog, recipe, style, options = {}) {
  if (style?.pipeline === 'indexed16') {
    const frame = renderLithic(catalog, recipe, style, options, { makeGrid, poseOffset, worldSocket })
    if (options.overlay) drawOverlay(frame.rgba, frame.width, frame.height, catalog.skeletons[recipe.skeleton], frame.sockets)
    return frame
  }
  const pose = options.pose ?? 'idle'
  const t = options.t ?? 0
  const attackSlot = options.attackSlot ?? Object.keys(catalog.skeletons[recipe.skeleton].slots)[0]
  const overlay = !!options.overlay
  const [w, h] = catalog.display?.native_canvas ?? [160, 112]
  const skeleton = catalog.skeletons[recipe.skeleton]
  const material = style.materials[recipe.material]
  const firstOrgan = Object.values(recipe.organs).find(Boolean)
  const organDef = firstOrgan ? catalog.organs[firstOrgan.id] : null
  const poseInfo = poseOffset(skeleton, pose, t, attackSlot, organDef)
  poseInfo.attackSlot = attackSlot

  const parts = {}
  const sockets = { root: [skeleton.anchor[0] + poseInfo.x, skeleton.anchor[1] + poseInfo.y] }
  const bodyGrid = makeGrid(w, h)
  const coreDraw = style.shapes?.cores?.[recipe.skeleton]?.draw ?? 'ellipse'
  DRAW[coreDraw](bodyGrid, sockets.root[0], sockets.root[1], skeleton.core.rx, skeleton.core.ry)
  for (const joint of skeleton.joints) {
    if (!joint.id.startsWith('leg_') && !joint.id.startsWith('leg')) continue
    const step = Math.round(Math.sin(t * 8 + joint.offset[0]) * (skeleton.locomotion === 'walk' ? 1 : 0))
    DRAW.stub(bodyGrid, sockets.root[0] + joint.offset[0], sockets.root[1] + joint.offset[1] + step)
    sockets[joint.id] = [sockets.root[0] + joint.offset[0], sockets.root[1] + joint.offset[1] + step]
  }
  shadeInterior(bodyGrid, style.shading)
  addOutline(bodyGrid)
  parts.body = { indices: bodyGrid.data, role: 'body' }

  const boxes = { hitbox: null, hurtbox: null }
  for (const [slotId, slot] of Object.entries(skeleton.slots)) {
    const socket = worldSocket(skeleton, slot, poseInfo, slotId)
    sockets[slotId] = socket
    const equipped = recipe.organs[slotId]
    if (!equipped) continue
    const organ = catalog.organs[equipped.id]
    const spec = organ.levels[String(equipped.level)]
    const scale = skeleton.level_size[String(equipped.level)]
    const length = spec.length * scale.length
    const bulk = spec.bulk * scale.bulk
    const grid = makeGrid(w, h)
    const draw = style.shapes?.organs?.[equipped.id]?.draw ?? 'box'
    if (DRAW[draw]) DRAW[draw](grid, socket[0], socket[1], length, bulk, slot.grow)
    else DRAW.box(grid, socket[0], socket[1], length, bulk, slot.grow)
    shadeInterior(grid, style.shading)
    addOutline(grid)
    parts[slotId] = { indices: grid.data, role: organ.role }
    const hx = spec.hitbox
    boxes.hitbox = {
      x: socket[0] + hx[0],
      y: socket[1] + hx[1],
      w: hx[2],
      h: hx[3],
    }
    boxes.hurtbox = {
      x: sockets.root[0] - skeleton.core.rx,
      y: sockets.root[1] - skeleton.core.ry,
      w: skeleton.core.rx * 2,
      h: skeleton.core.ry * 2,
    }
  }

  const rgba = new Uint8ClampedArray(w * h * 4)
  const order = ['tail', 'bottom', 'body', 'back', 'top', 'head'].filter((key) => parts[key])
  for (const key of Object.keys(parts)) if (!order.includes(key)) order.push(key)
  for (const key of order) {
    const part = parts[key]
    const ramp = part.role === 'body' ? material.body : material.roles[part.role]
    paintGrid(rgba, { w, h, data: part.indices }, ramp, material.texture)
  }

  if (overlay) drawOverlay(rgba, w, h, skeleton, sockets)

  return {
    width: w,
    height: h,
    rgba,
    parts,
    sockets,
    boxes,
    phase: poseInfo.phase,
    recipe,
  }
}

function drawOverlay(rgba, w, h, skeleton, sockets) {
  const mark = (x, y, color) => {
    x = Math.round(x)
    y = Math.round(y)
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const px = x + dx
      const py = y + dy
      if (px < 0 || py < 0 || px >= w || py >= h) continue
      const o = (py * w + px) * 4
      rgba[o] = color[0]
      rgba[o + 1] = color[1]
      rgba[o + 2] = color[2]
      rgba[o + 3] = 255
    }
  }
  const rect = (x, y, rw, rh, color) => {
    for (let i = 0; i < rw; i++) {
      mark(x + i, y, color)
      mark(x + i, y + rh, color)
    }
    for (let j = 0; j < rh; j++) {
      mark(x, y + j, color)
      mark(x + rw, y + j, color)
    }
  }
  mark(sockets.root[0], sockets.root[1], [255, 220, 80])
  for (const [slotId, slot] of Object.entries(skeleton.slots)) {
    const [sx, sy] = sockets[slotId]
    mark(sx, sy, [80, 220, 255])
    rect(sx + slot.envelope[0], sy + slot.envelope[1], slot.envelope[2], slot.envelope[3], [255, 90, 90])
  }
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
    if (a[i] || b[i]) union++
    if (a[i] && b[i]) inter++
  }
  return union ? inter / union : 1
}

export function organOverlapRatio(frame) {
  const slots = Object.keys(frame.parts).filter((key) => key !== 'body')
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
        if (af) area++
        if (af && b[k] > 1) overlap++
      }
      if (area) worst = Math.max(worst, overlap / area)
    }
  }
  return worst
}

export function envelopeOverflow(catalog, recipe, frame) {
  const skeleton = catalog.skeletons[recipe.skeleton]
  let overflow = 0
  for (const [slotId, slot] of Object.entries(skeleton.slots)) {
    const part = frame.parts[slotId]
    if (!part) continue
    const [sx, sy] = frame.sockets[slotId]
    const [ex, ey, ew, eh] = slot.envelope
    for (let y = 0; y < frame.height; y++) {
      for (let x = 0; x < frame.width; x++) {
        if (part.indices[y * frame.width + x] <= 1) continue
        if (x < sx + ex || y < sy + ey || x > sx + ex + ew || y > sy + ey + eh) overflow++
      }
    }
  }
  return overflow
}

export function inspectCreature(catalog, recipe, style) {
  const frame = renderCreature(catalog, recipe, style)
  const warnings = []
  const overlap = organOverlapRatio(frame)
  if (overlap > (catalog.checks?.organ_overlap_warn ?? 0.18)) {
    warnings.push({ type: 'overlap', id: recipe.id, value: overlap })
  }
  const overflow = envelopeOverflow(catalog, recipe, frame)
  if (overflow > (catalog.checks?.envelope_overflow_warn ?? 0)) {
    warnings.push({ type: 'envelope', id: recipe.id, value: overflow })
  }
  return { frame, warnings }
}

export function compareBuilds(catalog, recipes, style) {
  const frames = recipes.map((recipe) => renderCreature(catalog, recipe, style))
  const warnings = []
  const threshold = catalog.checks?.silhouette_iou_warn ?? 0.82
  for (let i = 0; i < frames.length; i++) {
    warnings.push(...inspectCreature(catalog, recipes[i], style).warnings)
    for (let j = i + 1; j < frames.length; j++) {
      const iou = silhouetteIoU(silhouetteMask(frames[i]), silhouetteMask(frames[j]))
      if (iou > threshold) warnings.push({ type: 'similar', a: recipes[i].id, b: recipes[j].id, value: iou })
    }
  }
  return { frames, warnings }
}

export function animationFrames(catalog, recipe, style) {
  const frames = []
  for (let i = 0; i < 4; i++) {
    frames.push({ name: `idle_${i}`, ...renderCreature(catalog, recipe, style, { pose: 'idle', t: i / 4 }) })
  }
  const attack = catalog.organs[Object.values(recipe.organs).find(Boolean)?.id]?.anim?.attack
    ?? { windup: 2, strike: 2, recover: 2 }
  const total = attack.windup + attack.strike + attack.recover
  for (let i = 0; i < total; i++) {
    frames.push({
      name: `attack_${i}`,
      ...renderCreature(catalog, recipe, style, { pose: 'attack', t: (i + 0.1) / total, attackSlot: Object.keys(catalog.skeletons[recipe.skeleton].slots)[0] }),
    })
  }
  for (let i = 0; i < 2; i++) {
    frames.push({ name: `hit_${i}`, ...renderCreature(catalog, recipe, style, { pose: 'hit', t: i }) })
  }
  return frames
}

export function exportAtlas(catalog, recipe, style) {
  const frames = animationFrames(catalog, recipe, style)
  const cellW = frames[0].width
  const cellH = frames[0].height
  const cols = frames.length
  const width = cols * cellW
  const height = cellH
  const rgba = new Uint8ClampedArray(width * height * 4)
  const meta = []
  frames.forEach((frame, i) => {
    for (let y = 0; y < cellH; y++) {
      for (let x = 0; x < cellW; x++) {
        const si = (y * cellW + x) * 4
        const di = (y * width + i * cellW + x) * 4
        rgba[di] = frame.rgba[si]
        rgba[di + 1] = frame.rgba[si + 1]
        rgba[di + 2] = frame.rgba[si + 2]
        rgba[di + 3] = frame.rgba[si + 3]
      }
    }
    meta.push({
      name: frame.name,
      rect: [i * cellW, 0, cellW, cellH],
      sockets: frame.sockets,
      hitbox: frame.boxes.hitbox,
      hurtbox: frame.boxes.hurtbox,
      phase: frame.phase,
    })
  })
  return {
    width,
    height,
    rgba,
    json: {
      schema_version: 2,
      id: recipe.id,
      skeleton: recipe.skeleton,
      style: recipe.style,
      material: recipe.material,
      frames: meta,
    },
  }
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
    rgba[i * 4 + 3] = 255
  }
  return { width: frame.width, height: frame.height, rgba }
}
