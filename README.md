# 小满 · 数字华容道

把 1 到 8 排整齐，需要几步？一个打开就能玩的互动小网站，**不用注册、不用安装、没有服务器和追踪脚本**。

![小满数字华容道：暖纸色背景、深蓝颜色和大号数字棋盘](docs/screenshots/gameplay.png)

## 直接玩

**在线试玩：** [https://xiaoman-slide.xudongdedong.workers.dev](https://xiaoman-slide.xudongdedong.workers.dev)  
**源码仓库：** [xudongdedong1988/xiaoman-slide](https://github.com/xudongdedong1988/xiaoman-slide)　·　[交付记录](docs/DELIVERY.md)

本地：下载本仓库，用现代浏览器打开 `index.html`。也可在仓库目录运行 `npm run dev`，打开终端显示的本地地址。

## 怎么玩

- 空格右边的数字，往左滑。
- 一格挨着空格的数字，也可以点一下。键盘方向键表示这格数字要往哪里滑。
- 把数字从小到大排好，最后一格留空，就完成了。
- 「悔一步」回去改走法；「重新开局」回到同一局最开始的数字排列。

3 × 3 可以先试，4 × 4 可以慢慢挑战。计时从第一次挪动开始，暂停和已耗时会在刷新后恢复。可以打开「玩法」看完整帮助。

## 项目说明

- **为什么做它、范围与验收：** [项目 Brief](PROJECT_BRIEF.md)
- **执行、测试和上线记录：** [交付记录](docs/DELIVERY.md)
- **对独立子模块公开的使用方式：** [解谜引擎说明](docs/ENGINE.md)

数据和个性化成绩只存在当前浏览器的本地存储中，不会上云。清除站点数据会清掉记录。无账户、排行榜或在线对战。没有额外依赖；改游戏前不需要先学框架或搭建数据库。

## 运行和测试

需要 Node.js ≥ 22；没有 `npm install` 步骤，也不下载游戏依赖。

```sh
npm test             # 解谜核心、发牌可解性、持久化与账号无关的本地记录
npm run check        # 静态语法和项目一致性检查
npm run dev          # 本地静态服务，Ctrl+C 退出
```

在 macOS 且已安装 Chrome 的电脑上，可用 `npm run test:browser` 检查真实键盘、点击、拖动、刷新后进度、完成分享，以及桌面与手机尺寸。这个脚本通过 Chrome DevTools Protocol 驱动本机浏览器，不下载游戏依赖，也不写入游戏项目依赖。

`npm run build` 会生成独立的 `dist/` 目录。`npm run test:deployment` 与 `tests/anonymous.mjs` 分别检查公网文件的散列一致性和匿名手机浏览器里的实际移动。

拿到 GitHub 写入授权后，`npm run publish:github` 可创建公开仓库、推送、回填页脚链接并重新部署；令牌只从 `GITHUB_TOKEN` 环境变量读取。

## 目录

```text
index.html             视觉与可访问的语义页面
styles.css             响应式棋盘与动效
src/                  页面交互、输入和浏览器适配
engine.js              依赖为零的棋盘规则与可解发牌
persistence.js         版本化的本地保存
tests/                 自动回归与浏览器验收
docs/                  验证证据、实拍与发布记录
```

## 改它、发布它

- 想换配色或字体：改 `styles.css`。颜色有变量名，不必搜索散落的色值。
- 想换字号、提示或棋盘大小：看 `engine.js` 的尺寸定义、`index.html` 与页面文案，再运行测试。
- 发布：`npm run build` 后运行 `wrangler deploy`；Cloudflare Workers 静态资源配置见 `wrangler.jsonc`。当前在线地址已部署，无需数据库或服务端脚本。

这是一份新手也方便逐步阅读的开源项目。建议先试玩，再看规则和各模块的小注释；不需要理解每一行才能开始。

## 参与和反馈

本仓库公开运营，欢迎提交 Issue 或 Pull Request。线上试玩地址是 <https://xiaoman-slide.xudongdedong.workers.dev/>；本地目录为 `~/Desktop/GitHub项目-华容道`。历史 v1.0.0 快照另存于 `~/Desktop/GitHub项目-归档/`，仅作留档。

## 开源许可

按 [MIT License](LICENSE) 授权。
