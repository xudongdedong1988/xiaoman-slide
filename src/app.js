import { SIZES, MOVES, createGame, perform, undo, reset, movable, streak,
  formatTime, isBetter, solvable } from '../engine.js';
import { load, save, emptyRecords, useSolvableValidator } from '../persistence.js';

useSolvableValidator(solvable);

const $ = id => document.getElementById(id);
const boardElement = $('board');
const dialog = $('dialog');
const keys = ['timer','steps','timer-note','step-note','undo','pause','pause-label','restart','best-steps',
  'best-time','best-caption','round-label','round-number','round-hint','local-status','share','share-label',
  'share-status','refresh-help','rules-toggle','detailed-rules','dialog-kicker','dialog-stamp','dialog-title',
  'dialog-description','dialog-stats','dialog-primary','dialog-secondary','dialog-dismiss','announcer','source-link'];
const el = Object.fromEntries(keys.map(key => [key, $(key)]));
const sizeButtons = [...document.querySelectorAll('.size-button')];
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let storageWorks = true;
try { storageWorks = Boolean(window.localStorage); } catch { storageWorks = false; }
const stored = storageWorks ? load(window.localStorage) : { snapshot: null, records: emptyRecords() };
let best = stored.records;
let current;
let dialogKind = null;
let celebrationTimer;
let pointer = null;
let suppressClick = false;

