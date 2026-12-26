# Subpin

The opening line is 350 ms early. Halfway through, it is 1.6 seconds early. At the end, the error is only 450 ms. **A single offset won't fix this.** Pin a few lines to a local video and retime SRT or WebVTT piece by piece.

[Adjust the example](https://anlan666.github.io/subpin/) · [中文说明](README.zh-CN.md) · [Before](examples/ferry.vtt) → [After](examples/retimed.vtt) · [MIT](LICENSE)

![A drift curve rising to 1600 ms halfway through three pins](media/shift.svg)

## Match the dialogue

1. Choose **Open subtitles**. Optionally select a **Local video** your browser can play. Both stay on the device. To run offline, extract the [ZIP](https://github.com/anlan666/subpin/archive/refs/heads/main.zip) and open `docs/index.html`.
2. Pause at the first sound of a line. Click **Here** on its row to pair the original cue start with the playhead. Without video, click **+** on a row and enter the target time. The first row pin replaces the initial identity point.
3. Repeat near another drift change. Click a corrected timestamp to seek in the video. Review clipped or overlapping cues and save the subtitle file. Export pins to apply the same map to other tracks with the same source timing.

### What happens between pins?

With one pin the offset is constant. Between two points Subpin interpolates linearly. Outside the pinned region it holds the closest offset. A cue's start and end are transformed independently. Source and target pins must both be strictly increasing. With these [three points](examples/pins.csv) the 8-second cue moves to 8.933 seconds.

```csv
source,target
00:00:01.000,00:00:01.350
00:00:16.000,00:00:17.600
00:00:37.000,00:00:37.450
```

## CLI

Node.js 20+, no runtime packages. Use decimal points in the two-column pin CSV. Times may also be written in seconds.

```sh
node cli.js examples/ferry.vtt examples/pins.csv > synced.vtt
node cli.js examples/ferry.vtt examples/pins.csv --report
node cli.js examples/ferry.vtt examples/pins.csv --chart > shift.svg
node --test
```

## Boundaries

- Supports UTF-8 SRT and standalone [WebVTT](https://w3c.github.io/webvtt/) with millisecond timing lines and blank-line-separated cues. Preserves identifiers, settings, cue text, a BOM and the first line-ending convention. Timestamps are normalized with hours.
- WebVTT inline timestamps follow the transformation. Invalid inline positions stop export. Segmented HLS timestamp maps are unsupported. Preview is plain text and does not reproduce advanced cue layout.
- Negative starts clamp to zero. Collapsed cues receive 1 ms and a warning. Existing overlaps and out-of-order cues are reported. Adjust pins and review them against the video. No automatic scene detection or speech recognition.
- Browser subtitle input is capped at 16 MiB. A pin file carries times only. Share a short invented cue to reproduce a bug.

<!-- portable -->

## Carry a single HTML file

Open the demo in [English](https://anlan666.github.io/subpin/?lang=en) or [简体中文](https://anlan666.github.io/subpin/?lang=zh). Switch languages from the header. With Node.js 20+ you can also turn a reviewed checkout into one self-contained file. Keep it on a USB drive or use it on a machine without internet access.

```sh
node scripts/standalone.js > subpin.html
node --test
```

Open `subpin.html` in a modern desktop browser. Each script, the stylesheet, the icon and the MIT license are included. The builder reads the checked-in files only. It has no access to a browser session. Documentation links still need a network connection.

<!-- related -->

## Related tools

Use [Caption Fold](https://github.com/anlan666/caption-fold) to check line breaks and reading speed in CJK subtitles. [Browse all ten demos](https://anlan666.github.io/anlan3422/).
