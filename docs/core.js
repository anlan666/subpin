'use strict'
const Subpin = (() => {
  const stamp = '(?:\\d{2,}:)?\\d{2}:\\d{2}[.,]\\d{3}'
  const lineRE = new RegExp('^(\\s*)(' + stamp + ')(\\s+-->\\s+)(' + stamp + ')(.*)$')
  const inline = new RegExp('<(' + stamp + ')>', 'g')
  function time(s) {
    if (typeof s !== 'string') throw Error('Expected a time string')
    s = s.trim().replace(',', '.')
    if (/^\d+(?:\.\d{1,3})?$/.test(s)) {
      const ms = Math.round(Number(s) * 1000)
      if (Number.isSafeInteger(ms)) return ms
    }
    const m = s.match(/^(?:(\d+):)?(\d{1,2}):([0-5]\d)(?:\.(\d{1,3}))?$/)
    if (!m || Number(m[2]) > 59) throw Error('Use seconds or hh:mm:ss.mmm, e.g. 01:23.400')
    const ms =
      ((Number(m[1] || 0) * 60 + Number(m[2])) * 60 + Number(m[3])) * 1000 +
      Number((m[4] || '').padEnd(3, '0'))
    if (!Number.isSafeInteger(ms)) throw Error('Time too large')
    return ms
  }
  function clock(ms, comma = false) {
    if (!Number.isSafeInteger(ms) || ms < 0) throw Error('Expected a nonnegative millisecond time')
    const pad = (n) => String(n).padStart(2, '0')
    return (
      [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
        .map(pad)
        .join(':') +
      (comma ? ',' : '.') +
      String(ms % 1000).padStart(3, '0')
    )
  }
  function parse(text) {
    const bom = text.startsWith('\uFEFF') ? '\uFEFF' : ''
    const eol = text.match(/\r\n|\r|\n/)?.[0] || '\n'
    const lines = text.slice(bom.length).split(/\r\n|\r|\n/)
    const vtt = /^WEBVTT(?:$|\s)/.test(lines[0]),
      cues = []
    if (vtt && lines.some((line) => /^X-TIMESTAMP-MAP=/i.test(line)))
      throw Error('Segmented HLS timing maps are not supported')
    let i = 0
    while (i < lines.length) {
      if (!lines[i].trim()) {
        i++
        continue
      }
      const first = i
      while (i < lines.length && lines[i].trim()) i++
      if (vtt && (first === 0 || /^(NOTE(?:\s|$)|STYLE$|REGION$)/.test(lines[first]))) continue
      let idx = first
      if (!lineRE.test(lines[first]) && first + 1 < i) idx++
      const m = lines[idx].match(lineRE)
      if (!m || (m[5] && !/^\s/.test(m[5])))
        throw Error(
          `Invalid cue timing near line ${first + 1}. Check blank lines and milliseconds.`,
        )
      const start = time(m[2]),
        end = time(m[4])
      if (end <= start) throw Error(`Cue ends before or at its start on line ${idx + 1}`)
      const body = lines.slice(idx + 1, i)
      if (body.some((x) => lineRE.test(x))) throw Error('Missing blank line before next cue')
      cues.push({
        id: cues.length + 1,
        idx,
        start,
        end,
        prefix: m[1],
        arrow: m[3],
        suffix: m[5],
        body,
        text: body.join('\n'),
      })
    }
    if (!cues.length) throw Error('No SRT or WebVTT cues found')
    return { vtt, lines, eol, bom, cues }
  }
  function mapping(pins) {
    if (!pins.length) throw Error('Add at least one sync point')
    const a = pins.map((x) => [...x]).sort((a, b) => a[0] - b[0])
    for (const [i, p] of a.entries()) {
      if (p.length !== 2 || p.some((x) => !Number.isSafeInteger(x) || x < 0))
        throw Error('Pins must be nonnegative integer milliseconds')
      if (i && (p[0] <= a[i - 1][0] || p[1] <= a[i - 1][1]))
        throw Error('Both timelines must increase. Remove duplicate or crossing pins.')
    }
    return (ms) => {
      let lo = 0,
        hi = a.length
      while (lo < hi) {
        const m = (lo + hi) >>> 1
        if (a[m][0] <= ms) lo = m + 1
        else hi = m
      }
      if (lo === 0) return ms + (a[0][1] - a[0][0])
      const [x, y] = a[lo - 1]
      if (lo === a.length) return ms + (y - x)
      const [u, v] = a[lo]
      return y + Math.round(((ms - x) / (u - x)) * (v - y))
    }
  }
  function retime(doc, pins) {
    const map = mapping(pins),
      lines = [...doc.lines],
      rows = []
    let clipped = 0,
      stretched = 0,
      overlaps = 0,
      high = 0
    for (const c of doc.cues) {
      const raw = map(c.start),
        rawEnd = map(c.end)
      const start = Math.max(0, raw),
        end = Math.max(start + 1, rawEnd)
      if (raw < 0) clipped++
      if (rawEnd <= start) stretched++
      if (start < high) overlaps++
      high = Math.max(high, end)
      lines[c.idx] = c.prefix + clock(start, !doc.vtt) + c.arrow + clock(end, !doc.vtt) + c.suffix
      if (doc.vtt) {
        let prev = start
        c.body.forEach((line, i) => {
          lines[c.idx + 1 + i] = line.replace(inline, (_, word) => {
            const at = map(time(word))
            if (at <= prev || at >= end)
              throw Error('Inline timestamp would fall outside cue ' + c.id)
            prev = at
            return '<' + clock(at) + '>'
          })
        })
      }
      rows.push({ id: c.id, start, end, shift: start - c.start })
    }
    return { text: doc.bom + lines.join(doc.eol), rows, clipped, stretched, overlaps }
  }
  function readPins(text) {
    return text
      .replace(/^\uFEFF/, '')
      .split(/\r\n?|\n/)
      .map((x) => x.trim())
      .filter((x) => x && !x.startsWith('#') && x !== 'source,target')
      .map((x) => {
        const parts = x.split(',')
        if (parts.length !== 2)
          throw Error('Use one source,target pair per line and decimal points')
        return parts.map(time)
      })
  }
  function pinFile(pins) {
    mapping(pins)
    return (
      'source,target\n' +
      [...pins]
        .sort((a, b) => a[0] - b[0])
        .map(([x, y]) => clock(x) + ',' + clock(y))
        .join('\n') +
      '\n'
    )
  }
  const example =
    'WEBVTT\n\nintro\n00:00:01.000 --> 00:00:03.800 align:start\nThe last ferry leaves at eight.\n\n00:00:08.000 --> 00:00:10.700\nI can see its lights.\n\n00:00:16.000 --> 00:00:18.100\n快一点，我们赶得上。\n\n00:00:22.000 --> 00:00:24.700\nWait for the bell.\n\n00:00:29.000 --> 00:00:31.000\nThere it is.\n\n00:00:37.000 --> 00:00:40.000\nWe made it.\n'
  const demoPins = [
    [1000, 1350],
    [16000, 17600],
    [37000, 37450],
  ]
  function chart(pins) {
    mapping(pins)
    const points = [...pins].sort((a, b) => a[0] - b[0])
    let limit = 1,
      span = 1
    for (const [x, y] of points) {
      limit = Math.max(limit, Math.abs(y - x))
      span = Math.max(span, x)
    }
    const xy = points.map(([x, y]) => [24 + (372 * x) / span, 137 - (71 * (y - x)) / limit])
    const dots = xy
      .filter((_, i) => i % Math.ceil(xy.length / 128) === 0)
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#a34024"/>`)
    const line = [[24, xy[0][1]], ...xy, [396, xy.at(-1)[1]]].map((p) => p.join(',')).join(' ')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="250" viewBox="0 0 420 250" role="img" aria-label="Time correction between sync points"><rect width="420" height="250" rx="15" fill="#fff3e2"/><g font-family="monospace" fill="#814229" font-size="14"><text x="22" y="29">SHIFT / ${points.length} PINS</text><text x="397" y="29" text-anchor="end">±${limit} ms</text><path d="M24 137h372" stroke="#987f6c" stroke-dasharray="4 4"/><polyline points="${line}" fill="none" stroke="#a34024" stroke-width="3"/>${dots.join('')}<text x="23" y="232">0 s</text><text x="397" y="232" text-anchor="end">${span / 1000} s</text></g></svg>`
  }

  return { chart, time, clock, parse, mapping, retime, readPins, pinFile, example, demoPins }
})()
if (typeof module !== 'undefined') module.exports = Subpin