/** 棋盘一打开就能操作；动第一步才走时钟。暂停冻结时间，仍可以点「继续」。 */
function elapsed() {
  if (!current.started) return 0;
  if (current.pausedElapsed !== null) return current.pausedElapsed;
  return Math.max(0, Date.now() - current.epoch);
}
function snapshot() {
  const { game, round, steps, lastBlank, started, scrolled, unlocked } = current;
  return { size:game.size, round, start:game.start, board:game.board, undo:game.undo, steps, elapsed:elapsed(),
    startedAt:Date.now(), running:started && !current.paused && !game.won, paused:current.paused,
    complete:game.complete, lastBlank, started, scrolled, unlocked };
}
function sync() {
  const saved = storageWorks && save(window.localStorage, snapshot(), best);
  if (saved) storageWorks = true;
  el['local-status'].textContent = !storageWorks ? '这台设备未保存记录，仍可继续玩这一局。'
    : current.game.complete ? '本机已保存；清站点数据将清掉历史。' : '残局已保存在这台设备上。';
}
function updateTime() {
  const ms = elapsed();
  el.timer.textContent = formatTime(ms);
  el.timer.setAttribute('datetime', `PT${Math.floor(ms/1000)}S`);
}
function startTicker() {
  if (current.ticker) return;
  current.ticker = setInterval(updateTime, 250);
}
function stopTicker() {
  if (current?.ticker) clearInterval(current.ticker);
  if (current) current.ticker = null;
}
function pause(silent = false) {
  if (current.game.won || current.paused) return;
  current.pausedElapsed = elapsed();
  stopTicker();
  current.paused = true;
  pointer = null;
  render(); sync();
  if (!silent) openPause();
}
function resume() {
  if (current.game.won || !current.paused) return;
  current.paused = false;
  if (current.started) {
    current.epoch = Date.now() - (current.pausedElapsed ?? 0);
    current.pausedElapsed = null;
    startTicker();
  }
  dialogKind = null;
  if (dialog.open) dialog.close();
  render(); sync();
}
function newGame(size) {
  clearTimeout(celebrationTimer);
  stopTicker();
  const game = createGame(size, Math.random, null, current?.size === size ? current.lastBlank : null);
  const previousRound = stored.snapshot && size === stored.snapshot.size ? stored.snapshot.round : 0;
  current = { game, size, round:previousRound + 1, epoch:Date.now(), steps:0, ticker:null,
    paused:false, pausedElapsed:null, started:false, scrolled:false, lastBlank:game.board.indexOf(0), unlocked:null };
  pointer = null; suppressClick = false;
  dialogKind = null;
  if (dialog.open) dialog.close();
  render(); sync();
}
function wonCue(home) {
  if (!current.started) return home ? '（已在最终位置）' : '';
  return home ? '（已归位）' : '（位置不对）';
}
function render() {
  if (!current) return;
  const { game, size:n } = current;
  if (boardElement.children.length !== n*n) {
    boardElement.replaceChildren(...Array.from({length:n*n}, () => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'tile';
      button.innerHTML = '<span class="tile-value"></span><span class="sr-only tile-state"></span>';
      return button;
    }));
  }
  boardElement.className = `board size-${n}${game.complete ? ' just-nudged' : ''}${game.won ? ' just-won' : current.paused ? ' is-paused' : ''}`;
  boardElement.setAttribute('aria-label', `${n} × ${n} 数字华容道棋盘${current.paused && !game.won ? '，已暂停' : ''}`);
  boardElement.dataset.blank = String(game.board.indexOf(0));
  game.board.forEach((number, index) => {
    const tile = boardElement.children[index];
    tile.dataset.value = String(number);
    tile.disabled = number === 0 || current.paused || game.won;
    tile.tabIndex = number === 0 ? -1 : 0;
    tile.dataset.origin = String(index);
    if (!number) { tile.removeAttribute('aria-label'); tile.dataset.warm = ''; }
    else {
      tile.children[0].textContent = number;
      const atHome = number === index+1;
      tile.dataset.warm = atHome ? '0' : String(1 + ((number + index) % 3));
      tile.querySelector('.tile-state').textContent = wonCue(atHome);
    }
  });
  sizeButtons.forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.size) === n)));
  const round = String(current.round).padStart(2, '0');
  el['round-label'].textContent = `#${round}`;
  el['round-number'].textContent = round;
  el['round-hint'].textContent = game.won ? '全盘归位。这一格拼好了！' : current.paused ? '停一停，接着还是这一局'
    : current.started ? '按顺序排好，空格留在末尾' : '按照数字顺序排好，最后一格留空';
  el.steps.textContent = String(current.steps);
  el.undo.disabled = game.won || game.undo.length === 0;
  el.pause.disabled = game.won;
  el.pause.setAttribute('aria-pressed', String(current.paused && !game.won));
  el['pause-label'].textContent = game.won ? '已完成' : current.paused ? '继续' : '暂停';
  el.pause.firstElementChild.textContent = current.paused ? '▶' : 'Ⅱ';
  el['timer-note'].textContent = game.won ? '本局已定格' : current.paused ? '已暂停，不计时' : current.started ? '慢慢来，时间不催你'
    : '动第一步后开始计时';
  el['step-note'].textContent = current.scrolled ? '连推几格，就计几步'
    : current.steps ? '再多想一步，也无妨' : '每一格，算作一步';
  const record = best[n];
  el['best-steps'].textContent = record ? String(record.steps) : '—';
  el['best-time'].textContent = record ? formatTime(record.elapsed) : '—';
  el['best-caption'].textContent = current.unlocked ? '新纪录 · 好样的' : record ? '本机最好 · 可以再试试' : '等你留下第一笔';
  el['best-caption'].classList.toggle('is-new', Boolean(current.unlocked));
  el.share.disabled = !game.won;
  updateTime();
}
const announce = text => { el.announcer.textContent = text; };
function setBlank() { current.lastBlank = current.game.board.indexOf(0); }
function celebrateWon() {
  current.game.complete = true;
  const score = { steps:current.steps, elapsed:elapsed() };
  const n = current.game.size;
  stopTicker();
  current.pausedElapsed = score.elapsed;
  current.paused = false;
  current.unlocked = isBetter(score, best[n]) ? { ...score } : null;
  if (current.unlocked) best[n] = { ...score };
  current.epoch = Date.now() - score.elapsed;
  pointer = null;
  sync(); render();
  announce(`完成${n} × ${n}。用了${current.steps}步，${formatTime(score.elapsed)}。${current.unlocked ? '本机新纪录。' : ''}`);
  clearTimeout(celebrationTimer);
  celebrationTimer = setTimeout(() => { if (current.game.won) openWin(score, current.unlocked); }, reduceMotion ? 0 : 660);
}
function commit(move) {
  if (current.paused || dialog.open || current.game.won) return 0;
  const count = perform(current.game, move);
  if (!count) return 0;
  if (!current.started) { current.started = true; current.epoch = Date.now(); current.pausedElapsed = null; startTicker(); }
  if (count > 1) current.scrolled = true;
  current.steps += count;
  setBlank();
  if (current.game.won) { celebrateWon(); return count; }
  const prefix = streak(current.game.board, current.game.size);
  if (prefix > (current.lastPrefix ?? 0) && prefix > 0 && prefix < current.game.size * current.game.size - 1) {
    announce(`前${prefix}格已按顺序拼好。`);
  }
  current.lastPrefix = prefix;
  render();
  const tile = boardElement.children[move.from];
  if (tile && !tile.disabled) tile.focus({ preventScroll: true });
  const line = Math.floor(current.game.board.indexOf(0) / current.game.size);
  const blank = current.game.board.indexOf(0), [dy, dx] = MOVES[move.direction];
  announce(`数字${current.game.board[blank + dy * current.size + dx]}移动${count}格，空格到第${line+1}行。共${current.steps}步。`);
  sync();
  return count;
}
function takeStepBack() {
  if (current.paused || dialog.open || current.game.won || !current.game.undo.length) return;
  clearTimeout(celebrationTimer);
  const count = undo(current.game);
  if (!count) return;
  current.steps = Math.max(0, current.steps - count);
  current.lastPrefix = streak(current.game.board, current.game.size);
  setBlank(); render(); sync();
  announce(`已悔一步，现在${current.steps}步，${formatTime(elapsed())}。`);
  el.undo.focus({ preventScroll:true });
}
function replayStart() {
  if (current.paused || current.game.won) return;
  clearTimeout(celebrationTimer);
  reset(current.game);
  current.steps = 0;
  stopTicker();
  current.started = false;
  current.pausedElapsed = null;
  current.paused = false;
  current.epoch = Date.now();
  current.lastPrefix = streak(current.game.board, current.game.size);
  setBlank(); render(); sync();
  el.restart.focus({ preventScroll:true });
  announce('这一盘已回到开局，步数和用时重新计数。');
}
function openPause() {
  dialogKind = 'pause'; render();
  showDialog('A LITTLE PAUSE','歇','停一下，也算一步。','棋盘和计时都替你留着。准备好，再回来慢慢拼。',
    [['已挪动', `${current.steps} 步`], ['已用时间', formatTime(elapsed())]], '回来继续','换个棋盘');
}
function showDialog(kicker, stamp, title, description, stats, primary, secondary) {
  el['dialog-kicker'].textContent = kicker; el['dialog-stamp'].textContent = stamp;
  el['dialog-description'].textContent = description;
  el['dialog-title'].textContent = title; el['dialog-primary'].textContent = primary; el['dialog-secondary'].textContent = secondary;
  el['dialog-stats'].replaceChildren(...stats.map(([label,value]) => {
    const stat = document.createElement('div'); stat.className = 'dialog-stat';
    const caption = document.createElement('span'); caption.textContent = label;
    const strong = document.createElement('strong'); strong.textContent = value;
    stat.append(caption,strong); return stat;
  }));
  if (!dialog.open) dialog.showModal();
}
function openWin(score, unlocked) {
  dialogKind = 'win';
  showDialog(unlocked ? 'A NEW PERSONAL BEST' : 'ALL IN PLACE','合', unlocked ? '排整齐，还破了纪录。' : '排整齐了。',
    unlocked ? '数字各就各位。这一笔，留在你的最好成绩里。' : '最后一块也归位。不用和谁比，这一局是你拼好的。',
    [['这一局步数', `${score.steps} 步`], ['用时', formatTime(score.elapsed)]], '再来一局','先看看完成时的棋盘');
}
function confirmRestart() {
  if (current.paused) return;
  dialogKind = 'restart';
  showDialog('SAME BOARD, FRESH START','重','从这盘最初的样子，再来一次？',
    `按这一局的初始排列重开，步数和计时归零。本局之前走过的 ${current.steps} 步不会保留；最好成绩不受影响。`, [], '重新开始这一盘','先不重开，继续拼');
}
el.restart.addEventListener('click', confirmRestart);
el.undo.addEventListener('click', takeStepBack);
el['dialog-primary'].addEventListener('click', () => {
  const kind = dialogKind;
  if (kind === 'pause') resume();
  else {
    dialogKind = null; dialog.close();
    if (kind === 'win') newGame(current.game.size);
    if (kind === 'restart' && !current.paused) replayStart();
  }
});
el['dialog-secondary'].addEventListener('click', () => {
  const kind = dialogKind;
  dialogKind = null; dialog.close();
  if (kind === 'pause') {
    const next = current.game.size === 3 ? 4 : 3;
    el.pause.blur();
    newGame(next);
    sizeButtons.find(button => button.dataset.size === String(next)).focus({ preventScroll:true });
  } else if (kind === 'win') { render(); el['dialog-dismiss'].focus({ preventScroll:true }); }
  else if (kind === 'restart') { render(); el.restart.focus({ preventScroll:true }); }
});
dialog.addEventListener('cancel', event => { event.preventDefault(); dialog.close(); });
dialog.addEventListener('close', () => {
  const kind = dialogKind;
  dialogKind = null;
  if (current.game.won) { render(); el.share.focus({ preventScroll:true }); }
  else if (kind === 'pause') { render(); el.pause.focus({ preventScroll:true }); }
});
el['dialog-dismiss'].addEventListener('click', () => dialog.close());
el.pause.addEventListener('click', () => current.paused ? resume() : pause());
sizeButtons.forEach(button => button.addEventListener('click', () => {
  const size = Number(button.dataset.size);
  if (size !== current.size || current.game.won) newGame(size);
}));
boardElement.addEventListener('click', event => {
  if (suppressClick) { suppressClick = false; return; }
  const tile = event.target.closest('.tile');
  if (!tile || tile.disabled || current.paused) return;
  const from = Number(tile.dataset.origin), target = current.game.board.indexOf(0), n = current.size;
  const sameRow = Math.floor(from / n) === Math.floor(target / n);
  const sameColumn = from % n === target % n;
  if (!sameRow && !sameColumn) return;
  const direction = sameRow ? from < target ? 'right' : 'left' : from < target ? 'down' : 'up';
  const move = movable(current.game.board, direction, n)[0];
  if (!move || move.from !== from) return; // 只点与空格相邻的数字；与空格同排但不贴着的方块不乱动。
  commit(move);
});
boardElement.addEventListener('dragstart', event => event.preventDefault());
boardElement.addEventListener('pointerdown', event => {
  suppressClick = false;
  if (current.paused || current.game.won || event.button > 0 || event.target.closest('.tile')?.disabled) return;
  pointer = { id:event.pointerId, x:event.clientX, y:event.clientY, hadDrag:false };
});
boardElement.addEventListener('pointermove', event => {
  if (current.paused || !pointer || pointer.id !== event.pointerId) return;
  const dx = event.clientX - pointer.x, dy = event.clientY - pointer.y;
  if (Math.hypot(dx,dy) < 10) return;
  if (!pointer.hadDrag) {
    // 轻点时不截获指针，让 click 仍落在按钮上；拖动开始后才持续接收移动。
    try { boardElement.setPointerCapture(event.pointerId); } catch { /* 合成触摸可能不带活动指针。 */ }
  }
  pointer.hadDrag = true;
  pointer.x = event.clientX; pointer.y = event.clientY;
  const direction = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up';
  const move = movable(current.game.board, direction, current.size)[0];
  if (move) commit(move);
});
function releasePointer(event) {
  if (!pointer || pointer.id !== event.pointerId) return;
  suppressClick = pointer.hadDrag;
  pointer = null;
  try { if (boardElement.hasPointerCapture(event.pointerId)) boardElement.releasePointerCapture(event.pointerId); } catch { /* 已取消。 */ }
  if (current.game.won) celebrateWon(); else sync();
}
boardElement.addEventListener('pointerup', releasePointer);
boardElement.addEventListener('pointercancel', event => { if (pointer?.id === event.pointerId) pointer = null; });
window.addEventListener('keydown', event => {
  if (dialog.open || event.ctrlKey || event.metaKey || event.altKey || event.target.matches('input, textarea, select, [contenteditable="true"]')) return;
  const arrow = { ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right' }[event.key];
  if (!arrow) return;
  event.preventDefault();
  if (current.paused || current.game.won) return;
  const move = movable(current.game.board, arrow, current.size)[0];
  if (move) commit({ ...move, distance:1 });
  else announce('这个方向移不过去，棋子要贴着空格。');
});
document.addEventListener('visibilitychange', () => { if (document.hidden && current.started && !current.paused && !current.game.won) pause(true); });
el['refresh-help'].addEventListener('click', () => {
  el['detailed-rules'].hidden = false;
  el['rules-toggle'].setAttribute('aria-expanded','true');
  $('howto').scrollIntoView({ behavior:reduceMotion ? 'instant' : 'smooth', block:'start' });
});
el['rules-toggle'].addEventListener('click', () => {
  const open = el['detailed-rules'].hidden;
  el['detailed-rules'].hidden = !open;
  el['rules-toggle'].setAttribute('aria-expanded',String(open));
});
el.share.addEventListener('click', async () => {
  if (!current.game.won) return;
  const text = `我用 ${current.steps} 步、${formatTime(elapsed())} 完成了 ${current.size} × ${current.size} 数字华容道。换你来挪几格？`;
  const message = `${text} ${location.href.split('#')[0]}`;
  let feedback;
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(message); feedback = '已复制成绩与链接，去分享给朋友吧。'; }
  } catch { /* 剪贴板权限不可用时显示可选择文本。 */ }
  if (!feedback) {
    const fallback = document.createElement('textarea'); fallback.value = message; fallback.readOnly = true;
    fallback.setAttribute('aria-label','成绩分享文本');
    fallback.style.cssText = 'position:fixed;top:0;left:-1000px;opacity:0';
    document.body.append(fallback); fallback.select(); fallback.setSelectionRange(0, message.length);
    let copied = false; try { copied = document.execCommand('copy'); } catch { /* 显示可选文本即可。 */ }
    fallback.remove();
    feedback = copied ? '已复制成绩与链接，去分享给朋友吧。' : '已选中成绩文本，请使用系统复制快捷键。';
  }
  el['share-status'].textContent = feedback; announce(feedback);
});
if (location.hostname.endsWith('.github.io')) el['source-link'].href = `https://github.com/${location.hostname.split('.')[0]}/${location.pathname.split('/')[1] ?? ''}`;

if (stored.snapshot) {
  const saved = stored.snapshot;
  const game = createGame(saved.size, Math.random, saved.board);
  game.start = saved.start.slice(); game.undo = saved.undo.map(({ board, complete }) => ({ board:board.slice(), complete }));
  game.complete = saved.complete; game.won = saved.complete;
  current = { game, size:saved.size, round:saved.round, epoch:Date.now() - saved.elapsed,
    steps:saved.steps, ticker:null, paused:Boolean(saved.paused), pausedElapsed:saved.elapsed,
    lastBlank:saved.blank, started:saved.started, unlocked:saved.unlocked, scrolled:saved.scrolled };
  if (saved.running && !saved.complete && saved.elapsed < 604800000) {
    current.paused = false; current.pausedElapsed = null;
    current.epoch = Date.now() - Math.min(saved.elapsed, 604800000);
    startTicker();
  }
  render();
} else newGame(3);
render();
