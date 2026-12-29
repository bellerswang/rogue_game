import { describe, expect, it } from 'vitest'
import { clampCamera } from '../render'

describe('camera clamp', () => {
  it('keeps the spawn view inside the map so the bottom of the screen is still arena', () => {
    const mapWidth = 20
    const mapHeight = 30
    const viewW = 390
    const viewH = 640
    const tile = viewW / 10.6
    const spawn = { x: 10, y: 26.2 }
    const cam = clampCamera(spawn.x, spawn.y, mapWidth, mapHeight, viewW, viewH, tile)
    const halfH = viewH / (2 * tile)
    expect(cam.y + halfH).toBeLessThanOrEqual(mapHeight + 0.05)
    expect(cam.y - halfH).toBeGreaterThanOrEqual(-0.05)
    expect(cam.x).toBeGreaterThan(0)
    expect(cam.x).toBeLessThan(mapWidth)
  })
})
