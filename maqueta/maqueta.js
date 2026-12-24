'use strict'
// Maqueta visual: enseña aspecto y disposición. No guarda nada y no es el código de la app.
const $ = (s) => document.querySelector(s)
const BW = 1800, BH = 1050
const RED = '#c4242c', BLUE = '#2f6690', YELLOW = '#f5d65b', PINK = '#f0a3ac', AQUA = '#9fd0cf', GREEN = '#bcd58a'
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const boards = {
  caso: {
    material: 'corcho',
    start: [900, 330],
    pieces: [
      { id: 'faro', type: 'photo', scene: 'faro', x: 900, y: 392, w: 350, r: -1.2, text: 'El faro, una semana antes' },
      { id: 'duda', type: 'note', big: true, x: 842, y: 66, ox: 146, w: 330, r: 1.4, c: YELLOW, text: '¿Quién apagó el faro la noche del 14?' },
      { id: 'diario', type: 'clip', x: 474, y: 70, ox: 194, w: 420, r: -2 },
      { id: 'barco', type: 'photo', scene: 'barco', x: 446, y: 500, ox: 146, w: 330, r: 2.4, text: 'El «Aurora», al amanecer' },
      { id: 'horas', type: 'card', x: 590, y: 690, w: 270, r: -2.2, title: 'Noche del 14', lines: ['21:40 última luz', '22:05 entra niebla', '22:50 encalla'] },
      { id: 'escalera', type: 'photo', scene: 'escalera', x: 1262, y: 84, w: 226, ratio: 1, r: 2.6, text: '117 peldaños' },
      { id: 'lente', type: 'photo', scene: 'lente', x: 1590, y: 70, w: 250, ratio: 1, r: -2, text: 'La lente, intacta' },
      { id: 'mapa', type: 'photo', bare: true, scene: 'mapa', x: 1530, y: 480, w: 440, ratio: 0.82, r: 1.2 },
      { id: 'aceite', type: 'note', x: 1190, y: 520, w: 210, r: -3, c: PINK, text: 'El aceite se pidió en febrero. ¿Llegó?' },
      { id: 'hija', type: 'note', x: 968, y: 800, w: 230, r: 2, c: AQUA, text: 'Hablar con la hija del farero' },
      { id: 'libro', type: 'card', x: 1170, y: 812, ox: -112, w: 270, r: 1.6, title: 'Libro de guardia', lines: ['Falta la hoja', 'del día 14'] },
    ],
    threads: [
      ['duda', 'faro'], ['diario', 'barco', RED, 'misma noche'], ['barco', 'horas'], ['horas', 'faro'],
      ['faro', 'escalera'], ['escalera', 'lente'], ['faro', 'aceite'], ['aceite', 'mapa', BLUE, 'ruta del aceite'],
      ['hija', 'libro'], ['horas', 'hija'],
    ],
  },
  mood: {
    material: 'papel',
    start: [860, 300],
    pieces: [
      { id: 'salinas', type: 'photo', bare: true, scene: 'salinas', x: 420, y: 60, w: 600, ratio: 0.68, r: -0.8, tape: true },
      { id: 'oxido', type: 'photo', bare: true, scene: 'oxido', x: 900, y: 118, w: 380, ratio: 1.3, r: 1.4, tape: true },
      { id: 'foco', type: 'photo', bare: true, scene: 'foco', x: 1420, y: 62, w: 580, ratio: 0.62, r: 0.6, tape: true },
      { id: 'olas', type: 'photo', bare: true, scene: 'olas', x: 262, y: 520, w: 370, ratio: 1.18, r: 1.6, tape: true },
      { id: 'tela', type: 'photo', bare: true, scene: 'tela', x: 620, y: 548, w: 300, ratio: 1.25, r: -2.4 },
      { id: 'chapa', type: 'photo', bare: true, scene: 'chapa', x: 1590, y: 478, w: 320, ratio: 1.4, r: -1.2, tape: true },
      { id: 's1', type: 'swatch', x: 900, y: 690, w: 136, r: -2, c: '#b5532f', text: 'Óxido' },
      { id: 's2', type: 'swatch', x: 1044, y: 702, w: 136, r: 1.5, c: '#e9d9cc', text: 'Sal' },
      { id: 's3', type: 'swatch', x: 1188, y: 688, w: 136, r: -1, c: '#d79b92', text: 'Salina' },
      { id: 's4', type: 'swatch', x: 1332, y: 700, w: 136, r: 2.2, c: '#1d454c', text: 'Fondo' },
      { id: 'idea', type: 'note', x: 1240, y: 476, w: 300, r: -1.6, c: '#f3efe4', text: 'Que la luz entre siempre de lado, como a última hora' },
      { id: 'telon', type: 'note', x: 640, y: 830, w: 190, r: 3, c: GREEN, text: 'Lino crudo para el telón' },
    ],
    threads: [],
  },
}

