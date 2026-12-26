function say(english, translated) {
  return LocaleUI.text(english, translated)
}

const LocaleUI = (() => {
  // Capture the original interface before app.js reads files or builds tables.
  // Never search through transcripts, file names, imported rows or editor text.
  const labels = {
    'Local processing · No uploads': '本机处理 · 文件不上传',
    Documentation: '使用说明',
    'Report an issue': '反馈问题',
    Example: '示例',
    'Show more': '显示更多',
    Reset: '重置',
    'Find dialogue…': '搜索台词…',
    'Find dialogue': '搜索台词',
    'Keep subtitles in sync.': '把逐渐跑偏的字幕对回来。',
    'Pin dialogue to the right moments. Stretch each section independently and review every shift before saving.':
      '把几句台词对准正确时刻，分段调整其余字幕，保存前逐条检查偏移。',
    'Local video': '本地视频',
    'Open subtitles': '打开字幕',
    'Sync points': '同步锚点',
    '+ Point': '+ 添加锚点',
    'Subtitle time': '字幕时间',
    'Video time': '视频时间',
    'Load pins': '读取锚点',
    'Save pins': '保存锚点',
    'One point shifts everything. Two or more correct drift between points. Outside the pins the nearest shift stays constant.':
      '一个锚点整体平移，两个以上可分段校正漂移。最外侧锚点之外沿用最近锚点的偏移量。',
    'Close video': '关闭视频',
    'Pause at the first sound of a line, then pin the matching row below. Click the corrected time to seek.':
      '在台词开口处暂停，再为下方对应字幕设置锚点。点击校正后的时间可跳转。',
    'Save subtitles': '保存字幕',
    'Changed only': '只看已改动',
    Dialogue: '台词',
    Was: '原时间',
    Now: '新时间',
    Shift: '偏移',
    Pin: '锚定',
    'Before exporting': '导出前检查',
    'Check the shift near the start and end. Negative times clip to zero and collapsed cues become 1 ms long. Overlap counts include source overlaps or out-of-order cues. Verify against the video after retiming. Local files stay in this tab.':
      '请核对开头和结尾。负时间会被截为零，时长被压为零的字幕会延长至 1 毫秒。重叠统计也计入原有重叠或乱序字幕。调整后请结合视频复查。文件只在本机处理。',
    'Subpin · MIT · No telemetry': 'Subpin · MIT · 无遥测',
    'Check the first cues. The correction reaches before zero or collapses a cue.':
      '部分字幕时间早于零或时长被压缩到零，请复查。',
    'Fix sync points to preview.': '请先修正锚点时间。',
    Here: '锚定此处',
    'No matching cues': '没有匹配的字幕',
    'Use a subtitle file under 16 MiB.': '请选择不超过 16 MiB 的字幕文件。',
    'Video could not be decoded. Try a browser-compatible MP4.':
      '无法解码视频，请使用浏览器支持的 MP4。',
    'Ferry · example.vtt': '渡轮 · example.vtt',
  }
  const toggle = document.getElementById('language')
  const url = new URL(location.href)
  const preference = url.searchParams.get('lang')
  let chinese =
    preference === 'zh' || (!preference && navigator.language?.toLowerCase().startsWith('zh'))
  const text = (en, zh) => (chinese ? (zh ?? (Object.hasOwn(labels, en) ? labels[en] : en)) : en)
  const slots = []
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (node.parentElement.closest('script,textarea,style,code,pre,noscript,svg')) continue
    const original = node.data
    const key = original.trim().replace(/\s+/g, ' ')
    if (!Object.hasOwn(labels, key)) continue
    // Preserve whitespace around inline code, labels and buttons.
    const zh =
      original.slice(0, original.indexOf(original.trim())) +
      labels[key] +
      original.slice(original.trimEnd().length)
    const target = node
    slots.push(() => {
      if (target.isConnected) target.data = chinese ? zh : original
    })
  }
  for (const el of document.querySelectorAll('[placeholder],[aria-label]')) {
    for (const attr of ['placeholder', 'aria-label']) {
      const original = el.getAttribute(attr)
      if (original && Object.hasOwn(labels, original))
        slots.push(() => el.setAttribute(attr, text(original)))
    }
  }
  function apply() {
    document.documentElement.lang = chinese ? 'zh-CN' : 'en'
    toggle.textContent = chinese ? 'English' : '中文'
    toggle.lang = chinese ? 'en' : 'zh-CN'
    for (const change of slots) change()
  }
  let refresh = () => {}
  toggle.onclick = () => {
    chinese = !chinese
    if (location.protocol === 'http:' || location.protocol === 'https:') {
      url.searchParams.set('lang', chinese ? 'zh' : 'en')
      try {
        history.replaceState(null, '', url)
      } catch {}
    }
    apply()
    refresh()
  }
  apply()
  return {
    text,
    onChange(handler) {
      refresh = handler
    },
  }
})()
