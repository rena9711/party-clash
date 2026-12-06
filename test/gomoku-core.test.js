const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../public/gomoku-core');

test('win directions, overline and exact board boundaries',()=>{
 for(const [start,step] of [[0,1],[1,15],[2,16],[14,14]]){
  const game=G.create(['a','b'],0);
  for(let i=0;i<6;i++)game.board[start+i*step]=1;
  assert.equal(G.line(game.board,start+step,1).length,6);
 }
 const g=G.create(['a','b'],0);
 g.board.fill(1,12,17);
 assert.deepEqual(G.line(g.board,15,1),[]);
});
test('validate turns, timer, resignation and full-board draw',()=>{
 const g=G.create(['a','b'],100);
 assert.equal(G.move(g,'a',112,99),false);
 assert.equal(G.move(g,'observer',112,100),false);
 assert.equal(G.move(g,'b',112,100),false);
 assert.equal(G.move(g,'a',225,100),false);
 assert.equal(G.move(g,'a',112,100),true);
 assert.equal(G.move(g,'b',112,110),false);
 assert.equal(G.tick(g,20100),true);
 assert.deepEqual(g.result,{winner:1,reason:'timeout'});
 const r=G.create(['a','b'],0);
 assert.equal(G.resign(r,'observer',1),false);
 assert.equal(G.resign(r,'a',1),true);
 assert.deepEqual(r.result,{winner:2,reason:'resign'});
 const d=G.create(['a','b'],0);
 d.board=d.board.map((_,i)=>(i%15+2*Math.floor(i/15))%4<2?1:2);
 d.turn=d.board[224];d.board[224]=0;d.moves=224;
 assert.equal(G.move(d,d.players[d.turn-1],224,1),true);
 assert.deepEqual(d.result,{winner:0,reason:'draw'});
});
test('AI plays legal moves at each difficulty and blocks immediate wins at higher levels',()=>{
 const board=Array(225).fill(0);
 board[107]=2;
 for(const i of [108,109,110,111])board[i]=1;
 for(const level of ['easy','normal','hard'])assert.equal(board[G.choose(board,2,level,()=>.3)],0);
 assert.equal(G.choose(board,2,'normal'),112);
 assert.equal(G.choose(board,2,'hard'),112);
});