const view = $('#view'), board = $('#board'), over = $('#over'), canvas = $('#threads'), tools = $('#tools')
const ctx = canvas.getContext('2d')
const cam = { x: 0, y: 0, z: 1 }
let name = 'caso', pieces = [], threads = [], selected = null, linking = false, linkFrom = null
let dirty = true, count = 0
const custom = {}
const tiles = Object.fromEntries(Object.entries(materials).map(([k, f]) => [k, f()]))
for (const b of document.querySelectorAll('[data-material]')) b.querySelector('i').style.backgroundImage = tiles[b.dataset.material]

function setMaterial(m) {
  document.body.dataset.material = m
  boards[name].material = m
  const own = m === 'propio'
  board.style.background = own ? `${custom.url} center / cover` : `${tiles[m]} 0 0 / 420px`
  for (const b of document.querySelectorAll('[data-material]')) b.setAttribute('aria-pressed', b.dataset.material === m)
}

const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

function content(p) {
  let e
  if (p.type === 'photo') {
    e = el('div', 'photo' + (p.bare ? ' bare' : ''))
    const inner = p.w - (p.bare ? 0 : 20)
    e.append(picture(p.scene, Math.round(inner * 1.5), Math.round(inner * 1.5 * (p.ratio ?? 0.72))))
    if (!p.bare) e.append(el('p', '', p.text))
  } else if (p.type === 'note') {
    e = el('div', 'note' + (p.big ? ' big' : ''), p.text)
  } else if (p.type === 'card') {
    e = el('div', 'card')
    e.append(el('b', '', p.title), ...p.lines.map((l) => el('span', '', l)))
  } else if (p.type === 'swatch') {
    e = el('div', 'swatch')
    e.append(el('i'), el('b', '', p.text), el('span', '', p.c))
  } else {
    e = el('div', 'wrap')
    const c = el('div', 'clip')
    const t = el('p')
    t.append('El vapor «Aurora» embarrancó anoche en el Bajo de la Muela. No hay víctimas. La tripulación asegura que ', el('mark', '', 'el faro no daba luz'), ' desde antes de la niebla. El farero no ha sido localizado.')
    c.append(el('h2', '', 'Un vapor encalla con el faro a oscuras'), el('small', '', 'Diario de la Costa, 15 de marzo'), t)
    e.append(c)
  }
  return e
}

const names = { photo: 'Foto', note: 'Nota', card: 'Ficha', swatch: 'Color', clip: 'Recorte' }

function addPiece(p) {
  p.el = content(p)
  p.el.classList.add('piece')
  p.el.tabIndex = 0
  p.el.setAttribute('role', 'group')
  p.el.setAttribute('aria-label', `${names[p.type]}: ${p.text ?? p.title ?? p.scene ?? 'Un vapor encalla con el faro a oscuras'}`)
  p.el.style.width = p.w + 'px'
  if (p.c) p.el.style.setProperty('--c', p.c)
  p.el.style.transformOrigin = `${p.w / 2 + (p.ox ?? 0)}px 14px`
  p.el.piece = p
  p.fix = el('div', p.tape ? 'tape' : 'pin')
  p.fix.style.setProperty('--c', p.pin ?? (p.type === 'note' ? '#2f6690' : p.type === 'card' ? '#d9a62e' : RED))
  p.el.addEventListener('focus', () => { if (p.el.matches(':focus-visible')) select(p) })
  board.insertBefore(p.el, $('#light'))
  over.append(p.fix)
  pieces.push(p)
  place(p)
}

