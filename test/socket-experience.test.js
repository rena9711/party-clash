const { before, after, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const connect = require(path.resolve(require.resolve('socket.io'), '../../client-dist/socket.io.js'));

let child, origin, unpackRace, dataDir;
const sockets = new Set();

function until(socket, event, matches = () => true, milliseconds = 15000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(event, listener);
      reject(new Error('Timed out waiting for '+event));
    }, milliseconds);
    function listener(data) {
      if (event === 'race-state') data = unpackRace(data);
      if (!matches(data)) return;
      clearTimeout(timeout);
      socket.off(event, listener);
      resolve(data);
    }
    socket.on(event, listener);
  });
}

before(async () => {
  ({unpackRace}=await import('../public/race-v3/wire.mjs'));
  const port = 32000 + process.pid % 20000;
  dataDir = mkdtempSync(path.join(tmpdir(),'clash-test-'));
  child = spawn(process.execPath,['server.js'],{cwd:path.resolve(__dirname,'..'),env:{...process.env,PORT:String(port),DATABASE_URL:'',DATA_DIR:dataDir},stdio:['ignore','pipe','inherit']});
  origin = 'http://127.0.0.1:'+port;
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error('Local server did not start')),5000);
    child.once('error',reject);
    child.stdout.on('data',data=>{
      if(String(data).includes('Party Clash running')){
        clearTimeout(timeout);
        resolve();
      }
    });
  });
});
after(() => {
  for(const socket of sockets) socket.disconnect();
  child?.kill();
  if(dataDir)rmSync(dataDir,{recursive:true,force:true});
});

async function player(name, session=randomUUID()){
  const socket=connect(origin,{transports:['websocket'],reconnection:false,forceNew:true});
  sockets.add(socket);
  await until(socket,'connect',()=>true,5000);
  return {socket,name,session};
}
async function request(p,event,fields={}){
  const answer=await p.socket.timeout(5000).emitWithAck(event,{name:p.name,session:p.session,...fields});
  assert.equal(answer.ok,true);
  p.id=answer.id;
  return answer;
}
async function start(game,players){
  const [owner,...guests]=players;
  const {code}=await request(owner,'create');
  for(const guest of guests)await request(guest,'join',{code});
  const selected=until(owner.socket,'room',r=>r.selectedGame===game);
  owner.socket.emit('select-game',{game});
  await selected;
  if(game==='race'){
    const {animals}=require('../public/player-identity');
    const all=await Promise.all(players.map((p,index)=>p.socket.timeout(5000).emitWithAck('race-character',animals[index][0])));
    assert.ok(all.every(result=>result.ok));
  }
  const started=until(owner.socket,'room',r=>r.phase==='playing'&&r.game===game);
  const rules=until(owner.socket,'room',r=>r.phase==='rules');
  owner.socket.emit('start',{game});
  const instructions=await rules;
  for(const p of players)p.socket.emit('rules-ready',{round:instructions.round});
  await started;
  return code;
}

