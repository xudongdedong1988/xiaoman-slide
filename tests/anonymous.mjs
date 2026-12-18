/** 不沿用用户配置、不输入账号，只以匿名访客测试部署域。 */
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const site=process.env.DEPLOYED_URL ?? 'https://xiaoman-slide.xudongdedong.workers.dev/';
const profile=await mkdtemp(join(tmpdir(),'xiaoman-visitor-'));
const port=9823,chrome=process.env.CHROME_PATH??'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const processChrome=spawn(chrome,['--headless=new','--no-first-run','--disable-extensions','--disable-background-networking','--disable-gpu',`--remote-debugging-port=${port}`,`--user-data-dir=${profile}`,'about:blank'],{stdio:'ignore'});
const sleep=ms=>new Promise(done=>setTimeout(done,ms));
let socket,seq=0;const pending=new Map(),errors=[];const results=[];
const call=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));
});
const evaluated=async expression=>{
  const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
  if(result.exceptionDetails)throw new Error(result.exceptionDetails.exception?.description??result.exceptionDetails.text);
  return result.result.value;
};
const state=()=>evaluated(`({board:[...document.getElementById('board').children].map(e=>+e.dataset.value),steps:+document.getElementById('steps').textContent,title:document.title,size:document.getElementById('board').className,best:document.getElementById('best-steps').textContent})`);
const boardLayout=()=>evaluated(`(()=>{const tiles=[...document.querySelectorAll('#board > .tile')];const rects=tiles.map(tile=>tile.getBoundingClientRect());const count=values=>{let n=0,last=-Infinity;for(const value of [...values].sort((a,b)=>a-b))if(value-last>2){n++;last=value;}return n;};return {tiles:tiles.length,rows:count(rects.map(r=>r.top)),columns:count(rects.map(r=>r.left))};})()`);
async function navigate(){
  await call('Page.navigate',{url:site});
  for(let i=0;i<60;i++){try{if(await evaluated(`document.readyState==='complete'&&document.getElementById('board')?.children.length===9`))break;}catch{}await sleep(100);}
}
try {
  let target;
  for(let i=0;i<50;i++){try{target=(await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(x=>x.type==='page');if(target)break;}catch{}await sleep(150);}
  assert.ok(target,'匿名浏览器启动');
  socket=new WebSocket(target.webSocketDebuggerUrl);await new Promise((done,fail)=>{socket.addEventListener('open',done,{once:true});socket.addEventListener('error',fail,{once:true});});
  socket.addEventListener('message',e=>{const msg=JSON.parse(e.data);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(new Error(msg.error.message)):p.resolve(msg.result);}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails);});
  await call('Page.enable');await call('Runtime.enable');await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await navigate();let before=await state();assert.equal(before.title,'小满 · 数字华容道');assert.equal(before.steps,0);
  results.push({check:'公网匿名手机浏览器加载完整界面',detail:before});
  const key=async k=>{await call('Input.dispatchKeyEvent',{type:'keyDown',key:k});await call('Input.dispatchKeyEvent',{type:'keyUp',key:k});};
  const directions=[['left','ArrowLeft'],['right','ArrowRight'],['up','ArrowUp'],['down','ArrowDown']];
  let hit=directions.find(([d])=>{const g=before.board;const z=g.indexOf(0),x=z%3,y=Math.floor(z/3);return d==='left'?x<2:d==='right'?x>0:d==='up'?y<2:y>0;});
  assert.ok(hit);await key(hit[1]);const after=await state();assert.equal(after.steps,1);assert.notDeepEqual(after.board,before.board);
  results.push({check:'公网手机浏览器通过实际输入移动并计步',steps:after.steps});
  await call('Page.reload');
  for(let i=0;i<50;i++){try{if(await evaluated(`document.readyState==='complete'&&document.getElementById('steps')?.textContent==='1'`))break;}catch{}await sleep(100);}
  assert.deepEqual((await state()).board,after.board);assert.equal((await state()).steps,1);
  results.push({check:'公网域名下刷新后保留进度',steps:1});
  await evaluated(`document.querySelector('.size-button[data-size="4"]').click()`);await sleep(120);
  const layout=await boardLayout();
  assert.equal((await state()).size.startsWith('board size-4'),true);
  assert.deepEqual(layout,{tiles:16,rows:4,columns:4},'公网 4×4 应为 4 行 × 4 列');
  results.push({check:'公网手机浏览器切到 4×4 后为 4 行 × 4 列',layout});
  assert.deepEqual(errors,[]);
  console.log(results.map(r=>`${r.check}`).join('\n'));
  await writeFile('docs/evidence/anonymous.json',JSON.stringify({url:site,date:new Date().toISOString(),checks:results,errors},null,2)+'\n');
} finally {socket?.close();processChrome.kill();await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:100}).catch(()=>{});}
