// Exercise the shipped ES module and WASM against an in-memory DOM and canvas.
import { JSDOM } from 'jsdom'
import { createCanvas, loadImage, ImageData } from '@napi-rs/canvas'
import fs from 'node:fs/promises'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
const dom = new JSDOM(await fs.readFile('index.html', 'utf8'), {
  url: 'http://localhost:8080',
  pretendToBeVisual: true,
})
const { window } = dom
const { document, history, location, Window } = window
const $ = (id) => document.getElementById(id)
const w = +process.argv[2] || 1280,
  h = +process.argv[3] || 800
const canvases = new WeakMap()
Object.assign(globalThis, {
  window,
  Window,
  self: window,
  document,
  history,
  location,
  ImageData,
  innerWidth: w,
  innerHeight: h,
  devicePixelRatio: 1,
  cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
  requestAnimationFrame: window.requestAnimationFrame.bind(window),
})
window.HTMLElement.prototype.scrollIntoView = function () {}
window.HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
window.HTMLDialogElement.prototype.close = function () {
  this.open = false
}
window.HTMLCanvasElement.prototype.setPointerCapture = function () {}
$('panel').getBoundingClientRect = () => ({
  right: w > 760 ? 358 : w - 10,
  top: w > 760 ? 100 : h - 312,
})
document.fonts = { ready: Promise.resolve() }
for (const id of ['texture', 'clouds']) {
  const img = $(id)
  const image = await loadImage(img.getAttribute('src'))
  Object.defineProperties(img, {
    naturalWidth: { value: image.width },
    naturalHeight: { value: image.height },
    decode: { value: async () => {} },
  })
  canvases.set(img, image)
}
window.HTMLCanvasElement.prototype.getContext = function () {
  const prev = canvases.get(this)
  if (prev && prev.width === this.width && prev.height === this.height) return prev.getContext('2d')
  const c = createCanvas(this.width, this.height)
  canvases.set(this, c)
  const ctx = c.getContext('2d'),
    draw = ctx.drawImage.bind(ctx)
  ctx.drawImage = (img, ...args) => draw(canvases.get(img) || img, ...args)
  return ctx
}
globalThis.fetch = async (url) =>
  new Response(await fs.readFile(url), {
    headers: { 'Content-Type': String(url).endsWith('.wasm') ? 'application/wasm' : 'application/gzip' },
  })
await import('../app.js')
for (let i = 0; i < 100 && ($('loading').hidden === false || !$('ratio').textContent); i++)
  await delay(50)
for (let i = 0; i < 150; i++) {
  $('search').value = 'Karnataka'
  $('search').dispatchEvent(new window.Event('input'))
  if ($('results').textContent.includes('Karnataka')) break
  await delay(50)
}
$('search').value = ''
$('results').hidden = true
await delay(100)
assert.equal($('loading').hidden, true)
assert.equal($('count').textContent, '2')
assert.match($('ratio').textContent, /2\.59/)
console.log($('ratio').textContent, $('labels').textContent)
const capture = async (name) => {
  const c = createCanvas(w, h),
    ctx = c.getContext('2d')
  ctx.fillStyle = '#070e1d'
  ctx.fillRect(0, 0, w, h)
  for (const id of ['stars', 'earth', 'map']) ctx.drawImage(canvases.get($(id)), 0, 0)
  await fs.mkdir('target', { recursive: true })
  await fs.writeFile('target/' + name + '.png', c.toBuffer('image/png'))
}
await capture('render' + w)
if (process.argv.includes('--preview')) {
  $('names').click()
  await delay(250)
  const preview = createCanvas(760, 750)
  const ctx = preview.getContext('2d')
  ctx.fillStyle = '#060d19'
  ctx.fillRect(0, 0, 760, 750)
  for (const id of ['stars', 'earth', 'map'])
    ctx.drawImage(canvases.get($(id)), 380 - (w + 285) / 2, 375 - h / 2 - 8)
  await fs.writeFile('preview.jpg', preview.toBuffer('image/jpeg', 90))
  $('names').click()
  await delay(250)
}
const click = (s) => {
  const button = document.querySelector(s)
  assert.ok(button, s)
  button.click()
}
const search = (q) => {
  $('search').value = q
  $('search').dispatchEvent(new window.Event('input'))
  console.log(q, $('results').firstElementChild?.textContent)
}
const change = (id, value, type = 'change') => {
  $(id).value = value
  $(id).dispatchEvent(new window.Event(type, { bubbles: true }))
}
const pointer = (ev, x, y, id = 1) =>
  $('map')['onpointer' + ev]({
    clientX: x,
    clientY: y,
    pointerId: id,
    preventDefault() {},
    button: 0,
    target: $('map'),
  })
