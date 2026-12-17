/** 纯 JavaScript 规则：不读 DOM、不写浏览器存储。 */
export const SIZES = Object.freeze([3, 4]);
export const MOVES = Object.freeze({
  up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1],
});

export function solved(size) {
  return [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];
}

export const sameBoard = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

/** 模拟把一格的数字推向某个方向，或判断这一局是否可解。 */
export function slide(board, from, direction, size) {
  const moves = MOVES[direction];
  if (!moves || !Number.isInteger(size) || size < 2 || !Number.isInteger(from) || from < 0 || from >= board.length || !board[from]) return null;
  const [dy, dx] = moves;
  const blank = board.indexOf(0);
  if (Math.floor(from / size) + dy !== Math.floor(blank / size) || from % size + dx !== blank % size) return null;
  const result = board.slice();
  result[blank] = board[from];
  result[from] = 0;
  return result;
}

/** 返回从空格方向到可移动块的列表。 */
export function movable(board, direction, size) {
  if (!Object.hasOwn(MOVES, direction) || size < 2 || board.length !== size * size) return [];
  const [dy, dx] = MOVES[direction];
  const blank = board.indexOf(0);
  if (blank < 0) return [];
  const row = Math.floor(blank / size) - dy;
  const col = blank % size - dx;
  if (row < 0 || row >= size || col < 0 || col >= size) return [];
  const from = row * size + col;
  if (!board[from]) return [];
  return [{ from, direction }];
}

/** 空格向一个方向移动，最多到棋盘边缘，每一步都是真实走法。 */
export function lineMoves(board, direction, size) {
  const line = [];
  let next = board;
  for (let i = 0; i < size; i++) {
    const move = movable(next, direction, size)[0];
    if (!move) break;
    const after = slide(next, move.from, direction, size);
    if (!after) break;
    line.push(move);
    next = after;
  }
  return line;
}

export function solvable(board, size) {
  if (board.length !== size * size || !Number.isInteger(size) || size < 2 || new Set(board).size !== board.length
      || !board.every(n => Number.isInteger(n) && n >= 0 && n < board.length)) return false;
  const tiles = board.filter(Boolean);
  let inversions = 0;
  for (let i = 0; i < tiles.length; i++)
    for (let j = i + 1; j < tiles.length; j++) inversions += Number(tiles[i] > tiles[j]);
  if (size % 2 === 1) return inversions % 2 === 0;
  return (inversions + Math.floor(board.indexOf(0) / size)) % 2 === 1;
}
function randomInt(random) {
  return Math.max(0, Math.min(0xffffffff, Math.floor(random() * 0x100000000))) >>> 0;
}

/** 先随机乱放，再用相邻交换校正奇偶性；此步不记入玩家步数。 */
export function deal(size, random = Math.random) {
  const board = [...Array.from({ length: size * size - 1 }, (_, i) => i + 1), 0];
  for (let i = board.length - 1; i > 0; i--) {
    const swap = randomInt(random) % (i + 1);
    [board[i], board[swap]] = [board[swap], board[i]];
  }
  if (!solvable(board, size)) {
    const a = board.findIndex(Boolean);
    const b = board.findIndex((value, index) => index !== a && value !== 0);
    [board[a], board[b]] = [board[b], board[a]];
  }
  return board;
}

/** 开始时必须是乱序；新尺寸或没有当前局才会有默认开局。 */
export function freshBoard(size, random = Math.random, avoid = null) {
  const crystal = solved(size);
  let board = deal(size, random);
  for (let tries = 0; (sameBoard(board, crystal) || (avoid && board.indexOf(0) === avoid)) && tries < 200; tries++)
    board = deal(size, random);
  return board;
}

/** 只做乱序和回放，不调用发牌器的 validator；用作独立可解性证据。 */
export function walkFromSolved(size, random = Math.random, moves = size * size * 2) {
  const board = solved(size);
  let previous = null;
  let count = 0;
  for (let max = 0; max < moves * 8 && count < moves; max++) {
    const candidates = Object.keys(MOVES).filter(d => {
      const m = movable(board, d, size)[0];
      return m && !(previous && m.from === previous.from && d === previous.direction);
    });
    const choice = candidates[randomInt(random) % candidates.length];
    const move = movable(board, choice, size)[0];
    Object.assign(board, slide(board, move.from, choice, size));
    previous = move;
    count++;
  }
  return { board, count };
}

export function createGame(size = 3, random = Math.random, board = null, avoid = null) {
  if (!SIZES.includes(size)) throw new RangeError('仅支持 3 × 3 与 4 × 4');
  const start = board ? [...board] : freshBoard(size, random, avoid);
  if (start.length !== size * size || !solvable(start, size)) throw new RangeError('开局必须可解');
  return { size, start, board: start.slice(), undo: [], complete: sameBoard(start, solved(size)), won: false };
}

export function distance(board, size, direction) {
  const step = movable(board, direction, size)[0];
  if (!step) return 0;
  return Math.abs(slide(board, step.from, direction, size).indexOf(0) - board.indexOf(0));
}

/** 提交完整玩家动作：沿一条可移动线连推，返回真实移动过的格数（0 步则不变）。 */
export function perform(game, move) {
  const moves = MOVES[move.direction];
  if (game.won || !moves) return 0;
  const allowed = Math.min(game.size, Number.isInteger(move.distance) ? move.distance : 1);
  let steps = 0;
  for (let i = 0; i < allowed; i++) {
    const possible = movable(game.board, move.direction, game.size)[0];
    if (!possible) break;
    const next = slide(game.board, possible.from, move.direction, game.size);
    if (!next) break;
    game.undo.push({ board: game.board, complete: game.complete });
    game.board = next;
    steps++;
  }
  if (!steps) return 0;
  game.won = sameBoard(game.board, solved(game.size));
  return steps;
}

export function undo(game) {
  const prior = game.undo.pop();
  if (!prior) return 0;
  game.board = prior.board;
  game.complete = prior.complete;
  game.won = false;
  return 1;
}

export function reset(game) {
  game.board = game.start.slice();
  game.undo = [];
  game.complete = sameBoard(game.board, solved(game.size));
  game.won = false;
}

/** 当前排成正确前缀的数字格数，奖励可以出现几次，赢棋仍须全盘归位。 */
export function streak(board, size) {
  let count = 0;
  while (count < size * size - 1 && board[count] === count + 1) count++;
  return count;
}

export const formatTime = (milliseconds) => {
  const sec = Math.floor(Math.max(0, milliseconds) / 1000);
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
};

export function isBetter(candidate, best) {
  return !best || candidate.steps < best.steps || candidate.steps === best.steps && candidate.elapsed < best.elapsed;
}
