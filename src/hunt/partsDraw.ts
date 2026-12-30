import type { PartDef, SlotId, TuningDef } from './sim/types'

export interface PartPose {
  grow: number
  skill: number
}

function px(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(s)), Math.max(1, Math.round(s)))
}

function shade(hex: string, amt: number): string {
  const n = hex.replace('#', '')
  const num = Number.parseInt(n.length === 3 ? n.split('').map((c) => c + c).join('') : n, 16)
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amt))
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amt))
  const b = Math.max(0, Math.min(255, (num & 255) + amt))
  return `rgb(${r},${g},${b})`
}

function growScale(growLeft: number, duration: number): number {
  if (growLeft <= 0) return 1
  const t = 1 - growLeft / Math.max(0.001, duration)
  if (t < 0.7) return 0.15 + (t / 0.7) * 1.05
  return 1.2 - ((t - 0.7) / 0.3) * 0.2
}

function skillPhase(skillLeft: number, duration: number): number {
  if (skillLeft <= 0) return 0
  return 1 - skillLeft / Math.max(0.001, duration)
}

type Drawer = (
  ctx: CanvasRenderingContext2D,
  s: number,
  color: string,
  accent: string,
  skill: number,
) => void

function drawClaw(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, big = false, wings = false): void {
  const open = skill > 0 ? Math.sin(skill * Math.PI) : 0.15
  const dark = shade(color, -35)
  const len = big ? 7 : 5
  if (wings) {
    px(ctx, -s * 5, -s, s, '#c9b6ea')
    px(ctx, s * 4, -s, s, '#c9b6ea')
    px(ctx, -s * 6, 0, s, '#7A5AA6')
    px(ctx, s * 5, 0, s, '#7A5AA6')
    px(ctx, -s * 7, s, s, '#c9b6ea')
    px(ctx, s * 6, s, s, '#c9b6ea')
  }
  for (let i = 0; i < len; i += 1) {
    px(ctx, -s, i * s, s, i === 0 ? accent : color)
    px(ctx, 0, i * s, s, color)
  }
  const jaw = Math.round(open * 3)
  px(ctx, -s * (2 + jaw), (len - 1) * s, s, accent)
  px(ctx, s * (1 + jaw), (len - 1) * s, s, accent)
  px(ctx, -s * (3 + jaw), len * s, s, dark)
  px(ctx, s * (2 + jaw), len * s, s, dark)
  if (big) {
    px(ctx, -s * 2, s, s, accent)
    px(ctx, s, s, s, accent)
    px(ctx, -s, (len + 1) * s, s, '#fff4c2')
  }
}

function drawShell(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, spikes = false, claws = false): void {
  const flash = skill > 0 && skill < 0.45
  const fill = flash ? '#fff4c2' : color
  const brace = skill > 0 ? 1 : 0
  for (let y = 0; y < 5; y += 1) {
    for (let x = -3 - brace; x <= 3 + brace; x += 1) {
      if (Math.abs(x) + Math.abs(y - 2) > 4) continue
      px(ctx, x * s, y * s, s, y === 0 || Math.abs(x) === 3 + brace ? accent : fill)
    }
  }
  if (spikes) {
    px(ctx, -s * 3, -s, s, '#efe2c4')
    px(ctx, 0, -s * 2, s, '#efe2c4')
    px(ctx, s * 2, -s, s, '#efe2c4')
    px(ctx, -s * 4, s * 2, s, accent)
    px(ctx, s * 3, s * 2, s, accent)
  }
  if (claws) {
    px(ctx, -s * 5, s * 3, s, accent)
    px(ctx, -s * 6, s * 4, s, shade(accent, -20))
    px(ctx, s * 4, s * 3, s, accent)
    px(ctx, s * 5, s * 4, s, shade(accent, -20))
  }
}

function drawWing(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, bone = false, tongue = false): void {
  const flap = skill > 0 ? Math.sin(skill * Math.PI * 2) * 2 : Math.sin(Date.now() / 180) * 0.4
  const dark = shade(color, -30)
  for (const side of [-1, 1]) {
    for (let i = 2; i <= (bone ? 7 : 6); i += 1) {
      const y = Math.round(flap * side) 
      px(ctx, side * i * s, y * s - s, s, i === 1 ? accent : color)
      px(ctx, side * i * s, (y + 1) * s, s, dark)
      if (bone && i % 2 === 0) px(ctx, side * i * s, (y - 2) * s, s, '#f4efe4')
    }
  }
  if (tongue) {
    px(ctx, 0, s * 3, s, '#D46A8A')
    px(ctx, 0, s * 4, s, '#ffd0dc')
    px(ctx, s, s * 5, s, '#D46A8A')
  }
}

