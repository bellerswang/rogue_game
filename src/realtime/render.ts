import type { GameData, MonsterState, PartDef, RunState, SlotId } from './sim/types'

const SLOT_LABEL: Record<SlotId, string> = { head: '头部', back: '背部', tail: '尾部' }

export function slotLabel(slot: SlotId): string {
  return SLOT_LABEL[slot]
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), s, s)
}

function drawBlocks(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  cells: Array<[number, number, string]>,
): void {
  for (const [cx, cy, color] of cells) px(ctx, ox + cx * scale, oy + cy * scale, scale, color)
}

function shade(hex: string, amt: number): string {
  const n = hex.replace('#', '')
  const num = Number.parseInt(n.length === 3 ? n.split('').map((c) => c + c).join('') : n, 16)
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt))
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt))
  const b = Math.max(0, Math.min(255, (num & 255) + amt))
  return `rgb(${r},${g},${b})`
}

export function drawPartIcon(canvas: HTMLCanvasElement, part: PartDef | null): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (!part) {
    ctx.fillStyle = '#3a2d22'
    ctx.fillRect(8, 8, 26, 26)
    return
  }
  drawShape(ctx, 6, 6, 5, part.pixels.shape, part.pixels.color)
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  s: number,
  shape: string,
  color: string,
): void {
  const dark = shade(color, -40)
  const light = shade(color, 35)
  const map: Record<string, Array<[number, number, string]>> = {
    drop: [
      [2, 0, light],
      [1, 1, color],
      [2, 1, color],
      [3, 1, color],
      [1, 2, color],
      [2, 2, dark],
      [3, 2, color],
      [2, 3, color],
    ],
    blob: [
      [1, 1, color],
      [2, 1, light],
      [3, 1, color],
      [0, 2, color],
      [1, 2, color],
      [2, 2, dark],
      [3, 2, color],
      [4, 2, color],
      [1, 3, color],
      [2, 3, color],
      [3, 3, color],
    ],
    square: [
      [1, 1, dark],
      [2, 1, color],
      [3, 1, dark],
      [1, 2, color],
      [2, 2, light],
      [3, 2, color],
      [1, 3, dark],
      [2, 3, color],
      [3, 3, dark],
    ],
    hex: [
      [2, 0, color],
      [1, 1, color],
      [2, 1, light],
      [3, 1, color],
      [1, 2, dark],
      [2, 2, color],
      [3, 2, dark],
      [2, 3, color],
    ],
    wing: [
      [0, 2, color],
      [1, 1, color],
      [2, 1, light],
      [3, 2, color],
      [4, 2, color],
      [1, 2, dark],
      [2, 2, color],
      [3, 3, color],
    ],
    triangle: [
      [2, 0, light],
      [1, 1, color],
      [2, 1, color],
      [3, 1, color],
      [0, 2, dark],
      [1, 2, color],
      [2, 2, color],
      [3, 2, color],
      [4, 2, dark],
    ],
    diamond: [
      [2, 0, light],
      [1, 1, color],
      [2, 1, color],
      [3, 1, color],
      [2, 2, dark],
    ],
    flame: [
      [2, 0, '#ffd27a'],
      [1, 1, color],
      [2, 1, light],
      [3, 1, color],
      [1, 2, color],
      [2, 2, '#ffb347'],
      [3, 2, color],
      [2, 3, dark],
    ],
  }
  drawBlocks(ctx, ox, oy, s, map[shape] ?? map.square!)
}

function worldToScreen(
  x: number,
  y: number,
  camX: number,
  camY: number,
  tile: number,
  viewW: number,
  viewH: number,
): { x: number; y: number } {
  return {
    x: (x - camX) * tile + viewW / 2,
    y: (y - camY) * tile + viewH / 2,
  }
}