function place(p) {
  p.x = Math.min(BW - 20, Math.max(20, p.x))
  p.y = Math.min(BH - 20, Math.max(20, p.y))
  p.el.style.transform = `translate(${p.x - p.w / 2 - (p.ox ?? 0)}px,${p.y - 14}px) rotate(${p.r}deg)`
  p.fix.style.transform = `translate(${p.x}px,${p.y}px)` + (p.tape ? ` rotate(${p.r - 2}deg)` : '')
  dirty = true
}

function rest(t) {
  const d = Math.hypot(t.a.x - t.b.x, t.a.y - t.b.y)
  return [(t.a.x + t.b.x) / 2, (t.a.y + t.b.y) / 2 + 18 + d * 0.1]
}

function addThread(a, b, color = RED, label) {
  const t = { a, b, color, vx: 0, vy: 0 }
  ;[t.cx, t.cy] = rest(t)
  if (label) { t.tag = el('div', 'tag', label); over.append(t.tag) }
  threads.push(t)
  dirty = true
}

function load(next) {
  name = next
  select(null)
  setLinking(false)
  board.querySelectorAll('.piece').forEach((e) => e.remove())
  over.replaceChildren()
  pieces = []; threads = []
  const b = boards[name]
  b.pieces.forEach((p) => addPiece({ ...p }))
  const by = Object.fromEntries(pieces.map((p) => [p.id, p]))
  b.threads.forEach(([a, c, color, label]) => addThread(by[a], by[c], color, label))
  setMaterial(b.material)
  for (const e of document.querySelectorAll('[data-board]')) e.setAttribute('aria-pressed', e.dataset.board === name)
  $('#boardSelect').value = name
  if (innerWidth <= 720) {
    cam.z = 0.62
    cam.x = b.start[0] - view.clientWidth / 2 / cam.z
    cam.y = b.start[1] - view.clientHeight * 0.45 / cam.z
    dirty = true
  } else fit()
}

function fit() {
  const w = view.clientWidth, h = view.clientHeight, m = 40
  cam.z = Math.min(w / (BW + m * 2), h / (BH + m * 2))
  cam.x = BW / 2 - w / 2 / cam.z
  cam.y = BH / 2 - h / 2 / cam.z
  dirty = true
}

function zoomAt(px, py, f) {
  const z = Math.min(3, Math.max(0.12, cam.z * f))
  cam.x += px / cam.z - px / z
  cam.y += py / cam.z - py / z
  cam.z = z
  dirty = true
}

function select(p) {
  selected?.el.classList.remove('sel')
  selected = p
  tools.hidden = !p
  if (!p) return
  p.el.classList.add('sel')
  const b = (text, fn, label) => { const e = el('button', '', text); if (label) e.setAttribute('aria-label', label); e.onclick = fn; return e }
  tools.replaceChildren()
  if (p.type === 'note') {
    for (const [c, n] of [[YELLOW, 'Amarillo'], [PINK, 'Rosa'], [AQUA, 'Azul'], [GREEN, 'Verde']]) {
      const e = b('', () => { p.c = c; p.el.style.setProperty('--c', c) }, n)
      e.className = 'dot'
      const i = el('i'); i.style.setProperty('--c', c)
      e.append(i)
      tools.append(e)
    }
  }
  tools.append(
    b('↺', () => { p.r -= 3; place(p) }, 'Girar a la izquierda'),
    b('↻', () => { p.r += 3; place(p) }, 'Girar a la derecha'),
    b('Hilo', () => { setLinking(true); pick(p) }),
    b('Quitar', () => remove(p)),
  )
  dirty = true
}

