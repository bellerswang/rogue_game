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
  const rx2 = Math.max(0.8, rx) ** 2
  const ry2 = Math.max(0.8, ry) ** 2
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
  for (let yy = y0; yy < y0 + Math.max(1, Math.round(h)); yy++) {
    for (let xx = x0; xx < x0 + Math.max(1, Math.round(w)); xx++) setPx(grid, xx, yy, v)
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
      xs.push(pts[i][0] + ((ys - yi) * (pts[j][0] - pts[i][0])) / (yj - yi))
    }
    xs.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.ceil(xs[k] - 0.5); x <= Math.floor(xs[k + 1] - 0.5); x++) setPx(grid, x, y, v)
    }
  }
}

function thickLine(grid, x0, y0, x1, y1, radius, v) {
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
      if (grid.data[y * grid.w + x]) filled.push([x, y])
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

function drawBody(grid, style, skeletonId, root, poseY) {
  const core = style.shapes.cores[skeletonId]
  const cx = root[0]
  const cy = root[1] + poseY
  const head = core.head_px
  const torso = core.torso_px
  const tail = core.tail_px
  const th = core.torso_height_px
  const left = cx - (tail + torso / 2)
  const torsoL = left + tail
  const torsoR = torsoL + torso
  const snout = torsoR + head
  fillPoly(grid, [
    [torsoR - 1, cy - 4],
    [snout - 2, cy - 4],
    [snout, cy - 1],
    [snout - 1, cy + 3],
    [torsoR - 1, cy + 4],
  ], 3)
  fillEllipse(grid, (torsoL + torsoR) / 2, cy, torso / 2 + 1, th / 2, 3)
  fillPoly(grid, [
    [left, cy - 1],
    [torsoL + 1, cy - th / 2 + 1],
    [torsoL + 1, cy + th / 2 - 1],
    [left + 2, cy + 2],
  ], 3)
  if (core.side_fins) {
    fillRect(grid, torsoL + 2, cy + th / 2 - 1, core.side_fins.width_px, core.side_fins.height_px, 3)
    fillRect(grid, torsoL + 4, cy + th / 2, core.side_fins.width_px, core.side_fins.height_px, 2)
  }
  if (core.legs) {
    const thick = Math.max(4, core.leg_thickness_px)
    const exposed = core.leg_exposed_height_px
    const count = core.legs
    for (let i = 0; i < count; i++) {
      const near = i % 2 === 0
      const x = torsoL + 3 + Math.floor(i / 2) * (count === 6 ? 8 : 7) + (near ? 0 : -2)
      fillRect(grid, x, cy + th / 2 - 1, thick, exposed + 1, near ? 3 : 2)
    }
  }
  return { snout, cy, headTop: cy - 4, torsoL, torsoR }
}

function stampEyeMouth(grid, body, core) {
  const eyeX = body.snout - core.eye.center_behind_snout_px - 3
  const eyeY = body.headTop + core.eye.center_below_head_top_px - 1
  fillRect(grid, eyeX, eyeY, 4, 2, EYE)
  fillRect(grid, eyeX + 4, eyeY, 2, 2, OUTLINE)
  fillRect(grid, body.snout - 6, body.cy + 2, 4, 2, MAT_DARK)
}

function drawClaw(grid, ax, ay, level, extend) {
  const length = Math.round(level.length_px * extend)
  const thick = Math.max(2, Math.round(level.root_thickness_px / 2))
  const curve = level.curve_deg
  const lift = Math.max(4, Math.round(level.width_px * 0.45))
  const p1 = [ax + length * 0.34, ay - lift]
  const p2 = [ax + length * 0.72, ay - lift * 0.55]
  const tip = [ax + length * 0.92, ay + Math.max(level.tip_root_gap_px * 0.35, 3)]
  thickLine(grid, ax, ay - 1, p1[0], p1[1], thick, 8)
  thickLine(grid, p1[0], p1[1], p2[0], p2[1], Math.max(2, thick - 0.4), 8)
  thickLine(grid, p2[0], p2[1], tip[0], tip[1], Math.max(2, thick - 0.8), 8)
  const tooth = Math.max(2, level.tooth_length_px)
  fillRect(grid, p1[0] - 1, p1[1] + thick, 2, tooth, 8)
  fillRect(grid, p2[0] - 1, p2[1] + thick, 2, tooth, 8)
  void curve
}

function drawJaw(grid, ax, ay, level) {
  const length = level.length_px
  const thick = level.plate_thickness_px
  const open = Math.max(3, Math.round(length * Math.tan((level.opening_deg * Math.PI) / 180) * 0.35))
  fillPoly(grid, [
    [ax, ay - 1],
    [ax + 2, ay - thick - 1],
    [ax + length - 2, ay - open - thick],
    [ax + length, ay - open],
    [ax + length - 3, ay - open + 1],
    [ax + 3, ay - 1],
  ], 8)
  fillRect(grid, ax + length - 3, ay - open, 3, 2, 8)
  fillPoly(grid, [
    [ax, ay + 1],
    [ax + length - 1, ay + open],
    [ax + length - 2, ay + open + thick],
    [ax + 2, ay + thick + 1],
  ], 8)
}

function drawSabre(grid, ax, ay, level) {
  const length = level.length_px
  const thick = Math.max(2, Math.round(level.root_thickness_px / 2))
  fillRect(grid, ax, ay - thick, thick + 1, thick * 2, 8)
  const mid = [ax + length * 0.55, ay + 1]
  const tip = [ax + length, ay + Math.round(length * Math.sin((level.curve_deg * Math.PI) / 180) * 0.45)]
  thickLine(grid, ax + thick, ay, mid[0], mid[1], Math.max(2, thick - 1), 8)
  thickLine(grid, mid[0], mid[1], tip[0], tip[1], 2, 8)
}

function drawCone(grid, ax, ay, level) {
  const length = level.length_px
  const width = level.width_px
  const rad = ((level.axis_angle_deg - 90) * Math.PI) / 180
  const tx = ax + Math.cos(rad) * length * 0.15 - Math.sin((level.axis_angle_deg * Math.PI) / 180) * 0
  const tipX = ax - Math.round(length * Math.cos(((180 - level.axis_angle_deg) * Math.PI) / 180))
  const tipY = ay - Math.round(length * Math.sin(((180 - level.axis_angle_deg) * Math.PI) / 180) * 0.15 + length * 0.85)
  fillPoly(grid, [
    [ax - width / 2, ay + 1],
    [ax + width / 2, ay + 1],
    [tipX + 1, tipY],
    [tipX - 1, tipY],
  ], 11)
  const bandY1 = ay - Math.round(length * 0.35)
  const bandY2 = ay - Math.round(length * 0.65)
  fillRect(grid, ax - width / 2 + 1, bandY1, width - 2, 2, 10)
  fillRect(grid, ax - width / 2 + 2, bandY2, width - 4, 2, 10)
  void tx
}

function drawSail(grid, ax, ay, level) {
  const height = level.length_px
  const base = level.width_px
  const left = ax - base / 2
  const peakX = left + base * 0.4
  fillPoly(grid, [
    [left, ay + 1],
    [left + base, ay + 1],
    [left + base - 2, ay - height * 0.35],
    [peakX, ay - height],
    [left + 1, ay - height * 0.55],
  ], 11)
  for (const t of [0.25, 0.5, 0.75]) {
    const x = left + base * t
    fillRect(grid, x, ay - height * (t < 0.45 ? 0.7 : 0.45), 2, Math.round(height * 0.55), 10)
  }
}

function willow(grid, ax, ay, length, width, angleDeg, v) {
  const rad = (angleDeg * Math.PI) / 180
  const dx = Math.cos(rad)
  const dy = -Math.sin(rad)
  const px = -dy
  const py = dx
  const tipX = ax + dx * length
  const tipY = ay + dy * length
  const midX = ax + dx * length * 0.6
  const midY = ay + dy * length * 0.6
  fillPoly(grid, [
    [ax + px, ay + py],
    [midX + px * width * 0.5, midY + py * width * 0.5],
    [tipX, tipY],
    [midX - px * width * 0.5, midY - py * width * 0.5],
    [ax - px, ay - py],
  ], v)
}

function drawWings(grid, ax, ay, level) {
  willow(grid, ax, ay, level.length_px, level.width_px, level.axis_angle_deg, 14)
  willow(grid, ax - 1, ay + 1, level.rear_length_px, level.rear_width_px, level.rear_angle_deg, 14)
}

function drawSpikes(grid, ax, ay, level) {
  const length = level.length_px
  const shaft = Math.max(2, Math.round(level.shaft_thickness_px / 2))
  const endX = ax - length * 0.72
  const endY = ay - Math.round(length * 0.12)
  thickLine(grid, ax, ay, endX, endY, shaft, 8)
  const roots = [
    [ax - length * 0.65, endY],
    [ax - length * 0.65, endY],
    [endX, endY],
    [endX, endY],
  ]
  level.spike_angles_deg.forEach((ang, i) => {
    const rad = (ang * Math.PI) / 180
    const [rx, ry] = roots[i]
    const tx = rx + Math.cos(rad) * level.spike_length_px
    const ty = ry - Math.sin(rad) * level.spike_length_px
    const nx = Math.sin(rad) * (level.spike_base_px / 2)
    const ny = Math.cos(rad) * (level.spike_base_px / 2)
    fillPoly(grid, [[rx + nx, ry + ny], [rx - nx, ry - ny], [tx, ty]], 8)
  })
}

function drawClub(grid, ax, ay, level) {
  const length = level.length_px
  const shaft = Math.max(2, Math.round(level.shaft_thickness_px / 2))
  const clubL = level.club_length_px
  const clubH = level.width_px
  const endX = ax - (length - clubL * 0.45)
  const endY = ay - Math.round(length * 0.12)
  thickLine(grid, ax, ay, endX, endY, shaft, 8)
  fillEllipse(grid, endX - clubL * 0.15, endY, clubL / 2, clubH / 2, 8)
}

const ORGAN_DRAW = {
  open_segmented_sickle: drawClaw,
  open_wedge_jaw: drawJaw,
  forward_curved_sabre: drawSabre,
  straight_cone: drawCone,
  asymmetric_sail: drawSail,
  separate_willow_wings: drawWings,
  raised_radiating_spikes: drawSpikes,
  shaft_and_oval_club: drawClub,
}

export function stampIndexedSprite(grid, sprite, ox, oy) {
  sprite.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const v = row[x]
      if (v) setPx(grid, ox + x - (sprite.anchor?.[0] ?? 0), oy + y - (sprite.anchor?.[1] ?? 0), v)
    }
  })
}

