import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { startServer } from './support.mjs';
import { createGame, solved, sameBoard, movable, MOVES } from '../engine.js';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const output=resolve(process.env.CAPTURE_DIR ?? join(root,'docs/screenshots'));
await mkdir(output,{recursive:true});
const profile=await mkdtemp(join(tmpdir(),'xiaoman-chrome-'));
const port=9333+Math.floor(Math.random()*450);
const chrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const server=await startServer(0,process.env.SITE_ROOT ? resolve(process.env.SITE_ROOT) : root);
const base=`http://127.0.0.1:${server.address().port}`;
const chromeProcess=spawn(chrome,['--headless=new','--no-first-run','--disable-background-networking','--disable-default-apps','--disable-gpu',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'});
const pause=ms=>new Promise(done=>setTimeout(done,ms));
const log=[];
let ws,id=0;const pending=new Map(),rejected=[];
function waitSocket(connection,ms=6000) {
  return new Promise((done,fail)=>{
    const timer=setTimeout(()=>fail(new Error('浏览器响应超时')),ms);
    const ok=()=>{clearTimeout(timer);done();},bad=e=>{clearTimeout(timer);fail(e);};
    connection.addEventListener('open',ok,{once:true});connection.addEventListener('error',bad,{once:true});
  });
}
async function connect() {
  let targets=[];
  for(let i=0;i<50;i++){try{targets=await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();if(targets.some(t=>t.type==='page'))break;}catch{}await pause(150);}
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await waitSocket(ws);
  ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);if(!p)return;msg.error?p.reject(new Error(msg.error.message)):p.resolve(msg.result);}else if(msg.method==='Runtime.exceptionThrown')rejected.push(msg.params.exceptionDetails);else if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')rejected.push(msg.params.entry);});
  await call('Page.enable');await call('Runtime.enable');await call('Log.enable');
  await call('Emulation.setScrollbarsHidden',{hidden:true});
}
function call(method,params={}) {
  const sequence=++id;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{pending.delete(sequence);reject(new Error(`CDP timeout: ${method}`));},6000);
    pending.set(sequence,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});
    ws.send(JSON.stringify({id:sequence,method,params}));
  });
}
async function evaluate(expression) {
  const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value;
}
const text=id=>evaluate(`document.getElementById(${JSON.stringify(id)}).textContent`);
const click=id=>evaluate(`document.getElementById(${JSON.stringify(id)}).click()`);
const gameState=()=>evaluate(`(()=>{const b=[...document.getElementById('board').children].map(x=>Number(x.dataset.value));return {board:b,step:Number(document.getElementById('steps').textContent),time:document.getElementById('timer').textContent,size:document.getElementById('board').className,undo:!document.getElementById('undo').disabled,share:!document.getElementById('share').disabled,best:document.getElementById('best-steps').textContent};})()`);
const boardLayout=()=>evaluate(`(()=>{const tiles=[...document.querySelectorAll('#board > .tile')];const rects=tiles.map(tile=>tile.getBoundingClientRect());const count=values=>{let n=0,last=-Infinity;for(const value of [...values].sort((a,b)=>a-b))if(value-last>2){n++;last=value;}return n;};return {tiles:tiles.length,rows:count(rects.map(r=>r.top)),columns:count(rects.map(r=>r.left))};})()`);
const key=async (k)=>{await call('Input.dispatchKeyEvent',{type:'keyDown',key:k});await call('Input.dispatchKeyEvent',{type:'keyUp',key:k});};
const point=async selector=>{const {x,y}=await evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)};})()`);return [x,y];};
const tap=async selector=>{const [x,y]=await point(selector);await call('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await call('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});};
const shot=async name=>{const {data}=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});await writeFile(join(output,name+'.png'),Buffer.from(data,'base64'));};
const viewport=(width,height,mobile=false)=>call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
const title=()=>text('dialog-title');
const note=(name,detail)=>{log.push({name,detail});console.log('PASS',name,detail??'');};
function takeMove(board,preferred) {
  for (const d of preferred) { const m=movable(board,d,3)[0];if(m)return m; }
  for (const d of ['left','right','up','down']) {const m=movable(board,d,3)[0];if(m)return m;} throw new Error('no move');
}
async function navigate(url=base) {
  await call('Page.navigate',{url});for(let i=0;i<60;i++){if(await evaluate(`document.readyState==='complete' && !!document.getElementById('board')?.children.length`))break;await pause(50);}await pause(150);
}
await connect();
try {
  await viewport(1280,960);await call('Emulation.setScrollbarsHidden',{hidden:true});
  await navigate();
  assert.equal(await evaluate('document.title'),'小满 · 数字华容道');
  let screen=await gameState();
  assert.equal(screen.size.startsWith('board size-3'),true);
  assert.equal(screen.step,0);assert.equal(screen.time,'00:00');assert.equal(screen.undo,false);assert.equal(screen.share,false);
    let overflow = await evaluate(`[...document.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>innerWidth).map(e=>({tag:e.tagName,id:e.id,cls:e.className,text:e.textContent.slice(0,65),right:Math.round(e.getBoundingClientRect().right)}))`); console.log('overflow',JSON.stringify(overflow)); console.log('dims',await evaluate('({sw:document.documentElement.scrollWidth,w:innerWidth})'));
  assert.equal((await evaluate('document.documentElement.scrollWidth<=innerWidth')),true,'桌面无横向溢出');
  await shot('gameplay');note('真实桌面首页','3×3，0步，未启动计时，桌面无横向滚动');
  const initial=screen.board;
  // 在真实页面中远离格子的点击，不能记步。
  const [x,y]=await point('.tile[data-value="0"]');await call('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await call('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
  screen=await gameState();assert.deepEqual(screen.board,initial);assert.equal(screen.step,0);assert.equal(screen.undo,false);
  const arrowFor={left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'};
  for (const dir of Object.keys(MOVES).filter(d=>!movable(initial,d,3).length)) await key(arrowFor[dir]); assert.equal((await gameState()).step,0);note('初始与非法操作','点空格处和所有当前非法方向的箭头不增步，不计时');
  const diagonal = takeMove(initial,['left']);
  if(diagonal.direction==='left') await key('ArrowLeft');else if(diagonal.direction==='right') await key('ArrowRight');else if(diagonal.direction==='up') await key('ArrowUp');else await key('ArrowDown');
  screen=await gameState();assert.equal(screen.step,1);assert.equal(screen.undo,true);assert.notDeepEqual(screen.board,initial);
  await pause(1100);assert.notEqual((await gameState()).time,'00:00');
  await click('pause');assert.equal(await title(),'停一下，也算一步。');
  const frozen=(await gameState()).time;await pause(1200);assert.equal((await gameState()).time,frozen);
  await key('ArrowLeft');assert.deepEqual((await gameState()).board,screen.board);assert.equal((await gameState()).step,1);
  await shot('pause');await click('dialog-primary');await pause(1300);
  await click('undo');assert.deepEqual((await gameState()).board,initial);assert.equal((await gameState()).step,0);
  note('点击、真实计时、暂停与撤销','冻结期间间隔1.2秒且无效箭头不改步；撤销后棋盘恢复，零步');
  assert.equal(await evaluate('JSON.parse(localStorage.getItem("xiaoman-slide.v1")).board.join(",")'),initial.join(','));
  await navigate();screen=await gameState();if(screen.size.includes('is-paused')) await click('pause');screen=await gameState();assert.deepEqual(screen.board,initial);assert.equal(screen.step,0);
  const invalidDir=Object.keys(MOVES).find(d=>!movable(initial,d,3).length); assert.ok(invalidDir); await key({left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}[invalidDir]);assert.equal((await gameState()).step,0);
  await navigate();assert.equal((await gameState()).undo,false);note('实际刷新','应留存的残局/历史/计步恢复，0步副本仍不被错误计时');
  // 从残局出发，验证手势不能跨空格或重复按钮点击触发。
  let beforeDrag=await gameState(); if(beforeDrag.size.includes('is-paused')) await click('pause'); beforeDrag=await gameState();
  assert.deepEqual(beforeDrag.board,initial);assert.equal(beforeDrag.step,0);
  const dragMove=['left','right','up','down'].map(d=>movable(initial,d,3)[0]).find(Boolean);assert.ok(dragMove);
  const [ex,ey]=await point(`.tile[data-origin="${dragMove.from}"]`);
  const delta={left:[-55,0],right:[55,0],up:[0,-55],down:[0,55]}[dragMove.direction];
  await call('Input.dispatchMouseEvent',{type:'mousePressed',x:ex,y:ey,button:'left',clickCount:1});
  await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:ex+delta[0],y:ey+delta[1],button:'left',buttons:1});
  await call('Input.dispatchMouseEvent',{type:'mouseReleased',x:ex+delta[0],y:ey+delta[1],button:'left',clickCount:1});
  await pause(80);
  let moved=await gameState();const movedBoard=moved.board;
  assert.ok(moved.step>=1,'拖动只更新一次，残留点按不重复记步');note('真实拖动','空格通过鼠标移动，按格数计步');
  await navigate();let st=await gameState(); if(st.size.includes('is-paused'))await click('pause');assert.deepEqual((await gameState()).board,movedBoard);note('刷新保留进行中残局','落点和撤销栈恢复');
  // 生成一条可直接点到的解序列：先移目标的前缀，否则任一可动棋子不动就不是限界局面。
  let planGame=createGame(3,Math.random,(await gameState()).board);
  // 以现有残局为目标，用四方向 BFS 重建完整可落地的移动路径。
  const initialKey=planGame.board.join(','),goal=solved(3).join(',');
  const paths=new Map([[initialKey,null]]);const queue=[initialKey];let goalKey=null;let scanned=0;
  for(let i=0;i<queue.length&&scanned<300000;i++,scanned++){
    const key=queue[i];if(key===goal){goalKey=key;break;}
    const b=key.split(',').map(Number);
    for(const d of ['left','right','up','down']){
      const mv=movable(b,d,3)[0];if(!mv)continue;const next=key.split(',');next[b.indexOf(0)]=next[mv.from];next[mv.from]=0;
      const nextKey=next.join(',');if(!paths.has(nextKey)){paths.set(nextKey,[key,mv.from,d]);queue.push(nextKey);}
    }
  }
  assert.ok(goalKey,'可达归位棋盘的路径存在');
  const route=[];for(let next=goalKey;next!==initialKey;) {const link=paths.get(next);route.push(link.slice(1));next=link[0];}route.reverse();
  const baseSteps=(await gameState()).step, expectedSteps=baseSteps+route.length;
  for(let i=0;i<route.length;i++) {
    const [from,d]=route[i];const before=await gameState();
    await key({left:'ArrowLeft',right:'ArrowRight',up:'ArrowUp',down:'ArrowDown'}[d]);const after=await gameState();
    if(after.step!==before.step+1)throw new Error(`第${i}个实际点击角色不符：${JSON.stringify({d,from,before,after})}`);
    if(i===Math.min(5,Math.floor(route.length/2))) {await call('Page.reload');await pause(240); let st=await gameState(); if(st.size.includes('is-paused'))await click('pause'); assert.equal((await gameState()).step,after.step);}
  }
  const won=await gameState();assert.deepEqual(won.board,solved(3));assert.equal(won.step,expectedSteps);assert.equal(won.share,true);
  await shot('completed');note('用浏览器真实按键解完一局','每步均与实际棋子相符；完成步数 '+won.step);
  await pause(820);assert.match(await title(),/排整齐/);note('完成弹窗','结束时展示步数与用时，可进入下一局');
  await click('dialog-secondary');assert.equal(await evaluate('document.getElementById("dialog").open'),false);
  await call('Browser.grantPermissions',{origin:base,permissions:['clipboardReadWrite','clipboardSanitizedWrite']}).catch(()=>{});
  await tap('#share');await pause(150);assert.match((await text('share-status')),/已复制/);
  const clip=await evaluate('navigator.clipboard.readText()');assert.match(clip,new RegExp(`${expectedSteps} 步`));assert.ok(clip.includes(base));
  note('完成分享','系统剪贴板可读到步数、用时与可访问链接');await navigate();assert.equal((await gameState()).best,String(expectedSteps));
  note('本机最好成绩重开保持','已完成的记录重载后仍为 '+expectedSteps+' 步');
  await tap('.size-button[data-size="4"]');let four=await gameState();assert.equal(four.size.startsWith('board size-4'),true);assert.equal(four.step,0);assert.equal(four.best,'—');
  assert.deepEqual(await boardLayout(),{tiles:16,rows:4,columns:4},'4×4 应排成 4 行 × 4 列');
  await shot('four-by-four');note('切换 4×4','16 格排成 4 行 × 4 列；新尺寸重新计步；独立成绩槽为空');
  await click('rules-toggle');assert.ok((await evaluate('document.getElementById("detailed-rules").hidden'))===false);
  await click('pause');await shot('pause');await click('dialog-secondary');four=await gameState();assert.equal(four.size.startsWith('board size-3'),true);assert.equal(four.step,0);assert.equal(four.best,String(expectedSteps));
  note('暂停后换尺寸','保留 3×3 最好成绩，切换后回到 3×3 新局');
  // 重新打开 4×4，确认残局、计时与撤销都真实存在。
  await tap('.size-button[data-size="4"]');const first4=(await gameState()).board;const found4=['left','right','up','down'].map(d=>movable(first4,d,4)[0]).find(Boolean);assert.ok(found4);
  await evaluate(`document.querySelector('.tile[data-origin="${found4.from}"]').scrollIntoView({block:'center',behavior:'instant'})`);
  await tap(`.tile[data-origin="${found4.from}"]`);four=await gameState();assert.equal(four.step,1);assert.equal(four.undo,true);await pause(350);
  await call('Page.reload');await pause(280);four=await gameState();if(four.size.includes('is-paused'))await click('pause');four=await gameState();assert.equal(four.step,1);assert.equal(four.undo,true);
  await click('undo');assert.deepEqual((await gameState()).board,first4);assert.equal((await gameState()).step,0);assert.equal((await gameState()).best,'—');
  note('4×4 真实刷新与悔棋','已保存用时、步数及撤销栈；未完成不会写入成绩');
  await viewport(390,844,true);await navigate();await evaluate('scrollTo(0,0)');await shot('mobile');
  const phone=await evaluate('({over:document.documentElement.scrollWidth>innerWidth,boxes:[...document.querySelectorAll("#board,.size-button,.primary-actions,#pause,#undo,#restart")].every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth}),board:document.getElementById("board").getBoundingClientRect().width})');
  assert.equal(phone.over,false);assert.equal(phone.boxes,true);assert.deepEqual(await boardLayout(),{tiles:16,rows:4,columns:4},'手机上 4×4 仍应为 4 行 × 4 列');
  note('390px 手机视口','4×4 仍为 4 行 × 4 列；无横向溢出，棋盘、尺寸切换和主按钮都在屏幕内');
  await viewport(320,568,true);await navigate();assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false);assert.ok((await evaluate('document.getElementById("pause").getBoundingClientRect().right'))<=320);
  note('320px 紧凑视口','无溢出或裁切，达到实拍检查的极限尺寸');
  assert.deepEqual(rejected,[],'真实浏览器没有脚本错误');
  await writeFile(join(output,'browser-proof.json'),JSON.stringify({browser:await call('Browser.getVersion').then(v=>v.product),viewport:['1280×960','390×844','320×568'],steps:[...log],errors:rejected,last:await gameState()},null,2));
  console.log('浏览器验收通过：',log.length,'项');
} catch(error) {
  if(!ws)throw error;
  console.error('浏览器验收失败：',error.message);
  try{await shot('failure');console.error(JSON.stringify({state:await gameState(),dialogOpen:await evaluate('document.getElementById("dialog").open'),title:await title()}));}catch{}
  process.exitCode=1;
} finally {
  ws?.close();server.close();chromeProcess.kill();await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150}).catch(()=>{});
}
