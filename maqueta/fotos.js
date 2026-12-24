'use strict'
// Imágenes inventadas y dibujadas por código: la maqueta no usa fotos de nadie.
let seedValue = 7
const rand = (a = 1, b) => {
  seedValue = (seedValue * 16807) % 2147483647
  const r = seedValue / 2147483647
  return b === undefined ? r * a : a + r * (b - a)
}

function fill(x, w, h, ...stops) {
  const g = x.createLinearGradient(0, 0, 0, h)
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c))
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
}

function grain(x, w, h, amount) {
  const d = x.getImageData(0, 0, w, h)
  for (let i = 0; i < d.data.length; i += 4) {
    const n = rand(-amount, amount)
    d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n
  }
  x.putImageData(d, 0, 0)
}

function vignette(x, w, h, a = 0.45) {
  const g = x.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.72)
  g.addColorStop(0, 'transparent')
  g.addColorStop(1, `rgb(0 0 0 / ${a})`)
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
}

function ridge(x, w, h, y, rough, color) {
  x.fillStyle = color
  x.beginPath()
  x.moveTo(0, h)
  let v = y
  for (let i = 0; i <= w; i += 6) { v += rand(-rough, rough) + (y - v) * 0.05; x.lineTo(i, v) }
  x.lineTo(w, h)
  x.fill()
}

function sea(x, w, h, y, light, dark) {
  const g = x.createLinearGradient(0, y, 0, h)
  g.addColorStop(0, light); g.addColorStop(1, dark)
  x.fillStyle = g
  x.fillRect(0, y, w, h - y)
  for (let i = 0; i < 420; i++) {
    const t = rand() ** 2, yy = y + t * (h - y)
    x.fillStyle = rand() > 0.5 ? 'rgb(255 255 255 / .13)' : 'rgb(0 0 0 / .13)'
    x.fillRect(rand(w), yy, 6 + t * 70 * rand(), 1 + t * 2.5)
  }
}

