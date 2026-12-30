import './style.css'
import { loadDefaultData } from './loadDefault'
import { recapContent } from './configAdapter'
import { cameraTarget, clampCamera, drawPartIcon, drawRecapCreature, partById, renderWorld, slotLabel, type BodyAnim, type ViewLayout } from './render'
import { chooseStartPart, createRun, openStartChoice, resolvePartOffer, tick, type RunState } from './sim'
import type { InputFrame, SlotId } from './sim/types'

const data = loadDefaultData()
const app = document.getElementById('app')!
const debugParams = new URLSearchParams(location.search)
const debugBoss = debugParams.get('debug') === 'boss'
const debugBody = debugParams.get('debug') === 'body'
const debugCombat = debugParams.get('debug') === 'combat'

app.innerHTML = `
  <div class="hud hidden" id="hud">
    <div class="hud-row">
      <div class="hp-wrap">
        <div class="bar"><span id="hp-bar"></span></div>
        <div class="hp-text" id="hp-text">生命</div>
      </div>
      <div class="meta-wrap" id="meta-text">猎物 0/3</div>
    </div>
    <div class="slots" id="slots"></div>
  </div>
  <canvas id="view"></canvas>
  <div class="controls hidden" id="controls">
    <div class="stick-zone" id="stick-zone"><span>移动</span></div>
    <div class="btn-col">
      <div class="skills">
        <button type="button" id="skill-head">头技</button>
        <button type="button" id="skill-back">背技</button>
        <button type="button" id="skill-tail">尾技</button>
      </div>
      <div class="bigs">
        <button type="button" class="attack" id="btn-attack">普攻</button>
        <button type="button" class="dodge" id="btn-dodge">闪避</button>
        <button type="button" class="devour" id="btn-devour">吞噬</button>
      </div>
    </div>
  </div>
  <div class="banner hidden" id="banner"></div>
  <div class="overlay" id="title">
    <div class="card">
      <h1>狩猎决斗</h1>
      <p>一对一读招：看蓄力、闪避、打破绽。三只猎物都吞噬后迎战首领。部位会改变打法。</p>
      <p>电脑：WASD 移动，J 普攻，空格闪避，U/I/O 头背尾技能，E 吞噬。</p>
      <p>手机：左摇杆移动，右侧普攻 / 闪避 / 吞噬，上方三个部位技能。</p>
      <div class="actions"><button class="primary" id="start-btn" type="button">开始狩猎</button></div>
    </div>
  </div>
  <div class="overlay hidden" id="reveal"></div>
  <div class="overlay hidden" id="offer"></div>
  <div class="overlay hidden" id="end"></div>
`

const canvas = document.getElementById('view') as HTMLCanvasElement
const ctx = canvas.getContext('2d')!
const titleEl = document.getElementById('title')!
const revealEl = document.getElementById('reveal')!
const offerEl = document.getElementById('offer')!
const endEl = document.getElementById('end')!
const bannerEl = document.getElementById('banner')!
const hudEl = document.getElementById('hud')!
const controlsEl = document.getElementById('controls')!
const slotsEl = document.getElementById('slots')!
const stickZone = document.getElementById('stick-zone')!

let state: RunState | null = null
let running = false
let last = 0
let camX = data.tuning.playerSpawn.x
let camY = data.tuning.playerSpawn.y
let bannerTimer = 0
let offerLock = false
const bodyAnim: BodyAnim = {
  grow: { head: 0, back: 0, tail: 0 },
  skill: { head: 0, back: 0, tail: 0 },
}
let prevSlots: Record<SlotId, string | null> = { head: null, back: null, tail: null }
let prevCooldowns: Record<SlotId, number> = { head: 0, back: 0, tail: 0 }

const keys = new Set<string>()
const queued = { attack: false, dodge: false, devour: false, skillHead: false, skillBack: false, skillTail: false }
const pointers = new Map<number, { role: 'move' | 'button' }>()
let stickId: number | null = null
let stickOrigin = { x: 0, y: 0 }
let stickVec = { x: 0, y: 0 }

function resize(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const rect = canvas.getBoundingClientRect()
  canvas.width = Math.floor(Math.max(1, rect.width) * dpr)
  canvas.height = Math.floor(Math.max(1, rect.height) * dpr)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}
window.addEventListener('resize', resize)
resize()

function resetStick(): void {
  stickId = null
  stickVec = { x: 0, y: 0 }
  pointers.clear()
}

function showBanner(text: string): void {
  bannerEl.textContent = text
  bannerEl.classList.remove('hidden')
  bannerTimer = data.tuning.bannerDuration
}