export function renderLithic(catalog, recipe, style, options, helpers) {
  const { makeGrid, poseOffset, worldSocket } = helpers
  const pose = options.pose ?? 'idle'
  const t = options.t ?? 0
  const attackSlot = options.attackSlot ?? 'head'
  const [w, h] = catalog.display.native_canvas
  const skeleton = catalog.skeletons[recipe.skeleton]
  const material = style.materials[recipe.material]
  const first = Object.values(recipe.organs).find(Boolean)
  const organDef = first ? catalog.organs[first.id] : null
  const poseInfo = poseOffset(skeleton, pose, t, attackSlot, organDef)
  poseInfo.attackSlot = attackSlot
  const sockets = { root: [skeleton.anchor[0] + poseInfo.x, skeleton.anchor[1] + poseInfo.y] }
  const parts = {}

  const bodyGrid = makeGrid(w, h)
  const bodyMeta = drawBody(bodyGrid, style, recipe.skeleton, sockets.root, 0)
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
    const root = [socket[0] - (slot.grow === 'forward' ? 2 : 0) + (slot.grow === 'backward' ? 2 : 0), socket[1] + (slot.grow === 'up' ? 2 : 0)]
    if (organStyle.draw === 'sprite' && style.sprites?.[organStyle.src]) {
      stampIndexedSprite(grid, style.sprites[organStyle.src], root[0], root[1])
    } else {
      ORGAN_DRAW[organStyle.draw](grid, root[0], root[1], level, extend)
    }
    const role = catalog.organs[equipped.id].role
    shadeHard3(grid, role)
    if (organStyle.draw === 'straight_cone' || organStyle.draw === 'asymmetric_sail') {
      // structural marks already drawn in dark; restore after shade by redrawing thin marks
    }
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
  const order = ['body', 'back', 'tail', 'head']
  for (const key of order) {
    const part = parts[key]
    if (!part) continue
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
  const order = ['body', 'back', 'tail', 'head']
  for (const key of order) {
    const part = frame.parts[key]
    if (!part) continue
    for (let i = 0; i < part.indices.length; i++) if (part.indices[i]) grid[i] = part.indices[i]
  }
  return grid
}