const scenes = {
  faro(x, w, h) {
    fill(x, w, h, '#565f63', '#a9aca8', '#d7d3c6')
    x.filter = 'blur(14px)'
    for (let i = 0; i < 14; i++) { x.fillStyle = `rgb(60 66 70 / ${rand(0.1, 0.35)})`; x.beginPath(); x.ellipse(rand(w), rand(h * 0.4), rand(60, 170), rand(8, 26), 0, 0, 7); x.fill() }
    x.filter = 'none'
    sea(x, w, h, h * 0.68, '#a3a8a6', '#474e50')
    x.fillStyle = '#25282a'
    x.beginPath(); x.moveTo(w * 0.36, h)
    ;[[0.42, 0.8], [0.5, 0.71], [0.57, 0.66], [0.72, 0.65], [0.8, 0.7], [1, 0.73], [1, 1]].forEach(([a, b]) => x.lineTo(w * a, h * b))
    x.fill()
    const cx = w * 0.645, b = h * 0.66, t = h * 0.2
    const g = x.createLinearGradient(cx - 24, 0, cx + 24, 0)
    g.addColorStop(0, '#f1eee6'); g.addColorStop(0.55, '#c3c1ba'); g.addColorStop(1, '#6c6e6d')
    x.fillStyle = g
    x.beginPath(); x.moveTo(cx - 24, b); x.lineTo(cx - 15, t); x.lineTo(cx + 15, t); x.lineTo(cx + 24, b); x.fill()
    x.fillStyle = '#2b2e30'
    x.fillRect(cx - 21, t - 4, 42, 5)
    x.fillRect(cx - 11, t - 27, 22, 23)
    x.fillStyle = '#7d8280'
    x.fillRect(cx - 8, t - 24, 6, 18); x.fillRect(cx + 1, t - 24, 6, 18)
    x.fillStyle = '#2b2e30'
    x.beginPath(); x.moveTo(cx - 14, t - 27); x.lineTo(cx, t - 44); x.lineTo(cx + 14, t - 27); x.fill()
    ;[0.34, 0.46, 0.57].forEach((k) => x.fillRect(cx - 3, h * k, 6, 11))
    x.fillStyle = '#b9b7ae'; x.fillRect(cx + 27, b - 24, 46, 25)
    x.fillStyle = '#3a3b3b'; x.beginPath(); x.moveTo(cx + 23, b - 24); x.lineTo(cx + 50, b - 41); x.lineTo(cx + 77, b - 24); x.fill()
    grain(x, w, h, 16); vignette(x, w, h)
  },
  barco(x, w, h) {
    fill(x, w, h, '#8e9493', '#c3c4be', '#b4b5b0')
    sea(x, w, h, h * 0.62, '#aeb1ad', '#5a6162')
    x.save(); x.translate(w * 0.5, h * 0.63); x.rotate(0.13); x.filter = 'blur(1.4px)'
    x.fillStyle = '#34393b'
    x.beginPath(); x.moveTo(-125, -22); x.lineTo(132, -28); x.lineTo(108, 20); x.lineTo(-104, 22); x.fill()
    x.fillRect(-48, -54, 92, 32); x.fillRect(-20, -98, 24, 46)
    x.fillRect(74, -112, 4, 88); x.fillRect(-88, -96, 4, 76)
    x.restore()
    x.filter = 'blur(20px)'
    for (let i = 0; i < 9; i++) { x.fillStyle = `rgb(205 207 202 / ${rand(0.2, 0.5)})`; x.beginPath(); x.ellipse(rand(w), rand(h * 0.35, h * 0.8), rand(70, 190), rand(10, 28), 0, 0, 7); x.fill() }
    x.filter = 'none'
    grain(x, w, h, 18); vignette(x, w, h, 0.5)
  },
  escalera(x, w, h) {
    fill(x, w, h, '#4b443c', '#2b2622')
    const cx = w * 0.5, cy = h * 0.5
    for (let i = 74; i >= 0; i--) {
      const r = 18 + (i / 74) ** 1.25 * w * 0.86, a = i * 0.36
      const l = 34 + (i % 2) * 7 + 34 * (0.5 + 0.5 * Math.cos(a - 0.8)) * (0.3 + i / 74)
      x.fillStyle = `hsl(33 16% ${l}%)`
      x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, r, a, a + 0.42); x.fill()
      x.strokeStyle = 'rgb(0 0 0 / .5)'; x.lineWidth = 1.5; x.stroke()
    }
    x.fillStyle = '#14110f'; x.beginPath(); x.arc(cx, cy, 19, 0, 7); x.fill()
    grain(x, w, h, 13); vignette(x, w, h, 0.6)
  },
  lente(x, w, h) {
    fill(x, w, h, '#1f2a2c', '#111819')
    const cx = w * 0.5, cy = h * 0.5
    for (let r = h * 0.47; r > 5; r -= 9) {
      const g = x.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
      g.addColorStop(0, '#dff0e6'); g.addColorStop(0.35, '#5f8580'); g.addColorStop(0.65, '#233b3c'); g.addColorStop(1, '#a9cbbd')
      x.fillStyle = g
      x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill()
      x.strokeStyle = 'rgb(8 20 20 / .75)'; x.lineWidth = 1.6; x.stroke()
    }
    x.strokeStyle = '#8a6a35'; x.lineWidth = 7
    x.beginPath(); x.arc(cx, cy, h * 0.475, 0, 7); x.stroke()
    grain(x, w, h, 10); vignette(x, w, h, 0.5)
  },
  mapa(x, w, h) {
    x.fillStyle = '#d5e0dc'; x.fillRect(0, 0, w, h)
    const coast = (o) => {
      x.beginPath(); x.moveTo(w * 0.54 + o, -5)
      x.bezierCurveTo(w * 0.42 + o, h * 0.2, w * 0.74 + o, h * 0.3, w * 0.6 + o, h * 0.46)
      x.bezierCurveTo(w * 0.42 + o, h * 0.62, w * 0.55 + o, h * 0.76, w * 0.74 + o, h + 5)
    }
    for (let i = 6; i > 0; i--) { coast(-i * 21); x.strokeStyle = `rgb(74 120 128 / ${0.75 - i * 0.09})`; x.lineWidth = 1.5; x.stroke() }
    coast(0); x.lineTo(w + 5, h + 5); x.lineTo(w + 5, -5); x.closePath()
    x.fillStyle = '#ebe3c8'; x.fill(); x.strokeStyle = '#4e4a3c'; x.lineWidth = 2.5; x.stroke()
    x.save(); x.clip()
    for (let i = 1; i < 9; i++) { coast(i * 27 + 8); x.strokeStyle = 'rgb(150 112 62 / .5)'; x.lineWidth = 1.2; x.stroke() }
    x.restore()
    x.strokeStyle = 'rgb(60 70 70 / .28)'; x.lineWidth = 1
    for (let i = 1; i < 6; i++) { x.beginPath(); x.moveTo((w * i) / 6, 0); x.lineTo((w * i) / 6, h); x.moveTo(0, (h * i) / 6); x.lineTo(w, (h * i) / 6); x.stroke() }
    x.fillStyle = '#444d4c'; x.font = '14px Georgia'
    ;[[0.1, 0.2, 12], [0.22, 0.42, 9], [0.12, 0.62, 14], [0.33, 0.7, 6], [0.3, 0.16, 8], [0.4, 0.88, 5], [0.08, 0.86, 17]].forEach(([a, b, n]) => x.fillText(n, w * a, h * b))
    x.font = 'italic 21px Georgia'; x.fillText('Bajo de la Muela', w * 0.13, h * 0.53)
    x.font = '19px Georgia'; x.fillText('Faro', w * 0.65, h * 0.41)
    x.fillStyle = '#b01818'; x.beginPath(); x.arc(w * 0.61, h * 0.4, 6, 0, 7); x.fill()
    x.strokeStyle = '#b01818'; x.lineWidth = 3
    x.setLineDash([10, 7]); x.beginPath(); x.moveTo(w * 0.05, h * 0.97); x.quadraticCurveTo(w * 0.2, h * 0.72, w * 0.43, h * 0.62); x.stroke(); x.setLineDash([])
    x.beginPath(); x.moveTo(w * 0.43 - 9, h * 0.62 - 9); x.lineTo(w * 0.43 + 9, h * 0.62 + 9); x.moveTo(w * 0.43 + 9, h * 0.62 - 9); x.lineTo(w * 0.43 - 9, h * 0.62 + 9); x.stroke()
    grain(x, w, h, 7)
  },
  oxido(x, w, h) {
    fill(x, w, h, '#8d4526', '#6d3320')
    x.filter = 'blur(3px)'
    for (let i = 0; i < 520; i++) { x.fillStyle = `hsl(${rand(12, 32)} ${rand(40, 75)}% ${rand(17, 52)}% / .45)`; x.beginPath(); x.ellipse(rand(w), rand(h), rand(3, 36), rand(3, 24), rand(3), 0, 7); x.fill() }
    x.filter = 'blur(1px)'
    for (let i = 0; i < 24; i++) { x.fillStyle = `rgb(101 147 144 / ${rand(0.25, 0.6)})`; x.beginPath(); x.ellipse(rand(w), rand(h * 0.5), rand(6, 34), rand(4, 18), rand(3), 0, 7); x.fill() }
    for (let i = 0; i < 40; i++) { x.fillStyle = 'rgb(44 18 10 / .3)'; x.fillRect(rand(w), rand(h * 0.6), rand(1, 4), rand(40, 210)) }
    x.filter = 'none'
    grain(x, w, h, 24)
  },
  foco(x, w, h) {
    fill(x, w, h, '#0b1214', '#142125')
    x.fillStyle = '#28302f'; x.fillRect(0, h * 0.8, w, h * 0.2)
    x.globalCompositeOperation = 'screen'
    x.filter = 'blur(7px)'
    ;[[0.2, 0.44, '#d97b3d'], [0.56, 0.52, '#e8dcc0'], [0.88, 0.64, '#4f8f95']].forEach(([a, b, c]) => {
      const g = x.createLinearGradient(0, 0, 0, h * 0.88)
      g.addColorStop(0, c); g.addColorStop(1, 'rgb(0 0 0 / 0)')
      x.fillStyle = g
      x.beginPath(); x.moveTo(w * a - 6, -10); x.lineTo(w * a + 6, -10); x.lineTo(w * b + 78, h * 0.87); x.lineTo(w * b - 78, h * 0.87); x.fill()
      x.globalAlpha = 0.5; x.fillStyle = c; x.beginPath(); x.ellipse(w * b, h * 0.87, 80, 13, 0, 0, 7); x.fill(); x.globalAlpha = 1
    })
    x.filter = 'none'; x.globalCompositeOperation = 'source-over'
    x.fillStyle = '#05090a'
    const cx = w * 0.53, y = h * 0.87
    x.beginPath(); x.arc(cx, y - 88, 9, 0, 7); x.fill()
    x.beginPath(); x.moveTo(cx - 10, y - 78); x.lineTo(cx + 10, y - 78); x.lineTo(cx + 21, y); x.lineTo(cx - 21, y); x.fill()
    grain(x, w, h, 10)
  },
  tela(x, w, h) {
    for (let i = 0; i < w; i++) {
      const v = Math.sin(i * 0.036) * 0.55 + Math.sin(i * 0.081 + 1.3) * 0.3 + Math.sin(i * 0.19) * 0.12
      x.fillStyle = `hsl(38 ${24 + v * 6}% ${70 + v * 19}%)`
      x.fillRect(i, 0, 1, h)
    }
    x.fillStyle = 'rgb(70 50 30 / .07)'
    for (let j = 0; j < h; j += 3) x.fillRect(0, j, w, 1)
    grain(x, w, h, 9)
  },
  olas(x, w, h) {
    sea(x, w, h, 0, '#9fc0bf', '#1d454c')
    x.lineWidth = 2
    for (let j = 0; j < 34; j++) {
      const y0 = (j / 34) ** 1.4 * h
      x.strokeStyle = `rgb(235 245 240 / ${rand(0.1, 0.55)})`
      x.beginPath()
      for (let i = 0; i <= w; i += 5) x.lineTo(i, y0 + Math.sin(i * 0.03 + j * 1.7) * (2 + j * 0.35) + rand(-1.5, 1.5))
      x.stroke()
    }
    grain(x, w, h, 14); vignette(x, w, h, 0.3)
  },
  salinas(x, w, h) {
    fill(x, w, h, '#efc9b2', '#f3e0cf', '#e9ded3')
    ridge(x, w, h, h * 0.4, 2.4, '#a98f8d')
    ridge(x, w, h, h * 0.45, 1.2, '#7d6b6c')
    x.fillStyle = '#e8d9cf'; x.fillRect(0, h * 0.5, w, h)
    const c = ['#d79b92', '#efe6dd', '#c77f7b', '#b9c7c5', '#f5eee6', '#dfb3a6']
    let y = h * 0.52
    for (let r = 0; r < 6; r++) {
      const dy = 14 + r * 13
      for (let k = -5; k < 6; k++) {
        const s = (y - h * 0.4) / h, s2 = (y + dy - h * 0.4) / h, u = w * 0.9
        x.fillStyle = c[(k * 7 + r * 5 + 70) % 6]
        x.beginPath(); x.moveTo(w / 2 + k * u * s, y); x.lineTo(w / 2 + (k + 0.93) * u * s, y); x.lineTo(w / 2 + (k + 0.93) * u * s2, y + dy - 3); x.lineTo(w / 2 + k * u * s2, y + dy - 3); x.fill()
      }
      y += dy
    }
    grain(x, w, h, 9)
  },
  chapa(x, w, h) {
    for (let i = 0; i < w; i++) {
      const v = Math.sin(i * 0.2)
      x.fillStyle = `hsl(${186 + v * 6} 17% ${45 + v * 17}%)`
      x.fillRect(i, 0, 1, h)
    }
    x.filter = 'blur(2px)'
    for (let i = 0; i < 46; i++) { x.fillStyle = `hsl(${rand(14, 28)} 62% ${rand(24, 42)}% / .6)`; const a = rand(w), b = rand() ** 2 * h; x.fillRect(a, b, rand(2, 11), rand(20, 150)); x.beginPath(); x.ellipse(a, b, rand(4, 14), rand(4, 12), 0, 0, 7); x.fill() }
    x.filter = 'none'
    grain(x, w, h, 14)
  },
}

