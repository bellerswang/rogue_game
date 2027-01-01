import { drawLithicOrgan, stampRoot } from './lithic-organs.js'

const OUTLINE = 1
const EYE = 5
const MAT_LIGHT = 6
const MAT_DARK = 16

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

function fillEllipse(grid, cx, cy, rx, ry, v) {
  const rx2 = Math.max(1, rx) ** 2
  const ry2 = Math.max(1, ry) ** 2
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if ((dx * dx) / rx2 + (dy * dy) / ry2 <= 1) setPx(grid, x, y, v)
    }
  }
}

function fillRect(grid, x, y, w, h, v) {
  const x0 = Math.round(x)
  const y0 = Math.round(y)
  for (let yy = y0; yy < y0 + Math.max(2, Math.round(h)); yy++) {
    for (let xx = x0; xx < x0 + Math.max(2, Math.round(w)); xx++) setPx(grid, xx, yy, v)
  }
}

function fillPoly(grid, pts, v) {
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
      xs.push(pts[i][0] + ((ys - yi) * (pts[j][0] - pts[i][0])) / (yj - yi || 1))
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) setPx(grid, x, y, v)
    }
  }
}

function roleBase(role) {
  if (role === 'attack') return 8
  if (role === 'defence' || role === 'defense') return 11
  if (role === 'mobility') return 14
  return 3
}

function shadeHard3(grid, role) {
  const mid = roleBase(role)
  const dark = mid - 1
  const light = mid + 1
  const filled = []
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (grid.data[y * grid.w + x] > 1) filled.push([x, y])
    }
  }
  if (!filled.length) return
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const [x, y] of filled) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const w = Math.max(1, maxX - minX)
  const h = Math.max(1, maxY - minY)
  for (const [x, y] of filled) {
    const u = (x - minX) / w
    const v = (y - minY) / h
    const score = (1 - u) * 0.55 + (1 - v) * 0.45
    if (score > 0.72) setPx(grid, x, y, light)
    else if (score < 0.32) setPx(grid, x, y, dark)
    else setPx(grid, x, y, mid)
  }
}

function applyTexture(grid, tile, rootX, rootY) {
  if (!tile?.pattern) return
  const rows = tile.pattern
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const cur = getPx(grid, x, y)
      if (cur <= 1 || cur === EYE || cur === MAT_DARK) continue
      const tx = ((x - rootX) % 16 + 16) % 16
      const ty = ((y - rootY) % 16 + 16) % 16
      const ch = rows[ty][tx]
      if (ch === 'A') setPx(grid, x, y, MAT_LIGHT)
      else if (ch === 'D') setPx(grid, x, y, MAT_DARK)
    }
  }
  const next = grid.data.slice()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const cur = grid.data[y * grid.w + x]
      if (cur !== MAT_LIGHT && cur !== MAT_DARK) continue
      const block = getPx(grid, x + 1, y) === cur && getPx(grid, x, y + 1) === cur && getPx(grid, x + 1, y + 1) === cur
      const block2 = getPx(grid, x - 1, y) === cur && getPx(grid, x, y + 1) === cur && getPx(grid, x - 1, y + 1) === cur
      const block3 = getPx(grid, x + 1, y) === cur && getPx(grid, x, y - 1) === cur && getPx(grid, x + 1, y - 1) === cur
      const block4 = getPx(grid, x - 1, y) === cur && getPx(grid, x, y - 1) === cur && getPx(grid, x - 1, y - 1) === cur
      if (!(block || block2 || block3 || block4)) next[y * grid.w + x] = roleGuess(grid, x, y, cur)
    }
  }
  grid.data = next
}

function roleGuess(grid, x, y, fallback) {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2]]) {
    const v = getPx(grid, x + dx, y + dy)
    if (v > 1 && v !== MAT_LIGHT && v !== MAT_DARK && v !== EYE) return v
  }
  return fallback === MAT_LIGHT ? 3 : 2
}