function startRun(): void {
  const bodyParts = debugParams.get('parts')
  const staged =
    bodyParts === '1' ? ['tentacle'] :
    bodyParts === '3' ? ['long_tentacle', 'wings', 'giant_pincer'] :
    bodyParts === 'fused' ? ['dive_grab'] :
    bodyParts === 'compare' ? ['tentacle'] :
    bodyParts === 'mutated' ? ['long_tentacle'] :
    bodyParts === '0' ? [] :
    null
  state = createRun(
    data,
    debugBoss
      ? { startAt: 'boss', grantParts: ['pincer', 'wings', 'tentacle'], seed: 1 }
      : staged
        ? { seed: 1, grantParts: staged }
        : debugCombat
          ? { seed: 1 }
          : { seed: Date.now() },
  )
  running = true
  last = performance.now()
  camX = state.player.x
  camY = state.player.y
  titleEl.classList.add('hidden')
  endEl.classList.add('hidden')
  offerEl.classList.add('hidden')
  revealEl.classList.add('hidden')
  hudEl.classList.remove('hidden')
  controlsEl.classList.remove('hidden')
  resetStick()
  resize()
  const skipStartPick = Boolean(debugBoss || debugBody || debugCombat || staged)
  if (!skipStartPick && state) {
    state = openStartChoice(state)
    showStartPick(state)
  }
  if (debugBoss) showBanner('调试：已进入首领战')
  if (debugBody && state) {
    for (const prey of state.prey) {
      prey.alive = false
      prey.devoured = true
    }
    showBanner('调试：部位展示')
  }
  prevSlots = { ...state.player.slots }
  prevCooldowns = { ...state.player.skillCooldowns }
  const pose = debugParams.get('pose')
  if (pose === 'skill') {
    bodyAnim.skill.head = data.tuning.partSkillDuration * 0.5
    bodyAnim.skill.back = data.tuning.partSkillDuration * 0.5
    bodyAnim.skill.tail = data.tuning.partSkillDuration * 0.5
  }
  if (pose === 'grow') {
    bodyAnim.grow.head = data.tuning.partGrowDuration * 0.72
    bodyAnim.grow.back = data.tuning.partGrowDuration * 0.72
    bodyAnim.grow.tail = data.tuning.partGrowDuration * 0.72
  }
}

function inputFrame(): InputFrame {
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
  const frame: InputFrame = {
    moveX,
    moveY,
    attack: queued.attack || keys.has('j'),
    dodge: queued.dodge,
    devour: queued.devour || keys.has('e'),
    skillHead: queued.skillHead || keys.has('u'),
    skillBack: queued.skillBack || keys.has('i'),
    skillTail: queued.skillTail || keys.has('o'),
  }
  queued.attack = false
  queued.dodge = false
  queued.devour = false
  queued.skillHead = false
  queued.skillBack = false
  queued.skillTail = false
  return frame
}

function layoutFor(run: RunState): ViewLayout {
  const rect = canvas.getBoundingClientRect()
  const w = rect.width
  const h = rect.height
  const tile = Math.max(22, w / data.tuning.viewTiles)
  const cam = clampCamera(camX, camY, run.rules.arena.width, run.rules.arena.height, w, h, tile)
  return { camX: cam.x, camY: cam.y, viewW: w, viewH: h, originX: w / 2, originY: h / 2, tile }
}

function skillName(run: RunState, slot: SlotId, fallback: string): string {
  const part = partById(run.data, run.player.slots[slot])
  if (!part) return fallback
  const cd = run.player.skillCooldowns[slot]
  return cd > 0 ? `${part.name} ${cd.toFixed(1)}` : part.name
}

function syncHud(run: RunState): void {
  const hpPct = Math.max(0, run.player.hp / run.player.maxHp)
  ;(document.getElementById('hp-bar') as HTMLSpanElement).style.width = `${hpPct * 100}%`
  document.getElementById('hp-text')!.textContent = `生命 ${Math.ceil(run.player.hp)}/${run.player.maxHp}`
  const left = run.prey.filter((prey) => prey.role === 'prey' && !prey.devoured).length
  document.getElementById('meta-text')!.textContent = run.bossSpawned ? '首领战' : `猎物 ${3 - left}/3`
  slotsEl.innerHTML = (['head', 'back', 'tail'] as SlotId[])
    .map((slot) => {
      const part = partById(run.data, run.player.slots[slot])
      return `<div class="slot"><small>${slotLabel(slot)}</small><span>${part ? part.name : '空'}</span></div>`
    })
    .join('')
  ;(document.getElementById('skill-head') as HTMLButtonElement).textContent = skillName(run, 'head', '头技')
  ;(document.getElementById('skill-back') as HTMLButtonElement).textContent = skillName(run, 'back', '背技')
  ;(document.getElementById('skill-tail') as HTMLButtonElement).textContent = skillName(run, 'tail', '尾技')
}

