import test from 'node:test';
import assert from 'node:assert/strict';
import { MOVES, solved, sameBoard, slide, movable, lineMoves, solvable, deal, freshBoard,
  createGame, perform, undo, reset, streak, formatTime, isBetter, walkFromSolved } from '../engine.js';

const board = [1,2,3,4,5,6,0,7,8];

test('目标棋盘，两个尺寸', () => {
  assert.deepEqual(solved(3), [1,2,3,4,5,6,7,8,0]);
  assert.deepEqual(solved(4), [...Array(15)].map((_,i)=>i+1).concat(0));
  for (const n of [3,4]) {
    assert.equal(solvable(solved(n),n),true);
    const game=createGame(n);
    assert.equal(solvable(game.board,n),true);
    assert.equal(sameBoard(game.board,solved(n)),false);
    assert.equal(game.board.includes(0),true);
  }
});

test('一条规则：数字朝空格的方向移动，位置必须相邻', () => {
  assert.deepEqual(movable(board,'left',3),[ {from:7,direction:'left'} ]);
  assert.deepEqual(movable(board,'right',3),[]);
  assert.deepEqual(movable(board,'up',3),[]);
  assert.deepEqual(movable(board,'down',3),[ {from:3,direction:'down'} ]);
  assert.deepEqual(slide(board,7,'left',3),[1,2,3,4,5,6,7,0,8]);
  assert.equal(slide(board,5,'right',3),null);
  assert.deepEqual(slide(board,3,'down',3),[1,2,3,0,5,6,4,7,8]);
  assert.equal(slide(board,4,'left',3),null);
  assert.equal(slide(board,0,'left',3),null);
  assert.equal(slide(board,7,'right',3),null);
  assert.equal(slide(board,-1,'left',3),null);
  assert.equal(slide(board,7,'north',3),null);
  assert.equal(Object.isFrozen(MOVES),true);
});

test('连续推动沿同方向贴边停下，中间状态也保持合法', () => {
  assert.deepEqual(lineMoves(board,'left',3).map(m=>m.from),[7,8]);
  const game=createGame(3,Math.random,board);
  assert.equal(perform(game,{direction:'left',distance:2}),2);
  assert.deepEqual(game.board,solved(3));
  assert.equal(game.won,true);
  assert.equal(undo(game),1);
  assert.deepEqual(game.board,[1,2,3,4,5,6,7,0,8]);
  assert.equal(game.won,false);
  assert.equal(undo(game),1);
  assert.deepEqual(game.board,board);
  assert.equal(undo(game),0);
  assert.equal(perform(game,{direction:'left',distance:1}),1);
  assert.deepEqual(game.board,[1,2,3,4,5,6,7,0,8]);
  assert.equal(undo(game),1);
  assert.deepEqual(lineMoves(solved(3),'right',3).map(m=>m.from),[7,6]);
  assert.deepEqual(lineMoves(solved(3),'up',3),[]);
  assert.deepEqual(lineMoves(solved(3),'down',3).map(m=>m.from),[5,2]);
  assert.deepEqual(lineMoves(solved(3),'left',3),[]);
});

test('非法移动不改变棋盘和撤销栈，重开清空进度', () => {
  const game=createGame(3,Math.random,board);
  const snapshot=game.board.slice();
  assert.equal(perform(game,{direction:'right',distance:1}),0);
  assert.equal(perform(game,{direction:'left',distance:0}),0);
  assert.deepEqual(game.board,snapshot);
  assert.equal(game.undo.length,0);
  perform(game,{direction:'left',distance:1});
  reset(game);
  assert.deepEqual(game.board,board);
  assert.equal(game.undo.length,0);
  assert.equal(game.won,false);
  assert.throws(()=>createGame(5),RangeError);
  assert.throws(()=>createGame(3,Math.random,[8,1,2,3,4,5,6,7,0]),RangeError);
});

test('已知有解和无解残局，奇偶性校验统一适用于 3 阶与 4 阶', () => {
  assert.equal(solvable(board,3),true);
  assert.equal(solvable([1,2,3,4,5,6,8,7,0],3),false);
  assert.equal(solvable(solved(4),4),true);
  assert.equal(solvable([1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,0].slice(0,13).concat(15,14,0),4),false);
  assert.equal(solvable([1,1,2,3,4,5,6,7,0],3),false);
  assert.equal(solvable([1,2,3,4,5,6,7,8],3),false);
  assert.equal(solvable([1,2,3,4,5,6,7,8,-1],3),false);
});

test('从目标只走合法步子得到的一千盘全部有解；发牌与测试用的行走路径互相独立', () => {
  let seed=0x165abc43;
  const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  for (let i=0;i<1000;i++) {
    const n=i%2?4:3;
    const walked=walkFromSolved(n,rng,n*n*2).board;
    assert.equal(solvable(walked,n),true,'walk '+i);
    const dealt=deal(n,rng);
    assert.equal(solvable(dealt,n),true,'deal '+i);
    assert.equal(sameBoard(dealt,solved(n)),false);
  }
  for (const n of [3,4]) {
    const b=freshBoard(n,()=>0.25,n*n-1);
    assert.equal(solvable(b,n),true);
    assert.equal(b.indexOf(0)!==n*n-1,true);
  }
});

test('撤销、重置不串两局的状态；奖励前缀与时间显示', () => {
  const game=createGame(3,Math.random,board);
  assert.equal(perform(game,{direction:'left',distance:2}),2);
  assert.equal(game.won,true);
  assert.equal(perform(game,{direction:'right',distance:1}),0);
  reset(game);
  assert.deepEqual(game.board,board);
  assert.equal(game.complete,false);
  assert.equal(formatTime(0),'00:00');
  assert.equal(formatTime(61000),'01:01');
  assert.equal(streak(solved(3),3),8);
  assert.equal(streak([1,2,5,4,0,3,6,7,8],3),2);
  assert.equal(isBetter({steps:10,elapsed:9},{steps:10,elapsed:10}),true);
  assert.equal(isBetter({steps:12,elapsed:1},{steps:10,elapsed:99}),false);
  assert.equal(isBetter({steps:10,elapsed:9},null),true);
});
