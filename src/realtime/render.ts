import type { GameData, MonsterState, PartDef, RunState, SlotId } from './sim/types'

const SLOT_LABEL: Record<SlotId, string> = { head: '头部', back: '背部', tail: '尾部' }

export interface ViewLayout {
  camX: number
  camY: number
  viewW: number
  viewH: number
  originX: number
  originY: number
  tile: number
}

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
    ctx.fillRect(10, 10, 36, 36)
    return
  }
  drawShape(ctx, 4, 4, 8, part.pixels.shape, part.pixels.color)
}

function partCells(shape: string, color: string): Array<[number, number, string]> {
  const dark = shade(color, -40)
  const light = shade(color, 35)
  const map: Record<string, Array<[number, number, string]>> = {
    drop: [
      [3, 0, light],
      [2, 1, color],
      [3, 1, light],
      [4, 1, color],
      [1, 2, color],
      [2, 2, color],
      [3, 2, dark],
      [4, 2, color],
      [5, 2, color],
      [2, 3, color],
      [3, 3, color],
      [4, 3, color],
      [3, 4, dark],
    ],
    blob: [
      [2, 0, light],
      [3, 0, color],
      [1, 1, color],
      [2, 1, light],
      [3, 1, color],
      [4, 1, color],
      [0, 2, dark],
      [1, 2, color],
      [2, 2, color],
      [3, 2, dark],
      [4, 2, color],
      [5, 2, dark],
      [1, 3, color],
      [2, 3, color],
      [3, 3, color],
      [4, 3, color],
      [2, 4, dark],
      [3, 4, dark],
    ],
    square: [
      [1, 0, dark],
      [2, 0, color],
      [3, 0, color],
      [4, 0, dark],
      [0, 1, color],
      [1, 1, light],
      [2, 1, color],
      [3, 1, color],
      [4, 1, light],
      [5, 1, color],
      [0, 2, color],
      [1, 2, color],
      [2, 2, dark],
      [3, 2, dark],
      [4, 2, color],
      [5, 2, color],
      [1, 3, dark],
      [2, 3, color],
      [3, 3, color],
      [4, 3, dark],
    ],
    hex: [
      [2, 0, color],
      [3, 0, light],
      [1, 1, color],
      [2, 1, light],
      [3, 1, color],
      [4, 1, color],
      [0, 2, dark],
      [1, 2, color],
      [2, 2, color],
      [3, 2, color],
      [4, 2, color],
      [5, 2, dark],
      [1, 3, color],
      [2, 3, dark],
      [3, 3, dark],
      [4, 3, color],
      [2, 4, color],
      [3, 4, color],
    ],
    wing: [
      [0, 2, color],
      [1, 1, light],
      [1, 2, color],
      [2, 0, color],
      [2, 1, light],
      [2, 2, dark],
      [3, 1, color],
      [3, 2, color],
      [4, 2, color],
      [5, 3, color],
      [4, 3, dark],
      [3, 3, color],
      [2, 3, color],
    ],
    triangle: [
      [3, 0, light],
      [2, 1, color],
      [3, 1, light],
      [4, 1, color],
      [1, 2, color],
      [2, 2, color],
      [3, 2, dark],
      [4, 2, color],
      [5, 2, color],
      [0, 3, dark],
      [1, 3, color],
      [2, 3, color],
      [3, 3, color],
      [4, 3, color],
      [5, 3, color],
      [6, 3, dark],
    ],
    diamond: [
      [3, 0, light],
      [2, 1, color],
      [3, 1, light],
      [4, 1, color],
      [1, 2, color],
      [2, 2, color],
      [3, 2, dark],
      [4, 2, color],
      [5, 2, color],
      [2, 3, color],
      [3, 3, color],
      [4, 3, color],
      [3, 4, dark],
    ],
    flame: [
      [3, 0, '#ffe08a'],
      [2, 1, '#ffd27a'],
      [3, 1, light],
      [4, 1, color],
      [1, 2, color],
      [2, 2, '#ffb347'],
      [3, 2, '#ffe08a'],
      [4, 2, color],
      [5, 2, dark],
      [2, 3, color],
      [3, 3, light],
      [4, 3, color],
      [3, 4, dark],
    ],
  }
  return map[shape] ?? map.square!
}

function drawShape(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  s: number,
  shape: string,
  color: string,
): void {
  drawBlocks(ctx, ox, oy, s, partCells(shape, color))
}