describe('independent room regressions', {concurrency:true}, ()=>{
test('memory synchronizes, reconnects, breaks a bottom tie and crowns one winner', {concurrency:true,timeout:65000}, async ()=>{
  const [a,b,c]=await Promise.all([player('甲'),player('乙'),player('丙')]);
  const results=until(a.socket,'room',r=>r.game==='memory'&&r.phase==='results',60000);
  const firstA=until(a.socket,'memory-state',s=>s.attempt===1&&s.cues.length>0);
  const firstB=until(b.socket,'memory-state',s=>s.attempt===1&&s.cues.length>0);
  const tracked=new Map();
  a.socket.on('memory-state',s=>{
    const flash=Math.max(500,800-s.round*50);
    const sequence=tracked.get(s.attempt)||[];
    for(const cue of s.cues) {
      const index=Math.round((cue.on-s.startsAt)/(flash+200));
      sequence[index]=cue.cell;
    }
    tracked.set(s.attempt,sequence);
  });
  const code=await start('memory',[a,b,c]);
  const [sa,sb]=await Promise.all([firstA,firstB]);
  assert.equal(sa.startsAt,sb.startsAt);
  assert.deepEqual(sa.cues,sb.cues);
  assert.equal(sa.answerAt-sa.startsAt,3600);
  assert.equal(sa.endsAt-sa.answerAt,10000);
  assert.equal(typeof await a.socket.timeout(5000).emitWithAck('memory-clock'),'number');
  b.socket.disconnect();
  const resumed=await player(b.name,b.session);
  const resumedState=until(resumed.socket,'memory-state',s=>s.attempt===1);
  await request(resumed,'join',{code});
  assert.equal((await resumedState).startsAt,sa.startsAt);
  async function submit(p,attempt,cellFor,count=1){
    await until(p.socket,'memory-state',s=>s.attempt===attempt&&s.now>=s.answerAt,35000);
    for(let index=0;index<count;index++){
      const accepted=until(p.socket,'memory-state',s=>s.attempt===attempt&&s.answers.some(x=>x.id===p.id&&(x.correct>index||x.done)));
      p.socket.emit('memory-answer',{attempt,index,cell:cellFor(tracked.get(attempt)[index])});
      await accepted;
    }
  }
  const wrong=(x)=>(x+1)%9;
  const correct=x=>x;
  // Two mistakes tie at the bottom. The third player advances on correct count.
  await Promise.all([submit(a,1,wrong),submit(resumed,1,wrong),submit(c,1,correct,4)]);
  await Promise.all([submit(a,2,wrong),submit(resumed,2,correct,4)]);
  // A watches round 2. C deliberately lets the deadline elapse.
  const next=await until(a.socket,'memory-state',s=>s.round===2);
  assert.deepEqual(next.eliminated,[a.id]);
  assert.equal(next.answers.some(x=>x.id===a.id),false);
  await submit(resumed,3,correct,5);
  const final=await results;
  assert.equal(final.results[0].id,resumed.id);
  assert.equal(final.results[0].earned,100);
  assert.deepEqual(final.results.map(x=>x.id),[resumed.id,c.id,a.id]);
});

for(const count of [2,4,6,10]){
  test('推推乐同步、淘汰与重连 · '+count+' 人', {timeout:60000}, async()=>{
    const peers=await Promise.all(Array.from({length:count},(_,i)=>player('推推玩家'+i)));
    const [host,guest]=peers;
    const stateByPeer=new Map();
    const track=p=>p.socket.on('push-state',state=>stateByPeer.set(p,state));
    peers.forEach(track);
    const code=await start('push',peers);
    let state=await until(host.socket,'push-state',s=>s.now>=s.start);
    assert.equal(state.end-state.start,45000);
    assert.equal(state.players.length,count);
    assert.equal(new Set(state.players.map(p=>p.animal)).size,count);
    const round=state.round;
    const dash=(p,x,y,r=round)=>p.socket.timeout(4000).emitWithAck('push-dash',{round:r,x,y});
    assert.equal((await dash(host,1,0,round+1)).ok,false);
    assert.equal((await dash(host,2,0)).ok,false);
    const firstFall=until(host.socket,'push-state',s=>s.players.some(p=>p.id===host.id&&!p.alive));
    const remoteFall=until(guest.socket,'push-state',s=>s.players.some(p=>p.id===host.id&&!p.alive));
    assert.equal((await dash(host,0,-1)).ok,true);
    assert.equal((await dash(host,0,1)).ok,false);
    state=await firstFall;
    assert.equal((await dash(host,0,1)).ok,false);
    await remoteFall;
    if(count>2){
      host.socket.disconnect();
      const resumed=await player(host.name,host.session);
      peers[0]=resumed;track(resumed);
      const recovered=until(resumed.socket,'push-state',s=>s.players.some(p=>p.id===resumed.socket.id&&!p.alive));
      await request(resumed,'join',{code,resume:true});
      assert.equal((await recovered).round,round);
      assert.equal((await dash(resumed,0,1)).ok,false);
    }
    const owner=peers[0];
    const results=until(owner.socket,'room',r=>r.game==='push'&&r.phase==='results',49000);
    const guestResults=until(guest.socket,'room',r=>r.game==='push'&&r.phase==='results',49000);
    let hitSeen=false;
    for(const p of [owner,guest])p.socket.on('push-state',s=>{if(s.events.some(e=>e.kind==='hit'))hitSeen=true});
    const frameTimes=[];
    let maxPacket=0;
    if(count===10)owner.socket.on('push-state',snapshot=>{
      frameTimes.push(performance.now());
      maxPacket=Math.max(maxPacket,Buffer.byteLength(JSON.stringify(snapshot)));
    });
    const drive=setInterval(()=>{
      if(count===2)return;
      const latest=stateByPeer.get(owner);
      for(const p of peers.slice(1)){
        const body=latest?.players.find(body=>body.id===p.id);
        if(!body?.alive||latest.now<body.readyAt)continue;
        const dx=160-body.x,dy=160-body.y,d=Math.hypot(dx,dy);
        if(d>20)void dash(p,dx/d*.32,dy/d*.32).catch(()=>{});
      }
    },110);
    try{
      const [room,guestRoom]=await Promise.all([results,guestResults]);
      assert.deepEqual(room.results,guestRoom.results);
      assert.equal(room.results.length,count);
      assert.equal(room.results[0].pushRank,1);
      assert.deepEqual(room.results.filter(r=>r.pushLost).map(r=>r.id),[owner.id]);
      if(count===10){
        assert.ok(hitSeen,'online collision event reached the clients');
        assert.ok(stateByPeer.get(owner).radius<140,'arena shrank in a full room');
        const gaps=frameTimes.slice(1).map((time,i)=>time-frameTimes[i]).sort((a,b)=>a-b);
        const p95=gaps[Math.floor(gaps.length*.95)];
        assert.ok(p95<150,'10-player snapshot delivery stays below 150 ms at p95');
        assert.ok(maxPacket<6500,'10-player snapshot remains below 6.5 KB');
        console.log(`10-player stream: ${frameTimes.length} snapshots, p95 ${p95.toFixed(1)} ms, max ${maxPacket} bytes`);
      }
      const selection=until(guest.socket,'room',r=>r.selectedGame==='tap'&&r.phase==='results');
      guest.socket.emit('select-game',{game:'mine'});
      owner.socket.emit('select-game',{game:'tap'});
      await selection;
    }finally{
      clearInterval(drive);
      for(const p of peers)p.socket.disconnect();
    }
  });
}

test('all eight games can be selected and start in two-player rooms', {timeout:20000},async()=>{
  for (const game of ['tap','precision','stack','memory','bomb','mine','race','push']) {
    const players=await Promise.all([player('主 '+game),player('客 '+game)]);
    await start(game,players);
    for(const p of players) p.socket.disconnect();
  }
});

test('identity validation, atomic character reservation, start gate, and release', {timeout:16000},async()=>{
  const [a,b,c]=await Promise.all([player('狐狸甲'),player('狐狸乙'),player('第三位')]);
  const ack=(p,event,data)=>p.socket.timeout(5000).emitWithAck(event,data);
  assert.equal((await ack(a,'create',{session:a.session})).error,'请输入你的名字');
  assert.equal((await ack(a,'create',{name:'　 ',session:a.session})).error,'请输入你的名字');
  assert.equal((await ack(a,'create',{name:'中'.repeat(13),session:a.session})).error,'昵称最多 12 个字符');
  const {code}=await request(a,'create');
  assert.equal((await ack(b,'join',{code,session:b.session})).error,'请输入你的名字');
  assert.equal((await ack(b,'join',{code,session:b.session,name:' 狐狸甲 '})).error,'该昵称已被使用，请换一个名字');
  await request(b,'join',{code,name:'👨‍👩‍👧‍👦'.repeat(12)});
  const selected=until(a.socket,'room',r=>r.selectedGame==='race');
  a.socket.emit('select-game',{game:'race'});
  await selected;
  a.socket.emit('start',{game:'race'});
  const attempts=await Promise.all([ack(a,'race-character','fox'),ack(b,'race-character','fox')]);
  assert.equal(attempts.filter(r=>r.ok).length,1);
  assert.equal(attempts.filter(r=>r.error==='该角色已被选择').length,1);
  const winner=attempts[0].ok?a:b;
  const loser=winner===a?b:a;
  const stillLobby=until(loser.socket,'room',r=>r.phase==='lobby');
  assert.equal((await ack(loser,'race-character','rabbit')).ok,true);
  await stillLobby;
  const hostCharacter=winner===a?'fox':'rabbit';
  const guestCharacter=winner===a?'rabbit':'fox';
  assert.equal((await b.socket.timeout(5000).emitWithAck('leave-room')).ok,true);
  await request(c,'join',{code});
  assert.equal((await ack(c,'race-character',guestCharacter)).ok,true);
  a.socket.disconnect();
  const again=await player(a.name,a.session);
  const originalName='狐狸甲';
  const reconnected=until(again.socket,'room',r=>r.players.some(p=>p.name===originalName&&p.character===hostCharacter));
  await request(again,'join',{code,resume:true,name:'不能覆盖原昵称'});
  const state=await reconnected;
  assert.equal(state.players.length,2);
  assert.equal(state.players.find(p=>p.id===again.id).name,originalName);
  assert.equal(state.players.find(p=>p.id===c.id).character,guestCharacter);
});
for (const count of [2,5,10]) {
  test('3D race synchronizes '+count+' players, reconnects and settles once', {timeout:62000},async()=>{
    const {createTrack}=await import('../public/race-v3/simulation.mjs');
    const roster=await Promise.all(Array.from({length:count},(_,i)=>player('跑手 '+i)));
    const [host,guest]=roster;
    const initial=roster.map(p=>until(p.socket,'race-state',s=>s.version===3&&s.runners.length===count));
    const finished=until(host.socket,'room',s=>s.game==='race'&&s.phase==='results',58000);
    const code=await start('race',roster);
    const states=await Promise.all(initial);
    const first=states[0];
    for(const state of states){
      assert.equal(state.seed,first.seed);
      assert.equal(state.startsAt,first.startsAt);
      assert.equal(state.endsAt-state.startsAt,45000);
      assert.equal(new Set(state.runners.map(p=>p.slot)).size,count);
      assert.ok(state.runners.every(p=>p.health===3&&p.stars===0));
      assert.deepEqual(state.runners.map(p=>p.character),first.runners.map(p=>p.character));
      assert.equal(new Set(state.runners.map(p=>p.character)).size,count);
    }
    let last=first;
    const collect=until(host.socket,'race-state',s=>s.runners.some(p=>p.id===host.id&&p.stars>0),10000);
    host.socket.on('race-state',state=>{last=unpackRace(state)});
    const track=createTrack(first.seed);
    const hazards=track.filter(item=>item.kind!=='star');
    const firstStar=track[0];
    const drive=setInterval(()=>{
      const mine=last.runners.find(p=>p.id===host.id);
      const next=hazards.find(item=>item.at>mine.distance-.9);
      if(!next||mine.done||last.now<first.startsAt)return;
      const target=next===hazards[0]?firstStar.x:(next.x>=0?-3.15:3.15);
      const axis=Math.max(-1,Math.min(1,(target-mine.x-mine.vx*.11)*2));
      host.socket.volatile.emit('race-input',{axis});
    },40);
    try{
      const gathered=await collect;
      assert.ok(gathered.consumed.length>0);
      const guestBefore=gathered.runners.find(r=>r.id===guest.id);
      assert.ok(guestBefore.distance>0);
      guest.socket.disconnect();
      const rejoined=await player(guest.name,guest.session);
      const recovery=until(rejoined.socket,'race-state',s=>s.runners.some(r=>r.id===rejoined.id));
      await request(rejoined,'join',{code,name:undefined,resume:true});
      const snapshot=await recovery;
      const resumed=snapshot.runners.find(r=>r.id===rejoined.id);
      assert.equal(snapshot.seed,first.seed);
      assert.equal(snapshot.startsAt,first.startsAt);
      assert.equal(resumed.slot,guestBefore.slot);
      assert.equal(resumed.character,guestBefore.character);
      assert.equal(resumed.name,guestBefore.name);
      assert.ok(resumed.stars>=guestBefore.stars && resumed.stars<100);
      assert.ok(resumed.distance>=guestBefore.distance);
      assert.equal(snapshot.runners.length,count);
      rejoined.socket.emit('submit',{value:100});
      rejoined.socket.emit('race-input',{axis:200,stars:900,health:90,boost:true});
      const boost=await until(rejoined.socket,'race-state',s=>s.runners.some(r=>r.id===rejoined.id&&r.boostUntil>r.time));
      assert.ok(boost.runners.find(r=>r.id===rejoined.id).health<=3);
      const results=await finished;
      assert.equal(results.results.length,count);
      assert.equal(new Set(results.results.map(r=>r.id)).size,count);
      assert.ok(results.results.filter(r=>r.id===rejoined.id).length===1);
      assert.ok(results.results.every(r=>r.value===r.stars*10&&r.stars<100&&r.character));
      assert.ok(results.results.every((r,i)=>i===0||results.results[i-1].stars>=r.stars));
      assert.ok(results.players.every(p=>p.score===results.results.find(r=>r.id===p.id).earned));
      if (count===2)assert.ok(Date.now()>=first.endsAt,'steering player completes the full 45 second race');
    }finally{
      clearInterval(drive);
    }
  });
}
});

