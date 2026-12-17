# 小满 · 数字华容道｜交付记录

记录日期：2026-12-17 · 工作区：`/Users/xudongchen/Desktop/GitHub项目`

## 一句话状态

**已经可以在公网玩了：**[https://xiaoman-slide.xudongdedong.workers.dev/](https://xiaoman-slide.xudongdedong.workers.dev/)。
代码、项目 brief、规则、测试与证据都在这个目录，已提交到本地 Git 仓库的 `main` 分支。

**尚未完成的是“公开 GitHub 仓库”。** 这台电脑没有 GitHub 写入身份（没有 `gh`、没有 `GH_TOKEN`、没有 HTTPS/SSH 登录）；系统要求我操作 Chrome 时，授权请求超时。不能把本地目录说成已经公开的 GitHub 项目。等你登录或授权 GitHub 后，可以继续这一步（见第 5 节）。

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
| 真实浏览器玩法 | `npm run test:browser` | **15 项通过**；Chrome 159，1280 × 960、390 × 844、320 × 568。截图与 [browser-proof.json](screenshots/browser-proof.json)。 |
| 线上逐文件完整性 | `npm run test:deployment` | **6 个文件 HTTP 200、字节长度与 SHA-256 与本地 `dist` 一致**；见 [public-response.json](evidence/public-response.json)。 |
| 不共用本机配置的匿名手机访客 | `node tests/anonymous.mjs` | 匿名临时 Chrome：加载、实际移动并计步、刷新后保留步数；见 [anonymous.json](evidence/anonymous.json)。 |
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
- 命令：`wrangler deploy`；最近一次部署版本 ID `460899ce-5842-4a73-9c23-e8f1440a7af0`。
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

## 5. 唯一未完成项：公开 GitHub 仓库

**没有创建，也没有推送。** 证据：

- 环境没有 `GH_TOKEN`/`GITHUB_TOKEN`、`gh` 命令或已配置的 `credential.helper`；`git credential fill` 没有返回用户名/密码；`ssh -T git@github.com` 返回 `Permission denied (publickey)`。
- 尝试通过桌面自动化查看 Chrome 的 GitHub 登录状态时，系统对“访问 Google Chrome”的授权请求超时，没有得到访问许可；因此没有继续碰浏览器账号。
- 因此现在只有**本地 Git 仓库（main）**，网页已经真实部署，但“公开仓库地址”没有可报告的 URL，不能声称完成。

**你可以怎么接上（任选其一）：**

我另外把授权后的步骤写成 [scripts/publish-github.mjs](../scripts/publish-github.mjs)（`npm run publish:github`）。它只在环境变量里读取 `GITHUB_TOKEN`，通过 GitHub API 创建**公开**仓库、推送已验证的 `main`、写入 `.release/repository.txt`、重新构建并部署，不覆盖同名仓库，也不把令牌写进 remote URL 或任何文件。没有令牌时它只输出提示并以状态 2 退出，未改动仓库和站点。

1. 在浏览器登录 GitHub 后告诉我“可以继续了”；我把本地 `main` 推到公开仓库 `xiaoman-slide`，再把线上页脚“开源项目”的链接替换为仓库地址并重新部署。
2. 你也可以自己创建：GitHub → New repository → 名称 `xiaoman-slide` → **Public** → 不勾选 README。然后在这个目录运行下两行（把 `<你的用户名>` 换成 GitHub 用户名）：

   ```sh
   git remote add origin https://github.com/<你的用户名>/xiaoman-slide.git
   git push -u origin main
   ```

   推送成功后把仓库地址写进 `.release/repository.txt`，再 `npm run build && wrangler deploy`，线上页脚就能指向真实仓库。

除仓库发布外，你原来“从规划、执行到部署，有完整 brief 和成果”的目标已经有可打开、可试玩、可复核的产物；这项 GitHub 步骤一旦有可用的登录身份即可接着完成。
