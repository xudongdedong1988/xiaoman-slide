# 解谜引擎

`engine.js` 是一个无 DOM、无网络、无依赖的 ES 模块。它会校验新局和位置，返回可逐步解决的棋盘；不驱动动画也不存储得分。

```js
import { createGame, perform, movable, undo } from './engine.js';

const game = createGame(3);
const next = movable(game.board, 'left', 3)[0];
const counted = perform(game, next); // 实际移动的块数；0 表示未移动
undo(game);                         // 返回一个实际撤销的动作数
// game.board, game.start, game.undo, game.won
```

`movable(board, direction, size)` 计算若整排可动，给出离空格最近的块及可推到的边界距离。`perform` 支持 `distance` 从 1 到极限，保持中间状态不变式并记录一个撤销栈项。`undo` 如果撤销了实际一步就返回 1，否则返回 0。`deal` 先洗牌，再交换一次相邻块来修正奇偶性以确保有解；`freshBoard` 避免发一张原封未动的棋盘，默认还与上一局末格拉开区别。`walkFromSolved` 只从归位棋盘用合法走法乱序，测试用它独立验证发牌器。

**坐标规则：** `from`、`0` 是左上方块的数组索引，先在棋盘内找到 `0`（不是穿过屏幕像素找空位）。方向是块的移动方向，`up` 表示行号减少，不是屏幕滚动方向。

**完成判定：** `won` 在 `perform` 到归位棋盘后成立；`undo`、`reset` 不会保留旧的完成状态。只有玩家动作才更新玩家步数；内部发牌或随机校验不计分。