function outcomeLabel(outcome: string): string {
  if (outcome === 'mutation') return '变异'
  if (outcome === 'fusion') return '融合'
  return '正常'
}

function showReveal(run: RunState): void {
  if (run.phase !== 'reveal' || !run.pendingReveal) {
    revealEl.classList.add('hidden')
    return
  }
  resetStick()
  const part = run.data.partsById[run.pendingReveal.partId]
  revealEl.classList.remove('hidden')
  revealEl.innerHTML = `
    <div class="card">
      <h2>吸收盲盒</h2>
      <div class="reveal-grade">${run.pendingReveal.grade}</div>
      <div class="reveal-outcome">${outcomeLabel(run.pendingReveal.outcome)}</div>
      <p style="text-align:center">${part ? part.name : ''}</p>
      <canvas class="swatch" id="reveal-part" width="64" height="64" style="display:block;margin:8px auto"></canvas>
    </div>
  `
  drawPartIcon(document.getElementById('reveal-part') as HTMLCanvasElement, part ?? null)
}

function showOffer(run: RunState): void {
  if (!run.pendingOffer) {
    offerEl.classList.add('hidden')
    offerLock = false
    return
  }
  resetStick()
  offerLock = true
  const part = run.data.partsById[run.pendingOffer.partId]!
  const current = partById(run.data, run.player.slots[part.slot])
  offerEl.classList.remove('hidden')
  revealEl.classList.add('hidden')
  offerEl.innerHTML = `
    <div class="card">
      <h2>获得部位：${part.name}</h2>
      <p>评级 ${run.pendingOffer.grade} · ${outcomeLabel(run.pendingOffer.outcome)}</p>
      <div class="compare">
        <div class="part-box">
          <h3>新部位 · ${slotLabel(part.slot)}</h3>
          <canvas class="swatch" id="new-part" width="64" height="64"></canvas>
          <div>${part.name}${part.category === 'mutation' ? ' · 变异' : part.category === 'fusion' ? ' · 融合' : ''}</div>
          <p>${part.kind === 'active' ? '主动' : '被动'} · ${part.desc}</p>
        </div>
        <div class="part-box">
          <h3>${current ? '将替换' : '当前空槽'} · ${slotLabel(part.slot)}</h3>
          <canvas class="swatch" id="old-part" width="64" height="64"></canvas>
          <div>${current ? current.name : '空槽'}</div>
          <p>${current ? current.desc : '当前该槽没有部位'}</p>
        </div>
      </div>
      <div class="actions">
        <button id="equip-btn" type="button">${current ? '替换' : '装上'}</button>
        <button class="ghost" id="discard-btn" type="button">放弃</button>
      </div>
    </div>
  `
  drawPartIcon(document.getElementById('new-part') as HTMLCanvasElement, part)
  drawPartIcon(document.getElementById('old-part') as HTMLCanvasElement, current)
  window.setTimeout(() => {
    offerLock = false
  }, 280)
  document.getElementById('equip-btn')!.onclick = () => {
    if (!state || offerLock || !state.pendingOffer) return
    state = resolvePartOffer(state, 'equip')
    if (state.notice) showBanner(state.notice)
    showOffer(state)
    syncHud(state)
    if (state.phase === 'victory' || state.phase === 'defeat') showEnd(state)
  }
  document.getElementById('discard-btn')!.onclick = () => {
    if (!state || offerLock) return
    state = resolvePartOffer(state, 'discard')
    if (state.notice) showBanner(state.notice)
    showOffer(state)
    syncHud(state)
    if (state.phase === 'victory' || state.phase === 'defeat') showEnd(state)
  }
}

