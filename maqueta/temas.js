'use strict'
// Maqueta de la entrada, el tablero de ejemplo y los temas. No guarda nada y no es el código de la app.
const $ = (s) => document.querySelector(s)
const BW = 1800, BH = 1050
const YELLOW = '#f5d65b', PINK = '#f0a3ac', AQUA = '#9fd0cf', GREEN = '#bcd58a', BONE = '#f3efe4', ORANGE = '#e8b27a'
const COLORS = [[YELLOW, 'Amarillo'], [PINK, 'Rosa'], [AQUA, 'Azul'], [GREEN, 'Verde'], [BONE, 'Hueso'], [ORANGE, 'Naranja']]
const ZONES = [['#6f9690', 'Verde agua'], ['#8d7f9c', 'Malva'], ['#b98672', 'Teja'], ['#d8cba8', 'Arena']]
const calm = matchMedia('(prefers-reduced-motion: reduce)')

const el = (tag, cls, text) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text !== undefined) e.textContent = text
  return e
}

// ---- Temas

materials.pizarra = () => tile((x, s, wrap) => {
  x.fillStyle = '#2d473e'; x.fillRect(0, 0, s, s)
  for (let i = 0; i < 150; i++) {
    const r = rand(50, 150), a = rand(-0.5, 0.3), v = rand(0.006, 0.026)
    wrap(rand(s), rand(s), r, (c) => { c.rotate(a); c.fillStyle = `rgb(235 240 228 / ${v})`; c.beginPath(); c.ellipse(0, 0, r, r * 0.16, 0, 0, 7); c.fill() })
  }
  grain(x, s, s, 5)
})
const TEMAS = {
  detective: { name: 'Detective', fondo: 'corcho', hilo: 'lana', fix: 'pin' },
  tiza: { name: 'Pizarra de tiza', fondo: 'pizarra', hilo: 'tiza', fix: 'magnet' },
  noche: { name: 'Noche', fondo: 'corcho', hilo: 'lana', fix: 'pin' },
}
const PARTES = {
  fondo: ['Fondo', { corcho: 'Corcho', pizarra: 'Pizarra', papel: 'Papel' }],
  hilo: ['Hilo', { lana: 'Lana', tiza: 'Tiza' }],
  fix: ['Sujeción', { pin: 'Chincheta', magnet: 'Imán', tape: 'Cinta' }],
}
const tiles = {}
const texture = (m) => (tiles[m] ??= materials[m]())
// La tiza blanca no se ve sobre corcho ni papel: ahí se usa oscura
const threadColor = (b) => (b.hilo === 'tiza' ? (b.fondo === 'pizarra' ? '#f1eee2' : '#4a2a20') : b.tema === 'noche' ? '#d8323a' : '#c4242c')
const PIN = { photo: '#c4242c', note: '#2f6690', clip: '#c4242c', swatch: '#d9a62e' }
const MAGNET = { photo: '#2b2d2f', note: '#a52a30', clip: '#2b2d2f', swatch: '#2f6690' }

function dress(box, b) {
  box.dataset.tema = b.tema
  box.dataset.hilo = b.hilo
  box.dataset.fondo = b.fondo
}

// ---- Los tableros