function drawMonster(
  ctx: CanvasRenderingContext2D,
  m: MonsterState,
  sx: number,
  sy: number,
  tile: number,
): void {
  const scale = Math.max(4, Math.round((tile * m.radius) / 2.4))
  const flash = m.hitFlash > 0
  const body = flash ? '#ffffff' : m.color
  const dark = flash ? '#dddddd' : shade(m.color, -45)
  const eye = '#1a120b'
  const ox = sx - scale * 3
  const oy = sy - scale * 3

  if (m.behavior === 'hop' || m.defId === 'poison_frog') {
    drawBlocks(ctx, ox, oy, scale, [
      [1, 2, body],
      [2, 2, body],
      [3, 2, body],
      [4, 2, body],
      [0, 3, body],
      [1, 3, body],
      [2, 3, dark],
      [3, 3, body],
      [4, 3, body],
      [5, 3, body],
      [1, 4, body],
      [2, 4, body],
      [3, 4, body],
      [4, 4, body],
      [1, 1, body],
      [4, 1, body],
      [1, 2, eye],
      [4, 2, eye],
    ])
  } else if (m.defId === 'shell_beetle') {
    drawBlocks(ctx, ox, oy, scale, [
      [1, 1, dark],
      [2, 1, body],
      [3, 1, body],
      [4, 1, dark],
      [0, 2, body],
      [1, 2, body],
      [2, 2, shade(m.color, 25)],
      [3, 2, body],
      [4, 2, body],
      [5, 2, body],
      [1, 3, body],
      [2, 3, dark],
      [3, 3, dark],
      [4, 3, body],
      [2, 4, dark],
      [3, 4, dark],
    ])
  } else if (m.defId === 'bat') {
    drawBlocks(ctx, ox, oy, scale, [
      [0, 2, body],
      [1, 1, body],
      [1, 2, dark],
      [2, 2, body],
      [3, 2, body],
      [4, 1, body],
      [4, 2, dark],
      [5, 2, body],
      [2, 3, body],
      [3, 3, body],
      [2, 2, eye],
      [3, 2, eye],
    ])
  } else if (m.role === 'boss') {
    drawBlocks(ctx, ox - scale, oy - scale, scale, [
      [2, 0, '#f0d27a'],
      [3, 0, '#f0d27a'],
      [1, 1, body],
      [2, 1, body],
      [3, 1, '#fff1b0'],
      [4, 1, body],
      [0, 2, dark],
      [1, 2, body],
      [2, 2, body],
      [3, 2, body],
      [4, 2, body],
      [5, 2, dark],
      [1, 3, body],
      [2, 3, dark],
      [3, 3, dark],
      [4, 3, body],
      [2, 4, body],
      [3, 4, body],
      [2, 2, eye],
      [3, 2, eye],
    ])
  } else {
    drawBlocks(ctx, ox, oy, scale, [
      [1, 2, body],
      [2, 2, body],
      [3, 2, body],
      [4, 2, body],
      [5, 2, body],
      [0, 3, dark],
      [1, 3, body],
      [2, 3, body],
      [3, 3, shade(m.color, 20)],
      [4, 3, body],
      [2, 1, body],
      [3, 1, eye],
      [4, 4, dark],
      [5, 4, dark],
    ])
  }

  if (m.role !== 'small') {
    ctx.strokeStyle = m.role === 'boss' ? '#ffe08a' : '#f2d7a0'
    ctx.lineWidth = 2
    ctx.strokeRect(sx - tile * m.radius, sy - tile * m.radius, tile * m.radius * 2, tile * m.radius * 2)
  }

  const barW = Math.max(18, tile * m.radius * 2)
  ctx.fillStyle = '#2a2118'
  ctx.fillRect(sx - barW / 2, sy - tile * m.radius - 8, barW, 4)
  ctx.fillStyle = '#e25555'
  ctx.fillRect(sx - barW / 2, sy - tile * m.radius - 8, barW * Math.max(0, m.hp / m.maxHp), 4)

  for (const st of m.statuses) {
    ctx.fillStyle = st.type === 'poison' ? '#6BBE45' : '#E0632F'
    ctx.fillRect(sx - 6, sy + tile * m.radius + 2, 5, 5)
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: RunState, sx: number, sy: number, tile: number): void {
  const p = state.player
  const scale = Math.max(4, Math.round(tile / 5.2))
  const flash = p.hitFlash > 0 || p.invulnerable > 0
  const body = flash && Math.floor(state.time * 20) % 2 === 0 ? '#ffffff' : '#e8d3b0'
  const dark = '#b08968'
  const fx = p.facingX
  const fy = p.facingY
  const ox = sx - scale * 3
  const oy = sy - scale * 3
  drawBlocks(ctx, ox, oy, scale, [
    [2, 1, body],
    [3, 1, body],
    [1, 2, body],
    [2, 2, body],
    [3, 2, body],
    [4, 2, body],
    [1, 3, body],
    [2, 3, dark],
    [3, 3, dark],
    [4, 3, body],
    [2, 4, body],
    [3, 4, body],
    [2, 2, '#2a2118'],
    [3, 2, '#2a2118'],
  ])

  const attach = (slot: SlotId, partId: string | null) => {
    if (!partId) return
    const part = state.data.partsById[partId]
    if (!part) return
    let ax = sx
    let ay = sy
    if (slot === 'head') {
      ax += fx * tile * 0.55
      ay += fy * tile * 0.55
    } else if (slot === 'tail') {
      ax -= fx * tile * 0.62
      ay -= fy * tile * 0.62
    } else {
      ax += -fy * tile * 0.5
      ay += fx * tile * 0.5
    }
    drawShape(ctx, ax - 10, ay - 10, 4, part.pixels.shape, part.pixels.color)
  }
  attach('tail', p.slots.tail)
  attach('back', p.slots.back)
  attach('head', p.slots.head)

  if (p.equipFlash > 0) {
    ctx.strokeStyle = `rgba(255, 224, 138, ${Math.min(1, p.equipFlash * 2)})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(sx, sy, tile * 0.9, 0, Math.PI * 2)
    ctx.stroke()
  }
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  state: RunState,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
): void {
  const tile = Math.max(18, Math.min(viewW, viewH) / state.data.tuning.viewTiles)
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#1a1510'
  ctx.fillRect(0, 0, viewW, viewH)

  const startX = Math.floor(camX - viewW / tile / 2) - 1
  const endX = Math.ceil(camX + viewW / tile / 2) + 1
  const startY = Math.floor(camY - viewH / tile / 2) - 1
  const endY = Math.ceil(camY + viewH / tile / 2) + 1
  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const p = worldToScreen(x, y, camX, camY, tile, viewW, viewH)
      const wall = x < 0 || y < 0 || x >= state.mapWidth || y >= state.mapHeight
      ctx.fillStyle = wall ? '#0d0b09' : (x + y) % 2 === 0 ? '#2a231b' : '#241e18'
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil(tile) + 1, Math.ceil(tile) + 1)
    }
  }

  for (const pack of state.packs) {
    const c = worldToScreen(pack.x, pack.y, camX, camY, tile, viewW, viewH)
    if (pack.clueKind === 'nest') {
      ctx.strokeStyle = '#d7b56a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(c.x, c.y + 6, tile * 1.3, tile * 0.7, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    const def = state.data.monstersById[pack.monsterId]
    ctx.fillStyle = pack.cleared ? '#7dcea0' : '#f6efe4'
    ctx.font = '12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    const clue = pack.clue ? (pack.clueKind === 'nest' ? ' · 巢穴' : ' · 巨体') : ''
    const cleared = pack.cleared ? ' · 已清' : ''
    ctx.fillText(`${def?.name ?? pack.monsterId}${clue}${cleared}`, c.x, c.y - tile * 1.7)
  }

  if (state.mapIndex < state.rules.mapCount) {
    const e = worldToScreen(state.exit.x, state.exit.y, camX, camY, tile, viewW, viewH)
    ctx.fillStyle = state.exitOpen ? '#7dcea0' : '#5a4a3a'
    ctx.beginPath()
    ctx.arc(e.x, e.y, tile * 0.7, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f6efe4'
    ctx.font = '12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(state.exitOpen ? '出口' : '出口未开', e.x, e.y - tile * 0.9)
  }

  for (const zone of state.zones) {
    const c = worldToScreen(zone.x, zone.y, camX, camY, tile, viewW, viewH)
    ctx.fillStyle = 'rgba(107, 190, 69, 0.28)'
    ctx.beginPath()
    ctx.arc(c.x, c.y, zone.radius * tile, 0, Math.PI * 2)
    ctx.fill()
  }

  for (const tel of state.telegraphs) {
    const c = worldToScreen(tel.x, tel.y, camX, camY, tile, viewW, viewH)
    const alpha = 0.25 + 0.35 * (1 - tel.remaining / Math.max(0.001, tel.max))
    ctx.fillStyle = `rgba(255, 80, 70, ${alpha})`
    ctx.strokeStyle = `rgba(255, 210, 120, ${0.7 + alpha})`
    ctx.lineWidth = 2
    if (tel.kind === 'circle') {
      ctx.beginPath()
      ctx.arc(c.x, c.y, tel.radius * tile, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    } else if (tel.kind === 'line' || tel.kind === 'projectile') {
      const ex = c.x + tel.dirX * tel.length * tile
      const ey = c.y + tel.dirY * tel.length * tile
      ctx.lineWidth = Math.max(4, tel.width * tile)
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.lineTo(ex, ey)
      ctx.stroke()
    } else if (tel.kind === 'cone') {
      const ang = Math.atan2(tel.dirY, tel.dirX)
      const half = ((tel.angle / 2) * Math.PI) / 180
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.arc(c.x, c.y, tel.radius * tile, ang - half, ang + half)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
  }

  for (const shot of state.projectiles) {
    const c = worldToScreen(shot.x, shot.y, camX, camY, tile, viewW, viewH)
    ctx.fillStyle = '#ffd27a'
    ctx.beginPath()
    ctx.arc(c.x, c.y, Math.max(3, shot.radius * tile), 0, Math.PI * 2)
    ctx.fill()
  }

  const ordered = [...state.monsters].filter((m) => m.alive).sort((a, b) => a.y - b.y)
  for (const monster of ordered) {
    if (monster.y > state.player.y) continue
    const c = worldToScreen(monster.x, monster.y, camX, camY, tile, viewW, viewH)
    drawMonster(ctx, monster, c.x, c.y, tile)
  }

  const pc = worldToScreen(state.player.x, state.player.y, camX, camY, tile, viewW, viewH)
  drawPlayer(ctx, state, pc.x, pc.y, tile)

  for (const monster of ordered) {
    if (monster.y <= state.player.y) continue
    const c = worldToScreen(monster.x, monster.y, camX, camY, tile, viewW, viewH)
    drawMonster(ctx, monster, c.x, c.y, tile)
  }

  for (const orb of state.orbs) {
    const c = worldToScreen(orb.x, orb.y, camX, camY, tile, viewW, viewH)
    ctx.fillStyle = orb.color
    ctx.fillRect(c.x - 3, c.y - 3, 6, 6)
  }

  for (const floater of state.floats) {
    const c = worldToScreen(floater.x, floater.y, camX, camY, tile, viewW, viewH)
    ctx.globalAlpha = Math.max(0, floater.life / 0.7)
    ctx.fillStyle = floater.color
    ctx.font = 'bold 14px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(floater.text, c.x, c.y - (0.7 - floater.life) * 18)
    ctx.globalAlpha = 1
  }
}

export function cameraTarget(state: RunState): { x: number; y: number } {
  return { x: state.player.x, y: state.player.y }
}

export function partById(data: GameData, id: string | null): PartDef | null {
  if (!id) return null
  return data.partsById[id] ?? null
}
