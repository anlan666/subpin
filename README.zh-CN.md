# Subpin · 多锚点字幕校时

[在线调整](https://anlan666.github.io/subpin/?lang=zh) · [English](README.md) · [原字幕](examples/ferry.vtt) · [新字幕](examples/retimed.vtt)

页面右上角可切换中英文。文中的英文按钮名对应英文界面。

一段视频开头字幕早了 350 毫秒，中段早了 1.6 秒，末尾只早 450 毫秒。用三个同步点就能分段修正。示例中第 8 秒的台词会移到第 8.933 秒。

![三个同步点的校正曲线](media/shift.svg)

打开字幕，可选本地视频。暂停在某句台词刚响起的位置，点击对应行的 **Here**。没有视频时，点击行内 **+** 并填写目标时间。建议再找几个转折点。点击修正时间可定位回视频，确认后保存字幕或导出锚点 CSV。

一个锚点让整条字幕平移。多个锚点之间线性插值，超出范围保持最近锚点的偏移量。起止时间分别计算。锚点在两条时间线上都必须递增。

直接打开源码内的 `docs/index.html` 可离线使用。命令行需要 Node.js 20+。

```sh
node cli.js examples/ferry.vtt examples/pins.csv > synced.vtt
node cli.js examples/ferry.vtt examples/pins.csv --report
node --test
```

支持 UTF-8 SRT 和独立 WebVTT，保留原文、标识和时间行设置，处理行内时间标签。网页字幕文件上限 16 MiB。不支持 HLS 的分段时间映射。小于零的开始时间会裁到零，压缩至无长度的字幕会保留 1 毫秒并提示。请复查这些字幕、原片重叠与乱序条目。

<!-- portable -->

## 打包为单个网页

在仓库根目录用 Node.js 20 或更新版本运行下面的命令。生成的 `subpin.html` 自带脚本、样式、图标和 MIT 许可证。可以复制到另一台机器离线使用，外部文档链接仍需要联网。

```sh
node scripts/standalone.js > subpin.html
node --test
```

<!-- related -->

## 相关工具

[用 Caption Fold 检查中文字幕断行和语速](https://github.com/anlan666/caption-fold) · [浏览全部十款工具](https://anlan666.github.io/anlan3422/?lang=zh)
