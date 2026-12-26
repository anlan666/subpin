const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const S = require('..')
const srt = '\uFEFF1\r\n00:00:01,020 --> 00:00:02,500\r\n早安，世界\r\nsecond line\r\n'
test('single offset preserves BOM, text and CRLF', () => {
  const r = S.retime(S.parse(srt), [[1000, 1250]])
  assert.equal(r.text, srt.replace('01,020', '01,270').replace('02,500', '02,750'))
})
test('nearest correction is constant outside pins, interpolation within', () => {
  const map = S.mapping([
    [3000, 3500],
    [1000, 800],
  ])
  assert.deepEqual([0, 1000, 2000, 3000, 4000].map(map), [-200, 800, 2150, 3500, 4500])
})
test('crossing and duplicate points are rejected', () => {
  for (const d of [
    [
      [0, 0],
      [0, 1],
    ],
    [
      [1, 20],
      [2, 19],
    ],
    [
      [1, 20],
      [2, 20],
    ],
    [],
    [[0, -1]],
  ])
    assert.throws(() => S.mapping(d))
})
test('clipping is explicit and preserves one millisecond', () => {
  const r = S.retime(S.parse(srt), [[5000, 0]])
  assert.equal(r.clipped, 1)
  assert.equal(r.stretched, 1)
  assert.deepEqual([r.rows[0].start, r.rows[0].end], [0, 1])
})
test('settings, IDs, notes, regions and style survive', () => {
  const doc = S.parse(
    'WEBVTT\n\nNOTE test --> metadata\n\nREGION\nid:abc\n\nSTYLE\n::cue {color:red}\n\ncue-1\n00:01.000 --> 00:03.000 align:start\nhello\n',
  )
  const r = S.retime(doc, [[0, 500]])
  assert.match(r.text, /NOTE test --> metadata/)
  assert.match(r.text, /id:abc/)
  assert.match(r.text, /::cue/)
  assert.match(r.text, /cue-1\n00:00:01.500 --> 00:00:03.500 align:start/)
})
test('inline karaoke timestamps follow the map', () => {
  const doc = S.parse('WEBVTT\n\n00:01.000 --> 00:03.000\nHi <00:02.000>all')
  assert.match(S.retime(doc, [[0, 500]]).text, /<00:00:02.500>/)
  assert.throws(() => S.retime(doc, [[6000, 10]]), /Inline/)
})
test('cue ends are independently mapped', () => {
  const r = S.retime(S.parse(srt), [
    [0, 0],
    [5000, 7500],
  ])
  assert.equal(r.rows[0].end, 3750)
  assert.equal(r.rows[0].start, 1530)
})
test('invalid and missing delimiters do not silently lose cues', () => {
  for (const x of [
    '',
    '00:00:00,100 --> 00:00:00,090\nx',
    '00:00:00,000 --> 00:00:01,000\nx\n00:00:02,000 --> 00:00:03,000\ny',
    'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000\n',
  ])
    assert.throws(() => S.parse(x))
})
test('large hours and decimal seconds', () => {
  assert.equal(S.clock(S.time('115:02:03.4')), '115:02:03.400')
  assert.equal(S.time('20.4'), 20400)
  assert.equal(S.time('01:02,03'), 62030)
  assert.throws(() => S.time('00:70.200'))
})
test('pins are portable sorted CSV', () => {
  assert.deepEqual(
    S.readPins(
      S.pinFile([
        [2000, 3000],
        [0, 10],
      ]),
    ),
    [
      [0, 10],
      [2000, 3000],
    ],
  )
  assert.throws(() => S.readPins('1,2,3'))
})
test('identity round trip for canonical examples', () => {
  assert.equal(S.retime(S.parse(S.example), [[0, 0]]).text, S.example)
  assert.equal(S.retime(S.parse(srt), [[0, 0]]).text, srt)
})
test('fixture has expected shifts at all pins', () => {
  const r = S.retime(S.parse(S.example), S.demoPins)
  assert.deepEqual(
    r.rows.map((c) => c.shift),
    [350, 933, 1600, 1271, 888, 450],
  )
  assert.equal(r.text, fs.readFileSync('examples/retimed.vtt', 'utf8'))
})
test('strictly increasing pins yield a monotone rounded map', () => {
  const m = S.mapping([
    [25, 37],
    [110, 42],
    [210, 980],
    [630, 1032],
  ])
  for (let i = 1; i < 820; i++) assert.ok(m(i) >= m(i - 1))
})
test('source overlap report', () => {
  const doc = S.parse(
    '1\n00:00:01,000 --> 00:00:03,000\nfirst\n\n2\n00:00:02,000 --> 00:00:04,000\nsecond',
  )
  assert.equal(S.retime(doc, [[0, 0]]).overlaps, 1)
})