const theme = (t) => ({ tema: t, fondo: TEMAS[t].fondo, hilo: TEMAS[t].hilo, fix: TEMAS[t].fix })
const boards = {
  ejemplo: {
    title: 'Empieza por aquí', ...theme('detective'), start: [260, 460],
    pieces: [
      { id: 'zona', type: 'zone', x: 90, y: 575, w: 800, h: 415, c: '#6f9690', text: 'Una zona junta lo que va junto' },
      { id: 'mueve', type: 'note', big: true, x: 405, y: 84, w: 350, at: 0.9, r: -1.8, c: YELLOW, text: 'Arrástrame. Aquí todo se mueve.' },
      { id: 'foto', type: 'photo', scene: 'faro', x: 805, y: 70, w: 390, at: 0.5, r: 1.6, text: 'Suelta tus fotos encima del tablero' },
      { id: 'pin', type: 'note', x: 1130, y: 96, w: 290, at: 0.04, r: 1.2, c: PINK, text: '¿El hilo tapa el texto? Desliza la chincheta por el borde.' },
      { id: 'mapa', type: 'photo', bare: true, scene: 'mapa', x: 1600, y: 60, w: 310, ratio: 0.82, at: 0.5, r: 2.4, fix: 'tape' },
      { id: 'olas', type: 'photo', bare: true, scene: 'olas', x: 260, y: 660, w: 250, ratio: 1.1, at: 0.5, r: -1.6 },
      { id: 'oxido', type: 'swatch', x: 474, y: 672, w: 126, at: 0.5, r: 2, c: '#b5532f', text: 'Óxido' },
      { id: 'fondo', type: 'swatch', x: 618, y: 662, w: 126, at: 0.5, r: -1.4, c: '#1d454c', text: 'Fondo' },
      { id: 'viene', type: 'note', x: 760, y: 780, w: 220, at: 0.5, r: 1.6, c: AQUA, text: 'Mueve la cartulina y se viene todo' },
      { id: 'recorte', type: 'clip', x: 1490, y: 490, w: 430, at: 0.5, r: -1.2, title: 'Los textos largos van en un recorte', text: 'Doble clic en una pieza para escribir en ella. La rueda acerca y aleja; arrastrar el fondo te lleva por el tablero.\n\nTus tableros solo viven en este navegador. Exporta los que quieras conservar.' },
      { id: 'tuyo', type: 'note', big: true, x: 1085, y: 480, w: 300, at: 0.5, r: 1.8, c: YELLOW, text: 'Ahora el tuyo.', button: 'Colgar un tablero' },
    ],
    threads: [{ a: 'mueve', b: 'foto', label: 'únelas', s: 0.3 }, { a: 'foto', b: 'pin' }, { a: 'pin', b: 'tuyo', label: 'sigue el hilo' }],
  },
  nuevo: { title: 'Sin título', ...theme('detective'), start: [900, 440], pieces: [], threads: [] },
}

const drawn = {}
function scene(p) {
  const inner = p.w - (p.bare ? 0 : 20), k = p.scene
  drawn[k] ??= picture(p.scene, Math.round(inner * 1.5), Math.round(inner * 1.5 * (p.ratio ?? 0.72)))
  const c = el('canvas')
  c.width = drawn[k].width; c.height = drawn[k].height
  c.getContext('2d').drawImage(drawn[k], 0, 0)
  return c
}

function content(p, still) {
  const e = el('div', 'piece ' + p.type)
  if (p.type === 'photo') {
    if (p.bare) e.classList.add('bare')
    if (p.url) { const i = el('img'); i.src = p.url; i.alt = ''; e.append(i) } else e.append(scene(p))
    e.append(el('p', 'w', p.text))
  } else if (p.type === 'clip') {
    const c = el('div', 'cut')
    c.append(el('h3', '', p.title), el('p', 'w', p.text))
    e.append(c)
  } else if (p.type === 'swatch') e.append(el('i'), el('p', 'w', p.text), el('span', '', p.c))
  else {
    if (p.big) e.classList.add('big')
    e.append(el('p', 'w', p.text))
    if (p.button) { const x = el(still ? 'span' : 'button', 'go', p.button); if (!still) x.onclick = () => go('nuevo'); e.append(x) }
  }
  if (p.c) e.style.setProperty('--c', p.c)
  if (p.type === 'zone') e.style.height = p.h + 'px'
  return e
}

function fixture(p, b) {
  const kind = p.fix ?? b.fix
  const f = el('div', 'fix ' + kind)
  f.append(el('i'))
  f.style.setProperty('--p', (kind === 'magnet' ? MAGNET : PIN)[p.type])
  return f
}

const atOf = (p) => (p.type === 'zone' ? 0 : p.at)
const topOf = (p) => (p.type === 'zone' ? 0 : 14)
function put(p, e, f) {
  const ox = p.w * atOf(p)
  e.style.width = p.w + 'px'
  e.style.transformOrigin = `${ox}px ${topOf(p)}px`
  e.style.transform = `translate(${p.x - ox}px,${p.y - topOf(p)}px) rotate(${p.r ?? 0}deg)`
  if (f) f.style.transform = `translate(${p.x}px,${p.y}px)` + (f.classList.contains('tape') ? ` rotate(${p.r - 2}deg)` : '')
}

// ---- Hilos