function addOutline(grid) {
  const next = grid.data.slice()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (grid.data[y * grid.w + x]) continue
      if (getPx(grid, x - 1, y) > 1 || getPx(grid, x + 1, y) > 1 || getPx(grid, x, y - 1) > 1 || getPx(grid, x, y + 1) > 1) {
        next[y * grid.w + x] = OUTLINE
      }
    }
  }
  grid.data = next
}

function solidify(grid) {
  const fill = 3
  const next = grid.data.slice()
  for (let y = 1; y < grid.h - 1; y++) {
    for (let x = 1; x < grid.w - 1; x++) {
      if (grid.data[y * grid.w + x] > 1) continue
      const l = getPx(grid, x - 1, y) > 1
      const r = getPx(grid, x + 1, y) > 1
      const u = getPx(grid, x, y - 1) > 1
      const d = getPx(grid, x, y + 1) > 1
      if ((l && r) || (u && d)) {
        next[y * grid.w + x] = getPx(grid, x - 1, y) > 1 ? getPx(grid, x - 1, y) : fill
      }
    }
  }
  grid.data = next
  const cleaned = grid.data.slice()
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      if (grid.data[y * grid.w + x] <= 1) continue
      let n = 0
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (getPx(grid, x + dx, y + dy) > 1) n++
      }
      const block = getPx(grid, x + 1, y) > 1 && getPx(grid, x, y + 1) > 1 && getPx(grid, x + 1, y + 1) > 1
      if (n <= 1 && !block) cleaned[y * grid.w + x] = 0
    }
  }
  grid.data = cleaned
}

function drawLegs(grid, core, torsoL, cy, th) {
  if (!core.legs) return
  const thick = Math.max(4, core.leg_thickness_px)
  const exposed = core.leg_exposed_height_px
  const count = core.legs
  for (let i = 0; i < count; i++) {
    const near = i % 2 === 0
    const x = torsoL + 3 + Math.floor(i / 2) * (count === 6 ? 8 : 7) + (near ? 0 : -2)
    fillRect(grid, x, cy + th / 2 - 1, thick, exposed + 1, near ? 3 : 2)
  }
}

function drawBody(grid, style, skeletonId, root) {
  const core = style.shapes.cores[skeletonId]
  const cx = root[0]
  const cy = root[1]
  const kind = core.draw ?? 'lithic_body'
  if (kind === 'arthropod_body') {
    const left = cx - 28
    const right = cx + 26
    fillEllipse(grid, cx - 2, cy, 26, 8, 3)
    fillPoly(grid, [[right - 10, cy - 6], [right, cy - 3], [right, cy + 3], [right - 10, cy + 6]], 3)
    fillPoly(grid, [[left, cy - 2], [left + 10, cy - 6], [left + 10, cy + 6], [left + 2, cy + 2]], 3)
    for (let i = 0; i < 5; i++) {
      const x = left + 10 + i * 8
      fillRect(grid, x, cy - 12, 6, 5, 3)
      fillRect(grid, x + 1, cy + 7, 6, 5, 2)
    }
    return { snout: right, cy, headTop: cy - 6, torsoL: left + 10, torsoR: right - 10 }
  }
  if (kind === 'cephalopod_body') {
    const open = cx + 20
    const tip = cx - 36
    fillPoly(grid, [
      [open, cy - 8],
      [open, cy + 8],
      [tip + 4, cy + 3],
      [tip, cy],
      [tip + 4, cy - 3],
    ], 3)
    fillRect(grid, open - 2, cy - 7, 8, 14, 3)
    for (let i = 0; i < 4; i++) fillRect(grid, open + 4, cy - 7 + i * 4, 8, 3, 3)
    return { snout: open + 10, cy, headTop: cy - 7, torsoL: tip + 8, torsoR: open }
  }
  if (kind === 'drifter_body') {
    fillEllipse(grid, cx, cy - 3, 18, 13, 3)
    fillRect(grid, cx - 16, cy + 6, 32, 5, 3)
    fillRect(grid, cx - 12, cy + 9, 4, 4, 2)
    fillRect(grid, cx - 2, cy + 9, 4, 4, 2)
    fillRect(grid, cx + 8, cy + 9, 4, 4, 2)
    return { snout: cx + 12, cy, headTop: cy - 12, torsoL: cx - 16, torsoR: cx + 16 }
  }

  const head = core.head_px
  const torso = core.torso_px
  const tail = core.tail_px
  const th = core.torso_height_px
  const left = cx - (tail + torso / 2)
  const torsoL = left + tail
  const torsoR = torsoL + torso
  const snout = torsoR + head
  fillPoly(grid, [
    [torsoR - 2, cy - 5],
    [snout - 2, cy - 4],
    [snout, cy],
    [snout - 2, cy + 4],
    [torsoR - 2, cy + 5],
  ], 3)
  fillEllipse(grid, (torsoL + torsoR) / 2, cy, torso / 2 + 1, th / 2, 3)
  fillPoly(grid, [
    [left, cy - 2],
    [torsoL + 2, cy - th / 2 + 1],
    [torsoL + 2, cy + th / 2 - 1],
    [left + 2, cy + 2],
  ], 3)
  if (core.side_fins) {
    fillRect(grid, torsoL + 2, cy + th / 2 - 1, core.side_fins.width_px, core.side_fins.height_px, 3)
    fillRect(grid, torsoL + 4, cy + th / 2, core.side_fins.width_px, core.side_fins.height_px, 2)
  }
  drawLegs(grid, core, torsoL, cy, th)
  return { snout, cy, headTop: cy - 5, torsoL, torsoR }
}