function showStartPick(run: RunState): void {
  if (run.phase !== 'startPick') {
    revealEl.classList.add('hidden')
    return
  }
  resetStick()
  revealEl.classList.remove('hidden')
  const revealing = run.revealLeft > 0
  if (revealing) {
    revealEl.innerHTML = `
      <div class="card">
        <h2>开局盲盒</h2>
        <div class="reveal-grade">?</div>
        <div class="reveal-outcome">选出一个起始部位</div>
      </div>
    `
    return
  }
  revealEl.innerHTML = `
    <div class="card">
      <h2>选择起始部位</h2>
      <div class="start-picks">
        ${run.startChoices
          .map((id) => {
            const part = run.data.partsById[id]
            return `<button type="button" class="start-pick" data-part="${id}">
              <canvas class="swatch" data-icon="${id}" width="64" height="64"></canvas>
              <span>${part?.name ?? id}</span>
            </button>`
          })
          .join('')}
      </div>
    </div>
  `
  for (const canvasEl of revealEl.querySelectorAll('canvas[data-icon]')) {
    const id = (canvasEl as HTMLCanvasElement).dataset.icon ?? ''
    drawPartIcon(canvasEl as HTMLCanvasElement, run.data.partsById[id] ?? null)
  }
  for (const button of revealEl.querySelectorAll('button[data-part]')) {
    ;(button as HTMLButtonElement).onclick = () => {
      if (!state || state.phase !== 'startPick') return
      const id = (button as HTMLButtonElement).dataset.part
      if (!id) return
      state = chooseStartPart(state, id)
      revealEl.classList.add('hidden')
      if (state.notice) showBanner(state.notice)
      syncHud(state)
    }
  }
}

function showEnd(run: RunState): void {
  resetStick()
  offerEl.classList.add('hidden')
  revealEl.classList.add('hidden')
  endEl.classList.remove('hidden')
  const win = run.phase === 'victory'
  const recap = recapContent(run)
  endEl.innerHTML = `
    <div class="card">
      <h2>${win ? '狩猎完成' : '本局结束'}</h2>
      <canvas id="recap-creature" class="recap-creature"></canvas>
      <div class="recap-slots">
        ${recap.slots.map((slot) => `<div><small>${slot.label}</small><span>${slot.name}</span></div>`).join('')}
      </div>
      <div class="actions"><button id="restart-btn" type="button">再来一局</button></div>
    </div>
  `
  const recapCanvas = document.getElementById('recap-creature') as HTMLCanvasElement
  recapCanvas.style.width = `${run.data.tuning.recapCanvas}px`
  recapCanvas.style.height = `${run.data.tuning.recapCanvas}px`
  drawRecapCreature(recapCanvas, run)
  document.getElementById('restart-btn')!.onclick = () => startRun()
}

function drawStick(): void {
  if (stickId === null) return
  const rect = canvas.getBoundingClientRect()
  const zone = stickZone.getBoundingClientRect()
  const ox = stickOrigin.x
  const oy = stickOrigin.y - rect.top
  void zone
  ctx.save()
  ctx.strokeStyle = 'rgba(246,239,228,0.55)'
  ctx.fillStyle = 'rgba(246,239,228,0.18)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(ox, oy, data.tuning.joystickRadiusPx, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(ox + stickVec.x * data.tuning.joystickRadiusPx, oy + stickVec.y * data.tuning.joystickRadiusPx, 20, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(246,239,228,0.7)'
  ctx.fill()
  ctx.restore()
}