const rest = (a, b, hilo) => {
  const d = Math.hypot(a.x - b.x, a.y - b.y)
  return hilo === 'tiza' ? [(a.x + b.x) / 2 + (b.y - a.y) * 0.03, (a.y + b.y) / 2 + (a.x - b.x) * 0.03] : [(a.x + b.x) / 2, (a.y + b.y) / 2 + 18 + d * 0.1]
}
const dust = {}
function chalk(ctx, color) {
  if (!dust[color]) {
    const c = el('canvas'); c.width = c.height = 160
    const x = c.getContext('2d'); x.fillStyle = color
    for (let i = 0; i < 9000; i++) { x.globalAlpha = rand(0.25, 0.9); x.fillRect(rand(160), rand(160), rand(1, 3.4), rand(0.8, 2)) }
    dust[color] = c
  }
  return ctx.createPattern(dust[color], 'repeat')
}
function drawLines(ctx, lines, hilo, color) {
  ctx.lineCap = 'round'
  const line = (t, dx, dy, width, style, dash = []) => {
    ctx.setLineDash(dash); ctx.lineWidth = width; ctx.strokeStyle = style
    ctx.beginPath(); ctx.moveTo(t.a.x + dx, t.a.y + dy)
    ctx.quadraticCurveTo(t.cx + dx, t.cy + dy * 1.8, t.b.x + dx, t.b.y + dy); ctx.stroke()
  }
  if (hilo === 'tiza') {
    const p = chalk(ctx, color)
    for (const t of lines) { line(t, 0, 0, 9, `color-mix(in srgb, ${color}, transparent 90%)`); line(t, 0, 0, 6, p); line(t, 1, 1, 3, p) }
    return
  }
  for (const t of lines) { line(t, 4, 9, 7, 'rgb(0 0 0 / .1)'); line(t, 4, 9, 4, 'rgb(0 0 0 / .2)') }
  for (const t of lines) {
    line(t, 0, 0, 5, `color-mix(in srgb, ${color}, #000 45%)`)
    line(t, 0, -0.4, 3.6, color)
    line(t, 0, -0.8, 1.6, 'rgb(255 255 255 / .3)', [2, 6])
  }
}
function placeTag(t) {
  if (!t.tag) return
  t.tag.classList.toggle('beside', Math.abs(t.a.y - t.b.y) > Math.abs(t.a.x - t.b.x))
  const s = t.s ?? 0.5, on = (a, c, b) => (1 - s) ** 2 * a + 2 * s * (1 - s) * c + s * s * b
  t.tag.style.transform = `translate(${on(t.a.x, t.cx, t.b.x)}px,${on(t.a.y, t.cy, t.b.y)}px)`
}
// Marco de la zona dibujado con tiza
{
  const c = el('canvas'); c.width = c.height = 48
  const x = c.getContext('2d'); x.strokeStyle = chalk(x, '#f1eee2'); x.lineWidth = 8; x.strokeRect(5, 5, 38, 38); x.strokeRect(6, 6, 37, 37)
  document.documentElement.style.setProperty('--chalk', `url(${c.toDataURL()})`)
}

// ---- La entrada

let lampAt = 50
function mini(b) {
  const m = el('span', 'mini'), s = el('span', 'scale')
  dress(m, b)
  const brd = el('span', 'board'), items = el('span', 'pieces')
  brd.style.backgroundImage = texture(b.fondo)
  const c = el('canvas', 'lines'); c.width = BW; c.height = BH
  const over = el('span', 'over'), light = el('span', 'light')
  light.style.setProperty('--lx', lampAt + '%')
  s.append(brd, items, c, over, light)
  for (const p of b.pieces) {
    const e = content(p, true), f = p.type === 'zone' ? null : fixture(p, b)
    put(p, e, f); items.append(e); if (f) over.append(f)
  }
  const by = Object.fromEntries(b.pieces.map((p) => [p.id, p]))
  const lines = b.threads.map((t) => {
    const l = { a: by[t.a], b: by[t.b], s: t.s }
    ;[l.cx, l.cy] = rest(l.a, l.b, b.hilo)
    if (t.label) { l.tag = el('span', 'tag'); l.tag.append(el('span', '', t.label)); over.append(l.tag); placeTag(l) }
    return l
  })
  drawLines(c.getContext('2d'), lines, b.hilo, threadColor(b))
  m.append(s)
  new ResizeObserver(() => { s.style.transform = `scale(${m.clientWidth / BW})` }).observe(m)
  return m
}
function wall() {
  $('#hung').replaceChildren(...['ejemplo', 'nuevo'].map((k) => {
    const b = boards[k], li = el('li'), btn = el('button'), fresh = k === 'nuevo' && !b.pieces.length
    btn.innerHTML = '<svg class="cord" viewBox="0 0 100 74" preserveAspectRatio="none" aria-hidden="true"><path d="M12 74 L50 6 L88 74" fill="none" stroke="#c9b48c" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>'
    const nail = el('span', 'fix pin'); nail.style.cssText = 'left:50%;top:-68px;--p:#8d9596'; nail.append(el('i'))
    const m = mini(b), name = fresh ? 'Tablero nuevo' : b.title
    m.setAttribute('aria-hidden', true)
    if (fresh) m.firstChild.append(el('span', 'call', 'Cuelga el tuyo'))
    btn.append(nail, m, el('span', 'plate', name))
    btn.onclick = () => go(k)
    li.append(btn)
    return li
  }))
}

