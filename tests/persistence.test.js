import test from 'node:test';
import assert from 'node:assert/strict';
import { STORAGE_KEY, load, save, emptyRecords, useSolvableValidator } from '../persistence.js';
import { createGame, perform, solvable, freshBoard } from '../engine.js';

useSolvableValidator(solvable);
function setup() {
  let value = null;
  const memory = { getItem:()=>value, setItem:(_,v)=>{value=v;} };
  const game=createGame(3,Math.random,freshBoard(3,Math.random,null));
  const move=perform(game,{direction:'up',distance:1}) || perform(game,{direction:'down',distance:1})
    || perform(game,{direction:'left',distance:1}) || perform(game,{direction:'right',distance:1});
  const session={ version:1,size:3,round:4,start:game.start,board:game.board,undo:game.undo,steps:move,
    elapsed:2100,startedAt:Date.now()-2100,running:true,complete:game.complete,lastBlank:game.board.indexOf(0),started:true,scrolled:false,unlocked:null,best:emptyRecords() };
  return {memory,session};
}
test('保存再读取：撤棋栈、步数、空位和成绩全保留，两个尺寸分别计成绩', () => {
  const {memory,session}=setup();
  session.best[3]={steps:42,elapsed:2100};
  assert.equal(save(memory,session,session.best),true);
  const {snapshot:out,records}=load(memory);
  assert.deepEqual(out.undo,session.undo);
  assert.deepEqual(out.board,session.board);
  assert.equal(out.steps,1);
  assert.deepEqual(records[3],{steps:42,elapsed:2100});
  assert.equal(records[4],null);
});
test('不可解析、过时版、非法数值、错误步数或维度均忽略，不覆盖默认成绩',()=>{
  for(const val of ['{broken','[]',JSON.stringify({version:2,size:3})]) {
    const memory={getItem:()=>val}; assert.deepEqual(load(memory),{snapshot:null,records:emptyRecords()});
  }
  for(const mutate of [s=>s.unlocked=undefined,s=>s.board=s.board.slice(1),s=>s.board[0]=s.board[1],s=>s.board.reverse(),s=>s.undo.push(s.undo[0]),s=>s.elapsed=-1,s=>s.elapsed='5',s=>s.elapsed=Infinity,s=>s.undo=[],s=>s.best[4]={steps:0,elapsed:5}]) {
    const {memory,session}=setup(); mutate(session);
    assert.equal(load(memory).snapshot,null);
  }
});
test('浏览器禁用存储或配额满了时不抛出异常',()=>{
  const {session}=setup();
  assert.deepEqual(load({getItem(){throw new Error('SecurityError');}}),{snapshot:null,records:emptyRecords()});
  assert.equal(save({setItem(){throw new Error('QuotaExceeded');}},session,session.best),false);
});
