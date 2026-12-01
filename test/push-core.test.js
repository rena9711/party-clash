const assert=require('node:assert/strict');
const {test}=require('node:test');
const Push=require('../public/push-core');

test('drag reverses direction, scales and caps power, and enforces 750 ms cooldown',()=>{
  const room=Push.make([{id:'a'},{id:'b'}],1000);
  const dragStart={x:160,y:72},release={x:120,y:92};
  const aim=Push.aim(dragStart.x-release.x,dragStart.y-release.y);
  assert.ok(aim.x>0&&aim.y<0&&aim.power<1);
  const player=room.players[0];
  assert.equal(Push.dash(room,'a',aim.x,aim.y,999),false);
  assert.equal(Push.dash(room,'a',aim.x,aim.y,1000),true);
  assert.ok(player.vx>0&&player.vy<0);
  assert.ok(Math.abs(Math.hypot(player.vx,player.vy)-aim.power*Push.MAX_SPEED)<1e-8);
  assert.equal(Push.aim(400,100).power,1);
  assert.equal(Push.dash(room,'a',0,1,1749),false);
  assert.equal(Push.dash(room,'a',0,1,1750),true);
});

test('sideways speed does not steal credit for a head-on collision',()=>{
  const room=Push.make([{id:'a'},{id:'b'},{id:'c'}],0);
  const [a,b]=room.players;
  Object.assign(a,{x:145,y:160,vx:155,vy:0});
  Object.assign(b,{x:171,y:151.5,vx:0,vy:340});
  Push.tick(room,25);
  assert.equal(a.hits,1);
  assert.equal(b.hits,0);
  assert.ok(b.vx>0);
});

test('arena shrinks, simultaneous falls settle deterministically, and fallen players cannot dash',()=>{
  const room=Push.make([{id:'a'},{id:'b'},{id:'c'}],0);
  Push.tick(room,10000);
  assert.ok(room.radius<140);
  const [a,b]=room.players;
  a.x=0;b.x=320;a.y=b.y=160;
  Push.tick(room,10025);
  assert.equal(room.finished,true);
  assert.deepEqual(Push.outcome(room).ordered.map(p=>p.id),['c','b','a']);
  assert.equal(Push.outcome(room).loser,'a');
  assert.equal(Push.dash(room,'a',0,1,10100),false);
  Push.rename(room,'a','returning');
  assert.equal(Push.outcome(room).loser,'returning');
});

test('timeout ranks surviving players by hits and picks last place if no one fell',()=>{
  const room=Push.make([{id:'a'},{id:'b'},{id:'c'}],0);
  for(const [i,p] of room.players.entries())Object.assign(p,{x:131+i*29,y:160,hits:[2,3,2][i]});
  Push.tick(room,45000);
  assert.equal(room.radius,66);
  assert.equal(room.finished,true);
  assert.deepEqual(Push.outcome(room).ordered.map(p=>p.id),['b','a','c']);
  assert.equal(Push.outcome(room).loser,'c');
});

test('solo includes three bots and reserves selected portraits before assigning others',()=>{
  const room=Push.make([{id:'a',character:'lion'}],0,true);
  assert.equal(room.players.filter(p=>p.bot).length,3);
  const multi=Push.make([{id:'a'},{id:'b',character:'fox'}],0);
  assert.equal(multi.players[1].animal,'fox');
  assert.notEqual(multi.players[0].animal,'fox');
});
