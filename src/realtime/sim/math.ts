export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(ax - bx, ay - by)
}

export function len(x: number, y: number): number {
  return Math.hypot(x, y)
}

export function norm(x: number, y: number): { x: number; y: number } {
  const l = Math.hypot(x, y)
  if (l < 1e-8) return { x: 1, y: 0 }
  return { x: x / l, y: y / l }
}

export function rotate(x: number, y: number, deg: number): { x: number; y: number } {
  const r = (deg * Math.PI) / 180
  const c = Math.cos(r)
  const s = Math.sin(r)
  return { x: x * c - y * s, y: x * s + y * c }
}

export function angleBetween(ax: number, ay: number, bx: number, by: number): number {
  const d = norm(ax, ay)
  const e = norm(bx, by)
  const dot = clamp(d.x * e.x + d.y * e.y, -1, 1)
  return (Math.acos(dot) * 180) / Math.PI
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax
  const aby = by - ay
  const apx = px - ax
  const apy = py - ay
  const ab2 = abx * abx + aby * aby
  const t = ab2 < 1e-8 ? 0 : clamp((apx * abx + apy * aby) / ab2, 0, 1)
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t))
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a += 0x6d2b79f5
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
