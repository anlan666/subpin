'use strict'
const $ = (selector, root = document) => root.querySelector(selector)
const esc = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
function notice(message = '', bad = false) {
  const banner = $('#notice')
  banner.textContent = say(message)
  banner.classList.toggle('bad', bad)
}
function save(name, data, mime = 'application/json') {
  const href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: mime }))
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 60000)
}
function pick(id, accept, handler, multiple = false) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.multiple = multiple
  input.hidden = true
  document.body.append(input)
  $(id).onclick = () => input.click()
  input.onchange = async () => {
    const files = Array.from(input.files)
    input.value = ''
    if (!files.length) return
    try {
      await handler(multiple ? files : files[0])
    } catch (error) {
      notice(error.message, true)
    }
  }
}
function drop(zone, handler, multiple = false) {
  const target = $(zone)
  target.addEventListener('dragover', (e) => {
    e.preventDefault()
    target.classList.add('drag')
  })
  target.addEventListener('dragleave', () => target.classList.remove('drag'))
  target.addEventListener('drop', async (e) => {
    e.preventDefault()
    target.classList.remove('drag')
    const files = Array.from(e.dataTransfer.files)
    if (!files.length) return
    try {
      await handler(multiple ? files : files[0])
    } catch (error) {
      notice(error.message, true)
    }
  })
}
async function readText(file, maxMiB = 32) {
  if (file.size > maxMiB * 1048576) throw Error(`Choose a file under ${maxMiB} MiB.`)
  return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
}

const { parse, time, clock, readPins, pinFile, retime } = Subpin
let source,
  points,
  result,
  mediaUrl,
  limit = 100
