# 朝日小屋

[打开朝日小屋](https://gezhaoran123-coder.github.io/asahi-japanese/) · [云同步](https://gezhaoran123-coder.github.io/asahi-japanese/?v=4#sync) · [五十音图](https://gezhaoran123-coder.github.io/asahi-japanese/kana.html) · [每日听读](https://gezhaoran123-coder.github.io/asahi-japanese/#listen)

一座用中文学日语的清晨小屋。打开网页即可学习，电脑、平板和手机均可使用。

## 学习内容

- **五十音图** 提供平假名、片假名、罗马音和笔顺。每天可做一次默写测试，交卷后查看答案。
- **每日单词** 从 10,000 个词条中每天学习 20 个，学完即解锁键盘拼写。拼错的词会再次出现，直到全部拼对。
- **冲刺 N2** 按不同词条统计已背词数，单独记录自测拼对的数量。N5 至 N1 各阶段采用[参考词量](https://www.uec-jp.com/common/images/course_suppliers05b.pdf#page=1)。[JLPT 官方说明](https://www.jlpt.jp/e/reference/pdf/guidebook_s_e.pdf#page=10)没有公布固定分级词表，进度条仅供学习规划使用。
- **每日听读** 含 18 篇原创日语短文、AI 女声配音、注音和中文翻译。可整篇播放，逐句停顿跟读，切换语速或手动换篇。
- **中译日** 从 N5 到 N2 共 200 道练习。浏览器依据题目、句型和常见译法检查助词、时态、活用等。未能判断的译法会提示核对。

短文配音随站点发布，单词和假名的读音使用浏览器可用的日语语音。

## 跨设备同步

1. 在已有学习记录的浏览器打开[云同步](https://gezhaoran123-coder.github.io/asahi-japanese/?v=4#sync)，点「以本机进度开启同步」。请把同步码保存在自己信任的地方。
2. 用另一台设备扫码，或打开[连接已有进度](https://gezhaoran123-coder.github.io/asahi-japanese/?v=4#join)并输入同一份同步码。核对词数后确认连接。新设备已有记录时可以选择合并，重复的单词只计一次。
3. 在任一设备学习，其他已连接的设备会收到更新。断网期间先在本地保存，联网并打开页面后自动补传。所有设备按首次开启同步时的时区换日。

词表、记忆状态、拼写队列、收藏、测试记录、听读和已提交的中译日练习会一起同步。未提交的译文草稿、音量和显示偏好保留在本机。未开启同步时学习记录只保存在当前浏览器。

同步码和二维码都能授权读写，请勿公开。若仍有设备保持连接，可从「云同步」里的「连接其他设备」再次查看同步码。若丢失所有已连接设备和同步码，无法从服务器找回密钥。使用共用设备时，请等显示「已同步」后选择「断开本机」，浏览器会恢复连接前的本机记录。

## 更新网站

GitHub Pages 从 `main` 分支的 `/docs` 文件夹发布。可编辑源码在 `dist/` 中。修改源文件后运行以下命令，再将源码和重新生成的 `docs/` 一起提交。

```sh
npm ci
npm test
npm run build
```

运行 `npm start` 可以本地预览源码。学习页面由 GitHub Pages 提供。可选的云同步使用 Supabase 数据库和 Realtime，浏览器通过 Web Crypto 加密后上传。实时通知仅提示其他设备有更新。

同步配置在 `dist/sync-config.js`，只含公开的项目地址和可发布密钥。数据库结构、行级权限和版本检查见 `cloud/asahi-sync.sql`。独立部署时请使用自己的 Supabase 项目并更新配置。要重新构建浏览器端的实时连接和二维码依赖，可进入 `cloud/` 运行 `npm ci` 和 `npm run build`，然后回到根目录重新构建页面。

## 来源与授权

- 基础词汇按使用场景整理，参考[日本语日常会话语料库词表](https://www2.ninjal.ac.jp/conversation/cejc-monitor/cejc-wc.html)。拓展词汇整理自 Japanese-Chinese-thesaurus、OpenJLPT 等，具体来源与许可见[拓展词库说明](dist/assets/word-sources.txt)。拓展数据依 CC BY-SA 4.0 发布。
- 假名笔顺数据来自 [KanjiVG](https://github.com/KanjiVG/kanjivg/releases/tag/r20260714)，© 2009–2026 Ulrich Apel。提取笔画路径并调整显示，路径及其视觉改编采用 [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)。
- 字体授权见 [Zen Maru Gothic](dist/assets/fonts/OFL-zen.txt) 和 [Klee One](dist/assets/fonts/OFL-klee.txt)。
- 云同步使用的开源依赖见[授权说明](dist/assets/cloud-licenses.txt)。
- 网页插画由图像生成工具制作。短文配音使用 Sound 生成，按实际朗读剪辑和对齐。
