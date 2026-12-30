# 朝日小屋

[打开朝日小屋](https://gezhaoran123-coder.github.io/asahi-japanese/) · [五十音图](https://gezhaoran123-coder.github.io/asahi-japanese/kana.html) · [每日听读](https://gezhaoran123-coder.github.io/asahi-japanese/#listen)

一座用中文学日语的清晨小屋。打开网页即可学习，电脑、平板和手机均可使用。

## 学习内容

- **五十音图** 提供平假名、片假名、罗马音和笔顺。每天可做一次默写测试，交卷后查看答案。
- **每日单词** 从 10,000 个词条中每天学习 20 个，学完即解锁键盘拼写。拼错的词会再次出现，直到全部拼对。
- **冲刺 N2** 按不同词条统计已背词数，单独记录自测拼对的数量。N5 至 N1 各阶段采用[参考词量](https://www.uec-jp.com/common/images/course_suppliers05b.pdf#page=1)。[JLPT 官方说明](https://www.jlpt.jp/e/reference/pdf/guidebook_s_e.pdf#page=10)没有公布固定分级词表，进度条仅供学习规划使用。
- **每日听读** 含 18 篇原创日语短文、AI 女声配音、注音和中文翻译。可整篇播放，逐句停顿跟读，切换语速或手动换篇。
- **中译日** 从 N5 到 N2 共 200 道练习。浏览器依据题目、句型和常见译法检查助词、时态、活用等。未能判断的译法会提示核对。

学习进度保存在当前网址的浏览器存储中，换网址、设备或浏览器不会自动同步。短文配音随站点发布，单词和假名的读音使用浏览器可用的日语语音。

## 更新网站

GitHub Pages 从 `main` 分支的 `/docs` 文件夹发布。可编辑源码在 `dist/` 中。修改源文件后运行以下命令，再将源码和重新生成的 `docs/` 一起提交。

```sh
npm ci
npm test
npm run build
```

运行 `npm start` 可以本地预览源码。网站运行时只需要静态文件。

## 来源与授权

- 基础词汇按使用场景整理，参考[日本语日常会话语料库词表](https://www2.ninjal.ac.jp/conversation/cejc-monitor/cejc-wc.html)。拓展词汇整理自 Japanese-Chinese-thesaurus、OpenJLPT 等，具体来源与许可见[拓展词库说明](dist/assets/word-sources.txt)。拓展数据依 CC BY-SA 4.0 发布。
- 假名笔顺数据来自 [KanjiVG](https://github.com/KanjiVG/kanjivg/releases/tag/r20260714)，© 2009–2026 Ulrich Apel。提取笔画路径并调整显示，路径及其视觉改编采用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。
- 字体授权见 [Zen Maru Gothic](dist/assets/fonts/OFL-zen.txt) 和 [Klee One](dist/assets/fonts/OFL-klee.txt)。
- 网页插画由图像生成工具制作。短文配音使用 Sound 生成，按实际朗读剪辑和对齐。