// ---- El tablero abierto

const view = $('#view'), board = $('#board'), ground = $('#ground'), over = $('#over'), canvas = $('#threads'), tools = $('#tools'), handles = $('#handles')
const ctx = canvas.getContext('2d')
const cam = { x: 0, y: 0, z: 1 }
let id = 'ejemplo', b = boards.ejemplo, els = new Map(), lines = [], sel = null, link = null, editing = null, dirty = true, whole = true
const past = { ejemplo: [], nuevo: [] }
const get = (pid) => b.pieces.find((p) => p.id === pid)

function keep() {
  past[id].push(JSON.stringify([b.pieces, b.threads]))
  if (past[id].length > 60) past[id].shift()
  $('#undo').disabled = false
}
$('#undo').onclick = () => {
  const s = past[id].pop()
  if (!s) return
  ;[b.pieces, b.threads] = JSON.parse(s)
  $('#undo').disabled = !past[id].length
  sel = null; build()
}

function build() {
  dress($('#desk'), b)
  $('#title').textContent = b.title
  $('#threadBtn span').textContent = b.hilo === 'tiza' ? 'Tiza' : 'Hilo'
  ground.style.backgroundImage = texture(b.fondo)
  board.replaceChildren(); over.replaceChildren(); els = new Map()
  for (const p of [...b.pieces].sort((m, n) => (n.type === 'zone') - (m.type === 'zone'))) {
    const e = content(p), f = p.type === 'zone' ? null : fixture(p, b)
    e.tabIndex = 0; e.dataset.id = p.id
    e.setAttribute('role', 'group'); e.setAttribute('aria-label', p.title ?? (p.text || 'Foto'))
    e.onfocus = () => { if (e.matches(':focus-visible') && !link && !editing) select(p.id) }
    els.set(p.id, { e, f }); board.append(e); if (f) over.append(f)
    put(p, e, f)
  }
  lines = b.threads.map((t) => {
    const l = { a: get(t.a), b: get(t.b), s: t.s, vx: 0, vy: 0 }
    ;[l.cx, l.cy] = rest(l.a, l.b, b.hilo)
    if (t.label) { l.tag = el('div', 'tag'); l.tag.append(el('span', '', t.label)); over.append(l.tag) }
    return l
  })
  if (!b.pieces.length) {
    const h = el('div', 'hint'), n = el('div', 'note', matchMedia('(pointer: coarse)').matches ? 'Está vacío. Toca algo de la repisa para colgarlo aquí.' : 'Suelta aquí unas fotos, pega un texto o coge algo de la repisa.')
    n.style.setProperty('--c', BONE)
    n.append(fixture({ type: 'note' }, b)); h.append(n); board.append(h)
  }
  select(sel && get(sel) ? sel : null)
  paintLook()
  dirty = true
}

function setLamp(v) {
  lampAt = Math.max(8, Math.min(92, v))
  $('#light').style.setProperty('--lx', lampAt + '%')
  $('#lamp').setAttribute('aria-valuenow', Math.round(lampAt))
  dirty = true
}
let lampX = null
$('#lamp').onpointerdown = (e) => { e.stopPropagation(); $('#lamp').setPointerCapture(e.pointerId); lampX = e.clientX }
$('#lamp').onpointermove = (e) => { if (lampX === null) return; setLamp(lampAt + ((e.clientX - lampX) / cam.z / BW) * 100); lampX = e.clientX }
$('#lamp').onpointerup = $('#lamp').onpointercancel = (e) => { e.stopPropagation(); lampX = null }
$('#lamp').onkeydown = (e) => { const d = { ArrowLeft: -4, ArrowRight: 4 }[e.key]; if (d) { setLamp(lampAt + d); e.preventDefault() } }

// ---- El panel del tema