for(const game of ['mine','bomb']){
  test(game+' enforces turns and shares the explosion result',{timeout:30000},async()=>{
    const players=await Promise.all([player('甲方'),player('乙方')]);
    let room;
    players[0].socket.on('room',snapshot=>{room=snapshot});
    await start(game,players);
    await new Promise(resolve=>setTimeout(resolve,Math.max(0,room.startsAt-Date.now()+30)));
    const act=(p,number)=>game==='mine'
      ? p.socket.emit('mine-action',{cell:number,round:room.round})
      : p.socket.emit('bomb-guess',{number});
    const first=players.find(p=>p.id===room.bomb.turnId);
    act(players.find(p=>p!==first),2);
    if(game==='bomb'){act(first,1);act(first,100)}
    else first.socket.emit('mine-action',{pass:true,round:room.round});
    await new Promise(resolve=>setTimeout(resolve,100));
    assert.equal(room.bomb.history.length,0);
    for(let cell=1;room.phase==='playing';cell++){
      const actor=players.find(p=>p.id===room.bomb.turnId);
      const count=room.bomb.history.length;
      const changed=until(players[0].socket,'room',r=>r.bomb.history.length===count+1);
      act(actor,game==='mine'?cell:Math.floor((room.bomb.low+room.bomb.high)/2));
      await changed;
      if(game==='mine'&&room.phase==='playing'&&cell%2===0){
        const passed=until(players[0].socket,'room',r=>r.bomb.turnId!==actor.id);
        actor.socket.emit('mine-action',{pass:true,round:room.round});
        await passed;
      }
    }
    if(game==='mine'){
      assert.equal(room.results.find(p=>p.exploded).id,room.bomb.loser);
      assert.equal(room.results.reduce((sum,p)=>sum+p.earned,0),room.bomb.history.length*10);
      assert.ok(room.players.every(p=>p.minePoints===p.score));
    }else assert.equal(room.results.at(-1).id,room.bomb.loser);
    for(const p of players)p.socket.disconnect();
  });
}

