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

function plot(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, size = 1): void {
  px(ctx, x * s, y * s, s * size, color)
}

function drawJaw(
  ctx: CanvasRenderingContext2D,
  s: number,
  side: number,
  open: number,
  color: string,
  accent: string,
  dark: string,
  big: boolean,
): void {
  const segs = big ? 9 : 7
  const reach = (big ? 5.4 : 4.2) + open * (big ? 2.4 : 1.8)
  const curl = 2.6 - open * 2.1
  for (let i = 0; i < segs; i += 1) {
    const t = i / (segs - 1)
    const out = 1.15 + Math.sin(t * Math.PI * 0.92) * reach
    const back = t > 0.52 ? ((t - 0.52) / 0.48) * curl * reach * 0.42 : 0
    const x = side * (out - back)
    const y = 2.6 + t * (big ? 6.4 : 5.2)
    const thick = t < 0.18 ? 1.7 : t > 0.82 ? 1.05 : 1.35
    plot(ctx, x - thick * 0.45, y, s, t > 0.86 ? accent : color, thick)
    plot(ctx, x - side * 0.55, y + 0.15, s, dark, 0.7)
    if (i === segs - 1) {
      plot(ctx, x - 0.35, y + 0.85, s, accent, 1.05)
      plot(ctx, x + side * 0.15, y + 1.55, s, '#fff4c2', 0.7)
    }
  }
}

function drawClaw(
  ctx: CanvasRenderingContext2D,
  s: number,
  color: string,
  accent: string,
  skill: number,
  big = false,
  wings = false,
): void {
  const open = skill > 0 ? 0.18 + Math.sin(skill * Math.PI) * 0.82 : 0.16
  const dark = shade(color, -42)
  const mid = shade(color, 18)
  if (wings) {
    ctx.save()
    ctx.translate(0, -s * 1.4)
    drawWing(ctx, s * 0.92, '#7A5AA6', '#c9b6ea', skill)
    ctx.restore()
  }
  const segs = big ? 4 : 3
  for (let i = 0; i < segs; i += 1) {
    plot(ctx, -1.35, i * 0.95, s, i === 0 ? mid : color, 1.35)
    plot(ctx, 0.05, i * 0.95, s, dark, 1.25)
    if (big && i === 1) {
      plot(ctx, -2.15, i * 0.95, s, accent, 0.8)
      plot(ctx, 1.35, i * 0.95, s, accent, 0.8)
    }
  }
  plot(ctx, -1.7, segs * 0.95, s, mid, 1.5)
  plot(ctx, 0.2, segs * 0.95, s, color, 1.5)
  drawJaw(ctx, s, -1, open, color, accent, dark, big)
  drawJaw(ctx, s, 1, open, color, accent, dark, big)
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
    drawJaw(ctx, s * 0.72, -1, skill > 0 ? 0.85 : 0.2, accent, '#f0d7a2', shade(accent, -30), false)
    drawJaw(ctx, s * 0.72, 1, skill > 0 ? 0.85 : 0.2, accent, '#f0d7a2', shade(accent, -30), false)
  }
}

