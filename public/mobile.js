const $=x=>document.getElementById(x),G=[['tap','⚡','疯狂手速'],['precision','🎯','完美时机'],['stack','🧱','叠叠乐'],['memory','🧠','记忆爆炸'],['bomb','💥','大爆炸'],['mine','😾','愤怒小猫']];const id=localStorage.pc_id||(localStorage.pc_id=(crypto.randomUUID?crypto.randomUUID():Math.random().toString(16).slice(2).padEnd(16,'0')));let name=localStorage.pc_name||'玩家'+id.slice(0,4),tab='home',game=null,stage='ready',count=0,tries=0,best=0,pos=0,score=0,ms=null,interval=null,timeout=null,challenge=null,challengeId=new URLSearchParams(location.search).get('challenge'),rivals=[],board=[],period='week',selected='all',error='',extra={},timerStart=0;const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));async function api(path,body){let r=await fetch('/api/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});let j=await r.json();if(!r.ok)throw Error(j.error||'网络错误');return j}async function init(){const page=new URLSearchParams(location.search);if(page.get('leaderboard')==='gomoku'){tab='rank';selected='gomoku';}else if(page.get('history')==='gomoku')tab='gomoku-history';const roomCode=new URLSearchParams(location.search).get('room');if(roomCode&&/^[a-f0-9]{6}$/i.test(roomCode)){location.replace('/multiplayer.html?room='+encodeURIComponent(roomCode.toUpperCase()));return}if(!challengeId)render();try{await api('profile',{id,name});if(challengeId){challenge=await api('challenge/'+encodeURIComponent(challengeId));tab='challenge'}else{await refresh()}}catch(e){error=e.message}if(challengeId||(!game&&['home','rank'].includes(tab)))render()}async function refresh(){try{board=await api('leaderboard?period='+period+'&game='+selected);rivals=await api('rivals/'+id)}catch(e){error=e.message}}function clear(){clearInterval(interval);clearTimeout(timeout);interval=timeout=null}function shell(body){$('app').innerHTML=`<div class="head"><img class="site-logo" src="/assets/party-clash-neon-logo.webp" alt="Party Clash" width="720" height="240"><div style="display:flex;align-items:center;gap:5px"><span class="pill">PARTY CLASH · 测试版</span><button type="button" class="pc-sound-toggle pc-sound-compact" data-pc-sound aria-label="游戏音效">🔊</button></div></div>${error?`<div class="notice">${esc(error)}</div>`:''}${body}<div class="foot">研发测试版 · 测试成绩可修改 · 不用于正式竞技排名</div><nav class="nav">${[['home','🏠','大厅'],['rank','🏆','排行榜'],['rivals','⚔️','宿敌'],['profile','👤','我的']].map(x=>`<button data-tab="${x[0]}" class="${tab===x[0]||(tab==='solo'&&x[0]==='home')?'active':''}"><i>${x[1]}</i>${x[2]}</button>`).join('')}</nav>`;document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=async()=>{clear();tab=b.dataset.tab;game=null;error='';await refresh();render()})}function render(){if(game)return renderGame();if(tab==='home')return home();if(tab==='solo')return soloHome();if(tab==='rank')return ranks();if(tab==='rivals')return rivalPage();if(tab==='profile')return profile();if(tab==='gomoku-history')return gomokuHistory();if(tab==='challenge')return challengePage()}let myRoomList=[],roomClockOffset=0,roomFetchAt=0,roomFetchBusy=false;
function drawMyRooms(){const el=$('myRooms');if(!el)return;const now=Date.now()+roomClockOffset;const active=myRoomList.filter(r=>r.expiresAt>now);el.hidden=false;const signature=JSON.stringify(active);if(el.dataset.signature!==signature){el.dataset.signature=signature;el.innerHTML='<div class="section home-section-title"><span>🎮 我的房间</span></div>'+(active.length?active.map(r=>'<article style="padding:14px;margin-top:10px;border:1px solid #80576d;border-radius:16px;background:#3e2b3a"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><strong>'+esc(r.hostName)+'创建的房间</strong><small>'+(r.owner?'我创建的':'我加入的')+'</small></div><p style="font-size:13px;opacity:.8">房间号：'+esc(r.code)+' · '+r.online+'/10 人在线</p><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><small>剩余有效时间</small><div style="color:#ffc1dd;font-size:22px;font-variant-numeric:tabular-nums;font-weight:700" data-room-expiry="'+r.expiresAt+'"></div></div><a href="/multiplayer.html?room='+encodeURIComponent(r.code)+'" style="background:#f3a5c9;color:#301322;padding:12px;border-radius:12px;text-decoration:none;font-weight:700">进入房间 ›</a></div></article>').join(''):'<p style="opacity:.8">暂无有效房间</p>')} for(const clock of el.querySelectorAll('[data-room-expiry]')){const sec=Math.max(0,Math.ceil((Number(clock.dataset.roomExpiry)-now)/1000));clock.textContent=[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(n=>String(n).padStart(2,'0')).join(':')}}
async function refreshMyRooms(){if(roomFetchBusy||!$('myRooms'))return;const session=localStorage.getItem('clashSession');if(!session)return;roomFetchBusy=true;try{const data=await api('my-rooms',{session});myRoomList=data.rooms;roomClockOffset=data.now-Date.now();roomFetchAt=Date.now();drawMyRooms()}catch(e){roomFetchAt=Date.now();const el=$('myRooms');if(el&&!myRoomList.length){el.dataset.signature='';el.innerHTML='<strong>🎮 我的房间</strong><p>房间加载失败，正在重试…</p>'}}finally{roomFetchBusy=false}}
setInterval(()=>{if(!$('myRooms'))return;drawMyRooms();if(Date.now()-roomFetchAt>15000)refreshMyRooms()},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshMyRooms()});
function home(){const desc={tap:'10秒手速挑战',precision:'挑战精准时机',stack:'层层攀升 · 叠你一刀',memory:'记忆力大考验',bomb:'轮流猜数 · 多人',mine:'步步惊心'};shell(`
<section class="home-hero">
 <div class="home-hero-copy">
  <div class="home-kicker"><span class="pulse-dot"></span> PARTY CLASH · 好友派对游戏</div>
  <h1>来来来，<span>一起大乱斗！</span></h1>
  <p>不用下载，即开即玩。叫上朋友，欢乐对决。</p>
  <div class="home-main-actions">
   <button class="btn home-primary" id="room"><span aria-hidden="true">🥳</span><span>创建多人房间</span></button>
   <button class="btn home-secondary" id="joinRoom"><span aria-hidden="true">🙋</span><span>加入房间</span></button>
   <button class="btn home-secondary" id="quick"><span aria-hidden="true">💪</span><span>单人热身</span></button>
  </div>
  <section id="myRooms" style="margin-top:18px"></section>
 </div>
 <div class="home-hero-art" aria-hidden="true"><div class="art-halo"></div><span class="art-star s1">✦</span><span class="art-star s2">★</span><span class="art-star s3">✧</span><div class="art-character character-left">🦊</div><div class="art-character character-main">🐰</div><div class="art-character character-right">🐼</div><div class="art-burst">GO!</div></div>
 <div class="hero-foot"><span>🎮 即开即玩</span><span>👫 1–10 人房间</span><span>🏆 实时比拼</span></div>
</section>
<section class="panel home-games-panel">
 <div class="section home-section-title"><span>✨ 聚会小游戏</span><small>随时来一局</small></div>
 <div class="games">${["tap","precision","stack","bomb","mine","race","memory","push"].map(key=>{if(key==="bomb")return `<button class="game" id="bombRoom"><span class="emoji">💣</span><b>大爆炸</b><small>轮流猜数 · 多人</small></button>`;if(key==="race")return `<button class="game" id="raceRoom"><span class="emoji">🦊</span><b>跑得快</b><small>45秒跑酷 · 多人</small></button>`;if(key==="push")return `<button class="game" id="pushRoom"><span class="emoji">🥊</span><b>推推乐</b><small>拖拽弹射 · 擂台对战</small></button>`;const g=G.find(x=>x[0]===key);return `<button class="game" data-game="${g[0]}"><span class="emoji">${g[1]}</span><b>${g[2]}</b><small>${desc[g[0]]}</small><span class="game-chevron">↗</span></button>`}).join('')}
 </div>
</section>
<section class="panel home-games-panel"><div class="section home-section-title"><span>双人对战</span></div><div class="games"><button class="game" data-game="gomoku"><span class="emoji">⚫⚪</span><b>五子棋</b><small>经典策略 · 双人对弈</small></button></div></section>
<section class="home-challenge"><div><div class="home-challenge-title">⚔️ 好友挑战</div><p>赢了一局还不够？分享成绩，邀请朋友来复仇。</p></div><button id="goRivals" aria-label="查看好友挑战">→</button></section>
`);drawMyRooms();refreshMyRooms();$('quick').onclick=()=>{tab='solo';render()};$('joinRoom').onclick=()=>location.href='/multiplayer.html?join=1';$('room').onclick=()=>location.href='/multiplayer.html';$('raceRoom').onclick=()=>location.href='/multiplayer.html?game=race';$('bombRoom').onclick=()=>location.href='/multiplayer.html?game=bomb';$('pushRoom').onclick=()=>location.href='/multiplayer.html?game=push';$('goRivals').onclick=()=>{tab='rivals';render()};document.querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>location.href='/multiplayer.html?game='+b.dataset.game)}
function soloHome(){const desc={tap:'10秒内尽可能多地点按，挑战手速极限',precision:'把握最佳时机，停在目标中心',stack:'45秒堆叠挑战，看看能叠多高',memory:'记住发光格子的顺序',mine:'点按小猫，每只 10 分',bomb:'与电脑轮流猜数，避开隐藏的炸弹'};const solo=G;shell(`<div class="solo-hero"><span class="home-kicker">⚡ SOLO MODE · 单人热身</span><h1>先来一局，<span>热热身！</span></h1><p>任选一款小游戏，随时开始挑战，完成后还能继续换游戏。</p><div class="solo-count">🎮 ${solo.length + 3}款单人游戏</div></div><section class="panel home-games-panel solo-games-panel"><div class="section home-section-title"><span>🎮 选择游戏</span><small>点击游戏即可开始</small></div><div class="games">${solo.map(g=>`<button class="game" data-solo="${g[0]}"><span class="emoji">${g[1]}</span><b>${g[2]}</b><small>${desc[g[0]]}</small><span class="game-chevron">↗</span></button>`).join('')}</div></section><button class="solo-race-link" id="soloRace"><span class="solo-race-emoji">🦊</span><span><strong>跑得快 · 单人试玩</strong><small>45秒霓虹 3D 跑酷，倾斜或触控转向</small></span><span class="game-chevron">↗</span></button><a class="solo-race-link" href="/push-solo.html"><span class="solo-race-emoji">🥊</span><span><strong>推推乐 · 单人试玩</strong><small>拖拽弹射 · 电脑对手</small></span></a><a class="solo-race-link" href="/gomoku-solo.html"><span class="solo-race-emoji">⚫⚪</span><span><strong>五子棋 · 单人热身</strong><small>电脑对战 · 三种难度</small></span></a><button class="btn secondary block solo-return" id="soloBack">← 返回大厅</button>`);document.querySelectorAll('[data-solo]').forEach(b=>b.onclick=()=>b.dataset.solo==='stack'?location.assign('/stack-solo.html'):begin(b.dataset.solo));$('soloRace').onclick=()=>location.href='/race-v3/';$('soloBack').onclick=()=>{tab='home';render()}}
function soloResult(){
 let label,value,unit='',detail='';
 switch(game){
  case 'tap': label='点击次数';value=count;unit='次';break;
  case 'precision': label='最佳命中';value=best;unit='分';break;
  case 'reaction': label='反应时间';value=extra.reaction==='early'?'抢跑':extra.reaction==='timeout'?'超时':ms;unit=typeof value==='number'?'毫秒':'';break;
  case 'memory': label='答对格数';value=extra.input;unit='/ 4 格';detail=extra.summary.split(' · ')[0];break;
  case 'mine': label='安全翻开';value=extra.open.size;unit='格';detail=extra.summary.split(/[，·]/)[0];break;
  case 'bomb': label='猜数结果';value=extra.lost?'引爆炸弹':'安全过关';detail='炸弹数字 '+extra.secret;break;
 }
 return `<div class="muted">${label}</div><div class="big gold">${value}<small style="font-size:.4em"> ${unit}</small></div><div class="muted">本局得分 ${score} 分</div>${detail?'<div class="muted">'+detail+'</div>':''}`;
}
function begin(g){if(!G.some(x=>x[0]===g)){game=null;render();return}clear();game=g;error='';stage='ready';count=0;tries=0;best=0;score=0;ms=null;extra={};render()}function renderGame(){const g=G.find(x=>x[0]===game);shell(`<button class="chip" id="back">← 返回大厅</button><div class="panel"><div class="section">${g[1]} ${g[2]}</div><div class="arena" id="arena"></div></div>`);$('back').onclick=()=>{clear();game=null;tab=challenge?'challenge':tab==='solo'?'solo':'home';render()};arena()}function arena(){const a=$('arena');if(!a)return;if(stage==='ready'){a.innerHTML=`<div class="big">${G.find(x=>x[0]===game)[1]}</div><div class="muted">${game==='tap'?'10秒内尽可能多地点击':game==='precision'?'三次机会，停在中央目标区域':game==='reaction'?'等待红灯变绿，立即点击':({memory:'记住闪烁顺序，依次点亮格子',bomb:'与电脑轮流猜两个边界之间的整数，猜中炸弹就输',mine:'20 只小猫中有一只会炸毛，每按一只得 10 分，随时可以收手'})[game]}</div><button class="btn block" id="start">开始挑战</button>`;$('start').onclick=start;return}if(stage==='result'){a.innerHTML=`<div class="big">${score>=80?'🏆':'✨'}</div>${soloResult()}<button class="btn block" id="again">再玩一次</button>${challenge&&challenge.game===game?'<button class="btn secondary block" id="reply">提交复仇成绩</button>':'<button class="btn secondary block" id="share">发起48小时挑战</button>'}${tab==='solo'?'<button class="btn secondary block" id="changeSolo">🎮 选择其他游戏</button>':''}`;$('again').onclick=()=>begin(game);if($('share'))$('share').onclick=shareScore;if($('reply'))$('reply').onclick=replyScore;if($('changeSolo'))$('changeSolo').onclick=()=>{clear();game=null;render()};return}if(['memory','bomb','mine'].includes(game)){return extraArena(a)}if(game==='tap'){a.innerHTML=`<div class="big" id="clock">10.0s</div><button class="tap" id="hit">狂点！</button><div class="muted">有效点击 <b id="hits">${count}</b> 次</div>`;$('hit').onpointerdown=e=>{e.preventDefault();if(stage==='playing'){count++;$('hits').textContent=count}}}else if(game==='precision'){a.innerHTML=`<div class="big">${tries+1} / 3</div><div class="meter"><div class="needle" id="needle"></div></div><div class="muted">最佳命中 ${best} 分</div><button class="btn block" id="stop">🎯 现在停！</button>`;$('stop').onpointerdown=e=>{e.preventDefault();if(stage!=='playing')return;let points=Math.max(0,Math.round(100-Math.abs(pos-50)*2));best=Math.max(best,points);tries++;if(tries>=3)finish(best);else arena()}}else{renderReaction(a)}}let readyAt=0;
const reactionScores=[[200,100],[350,95],[500,90],[700,85],[1000,75],[1500,60],[2000,45],[3000,30]];
function reactionResult(){
 if(extra.reaction==='early')return '抢跑 · 请等绿灯亮起';
 if(extra.reaction==='timeout')return '超时 · 超过 3.00 秒';
 return '有效点击 · '+(ms/1000).toFixed(2)+' 秒 · '+(score>=90?'反应极快':score>=60?'反应不错':'继续练习');
}
function renderReaction(a){
 a.innerHTML='<div class="light" id="reaction-light"></div><div class="section" id="reaction-status">等待绿灯…</div><button class="btn block" id="react">不要抢跑</button>';
 const button=$('react');
 function press(event){
  if(stage!=='waiting'&&stage!=='green')return;
  const timestamp=event.timeStamp;
  const pressedAt=timestamp>1e12?timestamp-performance.timeOrigin:timestamp;
  if(stage==='waiting'||pressedAt<readyAt){extra.reaction='early';finish(0);return}
  ms=Math.max(0,pressedAt-readyAt);
  extra.reaction=ms<=3000?'valid':'timeout';
  finish(reactionScores.find(([limit])=>ms<=limit)?.[1]||0);
 }
 if(window.PointerEvent)button.onpointerdown=e=>{if(e.isPrimary&&e.button===0){e.preventDefault();press(e)}};
 else button.ontouchstart=e=>{e.preventDefault();press(e)};
 button.onclick=e=>{if(e.detail===0||!window.PointerEvent)press(e)};
}
function start(){window.PartySound?.play('start');clear();stage='playing';let started=performance.now();if(game==='tap'){arena();interval=setInterval(()=>{let rem=Math.max(0,10-(performance.now()-started)/1000);if($('clock'))$('clock').textContent=rem.toFixed(1)+'s';if(rem<=0)finish(Math.min(100,Math.round(count*1.5)))},40)}else if(game==='precision'){arena();interval=setInterval(()=>{pos=(Math.sin((performance.now()-started)/560)+1)*50;if($('needle'))$('needle').style.left=pos+'%'},16)}else if(game==='reaction'){stage='waiting';arena();timeout=setTimeout(()=>{if(stage!=='waiting')return;requestAnimationFrame(()=>{if(game!=='reaction'||stage!=='waiting'||!$('reaction-light'))return;readyAt=performance.now();stage='green';$('reaction-light').classList.add('green');$('reaction-status').textContent='立即点击！';$('react').textContent='点击！';timeout=setTimeout(()=>{if(stage==='green'){extra.reaction='timeout';finish(0)}},3150)})},1300+Math.random()*2400)}else startExtra()}async function finish(n){if(stage==='result')return;window.PartySound?.play('finish');clear();score=Math.max(0,Math.min(game==='mine'?200:100,Math.round(n)));stage='result';arena();try{await api('score',{id,name,game,score})}catch(e){error=e.message}}async function shareScore(){try{let c=await api('challenge',{id,game,score});let url=location.origin+'/?challenge='+c.id;await shareLink(url);$('arena').insertAdjacentHTML('beforeend',`<div class="share">${esc(url)}</div>`)}catch(e){alert(e.message)}}async function shareLink(url){if(navigator.share){try{await navigator.share({title:'大乱斗 · 复仇挑战',text:'敢不敢超过我的成绩？',url});return}catch{}}if(navigator.clipboard){await navigator.clipboard.writeText(url);alert('挑战链接已复制，发给好友即可')}else prompt('复制挑战链接',url)}async function replyScore(){try{const r=await api('challenge/'+challengeId+'/submit',{id,score});alert(r.tie?'双方打平！':r.won?'复仇成功！':'挑战失败，再接再厉！');challenge=null;challengeId=null;history.replaceState({},'',location.pathname);tab='rivals';game=null;await refresh();render()}catch(e){alert(e.message)}}function challengePage(){if(!challenge){tab='home';return home()}let g=G.find(x=>x[0]===challenge.game);if(!g){shell('<div class="panel">该旧版挑战已结束，请选择其他小游戏。</div><button class="btn" id="old-back">返回大厅</button>');$('old-back').onclick=()=>location.assign('/');return}shell(`<div class="hero"><div class="eyebrow">⚔️ 48小时复仇挑战</div><h1>${esc(challenge.ownerName)} 向你宣战！</h1><p>${g[1]} ${g[2]} · 对手成绩 <b class="gold">${challenge.score}分</b></p><div class="actions"><button class="btn" id="accept">接受挑战</button><button class="btn secondary" id="cancel">先逛大厅</button></div></div>`);$('accept').onclick=()=>begin(challenge.game);$('cancel').onclick=()=>{challenge=null;challengeId=null;history.replaceState({},'',location.pathname);tab='home';render()}}function ranks(){shell(`<div class="section">🏆 竞技排行榜</div><div class="chips">${[['week','本周'],['all','历史']].map(x=>`<button class="chip ${period===x[0]?'on':''}" data-period="${x[0]}">${x[1]}</button>`).join('')}</div><div style="height:10px"></div><div class="chips">${[['all','全部'],...G.filter(x=>x[0]!=='bomb').map(x=>[x[0],x[2]]),['push','推推乐'],['gomoku','五子棋']].map(x=>`<button class="chip ${selected===x[0]?'on':''}" data-filter="${x[0]}">${x[1]}</button>`).join('')}</div><div class="panel">${board.length?board.map(x=>`<div class="row"><span class="rank">#${x.rank}</span><b>${esc(x.name)}${(x.id===id||x.id===localStorage.clashSession)?'（我）':''}</b><span class="gold">${x.score}分</span></div>`).join(''):'<div class="muted center">暂无成绩，先玩一局吧</div>'}</div><div class="muted" style="margin-top:14px">${selected==='push'?'推推乐 · 多人房间正式对局成绩':'测试排行榜：部分玩法成绩由客户端提交。'}</div>`);document.querySelectorAll('[data-period]').forEach(b=>b.onclick=async()=>{period=b.dataset.period;await refresh();render()});document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=async()=>{selected=b.dataset.filter;await refresh();render()})}function rivalPage(){shell(`<div class="section">⚔️ 我的宿敌</div><div class="panel"><div class="muted">通过48小时复仇挑战产生双方历史对战记录。</div>${rivals.length?rivals.map(x=>`<div class="row"><div><b>${esc(x.name)}</b><div class="muted">胜 ${x.wins} · 负 ${x.losses} · 平 ${x.draws}</div></div><span class="gold">${x.wins+x.losses?Math.round(100*x.wins/(x.wins+x.losses))+'%':'—'} 胜率</span></div>`).join(''):'<div class="center" style="padding:35px 0"><div class="big">⚔️</div><div class="muted">还没有宿敌记录，分享一局挑战给好友吧！</div></div>'}</div><button class="btn block" id="play">去挑战好友</button>`);$('play').onclick=()=>{tab='home';render()}}async function gomokuHistory(){
 shell('<div class="section">⚫⚪ 五子棋战绩</div><div class="panel" id="gomoku-history">正在加载…</div><a class="btn secondary" href="/?leaderboard=gomoku">五子棋排行榜</a>');
 const target=$('gomoku-history');
 try {
  const matches=await api('gomoku/history',{session:localStorage.getItem('clashSession')});
  if(!target.isConnected)return;
  target.innerHTML=matches.map(m=>'<div class="row"><span>'+esc(m.opponent)+'</span><span>'+new Date(m.at).toLocaleDateString('zh-CN')+'</span><b>'+
   (m.score===m.otherScore?'平局':m.score>m.otherScore?'获胜':'失败')+'</b></div>').join('')||'暂无联机战绩';
 }catch{if(target.isConnected)target.textContent='战绩加载失败，请稍后重试。'}
}
function profile(){shell(`<div class="section">👤 我的资料</div><div class="panel"><label class="muted">玩家昵称</label><input class="field" id="name" maxlength="16" value="${esc(name)}"><button class="btn block" id="save">保存昵称</button><div class="row"><span class="muted">测试玩家ID</span><span class="muted">${id.slice(0,8)}…</span></div><div class="row"><span class="muted">测试版说明</span><span>不含支付</span></div><a class="btn secondary" href="/?history=gomoku">查看五子棋战绩</a></div>`);$('save').onclick=async()=>{name=$('name').value.trim().slice(0,16)||'玩家';localStorage.pc_name=name;try{await api('profile',{id,name});alert('已保存')}catch(e){alert(e.message)}}}
// 五款新增手机触控游戏；全部为研发演示规则，正式竞技需服务端权威判定。
const SOLO_MEMORY_FLASH=750, SOLO_MEMORY_GAP=200;
const SOLO_MEMORY_STEP=SOLO_MEMORY_FLASH+SOLO_MEMORY_GAP;
function startExtra(){clear();stage='playing';extra={summary:'',points:0};if(game==='memory'){
 extra.seq=Array.from({length:4},()=>Math.floor(Math.random()*9));
 extra.input=0;
 extra.startAt=performance.now()+3000;
 extra.answerAt=extra.startAt+(extra.seq.length-1)*SOLO_MEMORY_STEP+SOLO_MEMORY_FLASH;
 extra.endsAt=extra.answerAt+10000;
 arena();interval=setInterval(updateSoloMemory,30);updateSoloMemory();
}
else if(game==='bomb'){
 extra.low=1;extra.high=100;extra.secret=2+Math.floor(Math.random()*98);
 extra.computer=Math.random()<.5;extra.last='';arena();queueComputerGuess();
}
else if(game==='mine'){extra.traps=new Set([Math.floor(Math.random()*20)]);extra.open=new Set();arena()}}
function queueComputerGuess(){
 if(extra.computer)timeout=setTimeout(()=>guessNumber(extra.low+1+Math.floor(Math.random()*(extra.high-extra.low-1))),850);
}
function guessNumber(n){
 if(game!=='bomb'||stage!=='playing'||!Number.isInteger(n)||n<=extra.low||n>=extra.high)return;
 extra.last=(extra.computer?'电脑':'你')+' 猜了 '+n;
 if(n===extra.secret){extra.lost=!extra.computer;showBlast(extra.lost?'你引爆了炸弹！':'电脑引爆了炸弹！',extra.lost?0:100);return}
 if(n<extra.secret)extra.low=n;else extra.high=n;
 extra.computer=!extra.computer;arena();queueComputerGuess();
}
function showBlast(message,points){
 stage='exploding';const arena=$('arena');
 arena.querySelectorAll('button,input').forEach(control=>control.disabled=true);
 const blast=document.createElement('div');blast.className='mine-blast'+(game==='mine'?' mine-detonation':'');blast.setAttribute('role','status');
 window.PartySound?.play('blast');
 blast.innerHTML=(game==='mine'?MineBoard.face():'')+'<strong>💥</strong><b>'+message+'</b>';arena.append(blast);
 timeout=setTimeout(()=>finish(points),game==='mine'?1150:1050);
}
const soloMemoryColors=['#f26d9e','#65caff','#f6ca62','#70d6a0','#ad92ff','#ff966e','#57d9d4','#ea8091','#bacb73'];
function endSoloMemory(reason){
 extra.summary=reason+' · 答对 '+extra.input+' / 4 格';
 finish(extra.input*25);
}
function updateSoloMemory(){
 const now=performance.now(),elapsed=now-extra.startAt;
 const answering=now>=extra.answerAt;
 if(now>=extra.endsAt){endSoloMemory('时间到');return}
 const lit=!answering&&elapsed>=0&&elapsed%SOLO_MEMORY_STEP<SOLO_MEMORY_FLASH?extra.seq[Math.floor(elapsed/SOLO_MEMORY_STEP)]:-1;
 if(lit>=0&&lit!==extra.lastLit)window.PartySound?.play('memory');
 extra.lastLit=lit;
 const status=$('solo-memory-status');
 if(status)status.textContent=answering?'剩余 '+Math.ceil((extra.endsAt-now)/1000)+' 秒 · 已答对 '+extra.input+' / 4 格':elapsed<0?'准备 '+Math.ceil(-elapsed/1000)+' 秒':'记住发光顺序';
 document.querySelectorAll('[data-cell]').forEach(cell=>{
  cell.disabled=!answering;
  cell.classList.toggle('is-lit',Number(cell.dataset.cell)===lit);
 });
}
function extraArena(a){if(game==='memory'){
 a.innerHTML=`<div id="solo-memory-status"></div><div class="memory-colors">${soloMemoryColors.map((color,i)=>`<button type="button" class="memory-cell" style="--cell:${color}" data-cell="${i}" aria-label="第 ${i+1} 格" disabled></button>`).join('')}</div>`;
 a.querySelectorAll('[data-cell]').forEach(button=>button.onclick=()=>{
  const now=performance.now();
  if(now<extra.answerAt)return;
  if(now>=extra.endsAt){endSoloMemory('时间到');return}
  if(Number(button.dataset.cell)!==extra.seq[extra.input]){endSoloMemory('顺序错误');return}
  extra.input+=1;
  if(extra.input===4)endSoloMemory('全部正确');else updateSoloMemory();
 });
 return;
}
if(game==='bomb'){
 const {low,high,last,computer}=extra;
 a.innerHTML=`<div class="big">${low} — ${high}</div><p>${last}</p><p>${computer?'电脑正在猜…':'轮到你了'}</p>${computer?'':`<input id="guess-number" aria-label="猜测数字" type="range" min="${low+1}" max="${high-1}" value="${Math.floor((low+high)/2)}"><output id="picked">${Math.floor((low+high)/2)}</output><button class="btn block" id="guess">确认猜测</button>`}`;
 if(!computer){$('guess-number').oninput=e=>$('picked').textContent=e.target.value;$('guess').onclick=()=>guessNumber(Number($('guess-number').value))}
 return;
}
if(game==='mine'){a.innerHTML=`<div class="muted">每按一只 +10 分 · 剩余 ${20-extra.open.size} 只</div>${MineBoard.grid(new Set([...extra.open].map(i=>i+1)),true)}<button class="btn block" id="cash">见好就收</button>${MineBoard.ranking([{name,points:extra.points}])}`;a.querySelectorAll('[data-cell]').forEach(b=>b.onclick=()=>{if(stage!=='playing')return;let i=Number(b.dataset.cell)-1;extra.points+=10;if(extra.traps.has(i)){if(stage!=='playing')return;b.textContent='💣';extra.summary=`惹怒了小猫，已点中 ${extra.open.size} 只安全小猫`;showBlast('小猫炸毛了！',extra.points);return}extra.open.add(i);if(extra.open.size===19){extra.summary='全部安全格子已打开';finish(extra.points)}else arena()});$('cash').onclick=()=>{extra.summary=`安全收手，带走 ${extra.points} 分`;finish(extra.points)};return}}

init();
