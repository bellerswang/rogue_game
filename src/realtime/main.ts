import './style.css'
import { loadDefaultData } from './loadDefault'
import { cameraTarget, drawPartIcon, partById, renderWorld, slotLabel } from './render'
import { createRun, currentActiveSkill, requestLeave, resolvePartOffer, tick, type RunState } from './sim'
import type { SlotId } from './sim/types'

const data = loadDefaultData()
const app = document.getElementById('app')!

app.innerHTML = `
  <canvas id="view"></canvas>
  <div class="hud hidden" id="hud">
    <div class="hud-row">
      <div class="hp-wrap">
        <div class="bar"><span id="hp-bar"></span></div>
        <div class="bar shield" style="margin-top:4px"><span id="shield-bar"></span></div>
        <div class="hp-text" id="hp-text">生命</div>
      </div>
      <div class="pack-wrap" id="pack-text">怪堆 0/3</div>
      <div class="skill-wrap">
        <div class="bar cd"><span id="cd-bar"></span></div>
        <div class="skill-text" id="skill-text">短冲刺</div>
      </div>
    </div>
    <div class="essence" id="essence"></div>
    <div class="slots" id="slots"></div>
  </div>
  <button class="skill-btn hidden" id="skill-btn" type="button">技能</button>
  <button class="leave-btn hidden" id="leave-btn" type="button">离开此地</button>
  <div class="banner hidden" id="banner"></div>
  <div class="overlay" id="title">
    <div class="card">
      <h1>实时吸收</h1>
      <p>拖动摇杆移动，靠近自动攻击。清满 3 堆怪后出口打开。精华吸满可获得部位，头目掉落大能力。</p>
      <p>电脑：WASD 移动，空格释放技能。</p>
      <div class="actions"><button class="primary" id="start-btn" type="button">开始</button></div>
    </div>
  </div>
  <div class="overlay hidden" id="offer"></div>
  <div class="overlay hidden" id="end"></div>
`

const canvas = document.getElementById('view') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const skillBtn = document.getElementById('skill-btn') as HTMLButtonElement
const leaveBtn = document.getElementById('leave-btn') as HTMLButtonElement
const titleEl = document.getElementById('title')!
const offerEl = document.getElementById('offer')!
const endEl = document.getElementById('end')!
const bannerEl = document.getElementById('banner')!
const essenceEl = document.getElementById('essence')!
const slotsEl = document.getElementById('slots')!

let state: RunState | null = null
let running = false
let last = 0
let camX = data.tuning.spawn.x
let camY = data.tuning.spawn.y
let bannerTimer = 0

const keys = new Set<string>()
let skillQueued = false
const pointers = new Map<number, { x: number; y: number; role: 'move' | 'skill' }>()
let stickId: number | null = null
let stickOrigin = { x: 0, y: 0 }
let stickVec = { x: 0, y: 0 }
let skillHeld = false

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = Math.floor(window.innerWidth * dpr)
  canvas.height = Math.floor(window.innerHeight * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}
window.addEventListener('resize', resize)
resize()

function showBanner(text: string): void {
  bannerEl.textContent = text
  bannerEl.classList.remove('hidden')
  bannerTimer = 2.2
}

function startRun(): void {
  state = createRun(data)
  running = true
  last = performance.now()
  camX = state.player.x
  camY = state.player.y
  titleEl.classList.add('hidden')
  endEl.classList.add('hidden')
  offerEl.classList.add('hidden')
  document.getElementById('hud')!.classList.remove('hidden')
  skillBtn.classList.remove('hidden')
  const mapName = state.mapIndex >= data.rules.mapCount ? '首领巢穴' : `第 ${state.mapIndex + 1} 张地图`
  showBanner(`${mapName}：观察每堆怪的类型与迹象`)
}

function restart(): void {
  startRun()
}

function inputFrame() {
  let moveX = 0
  let moveY = 0
  if (keys.has('a') || keys.has('arrowleft')) moveX -= 1
  if (keys.has('d') || keys.has('arrowright')) moveX += 1
  if (keys.has('w') || keys.has('arrowup')) moveY -= 1
  if (keys.has('s') || keys.has('arrowdown')) moveY += 1
  if (stickId !== null) {
    moveX += stickVec.x
    moveY += stickVec.y
  }
  const skill = skillQueued || skillHeld || keys.has(' ') || keys.has('j')
  skillQueued = false
  return { moveX, moveY, skill }
}