function drawWing(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, bone = false, tongue = false): void {
  const flap = skill > 0 ? Math.sin(skill * Math.PI) * 0.95 : 0.08
  const dark = shade(color, -38)
  const membrane = shade(color, 22)
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    ctx.translate(s * 1.6, -s * 2.4)
    ctx.rotate(-0.18 - flap)
    ctx.fillStyle = membrane
    ctx.beginPath()
    ctx.moveTo(0, s * 0.4)
    ctx.lineTo(s * 4.2, -s * 3.6)
    ctx.lineTo(s * 8.6, -s * 4.4)
    ctx.lineTo(s * 10.4, -s * 2.2)
    ctx.lineTo(s * 8.8, -s * 0.4)
    ctx.lineTo(s * 10.8, s * 1.1)
    ctx.lineTo(s * 8.2, s * 1.6)
    ctx.lineTo(s * 9.0, s * 3.5)
    ctx.lineTo(s * 6.2, s * 2.4)
    ctx.lineTo(s * 6.6, s * 4.2)
    ctx.lineTo(s * 3.4, s * 2.6)
    ctx.lineTo(s * 0.4, s * 1.8)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.moveTo(s * 0.6, s * 0.5)
    ctx.lineTo(s * 4.4, -s * 2.6)
    ctx.lineTo(s * 8.0, -s * 3.2)
    ctx.lineTo(s * 7.2, -s * 0.2)
    ctx.lineTo(s * 8.4, s * 1.4)
    ctx.lineTo(s * 5.4, s * 1.8)
    ctx.lineTo(s * 2.2, s * 1.6)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = dark
    ctx.lineWidth = Math.max(1.4, s * 0.38)
    ctx.beginPath()
    ctx.moveTo(s * 0.4, s * 0.3)
    ctx.lineTo(s * 9.6, -s * 2.6)
    ctx.moveTo(s * 1.2, s * 0.7)
    ctx.lineTo(s * 9.4, s * 0.8)
    ctx.moveTo(s * 1.1, s * 1.2)
    ctx.lineTo(s * 7.8, s * 3.2)
    ctx.stroke()
    ctx.fillStyle = accent
    ctx.fillRect(s * 9.4, -s * 2.6, s * 0.9, s * 0.9)
    ctx.fillRect(s * 9.8, s * 0.7, s * 0.8, s * 0.8)
    ctx.fillRect(s * 8.0, s * 3.1, s * 0.8, s * 0.8)
    if (bone) {
      ctx.fillStyle = '#f4efe4'
      ctx.fillRect(s * 3.0, -s * 0.6, s * 0.8, s * 2.4)
      ctx.fillRect(s * 5.0, s * 0.1, s * 0.8, s * 2.0)
    }
    ctx.restore()
  }
  if (tongue) {
    px(ctx, -s * 0.5, s * 2.2, s, '#D46A8A')
    px(ctx, -s * 0.5, s * 3.4, s, '#ffd0dc')
    px(ctx, s * 0.6, s * 4.4, s, '#D46A8A')
  }
}

function drawTentacle(ctx: CanvasRenderingContext2D, s: number, color: string, accent: string, skill: number, coil = false, tongue = false): void {
  const whip = skill > 0 ? Math.sin(skill * Math.PI) * 1.6 : 0
  if (!coil) {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i += 1) {
        const x = side * (0.7 + i * 0.35) + whip * side * 0.2
        plot(ctx, x - 0.45, -i * 1.05, s, i === 3 ? accent : color, 1.05)
      }
      plot(ctx, side * 1.7 - 0.3, -4.3, s, accent, 0.9)
    }
    plot(ctx, -0.5, 0.2, s, shade(color, -20), 1.1)
  } else {
    const dark = shade(color, -28)
    plot(ctx, -1.5, 0.15, s, dark, 1.5)
    plot(ctx, 0.15, 0.15, s, color, 1.5)
    for (let i = 0; i < 12; i += 1) {
      const ang = i * 0.85 + whip * 0.4
      const x = Math.cos(ang) * 1.85
      const y = -0.7 - i * 0.78
      plot(ctx, x - 0.6, y, s, i % 2 === 0 ? color : dark, 1.35)
      plot(ctx, x + 0.15, y + 0.15, s, i % 3 === 0 ? accent : color, 0.7)
    }
    plot(ctx, Math.cos(12 * 0.85) * 1.85 - 0.4, -0.7 - 12 * 0.78, s, accent, 1.15)
  }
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
  wing_claw: (ctx, s, c, a, k) => drawClaw(ctx, s, c, a, k, true, true),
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
  if (slot === 'head') return { x: cx + facingX * tile * 1.35, y: cy + facingY * tile * 1.35 }
  if (slot === 'tail') return { x: cx - facingX * tile * 1.28, y: cy - facingY * tile * 1.28 }
  return { x: cx, y: cy - tile * 0.08 }
}
