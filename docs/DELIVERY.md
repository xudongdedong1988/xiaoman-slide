# 小满 · 数字华容道｜交付记录

记录日期：2026-12-17 · 工作区：`/Users/xudongchen/Desktop/GitHub项目-华容道`

## 一句话状态

**已完成并公开。** 在线试玩：[https://xiaoman-slide.xudongdedong.workers.dev/](https://xiaoman-slide.xudongdedong.workers.dev/)；源码仓库：[https://github.com/xudongdedong1988/xiaoman-slide](https://github.com/xudongdedong1988/xiaoman-slide)。

代码、项目 brief、规则、测试与证据都在这个目录。用户通过 GitHub 设备登录授权后，公开仓库由 `publish-github.mjs` 创建并推送 `main`；构建产物的页脚与 README 已指向该仓库，并重新部署到同一个线上地址。

## 1. 规划：从“大而全”收成一局就懂

- [项目 Brief](../PROJECT_BRIEF.md) 写明了目标、用户、首版范围、不做什么、视觉和技术边界、验收与里程碑。
- 首版只做数字华容道：**3 × 3 与 4 × 4**；不做账号、排行榜、后端、数据库或埋点。
- [公开玩法](../PUBLIC_RULES.md) 用最短的中文说清规则；页面里也有可展开的完整说明。
- 项目名“小满”表达“小得刚好、不着急”。它的设计目标是把玩家从“打开链接”带到“亲手完成一局”，而不是把功能堆满。

## 2. 已做出的东西

| 能力 | 交付方式 |
| --- | --- |
| 两种棋盘 | 3 × 3 先玩、4 × 4 多试；分别存最好成绩。 |
| 发牌有解 | 随机洗牌后按可解判据检查，错的一组交换两格修正；新局避开上一局末位空格。 |
| 操作 | 点与空格相邻的数字；方向键按数字移动方向走；拖动推进；非法方向不记步。 |
| 计时与步数 | 第一次有效移动才开始计时；一次移动几格计几步；暂停冻结计时。 |
| 不丢进度 | 残局、用时、步数、撤销栈写入同源 localStorage；刷新后恢复；切到后台自动暂停。 |
| 悔棋与重开 | 每次悔一步回退一格；重新开局回到这一局初始排列并确认；换尺寸/再来一局不串成绩。 |
| 本地成绩与分享 | 先比步数、再比用时；新纪录有提示；完成后复制“步数 + 用时 + 链接”。 |
| 上手帮助 | 首屏说明、可展开玩法、可读的错误提示、键盘焦点和减少动态效果。 |
| 视觉 | 暖纸底、墨蓝托盘、陶橙/明黄/青绿拼片；桌面双列、手机单列、不依赖悬停。 |

代码没有第三方运行依赖，不加载 CDN、网络字体、统计或广告。根页面可直接打开；`npm run build` 把运行文件放到 `dist/` 供 Cloudflare 托管。源码结构与阅读入口见 [README](../README.md)，纯规则接口见 [ENGINE](ENGINE.md)。

## 3. 验证了什么（而不是只看到 200）

验证使用真实 Chrome，由 Chrome DevTools Protocol 驱动；同一套测试也可在线上只读检查与匿名浏览器中重跑。

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 规则、发牌、可解性、撤销、计时字符串、存档容错 | `npm test` | **10 / 10 通过**；日志在 [unit-tests.tap](evidence/unit-tests.tap)。含 1000 盘从目标盘合法走出的样本，以及对应发牌检查。 |
| 静态引用、模块语法、方向边界 | `npm run check` | 通过：模块/页面引用完整，无外部运行依赖，无横向溢出样式，3/4 阶四向边界符合规则。 |
| 真实浏览器玩法 | `npm run test:browser` | **15 项通过**；Chrome 159，1280 × 960、390 × 844、320 × 568。含 4×4 在桌面与 390px 手机均为 4 行 × 4 列的几何断言；截图与 [browser-proof.json](screenshots/browser-proof.json)。 |
| 线上逐文件完整性 | `npm run test:deployment` | **6 个文件 HTTP 200、字节长度与 SHA-256 与本地 `dist` 一致**；见 [public-response.json](evidence/public-response.json)。 |
| 不共用本机配置的匿名手机访客 | `node tests/anonymous.mjs` | 匿名临时 Chrome：加载、实际移动并计步、刷新后保留步数、切到 4×4 后为 4 行 × 4 列；见 [anonymous.json](evidence/anonymous.json)。 |
| 线上首页 | 浏览器 UA `curl` | `200`，9588 字节，与本地首页逐字节相同；`/.DS_Store` 返回 404。 |

浏览器验收经过的实际路径是：首页 → 点空格与所有当前非法方向不记步 → 一次合法方向键 → 计时超过 1 秒 → 暂停并等 1.2 秒（数字与步数不变）→ 继续 → 悔一步回开局 → 刷新 → 拖动一格 → 刷新 → 用 BFS 生成的走法一步一按解完 → 完成弹窗 → 复制分享 → 刷新后最好成绩还在 → 切换 4 × 4 → 暂停换回 3 × 3 → 回到 4 × 4 点一格 → 刷新 → 撤销 → 390 / 320 窄屏无横向溢出 → 全程 0 个脚本异常。

实拍：[桌面首页](screenshots/gameplay.png)、[4 × 4](screenshots/four-by-four.png)、[完成](screenshots/completed.png)、[暂停](screenshots/pause.png)、[390px 手机](screenshots/mobile.png)。

### 实现过程中真正修掉的问题

- 一开始 `movable/lineMoves` 把“数字移动方向”和“空格移动方向”混在一起，还把上一行末格和下一行首格误认为相邻；单元测试与 BFS 都暴露了重复数字/空格跳到别的行。后来统一成“数字朝空格走、检查行号与列号”，并以实际的 `movable → slide` 链生成连推。
- 可解判据也踩过坑：奇数阶只需逆序偶；偶数阶还需把空格所在行算进去。现在 `solvable` 分奇偶处理，`deal` 以同一判据修正；测试另外用合法乱序独立覆盖。
- 新开局的 `running` 起初同时代表“时钟在走”和“允许操作”，导致还没动手就被暂停；现在拆成 `started / paused / ticker / pausedElapsed`，初始即可玩，第一步才开始计时。
- 指针捕获原先在 `pointerdown` 立即设置，Chrome 把随后的 `click` 目标改到棋盘容器，出现“按下不动，点数字没反应”；现在超过拖动阈值才捕获，普通点击和拖动都各自工作。
- 完成后的棋盘在刷新后曾丢失“已完成”状态；现在 `won` 随快照恢复，分享与成绩在新加载中仍可用。

## 4. 部署记录

- 静态构建：`npm run build` → 清理并生成 `dist/`（6 个文件）。
- 托管：Cloudflare Workers 静态资源，Worker 名 **xiaoman-slide**，账户子域 xudongdedong（不需要后端 Worker）。
- 命令：`wrangler deploy`；最近一次部署版本 ID `82e2f67e-3b36-4e13-83f0-09ed7f271f34`（2026-12-18，4×4 布局修复）。
- 线上地址：[https://xiaoman-slide.xudongdedong.workers.dev/](https://xiaoman-slide.xudongdedong.workers.dev/)
- 本地证据：[deployment.json](evidence/deployment.json)、[public-response.json](evidence/public-response.json)、[anonymous.json](evidence/anonymous.json)。
- 隐私：站点不向后台发送游戏数据；没有统计、cookie、外链字体。`localStorage` 只在同源有效，清除本站数据会清掉残局与最好成绩。
- **当前边界：** 用 Cloudflare 的 workers.dev 域名公开。第一次部署后误把 `.DS_Store` 带进 `dist`，已改用干净构建并重新部署；现在访问 `/.DS_Store` 是 404。Cloudflare 的登录 Cookie/凭据不在仓库内。

复现方式（已登录 Cloudflare 的同一台电脑）：

```sh
npm test && npm run check && npm run build
wrangler deploy
npm run test:deployment && node tests/anonymous.mjs
```

## 5. 公开 GitHub 仓库：已完成

2026-12-17，用户在 GitHub 设备登录页面输入一次性验证码并授权后：

- 公开仓库已创建：[xudongdedong1988/xiaoman-slide](https://github.com/xudongdedong1988/xiaoman-slide)。
- `origin` 指向该仓库，`main` 已推送并设置上游；本地 `main` 与 `origin/main` 一致。
- `.release/repository.txt` 保存仓库地址；随后构建清掉了占位链接，线上页脚“开源项目”与 README 都指向真实仓库。
- 授权只用于这一次创建/推送，令牌只存在于执行进程的内存环境，不写入磁盘或 remote URL；没有把用户密码或令牌写入文件。

授权前确实连续三轮检查都没有凭据（无 `GITHUB_TOKEN`/`GH_TOKEN`、无 `gh`、Git 无 HTTPS/SSH 登录，Chrome 桌面授权超时），所以当时无法完成；用户随后回复“可以继续”并处理了设备码 `71D7-67CB`，问题才被解除。相关发布辅助是 [scripts/publish-github.mjs](../scripts/publish-github.mjs)（`npm run publish:github`）。

至此，规划、实现、测试、公开源码仓库和线上部署这条链路已经完整。


## 6. 后续运营状态（2026-12-17，交付后更新）

- 根据项目所有者的决定，本项目恢复为**公开正常运营**：GitHub 仓库 `xudongdedong1988/xiaoman-slide` 为 public，可提交 Issue 与 Pull Request，不再设为只读归档；Release `v1.0.0` 仍指向原标签 `213857e`。
- 本地目录由 `~/Desktop/GitHub项目` 更名为 `~/Desktop/GitHub项目-华容道`；远端、提交历史、`v1.0.0` 标签、代码内容与线上地址均未改变。旧项目只是被整理和重命名，没有被删除或重写。
- 线上站继续可用：<https://xiaoman-slide.xudongdedong.workers.dev/>。v1.0.0 的历史源码快照与校验保存在 `~/Desktop/GitHub项目-归档/`，仅作历史留档，不代表当前运营状态。
- 「捏捏乐」是另一个独立项目（独立目录、仓库、Worker 与存储键）：<https://github.com/xudongdedong1988/nieniele>。

## 7. 4×4 布局错误修复（2026-12-18）

- **现象：** 切到 4×4 后，16 个格子仍按 3 列排，15 个数字看上去是 3×5，空格落到第 6 行。
- **根因：** `styles.css` 的 `.board` 固定 3 列，`.board.size-4` 只覆盖了间距与内边距，漏了四列轨道。
- **修复：** 在 `.board.size-4` 明确设置 `grid-template-columns: repeat(4, minmax(0, 1fr))`；3×3 的规则保持不变。
- **防回归：** `tests/browser.mjs` 现在按格子的实际包围盒统计行列，要求桌面与 390px 手机上的 4×4 都是 16 格、4 行、4 列；`tests/anonymous.mjs` 也在线上匿名手机浏览器中检查这一点。截图 [4×4](screenshots/four-by-four.png) 与 [浏览器证据](screenshots/browser-proof.json) 已更新。
