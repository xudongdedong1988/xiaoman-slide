import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { SIZES, MOVES, createGame, perform, undo, freshBoard, lineMoves, solvable, solved } from '../engine.js';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const assets=['engine.js','persistence.js','src/app.js','scripts/serve.mjs','scripts/build.mjs','scripts/publish-github.mjs','tests/support.mjs','tests/browser.mjs'];
for(const file of assets) {
  const result=spawnSync(process.execPath,['--check',resolve(root,file)],{encoding:'utf8'});
  assert.equal(result.status,0,`${file}: ${result.stderr}`);
  // 源码的直接依赖与入口全部存在。
  const source=await readFile(resolve(root,file),'utf8');
  for(const match of source.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]\s*\)?/g)) await access(resolve(root,file,'..',match[1]));
}
const html=await readFile(resolve(root,'index.html'),'utf8'), css=await readFile(resolve(root,'styles.css'),'utf8');
for(const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
  if(match[1].startsWith('https://')||match[1].startsWith('#'))continue;
  assert.match(match[1],/^\.\//,'使用相对路径');
  await access(resolve(root,match[1]));
}
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'id 不重复');
const app=await readFile(resolve(root,'src/app.js'),'utf8');
for(const match of app.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.includes(match[1]),match[1]);
assert.deepEqual(SIZES,[3,4]);
assert.equal(css.includes("url('http"),false);
assert.equal(css.includes('url("http'),false);
assert.equal(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(css),false);
assert.equal(/<script[^>]+src="https:|<link[^>]+stylesheet[^>]+href="https:/.test(html),false);
assert.equal((html.match(/<dialog\b/g)??[]).length,1);
assert.ok(css.includes('@media (max-width: 500px)')&&css.includes('prefers-reduced-motion'));
assert.equal(solvable(createGame(3,Math.random,[1,2,3,4,5,6,0,7,8]).start,3),true);
const checkGame=createGame(3,Math.random,[1,2,3,4,5,6,0,7,8]);
assert.equal(perform(checkGame,{direction:'left',distance:2}),2);
assert.deepEqual(checkGame.board,[1,2,3,4,5,6,7,8,0]);
assert.equal(undo(checkGame),1);
const checkOne=createGame(3,Math.random,[1,2,3,4,5,6,0,7,8]);
assert.equal(perform(checkOne,{direction:'left',distance:1}),1);
assert.equal(undo(checkOne),1);
assert.equal(undo(checkOne),0);
for (const n of [3,4]) for(const d of Object.keys(MOVES)) {
  const board=[...solved(n)], hole=board.indexOf(0), [dy,dx]=MOVES[d];
  const valid = dx < 0 ? hole % n < n - 1 : dx > 0 ? hole % n > 0 : dy < 0 ? Math.floor(hole/n) < n - 1 : Math.floor(hole/n) > 0;
  assert.equal(lineMoves(board,d,n).length > 0, valid, `${n} ${d} 非法时不能凭空移动`);
}
console.log('静态检查通过：模块引用、页面元素、无外部运行依赖、响应式样式。');