function syncHud(run: RunState): void {
  const hpPct = Math.max(0, run.player.hp / run.player.maxHp)
  ;(document.getElementById('hp-bar') as HTMLSpanElement).style.width = `${hpPct * 100}%`
  const shieldCap = Math.max(
    1,
    run.player.shield,
    ...run.data.parts.filter((part) => part.effect.type === 'shield').map((part) => part.effect.amount ?? 0),
  )
  ;(document.getElementById('shield-bar') as HTMLSpanElement).style.width = `${Math.min(100, (run.player.shield / shieldCap) * 100)}%`
  document.getElementById('hp-text')!.textContent =
    `生命 ${run.player.hp}/${run.player.maxHp}` + (run.player.shield > 0 ? `  护盾 ${run.player.shield}` : '')

  const packNeed = run.rules.packsToClear
  document.getElementById('pack-text')!.textContent =
    run.mapIndex >= run.rules.mapCount ? '首领战' : `怪堆 ${run.packsCleared}/${packNeed}`

  const skill = currentActiveSkill(run)
  const cdMax = Math.max(0.001, run.player.skillCooldownMax)
  const ready = 1 - run.player.skillCooldown / cdMax
  ;(document.getElementById('cd-bar') as HTMLSpanElement).style.width = `${Math.max(0, Math.min(1, ready)) * 100}%`
  document.getElementById('skill-text')!.textContent =
    run.player.skillCooldown > 0 ? `${skill.name} ${run.player.skillCooldown.toFixed(1)}s` : skill.name
  skillBtn.textContent = skill.name
  skillBtn.style.opacity = run.player.skillCooldown > 0 || run.paused ? '0.55' : '1'

  essenceEl.innerHTML = run.data.monsters
    .map((m) => {
      const n = run.essence[m.id] ?? 0
      const pct = Math.min(100, (n / run.rules.essenceThreshold) * 100)
      return `<div class="ess"><b>${m.name}</b><div class="bar"><span style="width:${pct}%;background:${m.color}"></span></div>${n}/${run.rules.essenceThreshold}</div>`
    })
    .join('')

  slotsEl.innerHTML = (['head', 'back', 'tail'] as SlotId[])
    .map((slot) => {
      const id = run.player.slots[slot]
      const part = partById(run.data, id)
      return `<div class="slot"><small>${slotLabel(slot)}</small>${part ? part.name : '空'}</div>`
    })
    .join('')

  leaveBtn.classList.toggle('hidden', !(run.exitOpen && run.mapIndex < run.rules.mapCount && run.phase === 'play'))
}

function showOffer(run: RunState): void {
  if (!run.pendingOffer) {
    offerEl.classList.add('hidden')
    return
  }
  const part = run.data.partsById[run.pendingOffer.partId]!
  const currentId = run.player.slots[part.slot]
  const current = partById(run.data, currentId)
  offerEl.classList.remove('hidden')
  offerEl.innerHTML = `
    <div class="card">
      <h2>获得部位：${part.name}</h2>
      <p>${part.desc}</p>
      <div class="compare">
        <div class="part-box">
          <h3>新部位 · ${slotLabel(part.slot)}</h3>
          <canvas class="swatch" id="new-part" width="42" height="42"></canvas>
          <div>${part.name}</div>
          <p>${part.kind === 'active' ? '主动' : '被动'} · ${part.tier === 'big' ? '大能力' : '小能力'}</p>
        </div>
        <div class="part-box">
          <h3>将替换 · ${slotLabel(part.slot)}</h3>
          <canvas class="swatch" id="old-part" width="42" height="42"></canvas>
          <div>${current ? current.name : '空槽'}</div>
          <p>${current ? current.desc : '当前该槽没有部位'}</p>
        </div>
      </div>
      <div class="actions">
        <button class="primary" id="equip-btn" type="button">装上</button>
        <button class="ghost" id="discard-btn" type="button">放弃</button>
      </div>
    </div>
  `
  drawPartIcon(document.getElementById('new-part') as HTMLCanvasElement, part)
  drawPartIcon(document.getElementById('old-part') as HTMLCanvasElement, current)
  document.getElementById('equip-btn')!.onclick = () => {
    if (!state) return
    state = resolvePartOffer(state, 'equip')
    showOffer(state)
    syncHud(state)
  }
  document.getElementById('discard-btn')!.onclick = () => {
    if (!state) return
    state = resolvePartOffer(state, 'discard')
    showOffer(state)
    syncHud(state)
  }
}

function showEnd(run: RunState): void {
  offerEl.classList.add('hidden')
  endEl.classList.remove('hidden')
  const win = run.phase === 'victory'
  endEl.innerHTML = `
    <div class="card">
      <h2>${win ? '胜利' : '本局结束'}</h2>
      <p>${win ? '聚合巢主已被击败。' : '骨架倒下了。可以立即重新开始。'}</p>
      <div class="actions"><button class="primary" id="restart-btn" type="button">立即重开</button></div>
    </div>
  `
  document.getElementById('restart-btn')!.onclick = () => restart()
}

function drawStick(): void {
  if (stickId === null) return
  ctx.save()
  ctx.strokeStyle = 'rgba(246,239,228,0.55)'
  ctx.fillStyle = 'rgba(246,239,228,0.18)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(stickOrigin.x, stickOrigin.y, data.tuning.joystickRadiusPx, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(
    stickOrigin.x + stickVec.x * data.tuning.joystickRadiusPx,
    stickOrigin.y + stickVec.y * data.tuning.joystickRadiusPx,
    22,
    0,
    Math.PI * 2,
  )
  ctx.fillStyle = 'rgba(246,239,228,0.7)'
  ctx.fill()
  ctx.restore()
}