function worldToScreen(x: number, y: number, layout: ViewLayout): { x: number; y: number } {
  return {
    x: (x - layout.camX) * layout.tile + layout.originX,
    y: (y - layout.camY) * layout.tile + layout.originY,
  }
}

function speciesCells(m: MonsterState, body: string, dark: string, eye: string): Array<[number, number, string]> {
  if (m.defId === 'poison_frog' || m.behavior === 'hop') {
    return [
      [2, 1, body],
      [5, 1, body],
      [2, 2, eye],
      [5, 2, eye],
      [1, 3, body],
      [2, 3, body],
      [3, 3, body],
      [4, 3, body],
      [5, 3, body],
      [6, 3, body],
      [0, 4, body],
      [1, 4, body],
      [2, 4, dark],
      [3, 4, body],
      [4, 4, body],
      [5, 4, dark],
      [6, 4, body],
      [7, 4, body],
      [1, 5, body],
      [2, 5, body],
      [3, 5, body],
      [4, 5, body],
      [5, 5, body],
      [6, 5, body],
      [2, 6, dark],
      [5, 6, dark],
    ]
  }
  if (m.defId === 'shell_beetle') {
    return [
      [2, 1, dark],
      [3, 1, body],
      [4, 1, body],
      [5, 1, dark],
      [1, 2, body],
      [2, 2, body],
      [3, 2, shade(m.color, 30)],
      [4, 2, body],
      [5, 2, body],
      [6, 2, body],
      [0, 3, dark],
      [1, 3, body],
      [2, 3, body],
      [3, 3, dark],
      [4, 3, dark],
      [5, 3, body],
      [6, 3, body],
      [7, 3, dark],
      [1, 4, body],
      [2, 4, body],
      [3, 4, body],
      [4, 4, body],
      [5, 4, body],
      [6, 4, body],
      [2, 5, dark],
      [5, 5, dark],
      [3, 2, eye],
      [4, 2, eye],
    ]
  }
  if (m.defId === 'bat') {
    return [
      [0, 2, body],
      [1, 1, body],
      [1, 2, dark],
      [1, 3, body],
      [2, 2, body],
      [3, 2, body],
      [4, 2, body],
      [5, 2, body],
      [6, 1, body],
      [6, 2, dark],
      [6, 3, body],
      [7, 2, body],
      [3, 3, body],
      [4, 3, body],
      [3, 2, eye],
      [4, 2, eye],
      [3, 4, dark],
      [4, 4, dark],
    ]
  }
  return [
    [2, 1, body],
    [3, 1, eye],
    [1, 2, body],
    [2, 2, body],
    [3, 2, body],
    [4, 2, body],
    [5, 2, body],
    [6, 2, body],
    [0, 3, dark],
    [1, 3, body],
    [2, 3, body],
    [3, 3, shade(m.color, 25)],
    [4, 3, body],
    [5, 3, body],
    [6, 3, body],
    [2, 4, body],
    [3, 4, body],
    [4, 4, body],
    [5, 4, dark],
    [6, 4, dark],
    [7, 5, dark],
  ]
}

function drawBoss(ctx: CanvasRenderingContext2D, m: MonsterState, sx: number, sy: number, tile: number): void {
  const scale = Math.max(4, Math.round((tile * 3.15) / 10))
  const flash = m.hitFlash > 0
  const body = flash ? '#ffffff' : '#c9a227'
  const dark = flash ? '#dddddd' : '#7a5a12'
  const ox = sx - scale * 5
  const oy = sy - scale * 5
  drawBlocks(ctx, ox, oy, scale, [
    [3, 0, '#ffe08a'],
    [4, 0, '#fff4c2'],
    [5, 0, '#ffe08a'],
    [6, 0, '#fff4c2'],
    [2, 1, dark],
    [3, 1, body],
    [4, 1, body],
    [5, 1, body],
    [6, 1, body],
    [7, 1, dark],
    [1, 2, body],
    [2, 2, body],
    [3, 2, '#1a120b'],
    [4, 2, body],
    [5, 2, body],
    [6, 2, '#1a120b'],
    [7, 2, body],
    [8, 2, body],
    [0, 3, dark],
    [1, 3, body],
    [2, 3, body],
    [3, 3, body],
    [4, 3, '#f0d27a'],
    [5, 3, '#f0d27a'],
    [6, 3, body],
    [7, 3, body],
    [8, 3, body],
    [9, 3, dark],
    [1, 4, body],
    [2, 4, dark],
    [3, 4, body],
    [4, 4, body],
    [5, 4, body],
    [6, 4, body],
    [7, 4, dark],
    [8, 4, body],
    [2, 5, body],
    [3, 5, body],
    [4, 5, dark],
    [5, 5, dark],
    [6, 5, body],
    [7, 5, body],
    [3, 6, dark],
    [6, 6, dark],
    [2, 7, dark],
    [7, 7, dark],
  ])
}