const press = (text, on, fn) => { const x = el('button', '', text); x.setAttribute('aria-pressed', on); x.onclick = fn; return x }
function paintLook() {
  $('#themes').replaceChildren(...Object.entries(TEMAS).map(([k, t]) => {
    const x = press('', b.tema === k, () => { Object.assign(b, theme(k)); build() }), i = el('i')
    x.dataset.tema = k; i.style.backgroundImage = texture(t.fondo)
    x.append(i, t.name)
    return x
  }))
  $('#parts').replaceChildren(...Object.entries(PARTES).map(([k, [name, all]]) => {
    const r = el('div', 'part'), o = el('div')
    r.setAttribute('role', 'group'); r.setAttribute('aria-label', name)
    o.append(...Object.entries(all).map(([v, n]) => press(n, b[k] === v, () => { b[k] = v; build() })))
    r.append(el('span', '', name), o)
    return r
  }))
}
function showLook(on) { $('#look').hidden = !on; $('#lookBtn').setAttribute('aria-expanded', on) }
$('#lookBtn').onclick = () => showLook($('#look').hidden)

// ---- Cámara

// Lo que está de pie en la repisa asoma sobre el tablero: al ver todo, se le deja sitio
const usable = () => view.clientHeight - 58
function fit() {
  const w = view.clientWidth, h = usable(), m = 44
  cam.z = Math.min(w / (BW + m * 2), h / (BH + m * 2))
  cam.x = BW / 2 - w / 2 / cam.z; cam.y = BH / 2 - h / 2 / cam.z
  whole = true; dirty = true
}
function zoomAt(px, py, f) {
  const z = Math.min(3, Math.max(0.12, cam.z * f))
  cam.x += px / cam.z - px / z; cam.y += py / cam.z - py / z
  cam.z = z; whole = false; dirty = true
}
const centre = (f) => zoomAt(view.clientWidth / 2, view.clientHeight / 2, f)
$('#in').onclick = () => centre(1.25)
$('#out').onclick = () => centre(0.8)
$('#all').onclick = fit
new ResizeObserver(() => { if (whole && view.clientWidth) fit(); dirty = true }).observe(view)

// ---- La pieza elegida

function select(pid) {
  if (sel) els.get(sel)?.e.classList.remove('sel')
  sel = pid
  tools.hidden = handles.hidden = !pid
  tools.replaceChildren()
  dirty = true
  if (!pid) return
  const p = get(pid)
  els.get(pid).e.classList.add('sel')
  const act = (text, fn) => { const x = el('button', '', text); x.onclick = fn; return x }
  const pop = (btn, fill) => {
    const was = btn.getAttribute('aria-expanded') === 'true'
    tools.querySelector('.pop')?.remove()
    tools.querySelectorAll('[aria-expanded]').forEach((x) => x.setAttribute('aria-expanded', false))
    if (was) return
    btn.setAttribute('aria-expanded', true)
    const d = el('div', 'panel pop' + (tools.dataset.below ? ' low' : '')); fill(d); tools.append(d)
  }
  if (p.type === 'note' || p.type === 'zone') {
    const x = act('', () => pop(x, (d) => d.append(...(p.type === 'zone' ? ZONES : COLORS).map(([c, n]) => {
      const o = press('', p.c === c, () => { keep(); p.c = c; build() }), i = el('i')
      o.className = 'dot'; o.setAttribute('aria-label', n); i.style.setProperty('--c', c); o.append(i)
      return o
    }))))
    const i = el('i'); i.style.setProperty('--c', p.c)
    x.className = 'dot'; x.setAttribute('aria-label', 'Color'); x.setAttribute('aria-expanded', false); x.append(i)
    tools.append(x)
  }
  if (!p.bare) tools.append(act('Escribir', () => write(p)))
  if (p.type !== 'zone') {
    tools.append(act(b.hilo === 'tiza' ? 'Tiza' : 'Hilo', () => { select(null); linking(p.id) }))
    const more = act('Más', () => pop(more, (d) => d.append(...Object.entries(PARTES.fix[1]).map(([k, n]) => press(n, (p.fix ?? b.fix) === k, () => { keep(); p.fix = k; build() })))))
    more.setAttribute('aria-expanded', false)
    tools.append(more)
  }
  tools.append(act('Quitar', () => remove(p)))
}
function remove(p) {
  keep()
  b.pieces = b.pieces.filter((q) => q !== p)
  b.threads = b.threads.filter((t) => t.a !== p.id && t.b !== p.id)
  sel = null; build()
}
function write(p) {
  keep()
  const w = els.get(p.id).e.querySelector('.w')
  editing = p.id; tools.hidden = handles.hidden = true
  w.contentEditable = true; w.focus()
  getSelection().selectAllChildren(w)
  if (p.text) getSelection().collapseToEnd()
  w.oninput = () => { p.text = w.innerText.replace(/\n$/, ''); dirty = true }
  w.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') w.blur() }
  w.onblur = () => { w.onblur = null; editing = null; build() }
}