function stampEyeMouth(grid, body, core) {
  const eyeW = core.eye?.size_px?.[0] ?? 6
  const eyeH = core.eye?.size_px?.[1] ?? 2
  const eyeX = Math.round(body.snout - (core.eye?.center_behind_snout_px ?? 5) - eyeW / 2)
  const eyeY = Math.round(body.headTop + (core.eye?.center_below_head_top_px ?? 5) - 1)
  fillRect(grid, eyeX, eyeY, 4, eyeH, EYE)
  fillRect(grid, eyeX + 4, eyeY, 2, eyeH, OUTLINE)
  const mouthW = core.mouth?.width_px ?? 4
  const mouthH = core.mouth?.height_px ?? 2
  fillRect(grid, body.snout - 7, body.cy + 2, mouthW, mouthH, MAT_DARK)
  void eyeW
}

export function stampIndexedSprite(grid, sprite, ox, oy) {
  sprite.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const v = row[x]
      if (v) setPx(grid, ox + x - (sprite.anchor?.[0] ?? 0), oy + y - (sprite.anchor?.[1] ?? 0), v)
    }
  })
}

function compositeOrder(parts) {
  const preferred = ['body', 'back', 'top', 'tail', 'bottom', 'head']
  const keys = preferred.filter((key) => parts[key])
  for (const key of Object.keys(parts)) if (!keys.includes(key)) keys.push(key)
  return keys
}