function frame(now: number): void {
  requestAnimationFrame(frame)
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
  last = now
  const rect = canvas.getBoundingClientRect()
  const w = rect.width
  const h = rect.height

  if (running && state) {
    const prevPhase = state.phase
    const prevNotice = state.noticeSeq
    const prevOffer = state.pendingOffer?.partId ?? null
    if (state.phase === 'play' || state.phase === 'reveal') {
      state = tick(state, dt, state.phase === 'play' ? inputFrame() : undefined)
    }
    if (state.phase === 'startPick' && state.revealLeft > 0) {
      const wasRevealing = state.revealLeft > 0
      state.revealLeft = Math.max(0, state.revealLeft - dt)
      if (wasRevealing && state.revealLeft <= 0) showStartPick(state)
    }
    if (state.notice && state.noticeSeq !== prevNotice) showBanner(state.notice)
    if (state.phase === 'reveal' && prevPhase !== 'reveal') showReveal(state)
    if (state.phase === 'reveal') showReveal(state)
    if ((state.pendingOffer?.partId ?? null) !== prevOffer || (state.phase === 'offer' && prevPhase !== 'offer')) showOffer(state)
    if ((state.phase === 'defeat' || state.phase === 'victory') && prevPhase === 'play') showEnd(state)
    if (state.phase === 'defeat' && prevPhase !== 'defeat') showEnd(state)

    const target = cameraTarget(state)
    const lerp = 1 - Math.exp(-data.tuning.cameraLerp * dt)
    camX += (target.x - camX) * lerp
    camY += (target.y - camY) * lerp
    const tile = Math.max(22, w / data.tuning.viewTiles)
    const clamped = clampCamera(camX, camY, state.rules.arena.width, state.rules.arena.height, w, h, tile)
    camX = clamped.x
    camY = clamped.y
    for (const slot of ['head', 'back', 'tail'] as SlotId[]) {
      if (state.player.slots[slot] && state.player.slots[slot] !== prevSlots[slot]) {
        bodyAnim.grow[slot] = data.tuning.partGrowDuration
      }
      if (state.player.skillCooldowns[slot] > prevCooldowns[slot] + 0.05) {
        bodyAnim.skill[slot] = data.tuning.partSkillDuration
      }
      if (!debugParams.get('pose')) {
        bodyAnim.grow[slot] = Math.max(0, bodyAnim.grow[slot] - dt)
        bodyAnim.skill[slot] = Math.max(0, bodyAnim.skill[slot] - dt)
      }
      prevSlots[slot] = state.player.slots[slot]
      prevCooldowns[slot] = state.player.skillCooldowns[slot]
    }
    renderWorld(ctx, state, layoutFor(state), bodyAnim)
    if (state.phase === 'play') drawStick()
    syncHud(state)
    if (bannerTimer > 0) {
      bannerTimer -= dt
      if (bannerTimer <= 0) bannerEl.classList.add('hidden')
    }
  } else {
    ctx.fillStyle = '#120f0c'
    ctx.fillRect(0, 0, Math.max(1, w), Math.max(1, h))
  }

  ;(window as unknown as { __hunt?: unknown }).__hunt = {
    getState: () => state,
    start: startRun,
    tick: (seconds: number, input?: Partial<InputFrame>) => {
      if (!state) return
      state = tick(state, seconds, {
        moveX: 0,
        moveY: 0,
        attack: false,
        dodge: false,
        devour: false,
        skillHead: false,
        skillBack: false,
        skillTail: false,
        ...input,
      })
    },
    equip: () => {
      if (state?.pendingOffer) {
        offerLock = false
        state = resolvePartOffer(state, 'equip')
        showOffer(state)
      }
    },
    discard: () => {
      if (state?.pendingOffer) {
        offerLock = false
        state = resolvePartOffer(state, 'discard')
        showOffer(state)
      }
    },
  }
}
requestAnimationFrame(frame)

document.getElementById('start-btn')!.onclick = () => startRun()

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase()
  keys.add(k)
  if (k === 'j') {
    e.preventDefault()
    queued.attack = true
  }
  if (k === ' ') {
    e.preventDefault()
    queued.dodge = true
  }
  if (k === 'e') queued.devour = true
  if (k === 'u') queued.skillHead = true
  if (k === 'i') queued.skillBack = true
  if (k === 'o') queued.skillTail = true
})
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.toLowerCase())
})

function bindButton(id: string, key: keyof typeof queued): void {
  const el = document.getElementById(id)!
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault()
    e.stopPropagation()
    pointers.set(e.pointerId, { role: 'button' })
    queued[key] = true
    el.classList.add('pressed')
    if (key === 'attack' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(18)
    }
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* synthetic events may not own a pointer */
    }
  })
  const clearPress = () => el.classList.remove('pressed')
  el.addEventListener('pointerup', clearPress)
  el.addEventListener('pointercancel', clearPress)
  el.addEventListener('pointerleave', clearPress)
}
bindButton('btn-attack', 'attack')
bindButton('btn-dodge', 'dodge')
bindButton('btn-devour', 'devour')
bindButton('skill-head', 'skillHead')
bindButton('skill-back', 'skillBack')
bindButton('skill-tail', 'skillTail')

function onPointerDown(e: PointerEvent): void {
  if (!running || !state || state.phase !== 'play') return
  const target = e.target as HTMLElement
  if (target.closest('button') || target.closest('.overlay')) return
  if (stickId === null && (target.closest('#stick-zone') || target.closest('#view') || target.closest('#controls'))) {
    if (target.closest('#view') && e.clientX > window.innerWidth * 0.45) return
    stickId = e.pointerId
    stickOrigin = { x: e.clientX, y: e.clientY }
    stickVec = { x: 0, y: 0 }
    pointers.set(e.pointerId, { role: 'move' })
    try {
      ;(target.closest('#stick-zone') ?? canvas).setPointerCapture(e.pointerId)
    } catch {
      /* synthetic events may not own a pointer */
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
  pointers.delete(e.pointerId)
  if (stickId === e.pointerId) {
    stickId = null
    stickVec = { x: 0, y: 0 }
  }
}

window.addEventListener('pointerdown', onPointerDown)
window.addEventListener('pointermove', onPointerMove)
window.addEventListener('pointerup', onPointerUp)
window.addEventListener('pointercancel', onPointerUp)

document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false })
document.addEventListener('gesturestart', (e) => e.preventDefault())