function remove(p) {
  threads = threads.filter((t) => { const out = t.a === p || t.b === p; if (out) t.tag?.remove(); return !out })
  pieces = pieces.filter((q) => q !== p)
  p.el.remove(); p.fix.remove()
  select(null)
  dirty = true
}

function setLinking(on) {
  linking = on
  linkFrom?.el.classList.remove('from')
  linkFrom = null
  $('#threadBtn').setAttribute('aria-pressed', on)
  say(on ? 'Elige las dos piezas que une el hilo' : '')
}

function pick(p) {
  if (!linkFrom) { select(null); linkFrom = p; p.el.classList.add('from'); say('Ahora la otra pieza'); return }
  if (linkFrom !== p) addThread(linkFrom, p)
  setLinking(false)
}

let sayTimer
function say(text, ms) {
  clearTimeout(sayTimer)
  $('#say').textContent = text
  if (ms) sayTimer = setTimeout(() => { $('#say').textContent = '' }, ms)
}

function step(dt) {
  const k = Math.min(dt, 32) / 1000
  for (const t of threads) {
    const [rx, ry] = rest(t)
    if (Math.abs(rx - t.cx) + Math.abs(ry - t.cy) + Math.abs(t.vx) + Math.abs(t.vy) < 0.5) continue
    if (calm.matches) { t.cx = rx; t.cy = ry } else {
      t.vx += ((rx - t.cx) * 130 - t.vx * 8) * k
      t.vy += ((ry - t.cy) * 130 - t.vy * 8) * k
      t.cx += t.vx * k; t.cy += t.vy * k
    }
    dirty = true
  }
}

function draw() {
  if (!dirty) return
  dirty = false
  const tf = `translate(${-cam.x * cam.z}px,${-cam.y * cam.z}px) scale(${cam.z})`
  board.style.transform = over.style.transform = tf
  const d = devicePixelRatio, w = Math.round(view.clientWidth * d), h = Math.round(view.clientHeight * d)
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h
    canvas.style.width = view.clientWidth + 'px'; canvas.style.height = view.clientHeight + 'px'
  }
  const s = cam.z * d
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, w, h)
  ctx.setTransform(s, 0, 0, s, -cam.x * s, -cam.y * s)
  ctx.lineCap = 'round'
  const line = (t, dx, dy, width, color, dash = []) => {
    ctx.setLineDash(dash)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.moveTo(t.a.x + dx, t.a.y + dy)
    ctx.quadraticCurveTo(t.cx + dx, t.cy + dy * 1.8, t.b.x + dx, t.b.y + dy)
    ctx.stroke()
  }
  for (const t of threads) { line(t, 4, 9, 7, 'rgb(0 0 0 / .1)'); line(t, 4, 9, 4, 'rgb(0 0 0 / .2)') }
  for (const t of threads) {
    line(t, 0, 0, 5, `color-mix(in srgb, ${t.color}, #000 45%)`)
    line(t, 0, -0.4, 3.6, t.color)
    line(t, 0, -0.8, 1.6, 'rgb(255 255 255 / .3)', [2, 6])
    if (t.tag) t.tag.style.transform = `translate(${(t.a.x + 2 * t.cx + t.b.x) / 4}px,${(t.a.y + 2 * t.cy + t.b.y) / 4}px)`
  }
  if (selected) {
    const r = selected.el.getBoundingClientRect(), v = view.getBoundingClientRect()
    const tw = tools.offsetWidth, th = tools.offsetHeight
    const below = r.bottom + 14 + th < v.bottom
    tools.style.left = Math.min(innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2)) + 'px'
    tools.style.top = Math.min(v.bottom - th - 8, Math.max(v.top + 8, below ? r.bottom + 14 : r.top - th - 14)) + 'px'
  }
}

let last = performance.now()
requestAnimationFrame(function loop(now) {
  step(now - last)
  last = now
  draw()
  requestAnimationFrame(loop)
})