let sayTimer
function say(text, ms) {
  clearTimeout(sayTimer)
  $('#say').textContent = text
  if (ms) sayTimer = setTimeout(() => { $('#say').textContent = '' }, ms)
}
function linking(from) {
  if (link?.from) els.get(link.from)?.e.classList.remove('from')
  link = from === undefined ? null : { from }
  if (from) els.get(from).e.classList.add('from')
  $('#threadBtn').setAttribute('aria-pressed', !!link)
  view.classList.toggle('linking', !!link)
  say(!link ? '' : from ? 'Ahora la otra pieza' : 'Elige las dos piezas que quieres unir')
}
$('#threadBtn').onclick = () => { select(null); link ? linking() : linking(null) }
function pick(p) {
  if (p.type === 'zone') return
  if (!link.from) return linking(p.id)
  const a = link.from
  linking()
  if (a !== p.id) { keep(); b.threads.push({ a, b: p.id }); build() }
}

// ---- Poner cosas

let count = 0
function add(p, x, y) {
  keep()
  const k = count++ % 5
  p.id = 'n' + count
  p.x = Math.min(BW - 60, Math.max(60, x ?? cam.x + view.clientWidth / 2 / cam.z + k * 40))
  p.y = Math.min(BH - 60, Math.max(30, y ?? cam.y + view.clientHeight * 0.3 / cam.z + k * 40))
  b.pieces.push(p)
  sel = p.id; build()
  return p
}
const MAKE = {
  note: () => ({ type: 'note', w: 230, at: 0.5, r: rand(-2.5, 2.5), c: YELLOW, text: '' }),
  clip: () => ({ type: 'clip', w: 380, at: 0.5, r: rand(-1.5, 1.5), title: 'Titular', text: '' }),
  swatch: () => ({ type: 'swatch', w: 126, at: 0.5, r: rand(-2.5, 2.5), c: '#6b7f5a', text: 'Color' }),
  zone: () => ({ type: 'zone', w: 520, h: 340, c: '#6f9690', text: '' }),
}
for (const x of document.querySelectorAll('[data-add]')) x.onclick = () => {
  const k = x.dataset.add
  if (k === 'photo') return $('#file').click()
  const p = add(MAKE[k]())
  if (k !== 'swatch') write(p)
}
function photos(files, x, y) {
  ;[...files].filter((f) => f.type.startsWith('image/')).forEach((f, i) => add({ type: 'photo', url: URL.createObjectURL(f), w: 330, at: 0.5, r: rand(-2.5, 2.5), text: '' }, x === undefined ? x : x + i * 60, y === undefined ? y : y + i * 40))
}
$('#file').onchange = (e) => { photos(e.target.files); e.target.value = '' }
view.addEventListener('dragover', (e) => { e.preventDefault(); view.classList.add('dropping') })
view.addEventListener('dragleave', (e) => { if (!view.contains(e.relatedTarget)) view.classList.remove('dropping') })
view.addEventListener('drop', (e) => { e.preventDefault(); view.classList.remove('dropping'); const w = world(e); photos(e.dataTransfer.files, w.x, w.y) })
addEventListener('paste', (e) => {
  if ($('#desk').hidden || editing) return
  if (e.clipboardData.files.length) return photos(e.clipboardData.files)
  const t = e.clipboardData.getData('text/plain').trim()
  if (t) add({ ...MAKE.note(), text: t })
})

// ---- La mano

