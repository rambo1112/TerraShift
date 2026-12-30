import init, { Globe } from './pkg/terrashift.js'
import { languages, translate } from './language.js'

const $ = (id) => document.getElementById(id)
const escape = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icon = (name) => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`
const palette = ['#43f3e4', '#ffac52', '#d397ff', '#c1ee65', '#ff7a94', '#86a6ff', '#ffe966']
const pairs = [
  ['GRL', 'Africa'],
  ['GRL', 'USA'],
  ['JPN', 'GBR'],
  ['RUS', 'CAN'],
  ['BRA', 'AUS'],
  ['AUS', 'IND'],
  ['JPN', 'USA'],
  ['GRL', 'AUS'],
]
const aliases = {
  GBR: 'UK Great Britain Britain',
  USA: 'US America United States of America',
  TUR: 'Turkey Türkiye',
  CIV: 'Ivory Coast Cote d Ivoire',
  COD: 'DRC Congo Kinshasa',
  KOR: 'South Korea',
  PRK: 'North Korea',
  IND: 'Bharat Hindustan',
  ARE: 'UAE',
  NLD: 'Holland',
  MMR: 'Burma',
  CZE: 'Czech Republic Czechia',
  SWZ: 'Swaziland',
  TLS: 'East Timor',
  CHN: 'PRC',
  RUS: 'Russian Federation',
  DEU: 'Deutschland',
}
const places = new Map(),
  countries = [],
  layers = [],
  timelines = new Map()
const settings = ['borders', 'grid', 'cloudLayer', 'names']
let globe,
  active = 0,
  other = 1,
  miles = false,
  language = 'en',
  langIndex = -1
let hoverTimer, edgeFrame, lastPan
let dirty = false,
  refine = false,
  frameId = 0,
  timer,
  toastTimer,
  results = [],
  cursor = 0
let ready = false,
  drag = null,
  pinch = null,
  compass = null
const pointers = new Map()
const t = (key) => translate(language, key)
const title = (p) => p.names?.[langIndex] || p.name
const label = (p) => title(p) + (p.date ? ' · ' + p.date : '')
const context = (p) =>
  p.date
    ? t('history')
    : p.parent
      ? title(places.get(p.parent) || { name: p.parent })
      : p.region || t('continent')
const number = (n) => n.toLocaleString(language, { maximumFractionDigits: n < 1 ? 3 : n < 10 ? 2 : 0 })
const unit = () => (miles ? 'mi²' : 'km²')
const area = (p) => number(p.area / (miles ? 2.589988110336 : 1)) + ' ' + unit()
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
const pose = (i) => [...globe.pose(i)]
const camera = () => [...globe.camera()]
const layer = () => layers[active]
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
const svgShape = (p) => (p.svg ??= globe.thumbnail(p.index))
const hasModal = () => !!document.querySelector('dialog[open]')

function notify(message) {
  $('toast').textContent = message
  $('toast').hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => ($('toast').hidden = true), 2600)
}

async function dataset(name) {
  const response = await fetch(new URL('./assets/' + name + '.json.gz', import.meta.url))
  if (!response.ok) throw Error(name + ' data unavailable')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes[0] !== 31) return JSON.parse(new TextDecoder().decode(bytes))
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
}

function indexPlaces() {
  const modern = new Map()
  for (const p of countries) modern.set(normalize(p.name), p.id)
  const family = {
    'United States of America': 'USA',
    'United Kingdom of Great Britain and Ireland': 'GBR',
    'German Empire': 'DEU',
    'Russian Empire': 'RUS',
    USSR: 'RUS',
    'Qing Empire': 'CHN',
    'British Raj': 'IND',
    'Ottoman Empire': 'TUR',
    Persia: 'IRN',
    Siam: 'THA',
  }
  for (const p of places.values()) {
    const key = normalize(p.name)
    const id = p.date ? family[p.name] || modern.get(key) || key : p.id
    p.family = id
    if (!timelines.has(id)) timelines.set(id, [])
    timelines.get(id).push(p)
    p.key = key
    p.words = normalize(
      [
        p.id,
        p.iso,
        p.alias,
        aliases[p.id],
        ...(p.names || []),
        p.name === 'USSR' ? 'Soviet Union' : '',
        p.date,
        p.date && places.get(id)?.name,
      ]
        .filter(Boolean)
        .join(' '),
    )
  }
  for (const group of timelines.values()) group.sort((a, b) => (a.date || 9999) - (b.date || 9999))
}

function register(p) {
  if (p.index !== undefined) return
  const data = new Int32Array(p.rings.reduce((s, r) => s + 1 + r.length, 0))
  let i = 0
  for (const r of p.rings) {
    data[i++] = r.length / 2
    data.set(r, i)
    i += r.length
  }
  p.index = globe.register(...p.anchor, data)
  p.area = globe.area(p.index)
  delete p.rings
}

function redraw(moving = false) {
  dirty = true
  refine = moving
  clearTimeout(timer)
  hideHover()
  if (moving) timer = setTimeout(() => redraw(), 115)
  if (!frameId) frameId = requestAnimationFrame(draw)
}

function draw() {
  frameId = 0
  if (dirty) {
    globe.draw(refine, $('borders').checked, $('grid').checked, $('cloudLayer').checked)
    dirty = false
    coords(camera())
  }
  overlay()
}

function coords([lon, lat]) {
  if (lon === undefined) return
  $('coords').textContent =
    Math.abs(lat).toFixed(2) +
    '° ' +
    (lat < 0 ? 'S' : 'N') +
    '    ' +
    Math.abs(lon).toFixed(2) +
    '° ' +
    (lon < 0 ? 'W' : 'E')
}

function overlay() {
  const points = globe.overlays(active)
  const ctx = $('map').getContext('2d')
  const [, , , cx, cy, r] = camera()
  const phone = innerWidth <= 760 && (innerHeight > 610 || innerWidth < 520)
  const box = $('panel').getBoundingClientRect()
  const minX = phone ? 4 : box.right + 5
  const bottom = phone ? box.top - 6 : innerHeight - 37
  const occupied = []
  const tags = []
  for (let i = 0; i < layers.length; i++) {
    const x = points[2 * i],
      y = points[2 * i + 1]
    if (!Number.isFinite(x) || x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue
    const { place, color } = layers[i]
    ctx.lineWidth = 1.25
    if ($('names').checked) {
      const name = label(place)
      ctx.font = '750 ' + (phone ? 11 : 13) + 'px Manrope, sans-serif'
      const half = Math.min(phone ? innerWidth * 0.22 : 103, ctx.measureText(name).width / 2 + 23)
      const reach = phone ? 52 : clamp(r * 0.34, 76, 155)
      const side = Math.abs(x - cx) < 8 ? (i % 2 ? 1 : -1) : x < cx ? -1 : 1
      const tx = clamp(x + side * reach, minX + half, innerWidth - half - (phone ? 7 : 65))
      let ty = y < cy - r * 0.36 ? y + reach : y - reach
      for (const step of [0, -1, 1, -2, 2, -3, 3, -4, 4, 5, -5]) {
        const yy = clamp(ty + step * (phone ? 31 : 40), phone ? 70 : 76, bottom - 16)
        if (
          !occupied.some(
            ([a, b, w]) => Math.abs(a - tx) < w + half + 5 && Math.abs(b - yy) < (phone ? 29 : 37),
          )
        ) {
          ty = yy
          break
        }
      }
      occupied.push([tx, ty, half])
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(tx, ty)
      ctx.stroke()
      tags.push(
        `<button class="tag" data-layer="${i}" style="left:${tx}px;top:${ty}px;--tone:${color}"><span>${escape(name)}</span></button>`,
      )
    }
    ctx.beginPath()
    ctx.arc(x, y, 4, 0, Math.PI * 2)
    ctx.fillStyle = color
    ctx.fill()
    ctx.strokeStyle = '#071521'
    ctx.stroke()
  }
  $('labels').innerHTML = tags.join('')
}

function slider() {
  if (!layer()) return
  const angle = Math.round(pose(active)[2])
  $('angle').value = angle
  $('value').textContent = angle + '°'
  $('compass').querySelector('svg').style.transform = 'rotate(' + angle + 'deg)'
}

function turn(angle) {
  if (!layer()) return
  globe.turn(active, angle)
  slider()
  overlay()
}

function panel() {
  const current = layer()
  const rows = layers.map((_, i) => i)
  const order = $('sort').value
  if (order !== 'new')
    rows.sort((a, b) => {
      const p = layers[a].place,
        q = layers[b].place
      return order === 'name'
        ? title(p).localeCompare(title(q), language)
        : (p.area - q.area) * (order === 'asc' ? 1 : -1)
    })
  $('list').innerHTML = rows
    .map((i) => {
      const { place: p, color } = layers[i],
        name = escape(label(p))
      return `<div class="row ${i === active ? 'active' : ''}" style="--tone:${color}">
      <button class="select" title="${name} · ${escape(context(p))}" data-select="${i}">${svgShape(p)}<span><b>${name}</b><small>${area(p)}</small></span></button>
      <button aria-label="${t('info')} · ${name}" title="${t('info')}" data-info="${i}">${icon('info')}</button>
      <button aria-label="${t('remove')} · ${name}" title="${t('remove')}" data-remove="${i}">${icon('close')}</button>
    </div>`
    })
    .join('')
  document.querySelector('.row.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  $('count').textContent = layers.length
  for (const id of ['clear', 'rotation', 'tools', 'compass']) $(id).hidden = !current
  $('units').textContent = unit()
  if (current) {
    document.documentElement.style.setProperty('--active', current.color)
    $('color').value = current.color
    $('palette').innerHTML = palette
      .map(
        (c) =>
          `<button aria-label="${t('color')} ${c}" class="${c === current.color ? 'chosen' : ''}" data-color="${c}" style="--swatch:${c}"></button>`,
      )
      .join('')
    slider()
  }
  ratio()
}

function ratio() {
  if (layers.length < 2) {
    $('ratio').innerHTML =
      t(layers.length ? 'another' : 'empty') + ' <button id="suggest">' + t('presets') + ' →</button>'
    return
  }
  if (other === active || !layers[other]) other = (active + 1) % layers.length
  let a = layers[active],
    b = layers[other]
  if (a.place.area < b.place.area) [a, b] = [b, a]
  const name = (l) => `<b style="color:${l.color}">${escape(label(l.place))}</b>`
  const k = (a.place.area / b.place.area).toLocaleString(language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
  let msg =
    language === 'en'
      ? `${name(a)} is <strong>${k}×</strong> the size of ${name(b)}.`
      : `${name(a)} = <strong>${k}×</strong> ${name(b)}`
  if (layers.length > 2) {
    msg +=
      '<br><select id="against" aria-label="Compare with">' +
      layers
        .map(({ place }, i) =>
          i === active
            ? ''
            : `<option value="${i}" ${i === other ? 'selected' : ''}>vs. ${escape(label(place))}</option>`,
        )
        .join('') +
      '</select>'
  }
  $('ratio').innerHTML = msg
}

function select(i, locate = false) {
  if (i !== active) other = active
  active = i
  if (locate) {
    const [x, y] = pose(i)
    globe.look(x, y, camera()[2])
    redraw()
  }
  panel()
  overlay()
}

function remove(i) {
  if (!layers[i]) return
  stopGesture()
  layers.splice(i, 1)
  globe.remove(i)
  if (i < active || active >= layers.length) active = Math.max(0, active - 1)
  if (i < other) other--
  panel()
  overlay()
}

function clear() {
  stopGesture()
  while (layers.length) {
    layers.pop()
    globe.remove(layers.length)
  }
  active = 0
  other = 1
}

function add(p, position = camera(), color, angle = 0) {
  register(p)
  color ||=
    palette.find((c) => !layers.some((l) => l.color === c)) || palette[layers.length % palette.length]
  globe.add(p.index, color, position[0], position[1], angle)
  layers.push({ place: p, color })
}

function choose(p, atOrigin = false) {
  if (!p) return
  hideSearch()
  $('search').blur()
  $('search').value = ''
  fold(false)
  const i = layers.findIndex((l) => l.place === p)
  if (i >= 0) {
    select(i, !atOrigin)
    if (atOrigin) replace(p, true)
    return
  }
  register(p)
  const position = atOrigin ? globe.origin(p.index) : camera()
  add(p, position)
  // Keep small islands and districts selectable without losing the comparison center.
  if (!atOrigin && p.area < 120000 && camera()[2] < 2) {
    globe.look(position[0], position[1], Math.min(40, Math.sqrt(500000 / p.area)))
    redraw()
  }
  select(layers.length - 1)
}

function demo() {
  clear()
  globe.home()
  add(places.get('BRA'), [-6, 6])
  add(places.get('IND'), [34, 9])
  panel()
  redraw()
}

function example(a, b) {
  const p = places.get(a),
    q = places.get(b)
  if (!p || !q) return notify('Still loading this outline')
  register(q)
  const target = globe.origin(q.index)
  clear()
  add(p, target)
  add(q, target)
  globe.look(...target, clamp(Math.sqrt(14000000 / Math.max(p.area, q.area)), 1, 6))
  $('examples').close()
  fold(false)
  panel()
  redraw()
}

function fold(value) {
  $('panel').classList.toggle('folded', value)
  $('fold').setAttribute('aria-expanded', String(!value))
  overlay()
}

function showExamples() {
  $('pairs').innerHTML = pairs
    .filter((pair) => pair.every((id) => places.has(id)))
    .map(
      ([a, b]) =>
        `<button data-pair="${a} ${b}">${escape(title(places.get(a)))} <span>vs</span> ${escape(title(places.get(b)))}</button>`,
    )
    .join('')
  if (!$('examples').open) $('examples').showModal()
}

function info(i) {
  select(i)
  const { place: p, color } = layer()
  const variants = timelines.get(p.family) || []
  const yearLabel = (v) =>
    variants.some((q) => q !== v && q.date === v.date) ? label(v) : v.date || t('present')
  const names = [p.name, p.alias, aliases[p.id]].filter((s) => s && s !== title(p))
  $('facts').innerHTML = `<div style="--tone:${color}">${svgShape(p)}</div>
    <h2>${escape(label(p))}</h2><small>${escape(context(p))}</small>
    <p>${t('area')} · <b>${area(p)}</b></p>
    ${p.pop > 0 ? `<p>${t('population')} (${p.year}) · <b>${number(p.pop)}</b></p>` : ''}
    ${names.length ? `<p>${t('aliases')} · ${escape(names.join(', '))}</p>` : ''}
    ${variants.length > 1 ? `<div class="timeline">${t('years')}<div>${variants.map((v) => `<button data-year="${escape(v.id)}" aria-pressed="${v === p}" title="${escape(v.name)}">${escape(yearLabel(v))}</button>`).join('')}</div></div>` : ''}
    <button class="primary" id="origin">${icon('pin')}${t('origin')}</button>`
  if (!$('info').open) $('info').showModal()
}

function replace(p, origin = false) {
  register(p)
  const state = layers.map((l, i) => ({ ...l, position: pose(i) }))
  state[active].place = p
  if (origin) state[active].position = [...globe.origin(p.index), 0]
  const i = active,
    j = other
  clear()
  for (const { place, position, color } of state) add(place, position, color, position[2])
  active = i
  other = j
  select(i, origin)
  if (origin) {
    if ($('info').open) $('info').close()
  } else info(i)
}

function color(value) {
  if (!layer()) return
  layer().color = value
  globe.recolor(active, value)
  panel()
  overlay()
}

function search() {
  const q = normalize($('search').value)
  if (!q)
    results = ['GRL', 'USA', 'IND', 'Africa', 'JPN', 'AUS', 'CAN', 'RUS', 'GBR', 'BRA']
      .map((id) => places.get(id))
      .filter(Boolean)
  else {
    const tokens = q.split(' ')
    const scores = []
    for (const p of places.values()) {
      const key = p.key || normalize(p.name)
      const local = langIndex >= 0 ? normalize(title(p)) : key
      const extra = p.date ? 4 : p.parent ? 1 : 0
      let rank
      if (
        key === q ||
        local === q ||
        p.iso?.toLowerCase() === q ||
        p.id.toLowerCase() === q ||
        (q === 'uk' && p.id === 'GBR')
      )
        rank = 0
      else if (key.startsWith(q) || local.startsWith(q)) rank = 2
      else if (key.includes(q) || local.includes(q)) rank = 5
      else if (
        tokens.every(
          (s) =>
            key.includes(s) ||
            p.words?.includes(s) ||
            (p.parent && places.get(p.parent)?.key.includes(s)),
        )
      )
        rank = 7
      else continue
      scores.push({ p, rank: rank + extra })
    }
    scores.sort(
      (a, b) => a.rank - b.rank || a.p.key?.localeCompare(b.p.key) || (b.p.date || 0) - (a.p.date || 0),
    )
    results = scores.slice(0, 80).map((x) => x.p)
  }
  const html = results
    .map(
      (p, i) =>
        `<button id="match${i}" role="option" tabindex="-1" data-result="${i}" aria-selected="${!i}"><span>${escape(label(p))}<small>${escape(context(p))}</small></span><strong>${layers.some((l) => l.place === p) ? '✓' : '+'}</strong></button>`,
    )
    .join('')
  $('results').innerHTML = html || '<p>' + (ready ? t('none') : 'Loading…') + '</p>'
  $('results').hidden = false
  $('results').scrollTop = 0
  cursor = 0
  $('search').setAttribute('aria-expanded', 'true')
  $('search').setAttribute('aria-activedescendant', results.length ? 'match0' : '')
}

function hideSearch() {
  $('results').hidden = true
  $('search').setAttribute('aria-expanded', 'false')
  $('search').removeAttribute('aria-activedescendant')
}

function keyboard(e) {
  if (hasModal()) return
  if (e.key === 'Escape') {
    hideSearch()
    $('settings').hidden = true
    $('search').blur()
  } else if (e.target === $('search')) {
    if (e.key === 'Enter') choose(results[cursor])
    if (e.key === 'Tab') hideSearch()
    if (['ArrowUp', 'ArrowDown'].includes(e.key) && results.length) {
      e.preventDefault()
      $('match' + cursor).setAttribute('aria-selected', 'false')
      cursor = (cursor + (e.key === 'ArrowUp' ? -1 : 1) + results.length) % results.length
      $('match' + cursor).setAttribute('aria-selected', 'true')
      $('match' + cursor).scrollIntoView({ block: 'nearest' })
      $('search').setAttribute('aria-activedescendant', 'match' + cursor)
    }
  } else if (!e.target.matches('input,select')) {
    if (e.key === '/') {
      e.preventDefault()
      $('search').focus()
    }
    if (e.key === '+' || e.key === '=') zoom(1.3)
    if (e.key === '-') zoom(1 / 1.3)
    if (e.key === 'Delete' && layer()) remove(active)
    if (e.target.dataset.layer && e.key === 'Enter') select(+e.target.dataset.layer, true)
  }
}

function zoom(k, x, y) {
  const [, , , cx, cy] = camera()
  globe.zoom(k, x ?? cx, y ?? cy)
  redraw(true)
}

function rotation(e) {
  const r = $('compass').getBoundingClientRect()
  return (Math.atan2(e.clientX - r.left - r.width / 2, r.top + r.height / 2 - e.clientY) * 180) / Math.PI
}

function hideHover() {
  clearTimeout(hoverTimer)
  $('hover').hidden = true
}

function hover(x, y) {
  hideHover()
  hoverTimer = setTimeout(() => {
    if (drag || pinch || hasModal()) return
    const i = globe.hit(x, y, active)
    const p = i < 0 ? countries[globe.country_at(x, y)] : layers[i].place
    if (!p) return
    const box = $('hover')
    box.innerHTML =
      '<b>' +
      escape(label(p)) +
      '</b><span>' +
      area(p) +
      '</span>' +
      (p.pop > 0 ? '<span>' + t('population') + ' (' + p.year + ') · ' + number(p.pop) + '</span>' : '')
    box.hidden = false
    box.style.left = clamp(x + 16, 6, innerWidth - box.offsetWidth - 8) + 'px'
    box.style.top = clamp(y + 16, 6, innerHeight - box.offsetHeight - 8) + 'px'
  }, 420)
}

function stopGesture() {
  drag = null
  pinch = null
  pointers.clear()
  cancelAnimationFrame(edgeFrame)
  edgeFrame = 0
  lastPan = null
  hideHover()
}

// At the limb, orbit the camera under the grabbed point so the drag can
// continue onto the other hemisphere without stretching or losing the outline.
function edgePan(time) {
  edgeFrame = 0
  if (!drag || drag.i < 0 || drag.turn) return
  const [, , , cx, cy, r] = camera()
  const x = drag.x + drag.dx,
    y = drag.y + drag.dy
  const dx = x - cx,
    dy = y - cy,
    d = Math.hypot(dx, dy)
  if (d < r * 0.93) {
    lastPan = null
    return
  }
  const step =
    (Math.min(46, time - (lastPan ?? time)) * clamp((d / r - 0.93) * 6, 0, 1) * 0.0008 * r) / d
  lastPan = time
  globe.orbit_with_layer(drag.i, x, y, -dx * step, -dy * step)
  slider()
  redraw(true)
  edgeFrame = requestAnimationFrame(edgePan)
}

function start(e) {
  hideHover()
  if (e.button !== 0) return
  e.preventDefault()
  const x = e.clientX,
    y = e.clientY
  const tag = e.target.closest('[data-layer]')
  $('map').setPointerCapture(e.pointerId)
  pointers.set(e.pointerId, [x, y])
  if (pointers.size > 1) {
    drag = null
    pinch = pinchState()
    return
  }
  const i = tag ? +tag.dataset.layer : globe.hit(x, y, active)
  if (i >= 0) select(i)
  drag = { x, y, i, turn: e.shiftKey, id: e.pointerId, dx: 0, dy: 0 }
  // Move a label by its anchor, even if the label lies outside Earth's disk.
  if (tag) {
    const points = globe.overlays(active)
    drag.dx = points[i * 2] - x
    drag.dy = points[i * 2 + 1] - y
    overlay()
  }
}

function pinchState() {
  const [[x, y], [u, v]] = [...pointers.values()]
  return { x: (x + u) / 2, y: (y + v) / 2, d: Math.max(1, Math.hypot(x - u, y - v)) }
}

function move(e) {
  const x = e.clientX,
    y = e.clientY
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, [x, y])
  if (pinch && pointers.size >= 2) {
    const q = pinchState()
    globe.pan(q.x - pinch.x, q.y - pinch.y)
    zoom(q.d / pinch.d, q.x, q.y)
    pinch = q
    return
  }
  if (!drag || drag.id !== e.pointerId) {
    coords(globe.point(x, y))
    if (e.pointerType === 'mouse') hover(x, y)
    return
  }
  const { i, dx, dy } = drag
  if (i < 0) {
    globe.pan(x - drag.x, y - drag.y)
    redraw(true)
  } else if (drag.turn) {
    turn(((pose(i)[2] + x - drag.x + 540) % 360) - 180)
  } else {
    globe.drag(i, drag.x + dx, drag.y + dy, x + dx, y + dy)
    coords(pose(i))
    if (!edgeFrame) edgeFrame = requestAnimationFrame(edgePan)
    slider()
    overlay()
  }
  drag.x = x
  drag.y = y
}

function end(e) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = null
  if (drag?.id === e.pointerId) {
    drag = null
    lastPan = null
  }
}

function snapshot() {
  const rounded = (n) => +n.toFixed(5)
  const state = {
    v: camera().slice(0, 3).map(rounded),
    a: active,
    b: other,
    m: miles,
    s: settings.map((k) => $(k).checked),
    lang: language,
    l: layers.map(({ place, color }, i) => [place.id, color, ...pose(i).map(rounded)]),
  }
  return '#v1=' + encodeURIComponent(JSON.stringify(state))
}

async function share() {
  const hash = snapshot()
  history.replaceState(null, '', hash)
  try {
    await navigator.clipboard.writeText(location.href)
    notify(t('copied'))
  } catch {
    $('address').value = location.href
    $('link').showModal()
    $('address').select()
  }
}

function restore() {
  if (!location.hash.startsWith('#v1=')) return false
  const valid = (x, y, a) => [x, y, a].every(Number.isFinite) && Math.abs(x) <= 180 && Math.abs(y) <= 90
  try {
    const { v, a, b, m, s, lang, l } = JSON.parse(decodeURIComponent(location.hash.slice(4)))
    if (
      !Array.isArray(v) ||
      v.length !== 3 ||
      !valid(...v) ||
      !Array.isArray(l) ||
      !l.every(
        ([id, c, x, y, r]) =>
          places.has(id) && /^#[0-9a-f]{6}$/i.test(c) && valid(x, y, r) && Math.abs(r) <= 180,
      )
    )
      throw Error()
    clear()
    for (const [id, c, x, y, r] of l) add(places.get(id), [x, y], c, r)
    active = Number.isInteger(a) && layers[a] ? a : 0
    other = Number.isInteger(b) && layers[b] ? b : 1
    miles = m === true
    if (s?.length === 4) settings.forEach((key, i) => ($(key).checked = !!s[i]))
    globe.look(...v)
    setLanguage(Object.hasOwn(languages, lang) ? lang : 'en')
    redraw()
    return true
  } catch {
    notify('This comparison link could not be opened.')
    return false
  }
}

function setLanguage(code) {
  language = code
  langIndex = Object.keys(languages).indexOf(code) - 1
  document.documentElement.lang = code
  $('language').value = code
  document.querySelectorAll('[data-t]').forEach((el) => (el.textContent = t(el.dataset.t)))
  $('search').placeholder = t('search')
  $('search').setAttribute('aria-label', t('search'))
  panel()
  overlay()
}

function bind() {
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    if ('result' in d) choose(results[+d.result])
    else if ('select' in d) select(+d.select, true)
    else if ('remove' in d) remove(+d.remove)
    else if ('info' in d) info(+d.info)
    else if ('color' in d) color(d.color)
    else if ('pair' in d) example(...d.pair.split(' '))
    else if ('year' in d) replace(places.get(d.year))
    else if (b.id === 'origin') replace(layer().place, true)
    else if (b.id === 'suggest') showExamples()
  })
  document.addEventListener('pointerdown', (e) => {
    hideHover()
    if (!e.target.closest('.search')) hideSearch()
    if (!e.target.closest('aside')) $('settings').hidden = true
  })
  document.addEventListener('keydown', keyboard)
  $('ratio').onchange = (e) => {
    other = +e.target.value
    ratio()
  }
  $('angle').oninput = (e) => turn(+e.target.value)
  $('zero').onclick = () => turn(0)
  $('sort').onchange = panel
  $('units').onclick = () => {
    miles = !miles
    panel()
  }
  $('clear').onclick = () => {
    clear()
    panel()
    overlay()
  }
  $('color').oninput = (e) => color(e.target.value)
  const heading = document.querySelector('.heading')
  let startY
  heading.onpointerdown = (e) => {
    if (e.pointerType !== 'touch' || e.target.closest('button')) return
    startY = e.clientY
    heading.setPointerCapture(e.pointerId)
  }
  heading.onpointerup = (e) => {
    if (startY !== undefined && Math.abs(e.clientY - startY) > 20) fold(e.clientY > startY)
    startY = undefined
  }
  heading.onpointercancel = () => (startY = undefined)
  $('fold').onclick = () => fold(!$('panel').classList.contains('folded'))
  $('presets').onclick = showExamples
  $('share').onclick = share
  $('demo').onclick = () => {
    $('guide').close()
    demo()
  }
  $('help').onclick = () => $('guide').showModal()
  $('sources').onclick = $('creditsLink').onclick = () => $('credits').showModal()
  $('layers').onclick = () => ($('settings').hidden = !$('settings').hidden)
  $('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      notify('Fullscreen unavailable')
    }
  }
  $('plus').onclick = () => zoom(1.3)
  $('minus').onclick = () => zoom(1 / 1.3)
  $('home').onclick = () => {
    globe.home()
    redraw()
  }
  $('search').oninput = $('search').onfocus = $('search').onclick = search
  $('language').innerHTML = Object.entries(languages)
    .map(([id, name]) => `<option value="${id}">${name}</option>`)
    .join('')
  $('language').onchange = (e) => setLanguage(e.target.value)
  for (const key of settings) $(key).onchange = () => redraw()
  for (const id of ['map', 'labels']) {
    $(id).onpointerdown = start
    $(id).oncontextmenu = (e) => {
      e.preventDefault()
      const i =
        e.target.closest('[data-layer]')?.dataset.layer ?? globe.hit(e.clientX, e.clientY, active)
      if (+i >= 0) remove(+i)
    }
    $(id).addEventListener(
      'wheel',
      (e) => {
        e.preventDefault()
        zoom(
          Math.exp(clamp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0016), -0.45, 0.45)),
          e.clientX,
          e.clientY,
        )
      },
      { passive: false },
    )
  }
  $('map').onpointermove = move
  $('map').onpointerleave = hideHover
  window.addEventListener('blur', stopGesture)
  $('map').onpointerup = $('map').onpointercancel = $('map').onlostpointercapture = end
  $('map').ondblclick = (e) => {
    if (globe.hit(e.clientX, e.clientY, active) >= 0) return
    const i = globe.country_at(e.clientX, e.clientY)
    if (i >= 0) choose(countries[i], true)
    else zoom(1.5, e.clientX, e.clientY)
  }
  $('compass').onpointerdown = (e) => {
    $('compass').setPointerCapture(e.pointerId)
    compass = { x: e.clientX, y: e.clientY, moved: false }
  }
  $('compass').onpointermove = (e) => {
    if (!compass) return
    if (Math.hypot(e.clientX - compass.x, e.clientY - compass.y) > 3) compass.moved = true
    if (compass.moved) turn(rotation(e))
  }
  $('compass').onpointerup = () => {
    if (compass && !compass.moved) turn(0)
    compass = null
  }
  $('compass').onpointercancel = () => (compass = null)
  $('compass').onclick = (e) => {
    if (!e.detail) turn(0)
  }
  window.addEventListener('resize', () => {
    globe.resize(innerWidth, innerHeight, devicePixelRatio)
    redraw()
  })
  window.addEventListener('hashchange', () => {
    if (ready && !restore()) demo()
  })
}

async function boot() {
  const extras = Promise.allSettled([dataset('regions'), dataset('history')])
  await Promise.all([init(), $('texture').decode(), $('clouds').decode()])
  globe = new Globe($('texture'), $('clouds'))
  for (const line of globe.catalog().trim().split('\n')) {
    const [id, name, iso, area] = line.split('\t')
    const p = { id, name, iso, area: +area, index: countries.length, key: normalize(name) }
    places.set(id, p)
    countries.push(p)
  }
  globe.resize(innerWidth, innerHeight, devicePixelRatio)
  bind()
  demo()
  $('loading').hidden = true
  for (const result of await extras) {
    if (result.status === 'rejected') {
      console.warn(result.reason)
      notify('Some extra outlines are unavailable. Reload to retry.')
      continue
    }
    for (const [id, data] of Object.entries(result.value)) {
      if (places.has(id)) Object.assign(places.get(id), data)
      else places.set(id, { id, ...data })
    }
  }
  indexPlaces()
  ready = true
  if (location.hash) restore()
  if (!$('results').hidden) search()
  if ($('examples').open) showExamples()
  if ($('info').open) info(active)
  document.fonts.ready.then(overlay)
}

boot().catch((err) => {
  console.error(err)
  $('loading').hidden = false
  $('loading').textContent = 'Could not load Earth. Open this page over HTTP and reload.'
})
