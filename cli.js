#!/usr/bin/env node
'use strict'
const fs = require('node:fs')
const S = require('./docs/core')
try {
  const args = process.argv.slice(2)
  const help = 'node cli.js subtitles.srt pins.csv [--report|--chart]'
  if (args.includes('--help')) console.log(help)
  else {
    if (
      args.length < 2 ||
      args.length > 3 ||
      (args[2] && !['--report', '--chart'].includes(args[2]))
    )
      throw Error(help)
    const decode = (path) =>
      new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(fs.readFileSync(path))
    const doc = S.parse(decode(args[0])),
      pins = S.readPins(decode(args[1]))
    const { text, ...report } = S.retime(doc, pins)
    if (report.clipped || report.stretched || report.overlaps)
      console.error(
        `Review: ${report.clipped} clipped, ${report.stretched} collapsed, ${report.overlaps} overlaps or out of order`,
      )
    process.stdout.write(
      args[2] === '--report'
        ? JSON.stringify(report, null, 2) + '\n'
        : args[2] === '--chart'
          ? S.chart(pins)
          : text,
    )
  }
} catch (e) {
  console.error(e.message)
  process.exitCode = 2
}