function drawMonster(ctx: CanvasRenderingContext2D, m: MonsterState, sx: number, sy: number, tile: number): void {
  if (m.role === 'boss') {
    drawBoss(ctx, m, sx, sy, tile)
  } else {
    const visual = m.radius * 2 * (m.clueVisual ? 1.12 : 1)
    const scale = Math.max(2, Math.round((tile * visual) / 8))
    const flash = m.hitFlash > 0
    const body = flash ? '#ffffff' : m.color
    const dark = flash ? '#dddddd' : shade(m.color, -45)
    const cells = speciesCells(m, body, dark, '#1a120b')
    const ox = sx - scale * 4
    const oy = sy - scale * 4
    drawBlocks(ctx, ox, oy, scale, cells)
    if (m.role === 'leader') {
      drawBlocks(ctx, sx - scale * 2, oy - scale, scale, [
        [0, 0, '#ffe08a'],
        [1, 0, '#fff4c2'],
        [2, 0, '#ffe08a'],
        [3, 0, '#fff4c2'],
        [1, 1, '#c9a227'],
        [2, 1, '#c9a227'],
      ])
    }
    if (m.clueVisual) {
      ctx.strokeStyle = '#ffe08a'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(sx, sy, tile * m.radius * 1.15, 0, Math.PI * 2)
      ctx.stroke()
    }
  }

  for (const st of m.statuses) {
    ctx.fillStyle = st.type === 'poison' ? '#6BBE45' : '#E0632F'
    ctx.fillRect(sx - 6, sy + tile * m.radius + 4, 6, 6)
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: RunState, sx: number, sy: number, tile: number): void {
  const p = state.player
  const scale = Math.max(2, Math.round(tile / 8))
  const flash = p.hitFlash > 0 || p.invulnerable > 0
  const body = flash && Math.floor(state.time * 20) % 2 === 0 ? '#ffffff' : '#e8d3b0'
  const dark = '#b08968'
  const fx = p.facingX
  const fy = p.facingY
  const ox = sx - scale * 4
  const oy = sy - scale * 4
  ctx.strokeStyle = '#1a120b'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(sx, sy, tile * 0.5, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#f6efe4'
  ctx.lineWidth = 1
  ctx.stroke()
  drawBlocks(ctx, ox, oy, scale, [
    [3, 1, body],
    [4, 1, body],
    [2, 2, body],
    [3, 2, body],
    [4, 2, body],
    [5, 2, body],
    [1, 3, body],
    [2, 3, body],
    [3, 3, dark],
    [4, 3, dark],
    [5, 3, body],
    [6, 3, body],
    [2, 4, body],
    [3, 4, body],
    [4, 4, body],
    [5, 4, body],
    [3, 5, body],
    [4, 5, body],
    [3, 2, '#2a2118'],
    [4, 2, '#2a2118'],
    [2, 6, dark],
    [5, 6, dark],
  ])

  const attach = (slot: SlotId, partId: string | null) => {
    if (!partId) return
    const part = state.data.partsById[partId]
    if (!part) return
    let ax = sx
    let ay = sy
    if (slot === 'head') {
      ax += fx * tile * 0.72
      ay += fy * tile * 0.72
    } else if (slot === 'tail') {
      ax -= fx * tile * 0.78
      ay -= fy * tile * 0.78
    } else {
      ax += -fy * tile * 0.7
      ay += fx * tile * 0.7
    }
    const ps = Math.max(2, Math.round(tile / 10))
    drawShape(ctx, ax - ps * 3.5, ay - ps * 2.5, ps, part.pixels.shape, part.pixels.color)
  }
  attach('tail', p.slots.tail)
  attach('back', p.slots.back)
  attach('head', p.slots.head)

  if (p.equipFlash > 0) {
    ctx.strokeStyle = `rgba(255, 224, 138, ${Math.min(1, p.equipFlash * 2)})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(sx, sy, tile * 1.05, 0, Math.PI * 2)
    ctx.stroke()
  }
}

function drawNest(ctx: CanvasRenderingContext2D, x: number, y: number, tile: number): void {
  const s = Math.max(3, Math.round(tile / 8))
  drawBlocks(ctx, x - s * 5, y - s * 2, s, [
    [1, 2, '#6b4a28'],
    [2, 1, '#8a6234'],
    [3, 1, '#8a6234'],
    [4, 1, '#8a6234'],
    [5, 1, '#8a6234'],
    [6, 1, '#8a6234'],
    [7, 2, '#6b4a28'],
    [0, 3, '#5a3c20'],
    [1, 3, '#7a542c'],
    [2, 3, '#c9a36a'],
    [3, 3, '#efe0b8'],
    [4, 3, '#c9a36a'],
    [5, 3, '#efe0b8'],
    [6, 3, '#7a542c'],
    [7, 3, '#5a3c20'],
    [8, 3, '#5a3c20'],
    [1, 4, '#5a3c20'],
    [2, 4, '#6b4a28'],
    [3, 4, '#6b4a28'],
    [4, 4, '#6b4a28'],
    [5, 4, '#6b4a28'],
    [6, 4, '#6b4a28'],
    [7, 4, '#5a3c20'],
  ])
}

function edgeMarker(
  ctx: CanvasRenderingContext2D,
  layout: ViewLayout,
  x: number,
  y: number,
  label: string,
  color: string,
): void {
  const p = worldToScreen(x, y, layout)
  const margin = 18
  const top = 8
  const bottom = layout.viewH - 24
  if (p.x >= margin && p.x <= layout.viewW - margin && p.y >= top && p.y <= bottom) return
  const cx = Math.max(margin, Math.min(layout.viewW - margin, p.x))
  const cy = Math.max(top + 8, Math.min(bottom, p.y))
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(cx, cy, 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#f6efe4'
  ctx.font = '10px "PingFang SC", sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(label, cx, cy - 10)
}

function drawOverhead(ctx: CanvasRenderingContext2D, state: RunState, layout: ViewLayout): void {
  for (const m of state.monsters) {
    if (!m.alive || m.role === 'boss') continue
    const c = worldToScreen(m.x, m.y, layout)
    const barW = Math.max(16, layout.tile * m.radius * 2)
    const lift = m.role === 'leader' ? 1.15 : 0.48
    const barY = c.y - layout.tile * (m.radius + lift)
    ctx.fillStyle = '#2a2118'
    ctx.fillRect(c.x - barW / 2, barY, barW, 5)
    ctx.fillStyle = '#e25555'
    ctx.fillRect(c.x - barW / 2, barY, barW * Math.max(0, m.hp / m.maxHp), 5)
  }
  for (const tel of state.telegraphs) {
    const c = worldToScreen(tel.x, tel.y, layout)
    let lx = c.x
    let ly = c.y - 18
    if (tel.kind === 'circle') ly = c.y - tel.radius * layout.tile + 16
    else if (tel.kind === 'cone') {
      lx = c.x + tel.dirX * tel.radius * layout.tile * 0.72
      ly = c.y + tel.dirY * tel.radius * layout.tile * 0.72
    } else if (tel.kind === 'line' || tel.kind === 'projectile') {
      const along = Math.max(3.1, Math.min(tel.length * 0.5, 4.2))
      lx = c.x + tel.dirX * along * layout.tile - tel.dirY * layout.tile * 0.85
      ly = c.y + tel.dirY * along * layout.tile + tel.dirX * layout.tile * 0.85
    }
    const label = `${tel.damage}`
    ctx.font = 'bold 15px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    const tw = ctx.measureText(label).width
    ctx.fillStyle = 'rgba(12, 10, 8, 0.82)'
    ctx.fillRect(lx - tw / 2 - 5, ly - 13, tw + 10, 18)
    ctx.fillStyle = '#fff4c2'
    ctx.fillText(label, lx, ly)
  }
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  state: RunState,
  layout: ViewLayout,
  overview = false,
): void {
  const { tile, viewW, viewH } = layout
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#241e18'
  ctx.fillRect(0, 0, viewW, viewH)
  for (let y = 0; y < viewH + tile; y += tile) {
    for (let x = 0; x < viewW + tile; x += tile) {
      ctx.fillStyle = ((Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0) ? '#2c241c' : '#261f18'
      ctx.fillRect(x, y, tile + 1, tile + 1)
    }
  }

  const startX = Math.floor(layout.camX - layout.originX / tile) - 1
  const endX = Math.ceil(layout.camX + (viewW - layout.originX) / tile) + 1
  const startY = Math.floor(layout.camY - layout.originY / tile) - 1
  const endY = Math.ceil(layout.camY + (viewH - layout.originY) / tile) + 1
  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const p = worldToScreen(x, y, layout)
      ctx.fillStyle = (x + y) % 2 === 0 ? '#2c241c' : '#261f18'
      ctx.fillRect(Math.round(p.x), Math.round(p.y), Math.ceil(tile) + 1, Math.ceil(tile) + 1)
    }
  }

  const wallA = worldToScreen(0, 0, layout)
  const wallB = worldToScreen(state.mapWidth, state.mapHeight, layout)
  ctx.strokeStyle = '#6a5138'
  ctx.lineWidth = Math.max(5, tile * 0.22)
  ctx.strokeRect(wallA.x, wallA.y, wallB.x - wallA.x, wallB.y - wallA.y)
  ctx.strokeStyle = '#3a2c20'
  ctx.lineWidth = 2
  ctx.strokeRect(wallA.x, wallA.y, wallB.x - wallA.x, wallB.y - wallA.y)

  for (const pack of state.packs) {
    if (pack.retreated) continue
    const c = worldToScreen(pack.x, pack.y, layout)
    if (pack.clueKind === 'nest') drawNest(ctx, c.x, c.y + tile * 0.15, tile)
    const def = state.data.monstersById[pack.monsterId]
    const onScreen = overview && c.x > 28 && c.x < layout.viewW - 28 && c.y > 16 && c.y < layout.viewH - 28
    if (onScreen) {
      const clue = pack.clue ? ' · 头目迹象' : ''
      const cleared = pack.cleared ? ' · 已清' : ''
      const label = `${def?.name ?? pack.monsterId}${clue}${cleared}`
      ctx.font = '12px "PingFang SC", sans-serif'
      ctx.textAlign = 'center'
      const ly = c.y - tile * 2.35
      const tw = ctx.measureText(label).width
      ctx.fillStyle = 'rgba(12, 10, 8, 0.72)'
      ctx.fillRect(c.x - tw / 2 - 4, ly - 12, tw + 8, 16)
      ctx.fillStyle = pack.cleared ? '#7dcea0' : pack.clue ? '#ffe08a' : '#f6efe4'
      ctx.fillText(label, c.x, ly)
    }
    edgeMarker(ctx, layout, pack.x, pack.y, def?.name ?? '', def?.color ?? '#fff')
  }

  if (state.mapIndex < state.rules.mapCount) {
    const e = worldToScreen(state.exit.x, state.exit.y, layout)
    ctx.fillStyle = state.exitOpen ? '#7dcea0' : '#5a4a3a'
    ctx.beginPath()
    ctx.arc(e.x, e.y, tile * 0.55, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f6efe4'
    ctx.font = '12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(state.exitOpen ? '走进出口' : '出口未开', e.x, e.y - tile * 0.75)
    if (state.exitOpen) edgeMarker(ctx, layout, state.exit.x, state.exit.y, '出口', '#7dcea0')
  }

  const boss = state.monsters.find((m) => m.role === 'boss' && m.alive)
  if (boss) edgeMarker(ctx, layout, boss.x, boss.y, '首领', '#e2b15a')

  for (const zone of state.zones) {
    const c = worldToScreen(zone.x, zone.y, layout)
    ctx.fillStyle = 'rgba(107, 190, 69, 0.28)'
    ctx.beginPath()
    ctx.arc(c.x, c.y, zone.radius * tile, 0, Math.PI * 2)
    ctx.fill()
  }

  for (const tel of state.telegraphs) {
    const c = worldToScreen(tel.x, tel.y, layout)
    const alpha = 0.28 + 0.4 * (1 - tel.remaining / Math.max(0.001, tel.max))
    ctx.fillStyle = `rgba(255, 80, 70, ${alpha})`
    ctx.strokeStyle = `rgba(255, 210, 120, ${0.75 + alpha})`
    ctx.lineWidth = 2
    if (tel.kind === 'circle') {
      ctx.beginPath()
      ctx.arc(c.x, c.y, tel.radius * tile, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    } else if (tel.kind === 'line' || tel.kind === 'projectile') {
      const ex = c.x + tel.dirX * tel.length * tile
      const ey = c.y + tel.dirY * tel.length * tile
      ctx.lineWidth = Math.max(5, tel.width * tile)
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
    const c = worldToScreen(shot.x, shot.y, layout)
    ctx.fillStyle = '#ffd27a'
    ctx.beginPath()
    ctx.arc(c.x, c.y, Math.max(4, shot.radius * tile), 0, Math.PI * 2)
    ctx.fill()
  }

  const ordered = [...state.monsters].filter((m) => m.alive).sort((a, b) => a.y - b.y)
  for (const monster of ordered) {
    const c = worldToScreen(monster.x, monster.y, layout)
    drawMonster(ctx, monster, c.x, c.y, tile)
  }

  const pc = worldToScreen(state.player.x, state.player.y, layout)
  if (state.player.attackTimer > state.rules.skeleton.attackInterval - 0.12) {
    const target = state.monsters
      .filter((m) => m.alive)
      .sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) - Math.hypot(b.x - state.player.x, b.y - state.player.y))[0]
    if (target && Math.hypot(target.x - state.player.x, target.y - state.player.y) <= state.rules.skeleton.attackRange + 0.4) {
      const tc = worldToScreen(target.x, target.y, layout)
      ctx.strokeStyle = 'rgba(255, 236, 180, 0.9)'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(pc.x, pc.y)
      ctx.lineTo(tc.x, tc.y)
      ctx.stroke()
    }
  }
  drawPlayer(ctx, state, pc.x, pc.y, tile)

  for (const orb of state.orbs) {
    const c = worldToScreen(orb.x, orb.y, layout)
    ctx.fillStyle = orb.color
    ctx.fillRect(c.x - 4, c.y - 4, 8, 8)
    ctx.fillStyle = '#fff6d8'
    ctx.fillRect(c.x - 2, c.y - 2, 3, 3)
  }

  for (const floater of state.floats) {
    if (floater.text.startsWith('装备 ')) continue
    const c = worldToScreen(floater.x, floater.y, layout)
    ctx.globalAlpha = Math.max(0, floater.life / 0.85)
    ctx.fillStyle = floater.color
    ctx.font = 'bold 15px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(floater.text, c.x, c.y - (0.85 - floater.life) * 22)
    ctx.globalAlpha = 1
  }

  drawOverhead(ctx, state, layout)
}

export function drawMinimap(canvas: HTMLCanvasElement, state: RunState): void {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const w = canvas.width
  const h = canvas.height
  ctx.clearRect(0, 0, w, h)
  ctx.fillStyle = '#1a1510'
  ctx.fillRect(0, 0, w, h)
  const sx = (w - 8) / state.mapWidth
  const sy = (h - 8) / state.mapHeight
  for (const pack of state.packs) {
    if (pack.retreated) continue
    const def = state.data.monstersById[pack.monsterId]
    ctx.fillStyle = pack.cleared ? '#7dcea0' : (def?.color ?? '#fff')
    ctx.beginPath()
    ctx.arc(4 + pack.x * sx, 4 + pack.y * sy, pack.clue ? 4.5 : 3.2, 0, Math.PI * 2)
    ctx.fill()
    if (pack.clue) {
      ctx.strokeStyle = '#ffe08a'
      ctx.stroke()
    }
  }
  if (state.mapIndex < state.rules.mapCount) {
    ctx.fillStyle = state.exitOpen ? '#7dcea0' : '#6a5a48'
    ctx.fillRect(2 + state.exit.x * sx, 2 + state.exit.y * sy, 5, 5)
  }
  ctx.fillStyle = '#f6efe4'
  ctx.fillRect(2 + state.player.x * sx, 2 + state.player.y * sy, 4, 4)
}

export function cameraTarget(state: RunState): { x: number; y: number } {
  return { x: state.player.x, y: state.player.y }
}

export function clampCamera(
  camX: number,
  camY: number,
  mapWidth: number,
  mapHeight: number,
  viewW: number,
  viewH: number,
  tile: number,
): { x: number; y: number } {
  const halfW = viewW / (2 * Math.max(1, tile))
  const halfH = viewH / (2 * Math.max(1, tile))
  const x = halfW * 2 >= mapWidth ? mapWidth / 2 : Math.min(mapWidth - halfW, Math.max(halfW, camX))
  const y = halfH * 2 >= mapHeight ? mapHeight / 2 : Math.min(mapHeight - halfH, Math.max(halfH, camY))
  return { x, y }
}

export function partById(data: GameData, id: string | null): PartDef | null {
  if (!id) return null
  return data.partsById[id] ?? null
}
