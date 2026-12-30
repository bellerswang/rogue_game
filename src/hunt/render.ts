import type { GameData, PartDef, PreyState, RunState, SlotId } from './sim/types'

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

export function partById(data: GameData, id: string | null): PartDef | null {
  if (!id) return null
  return data.partsById[id] ?? null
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

function partCells(shape: string, color: string): Array<[number, number, string]> {
  const dark = shade(color, -40)
  const light = shade(color, 35)
  const map: Record<string, Array<[number, number, string]>> = {
    claw: [
      [1, 0, light], [4, 0, light],
      [0, 1, color], [1, 1, color], [4, 1, color], [5, 1, color],
      [1, 2, dark], [2, 2, color], [3, 2, color], [4, 2, dark],
      [2, 3, color], [3, 3, color],
    ],
    spike_claw: [
      [0, 0, '#fff4c2'], [5, 0, '#fff4c2'],
      [1, 0, light], [4, 0, light],
      [0, 1, color], [1, 1, light], [2, 1, color], [3, 1, color], [4, 1, light], [5, 1, color],
      [0, 2, dark], [1, 2, color], [2, 2, dark], [3, 2, dark], [4, 2, color], [5, 2, dark],
      [1, 3, color], [2, 3, color], [3, 3, color], [4, 3, color],
      [2, 4, dark], [3, 4, dark],
    ],
    dome: [
      [2, 0, light], [3, 0, light],
      [1, 1, color], [2, 1, light], [3, 1, color], [4, 1, color],
      [0, 2, dark], [1, 2, color], [2, 2, color], [3, 2, color], [4, 2, color], [5, 2, dark],
      [1, 3, dark], [2, 3, color], [3, 3, color], [4, 3, dark],
    ],
    spike_dome: [
      [1, 0, '#ffe08a'], [4, 0, '#ffe08a'],
      [2, 0, light], [3, 0, light],
      [0, 1, color], [1, 1, light], [2, 1, color], [3, 1, color], [4, 1, light], [5, 1, color],
      [0, 2, dark], [1, 2, color], [2, 2, dark], [3, 2, dark], [4, 2, color], [5, 2, dark],
      [1, 3, color], [4, 3, color],
      [0, 4, dark], [5, 4, dark],
    ],
    wing: [
      [0, 2, color], [1, 1, light], [1, 2, color], [2, 0, color], [2, 1, light],
      [3, 1, color], [4, 2, color], [5, 3, color], [3, 3, dark], [2, 3, color],
    ],
    torn_wing: [
      [0, 1, '#fff4c2'], [0, 3, color], [1, 0, light], [1, 2, color], [1, 4, dark],
      [2, 1, light], [2, 3, color], [3, 0, color], [3, 2, dark], [4, 1, color],
      [5, 2, color], [6, 4, dark], [4, 3, color], [3, 4, dark],
    ],
    antenna: [
      [1, 0, light], [4, 0, light],
      [1, 1, color], [4, 1, color],
      [2, 2, color], [3, 2, color],
      [2, 3, dark], [3, 3, dark],
    ],
    wild_antenna: [
      [0, 0, '#e8fff6'], [5, 0, '#e8fff6'],
      [1, 0, light], [4, 0, light],
      [0, 1, color], [1, 1, color], [4, 1, color], [5, 1, color],
      [1, 2, color], [2, 2, light], [3, 2, light], [4, 2, color],
      [2, 3, color], [3, 3, color],
      [1, 4, dark], [4, 4, dark],
    ],
    tongue: [
      [2, 0, light], [3, 0, color],
      [2, 1, color], [3, 1, light],
      [2, 2, color], [3, 2, color],
      [1, 3, dark], [2, 3, color], [3, 3, color], [4, 3, dark],
    ],
    barbed_tongue: [
      [1, 0, '#ffd0dc'], [4, 0, '#ffd0dc'],
      [2, 0, light], [3, 0, color],
      [2, 1, color], [3, 1, light],
      [1, 2, dark], [2, 2, color], [3, 2, color], [4, 2, dark],
      [2, 3, color], [3, 3, color],
      [0, 4, dark], [5, 4, dark], [2, 4, color], [3, 4, color],
    ],
    dive_claw: [
      [0, 1, '#9b7ad4'], [1, 0, '#c9a0ff'], [5, 0, '#c9a0ff'], [6, 1, '#9b7ad4'],
      [1, 1, color], [2, 1, light], [3, 1, light], [4, 1, color],
      [0, 2, color], [1, 2, color], [5, 2, color], [6, 2, color],
      [2, 2, dark], [3, 2, dark],
      [2, 3, color], [3, 3, color], [1, 4, dark], [4, 4, dark],
    ],
    glide_shell: [
      [0, 2, '#9b7ad4'], [6, 2, '#9b7ad4'],
      [1, 1, light], [2, 0, light], [3, 0, light], [4, 1, light],
      [1, 2, color], [2, 2, color], [3, 2, color], [4, 2, color], [5, 2, color],
      [2, 3, dark], [3, 3, dark], [0, 3, '#7A5AA6'], [6, 3, '#7A5AA6'],
    ],
    sense_tongue: [
      [0, 0, '#6ad0a8'], [5, 0, '#6ad0a8'],
      [1, 1, color], [4, 1, color],
      [2, 1, light], [3, 1, light],
      [2, 2, color], [3, 2, color],
      [1, 3, dark], [2, 3, color], [3, 3, color], [4, 3, dark],
      [2, 4, '#e07070'], [3, 4, '#e07070'],
    ],
  }
  const alias: Record<string, string> = {
    shell: 'dome',
    big_claw: 'spike_claw',
    spike_shell: 'spike_dome',
    bone_wing: 'torn_wing',
    coil_antenna: 'wild_antenna',
    wing_claw: 'dive_claw',
    antenna_tongue: 'sense_tongue',
    shell_claw: 'glide_shell',
    wing_tongue: 'torn_wing',
  }
  return map[shape] ?? map[alias[shape] ?? ''] ?? map.claw!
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
  const scale = part.category === 'base' ? 7 : 8
  const layers = part.pixels.layers.length ? part.pixels.layers : [part.pixels.shape]
  layers.forEach((layer, index) => {
    drawShape(ctx, 6 + index * 4, 6 - index * 3, scale, layer, index === 0 ? part.pixels.color : (part.pixels.accent ?? part.pixels.color))
  })
}

function worldToScreen(x: number, y: number, layout: ViewLayout): { x: number; y: number } {
  return {
    x: (x - layout.camX) * layout.tile + layout.originX,
    y: (y - layout.camY) * layout.tile + layout.originY,
  }
}

export function clampCamera(
  camX: number,
  camY: number,
  mapW: number,
  mapH: number,
  viewW: number,
  viewH: number,
  tile: number,
): { x: number; y: number } {
  const halfW = viewW / (2 * tile)
  const halfH = viewH / (2 * tile)
  return {
    x: mapW <= halfW * 2 ? mapW / 2 : clamp(camX, halfW, mapW - halfW),
    y: mapH <= halfH * 2 ? mapH / 2 : clamp(camY, halfH, mapH - halfH),
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function cameraTarget(state: RunState): { x: number; y: number } {
  const prey = focusPrey(state)
  if (!prey) return { x: state.player.x, y: state.player.y }
  const w = state.data.tuning.cameraFocusPreyWeight
  return {
    x: state.player.x * (1 - w) + prey.x * w,
    y: state.player.y * (1 - w) + prey.y * w,
  }
}

export function focusPrey(state: RunState): PreyState | null {
  const live = state.prey.filter((prey) => prey.alive && !prey.devoured)
  const aggro = live.filter((prey) => prey.aggro || prey.statuses.downed > 0)

  const pool = aggro.length ? aggro : live
  let best: PreyState | null = null
  let bestD = Infinity
  for (const prey of pool) {
    const d = Math.hypot(prey.x - state.player.x, prey.y - state.player.y)
    if (d < bestD) {
      best = prey
      bestD = d
    }
  }
  return best
}

function drawArena(ctx: CanvasRenderingContext2D, state: RunState, layout: ViewLayout): void {
  const { tile } = layout
  ctx.fillStyle = '#1a1510'
  ctx.fillRect(0, 0, layout.viewW, layout.viewH)
  const origin = worldToScreen(0, 0, layout)
  ctx.fillStyle = '#2a2218'
  ctx.fillRect(origin.x, origin.y, state.rules.arena.width * tile, state.rules.arena.height * tile)
  ctx.strokeStyle = '#5a4630'
  ctx.lineWidth = 3
  ctx.strokeRect(origin.x, origin.y, state.rules.arena.width * tile, state.rules.arena.height * tile)
  ctx.strokeStyle = 'rgba(90,70,48,0.35)'
  ctx.lineWidth = 1
  for (let x = 0; x <= state.rules.arena.width; x += 2) {
    const a = worldToScreen(x, 0, layout)
    const b = worldToScreen(x, state.rules.arena.height, layout)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
  for (let y = 0; y <= state.rules.arena.height; y += 2) {
    const a = worldToScreen(0, y, layout)
    const b = worldToScreen(state.rules.arena.width, y, layout)
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
}

function drawTelegraph(ctx: CanvasRenderingContext2D, state: RunState, layout: ViewLayout): void {
  for (const tel of state.telegraphs) {
    const t = 1 - tel.remaining / Math.max(0.001, tel.max)
    const alpha = state.data.tuning.telegraphFillAlpha + t * 0.25
    ctx.save()
    ctx.fillStyle = `rgba(226, 85, 85, ${Math.min(0.22, alpha)})`
    ctx.strokeStyle = `rgba(255, 210, 120, ${0.55 + t * 0.4})`
    ctx.lineWidth = 2
    if (tel.kind === 'circle' || tel.kind === 'dive') {
      const c = worldToScreen(tel.x, tel.y, layout)
      ctx.beginPath()
      ctx.arc(c.x, c.y, tel.radius * layout.tile, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    } else if (tel.kind === 'cone') {
      const c = worldToScreen(tel.x, tel.y, layout)
      const ang = Math.atan2(tel.dirY, tel.dirX)
      const half = ((tel.angle / 2) * Math.PI) / 180
      ctx.beginPath()
      ctx.moveTo(c.x, c.y)
      ctx.arc(c.x, c.y, tel.radius * layout.tile, ang - half, ang + half)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else if (tel.kind === 'flash') {
      const c = worldToScreen(tel.x, tel.y, layout)
      ctx.beginPath()
      ctx.arc(c.x, c.y, Math.max(18, tel.radius * layout.tile * 0.55), 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    } else {
      const nx = -tel.dirY
      const ny = tel.dirX
      const half = Math.max(0.28, tel.width / 2)
      const a1 = worldToScreen(tel.x + nx * half, tel.y + ny * half, layout)
      const a2 = worldToScreen(tel.x - nx * half, tel.y - ny * half, layout)
      const b1 = worldToScreen(tel.x + tel.dirX * tel.length + nx * half, tel.y + tel.dirY * tel.length + ny * half, layout)
      const b2 = worldToScreen(tel.x + tel.dirX * tel.length - nx * half, tel.y + tel.dirY * tel.length - ny * half, layout)
      ctx.beginPath()
      ctx.moveTo(a1.x, a1.y)
      ctx.lineTo(b1.x, b1.y)
      ctx.lineTo(b2.x, b2.y)
      ctx.lineTo(a2.x, a2.y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    const labelAt = worldToScreen(tel.x, tel.y, layout)
    ctx.font = 'bold 13px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#fff4c2'
    ctx.fillText(tel.name, labelAt.x, labelAt.y - layout.tile * 1.15)
    ctx.restore()
  }
}

function preyCells(prey: PreyState, body: string, dark: string, eye: string): Array<[number, number, string]> {
  const plate = shade(prey.color, 55)
  const horn = '#efe2c4'
  if (prey.defId === 'iron_beetle') {
    const windup = prey.cycle === 'windup'
    return [
      [4, 0, horn], [7, 0, horn],
      [3, 1, horn], [5, 1, plate], [6, 1, plate], [8, 1, horn],
      [2, 2, dark], [3, 2, plate], [4, 2, plate], [5, 2, '#fff4c2'], [6, 2, plate], [7, 2, plate], [8, 2, plate], [9, 2, dark],
      [1, 3, dark], [2, 3, body], [3, 3, plate], [4, 3, eye], [5, 3, plate], [6, 3, plate], [7, 3, eye], [8, 3, plate], [9, 3, body], [10, 3, dark],
      [1, 4, body], [2, 4, body], [3, 4, plate], [4, 4, plate], [5, 4, plate], [6, 4, plate], [7, 4, plate], [8, 4, body], [9, 4, body], [10, 4, body],
      [2, 5, body], [3, 5, body], [4, 5, dark], [5, 5, body], [6, 5, body], [7, 5, dark], [8, 5, body], [9, 5, body],
      [3, 6, dark], [4, 6, body], [5, 6, body], [6, 6, body], [7, 6, body], [8, 6, dark],
      [4, 7, dark], [7, 7, dark],
      ...(windup ? ([[2, 1, horn], [9, 1, horn]] as Array<[number, number, string]>) : []),
    ]
  }
  if (prey.defId === 'night_bat') {
    const flap = prey.cycle === 'windup' || prey.statuses.airborne > 0
    return [
      [1, flap ? 1 : 2, body], [2, 1, body], [2, 2, dark], [3, 2, body],
      [4, 2, body], [5, 2, body], [6, 2, body], [7, 2, body],
      [8, 1, body], [9, flap ? 1 : 2, body], [8, 2, dark], [9, 3, body],
      [4, 1, dark], [7, 1, dark],
      [4, 3, body], [5, 3, body], [6, 3, body], [7, 3, body],
      [5, 2, eye], [6, 2, eye],
      [5, 4, dark], [6, 4, dark],
      [4, 5, body], [7, 5, body],
    ]
  }
  if (prey.defId === 'chameleon') {
    return [
      [8, 1, body], [9, 1, eye], [10, 2, '#e07070'],
      [6, 2, body], [7, 2, body], [8, 2, body], [9, 2, body],
      [3, 3, body], [4, 3, body], [5, 3, body], [6, 3, shade(prey.color, 30)], [7, 3, body], [8, 3, body], [9, 3, body],
      [1, 4, dark], [2, 4, body], [3, 4, body], [4, 4, body], [5, 4, body], [6, 4, body], [7, 4, body], [8, 4, dark],
      [0, 5, dark], [1, 5, body], [2, 5, dark], [4, 5, body], [5, 5, body], [7, 5, dark],
      [0, 6, dark], [3, 6, dark], [6, 6, dark],
    ]
  }
  return [
    [4, 0, '#ffe08a'], [5, 0, '#fff4c2'], [6, 0, '#ffe08a'], [7, 0, '#fff4c2'],
    [3, 1, dark], [4, 1, body], [5, 1, body], [6, 1, body], [7, 1, body], [8, 1, dark],
    [2, 2, body], [3, 2, plate], [4, 2, eye], [5, 2, body], [6, 2, body], [7, 2, eye], [8, 2, plate], [9, 2, body],
    [1, 3, body], [2, 3, body], [3, 3, plate], [4, 3, plate], [5, 3, body], [6, 3, body], [7, 3, plate], [8, 3, plate], [9, 3, body], [10, 3, body],
    [2, 4, body], [3, 4, dark], [4, 4, body], [5, 4, body], [6, 4, body], [7, 4, body], [8, 4, dark], [9, 4, body],
    [3, 5, body], [4, 5, body], [5, 5, dark], [6, 5, dark], [7, 5, body], [8, 5, body],
    [4, 6, dark], [7, 6, dark],
  ]
}

function drawPrey(ctx: CanvasRenderingContext2D, state: RunState, prey: PreyState, layout: ViewLayout): void {
  if (!prey.alive || prey.devoured) return
  const hidden = prey.statuses.invisible > 0 && !prey.revealed
  const revealed = prey.revealed
  for (const print of prey.footprints) {
    const p = worldToScreen(print.x, print.y, layout)
    ctx.fillStyle = `rgba(180, 220, 190, ${state.data.tuning.footprintAlpha * (print.life / state.data.tuning.footprintLife)})`
    ctx.beginPath()
    ctx.ellipse(p.x, p.y + 6, 7, 4, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  const lift = prey.statuses.airborne > 0 ? layout.tile * 0.85 : 0
  const c = worldToScreen(prey.x, prey.y, layout)
  if (prey.statuses.airborne > 0) {
    ctx.fillStyle = `rgba(0,0,0,${0.28 * state.data.tuning.airShadowScale})`
    ctx.beginPath()
    ctx.ellipse(c.x, c.y + 10, layout.tile * 0.45, layout.tile * 0.18, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  const scale = Math.max(3, Math.round((layout.tile * Math.max(1.15, prey.radius * 2.1)) / 8))
  const flash = prey.hitFlash > 0
  const body = flash ? '#ffffff' : prey.color
  const dark = flash ? '#dddddd' : shade(prey.color, -45)
  const face = Math.atan2(prey.facingY, prey.facingX) + Math.PI / 2
  ctx.save()
  if (hidden) ctx.globalAlpha = 0.12
  else if (revealed) ctx.globalAlpha = 0.85
  ctx.translate(c.x, c.y - lift)
  if (prey.statuses.downed > 0 || prey.statuses.flipped > 0) ctx.rotate(Math.PI)
  else ctx.rotate(face)
  if (prey.cycle === 'windup') ctx.translate(0, -Math.sin(state.time * 18) * 3)
  drawBlocks(ctx, -scale * 5.5, -scale * 4.2, scale, preyCells(prey, body, dark, '#1a120b'))
  ctx.restore()

  if (prey.cycle === 'recovery' || prey.statuses.staggered > 0) {
    ctx.strokeStyle = `rgba(255, 224, 138, ${state.data.tuning.punishGlow})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(c.x, c.y - lift, layout.tile * (prey.radius + 0.35), 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#ffe08a'
    ctx.font = 'bold 12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('破绽', c.x, c.y - lift - layout.tile * (prey.radius + 1.7))
  }

  if (preyDefArmor(state, prey) && prey.statuses.flipped <= 0) {
    ctx.strokeStyle = '#d0c0a0'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(c.x, c.y - lift, layout.tile * (prey.radius + 0.12), Math.PI * 0.15, Math.PI * 0.85)
    ctx.stroke()
  }

  if (prey.statuses.airborne > 0) {
    ctx.fillStyle = '#9ecbff'
    ctx.font = 'bold 12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('空中', c.x + 22, c.y - lift - layout.tile * (prey.radius + 1.2))
  }
  if (revealed) {
    ctx.strokeStyle = '#6ad0a8'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(c.x, c.y - lift, layout.tile * (prey.radius + 0.28), 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#6ad0a8'
    ctx.font = 'bold 12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('弱点', c.x + 16, c.y - lift)
  }

  const barW = Math.max(56, layout.tile * prey.radius * 2.6)
  const barY = c.y - lift - layout.tile * (prey.radius + 1.25)
  ctx.fillStyle = '#2a2118'
  ctx.fillRect(c.x - barW / 2, barY, barW, 7)
  ctx.fillStyle = '#e25555'
  ctx.fillRect(c.x - barW / 2, barY, barW * Math.max(0, prey.hp / prey.maxHp), 7)
  ctx.fillStyle = '#2a2118'
  ctx.fillRect(c.x - barW / 2, barY + 9, barW, 7)
  ctx.fillStyle = prey.break >= prey.breakMax ? '#ffe08a' : '#7ec8e3'
  ctx.fillRect(c.x - barW / 2, barY + 9, barW * Math.max(0, prey.break / prey.breakMax), 7)

  if (prey.statuses.downed > 0) {
    ctx.fillStyle = '#ffe08a'
    ctx.font = 'bold 13px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('可吞噬', c.x, barY - 8)
  } else if (canShowFlipHint(state, prey)) {
    ctx.fillStyle = '#ffb347'
    ctx.font = 'bold 12px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('可掀翻', c.x, barY - 8)
  }
}

function preyDefArmor(state: RunState, prey: PreyState): boolean {
  return Boolean(state.data.preyById[prey.defId]?.traits.frontArmor)
}

function canShowFlipHint(state: RunState, prey: PreyState): boolean {
  const limit = state.data.preyById[prey.defId]?.traits.flipLimit
  if (!limit || !preyDefArmor(state, prey) || prey.statuses.flipped > 0) return false
  if (prey.cycle === 'recovery' && limit.allowedPhases.includes('recovery')) return true
  return prey.statuses.downed > 0 && prey.knockdownFromBreak && limit.allowedPhases.includes('breakDown')
}

function drawPlayer(ctx: CanvasRenderingContext2D, state: RunState, layout: ViewLayout): void {
  const p = state.player
  const lift = p.airborne > 0 ? layout.tile * 0.55 : 0
  const c = worldToScreen(p.x, p.y, layout)
  if (p.airborne > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'
    ctx.beginPath()
    ctx.ellipse(c.x, c.y + 8, layout.tile * 0.35, layout.tile * 0.14, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  const scale = Math.max(4, Math.round(layout.tile / 5.2))
  const flash = p.invulnerable > 0 && Math.floor(state.time * 20) % 2 === 0
  const body = p.hitFlash > 0 ? '#fff6ea' : flash ? '#ffffff' : '#e8d3b0'
  const dark = '#b08968'
  ctx.strokeStyle = '#1a120b'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.ellipse(c.x, c.y - lift, scale * 5.2, scale * 5.6, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#f6efe4'
  ctx.lineWidth = 1.5
  ctx.stroke()
  const ox = c.x - scale * 4
  const oy = c.y - lift - scale * 4.2
  drawBlocks(ctx, ox, oy, scale, [
    [3, 0, body], [4, 0, body],
    [2, 1, body], [3, 1, body], [4, 1, body], [5, 1, body],
    [1, 2, body], [2, 2, body], [3, 2, '#2a2118'], [4, 2, '#2a2118'], [5, 2, body], [6, 2, body],
    [1, 3, body], [2, 3, body], [3, 3, dark], [4, 3, dark], [5, 3, body], [6, 3, body],
    [2, 4, body], [3, 4, body], [4, 4, body], [5, 4, body],
    [2, 5, body], [3, 5, body], [4, 5, body], [5, 5, body],
    [3, 6, body], [4, 6, body],
    [2, 7, dark], [5, 7, dark],
  ])

  const attach = (slot: SlotId, partId: string | null) => {
    if (!partId) return
    const part = state.data.partsById[partId]
    if (!part) return
    let ax = c.x
    let ay = c.y - lift
    const reach = layout.tile * (part.category === 'base' ? 0.95 : 1.08)
    if (slot === 'head') {
      ax += p.facingX * reach
      ay += p.facingY * reach
    } else if (slot === 'tail') {
      ax -= p.facingX * reach
      ay -= p.facingY * reach
    } else {
      ax += -p.facingY * reach * 0.85
      ay += p.facingX * reach * 0.85
    }
    const scaleMul = part.category === 'base' ? 1 : part.category === 'mutation' ? 1.35 : 1.5
    const ps = Math.max(3, Math.round((layout.tile / 11) * scaleMul))
    if (part.category !== 'base') {
      ctx.fillStyle = part.category === 'fusion' ? 'rgba(255, 224, 138, 0.28)' : 'rgba(255, 122, 212, 0.26)'
      ctx.beginPath()
      ctx.arc(ax, ay, ps * 4.2, 0, Math.PI * 2)
      ctx.fill()
      const spark = part.category === 'fusion' ? '#ffe08a' : '#ff9ae0'
      ctx.fillStyle = spark
      ctx.fillRect(ax + ps * 2.4, ay - ps * 2.2, Math.max(2, ps * 0.45), Math.max(2, ps * 0.45))
      ctx.fillRect(ax - ps * 2.8, ay + ps * 1.6, Math.max(2, ps * 0.4), Math.max(2, ps * 0.4))
    }
    const layers = part.pixels.layers.length ? part.pixels.layers : [part.pixels.shape]
    layers.forEach((layer, index) => {
      drawShape(
        ctx,
        ax - ps * 3.2 + index * ps * 1.1,
        ay - ps * 2.4 - index * ps * 0.7,
        ps,
        layer,
        index === 0 ? part.pixels.color : (part.pixels.accent ?? part.pixels.color),
      )
    })
  }
  attach('tail', p.slots.tail)
  attach('back', p.slots.back)
  attach('head', p.slots.head)

  if (p.guardTimer > 0) {
    ctx.strokeStyle = '#d0c0a0'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(c.x, c.y - lift, layout.tile * 0.7, 0, Math.PI * 2)
    ctx.stroke()
  }
}

export function renderWorld(ctx: CanvasRenderingContext2D, state: RunState, layout: ViewLayout): void {
  ctx.imageSmoothingEnabled = false
  drawArena(ctx, state, layout)
  drawTelegraph(ctx, state, layout)
  const ordered = [...state.prey].sort((a, b) => a.y - b.y)
  for (const prey of ordered) drawPrey(ctx, state, prey, layout)
  drawPlayer(ctx, state, layout)
  for (const floater of state.floats) {
    const p = worldToScreen(floater.x, floater.y, layout)
    ctx.globalAlpha = Math.max(0, floater.life / state.data.tuning.floatLife)
    ctx.fillStyle = floater.color
    ctx.font = 'bold 13px "PingFang SC", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(floater.text, p.x, p.y - (1 - floater.life) * 16)
    ctx.globalAlpha = 1
  }
}