function drawTentacle(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, coil = false, tongue = false): void {
  const whip = skill > 0 ? Math.sin(skill * Math.PI * 2) * 2 : 0
  const segs = coil ? 7 : 5
  for (let i = 0; i < segs; i += 1) {
    const x = Math.round(Math.sin(i * 0.8 + whip) * (coil ? 2 : 1))
    px(ctx, x * s - s, -i * s, s, i === segs - 1 ? accent : color)
    px(ctx, x * s, -i * s, s, color)
  }
  px(ctx, -s * 2, -s, s, accent)
  px(ctx, s, -s, s, accent)
  if (tongue) {
    px(ctx, 0, s, s, '#D46A8A')
    px(ctx, 0, s * 2, s, '#ffd0dc')
    px(ctx, s, s * 3, s, '#D46A8A')
  }
}

function drawTongue(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, barbed = false): void {
  const reach = 4 + (skill > 0 ? Math.round(Math.sin(skill * Math.PI) * 5) : 0) + (barbed ? 2 : 0)
  for (let i = 0; i < reach; i += 1) {
    px(ctx, -s, -i * s, s, i === reach - 1 ? accent : color)
    px(ctx, 0, -i * s, s, color)
  }
  if (barbed) {
    px(ctx, -s * 2, -(reach - 2) * s, s, accent)
    px(ctx, s, -(reach - 2) * s, s, accent)
    px(ctx, -s * 2, -(reach - 4) * s, s, '#ffd0dc')
    px(ctx, s, -(reach - 4) * s, s, '#ffd0dc')
  }
}

const DRAWERS: Record<string, Drawer> = {
  claw: (ctx, s, c, a, k) => drawClaw(ctx, s, c, a, k),
  big_claw: (ctx, s, c, a, k) => drawClaw(ctx, s, c, a, k, true),
  wing_claw: (ctx, s, c, a, k) => drawClaw(ctx, s, c, a, k, false, true),
  shell: (ctx, s, c, a, k) => drawShell(ctx, s, c, a, k),
  spike_shell: (ctx, s, c, a, k) => drawShell(ctx, s, c, a, k, true),
  shell_claw: (ctx, s, c, a, k) => drawShell(ctx, s, c, a, k, false, true),
  wing: (ctx, s, c, a, k) => drawWing(ctx, s, c, a, k),
  bone_wing: (ctx, s, c, a, k) => drawWing(ctx, s, c, a, k, true),
  wing_tongue: (ctx, s, c, a, k) => drawWing(ctx, s, c, a, k, false, true),
  antenna: (ctx, s, c, a, k) => drawTentacle(ctx, s, c, a, k),
  coil_antenna: (ctx, s, c, a, k) => drawTentacle(ctx, s, c, a, k, true),
  tongue: (ctx, s, c, a, k) => drawTongue(ctx, s, c, a, k),
  barbed_tongue: (ctx, s, c, a, k) => drawTongue(ctx, s, c, a, k, true),
  antenna_tongue: (ctx, s, c, a, k) => drawTentacle(ctx, s, c, a, k, false, true),
}

export function drawGrownPart(
  ctx: CanvasRenderingContext2D,
  part: PartDef,
  tuning: TuningDef,
  anchorX: number,
  anchorY: number,
  facingX: number,
  facingY: number,
  tile: number,
  pose: PartPose,
): void {
  const shape = part.pixels.shape
  const look = tuning.partShapes[shape] ?? { size: 1, color: part.pixels.color, accent: part.pixels.accent ?? part.pixels.color }
  const drawer = DRAWERS[shape] ?? DRAWERS.claw!
  const grow = growScale(pose.grow, tuning.partGrowDuration)
  const skill = skillPhase(pose.skill, tuning.partSkillDuration)
  const s = Math.max(3, Math.round((tile / tuning.playerBodyPx) * look.size * grow))
  const angle = Math.atan2(facingY, facingX) + Math.PI / 2
  ctx.save()
  ctx.translate(anchorX, anchorY)
  if (part.slot === 'tail' || part.slot === 'head') ctx.rotate(angle)
  drawer(ctx, s, look.color, look.accent, skill)
  if (pose.grow > 0) {
    ctx.fillStyle = look.accent
    const burst = (1 - pose.grow / tuning.partGrowDuration) * s * 4
    ctx.fillRect(burst, -s, Math.max(2, s * 0.4), Math.max(2, s * 0.4))
    ctx.fillRect(-burst, s, Math.max(2, s * 0.35), Math.max(2, s * 0.35))
    ctx.fillRect(s, burst * 0.6, Math.max(2, s * 0.3), Math.max(2, s * 0.3))
  }
  ctx.restore()
}

export function partAnchor(
  slot: SlotId,
  cx: number,
  cy: number,
  facingX: number,
  facingY: number,
  tile: number,
): { x: number; y: number } {
  if (slot === 'head') return { x: cx + facingX * tile * 0.95, y: cy + facingY * tile * 0.95 }
  if (slot === 'tail') return { x: cx - facingX * tile * 0.95, y: cy - facingY * tile * 0.95 }
  return { x: cx, y: cy }
}