const pos = () => document.querySelector('.tag')?.style.left
const initial = pos()
const ctx = $('map').getContext('2d')
const pixels = ctx.getImageData(0, 0, w, h).data
assert.ok(pixels.filter((v, i) => i % 4 === 3 && v > 0).length > 2000, 'missing outlines')
let x = w > 760 ? (w + 285) / 2 - 108 : w * 0.35,
  y = h > 650 && w > 760 ? h * 0.56 : h * 0.35
pointer('down', x, y)
pointer('move', x + 42, y + 23)
pointer('up', x + 42, y + 23)
await delay(200)
assert.notEqual(pos(), initial)
click('#share')
const moved = JSON.parse(decodeURIComponent(location.hash.slice(4)))
assert.ok(moved.l[0][2] > -6, 'Brazil moved east')
assert.equal(moved.v[0], 13, 'dragging an outline leaves the camera in place')
$('link').close()
change('angle', '90', 'input')
assert.equal($('value').textContent, '90°')
click('#zero')
assert.equal($('value').textContent, '0°')
click('#units')
assert.match($('list').textContent, /mi²/)
click('[data-color="#ff7a94"]')
assert.equal($('color').value, '#ff7a94')
click('#clear')
assert.equal($('count').textContent, '0')
search('Canada')
$('search').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
assert.match($('list').textContent, /Canada/)
click('#clear')
await delay(120)
const cx = w > 760 ? (w + 285) / 2 : w / 2,
  cy = w > 760 ? h / 2 + 8 : 60 + (h - 358) / 2
$('map').ondblclick({ clientX: cx, clientY: cy })
assert.equal($('count').textContent, '1', 'country picking')
click('#clear')
for (const q of [
  'Texas',
  'California',
  'Karnataka',
  'England',
  'Québec',
  'Africa',
  'भारत',
  'United States',
  'USSR 1960',
  'Vatican City',
]) {
  search(q)
  click('#match0')
}
assert.equal($('count').textContent, '10')
change('sort', 'desc')
assert.match($('list').firstElementChild.textContent, /Africa/)
click('#presets')
click('[data-pair="GRL Africa"]')
await delay(210)
console.log($('ratio').textContent)
await capture('example' + w)
assert.match($('ratio').textContent, /Africa/)
click('#clear')
search('India')
click('#match0')
click('[data-info="0"]')
assert.match($('facts').textContent, /Population/)
click('#facts [data-year]')
console.log($('facts').textContent)
click('#origin')
search('Japan')
click('#match0')
change('language', 'hi')
assert.match($('list').textContent, /जापान/)
click('#share')
const hash = location.hash
assert.ok(hash.startsWith('#v1='))
$('link').close()
const current = $('list').textContent
click('#clear')
window.dispatchEvent(new window.Event('hashchange'))
assert.equal($('list').textContent, current)
console.log('Share restored', current.trim().replace(/\s+/g, ' '))
click('[data-remove="0"]')
click('#plus')
click('#minus')
click('#home')
pointer('down', 120, 110)
pointer('down', 300, 150, 2)
pointer('move', 360, 160, 2)
pointer('up', 360, 160, 2)
pointer('up', 120, 110)
await delay(210)
click('#home')
await delay(100)
click('#clear')
search('Brazil')
click('#match0')
const radius = 0.47 * (w > 760 ? Math.min(h - 108, w - 445) : Math.min(h - 358, w))
pointer('down', cx, cy)
pointer('move', cx + radius * 1.03, cy)
await delay(180)
pointer('up', cx + radius * 1.03, cy)
click('#share')
const state = JSON.parse(decodeURIComponent(location.hash.slice(4)))
assert.ok(state.v[0] > 13, 'camera should orbit while dragging at the horizon')
assert.ok(state.l[0][2] > 100, 'outline follows the orbit')
console.log('PASS', w, h)
await delay(200)
window.close()