function picture(name, w, h) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  scenes[name](c.getContext('2d', { willReadFrequently: true }), w, h)
  return c
}

// Materiales de la pizarra: texturas que se repiten sin costura.
function tile(paint, size = 512) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const x = c.getContext('2d', { willReadFrequently: true })
  const wrap = (px, py, r, f) => {
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      if (px + ox + r < 0 || px + ox - r > size || py + oy + r < 0 || py + oy - r > size) continue
      x.save(); x.translate(px + ox, py + oy); f(x); x.restore()
    }
  }
  paint(x, size, wrap)
  return `url(${c.toDataURL('image/jpeg', 0.9)})`
}

const materials = {
  corcho: () => tile((x, s, wrap) => {
    x.fillStyle = '#b98a58'; x.fillRect(0, 0, s, s)
    for (let i = 0; i < 5200; i++) {
      const r = rand(1.5, 8), a = rand(3), k = rand(0.5, 1), l = rand(37, 65), col = `hsl(${rand(26, 35)} ${rand(32, 50)}% ${l}% / .6)`
      wrap(rand(s), rand(s), r, (c) => { c.rotate(a); c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, r, r * k, 0, 0, 7); c.fill() })
    }
    for (let i = 0; i < 150; i++) {
      const r = rand(1, 4), a = rand(3), col = `hsl(22 45% ${rand(20, 32)}% / .6)`
      wrap(rand(s), rand(s), r * 2, (c) => { c.rotate(a); c.fillStyle = col; c.beginPath(); c.ellipse(0, 0, r * 1.7, r * 0.6, 0, 0, 7); c.fill() })
    }
    grain(x, s, s, 9)
  }),
  pared: () => tile((x, s, wrap) => {
    x.fillStyle = '#b9bdb7'; x.fillRect(0, 0, s, s)
    for (let i = 0; i < 1100; i++) {
      const r = rand(6, 34), a = rand(3), up = rand() > 0.5
      wrap(rand(s), rand(s), r, (c) => { c.rotate(a); c.fillStyle = up ? 'rgb(255 255 255 / .045)' : 'rgb(50 60 58 / .035)'; c.beginPath(); c.ellipse(0, 0, r, r * 0.3, 0, 0, 7); c.fill() })
    }
    grain(x, s, s, 7)
  }),
  papel: () => tile((x, s, wrap) => {
    x.fillStyle = '#ddd9cf'; x.fillRect(0, 0, s, s)
    for (let i = 0; i < 1500; i++) {
      const r = rand(4, 15), a = rand(6), dark = rand() > 0.5
      wrap(rand(s), rand(s), r, (c) => { c.rotate(a); c.strokeStyle = dark ? 'rgb(110 98 76 / .16)' : 'rgb(255 255 255 / .4)'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(0, r * 0.4, r, 0); c.stroke() })
    }
    grain(x, s, s, 5)
  }),
  liso: () => tile((x, s) => { x.fillStyle = '#3d5650'; x.fillRect(0, 0, s, s) }, 16),
}