const video = $('#video')
const short = (t) => clock(t).replace(/^00:/, '')
function resetPoints(pins) {
  points = pins.map((p) => p.map((ms) => clock(ms)))
  renderPins()
}
function renderPins() {
  $('#points').innerHTML = points
    .map(
      ([a, b], i) =>
        `<div class="pinRow"><input spellcheck="false" data-i="${i}" data-k="0" aria-label="${say('Source', '字幕时间')} ${i + 1}" value="${esc(a)}"><input spellcheck="false" data-i="${i}" data-k="1" aria-label="${say('Target', '视频时间')} ${i + 1}" value="${esc(b)}"><button aria-label="${say('Delete point', '删除锚点')} ${i + 1}" data-remove="${i}">×</button></div>`,
    )
    .join('')
  update()
}
function pins() {
  return points.map((row) => row.map(time))
}
function update() {
  result = null
  try {
    const list = pins()
    result = retime(source, list)
    $('#chart').innerHTML = Subpin.chart(list)
    $('#stats').textContent = say(
      `${source.cues.length} cues · ${result.clipped} clipped · ${result.stretched} collapsed · ${result.overlaps} overlaps / out of order`,
      `${source.cues.length} 条字幕 · 截断 ${result.clipped} 条 · 压缩至零 ${result.stretched} 条 · 重叠或乱序 ${result.overlaps} 条`,
    )
    notice(
      result.clipped || result.stretched
        ? 'Check the first cues. The correction reaches before zero or collapses a cue.'
        : '',
      !!(result.clipped || result.stretched),
    )
  } catch (e) {
    notice(e.message, true)
    $('#chart').replaceChildren()
    $('#stats').textContent = say('Fix sync points to preview.')
  }
  $('#savePins').disabled = $('#export').disabled = !result
  rows()
  paintVideo()
}
function rows() {
  if (!result) {
    $('#cues').replaceChildren()
    $('#more').hidden = true
    return
  }
  const q = $('#search').value.toLowerCase()
  const found = source.cues.filter(
    (c, i) =>
      (!$('#shifted').checked || result.rows[i].shift !== 0 || result.rows[i].end !== c.end) &&
      c.text.toLowerCase().includes(q),
  )
  $('#more').hidden = found.length <= limit
  $('#cues').innerHTML =
    found
      .slice(0, limit)
      .map((c) => {
        const r = result.rows[c.id - 1]
        return `<tr><td>${esc(c.text)}</td><td>${short(c.start)}</td><td>${mediaUrl ? ' <button data-seek="' + r.start + '">' + short(r.start) + '</button>' : short(r.start)}</td><td>${r.shift >= 0 ? '+' : ''}${r.shift}ms</td><td><button data-pin="${c.id - 1}" aria-label="${say('Pin cue', '锚定字幕')} ${c.id}">${mediaUrl ? say('Here') : '+'}</button></td></tr>`
      })
      .join('') || `<tr><td colspan="5">${say('No matching cues')}</td></tr>`
}
function addPoint(x, y) {
  const i = points.findIndex((p) => {
    try {
      return time(p[0]) === x
    } catch {
      return false
    }
  })
  if (i !== -1) {
    if (mediaUrl) points[i][1] = clock(y)
    renderPins()
    $('#points').children[i].querySelectorAll('input')[1].focus()
    return
  }
  points.push([clock(x), clock(y)])
  renderPins()
  const field = $('#points').lastElementChild.querySelectorAll('input')[1]
  field.focus()
  field.select()
}
$('#points').oninput = (e) => {
  const { i, k } = e.target.dataset
  points[i][k] = e.target.value
  update()
}
$('#points').onclick = (e) => {
  const i = e.target.dataset.remove
  if (i === undefined) return
  points.splice(Number(i), 1)
  if (!points.length) points.push(['0', '0'])
  renderPins()
}
$('#add').onclick = () => {
  try {
    const current = pins(),
      max = Math.max(...current.map((p) => p[0]))
    const start = source.cues.find((c) => c.start > max)?.start ?? max + 1000
    addPoint(start, Math.max(0, Subpin.mapping(current)(start)))
  } catch (e) {
    notice(e.message, true)
  }
}
$('#cues').onclick = (e) => {
  const { pin, seek } = e.target.dataset
  if (seek !== undefined) {
    video.currentTime = Number(seek) / 1000
    return
  }
  if (pin === undefined) return
  const now = mediaUrl ? Math.round(video.currentTime * 1000) : result.rows[pin].start
  const start = source.cues[pin].start
  if (points.length === 1 && time(points[0][0]) === 0 && time(points[0][1]) === 0) points = []
  addPoint(start, now)
}
function paintVideo() {
  if (!mediaUrl) return
  const ms = Math.round(video.currentTime * 1000)
  $('#playhead').textContent = clock(ms)
  $('#subtitle').textContent = (result?.rows || [])
    .filter((c) => c.start <= ms && ms < c.end)
    .map((c) => source.cues[c.id - 1].text.replace(/<[^>]*>/g, ''))
    .join('\n')
}
function closeVideo() {
  video.pause()
  video.removeAttribute('src')
  video.load()
  if (mediaUrl) URL.revokeObjectURL(mediaUrl)
  mediaUrl = null
  $('#videoPanel').hidden = true
  if (source) rows()
}
function use(text, name, pairs) {
  const doc = parse(text)
  source = doc
  $('#name').textContent = name
  $('#search').value = ''
  $('#shifted').checked = false
  limit = 100
  resetPoints(pairs)
}
const load = async (f) =>
  use(
    new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await f.arrayBuffer()),
    f.name,
    [[0, 0]],
  )
async function open(f) {
  if (f.size > 16 * 1048576) throw Error('Use a subtitle file under 16 MiB.')
  await load(f)
}
pick('#open', '.srt,.vtt', open)
drop('#drop', open)
pick('#media', 'video/*', (f) => {
  closeVideo()
  mediaUrl = URL.createObjectURL(f)
  video.src = mediaUrl
  $('#videoPanel').hidden = false
  rows()
  paintVideo()
})
video.ontimeupdate = paintVideo
video.onerror = () => {
  if (mediaUrl) {
    closeVideo()
    notice('Video could not be decoded. Try a browser-compatible MP4.', true)
  }
}
$('#clearVideo').onclick = closeVideo
pick('#loadPins', '.csv,.txt', async (f) => {
  const list = readPins(await readText(f, 1))
  Subpin.mapping(list)
  resetPoints(list)
})
$('#savePins').onclick = () => save('pins.csv', pinFile(pins()), 'text/csv')
$('#export').onclick = () =>
  save(
    source.vtt ? 'retimed.vtt' : 'retimed.srt',
    result.text,
    source.vtt ? 'text/vtt' : 'text/plain',
  )
$('#more').onclick = () => {
  limit += 100
  rows()
}
$('#search').oninput = $('#shifted').onchange = () => {
  limit = 100
  rows()
}
$('#clear').onclick = () => resetPoints([[0, 0]])
$('#demo').onclick = () => {
  closeVideo()
  use(Subpin.example, say('Ferry · example.vtt'), Subpin.demoPins)
}
$('#demo').click()

LocaleUI.onChange(renderPins)