function frame(now: number): void {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
  last = now
  const w = window.innerWidth
  const h = window.innerHeight

  if (running && state) {
    const prevMap = state.mapIndex
    const prevOffer = state.pendingOffer?.partId ?? null
    if (state.phase === 'play') {
      state = tick(state, dt, inputFrame())
    }
    if (state.mapIndex !== prevMap) {
      const mapName = state.mapIndex >= data.rules.mapCount ? '首领巢穴' : `第 ${state.mapIndex + 1} 张地图`
      showBanner(`${mapName}：观察每堆怪的类型与迹象`)
    }
    if ((state.pendingOffer?.partId ?? null) !== prevOffer) showOffer(state)
    if (state.phase === 'defeat' || state.phase === 'victory') showEnd(state)

    const target = cameraTarget(state)
    const tile = Math.max(18, Math.min(w, h) / data.tuning.viewTiles)
    const halfW = w / tile / 2
    const halfH = h / tile / 2
    const clampCam = (value: number, half: number, size: number) => {
      if (size <= half * 2) return size / 2
      return Math.max(half, Math.min(size - half, value))
    }
    const lerp = 1 - Math.exp(-data.tuning.cameraLerp * dt)
    camX += (clampCam(target.x, halfW, state.mapWidth) - camX) * lerp
    camY += (clampCam(target.y, halfH, state.mapHeight) - camY) * lerp
    renderWorld(ctx, state, camX, camY, w, h)
    if (state.phase === 'play') drawStick()
    syncHud(state)
    if (bannerTimer > 0) {
      bannerTimer -= dt
      if (bannerTimer <= 0) bannerEl.classList.add('hidden')
    }
  } else {
    ctx.fillStyle = '#120f0c'
    ctx.fillRect(0, 0, w, h)
  }

  ;(window as unknown as { __realtime?: unknown }).__realtime = {
    getState: () => state,
    start: startRun,
    restart,
    equip: () => {
      if (state?.pendingOffer) {
        state = resolvePartOffer(state, 'equip')
        showOffer(state)
        syncHud(state)
      }
    },
    discard: () => {
      if (state?.pendingOffer) {
        state = resolvePartOffer(state, 'discard')
        showOffer(state)
        syncHud(state)
      }
    },
    leave: () => {
      if (state) state = requestLeave(state)
    },
    setMove: (x: number, y: number) => {
      stickId = 1
      stickVec = { x, y }
    },
    skill: () => {
      skillQueued = true
    },
  }
}
requestAnimationFrame(frame)

document.getElementById('start-btn')!.onclick = () => startRun()

leaveBtn.onclick = () => {
  if (state) state = requestLeave(state)
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  keys.add(k)
  if (k === ' ' || k === 'j') {
    e.preventDefault()
    skillQueued = true
  }
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase())
})

function onPointerDown(e: PointerEvent): void {
  if (!running || !state || state.phase !== 'play') return
  const target = e.target as HTMLElement
  if (target.closest('#skill-btn')) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, role: 'skill' })
    skillHeld = true
    skillQueued = true
    try {
      skillBtn.setPointerCapture(e.pointerId)
    } catch {
      /* synthetic events in tests may not own a pointer */
    }
    return
  }
  if (target.closest('button') || target.closest('.overlay') || target.closest('.hud')) return
  if (stickId === null) {
    stickId = e.pointerId
    stickOrigin = { x: e.clientX, y: e.clientY }
    stickVec = { x: 0, y: 0 }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, role: 'move' })
    try {
      canvas.setPointerCapture(e.pointerId)
    } catch {
      /* synthetic events in tests may not own a pointer */
    }
  }
}

function onPointerMove(e: PointerEvent): void {
  if (stickId !== e.pointerId) return
  const dx = e.clientX - stickOrigin.x
  const dy = e.clientY - stickOrigin.y
  const max = data.tuning.joystickRadiusPx
  const mag = Math.hypot(dx, dy)
  if (mag < max * data.tuning.joystickDeadzone) {
    stickVec = { x: 0, y: 0 }
    return
  }
  const clamped = Math.min(1, mag / max)
  stickVec = { x: (dx / mag) * clamped, y: (dy / mag) * clamped }
}

function onPointerUp(e: PointerEvent): void {
  const rec = pointers.get(e.pointerId)
  pointers.delete(e.pointerId)
  if (rec?.role === 'skill') skillHeld = false
  if (stickId === e.pointerId) {
    stickId = null
    stickVec = { x: 0, y: 0 }
  }
}

window.addEventListener('pointerdown', onPointerDown)
window.addEventListener('pointermove', onPointerMove)
window.addEventListener('pointerup', onPointerUp)
window.addEventListener('pointercancel', onPointerUp)

document.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault()
  },
  { passive: false },
)
document.addEventListener('gesturestart', (e) => e.preventDefault())