const pointers = new Map()
let grabbed = null, pinch = 0, travel = 0
view.addEventListener('pointerdown', (e) => {
  view.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  pinch = travel = 0
  grabbed = pointers.size === 1 ? e.target.closest('.piece')?.piece ?? null : null
  $('#materials').hidden = true
  $('#materialBtn').setAttribute('aria-expanded', false)
  if (grabbed && !linking) { board.insertBefore(grabbed.el, $('#light')); over.append(grabbed.fix) }
  view.classList.add('moving')
})
view.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId)
  if (!p) return
  const dx = e.clientX - p.x, dy = e.clientY - p.y
  p.x = e.clientX; p.y = e.clientY
  travel += Math.abs(dx) + Math.abs(dy)
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()], r = view.getBoundingClientRect()
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    cam.x -= dx / 2 / cam.z; cam.y -= dy / 2 / cam.z
    if (pinch) zoomAt((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, d / pinch)
    pinch = d
  } else if (grabbed && !linking) {
    grabbed.x += dx / cam.z; grabbed.y += dy / cam.z
    place(grabbed)
  } else {
    cam.x -= dx / cam.z; cam.y -= dy / cam.z
  }
  dirty = true
})
function release(e) {
  if (!pointers.delete(e.pointerId)) return
  if (e.type === 'pointerup' && travel < 6 && !pointers.size) {
    if (linking) { if (grabbed) pick(grabbed) } else select(grabbed)
  }
  grabbed = null
  pinch = 0
  if (!pointers.size) view.classList.remove('moving')
}
view.addEventListener('pointerup', release)
view.addEventListener('pointercancel', release)
view.addEventListener('wheel', (e) => {
  e.preventDefault()
  const r = view.getBoundingClientRect()
  zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)))
}, { passive: false })

addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { setLinking(false); select(null); $('#materials').hidden = true; $('#materialBtn').setAttribute('aria-expanded', false); return }
  const p = document.activeElement?.piece
  if (!p) return
  const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (move) { const n = e.shiftKey ? 50 : 10; p.x += move[0] * n; p.y += move[1] * n; place(p); e.preventDefault() }
  if (e.key === 'Enter') { linking ? pick(p) : select(p); e.preventDefault() }
  if (e.key === 'Delete') remove(p)
})
// El foco no debe desplazar el tablón: de eso se encarga la cámara.
view.addEventListener('scroll', () => { view.scrollLeft = view.scrollTop = 0 })

$('#boardSelect').onchange = (e) => load(e.target.value)
for (const b of document.querySelectorAll('[data-board]')) b.onclick = () => load(b.dataset.board)
for (const b of document.querySelectorAll('[data-material]')) b.onclick = () => setMaterial(b.dataset.material)
for (const b of document.querySelectorAll('[data-todo]')) b.onclick = () => say(`${b.textContent.trim()}: sin función en la maqueta`, 2500)
$('#materialBtn').onclick = () => {
  const m = $('#materials')
  m.hidden = !m.hidden
  $('#materialBtn').setAttribute('aria-expanded', !m.hidden)
}
$('#ownFile').onchange = (e) => {
  const f = e.target.files[0]
  if (!f) return
  custom.url = `url(${URL.createObjectURL(f)})`
  setMaterial('propio')
}
$('#threadBtn').onclick = () => { select(null); setLinking(!linking) }
for (const b of document.querySelectorAll('[data-add]')) b.onclick = () => {
  const n = count++ % 5
  const x = cam.x + view.clientWidth / 2 / cam.z + n * 24, y = cam.y + view.clientHeight / 3 / cam.z + n * 24
  addPiece(b.dataset.add === 'note' ? { type: 'note', x, y, w: 210, r: rand(-3, 3), c: YELLOW, text: 'Nota nueva' } : { type: 'swatch', x, y, w: 136, r: rand(-3, 3), c: '#6b7f5a', text: 'Color' })
  select(pieces.at(-1))
}
const centre = (f) => zoomAt(view.clientWidth / 2, view.clientHeight / 2, f)
$('#in').onclick = () => centre(1.25)
$('#out').onclick = () => centre(0.8)
$('#all').onclick = fit
addEventListener('resize', () => { dirty = true })
load('caso')