const local = (e) => { const r = view.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
const world = (e) => { const l = local(e); return { x: cam.x + l.x / cam.z, y: cam.y + l.y / cam.z } }
const pointers = new Map()
let held = null, pinch = 0, travel = 0, saved = false, tap = { id: null, t: 0 }
const inside = (z, p) => p.x > z.x && p.x < z.x + z.w && p.y > z.y && p.y < z.y + z.h
view.addEventListener('pointerdown', (e) => {
  if (e.target.closest('[contenteditable]') || e.target.closest('.note button')) return
  document.activeElement?.blur?.()
  // Al salir de escribir se rehacen las piezas: se busca otra vez la que hay debajo
  const target = e.target.isConnected ? e.target : document.elementFromPoint(e.clientX, e.clientY)
  view.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  pinch = travel = 0; saved = false; held = null
  showLook(false)
  if (pointers.size > 1) return
  const h = target.closest('#handles i'), pid = target.closest('.piece')?.dataset.id
  if (h) held = { how: h.dataset.h, p: get(sel) }
  else if (pid && !link) {
    const p = get(pid)
    held = { how: 'move', p, all: p.type === 'zone' ? [p, ...b.pieces.filter((q) => q.type !== 'zone' && inside(p, q))] : [p] }
  } else if (pid) held = { how: 'pick', p: get(pid) }
  view.classList.add('moving')
})
view.addEventListener('pointermove', (e) => {
  const o = pointers.get(e.pointerId)
  if (!o) return
  const dx = e.clientX - o.x, dy = e.clientY - o.y
  travel += Math.abs(dx) + Math.abs(dy)
  // Hasta que no se mueve de verdad es un toque
  if (pointers.size === 1 && held && travel < 5) return
  o.x = e.clientX; o.y = e.clientY
  dirty = true
  if (pointers.size === 2) {
    const [m, k] = [...pointers.values()], r = view.getBoundingClientRect(), d = Math.hypot(m.x - k.x, m.y - k.y)
    cam.x -= dx / 2 / cam.z; cam.y -= dy / 2 / cam.z
    if (pinch) zoomAt((m.x + k.x) / 2 - r.left, (m.y + k.y) / 2 - r.top, d / pinch)
    pinch = d; whole = false
    return
  }
  if (!held || held.how === 'pick') { cam.x -= dx / cam.z; cam.y -= dy / cam.z; whole = false; return }
  const { p, how } = held
  if (!saved) {
    keep(); saved = true
    if (how === 'move' && p.type !== 'zone') { b.pieces.splice(b.pieces.indexOf(p), 1); b.pieces.push(p); board.append(els.get(p.id).e); over.append(els.get(p.id).f) }
  }
  const w = world(e), a = ((p.r ?? 0) * Math.PI) / 180, along = (dx * Math.cos(a) + dy * Math.sin(a)) / cam.z
  if (how === 'move') for (const q of held.all) { q.x = Math.min(BW - 15, Math.max(15, q.x + dx / cam.z)); q.y = Math.min(BH - 15, Math.max(15, q.y + dy / cam.z)) }
  if (how === 'turn') { const base = Math.atan2(els.get(p.id).e.offsetHeight, p.w * (0.5 - p.at)); p.r = Math.round(((Math.atan2(w.y - p.y, w.x - p.x) - base) * 360) / Math.PI) / 2 }
  if (how === 'left' || how === 'right') {
    const s = how === 'right' ? 1 : -1
    if (p.type === 'zone') {
      const next = Math.max(160, p.w + along * s)
      if (s < 0) p.x -= next - p.w
      p.w = next; p.h = Math.max(110, p.h + dy / cam.z); els.get(p.id).e.style.height = p.h + 'px'
    } else p.w = Math.min(1200, Math.max(90, p.w + along * s))
  }
  if (how === 'pin') {
    const next = Math.min(0.96, Math.max(0.04, p.at + along / p.w)), d = (next - p.at) * p.w
    p.x += d * Math.cos(a); p.y += d * Math.sin(a); p.at = next
  }
  for (const q of held.all ?? [p]) { const it = els.get(q.id); put(q, it.e, it.f) }
})
function release(e) {
  if (!pointers.delete(e.pointerId)) return
  if (e.type === 'pointerup' && travel < 6 && !pointers.size && !['left', 'right', 'turn', 'pin'].includes(held?.how)) {
    const p = held?.p
    if (link) { if (p) pick(p) } else if (p && tap.id === p.id && Date.now() - tap.t < 400 && !p.bare) { select(p.id); write(p) } else select(p?.id ?? null)
    tap = { id: p?.id, t: Date.now() }
  }
  held = null; pinch = 0; dirty = true
  if (!pointers.size) view.classList.remove('moving')
}
view.addEventListener('pointerup', release)
view.addEventListener('pointercancel', release)
view.addEventListener('wheel', (e) => { e.preventDefault(); const l = local(e); zoomAt(l.x, l.y, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015))) }, { passive: false })
view.addEventListener('scroll', () => { view.scrollLeft = view.scrollTop = 0 })
addEventListener('keydown', (e) => {
  if ($('#desk').hidden || editing) return
  if (e.key === 'Escape') { linking(); select(null); showLook(false); return }
  if (e.key === 'z' && (e.ctrlKey || e.metaKey)) { $('#undo').click(); e.preventDefault(); return }
  const p = get(document.activeElement?.dataset?.id)
  if (!p) return
  const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
  if (m) { keep(); const k = e.shiftKey ? 50 : 10; p.x += m[0] * k; p.y += m[1] * k; const it = els.get(p.id); put(p, it.e, it.f); dirty = true; e.preventDefault() }
  if (e.key === 'Enter') { e.preventDefault(); link ? pick(p) : p.bare ? select(p.id) : write(p) }
  if (e.key === 'Delete') remove(p)
})