export function renderLithic(catalog, recipe, style, options, helpers) {
  const { makeGrid, poseOffset, worldSocket } = helpers
  const pose = options.pose ?? 'idle'
  const t = options.t ?? 0
  const [w, h] = catalog.display.native_canvas
  const skeleton = catalog.skeletons[recipe.skeleton]
  const material = style.materials[recipe.material]
  const firstSlot = Object.keys(skeleton.slots)[0]
  const attackSlot = options.attackSlot ?? firstSlot
  const first = Object.values(recipe.organs).find(Boolean)
  const organDef = first ? catalog.organs[first.id] : null
  const poseInfo = poseOffset(skeleton, pose, t, attackSlot, organDef)
  poseInfo.attackSlot = attackSlot
  const sockets = { root: [skeleton.anchor[0] + poseInfo.x, skeleton.anchor[1] + poseInfo.y] }
  const parts = {}

  const bodyGrid = makeGrid(w, h)
  const bodyMeta = drawBody(bodyGrid, style, recipe.skeleton, sockets.root)
  solidify(bodyGrid)
  shadeHard3(bodyGrid, 'body')
  applyTexture(bodyGrid, material.texture.body, sockets.root[0], sockets.root[1])
  stampEyeMouth(bodyGrid, bodyMeta, style.shapes.cores[recipe.skeleton])
  addOutline(bodyGrid)
  parts.body = { indices: bodyGrid.data, role: 'body', root: sockets.root }

  const boxes = { hitbox: null, hurtbox: null }
  for (const [slotId, slot] of Object.entries(skeleton.slots)) {
    const socket = worldSocket(skeleton, slot, poseInfo, slotId)
    sockets[slotId] = socket
    const equipped = recipe.organs[slotId]
    if (!equipped) continue
    const organStyle = style.shapes.organs[equipped.id]
    const level = { ...organStyle.levels[String(equipped.level)] }
    const extend = poseInfo.phase === 'strike' && attackSlot === slotId ? 1.25 : 1
    if (extend !== 1) {
      level.length_px = Math.round(level.length_px * extend)
      if (level.rear_length_px) level.rear_length_px = Math.round(level.rear_length_px * extend)
    }
    const grid = makeGrid(w, h)
    const root = [
      socket[0] - (slot.grow === 'forward' ? 2 : 0) + (slot.grow === 'backward' ? 2 : 0),
      socket[1] + (slot.grow === 'up' ? 2 : 0) - (slot.grow === 'down' ? 2 : 0),
    ]
    stampRoot(grid, root[0], root[1], slot.grow, roleBase(catalog.organs[equipped.id].role))
    let marks = null
    if (organStyle.draw === 'sprite' && style.sprites?.[organStyle.src]) {
      stampIndexedSprite(grid, style.sprites[organStyle.src], root[0], root[1])
    } else {
      marks = drawLithicOrgan(grid, organStyle.draw, root[0], root[1], level, slot.grow)
    }
    solidify(grid)
    const role = catalog.organs[equipped.id].role
    shadeHard3(grid, role)
    if (typeof marks === 'function') marks()
    applyTexture(grid, material.texture.organ, root[0], root[1])
    addOutline(grid)
    parts[slotId] = { indices: grid.data, role, root }
    const spec = catalog.organs[equipped.id].levels[String(equipped.level)]
    boxes.hitbox = { x: socket[0] + spec.hitbox[0], y: socket[1] + spec.hitbox[1], w: spec.hitbox[2], h: spec.hitbox[3] }
    boxes.hurtbox = {
      x: sockets.root[0] - skeleton.core.rx,
      y: sockets.root[1] - skeleton.core.ry,
      w: skeleton.core.rx * 2,
      h: skeleton.core.ry * 2,
    }
  }

  const rgba = new Uint8ClampedArray(w * h * 4)
  const palette = material.palette
  for (const key of compositeOrder(parts)) {
    const part = parts[key]
    for (let i = 0; i < part.indices.length; i++) {
      const idx = part.indices[i]
      if (!idx) continue
      const hex = palette[String(idx)]
      if (!hex) continue
      const n = hex.replace('#', '')
      const o = i * 4
      rgba[o] = parseInt(n.slice(0, 2), 16)
      rgba[o + 1] = parseInt(n.slice(2, 4), 16)
      rgba[o + 2] = parseInt(n.slice(4, 6), 16)
      rgba[o + 3] = 255
    }
  }

  return { width: w, height: h, rgba, parts, sockets, boxes, phase: poseInfo.phase, recipe, palette }
}

export function compositeIndexGrid(frame) {
  const grid = new Uint8Array(frame.width * frame.height)
  for (const key of compositeOrder(frame.parts)) {
    const part = frame.parts[key]
    for (let i = 0; i < part.indices.length; i++) if (part.indices[i]) grid[i] = part.indices[i]
  }
  return grid
}

export function eyeBlockSize(frame) {
  const body = frame.parts.body?.indices
  if (!body) return { w: 0, h: 0, eye: 0 }
  let eye = 0
  for (const v of body) if (v === EYE) eye++
  return { eye }
}
