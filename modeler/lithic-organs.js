const FILL = 8

function setPx(grid, x, y, v) {
  x |= 0
  y |= 0
  if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return
  grid.data[y * grid.w + x] = v
}

function fillRect(grid, x, y, w, h, v) {
  const x0 = Math.round(x)
  const y0 = Math.round(y)
  const ww = Math.max(2, Math.round(w))
  const hh = Math.max(2, Math.round(h))
  for (let yy = y0; yy < y0 + hh; yy++) {
    for (let xx = x0; xx < x0 + ww; xx++) setPx(grid, xx, yy, v)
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

function thickLine(grid, x0, y0, x1, y1, radius, v) {
  const dx = x1 - x0
  const dy = y1 - y0
  const len2 = dx * dx + dy * dy
  const r = Math.max(1.2, radius)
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

function dir(grow) {
  if (grow === 'backward') return [-1, 0]
  if (grow === 'up') return [0, -1]
  if (grow === 'down') return [0, 1]
  return [1, 0]
}

function along(ax, ay, grow, dist, side = 0) {
  const [dx, dy] = dir(grow)
  return [ax + dx * dist - dy * side, ay + dy * dist + dx * side]
}

export function stampRoot(grid, ax, ay, grow, v = FILL) {
  const [dx, dy] = dir(grow)
  fillRect(grid, ax - 2, ay - 2, 4, 4, v)
  fillRect(grid, ax + dx * 2 - 2, ay + dy * 2 - 2, 4, 4, v)
}

function drawClaw(grid, ax, ay, level) {
  const length = level.length_px
  const thick = Math.max(2, Math.round(level.root_thickness_px / 2))
  const lift = Math.max(5, Math.round(level.width_px * 0.42))
  const p1 = [ax + length * 0.32, ay - lift]
  const p2 = [ax + length * 0.68, ay - lift * 0.5]
  const tip = [ax + length * 0.94, ay + Math.max(3, level.tip_root_gap_px * 0.28)]
  thickLine(grid, ax, ay, p1[0], p1[1], thick, FILL)
  thickLine(grid, p1[0], p1[1], p2[0], p2[1], Math.max(2, thick - 0.3), FILL)
  thickLine(grid, p2[0], p2[1], tip[0], tip[1], Math.max(2, thick - 0.6), FILL)
  fillRect(grid, p1[0] - 1, p1[1] + thick - 1, 2, Math.max(2, level.tooth_length_px), FILL)
  fillRect(grid, p2[0] - 1, p2[1] + thick - 1, 2, Math.max(2, level.tooth_length_px), FILL)
}

function drawJaw(grid, ax, ay, level) {
  const length = level.length_px
  const thick = Math.max(3, level.plate_thickness_px)
  const open = Math.max(4, Math.round(length * Math.tan((level.opening_deg * Math.PI) / 180) * 0.32))
  fillPoly(grid, [
    [ax - 1, ay - 1],
    [ax + 2, ay - thick - 1],
    [ax + length - 3, ay - open - thick],
    [ax + length, ay - open - 1],
    [ax + length - 2, ay - open + 1],
    [ax + 3, ay],
  ], FILL)
  fillRect(grid, ax + length - 4, ay - open - 1, 4, 3, FILL)
  fillPoly(grid, [
    [ax - 1, ay + 1],
    [ax + length - 1, ay + open],
    [ax + length - 2, ay + open + thick],
    [ax + 2, ay + thick + 1],
  ], FILL)
}

function drawSabre(grid, ax, ay, level) {
  const length = level.length_px
  const thick = Math.max(3, Math.round(level.root_thickness_px / 2))
  fillRect(grid, ax - 1, ay - thick, thick + 2, thick * 2, FILL)
  const mid = [ax + length * 0.55, ay + 1]
  const tip = [ax + length, ay + Math.round(length * Math.sin((level.curve_deg * Math.PI) / 180) * 0.42)]
  thickLine(grid, ax + thick, ay, mid[0], mid[1], Math.max(3, thick), FILL)
  thickLine(grid, mid[0], mid[1], tip[0], tip[1], 2.6, FILL)
}

function drawOpabinia(grid, ax, ay, level) {
  const length = level.length_px
  const plate = Math.max(8, Math.round(level.width_px * 0.7))
  fillRect(grid, ax - 1, ay - plate / 2, 10, plate, FILL)
  for (let i = 0; i < 5; i++) fillRect(grid, ax + i * 2, ay - plate / 2 - 3, 2, 3, FILL)
  thickLine(grid, ax + 8, ay, ax + length - 6, ay + 2, 2.4, FILL)
  fillRect(grid, ax + length - 7, ay - 2, 5, 5, FILL)
  fillRect(grid, ax + length - 6, ay - 6, 3, 4, FILL)
  fillRect(grid, ax + length - 6, ay + 3, 3, 4, FILL)
}

function drawPincer(grid, ax, ay, level) {
  const length = level.length_px
  const open = Math.max(6, Math.round(level.width_px * 0.42))
  fillRect(grid, ax - 1, ay - 4, 8, 8, FILL)
  fillPoly(grid, [
    [ax + 5, ay - 3],
    [ax + length - 3, ay - open],
    [ax + length, ay - open + 4],
    [ax + length - 5, ay - 1],
    [ax + 6, ay],
  ], FILL)
  fillPoly(grid, [
    [ax + 5, ay + 3],
    [ax + length - 4, ay + open],
    [ax + length - 1, ay + open - 4],
    [ax + length - 6, ay + 1],
    [ax + 6, ay],
  ], FILL)
}

function drawTrilobiteShield(grid, ax, ay, level) {
  const length = level.length_px
  const width = level.width_px
  fillPoly(grid, [
    [ax - 1, ay - width / 2],
    [ax + length * 0.55, ay - width / 2 + 1],
    [ax + length, ay - 2],
    [ax + length, ay + 2],
    [ax + length * 0.55, ay + width / 2 - 1],
    [ax - 1, ay + width / 2],
  ], FILL)
  fillEllipse(grid, ax + length * 0.42, ay - width * 0.28, 4, 3.5, FILL)
  fillEllipse(grid, ax + length * 0.42, ay + width * 0.28, 4, 3.5, FILL)
}

function drawTiktaalik(grid, ax, ay, level) {
  const length = level.length_px
  const thick = Math.max(5, Math.round(level.width_px * 0.48))
  fillRect(grid, ax - 1, ay - thick, length, thick - 1, FILL)
  fillRect(grid, ax - 1, ay + 2, length - 3, thick - 1, FILL)
  fillRect(grid, ax + length - 5, ay - thick + 1, 5, 4, FILL)
}

function drawCone(grid, ax, ay, level) {
  const length = level.length_px
  const width = level.width_px
  const tipX = ax - Math.round(length * Math.cos(((180 - level.axis_angle_deg) * Math.PI) / 180))
  const tipY = ay - Math.round(length * 0.92)
  fillPoly(grid, [
    [ax - width / 2, ay + 2],
    [ax + width / 2, ay + 2],
    [tipX + 2, tipY],
    [tipX - 2, tipY],
  ], 11)
  return () => {
    fillRect(grid, ax - width / 2 + 1, ay - Math.round(length * 0.35), Math.max(2, width - 2), 2, 10)
    fillRect(grid, ax - width / 2 + 2, ay - Math.round(length * 0.65), Math.max(2, width - 4), 2, 10)
  }
}

function drawSail(grid, ax, ay, level) {
  const height = level.length_px
  const base = level.width_px
  const left = ax - base / 2
  const peakX = left + base * 0.4
  fillPoly(grid, [
    [left, ay + 2],
    [left + base, ay + 2],
    [left + base - 2, ay - height * 0.35],
    [peakX, ay - height],
    [left + 1, ay - height * 0.55],
  ], 11)
  return () => {
    for (const t of [0.25, 0.5, 0.75]) {
      const x = left + base * t
      fillRect(grid, x, ay - height * (t < 0.45 ? 0.7 : 0.45), 2, Math.round(height * 0.55), 10)
    }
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
    [ax + px * 1.2, ay + py * 1.2],
    [midX + px * width * 0.5, midY + py * width * 0.5],
    [tipX, tipY],
    [midX - px * width * 0.5, midY - py * width * 0.5],
    [ax - px * 1.2, ay - py * 1.2],
  ], v)
}

function drawWings(grid, ax, ay, level) {
  willow(grid, ax, ay, level.length_px, level.width_px, level.axis_angle_deg, 14)
  willow(grid, ax - 2, ay + 2, level.rear_length_px, level.rear_width_px, level.rear_angle_deg, 14)
}

function drawCarapace(grid, ax, ay, level) {
  const span = level.length_px
  const rise = level.width_px
  fillEllipse(grid, ax, ay - rise * 0.35, span / 2, rise * 0.7, 11)
  fillRect(grid, ax - span / 2 + 1, ay - 1, span - 2, 4, 11)
  return () => {
    for (const t of [-0.28, 0, 0.28]) {
      fillRect(grid, ax + span * t - 1, ay - rise + 2, 2, Math.max(4, rise - 2), 10)
    }
  }
}

function drawDorsalFin(grid, ax, ay, level) {
  const height = level.length_px
  const base = Math.max(10, level.width_px + 4)
  fillPoly(grid, [
    [ax - base / 2, ay + 2],
    [ax + base / 2, ay + 2],
    [ax + 2, ay - height],
    [ax - 3, ay - height + 3],
  ], 14)
  return () => {
    fillRect(grid, ax - 1, ay - height + 4, 2, height - 3, 13)
  }
}

function drawCrinoid(grid, ax, ay, level) {
  const reach = level.length_px
  fillRect(grid, ax - 3, ay - 5, 6, 7, 11)
  const arms = [110, 90, 70, 50, 130]
  for (const ang of arms) {
    const rad = (ang * Math.PI) / 180
    const tx = ax + Math.cos(rad) * reach
    const ty = ay - Math.sin(rad) * reach
    thickLine(grid, ax, ay - 1, tx, ty, 2.1, 11)
  }
}

function drawPlates(grid, ax, ay, level) {
  const span = level.length_px
  const rise = level.width_px
  for (let i = 0; i < 3; i++) {
    const w = span - i * 3
    const y = ay - 4 - i * Math.max(5, Math.round(rise / 2))
    fillRect(grid, ax - w / 2 + i, y, w, 6, 11)
  }
}

function drawSpikes(grid, ax, ay, level, grow) {
  const length = level.length_px
  const shaft = Math.max(2, Math.round(level.shaft_thickness_px / 2))
  const [ex, ey] = along(ax, ay, grow === 'down' ? 'down' : 'backward', length * 0.72, grow === 'down' ? 0 : -length * 0.12)
  thickLine(grid, ax, ay, ex, ey, shaft, FILL)
  const roots = [
    along(ax, ay, grow === 'down' ? 'down' : 'backward', length * 0.62),
    along(ax, ay, grow === 'down' ? 'down' : 'backward', length * 0.62),
    [ex, ey],
    [ex, ey],
  ]
  level.spike_angles_deg.forEach((ang, i) => {
    const use = grow === 'down' ? ang - 90 : ang
    const rad = (use * Math.PI) / 180
    const [rx, ry] = roots[i]
    const tx = rx + Math.cos(rad) * level.spike_length_px
    const ty = ry - Math.sin(rad) * level.spike_length_px
    const nx = Math.sin(rad) * (level.spike_base_px / 2)
    const ny = Math.cos(rad) * (level.spike_base_px / 2)
    fillPoly(grid, [[rx + nx, ry + ny], [rx - nx, ry - ny], [tx, ty]], FILL)
  })
}

function drawClub(grid, ax, ay, level, grow) {
  const length = level.length_px
  const shaft = Math.max(2, Math.round(level.shaft_thickness_px / 2))
  const clubL = level.club_length_px
  const clubH = level.width_px
  if (grow === 'down') {
    const endY = ay + length - clubH * 0.45
    thickLine(grid, ax, ay, ax, endY, shaft, FILL)
    fillEllipse(grid, ax, endY + 1, clubL / 2, clubH / 2, FILL)
    return
  }
  const endX = ax - (length - clubL * 0.45)
  const endY = ay - Math.round(length * 0.12)
  thickLine(grid, ax, ay, endX, endY, shaft, FILL)
  fillEllipse(grid, endX - clubL * 0.15, endY, clubL / 2, clubH / 2, FILL)
}

function drawTelson(grid, ax, ay, level, grow) {
  const length = level.length_px
  const thick = Math.max(2.4, Math.round(level.width_px / 2))
  const [tx, ty] = along(ax, ay, grow === 'down' ? 'down' : 'backward', length, grow === 'down' ? 0 : -length * 0.12)
  thickLine(grid, ax, ay, tx, ty, thick, FILL)
  fillPoly(grid, grow === 'down'
    ? [[ax - thick, ty - 2], [ax + thick, ty - 2], [ax, ty + 3]]
    : [[tx + 2, ty - thick], [tx + 2, ty + thick], [tx - 3, ty]], FILL)
}

function drawSting(grid, ax, ay, level, grow) {
  const length = level.length_px
  if (grow === 'down') {
    thickLine(grid, ax, ay, ax - 2, ay + length * 0.45, 2.8, FILL)
    thickLine(grid, ax - 2, ay + length * 0.45, ax + 2, ay + length * 0.75, 2.8, FILL)
    fillEllipse(grid, ax + 2, ay + length * 0.82, 4, 3, FILL)
    fillPoly(grid, [[ax + 4, ay + length * 0.82], [ax + 1, ay + length], [ax - 1, ay + length * 0.78]], FILL)
    return
  }
  thickLine(grid, ax, ay, ax - length * 0.45, ay - 3, 2.8, FILL)
  thickLine(grid, ax - length * 0.45, ay - 3, ax - length * 0.78, ay - length * 0.28, 2.8, FILL)
  fillEllipse(grid, ax - length * 0.86, ay - length * 0.32, 4, 3, FILL)
  fillPoly(grid, [
    [ax - length * 0.86, ay - length * 0.42],
    [ax - length * 0.7, ay - length * 0.55],
    [ax - length * 0.78, ay - length * 0.28],
  ], FILL)
}

function drawForked(grid, ax, ay, level, grow) {
  const length = level.length_px
  const spread = level.width_px
  if (grow === 'down') {
    fillPoly(grid, [[ax - 2, ay], [ax + 2, ay], [ax - spread / 2, ay + length], [ax - spread / 2 + 4, ay + length], [ax, ay + length * 0.45]], 14)
    fillPoly(grid, [[ax - 2, ay], [ax + 2, ay], [ax + spread / 2, ay + length], [ax + spread / 2 - 4, ay + length], [ax, ay + length * 0.45]], 14)
    return
  }
  fillPoly(grid, [[ax, ay - 2], [ax, ay + 2], [ax - length, ay - spread / 2], [ax - length, ay - spread / 2 + 4], [ax - length * 0.4, ay]], 14)
  fillPoly(grid, [[ax, ay - 2], [ax, ay + 2], [ax - length, ay + spread / 2], [ax - length, ay + spread / 2 - 4], [ax - length * 0.4, ay]], 14)
}

function drawHallucigenia(grid, ax, ay, level, grow) {
  const length = level.length_px
  const [ex, ey] = along(ax, ay, grow === 'down' ? 'down' : 'backward', length * 0.7)
  thickLine(grid, ax, ay, ex, ey, 2.6, 11)
  const count = 5
  for (let i = 0; i < count; i++) {
    const t = 0.2 + i * 0.16
    const [rx, ry] = along(ax, ay, grow === 'down' ? 'down' : 'backward', length * t)
    const spike = Math.max(6, level.width_px * 0.55)
    if (grow === 'down') fillPoly(grid, [[rx - 2, ry], [rx + 2, ry], [rx, ry + spike]], 11)
    else fillPoly(grid, [[rx - 2, ry], [rx + 2, ry], [rx - 1, ry - spike]], 11)
  }
}

function drawCrown(grid, ax, ay, level) {
  const height = level.length_px
  const width = level.width_px
  fillPoly(grid, [
    [ax - width / 2, ay + 2],
    [ax + width / 2, ay + 2],
    [ax + width / 3, ay - height * 0.55],
    [ax, ay - height],
    [ax - width / 3, ay - height * 0.55],
  ], 11)
}

function drawKeel(grid, ax, ay, level) {
  const height = level.length_px
  fillRect(grid, ax - 2, ay - height, 4, height + 2, 14)
  fillPoly(grid, [[ax - 6, ay - height * 0.35], [ax + 6, ay - height * 0.35], [ax, ay - height]], 14)
}

function drawTentacles(grid, ax, ay, level) {
  const length = level.length_px
  const spread = level.width_px
  thickLine(grid, ax, ay, ax - spread * 0.35, ay + length, 2.2, FILL)
  thickLine(grid, ax, ay, ax, ay + length + 2, 2.2, FILL)
  thickLine(grid, ax, ay, ax + spread * 0.35, ay + length, 2.2, FILL)
}

function drawOralArms(grid, ax, ay, level) {
  const length = level.length_px
  fillPoly(grid, [[ax - 3, ay], [ax + 3, ay], [ax + 6, ay + length], [ax + 2, ay + length], [ax, ay + 4]], 14)
  fillPoly(grid, [[ax - 3, ay], [ax + 3, ay], [ax - 6, ay + length], [ax - 2, ay + length], [ax, ay + 4]], 14)
}

const DRAW = {
  open_segmented_sickle: drawClaw,
  open_wedge_jaw: drawJaw,
  forward_curved_sabre: drawSabre,
  opabinia_proboscis: drawOpabinia,
  eurypterid_pincer: drawPincer,
  trilobite_head_shield: drawTrilobiteShield,
  tiktaalik_snout: drawTiktaalik,
  straight_cone: drawCone,
  asymmetric_sail: drawSail,
  separate_willow_wings: drawWings,
  trilobite_carapace: drawCarapace,
  ray_dorsal_fin: drawDorsalFin,
  crinoid_fan: drawCrinoid,
  arthropleura_plates: drawPlates,
  raised_radiating_spikes: drawSpikes,
  shaft_and_oval_club: drawClub,
  telson_sword: drawTelson,
  scorpion_sting: drawSting,
  forked_caudal: drawForked,
  hallucigenia_spines: drawHallucigenia,
  jelly_crown: drawCrown,
  jelly_keel: drawKeel,
  jelly_tentacles: drawTentacles,
  jelly_oral_arms: drawOralArms,
}

export function drawLithicOrgan(grid, kind, ax, ay, level, grow) {
  const fn = DRAW[kind]
  if (!fn) return null
  return fn(grid, ax, ay, level, grow) ?? null
}