// ---- Cada imagen

function step(dt) {
  const k = Math.min(dt, 32) / 1000
  for (const t of lines) {
    const [rx, ry] = rest(t.a, t.b, b.hilo)
    if (Math.abs(rx - t.cx) + Math.abs(ry - t.cy) + Math.abs(t.vx) + Math.abs(t.vy) < 0.5) continue
    if (calm.matches || b.hilo === 'tiza') { t.cx = rx; t.cy = ry; t.vx = t.vy = 0 } else {
      t.vx += ((rx - t.cx) * 130 - t.vx * 8) * k; t.vy += ((ry - t.cy) * 130 - t.vy * 8) * k
      t.cx += t.vx * k; t.cy += t.vy * k
    }
    dirty = true
  }
}
function draw() {
  if (!dirty) return
  dirty = false
  const tf = `translate(${-cam.x * cam.z}px,${-cam.y * cam.z}px) scale(${cam.z})`
  ground.style.transform = board.style.transform = over.style.transform = $('#light').style.transform = tf
  $('#lamp').style.transform = `${tf} translate(${(lampAt / 100) * BW}px,0)`
  view.style.setProperty('--inv', 1 / cam.z)
  const d = devicePixelRatio, w = Math.round(view.clientWidth * d), h = Math.round(view.clientHeight * d)
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; canvas.style.width = view.clientWidth + 'px'; canvas.style.height = view.clientHeight + 'px' }
  const s = cam.z * d
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, w, h)
  ctx.setTransform(s, 0, 0, s, -cam.x * s, -cam.y * s)
  drawLines(ctx, lines, b.hilo, threadColor(b))
  lines.forEach(placeTag)
  if (!sel || editing) return
  const p = get(sel), e = els.get(sel).e, kind = p.fix ?? b.fix
  handles.style.width = p.w + 'px'; handles.style.height = e.offsetHeight + 'px'
  handles.style.setProperty('--at', atOf(p) * 100 + '%')
  handles.style.setProperty('--ring', kind === 'magnet' ? '44px' : '36px')
  handles.style.transform = `${tf} translate(${p.x}px,${p.y}px) rotate(${p.r ?? 0}deg) translate(${-p.w * atOf(p)}px,${-topOf(p)}px)`
  handles.querySelector('[data-h=pin]').hidden = handles.querySelector('[data-h=turn]').hidden = p.type === 'zone'
  const r = e.getBoundingClientRect(), v = view.getBoundingClientRect(), tw = tools.offsetWidth, th = tools.offsetHeight
  // Encima si cabe: así no tapa los tiradores ni lo que cuelga debajo
  const above = r.top - th - 16 > v.top, low = v.top + usable(), below = r.bottom + 46 + th < low
  tools.dataset.below = above ? '' : '1'
  tools.style.left = Math.min(innerWidth - tw - 8, Math.max(8, r.left + r.width / 2 - tw / 2)) + 'px'
  tools.style.top = (above ? r.top - th - 16 : below ? r.bottom + 46 : low - th - 8) + 'px'
}
let last = performance.now()
requestAnimationFrame(function loop(now) { step(now - last); last = now; if (!$('#desk').hidden) draw(); requestAnimationFrame(loop) })

// ---- Ir y venir

function go(where) { if (location.hash === '#' + where) show(); else location.hash = where }
function show() {
  const to = boards[location.hash.slice(1)] ? location.hash.slice(1) : 'entrada'
  linking(); showLook(false); sel = null; editing = null; say('')
  $('#wall').hidden = to !== 'entrada'; $('#desk').hidden = to === 'entrada'
  if (to === 'entrada') return wall()
  // Un tablero nuevo empieza con el último tema elegido
  if (to === 'nuevo' && id === 'ejemplo' && !boards.nuevo.pieces.length) Object.assign(boards.nuevo, { tema: b.tema, fondo: b.fondo, hilo: b.hilo, fix: b.fix })
  id = to; b = boards[id]
  $('#undo').disabled = !past[id].length
  build()
  if (innerWidth <= 720) {
    cam.z = 0.62; cam.x = b.start[0] - view.clientWidth / 2 / cam.z; cam.y = b.start[1] - usable() * 0.5 / cam.z; whole = false
  } else fit()
  dirty = true
}
$('#back').onclick = () => go('entrada')
addEventListener('hashchange', show)
for (const x of document.querySelectorAll('[data-todo]')) x.onclick = () => say(`${x.textContent}: sin función en la maqueta`, 2500)
setLamp(50)
show()