test('Gomoku host selection, spectators, reconnect, win, color swap, and resignation without a turn timeout', {timeout:40000},async()=>{
 const [a,b,c]=await Promise.all([player('棋手甲'),player('棋手乙'),player('观战者')]);
 const {code}=await request(a,'create');
 await request(b,'join',{code});await request(c,'join',{code});
 let state; a.socket.on('room',r=>state=r);
 let selected=until(a.socket,'room',r=>r.selectedGame==='gomoku');
 a.socket.emit('select-game',{game:'gomoku'});await selected;
 c.socket.emit('gomoku-select',[a.id,c.id]);
 selected=until(a.socket,'room',r=>r.gomokuSelection?.join()===a.id+','+b.id);
 a.socket.emit('gomoku-select',[a.id,b.id]);await selected;
 async function begin(){
  const playing=until(a.socket,'room',r=>r.phase==='playing'&&r.gomoku);
  const ready=until(a.socket,'room',r=>r.phase==='rules');
  a.socket.emit('start',{game:'gomoku'});
  const instructions=await ready;
  for(const member of [a,b])member.socket.emit('rules-ready',{round:instructions.round});
  const r=await playing;
  await new Promise(resolve=>setTimeout(resolve,Math.max(0,r.startsAt-Date.now())+15));
  return r;
 }
 const first=await begin(), color=first.gomoku.players.map(id=>id===a.id?a:b);
 const incoming=until(a.socket,'room-chat-message',dto=>dto.code===code);
 const send=(p,kind,text)=>p.socket.timeout(3000).emitWithAck('room-chat-send',{code,kind,text});
 assert.equal((await send(c,'text','观战 Hello 🔥')).ok,true);
 assert.equal((await incoming).message.name,c.name);
 assert.match((await send(c,'emoji','👏')).error,/1 秒/);
 assert.match((await send(a,'text','<script>alert(1)</script>')).error,/字符/);
 assert.equal((await send(a,'emoji','🤝')).ok,true);
 const outsider=await player('房间外');
 assert.match((await send(outsider,'text','外部消息')).error,/无法/);
 const chatHistory=await b.socket.timeout(3000).emitWithAck('room-chat-history',{code});
 assert.deepEqual(chatHistory.messages.map(m=>m.text),['观战 Hello 🔥','🤝']);
 assert.ok(chatHistory.authors.every(p=>!('session' in p)));

 async function put(p,cell,moves=state.gomoku.moves){
  return p.socket.timeout(3000).emitWithAck('gomoku-move',{round:state.round,moves,cell});
 }
 assert.equal((await put(c,0)).ok,false);
 assert.equal((await put(color[1],0)).ok,false);
 const watch=until(c.socket,'room',r=>r.gomoku?.board[0]===1);
 assert.equal((await put(color[0],0)).ok,true);
 const watched=await watch;
 assert.equal((await put(color[1],0)).ok,false);
 assert.equal((await put(color[1],15,0)).ok,false);
 const old=b.id;
 b.socket.disconnect();
 const replacement=await player(b.name,b.session);
 const resumed=r=>r.phase==='playing'&&r.gomoku?.players.includes(replacement.socket.id);
 const synchronized=Promise.all([until(replacement.socket,'room',resumed),until(a.socket,'room',resumed)]);
 await request(replacement,'join',{code,resume:true});await synchronized;
 b.socket=replacement.socket;b.id=replacement.id;
 assert.equal(state.gomoku.players.includes(old),false);
 assert.equal(state.gomoku.turn,watched.gomoku.turn);
 assert.equal(state.endsAt,null);
 const finished=until(c.socket,'room',r=>r.phase==='results'&&r.round===first.round);
 for(let i=0;i<4;i++){
  for(const [p,cell] of [[color[1],15+i],[color[0],1+i]]){
   const moves=state.gomoku.moves;
   const seen=until(a.socket,'room',r=>r.gomoku?.moves===moves+1);
   assert.equal((await put(p,cell,moves)).ok,true);
   await seen;
  }
 }
 const result=await finished;
 assert.equal(result.gomoku.result.winner,1);
 assert.equal(result.gomoku.line.length,5);
 assert.equal(result.results.length,2);
 assert.equal(result.players.find(p=>p.id===c.id).score,0);
 const second=await begin();
 assert.equal(second.gomoku.players[0],color[1].id);
 assert.equal((await c.socket.timeout(3000).emitWithAck('gomoku-resign',{round:second.round})).ok,false);
 const effect=until(c.socket,'room',r=>r.round===second.round&&r.phase==='playing'&&r.gomokuSurrender);
 const resigned=until(a.socket,'room',r=>r.round===second.round&&r.phase==='results');
 assert.equal((await color[0].socket.timeout(3000).emitWithAck('gomoku-resign',{round:second.round})).ok,true);
 const animated=await effect;
 assert.equal(animated.gomokuSurrender.end-animated.gomokuSurrender.start,2400);
 assert.equal(animated.gomoku.result.reason,'resign');
 const settled=await resigned;
 assert.deepEqual(settled.gomoku.board,animated.gomoku.board);
 assert.deepEqual(settled.gomoku.result,animated.gomoku.result);
 const third=await begin();
 assert.equal(third.endsAt,null);
 assert.equal('deadline' in third.gomoku,false);
 await new Promise(resolve=>setTimeout(resolve,20500));
 assert.equal(state.phase,'playing');
 const black=[a,b].find(p=>p.id===third.gomoku.players[0]);
 assert.equal((await put(black,112)).ok,true);
 const thirdResult=until(a.socket,'room',r=>r.round===third.round&&r.phase==='results');
 assert.equal((await black.socket.timeout(3000).emitWithAck('gomoku-resign',{round:third.round})).ok,true);
 await thirdResult;
 const ranks=await (await fetch(origin+'/api/leaderboard?game=gomoku')).json();
 assert.equal(ranks.length,2);
 const history=async p=>(await fetch(origin+'/api/gomoku/history',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({session:p.session})})).json();
 assert.equal((await history(a)).length,3);
 assert.deepEqual(await history(c),[]);
});

test('Gomoku two-player room starts without host selections',async()=>{
 const players=await Promise.all([player('双人甲'),player('双人乙')]);
 const [a,b]=players;
 const playing=until(a.socket,'room',r=>r.phase==='playing'&&r.game==='gomoku');
 await start('gomoku',players);
 assert.deepEqual(new Set((await playing).gomoku.players),new Set([a.id,b.id]));
});
